import nodemailer, {type Transporter} from 'nodemailer';
import {
  EMAIL_PROVIDER,
  EMAIL_WEBHOOK_CONFIG,
  GMAIL_API_CONFIG,
  IS_EMAIL_CONFIGURED,
  IS_RAW_SMTP_CONFIGURED,
  RESEND_CONFIG,
  SMTP_CONFIG,
} from './config.ts';
import {db} from './store.ts';
import type {EmailLogKind} from './types.ts';

let transporter: Transporter | null = null;
let cachedGmailToken: {accessToken: string; expiresAt: number} | null = null;

function sanitizeHeaderValue(value: string): string {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getGmailAccessToken(): Promise<string> {
  if (cachedGmailToken && cachedGmailToken.expiresAt > Date.now() + 60_000) {
    return cachedGmailToken.accessToken;
  }
  const params = new URLSearchParams({
    client_id: GMAIL_API_CONFIG.clientId,
    client_secret: GMAIL_API_CONFIG.clientSecret,
    refresh_token: GMAIL_API_CONFIG.refreshToken,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: params.toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Gmail OAuth error (${res.status})`);
  }
  const expiresInMs = (Number(data.expires_in) || 3500) * 1000;
  cachedGmailToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresInMs,
  };
  return data.access_token;
}

async function sendViaGmailApi(params: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  html?: string;
}): Promise<void> {
  const accessToken = await getGmailAccessToken();
  const boundary = `ins_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const toSafe = sanitizeHeaderValue(params.toEmail);
  const fromHeader = GMAIL_API_CONFIG.user
    ? `Intern Notification System <${sanitizeHeaderValue(GMAIL_API_CONFIG.user)}>`
    : '';
  const headers = [
    ...(fromHeader ? [`From: ${fromHeader}`] : []),
    `To: ${toSafe}`,
    `Subject: ${encodeMimeSubject(params.subject)}`,
    'MIME-Version: 1.0',
  ];

  let rawMessage: string;
  if (params.html) {
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    rawMessage = [
      ...headers,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(params.body, 'utf8').toString('base64'),
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(params.html, 'utf8').toString('base64'),
      `--${boundary}--`,
    ].join('\r\n');
  } else {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    headers.push('Content-Transfer-Encoding: base64');
    rawMessage = [...headers, '', Buffer.from(params.body, 'utf8').toString('base64')].join('\r\n');
  }

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({raw: toBase64Url(rawMessage)}),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gmail API error (${res.status}): ${errText.slice(0, 200)}`);
  }
}

async function sendViaWebhook(params: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  html?: string;
}): Promise<void> {
  const res = await fetch(EMAIL_WEBHOOK_CONFIG.url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    redirect: 'follow',
    body: JSON.stringify({
      secret: EMAIL_WEBHOOK_CONFIG.secret,
      to: sanitizeHeaderValue(params.toEmail),
      toName: sanitizeHeaderValue(params.toName),
      subject: sanitizeHeaderValue(params.subject),
      text: params.body,
      html: params.html || '',
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text().catch(() => '');
  if (!res.ok) {
    throw new Error(`Email relay HTTP error (${res.status}): ${text.slice(0, 180)}`);
  }
  let parsed: {ok?: boolean; error?: string} | null = null;
  try {
    parsed = JSON.parse(text) as {ok?: boolean; error?: string};
  } catch {
    parsed = null;
  }
  if (parsed && parsed.ok === false) {
    throw new Error(parsed.error || 'Email relay rejected the request');
  }
}

async function sendViaResend(params: {
  toEmail: string;
  subject: string;
  body: string;
  html?: string;
}): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_CONFIG.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: RESEND_CONFIG.from,
      to: [sanitizeHeaderValue(params.toEmail)],
      subject: sanitizeHeaderValue(params.subject),
      text: params.body,
      ...(params.html ? {html: params.html} : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${errText.slice(0, 200)}`);
  }
}

function getTransporter(): Transporter | null {
  if (!IS_RAW_SMTP_CONFIGURED) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_CONFIG.host,
      port: SMTP_CONFIG.port,
      secure: SMTP_CONFIG.secure,
      auth: {
        user: SMTP_CONFIG.user,
        pass: SMTP_CONFIG.pass,
      },
    });
  }
  return transporter;
}

export function escapeEmailHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildActionEmailHtml(params: {
  heading: string;
  greeting: string;
  intro: string;
  details: Array<{label: string; value: string}>;
  description?: string;
  instructions?: string;
  ctaLabel: string;
  ctaUrl: string;
  footer?: string;
}): string {
  const detailRows = params.details
    .map(
      (d) =>
        `<tr>
          <td style="padding:6px 12px 6px 0;color:#64748b;font-size:13px;white-space:nowrap;vertical-align:top;">${escapeEmailHtml(d.label)}</td>
          <td style="padding:6px 0;color:#0f172a;font-size:13px;font-weight:600;vertical-align:top;">${escapeEmailHtml(d.value)}</td>
        </tr>`,
    )
    .join('');

  const descBlock = params.description
    ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
         <div style="font-size:11px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">Description</div>
         <div style="font-size:13px;color:#334155;line-height:1.5;white-space:pre-wrap;">${escapeEmailHtml(params.description)}</div>
       </div>`
    : '';

  const instrBlock = params.instructions
    ? `<div style="margin-top:12px;padding:12px 14px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
         <div style="font-size:11px;font-weight:600;color:#1e40af;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">Instructions</div>
         <div style="font-size:13px;color:#1e3a8a;line-height:1.5;white-space:pre-wrap;">${escapeEmailHtml(params.instructions)}</div>
       </div>`
    : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#1d4ed8;padding:20px 24px;">
        <div style="font-size:12px;font-weight:600;color:#dbeafe;letter-spacing:0.03em;">Intern Notification System</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">${escapeEmailHtml(params.heading)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 8px;font-size:14px;color:#0f172a;">${escapeEmailHtml(params.greeting)}</p>
        <p style="margin:0 0 18px;font-size:14px;color:#334155;line-height:1.5;">${escapeEmailHtml(params.intro)}</p>
        <table style="border-collapse:collapse;width:100%;margin-bottom:8px;">
          ${detailRows}
        </table>
        ${descBlock}
        ${instrBlock}
        <div style="margin-top:24px;">
          <a href="${escapeEmailHtml(params.ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 22px;border-radius:8px;">${escapeEmailHtml(params.ctaLabel)}</a>
        </div>
        <p style="margin:14px 0 0;font-size:12px;color:#64748b;word-break:break-all;">
          Direct link: <a href="${escapeEmailHtml(params.ctaUrl)}" style="color:#1d4ed8;">${escapeEmailHtml(params.ctaUrl)}</a>
        </p>
      </div>
      <div style="padding:14px 24px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:12px;color:#64748b;">
        ${escapeEmailHtml(params.footer || 'Sent automatically by Intern Notification System.')}
      </div>
    </div>
  </body>
</html>`;
}

export async function sendEmailNotification(params: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  html?: string;
  kind: EmailLogKind;
  taskId?: string | null;
}): Promise<{deliveryStatus: 'sent_smtp' | 'queued_preview' | 'failed'; errorMessage: string | null}> {
  if (!IS_EMAIL_CONFIGURED) {
    await db.emailLogs.create({
      toEmail: params.toEmail,
      toName: params.toName,
      subject: params.subject,
      body: params.body,
      kind: params.kind,
      taskId: params.taskId ?? null,
      deliveryStatus: 'queued_preview',
      errorMessage: null,
    });
    return {deliveryStatus: 'queued_preview', errorMessage: null};
  }

  try {
    if (EMAIL_PROVIDER === 'gmail_api') {
      await sendViaGmailApi(params);
    } else if (EMAIL_PROVIDER === 'webhook') {
      await sendViaWebhook(params);
    } else if (EMAIL_PROVIDER === 'resend') {
      await sendViaResend(params);
    } else {
      const client = getTransporter();
      if (!client) {
        throw new Error('Mail transport is not initialized');
      }
      await client.sendMail({
        from: SMTP_CONFIG.from,
        to: params.toEmail,
        subject: params.subject,
        text: params.body,
        html: params.html,
      });
    }
    await db.emailLogs.create({
      toEmail: params.toEmail,
      toName: params.toName,
      subject: params.subject,
      body: params.body,
      kind: params.kind,
      taskId: params.taskId ?? null,
      deliveryStatus: 'sent_smtp',
      errorMessage: null,
    });
    return {deliveryStatus: 'sent_smtp', errorMessage: null};
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Email delivery failed';
    await db.emailLogs.create({
      toEmail: params.toEmail,
      toName: params.toName,
      subject: params.subject,
      body: params.body,
      kind: params.kind,
      taskId: params.taskId ?? null,
      deliveryStatus: 'failed',
      errorMessage: msg,
    });
    return {deliveryStatus: 'failed', errorMessage: msg};
  }
}

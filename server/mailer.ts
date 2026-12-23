import nodemailer, {type Transporter} from 'nodemailer';
import {IS_SMTP_CONFIGURED, SMTP_CONFIG} from './config.ts';
import {db} from './store.ts';
import type {EmailLogKind} from './types.ts';

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!IS_SMTP_CONFIGURED) return null;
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
  const client = getTransporter();
  if (!client) {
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
    await client.sendMail({
      from: SMTP_CONFIG.from,
      to: params.toEmail,
      subject: params.subject,
      text: params.body,
      html: params.html,
    });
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
    const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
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

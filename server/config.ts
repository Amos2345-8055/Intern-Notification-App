import crypto from 'node:crypto';
import path from 'node:path';

export const PORT = Number(process.env.PORT || 3000);
export const MONGODB_URI = (process.env.MONGODB_URI || '').trim();
export const ADMIN_INITIAL_PASSWORD = (process.env.ADMIN_INITIAL_PASSWORD || '').trim();

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
export const JWT_SECRET = process.env.JWT_SECRET?.trim() || ephemeralJwtSecret;
export const JWT_EXPIRES_IN = '12h';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_FILE_PATH = path.resolve(DATA_DIR, 'cadence-store.json');
export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_UPLOAD_FILES = 5;

export const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.zip',
]);

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream', // Validated against strict extension allowlist
]);

const smtpUser = (process.env.SMTP_USER || '').trim();
const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
const smtpHost = (process.env.SMTP_HOST || '').trim() || (smtpUser && smtpPass ? 'smtp.gmail.com' : '');
const smtpPort = Number(process.env.SMTP_PORT || (smtpHost === 'smtp.gmail.com' ? 465 : 587));
const smtpSecure =
  process.env.SMTP_SECURE !== undefined && process.env.SMTP_SECURE !== ''
    ? process.env.SMTP_SECURE === 'true'
    : smtpPort === 465;

export const SMTP_CONFIG = {
  host: smtpHost,
  port: smtpPort,
  secure: smtpSecure,
  user: smtpUser,
  pass: smtpPass,
  from: (process.env.SMTP_FROM || process.env.EMAIL_FROM || smtpUser || 'no-reply@cadence-app.local').trim(),
};

const rawWebhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
const webhookSecret = (process.env.EMAIL_WEBHOOK_SECRET || '').trim();

export function isValidHttpsWebhookUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const EMAIL_WEBHOOK_CONFIG = {
  url: isValidHttpsWebhookUrl(rawWebhookUrl) ? rawWebhookUrl : '',
  secret: webhookSecret,
};

export const GMAIL_API_CONFIG = {
  clientId: (process.env.GMAIL_CLIENT_ID || '').trim(),
  clientSecret: (process.env.GMAIL_CLIENT_SECRET || '').trim(),
  refreshToken: (process.env.GMAIL_REFRESH_TOKEN || '').trim(),
  user: (process.env.GMAIL_USER || process.env.EMAIL_FROM || smtpUser || '').trim(),
};

export const RESEND_CONFIG = {
  apiKey: (process.env.RESEND_API_KEY || '').trim(),
  from: (process.env.EMAIL_FROM || process.env.SMTP_FROM || smtpUser || '').trim(),
};

export type EmailProviderType = 'gmail_api' | 'webhook' | 'resend' | 'smtp' | 'none';

export const IS_GMAIL_API_CONFIGURED = Boolean(
  GMAIL_API_CONFIG.clientId && GMAIL_API_CONFIG.clientSecret && GMAIL_API_CONFIG.refreshToken,
);

export const IS_WEBHOOK_CONFIGURED = Boolean(
  EMAIL_WEBHOOK_CONFIG.url && EMAIL_WEBHOOK_CONFIG.secret,
);

export const IS_RESEND_CONFIGURED = Boolean(RESEND_CONFIG.apiKey && RESEND_CONFIG.from);

export const IS_RAW_SMTP_CONFIGURED = Boolean(
  SMTP_CONFIG.host && SMTP_CONFIG.user && SMTP_CONFIG.pass,
);

export const EMAIL_PROVIDER: EmailProviderType = IS_GMAIL_API_CONFIGURED
  ? 'gmail_api'
  : IS_WEBHOOK_CONFIGURED
    ? 'webhook'
    : IS_RESEND_CONFIGURED
      ? 'resend'
      : IS_RAW_SMTP_CONFIGURED
        ? 'smtp'
        : 'none';

export const IS_EMAIL_CONFIGURED = EMAIL_PROVIDER !== 'none';

// Kept for backward compatibility across API routes and UI flags.
export const IS_SMTP_CONFIGURED = IS_EMAIL_CONFIGURED;

export function getAppBaseUrl(req?: {
  headers?: Record<string, string | string[] | undefined>;
  protocol?: string;
  get?: (name: string) => string | undefined;
}): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  if (req && req.headers) {
    const forwardedProto = req.headers['x-forwarded-proto'];
    const rawProto = String(
      Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto || req.protocol || 'http',
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'https' ? 'https' : 'http';
    const forwardedHost = req.headers['x-forwarded-host'];
    const host = String(
      Array.isArray(forwardedHost)
        ? forwardedHost[0]
        : forwardedHost || (typeof req.get === 'function' ? req.get('host') : '') || `localhost:${PORT}`,
    )
      .split(',')[0]
      .trim();
    return `${proto}://${host}`;
  }
  return `http://localhost:${PORT}`;
}

export function buildInternDashboardUrl(
  req?: {
    headers?: Record<string, string | string[] | undefined>;
    protocol?: string;
    get?: (name: string) => string | undefined;
  },
  taskId?: string | null,
): string {
  const base = getAppBaseUrl(req);
  const params = new URLSearchParams({portal: 'intern'});
  if (taskId) params.set('task', taskId);
  return `${base}/?${params.toString()}`;
}

export function buildAdminDashboardUrl(
  req?: {
    headers?: Record<string, string | string[] | undefined>;
    protocol?: string;
    get?: (name: string) => string | undefined;
  },
  taskId?: string | null,
): string {
  const base = getAppBaseUrl(req);
  const params = new URLSearchParams({portal: 'admin'});
  if (taskId) params.set('task', taskId);
  return `${base}/?${params.toString()}`;
}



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
  from: (process.env.SMTP_FROM || smtpUser || 'no-reply@cadence-app.local').trim(),
};

export const IS_SMTP_CONFIGURED = Boolean(
  SMTP_CONFIG.host && SMTP_CONFIG.user && SMTP_CONFIG.pass,
);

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



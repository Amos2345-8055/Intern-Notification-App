import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  UPLOAD_DIR,
} from './config.ts';
import type {AttachmentRecord} from './types.ts';

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, {recursive: true});
}

function sanitizeOriginalName(name: string): string {
  const base = path.basename(name);
  return base.replace(/[^\w.\- ()]/g, '_').slice(0, 180) || 'attachment';
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: MAX_UPLOAD_FILES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          `File type ${ext || '(unknown)'} is not allowed. Accepted: PDF, PNG, JPG, WEBP, TXT, CSV, DOC, DOCX, ZIP.`,
        ),
      );
      return;
    }
    if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error(`MIME type ${file.mimetype} is not allowed.`));
      return;
    }
    cb(null, true);
  },
});

export function filesToAttachments(
  files: Express.Multer.File[] | undefined,
  uploadedBy: string,
): AttachmentRecord[] {
  if (!files || files.length === 0) return [];
  const now = new Date().toISOString();
  return files.map((file) => ({
    id: crypto.randomUUID(),
    originalName: sanitizeOriginalName(file.originalname),
    storedName: path.basename(file.filename),
    mimeType: file.mimetype || 'application/octet-stream',
    size: file.size,
    uploadedBy,
    uploadedAt: now,
  }));
}

export function resolveSafeUploadPath(storedName: string): string | null {
  const base = path.basename(storedName);
  if (!base || base !== storedName) return null;
  const resolved = path.resolve(UPLOAD_DIR, base);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

export function removeStoredFile(storedName: string): void {
  const resolved = resolveSafeUploadPath(storedName);
  if (!resolved) return;
  if (fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup errors on already-removed files
    }
  }
}

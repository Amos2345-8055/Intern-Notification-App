import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type {NextFunction, Request, Response} from 'express';
import {JWT_EXPIRES_IN, JWT_SECRET} from './config.ts';
import {db} from './store.ts';
import {toSafeUser, type SafeUser, type UserRole} from './types.ts';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export interface AuthedRequest extends Request {
  user?: SafeUser;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(
  user: { _id: string; role: UserRole; email: string },
  rememberMe = false,
): string {
  const payload: AuthTokenPayload = {
    sub: user._id,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, JWT_SECRET, {expiresIn: rememberMe ? '7d' : JWT_EXPIRES_IN});
}

export function verifyToken(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded !== 'object' || !decoded || typeof decoded.sub !== 'string') {
      return null;
    }
    const role = (decoded as Record<string, unknown>).role;
    const email = (decoded as Record<string, unknown>).email;
    if ((role !== 'admin' && role !== 'intern') || typeof email !== 'string') {
      return null;
    }
    return {sub: decoded.sub, role, email};
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({error: 'Authentication required'});
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({error: 'Invalid or expired session token'});
    return;
  }
  const user = await db.users.findById(payload.sub);
  if (!user || !user.isActive) {
    res.status(401).json({error: 'Account is inactive or no longer exists'});
    return;
  }
  req.user = toSafeUser(user);
  next();
}

export function requireRole(role: UserRole) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({error: 'Authentication required'});
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({error: 'You do not have permission for this action'});
      return;
    }
    next();
  };
}

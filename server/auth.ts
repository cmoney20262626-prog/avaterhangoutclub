import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { findUserById, toAuthUser } from './db.ts';
import type { AuthUser } from '../shared/types.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function verifyOwnerPasscode(provided: string): boolean {
  const configured = (process.env.OWNER_PASSCODE || '').trim();
  if (!configured) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  uid: string;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const payload: TokenPayload = {
    uid: userId,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): AuthUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }

  if (!payload.uid || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
    return null;
  }

  // Always verify fresh role & ban status from database
  const row = findUserById(payload.uid);
  if (!row) return null;
  return toAuthUser(row);
}

export interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req);
  const user = token ? verifySessionToken(token) : null;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (user.status === 'banned') {
    res.status(403).json({ error: 'Account is banned' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireOwner(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req);
  const user = token ? verifySessionToken(token) : null;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (user.status === 'banned') {
    res.status(403).json({ error: 'Account is banned' });
    return;
  }
  if (user.role !== 'owner') {
    res.status(403).json({ error: 'Owner role required' });
    return;
  }
  req.authUser = user;
  next();
}

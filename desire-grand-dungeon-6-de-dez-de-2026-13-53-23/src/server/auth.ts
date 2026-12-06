import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, type DbUser } from './db';
import type { ConnectionStatus, UserRole } from '../rpg/types';

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  approved: boolean;
  status: ConnectionStatus;
  preferences: {
    wallpaper: string;
    themeAccent: 'gold' | 'crimson' | 'emerald' | 'pearl';
    soundEnabled: boolean;
    sfxVolume: number;
    compactMode: boolean;
    hasCompletedIntro: boolean;
    introSeenCount: number;
    lastInviteVersionSeen: number;
  };
  createdAt: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function mapDbUser(row: Record<string, unknown>): DbUser {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email),
    displayName: String(row.display_name),
    avatarUrl: String(row.avatar_url || ''),
    role: row.role as UserRole,
    approved: Number(row.approved),
    status: (row.status as ConnectionStatus) || 'online',
    passwordHash: String(row.password_hash),
    recoveryCodeHash: String(row.recovery_code_hash || ''),
    preferencesJson: String(row.preferences_json || '{}'),
    createdAt: String(row.created_at),
  };
}

export function toPublicUser(user: DbUser): PublicUser {
  let prefs: Partial<PublicUser['preferences']> = {};
  try {
    prefs = JSON.parse(user.preferencesJson);
  } catch {
    prefs = {};
  }
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    approved: user.approved === 1,
    status: user.status,
    preferences: {
      wallpaper: prefs.wallpaper || 'obsidian-grid',
      themeAccent: prefs.themeAccent || 'gold',
      soundEnabled: prefs.soundEnabled ?? true,
      sfxVolume: prefs.sfxVolume ?? 0.65,
      compactMode: prefs.compactMode ?? false,
      hasCompletedIntro: Boolean(prefs.hasCompletedIntro),
      introSeenCount: Number(prefs.introSeenCount) || 0,
      lastInviteVersionSeen: Number(prefs.lastInviteVersionSeen) || 0,
    },
    createdAt: user.createdAt,
  };
}

export function getConfiguredMasterPasscode(): string {
  const raw = process.env.DGD_MASTER_PASSCODE || process.env.GD_MASTER_PASSCODE || '';
  return raw.trim();
}

export function verifyMasterPasscode(input: unknown): boolean {
  const configured = getConfiguredMasterPasscode();
  if (!configured) return true;
  if (typeof input !== 'string') return false;
  const candidate = input.trim();
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hasAnyMaster(): boolean {
  const row = db.prepare("SELECT 1 FROM users WHERE role = 'mestre' LIMIT 1").get();
  return Boolean(row);
}

export function createSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 14); // 14 dias
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(tokenHash, userId, expires.toISOString(), now.toISOString());
  return rawToken;
}

export function revokeSession(rawToken: string): void {
  const tokenHash = hashToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies.dgd_session) {
    return cookies.dgd_session;
  }
  return null;
}

export function resolveUserFromToken(rawToken: string | null): DbUser | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const sess = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; expires_at: string } | undefined;
  if (!sess) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(sess.user_id) as
    | Record<string, unknown>
    | undefined;
  return userRow ? mapDbUser(userRow) : null;
}

export function setSessionCookie(res: Response, rawToken: string): void {
  res.setHeader(
    'Set-Cookie',
    `dgd_session=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${60 * 60 * 24 * 14}`,
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    'dgd_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0',
  );
}

export interface AuthedRequest extends Request {
  authUser?: DbUser;
  authToken?: string;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  const user = resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  if (user.approved !== 1 && user.role !== 'mestre') {
    res.status(403).json({ error: 'Sua conta ainda aguarda aprovação do Mestre do DGP.' });
    return;
  }
  // CSRF check when mutating via cookie without Bearer header
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !req.headers.authorization &&
    req.headers['x-requested-with'] !== 'DGD-App'
  ) {
    res.status(403).json({ error: 'Cabeçalho de verificação obrigatório ausente.' });
    return;
  }
  req.authUser = user;
  req.authToken = token ?? undefined;
  next();
}

export function requireMaster(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'mestre') {
    res.status(403).json({ error: 'Acesso restrito ao Mestre do Desire Grand Dungeon.' });
    return;
  }
  next();
}

export function isSafeUploadFilename(filename: string): boolean {
  return /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/i.test(filename);
}

export function isValidImageSrc(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/')) {
    return isSafeUploadFilename(url.slice('/uploads/'.length));
  }
  if (url.startsWith('/assets/') || url.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length <= 2_200_000;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateObsToken(token: string | undefined): boolean {
  if (!token) return false;
  const rows = db.prepare('SELECT token_value FROM obs_tokens WHERE is_active = 1').all() as Array<{
    token_value: string;
  }>;
  for (const r of rows) {
    const a = Buffer.from(r.token_value);
    const b = Buffer.from(token);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

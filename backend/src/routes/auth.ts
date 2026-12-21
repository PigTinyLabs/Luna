import { Hono } from 'hono';
import {
  hashPassword,
  requireJwtSecret,
  sha256Hex,
  signAccessJwt,
  verifyPassword,
} from '../crypto';
import { AppHttpError } from '../errors';
import { requireAuth } from '../middleware/auth';
import { mapUserToRemotePayload } from '../types';
import type { AuthVariables, Env, UserRow } from '../types';

export const authRoutes = new Hono<{
  Bindings: Env;
  Variables: AuthVariables;
}>();

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  const parts = email.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1].includes('.')) {
    throw new AppHttpError('AUTH_005', 400);
  }
  return email;
}

async function issueTokens(db: D1Database, userId: string, secret: string) {
  const accessToken = await signAccessJwt(userId, secret);
  const refreshToken = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
  const refreshHash = await sha256Hex(refreshToken);
  const now = Date.now();
  await db
    .prepare(
      'INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(crypto.randomUUID(), userId, refreshHash, now + REFRESH_TTL_MS, now)
    .run();
  return { accessToken, refreshToken };
}

authRoutes.post('/register', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string; locale?: string }>();
  const email = normalizeEmail(body.email || '');
  const password = body.password || '';
  if (password.length < 6) {
    throw new AppHttpError('AUTH_004', 400);
  }
  const locale = body.locale === 'en' ? 'en' : 'vi';

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    throw new AppHttpError('AUTH_002', 409);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const now = Date.now();

  await c.env.DB.prepare(
    `INSERT INTO users (
       id, email, password_hash, gender, theme_background, period_icon,
       average_cycle_length, average_period_length, locale, created_at, updated_at
     ) VALUES (?, ?, ?, 'female', '', '🩸', 28, 5, ?, ?, ?)`
  )
    .bind(id, email, passwordHash, locale, now, now)
    .run();

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(id)
    .first<UserRow>();
  if (!user) {
    throw new AppHttpError('DB_002', 500);
  }

  const tokens = await issueTokens(c.env.DB, id, requireJwtSecret(c.env));
  return c.json({
    ...tokens,
    user: mapUserToRemotePayload(user),
  });
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = normalizeEmail(body.email || '');
  const password = body.password || '';

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?')
    .bind(email)
    .first<UserRow>();
  if (!user) {
    throw new AppHttpError('AUTH_001', 401);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    throw new AppHttpError('AUTH_001', 401);
  }

  const tokens = await issueTokens(c.env.DB, user.id, requireJwtSecret(c.env));
  return c.json({
    ...tokens,
    user: mapUserToRemotePayload(user),
  });
});

authRoutes.post('/refresh', async (c) => {
  const body = await c.req.json<{ refreshToken?: string }>();
  const rawToken = (body.refreshToken || '').trim();
  if (!rawToken) {
    throw new AppHttpError('AUTH_003', 401);
  }

  const tokenHash = await sha256Hex(rawToken);
  const session = await c.env.DB.prepare(
    'SELECT id, user_id, expires_at FROM auth_sessions WHERE refresh_token_hash = ?'
  )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; expires_at: number }>();

  if (!session || session.expires_at < Date.now()) {
    if (session) {
      await c.env.DB.prepare('DELETE FROM auth_sessions WHERE id = ?').bind(session.id).run();
    }
    throw new AppHttpError('AUTH_003', 401);
  }

  await c.env.DB.prepare('DELETE FROM auth_sessions WHERE id = ?').bind(session.id).run();
  const tokens = await issueTokens(c.env.DB, session.user_id, requireJwtSecret(c.env));
  return c.json(tokens);
});

authRoutes.post('/change-password', requireAuth, async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json<{ newPassword?: string }>();
  const newPassword = body.newPassword || '';
  if (newPassword.length < 6) {
    throw new AppHttpError('AUTH_004', 400);
  }
  const passwordHash = await hashPassword(newPassword);
  const now = Date.now();

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
      passwordHash,
      now,
      userId
    ),
    c.env.DB.prepare('DELETE FROM auth_sessions WHERE user_id = ?').bind(userId),
  ]);

  return c.json({ ok: true });
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const body = await c.req.json<{ refreshToken?: string }>().catch(() => ({ refreshToken: '' }));
  const rawToken = (body.refreshToken || '').trim();
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await c.env.DB.prepare('DELETE FROM auth_sessions WHERE refresh_token_hash = ?')
      .bind(tokenHash)
      .run();
  }
  return c.json({ ok: true });
});

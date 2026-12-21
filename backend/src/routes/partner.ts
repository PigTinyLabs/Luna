import { Hono } from 'hono';
import { AppHttpError } from '../errors';
import { requireAuth } from '../middleware/auth';
import { mapUserToRemotePayload } from '../types';
import type { AuthVariables, Env, UserRow } from '../types';

export const partnerRoutes = new Hono<{
  Bindings: Env;
  Variables: AuthVariables;
}>();

partnerRoutes.use('*', requireAuth);

partnerRoutes.post('/link', async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json<{ partnerId?: string; partnerName?: string }>();
  const partnerId = (body.partnerId || '').trim();
  const partnerName = body.partnerName?.trim() || null;

  if (!partnerId) {
    throw new AppHttpError('PARTNER_002', 404);
  }
  if (partnerId === userId) {
    throw new AppHttpError('PARTNER_001', 400);
  }

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(userId)
    .first<UserRow>();
  const partner = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(partnerId)
    .first<UserRow>();

  if (!user) {
    throw new AppHttpError('AUTH_006', 401);
  }
  if (!partner) {
    throw new AppHttpError('PARTNER_002', 404);
  }
  if (user.partner_id || partner.partner_id) {
    throw new AppHttpError('PARTNER_003', 409);
  }

  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE users SET partner_id = ?, partner_name = ?, partner_gender = ?, updated_at = ? WHERE id = ?'
    ).bind(partner.id, partnerName, partner.gender, now, user.id),
    c.env.DB.prepare(
      'UPDATE users SET partner_id = ?, partner_gender = ?, updated_at = ? WHERE id = ?'
    ).bind(user.id, user.gender, now, partner.id),
  ]);

  const updatedUser = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(user.id)
    .first<UserRow>();
  const updatedPartner = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(partner.id)
    .first<UserRow>();

  return c.json({
    user: mapUserToRemotePayload(updatedUser!),
    partner: updatedPartner ? mapUserToRemotePayload(updatedPartner) : null,
  });
});

partnerRoutes.post('/unlink', async (c) => {
  const userId = c.get('userId');
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(userId)
    .first<UserRow>();

  if (!user) {
    throw new AppHttpError('AUTH_006', 401);
  }
  if (!user.partner_id) {
    throw new AppHttpError('PARTNER_004', 400);
  }

  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE users SET partner_id = NULL, partner_name = NULL, partner_gender = NULL, updated_at = ? WHERE id = ?'
    ).bind(now, user.id),
    c.env.DB.prepare(
      'UPDATE users SET partner_id = NULL, partner_name = NULL, partner_gender = NULL, updated_at = ? WHERE id = ?'
    ).bind(now, user.partner_id),
  ]);

  const updatedUser = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(user.id)
    .first<UserRow>();

  return c.json({
    user: mapUserToRemotePayload(updatedUser!),
    partner: null,
  });
});

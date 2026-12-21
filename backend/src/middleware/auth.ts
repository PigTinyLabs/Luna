import type { MiddlewareHandler } from 'hono';
import { requireJwtSecret, verifyAccessJwt } from '../crypto';
import { AppHttpError } from '../errors';
import type { AuthVariables, Env } from '../types';

export const requireAuth: MiddlewareHandler<{
  Bindings: Env;
  Variables: AuthVariables;
}> = async (c, next) => {
  const authHeader = c.req.header('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    throw new AppHttpError('AUTH_003', 401);
  }
  const userId = await verifyAccessJwt(token, requireJwtSecret(c.env));
  if (!userId) {
    throw new AppHttpError('AUTH_003', 401);
  }
  c.set('userId', userId);
  await next();
};

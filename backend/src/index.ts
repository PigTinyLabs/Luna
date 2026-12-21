import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { AppHttpError } from './errors';
import { authRoutes } from './routes/auth';
import { partnerRoutes } from './routes/partner';
import { syncRoutes } from './routes/sync';
import type { AuthVariables, Env } from './types';

const app = new Hono<{
  Bindings: Env;
  Variables: AuthVariables;
}>();

app.use('*', cors());

app.get('/api/health', (c) => {
  return c.json({ ok: true, timestamp: Date.now() });
});

app.route('/api/auth', authRoutes);
app.route('/api/partner', partnerRoutes);
app.route('/api/sync', syncRoutes);

app.onError((err, c) => {
  if (err instanceof AppHttpError) {
    return c.json(
      {
        code: err.code,
        params: err.params,
      },
      err.status as 400
    );
  }
  return c.json({ code: 'SYS_001' }, 500);
});

export default app;

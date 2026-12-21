import { Hono } from 'hono';
import { AppHttpError } from '../errors';
import { requireAuth } from '../middleware/auth';
import {
  mapCycleToRemotePayload,
  mapDailyLogToRemotePayload,
  mapUserToRemotePayload,
} from '../types';
import type { AuthVariables, CycleRow, DailyLogRow, Env, UserRow } from '../types';

export const syncRoutes = new Hono<{
  Bindings: Env;
  Variables: AuthVariables;
}>();

syncRoutes.use('*', requireAuth);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BLEEDING_VALUES = new Set(['light', 'medium', 'heavy']);
const DISCHARGE_VALUES = new Set(['none', 'light', 'creamy', 'eggwhite', 'heavy']);

interface PushMutation {
  entityType: 'profile' | 'cycle' | 'daily_log';
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
}

function isValidIsoDate(raw: string): boolean {
  return ISO_DATE_RE.test(raw);
}

syncRoutes.post('/push', async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json<{ mutations?: PushMutation[] }>();
  const mutations = Array.isArray(body.mutations) ? body.mutations : [];
  const statements: D1PreparedStatement[] = [];
  const now = Date.now();

  const currentUser = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(userId)
    .first<UserRow>();
  if (!currentUser) {
    throw new AppHttpError('AUTH_006', 401);
  }

  for (const item of mutations) {
    if (!item || typeof item.entityId !== 'string' || !item.entityId.trim()) {
      throw new AppHttpError('SYS_002', 400);
    }

    if (item.entityType === 'profile' && item.operation === 'upsert') {
      const p = item.payload || {};
      const gender = p.gender === 'male' ? 'male' : 'female';
      const partnerName = typeof p.partnerName === 'string' ? p.partnerName.trim() || null : null;
      const hasThemeBg = typeof p.themeBackground === 'string';
      const themeBg = hasThemeBg ? String(p.themeBackground) : currentUser.theme_background;
      const periodIcon =
        typeof p.periodIcon === 'string' && p.periodIcon.trim() ? p.periodIcon : '🩸';
      const avgCycle = Number(p.averageCycleLength ?? currentUser.average_cycle_length);
      const avgPeriod = Number(p.averagePeriodLength ?? currentUser.average_period_length);
      if (avgCycle < 18 || avgCycle > 60 || avgPeriod < 2 || avgPeriod > 10) {
        throw new AppHttpError('SETTINGS_001', 400);
      }
      const pregDate =
        typeof p.pregnancyStartDate === 'string' && p.pregnancyStartDate.trim()
          ? p.pregnancyStartDate.trim()
          : null;
      if (pregDate && !isValidIsoDate(pregDate)) {
        throw new AppHttpError('CYCLE_001', 400);
      }
      const locale = p.locale === 'en' ? 'en' : 'vi';
      const updatedAt = Number(p.updatedAt) || now;

      statements.push(
        c.env.DB.prepare(
          `UPDATE users
           SET gender = ?, partner_name = ?, theme_background = ?, period_icon = ?,
               average_cycle_length = ?, average_period_length = ?, pregnancy_start_date = ?,
               locale = ?, updated_at = ?
           WHERE id = ? AND updated_at <= ?`
        ).bind(
          gender,
          partnerName,
          themeBg,
          periodIcon,
          avgCycle,
          avgPeriod,
          pregDate,
          locale,
          updatedAt,
          userId,
          updatedAt
        )
      );

      if (currentUser.partner_id) {
        statements.push(
          c.env.DB.prepare(
            'UPDATE users SET partner_gender = ?, updated_at = ? WHERE id = ? AND updated_at <= ?'
          ).bind(gender, updatedAt, currentUser.partner_id, updatedAt)
        );
      }
    } else if (item.entityType === 'cycle') {
      const p = item.payload || {};
      const updatedAt = Number(p.updatedAt) || now;
      if (item.operation === 'delete') {
        const deletedAt = Number(p.deletedAt) || now;
        statements.push(
          c.env.DB.prepare(
            'UPDATE cycles SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND updated_at <= ?'
          ).bind(deletedAt, updatedAt, item.entityId, userId, updatedAt)
        );
      } else {
        const startDate = String(p.startDate || '').trim();
        if (!isValidIsoDate(startDate)) {
          throw new AppHttpError('CYCLE_001', 400);
        }
        const periodEndDate =
          typeof p.periodEndDate === 'string' && p.periodEndDate.trim()
            ? p.periodEndDate.trim()
            : null;
        if (periodEndDate && !isValidIsoDate(periodEndDate)) {
          throw new AppHttpError('CYCLE_001', 400);
        }
        if (periodEndDate && periodEndDate < startDate) {
          throw new AppHttpError('CYCLE_002', 400);
        }
        const notes = typeof p.notes === 'string' ? p.notes : null;
        statements.push(
          c.env.DB.prepare(
            `UPDATE cycles
             SET deleted_at = ?, updated_at = ?
             WHERE user_id = ? AND start_date = ? AND id != ? AND deleted_at IS NULL AND updated_at <= ?`
          ).bind(updatedAt, updatedAt, userId, startDate, item.entityId, updatedAt)
        );
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO cycles (id, user_id, start_date, period_end_date, notes, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(id) DO UPDATE SET
               start_date = excluded.start_date,
               period_end_date = excluded.period_end_date,
               notes = excluded.notes,
               updated_at = excluded.updated_at,
               deleted_at = NULL
             WHERE cycles.user_id = excluded.user_id AND excluded.updated_at >= cycles.updated_at`
          ).bind(item.entityId, userId, startDate, periodEndDate, notes, updatedAt, updatedAt)
        );
      }
    } else if (item.entityType === 'daily_log') {
      const p = item.payload || {};
      const updatedAt = Number(p.updatedAt) || now;
      if (item.operation === 'delete') {
        const deletedAt = Number(p.deletedAt) || now;
        statements.push(
          c.env.DB.prepare(
            'UPDATE daily_logs SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND updated_at <= ?'
          ).bind(deletedAt, updatedAt, item.entityId, userId, updatedAt)
        );
      } else {
        const logDate = String(p.logDate || '').trim();
        if (!isValidIsoDate(logDate)) {
          throw new AppHttpError('LOG_001', 400);
        }
        const bleeding =
          typeof p.bleeding === 'string' && p.bleeding.trim() ? p.bleeding.trim() : null;
        if (bleeding && !BLEEDING_VALUES.has(bleeding)) {
          throw new AppHttpError('LOG_002', 400);
        }
        const discharge =
          typeof p.discharge === 'string' && p.discharge.trim() ? p.discharge.trim() : null;
        if (discharge && !DISCHARGE_VALUES.has(discharge)) {
          throw new AppHttpError('LOG_002', 400);
        }
        const symptomsJson = JSON.stringify(Array.isArray(p.symptoms) ? p.symptoms : []);
        const moodsJson = JSON.stringify(Array.isArray(p.moods) ? p.moods : []);
        const notes = typeof p.notes === 'string' ? p.notes : '';
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO daily_logs (
               id, user_id, log_date, bleeding, discharge, symptoms_json, moods_json, notes,
               created_at, updated_at, deleted_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(user_id, log_date) WHERE deleted_at IS NULL DO UPDATE SET
               bleeding = excluded.bleeding,
               discharge = excluded.discharge,
               symptoms_json = excluded.symptoms_json,
               moods_json = excluded.moods_json,
               notes = excluded.notes,
               updated_at = excluded.updated_at
             WHERE daily_logs.user_id = excluded.user_id AND excluded.updated_at >= daily_logs.updated_at`
          ).bind(
            item.entityId,
            userId,
            logDate,
            bleeding,
            discharge,
            symptomsJson,
            moodsJson,
            notes,
            updatedAt,
            updatedAt
          )
        );
      }
    }
  }

  if (statements.length > 0) {
    await c.env.DB.batch(statements);
  }

  return c.json({
    applied: statements.length,
    serverTime: Date.now(),
  });
});

syncRoutes.get('/pull', async (c) => {
  const userId = c.get('userId');
  const rawSince = Number(c.req.query('since') || '0');
  const since = Number.isFinite(rawSince) && rawSince > 0 ? Math.floor(rawSince) : 0;

  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(userId)
    .first<UserRow>();
  if (!user) {
    throw new AppHttpError('AUTH_006', 401);
  }

  const queries: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'SELECT * FROM cycles WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC'
    ).bind(userId, since),
    c.env.DB.prepare(
      'SELECT * FROM daily_logs WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC'
    ).bind(userId, since),
  ];

  if (user.partner_id) {
    queries.push(
      c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.partner_id),
      c.env.DB.prepare(
        'SELECT * FROM cycles WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC'
      ).bind(user.partner_id, since),
      c.env.DB.prepare(
        'SELECT * FROM daily_logs WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC'
      ).bind(user.partner_id, since)
    );
  }

  const batchResults = await c.env.DB.batch(queries);
  const userCycles = (batchResults[0]?.results || []) as CycleRow[];
  const userLogs = (batchResults[1]?.results || []) as DailyLogRow[];
  const partner = user.partner_id
    ? ((batchResults[2]?.results?.[0] as UserRow | undefined) ?? null)
    : null;
  const partnerCycles = user.partner_id
    ? ((batchResults[3]?.results || []) as CycleRow[])
    : [];
  const partnerLogs = user.partner_id
    ? ((batchResults[4]?.results || []) as DailyLogRow[])
    : [];

  return c.json({
    serverTime: Date.now(),
    user: mapUserToRemotePayload(user),
    partner: partner ? mapUserToRemotePayload(partner) : null,
    cycles: [...userCycles, ...partnerCycles].map(mapCycleToRemotePayload),
    dailyLogs: [...userLogs, ...partnerLogs].map(mapDailyLogToRemotePayload),
  });
});

export type ErrorCode =
  | 'AUTH_001'
  | 'AUTH_002'
  | 'AUTH_003'
  | 'AUTH_004'
  | 'AUTH_005'
  | 'AUTH_006'
  | 'CYCLE_001'
  | 'CYCLE_002'
  | 'CYCLE_003'
  | 'CYCLE_004'
  | 'CYCLE_005'
  | 'CYCLE_006'
  | 'LOG_001'
  | 'LOG_002'
  | 'PARTNER_001'
  | 'PARTNER_002'
  | 'PARTNER_003'
  | 'PARTNER_004'
  | 'SETTINGS_001'
  | 'SETTINGS_002'
  | 'DB_001'
  | 'DB_002'
  | 'SYNC_001'
  | 'SYNC_002'
  | 'SYS_001'
  | 'SYS_002';

export interface AppErrorShape {
  code: ErrorCode;
  params?: Record<string, string>;
}

const VALID_CODES = new Set<string>([
  'AUTH_001',
  'AUTH_002',
  'AUTH_003',
  'AUTH_004',
  'AUTH_005',
  'AUTH_006',
  'CYCLE_001',
  'CYCLE_002',
  'CYCLE_003',
  'CYCLE_004',
  'CYCLE_005',
  'CYCLE_006',
  'LOG_001',
  'LOG_002',
  'PARTNER_001',
  'PARTNER_002',
  'PARTNER_003',
  'PARTNER_004',
  'SETTINGS_001',
  'SETTINGS_002',
  'DB_001',
  'DB_002',
  'SYNC_001',
  'SYNC_002',
  'SYS_001',
  'SYS_002',
]);

export function createAppError(code: ErrorCode, params?: Record<string, string>): AppErrorShape {
  return params ? { code, params } : { code };
}

export function normalizeError(err: unknown): AppErrorShape {
  if (err && typeof err === 'object' && 'code' in err) {
    const rawCode = String((err as { code: unknown }).code);
    if (VALID_CODES.has(rawCode)) {
      const rawParams = (err as { params?: Record<string, string> }).params;
      return {
        code: rawCode as ErrorCode,
        params: rawParams,
      };
    }
  }
  if (typeof err === 'string') {
    try {
      const parsed = JSON.parse(err) as unknown;
      if (parsed && typeof parsed === 'object' && 'code' in parsed) {
        return normalizeError(parsed);
      }
    } catch {
      if (VALID_CODES.has(err)) {
        return { code: err as ErrorCode };
      }
    }
  }
  return { code: 'SYS_001' };
}

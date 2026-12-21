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

export class AppHttpError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly params?: Record<string, string>;

  constructor(code: ErrorCode, status = 400, params?: Record<string, string>) {
    super(code);
    this.code = code;
    this.status = status;
    this.params = params;
  }
}

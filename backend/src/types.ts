export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
}

export interface AuthVariables {
  userId: string;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  gender: 'female' | 'male';
  partner_id: string | null;
  partner_name: string | null;
  partner_gender: 'female' | 'male' | null;
  theme_background: string;
  period_icon: string;
  average_cycle_length: number;
  average_period_length: number;
  pregnancy_start_date: string | null;
  locale: 'vi' | 'en';
  created_at: number;
  updated_at: number;
}

export interface CycleRow {
  id: string;
  user_id: string;
  start_date: string;
  period_end_date: string | null;
  notes: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface DailyLogRow {
  id: string;
  user_id: string;
  log_date: string;
  bleeding: string | null;
  discharge: string | null;
  symptoms_json: string;
  moods_json: string;
  notes: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export function mapUserToRemotePayload(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    gender: row.gender,
    partnerId: row.partner_id,
    partnerName: row.partner_name,
    partnerGender: row.partner_gender,
    themeBackground: row.theme_background,
    periodIcon: row.period_icon,
    averageCycleLength: row.average_cycle_length,
    averagePeriodLength: row.average_period_length,
    pregnancyStartDate: row.pregnancy_start_date,
    locale: row.locale,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCycleToRemotePayload(row: CycleRow) {
  return {
    id: row.id,
    userId: row.user_id,
    startDate: row.start_date,
    periodEndDate: row.period_end_date,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function mapDailyLogToRemotePayload(row: DailyLogRow) {
  return {
    id: row.id,
    userId: row.user_id,
    logDate: row.log_date,
    bleeding: row.bleeding,
    discharge: row.discharge,
    symptoms: JSON.parse(row.symptoms_json || '[]') as string[],
    moods: JSON.parse(row.moods_json || '[]') as string[],
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

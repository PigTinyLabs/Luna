import { invokeCommand } from './bridge';
import type { DailyLogRecord, SaveDailyLogInput } from '../types/domain';

export function getDailyLog(
  logDate: string,
  targetUserId?: string
): Promise<DailyLogRecord | null> {
  return invokeCommand<DailyLogRecord | null>('get_daily_log', { logDate, targetUserId });
}

export function getAllDailyLogs(targetUserId?: string): Promise<DailyLogRecord[]> {
  return invokeCommand<DailyLogRecord[]>('get_all_daily_logs', { targetUserId });
}

export function saveDailyLog(input: SaveDailyLogInput): Promise<DailyLogRecord> {
  return invokeCommand<DailyLogRecord>('save_daily_log', { input });
}

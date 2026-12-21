import { invokeCommand } from './bridge';
import type {
  CycleRecord,
  DayEvaluation,
  HomeOverview,
  InsightsReport,
} from '../types/domain';

export function getHomeOverview(params: {
  targetUserId?: string;
  selectedDate: string;
  weekStart: string;
  today: string;
}): Promise<HomeOverview> {
  return invokeCommand<HomeOverview>('get_home_overview', params);
}

export function getCalendarRange(params: {
  targetUserId?: string;
  rangeStart: string;
  rangeEnd: string;
  today: string;
}): Promise<DayEvaluation[]> {
  return invokeCommand<DayEvaluation[]>('get_calendar_range', params);
}

export function getInsightsReport(params: {
  targetUserId?: string;
  today: string;
}): Promise<InsightsReport> {
  return invokeCommand<InsightsReport>('get_insights_report', params);
}

export function getAllCycles(targetUserId?: string): Promise<CycleRecord[]> {
  return invokeCommand<CycleRecord[]>('get_all_cycles', { targetUserId });
}

export function startNewCycle(startDate: string): Promise<CycleRecord> {
  return invokeCommand<CycleRecord>('start_new_cycle', { startDate });
}

export function addHistoricalCyclesByStarts(startDates: string[]): Promise<CycleRecord[]> {
  return invokeCommand<CycleRecord[]>('add_historical_cycles_by_starts', { startDates });
}

export function addHistoricalCyclesByPeriodDays(selectedDates: string[]): Promise<CycleRecord[]> {
  return invokeCommand<CycleRecord[]>('add_historical_cycles_by_period_days', { selectedDates });
}

export function deleteCycle(cycleId: string): Promise<void> {
  return invokeCommand<void>('delete_cycle', { cycleId });
}

export type LocaleCode = 'vi' | 'en';

export type Gender = 'female' | 'male';

export type BleedingLevel = 'light' | 'medium' | 'heavy';

export type DischargeLevel = 'none' | 'light' | 'creamy' | 'eggwhite' | 'heavy';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type DayStatus =
  | 'pregnant'
  | 'menstruating'
  | 'predictedPeriod'
  | 'late'
  | 'ovulation'
  | 'fertileHigh'
  | 'fertileLow'
  | 'safe'
  | 'unknown';

export interface UserProfile {
  id: string;
  email: string;
  gender: Gender;
  partnerId: string | null;
  partnerName: string | null;
  partnerGender: Gender | null;
  themeBackground: string;
  customBgDataUrl: string | null;
  periodIcon: string;
  averageCycleLength: number;
  averagePeriodLength: number;
  pregnancyStartDate: string | null;
  locale: LocaleCode;
}

export interface SyncConfig {
  apiBaseUrl: string;
  lastSyncAt: number;
  pendingCount: number;
  isCloudAuthenticated: boolean;
}

export interface SessionState {
  currentUser: UserProfile | null;
  sync: SyncConfig;
}

export interface CycleRecord {
  id: string;
  startDate: string;
  periodEndDate: string | null;
  notes: string | null;
}

export interface DailyLogRecord {
  id: string;
  logDate: string;
  bleeding: BleedingLevel | null;
  discharge: DischargeLevel | null;
  symptoms: string[];
  moods: string[];
  notes: string;
}

export interface PregnancyInfo {
  startDate: string;
  weeks: number;
  extraDays: number;
}

export interface SmartPrediction {
  nextPeriodStart: string;
  ovulationDate: string;
  fertileWindowStart: string;
  fertileWindowEnd: string;
  averageCycleLength: number;
  averagePeriodLength: number;
  isIrregular: boolean;
  confidence: ConfidenceLevel;
  daysUntilNextPeriod: number;
}

export interface NextEvents {
  nextPeriodDate: string | null;
  nextOvulationDate: string | null;
  daysUntilNextPeriod: number | null;
  daysUntilNextOvulation: number | null;
  isLate: boolean;
  lateDays: number;
}

export interface DayEvaluation {
  date: string;
  status: DayStatus;
  cycleDay: number;
  isPredicted: boolean;
  pregnancy: PregnancyInfo | null;
}

export interface CycleSummaryMetrics {
  previousCycleLength: number;
  previousPeriodLength: number;
  minCycleLength: number;
  maxCycleLength: number;
  isPreviousCycleNormal: boolean;
  isPreviousPeriodNormal: boolean;
  isRegular: boolean;
}

export interface CycleTrendPoint {
  startDate: string;
  length: number;
  isCurrent: boolean;
  isAbnormal: boolean;
}

export interface CycleHistoryBar {
  id: string;
  startDate: string;
  endDate: string;
  length: number;
  year: number;
  isCurrent: boolean;
}

export interface FrequencyItem {
  key: string;
  count: number;
}

export interface InsightsReport {
  prediction: SmartPrediction | null;
  healthScore: number;
  recordedCyclesCount: number;
  historyBars: CycleHistoryBar[];
  topSymptoms: FrequencyItem[];
  topMoods: FrequencyItem[];
}

export interface HomeOverview {
  prediction: SmartPrediction | null;
  selectedDay: DayEvaluation;
  nextEvents: NextEvents;
  stripDays: DayEvaluation[];
  summaryMetrics: CycleSummaryMetrics | null;
  trendPoints: CycleTrendPoint[];
  totalValidCyclesForTrend: number;
}

export interface ImportSummary {
  cyclesImported: number;
  dailyLogsImported: number;
}

export interface UpdateProfileInput {
  gender?: Gender;
  partnerName?: string;
  themeBackground?: string;
  periodIcon?: string;
  averageCycleLength?: number;
  averagePeriodLength?: number;
  pregnancyStartDate?: string | null;
  locale?: LocaleCode;
}

export interface SaveDailyLogInput {
  logDate: string;
  bleeding: BleedingLevel | null;
  discharge: DischargeLevel | null;
  symptoms: string[];
  moods: string[];
  notes: string;
}

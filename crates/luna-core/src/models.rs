use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Gender {
    Female,
    Male,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BleedingLevel {
    Light,
    Medium,
    Heavy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DischargeLevel {
    None,
    Light,
    Creamy,
    Eggwhite,
    Heavy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConfidenceLevel {
    High,
    Medium,
    Low,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DayStatus {
    Pregnant,
    Menstruating,
    PredictedPeriod,
    Late,
    Ovulation,
    FertileHigh,
    FertileLow,
    Safe,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSettings {
    pub average_cycle_length: u16,
    pub average_period_length: u16,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            average_cycle_length: 28,
            average_period_length: 5,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CycleRecord {
    pub id: String,
    pub start_date: String,
    pub period_end_date: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedCycle {
    pub id: String,
    pub start_date: NaiveDate,
    pub period_end_date: Option<NaiveDate>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyLogRecord {
    pub id: String,
    pub log_date: String,
    pub bleeding: Option<BleedingLevel>,
    pub discharge: Option<DischargeLevel>,
    pub symptoms: Vec<String>,
    pub moods: Vec<String>,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PregnancyInfo {
    pub start_date: String,
    pub weeks: i64,
    pub extra_days: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartPrediction {
    pub next_period_start: String,
    pub ovulation_date: String,
    pub fertile_window_start: String,
    pub fertile_window_end: String,
    pub average_cycle_length: u16,
    pub average_period_length: u16,
    pub is_irregular: bool,
    pub confidence: ConfidenceLevel,
    pub days_until_next_period: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FutureCycle {
    pub start_date: String,
    pub period_end_date: String,
    pub ovulation_date: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NextEvents {
    pub next_period_date: Option<String>,
    pub next_ovulation_date: Option<String>,
    pub days_until_next_period: Option<i64>,
    pub days_until_next_ovulation: Option<i64>,
    pub is_late: bool,
    pub late_days: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayEvaluation {
    pub date: String,
    pub status: DayStatus,
    pub cycle_day: i64,
    pub is_predicted: bool,
    pub pregnancy: Option<PregnancyInfo>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CycleSummaryMetrics {
    pub previous_cycle_length: i64,
    pub previous_period_length: i64,
    pub min_cycle_length: i64,
    pub max_cycle_length: i64,
    pub is_previous_cycle_normal: bool,
    pub is_previous_period_normal: bool,
    pub is_regular: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CycleTrendPoint {
    pub start_date: String,
    pub length: i64,
    pub is_current: bool,
    pub is_abnormal: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CycleHistoryBar {
    pub id: String,
    pub start_date: String,
    pub end_date: String,
    pub length: i64,
    pub year: i32,
    pub is_current: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FrequencyItem {
    pub key: String,
    pub count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InsightsReport {
    pub prediction: Option<SmartPrediction>,
    pub health_score: i64,
    pub recorded_cycles_count: usize,
    pub history_bars: Vec<CycleHistoryBar>,
    pub top_symptoms: Vec<FrequencyItem>,
    pub top_moods: Vec<FrequencyItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HomeOverview {
    pub prediction: Option<SmartPrediction>,
    pub selected_day: DayEvaluation,
    pub next_events: NextEvents,
    pub strip_days: Vec<DayEvaluation>,
    pub summary_metrics: Option<CycleSummaryMetrics>,
    pub trend_points: Vec<CycleTrendPoint>,
    pub total_valid_cycles_for_trend: usize,
}

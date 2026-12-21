use crate::error::{AppError, AppResult, ErrorCode};
use crate::models::PregnancyInfo;
use chrono::{Duration, NaiveDate};

pub const PREGNANCY_TOTAL_DAYS: i64 = 280;

pub fn parse_iso_date(value: &str, code: ErrorCode) -> AppResult<NaiveDate> {
    NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d").map_err(|_| AppError::new(code))
}

pub fn format_iso_date(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

pub fn days_between(from: NaiveDate, to: NaiveDate) -> i64 {
    (to - from).num_days()
}

pub fn add_days(date: NaiveDate, days: i64) -> NaiveDate {
    date + Duration::days(days)
}

pub fn is_between_inclusive(target: NaiveDate, start: NaiveDate, end: NaiveDate) -> bool {
    target >= start && target <= end
}

pub fn evaluate_pregnancy(
    date: NaiveDate,
    pregnancy_start: Option<NaiveDate>,
) -> Option<PregnancyInfo> {
    let start = pregnancy_start?;
    let end = add_days(start, PREGNANCY_TOTAL_DAYS);
    if !is_between_inclusive(date, start, end) {
        return None;
    }
    let elapsed = days_between(start, date);
    Some(PregnancyInfo {
        start_date: format_iso_date(start),
        weeks: elapsed / 7,
        extra_days: elapsed % 7,
    })
}

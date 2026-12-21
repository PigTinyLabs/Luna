use crate::date_utils::{days_between, format_iso_date, parse_iso_date};
use crate::error::{AppError, AppResult, ErrorCode};
use crate::models::{CycleRecord, UserSettings};
use chrono::NaiveDate;

pub const MIN_CYCLE_LENGTH_SETTING: u16 = 18;
pub const MAX_CYCLE_LENGTH_SETTING: u16 = 60;
pub const MIN_PERIOD_LENGTH_SETTING: u16 = 2;
pub const MAX_PERIOD_LENGTH_SETTING: u16 = 10;
pub const MAX_PERIOD_DURATION_DAYS: i64 = 14;
pub const MAX_PERIOD_CLUSTER_GAP_DAYS: i64 = 2;

pub fn validate_settings(settings: &UserSettings) -> AppResult<()> {
    if settings.average_cycle_length < MIN_CYCLE_LENGTH_SETTING
        || settings.average_cycle_length > MAX_CYCLE_LENGTH_SETTING
        || settings.average_period_length < MIN_PERIOD_LENGTH_SETTING
        || settings.average_period_length > MAX_PERIOD_LENGTH_SETTING
    {
        return Err(AppError::new(ErrorCode::Settings001));
    }
    Ok(())
}

pub fn validate_cycle_dates(
    start_date: &str,
    period_end_date: Option<&str>,
) -> AppResult<(NaiveDate, Option<NaiveDate>)> {
    let start = parse_iso_date(start_date, ErrorCode::Cycle001)?;
    let end = match period_end_date {
        Some(raw) if !raw.trim().is_empty() => {
            let parsed = parse_iso_date(raw, ErrorCode::Cycle001)?;
            if parsed < start {
                return Err(AppError::new(ErrorCode::Cycle002));
            }
            let span = days_between(start, parsed) + 1;
            if span > MAX_PERIOD_DURATION_DAYS {
                return Err(AppError::new(ErrorCode::Cycle004));
            }
            Some(parsed)
        }
        _ => None,
    };
    Ok((start, end))
}

pub fn validate_cycle_uniqueness(
    new_start: NaiveDate,
    new_end: Option<NaiveDate>,
    existing: &[CycleRecord],
    exclude_id: Option<&str>,
) -> AppResult<()> {
    let effective_new_end = new_end.unwrap_or(new_start);
    for item in existing {
        if let Some(ex_id) = exclude_id {
            if item.id == ex_id {
                continue;
            }
        }
        let ex_start = parse_iso_date(&item.start_date, ErrorCode::Cycle001)?;
        if ex_start == new_start {
            return Err(AppError::new(ErrorCode::Cycle003));
        }
        let ex_end = match &item.period_end_date {
            Some(raw) => parse_iso_date(raw, ErrorCode::Cycle001)?,
            None => ex_start,
        };
        if new_start <= ex_end && effective_new_end >= ex_start {
            return Err(AppError::new(ErrorCode::Cycle004));
        }
    }
    Ok(())
}

pub fn group_selected_period_dates(dates: &[String]) -> AppResult<Vec<(String, String)>> {
    if dates.is_empty() {
        return Ok(Vec::new());
    }
    let mut parsed: Vec<NaiveDate> = dates
        .iter()
        .map(|raw| parse_iso_date(raw, ErrorCode::Cycle001))
        .collect::<AppResult<Vec<_>>>()?;
    parsed.sort();
    parsed.dedup();

    let mut groups: Vec<(NaiveDate, NaiveDate)> = Vec::new();
    let mut current_start = parsed[0];
    let mut current_end = parsed[0];

    for day in parsed.into_iter().skip(1) {
        if days_between(current_end, day) <= MAX_PERIOD_CLUSTER_GAP_DAYS {
            current_end = day;
        } else {
            if days_between(current_start, current_end) + 1 > MAX_PERIOD_DURATION_DAYS {
                return Err(AppError::new(ErrorCode::Cycle004));
            }
            groups.push((current_start, current_end));
            current_start = day;
            current_end = day;
        }
    }

    if days_between(current_start, current_end) + 1 > MAX_PERIOD_DURATION_DAYS {
        return Err(AppError::new(ErrorCode::Cycle004));
    }
    groups.push((current_start, current_end));

    Ok(groups
        .into_iter()
        .map(|(s, e)| (format_iso_date(s), format_iso_date(e)))
        .collect())
}

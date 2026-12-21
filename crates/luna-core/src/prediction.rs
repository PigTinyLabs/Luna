use crate::date_utils::{add_days, days_between, format_iso_date, parse_iso_date};
use crate::error::{AppResult, ErrorCode};
use crate::models::{
    ConfidenceLevel, CycleRecord, FutureCycle, ParsedCycle, SmartPrediction, UserSettings,
};
use crate::validation::{
    MAX_CYCLE_LENGTH_SETTING, MAX_PERIOD_LENGTH_SETTING, MIN_CYCLE_LENGTH_SETTING,
    MIN_PERIOD_LENGTH_SETTING,
};
use chrono::NaiveDate;

pub const MIN_VALID_CYCLE_INTERVAL: i64 = 16;
pub const MAX_VALID_CYCLE_INTERVAL: i64 = 59;
pub const RECENT_WINDOW_SIZE: usize = 6;
pub const IRREGULAR_STD_DEV_THRESHOLD: f64 = 7.0;
pub const LUTEAL_PHASE_DAYS: i64 = 14;

#[derive(Debug, Clone)]
pub struct InternalPrediction {
    pub next_period_start: NaiveDate,
    pub ovulation_date: NaiveDate,
    pub fertile_window_start: NaiveDate,
    pub fertile_window_end: NaiveDate,
    pub average_cycle_length: u16,
    pub average_period_length: u16,
    pub is_irregular: bool,
    pub confidence: ConfidenceLevel,
    pub days_until_next_period: i64,
}

impl InternalPrediction {
    pub fn into_public(self) -> SmartPrediction {
        SmartPrediction {
            next_period_start: format_iso_date(self.next_period_start),
            ovulation_date: format_iso_date(self.ovulation_date),
            fertile_window_start: format_iso_date(self.fertile_window_start),
            fertile_window_end: format_iso_date(self.fertile_window_end),
            average_cycle_length: self.average_cycle_length,
            average_period_length: self.average_period_length,
            is_irregular: self.is_irregular,
            confidence: self.confidence,
            days_until_next_period: self.days_until_next_period,
        }
    }
}

pub fn sort_and_parse_cycles(cycles: &[CycleRecord]) -> AppResult<Vec<ParsedCycle>> {
    let mut parsed: Vec<ParsedCycle> = Vec::with_capacity(cycles.len());
    for item in cycles {
        let start = parse_iso_date(&item.start_date, ErrorCode::Cycle001)?;
        let period_end = match &item.period_end_date {
            Some(raw) if !raw.trim().is_empty() => {
                Some(parse_iso_date(raw, ErrorCode::Cycle001)?)
            }
            _ => None,
        };
        parsed.push(ParsedCycle {
            id: item.id.clone(),
            start_date: start,
            period_end_date: period_end,
        });
    }
    parsed.sort_by_key(|c| c.start_date);
    let mut deduped: Vec<ParsedCycle> = Vec::with_capacity(parsed.len());
    for item in parsed {
        if let Some(last) = deduped.last_mut() {
            if last.start_date == item.start_date {
                if last.period_end_date.is_none() && item.period_end_date.is_some() {
                    *last = item;
                }
                continue;
            }
        }
        deduped.push(item);
    }
    Ok(deduped)
}

pub fn valid_cycle_intervals(sorted: &[ParsedCycle]) -> Vec<i64> {
    let mut intervals = Vec::new();
    for pair in sorted.windows(2) {
        let len = days_between(pair[0].start_date, pair[1].start_date);
        if (MIN_VALID_CYCLE_INTERVAL..=MAX_VALID_CYCLE_INTERVAL).contains(&len) {
            intervals.push(len);
        }
    }
    intervals
}

pub fn compute_weighted_cycle_stats(
    sorted: &[ParsedCycle],
    settings: &UserSettings,
) -> (u16, bool, ConfidenceLevel, Vec<i64>) {
    let intervals = valid_cycle_intervals(sorted);
    if intervals.is_empty() {
        return (
            settings.average_cycle_length,
            false,
            ConfidenceLevel::Low,
            intervals,
        );
    }

    let start_idx = intervals.len().saturating_sub(RECENT_WINDOW_SIZE);
    let recent = &intervals[start_idx..];
    let mut weighted_sum: i64 = 0;
    let mut total_weight: i64 = 0;
    for (idx, &len) in recent.iter().enumerate() {
        let weight = (idx + 1) as i64;
        weighted_sum += len * weight;
        total_weight += weight;
    }

    let avg = ((weighted_sum as f64) / (total_weight as f64)).round() as u16;
    let clamped_avg = avg.clamp(MIN_CYCLE_LENGTH_SETTING, MAX_CYCLE_LENGTH_SETTING);

    let count = intervals.len() as f64;
    let mean = intervals.iter().sum::<i64>() as f64 / count;
    let variance = intervals
        .iter()
        .map(|&l| {
            let diff = l as f64 - mean;
            diff * diff
        })
        .sum::<f64>()
        / count;
    let std_dev = variance.sqrt();
    let is_irregular = std_dev > IRREGULAR_STD_DEV_THRESHOLD;

    let confidence = if intervals.len() >= 6 {
        ConfidenceLevel::High
    } else if intervals.len() >= 3 {
        ConfidenceLevel::Medium
    } else {
        ConfidenceLevel::Low
    };

    (clamped_avg, is_irregular, confidence, intervals)
}

pub fn compute_weighted_period_length(sorted: &[ParsedCycle], settings: &UserSettings) -> u16 {
    let mut durations: Vec<i64> = Vec::new();
    for cycle in sorted {
        if let Some(end) = cycle.period_end_date {
            let span = days_between(cycle.start_date, end) + 1;
            if (MIN_PERIOD_LENGTH_SETTING as i64..=MAX_PERIOD_LENGTH_SETTING as i64).contains(&span)
            {
                durations.push(span);
            }
        }
    }
    if durations.is_empty() {
        return settings.average_period_length;
    }

    let start_idx = durations.len().saturating_sub(RECENT_WINDOW_SIZE);
    let recent = &durations[start_idx..];
    let mut weighted_sum: i64 = 0;
    let mut total_weight: i64 = 0;
    for (idx, &len) in recent.iter().enumerate() {
        let weight = (idx + 1) as i64;
        weighted_sum += len * weight;
        total_weight += weight;
    }

    let avg = ((weighted_sum as f64) / (total_weight as f64)).round() as u16;
    avg.clamp(MIN_PERIOD_LENGTH_SETTING, MAX_PERIOD_LENGTH_SETTING)
}

pub fn compute_internal_prediction(
    sorted: &[ParsedCycle],
    settings: &UserSettings,
    today: NaiveDate,
) -> Option<InternalPrediction> {
    let last = sorted.last()?;
    let (avg_cycle, is_irregular, confidence, _) = compute_weighted_cycle_stats(sorted, settings);
    let avg_period = compute_weighted_period_length(sorted, settings);

    let next_period_start = add_days(last.start_date, avg_cycle as i64);
    let ovulation_date = add_days(next_period_start, -LUTEAL_PHASE_DAYS);
    let fertile_window_start = add_days(ovulation_date, -5);
    let fertile_window_end = add_days(ovulation_date, 1);
    let days_until_next_period = days_between(today, next_period_start);

    Some(InternalPrediction {
        next_period_start,
        ovulation_date,
        fertile_window_start,
        fertile_window_end,
        average_cycle_length: avg_cycle,
        average_period_length: avg_period,
        is_irregular,
        confidence,
        days_until_next_period,
    })
}

pub fn calculate_smart_predictions(
    cycles: &[CycleRecord],
    settings: &UserSettings,
    today: NaiveDate,
) -> AppResult<Option<SmartPrediction>> {
    let sorted = sort_and_parse_cycles(cycles)?;
    Ok(compute_internal_prediction(&sorted, settings, today).map(InternalPrediction::into_public))
}

pub fn predict_future_cycles(
    cycles: &[CycleRecord],
    settings: &UserSettings,
    today: NaiveDate,
    count: usize,
) -> AppResult<Vec<FutureCycle>> {
    let sorted = sort_and_parse_cycles(cycles)?;
    let Some(pred) = compute_internal_prediction(&sorted, settings, today) else {
        return Ok(Vec::new());
    };
    let last_start = sorted.last().map(|c| c.start_date).unwrap_or(today);
    let avg_cycle = pred.average_cycle_length as i64;
    let avg_period = pred.average_period_length as i64;
    let mut future = Vec::with_capacity(count);
    for idx in 1..=count {
        let start = add_days(last_start, avg_cycle * (idx as i64));
        let period_end = add_days(start, avg_period - 1);
        let ovulation = add_days(start, avg_cycle - LUTEAL_PHASE_DAYS);
        future.push(FutureCycle {
            start_date: format_iso_date(start),
            period_end_date: format_iso_date(period_end),
            ovulation_date: format_iso_date(ovulation),
        });
    }
    Ok(future)
}

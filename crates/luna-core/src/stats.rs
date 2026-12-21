use crate::date_utils::{add_days, days_between, format_iso_date, parse_iso_date};
use crate::error::{AppError, AppResult, ErrorCode};
use crate::models::{
    ConfidenceLevel, CycleHistoryBar, CycleRecord, CycleSummaryMetrics, CycleTrendPoint,
    DailyLogRecord, DayEvaluation, FrequencyItem, HomeOverview, InsightsReport, ParsedCycle,
    UserSettings,
};
use crate::prediction::{
    compute_internal_prediction, compute_weighted_cycle_stats, sort_and_parse_cycles,
    MAX_VALID_CYCLE_INTERVAL, MIN_VALID_CYCLE_INTERVAL, RECENT_WINDOW_SIZE,
};
use crate::status::{compute_next_events_parsed, evaluate_day_status_parsed};
use chrono::{Datelike, NaiveDate};
use std::collections::HashMap;

pub const ABNORMAL_TREND_DIFF_DAYS: i64 = 5;

pub fn compute_summary_metrics(
    sorted: &[ParsedCycle],
    settings: &UserSettings,
) -> Option<CycleSummaryMetrics> {
    if sorted.len() < 2 {
        return None;
    }
    let current = &sorted[sorted.len() - 1];
    let prev = &sorted[sorted.len() - 2];

    let previous_cycle_length = days_between(prev.start_date, current.start_date);
    let previous_period_length = match prev.period_end_date {
        Some(end) => {
            let span = days_between(prev.start_date, end) + 1;
            if (2..=14).contains(&span) {
                span
            } else {
                settings.average_period_length as i64
            }
        }
        None => settings.average_period_length as i64,
    };

    let (_, _, _, valid_lengths) = compute_weighted_cycle_stats(sorted, settings);
    let min_cycle_length = valid_lengths.iter().copied().min().unwrap_or(previous_cycle_length);
    let max_cycle_length = valid_lengths.iter().copied().max().unwrap_or(previous_cycle_length);

    Some(CycleSummaryMetrics {
        previous_cycle_length,
        previous_period_length,
        min_cycle_length,
        max_cycle_length,
        is_previous_cycle_normal: (21..=35).contains(&previous_cycle_length),
        is_previous_period_normal: (2..=7).contains(&previous_period_length),
        is_regular: (max_cycle_length - min_cycle_length) <= 7,
    })
}

pub fn compute_trend_points(
    sorted: &[ParsedCycle],
    today: NaiveDate,
    avg_cycle_length: u16,
) -> (Vec<CycleTrendPoint>, usize) {
    if sorted.len() < 2 {
        return (Vec::new(), 0);
    }

    let mut all_points: Vec<CycleTrendPoint> = Vec::new();
    let avg = avg_cycle_length as i64;

    for pair in sorted.windows(2) {
        let len = days_between(pair[0].start_date, pair[1].start_date);
        if (MIN_VALID_CYCLE_INTERVAL..=MAX_VALID_CYCLE_INTERVAL).contains(&len) {
            all_points.push(CycleTrendPoint {
                start_date: format_iso_date(pair[0].start_date),
                length: len,
                is_current: false,
                is_abnormal: (len - avg).abs() >= ABNORMAL_TREND_DIFF_DAYS,
            });
        }
    }

    let last = &sorted[sorted.len() - 1];
    let current_len = days_between(last.start_date, today) + 1;
    if current_len > 0 && today >= last.start_date {
        all_points.push(CycleTrendPoint {
            start_date: format_iso_date(last.start_date),
            length: current_len,
            is_current: true,
            is_abnormal: (current_len - avg).abs() >= ABNORMAL_TREND_DIFF_DAYS,
        });
    }

    let total_count = all_points.len();
    let start_idx = total_count.saturating_sub(RECENT_WINDOW_SIZE);
    (all_points[start_idx..].to_vec(), total_count)
}

pub fn build_home_overview(
    cycles: &[CycleRecord],
    settings: &UserSettings,
    pregnancy_start_date: Option<&str>,
    selected_date_str: &str,
    week_start_str: &str,
    today_str: &str,
) -> AppResult<HomeOverview> {
    let today = parse_iso_date(today_str, ErrorCode::Cycle001)?;
    let selected_date = parse_iso_date(selected_date_str, ErrorCode::Cycle001)?;
    let week_start = parse_iso_date(week_start_str, ErrorCode::Cycle001)?;
    let pregnancy_start = match pregnancy_start_date {
        Some(raw) if !raw.trim().is_empty() => Some(parse_iso_date(raw, ErrorCode::Cycle001)?),
        _ => None,
    };

    let sorted = sort_and_parse_cycles(cycles)?;
    let pred_internal = compute_internal_prediction(&sorted, settings, today);
    let selected_day =
        evaluate_day_status_parsed(selected_date, today, &sorted, settings, pregnancy_start);
    let next_events =
        compute_next_events_parsed(selected_date, today, &sorted, settings, pregnancy_start);

    let mut strip_days = Vec::with_capacity(7);
    for offset in 0..7 {
        let day = add_days(week_start, offset);
        strip_days.push(evaluate_day_status_parsed(
            day,
            today,
            &sorted,
            settings,
            pregnancy_start,
        ));
    }

    let summary_metrics = compute_summary_metrics(&sorted, settings);
    let avg_len = pred_internal
        .as_ref()
        .map(|p| p.average_cycle_length)
        .unwrap_or(settings.average_cycle_length);
    let (trend_points, total_valid_cycles_for_trend) =
        compute_trend_points(&sorted, today, avg_len);

    Ok(HomeOverview {
        prediction: pred_internal.map(|p| p.into_public()),
        selected_day,
        next_events,
        strip_days,
        summary_metrics,
        trend_points,
        total_valid_cycles_for_trend,
    })
}

pub fn build_calendar_range(
    cycles: &[CycleRecord],
    settings: &UserSettings,
    pregnancy_start_date: Option<&str>,
    range_start_str: &str,
    range_end_str: &str,
    today_str: &str,
) -> AppResult<Vec<DayEvaluation>> {
    let today = parse_iso_date(today_str, ErrorCode::Cycle001)?;
    let range_start = parse_iso_date(range_start_str, ErrorCode::Cycle001)?;
    let range_end = parse_iso_date(range_end_str, ErrorCode::Cycle001)?;
    if range_end < range_start {
        return Err(AppError::new(ErrorCode::Cycle002));
    }
    let pregnancy_start = match pregnancy_start_date {
        Some(raw) if !raw.trim().is_empty() => Some(parse_iso_date(raw, ErrorCode::Cycle001)?),
        _ => None,
    };

    let sorted = sort_and_parse_cycles(cycles)?;
    let total_days = days_between(range_start, range_end) + 1;
    let mut days = Vec::with_capacity(total_days.max(0) as usize);
    let mut cursor = range_start;
    while cursor <= range_end {
        days.push(evaluate_day_status_parsed(
            cursor,
            today,
            &sorted,
            settings,
            pregnancy_start,
        ));
        cursor = add_days(cursor, 1);
    }
    Ok(days)
}

pub fn build_insights_report(
    cycles: &[CycleRecord],
    logs: &[DailyLogRecord],
    settings: &UserSettings,
    today_str: &str,
) -> AppResult<InsightsReport> {
    let today = parse_iso_date(today_str, ErrorCode::Cycle001)?;
    let sorted = sort_and_parse_cycles(cycles)?;
    let pred_internal = compute_internal_prediction(&sorted, settings, today);

    let mut history_bars: Vec<CycleHistoryBar> = Vec::new();
    if let Some(last) = sorted.last() {
        let current_len = (days_between(last.start_date, today) + 1).max(1);
        history_bars.push(CycleHistoryBar {
            id: last.id.clone(),
            start_date: format_iso_date(last.start_date),
            end_date: format_iso_date(today),
            length: current_len,
            year: last.start_date.year(),
            is_current: true,
        });
    }

    for idx in (1..sorted.len()).rev() {
        let prev = &sorted[idx - 1];
        let next = &sorted[idx];
        let len = days_between(prev.start_date, next.start_date);
        if (MIN_VALID_CYCLE_INTERVAL..=MAX_VALID_CYCLE_INTERVAL).contains(&len) {
            history_bars.push(CycleHistoryBar {
                id: prev.id.clone(),
                start_date: format_iso_date(prev.start_date),
                end_date: format_iso_date(next.start_date),
                length: len,
                year: prev.start_date.year(),
                is_current: false,
            });
        }
    }

    let mut symptom_counts: HashMap<String, usize> = HashMap::new();
    let mut mood_counts: HashMap<String, usize> = HashMap::new();
    for log in logs {
        for symptom in &log.symptoms {
            *symptom_counts.entry(symptom.clone()).or_insert(0) += 1;
        }
        for mood in &log.moods {
            *mood_counts.entry(mood.clone()).or_insert(0) += 1;
        }
    }

    let top_symptoms = top_frequencies(symptom_counts, 4);
    let top_moods = top_frequencies(mood_counts, 4);

    let health_score = match &pred_internal {
        Some(pred) => {
            let irregular_delta = if pred.is_irregular { -15 } else { 10 };
            let confidence_bonus = match pred.confidence {
                ConfidenceLevel::High => 15,
                ConfidenceLevel::Medium => 8,
                ConfidenceLevel::Low => 0,
            };
            (40 + (sorted.len() as i64) * 8 + irregular_delta + confidence_bonus).clamp(0, 100)
        }
        None => 0,
    };

    Ok(InsightsReport {
        prediction: pred_internal.map(|p| p.into_public()),
        health_score,
        recorded_cycles_count: sorted.len(),
        history_bars,
        top_symptoms,
        top_moods,
    })
}

fn top_frequencies(counts: HashMap<String, usize>, limit: usize) -> Vec<FrequencyItem> {
    let mut items: Vec<FrequencyItem> = counts
        .into_iter()
        .map(|(key, count)| FrequencyItem { key, count })
        .collect();
    items.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.key.cmp(&b.key)));
    items.truncate(limit);
    items
}

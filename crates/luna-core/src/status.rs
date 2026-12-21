use crate::date_utils::{
    add_days, days_between, evaluate_pregnancy, format_iso_date, is_between_inclusive,
};
use crate::models::{
    DayEvaluation, DayStatus, NextEvents, ParsedCycle, UserSettings,
};
use crate::prediction::{
    compute_internal_prediction, InternalPrediction, LUTEAL_PHASE_DAYS,
};
use chrono::NaiveDate;

fn classify_cycle_phase(
    date: NaiveDate,
    cycle_start: NaiveDate,
    bleeding_end: NaiveDate,
    ovulation: NaiveDate,
    cycle_upper_bound: NaiveDate,
    period_status: DayStatus,
) -> DayStatus {
    if is_between_inclusive(date, cycle_start, bleeding_end) {
        return period_status;
    }
    if ovulation > bleeding_end && ovulation < cycle_upper_bound {
        if date == ovulation {
            return DayStatus::Ovulation;
        }
        let fertile_start = add_days(ovulation, -5);
        let fertile_end = add_days(ovulation, 1);
        if is_between_inclusive(date, fertile_start, fertile_end) && date > bleeding_end {
            return DayStatus::FertileHigh;
        }
        let low_before_start = add_days(ovulation, -8);
        let low_before_end = add_days(ovulation, -6);
        let low_after_start = add_days(ovulation, 2);
        let low_after_end = add_days(ovulation, 3);
        if (is_between_inclusive(date, low_before_start, low_before_end)
            || is_between_inclusive(date, low_after_start, low_after_end))
            && date > bleeding_end
        {
            return DayStatus::FertileLow;
        }
    }
    DayStatus::Safe
}

pub fn evaluate_day_status_parsed(
    date: NaiveDate,
    today: NaiveDate,
    sorted: &[ParsedCycle],
    settings: &UserSettings,
    pregnancy_start: Option<NaiveDate>,
) -> DayEvaluation {
    let pregnancy = evaluate_pregnancy(date, pregnancy_start);
    if pregnancy.is_some() {
        return DayEvaluation {
            date: format_iso_date(date),
            status: DayStatus::Pregnant,
            cycle_day: 0,
            is_predicted: false,
            pregnancy,
        };
    }

    let Some(pred) = compute_internal_prediction(sorted, settings, today) else {
        return DayEvaluation {
            date: format_iso_date(date),
            status: DayStatus::Unknown,
            cycle_day: 0,
            is_predicted: false,
            pregnancy: None,
        };
    };

    let is_currently_late = today > pred.next_period_start;
    let cycle_day = compute_cycle_day_parsed(date, today, sorted, &pred);

    if is_currently_late {
        if date >= pred.next_period_start && date <= today {
            return DayEvaluation {
                date: format_iso_date(date),
                status: DayStatus::Late,
                cycle_day,
                is_predicted: false,
                pregnancy: None,
            };
        }
        if date > today {
            return DayEvaluation {
                date: format_iso_date(date),
                status: DayStatus::Unknown,
                cycle_day,
                is_predicted: false,
                pregnancy: None,
            };
        }
    }

    for (idx, cycle) in sorted.iter().enumerate() {
        let next_start = sorted.get(idx + 1).map(|c| c.start_date);
        let upper_bound = next_start.unwrap_or(pred.next_period_start);
        if date >= cycle.start_date && date < upper_bound {
            let raw_bleeding_end = cycle
                .period_end_date
                .unwrap_or_else(|| add_days(cycle.start_date, pred.average_period_length as i64 - 1));
            let bleeding_end = raw_bleeding_end.min(add_days(upper_bound, -1));
            let ovulation = match next_start {
                Some(ns) => add_days(ns, -LUTEAL_PHASE_DAYS),
                None => pred.ovulation_date,
            };
            let status = classify_cycle_phase(
                date,
                cycle.start_date,
                bleeding_end,
                ovulation,
                upper_bound,
                DayStatus::Menstruating,
            );
            return DayEvaluation {
                date: format_iso_date(date),
                status,
                cycle_day,
                is_predicted: false,
                pregnancy: None,
            };
        }
    }

    if date < sorted[0].start_date {
        return DayEvaluation {
            date: format_iso_date(date),
            status: DayStatus::Unknown,
            cycle_day: 0,
            is_predicted: false,
            pregnancy: None,
        };
    }

    let offset_days = days_between(pred.next_period_start, date);
    let cycle_len = pred.average_cycle_length as i64;
    let period_len = pred.average_period_length as i64;
    let cycle_index = offset_days / cycle_len;
    let f_start = add_days(pred.next_period_start, cycle_index * cycle_len);
    let f_upper = add_days(f_start, cycle_len);
    let f_bleeding_end = add_days(f_start, period_len - 1).min(add_days(f_upper, -1));
    let f_ovulation = add_days(f_start, cycle_len - LUTEAL_PHASE_DAYS);

    let status = classify_cycle_phase(
        date,
        f_start,
        f_bleeding_end,
        f_ovulation,
        f_upper,
        DayStatus::PredictedPeriod,
    );

    DayEvaluation {
        date: format_iso_date(date),
        status,
        cycle_day,
        is_predicted: true,
        pregnancy: None,
    }
}

pub fn compute_cycle_day_parsed(
    date: NaiveDate,
    today: NaiveDate,
    sorted: &[ParsedCycle],
    pred: &InternalPrediction,
) -> i64 {
    let Some(first) = sorted.first() else {
        return 0;
    };
    if date < first.start_date {
        return 0;
    }

    let last = sorted.last().expect("sorted is non-empty");
    let is_currently_late = today > pred.next_period_start;

    if date < pred.next_period_start || is_currently_late {
        for cycle in sorted.iter().rev() {
            if date >= cycle.start_date {
                return days_between(cycle.start_date, date) + 1;
            }
        }
        return days_between(last.start_date, date) + 1;
    }

    let offset = days_between(pred.next_period_start, date);
    (offset % (pred.average_cycle_length as i64)) + 1
}

pub fn compute_next_events_parsed(
    selected_date: NaiveDate,
    today: NaiveDate,
    sorted: &[ParsedCycle],
    settings: &UserSettings,
    pregnancy_start: Option<NaiveDate>,
) -> NextEvents {
    if evaluate_pregnancy(selected_date, pregnancy_start).is_some() {
        return NextEvents {
            next_period_date: None,
            next_ovulation_date: None,
            days_until_next_period: None,
            days_until_next_ovulation: None,
            is_late: false,
            late_days: 0,
        };
    }

    let Some(pred) = compute_internal_prediction(sorted, settings, today) else {
        return NextEvents {
            next_period_date: None,
            next_ovulation_date: None,
            days_until_next_period: None,
            days_until_next_ovulation: None,
            is_late: false,
            late_days: 0,
        };
    };

    let is_currently_late = today > pred.next_period_start;
    if is_currently_late {
        let late_days = days_between(pred.next_period_start, today);
        return NextEvents {
            next_period_date: Some(format_iso_date(pred.next_period_start)),
            next_ovulation_date: None,
            days_until_next_period: Some(-late_days),
            days_until_next_ovulation: None,
            is_late: true,
            late_days,
        };
    }

    let cycle_len = pred.average_cycle_length as i64;
    let next_period_date = if selected_date <= pred.next_period_start {
        pred.next_period_start
    } else {
        let offset = days_between(pred.next_period_start, selected_date);
        let steps = (offset + cycle_len - 1) / cycle_len;
        add_days(pred.next_period_start, steps * cycle_len)
    };

    let next_ovulation_date = if selected_date <= pred.ovulation_date {
        pred.ovulation_date
    } else {
        let offset = days_between(pred.ovulation_date, selected_date);
        let steps = (offset + cycle_len - 1) / cycle_len;
        add_days(pred.ovulation_date, steps * cycle_len)
    };

    NextEvents {
        next_period_date: Some(format_iso_date(next_period_date)),
        next_ovulation_date: Some(format_iso_date(next_ovulation_date)),
        days_until_next_period: Some(days_between(selected_date, next_period_date)),
        days_until_next_ovulation: Some(days_between(selected_date, next_ovulation_date)),
        is_late: false,
        late_days: 0,
    }
}

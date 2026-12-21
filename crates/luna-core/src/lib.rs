pub mod date_utils;
pub mod error;
pub mod models;
pub mod prediction;
pub mod stats;
pub mod status;
pub mod validation;

#[cfg(test)]
mod tests {
    use super::models::{CycleRecord, DailyLogRecord, DayStatus, UserSettings};
    use super::prediction::{calculate_smart_predictions, predict_future_cycles};
    use super::stats::{build_calendar_range, build_home_overview, build_insights_report};
    use super::validation::{
        group_selected_period_dates, validate_cycle_dates, validate_cycle_uniqueness,
    };
    use chrono::NaiveDate;

    fn cycle(id: &str, start: &str, end: Option<&str>) -> CycleRecord {
        CycleRecord {
            id: id.to_string(),
            start_date: start.to_string(),
            period_end_date: end.map(|v| v.to_string()),
            notes: None,
        }
    }

    #[test]
    fn uses_weighted_cycle_length_instead_of_hardcoded_28_for_late_detection() {
        let cycles = vec![
            cycle("1", "2026-08-01", Some("2026-08-06")),
            cycle("2", "2026-09-02", Some("2026-09-07")),
            cycle("3", "2026-10-04", Some("2026-10-09")),
        ];
        let settings = UserSettings::default();
        let today = NaiveDate::from_ymd_opt(2026, 11, 2).unwrap();
        let pred = calculate_smart_predictions(&cycles, &settings, today)
            .unwrap()
            .unwrap();
        assert_eq!(pred.average_cycle_length, 32);
        assert_eq!(pred.average_period_length, 6);
        assert_eq!(pred.next_period_start, "2026-11-05");
        assert_eq!(pred.ovulation_date, "2026-10-22");
        assert_eq!(pred.days_until_next_period, 3);

        let overview = build_home_overview(
            &cycles,
            &settings,
            None,
            "2026-11-02",
            "2026-11-02",
            "2026-11-02",
        )
        .unwrap();
        assert!(!overview.next_events.is_late);
        assert_eq!(overview.selected_day.status, DayStatus::Safe);
    }

    #[test]
    fn swiping_into_future_never_falsely_marks_late() {
        let cycles = vec![cycle("1", "2026-11-01", Some("2026-11-05"))];
        let settings = UserSettings::default();
        let overview = build_home_overview(
            &cycles,
            &settings,
            None,
            "2026-12-03",
            "2026-11-30",
            "2026-11-20",
        )
        .unwrap();
        assert!(!overview.next_events.is_late);
        assert_eq!(overview.selected_day.status, DayStatus::PredictedPeriod);

        let safe_future = build_home_overview(
            &cycles,
            &settings,
            None,
            "2026-12-04",
            "2026-11-30",
            "2026-11-20",
        )
        .unwrap();
        assert!(!safe_future.next_events.is_late);
        assert_eq!(safe_future.selected_day.status, DayStatus::Safe);
    }

    #[test]
    fn marks_late_when_today_is_past_expected_next_period() {
        let cycles = vec![cycle("1", "2026-10-01", Some("2026-10-05"))];
        let settings = UserSettings::default();
        let overview = build_home_overview(
            &cycles,
            &settings,
            None,
            "2026-11-01",
            "2026-10-26",
            "2026-11-01",
        )
        .unwrap();
        assert!(overview.next_events.is_late);
        assert_eq!(overview.next_events.late_days, 3);
        assert_eq!(overview.selected_day.status, DayStatus::Late);

        let future_eval = build_calendar_range(
            &cycles,
            &settings,
            None,
            "2026-11-02",
            "2026-11-03",
            "2026-11-01",
        )
        .unwrap();
        assert_eq!(future_eval[0].status, DayStatus::Unknown);
    }

    #[test]
    fn evaluates_fertile_low_and_pregnancy_consistently_in_calendar() {
        let cycles = vec![cycle("1", "2026-10-01", Some("2026-10-05"))];
        let settings = UserSettings::default();
        let days = build_calendar_range(
            &cycles,
            &settings,
            None,
            "2026-10-01",
            "2026-10-20",
            "2026-10-10",
        )
        .unwrap();
        assert_eq!(days[0].status, DayStatus::Menstruating);
        assert_eq!(days[4].status, DayStatus::Menstruating);
        assert_eq!(days[6].status, DayStatus::FertileLow);
        assert_eq!(days[9].status, DayStatus::FertileHigh);
        assert_eq!(days[14].status, DayStatus::Ovulation);
        assert_eq!(days[16].status, DayStatus::FertileLow);

        let preg_days = build_calendar_range(
            &cycles,
            &settings,
            Some("2026-10-12"),
            "2026-10-12",
            "2026-10-26",
            "2026-10-26",
        )
        .unwrap();
        assert_eq!(preg_days[14].status, DayStatus::Pregnant);
        assert_eq!(preg_days[14].pregnancy.as_ref().unwrap().weeks, 2);
    }

    #[test]
    fn clusters_period_selection_into_separate_cycles() {
        let selected = vec![
            "2026-09-01".to_string(),
            "2026-09-02".to_string(),
            "2026-09-04".to_string(),
            "2026-10-01".to_string(),
            "2026-10-03".to_string(),
        ];
        let grouped = group_selected_period_dates(&selected).unwrap();
        assert_eq!(
            grouped,
            vec![
                ("2026-09-01".to_string(), "2026-09-04".to_string()),
                ("2026-10-01".to_string(), "2026-10-03".to_string())
            ]
        );
    }

    #[test]
    fn rejects_duplicate_and_overlapping_cycles() {
        let existing = vec![cycle("1", "2026-10-01", Some("2026-10-05"))];
        let (s1, e1) = validate_cycle_dates("2026-10-01", Some("2026-10-04")).unwrap();
        assert!(validate_cycle_uniqueness(s1, e1, &existing, None).is_err());

        let (s2, e2) = validate_cycle_dates("2026-10-04", Some("2026-10-08")).unwrap();
        assert!(validate_cycle_uniqueness(s2, e2, &existing, None).is_err());
    }

    #[test]
    fn builds_insights_and_future_cycles() {
        let cycles = vec![
            cycle("1", "2026-09-01", Some("2026-09-05")),
            cycle("2", "2026-10-01", Some("2026-10-05")),
        ];
        let logs = vec![DailyLogRecord {
            id: "l1".to_string(),
            log_date: "2026-10-01".to_string(),
            bleeding: None,
            discharge: None,
            symptoms: vec!["cramps".to_string()],
            moods: vec!["calm".to_string()],
            notes: String::new(),
        }];
        let settings = UserSettings::default();
        let today = NaiveDate::from_ymd_opt(2026, 10, 15).unwrap();
        let future = predict_future_cycles(&cycles, &settings, today, 3).unwrap();
        assert_eq!(future.len(), 3);
        assert_eq!(future[0].start_date, "2026-10-31");

        let report = build_insights_report(&cycles, &logs, &settings, "2026-10-15").unwrap();
        assert_eq!(report.recorded_cycles_count, 2);
        assert_eq!(report.history_bars[0].length, 15);
        assert_eq!(report.history_bars[1].length, 30);
    }

    #[test]
    fn handles_leap_year_year_rollover_and_irregular_detection() {
        let cycles = vec![
            cycle("1", "2024-02-01", Some("2024-02-05")),
            cycle("2", "2024-03-01", Some("2024-03-05")),
            cycle("3", "2024-04-15", Some("2024-04-20")),
            cycle("4", "2024-05-06", Some("2024-05-10")),
        ];
        let settings = UserSettings::default();
        let pred = calculate_smart_predictions(
            &cycles,
            &settings,
            NaiveDate::from_ymd_opt(2024, 5, 12).unwrap(),
        )
        .unwrap()
        .unwrap();
        assert!(pred.is_irregular);

        let rollover = build_calendar_range(
            &[cycle("r1", "2026-12-30", Some("2027-01-03"))],
            &settings,
            None,
            "2026-12-30",
            "2027-01-04",
            "2026-12-30",
        )
        .unwrap();
        assert_eq!(rollover[0].status, DayStatus::Menstruating);
        assert_eq!(rollover[4].status, DayStatus::Menstruating);
        assert_eq!(rollover[5].status, DayStatus::Safe);
    }

    #[test]
    fn validates_settings_bounds() {
        assert!(super::validation::validate_settings(&UserSettings {
            average_cycle_length: 17,
            average_period_length: 5,
        })
        .is_err());
        assert!(super::validation::validate_settings(&UserSettings {
            average_cycle_length: 28,
            average_period_length: 11,
        })
        .is_err());
        assert!(super::validation::validate_settings(&UserSettings {
            average_cycle_length: 28,
            average_period_length: 5,
        })
        .is_ok());
    }
}

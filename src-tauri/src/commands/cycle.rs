use crate::state::AppRuntimeState;
use crate::storage::sqlite::{
    enqueue_cycle_delete, enqueue_cycle_upsert, enqueue_daily_log_upsert, get_daily_log_by_date,
    insert_cycle, list_active_cycles, load_user_settings_and_pregnancy, now_epoch_ms,
    require_active_user_id, resolve_readable_target_id, soft_delete_cycle, upsert_daily_log,
};
use luna_core::date_utils::{add_days, format_iso_date};
use luna_core::error::{AppError, AppResult, ErrorCode};
use luna_core::models::{
    BleedingLevel, CycleRecord, DailyLogRecord, DayEvaluation, HomeOverview, InsightsReport,
};
use luna_core::stats::{build_calendar_range, build_home_overview, build_insights_report};
use luna_core::validation::{
    group_selected_period_dates, validate_cycle_dates, validate_cycle_uniqueness,
};
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub fn get_home_overview(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
    selected_date: String,
    week_start: String,
    today: String,
) -> AppResult<HomeOverview> {
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    let cycles = list_active_cycles(&conn, &target_id)?;
    let (settings, pregnancy_start) = load_user_settings_and_pregnancy(&conn, &target_id)?;
    build_home_overview(
        &cycles,
        &settings,
        pregnancy_start.as_deref(),
        &selected_date,
        &week_start,
        &today,
    )
}

#[tauri::command]
pub fn get_calendar_range(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
    range_start: String,
    range_end: String,
    today: String,
) -> AppResult<Vec<DayEvaluation>> {
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    let cycles = list_active_cycles(&conn, &target_id)?;
    let (settings, pregnancy_start) = load_user_settings_and_pregnancy(&conn, &target_id)?;
    build_calendar_range(
        &cycles,
        &settings,
        pregnancy_start.as_deref(),
        &range_start,
        &range_end,
        &today,
    )
}

#[tauri::command]
pub fn get_insights_report(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
    today: String,
) -> AppResult<InsightsReport> {
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    let cycles = list_active_cycles(&conn, &target_id)?;
    let logs = crate::storage::sqlite::list_active_daily_logs(&conn, &target_id)?;
    let (settings, _) = load_user_settings_and_pregnancy(&conn, &target_id)?;
    build_insights_report(&cycles, &logs, &settings, &today)
}

#[tauri::command]
pub fn get_all_cycles(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
) -> AppResult<Vec<CycleRecord>> {
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    list_active_cycles(&conn, &target_id)
}

#[tauri::command]
pub fn start_new_cycle(
    state: State<'_, AppRuntimeState>,
    start_date: String,
) -> AppResult<CycleRecord> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let (parsed_start, _) = validate_cycle_dates(&start_date, None)?;
    let existing = list_active_cycles(&conn, &user_id)?;
    validate_cycle_uniqueness(parsed_start, None, &existing, None)?;

    let now = now_epoch_ms();
    let cycle = CycleRecord {
        id: Uuid::new_v4().to_string(),
        start_date: format_iso_date(parsed_start),
        period_end_date: None,
        notes: None,
    };

    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    insert_cycle(&tx, &user_id, &cycle, now)?;
    enqueue_cycle_upsert(&tx, &cycle, now)?;

    let existing_log = get_daily_log_by_date(&tx, &user_id, &cycle.start_date)?;
    let log = match existing_log {
        Some(mut current) => {
            if current.bleeding.is_none() {
                current.bleeding = Some(BleedingLevel::Medium);
            }
            current
        }
        None => DailyLogRecord {
            id: Uuid::new_v4().to_string(),
            log_date: cycle.start_date.clone(),
            bleeding: Some(BleedingLevel::Medium),
            discharge: None,
            symptoms: Vec::new(),
            moods: Vec::new(),
            notes: String::new(),
        },
    };
    upsert_daily_log(&tx, &user_id, &log, now)?;
    enqueue_daily_log_upsert(&tx, &log, now)?;

    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(cycle)
}

#[tauri::command]
pub fn add_historical_cycles_by_starts(
    state: State<'_, AppRuntimeState>,
    start_dates: Vec<String>,
) -> AppResult<Vec<CycleRecord>> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let (settings, _) = load_user_settings_and_pregnancy(&conn, &user_id)?;
    let mut existing = list_active_cycles(&conn, &user_id)?;
    let period_span = (settings.average_period_length as i64).saturating_sub(1);
    let mut created = Vec::with_capacity(start_dates.len());
    let now = now_epoch_ms();

    for raw_start in start_dates {
        let (parsed_start, _) = validate_cycle_dates(&raw_start, None)?;
        let end_date = add_days(parsed_start, period_span);
        validate_cycle_uniqueness(parsed_start, Some(end_date), &existing, None)?;
        let record = CycleRecord {
            id: Uuid::new_v4().to_string(),
            start_date: format_iso_date(parsed_start),
            period_end_date: Some(format_iso_date(end_date)),
            notes: None,
        };
        existing.push(record.clone());
        created.push(record);
    }

    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    for cycle in &created {
        insert_cycle(&tx, &user_id, cycle, now)?;
        enqueue_cycle_upsert(&tx, cycle, now)?;
    }
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;

    Ok(created)
}

#[tauri::command]
pub fn add_historical_cycles_by_period_days(
    state: State<'_, AppRuntimeState>,
    selected_dates: Vec<String>,
) -> AppResult<Vec<CycleRecord>> {
    let clusters = group_selected_period_dates(&selected_dates)?;
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let mut existing = list_active_cycles(&conn, &user_id)?;
    let mut created = Vec::with_capacity(clusters.len());
    let now = now_epoch_ms();

    for (start_str, end_str) in clusters {
        let (parsed_start, parsed_end) = validate_cycle_dates(&start_str, Some(&end_str))?;
        validate_cycle_uniqueness(parsed_start, parsed_end, &existing, None)?;
        let record = CycleRecord {
            id: Uuid::new_v4().to_string(),
            start_date: start_str,
            period_end_date: Some(end_str),
            notes: None,
        };
        existing.push(record.clone());
        created.push(record);
    }

    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    for cycle in &created {
        insert_cycle(&tx, &user_id, cycle, now)?;
        enqueue_cycle_upsert(&tx, cycle, now)?;
    }
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;

    Ok(created)
}

#[tauri::command]
pub fn delete_cycle(state: State<'_, AppRuntimeState>, cycle_id: String) -> AppResult<()> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let now = now_epoch_ms();
    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    let deleted = soft_delete_cycle(&tx, &user_id, &cycle_id, now)?;
    if !deleted {
        return Err(AppError::new(ErrorCode::Cycle005));
    }
    enqueue_cycle_delete(&tx, &cycle_id, now)?;
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

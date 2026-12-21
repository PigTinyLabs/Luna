use crate::dto::SaveDailyLogInput;
use crate::state::AppRuntimeState;
use crate::storage::sqlite::{
    enqueue_daily_log_upsert, get_daily_log_by_date, list_active_daily_logs, now_epoch_ms,
    parse_bleeding, parse_discharge, require_active_user_id, resolve_readable_target_id,
    upsert_daily_log,
};
use luna_core::date_utils::{format_iso_date, parse_iso_date};
use luna_core::error::{AppError, AppResult, ErrorCode};
use luna_core::models::DailyLogRecord;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub fn get_daily_log(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
    log_date: String,
) -> AppResult<Option<DailyLogRecord>> {
    let parsed_date = parse_iso_date(&log_date, ErrorCode::Log001)?;
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    get_daily_log_by_date(&conn, &target_id, &format_iso_date(parsed_date))
}

#[tauri::command]
pub fn get_all_daily_logs(
    state: State<'_, AppRuntimeState>,
    target_user_id: Option<String>,
) -> AppResult<Vec<DailyLogRecord>> {
    let conn = state.lock_db()?;
    let target_id = resolve_readable_target_id(&conn, target_user_id.as_deref())?;
    list_active_daily_logs(&conn, &target_id)
}

#[tauri::command]
pub fn save_daily_log(
    state: State<'_, AppRuntimeState>,
    input: SaveDailyLogInput,
) -> AppResult<DailyLogRecord> {
    let parsed_date = parse_iso_date(&input.log_date, ErrorCode::Log001)?;
    let clean_date = format_iso_date(parsed_date);
    let bleeding = parse_bleeding(input.bleeding.as_deref())?;
    let discharge = parse_discharge(input.discharge.as_deref())?;

    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let existing = get_daily_log_by_date(&conn, &user_id, &clean_date)?;
    let id = existing
        .map(|l| l.id)
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let now = now_epoch_ms();

    let record = DailyLogRecord {
        id,
        log_date: clean_date,
        bleeding,
        discharge,
        symptoms: input.symptoms,
        moods: input.moods,
        notes: input.notes,
    };

    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    upsert_daily_log(&tx, &user_id, &record, now)?;
    enqueue_daily_log_upsert(&tx, &record, now)?;
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;

    Ok(record)
}

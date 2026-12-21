use crate::dto::{ImportSummaryDto, UpdateProfileInput, UserProfileDto};
use crate::state::AppRuntimeState;
use crate::storage::media::save_wallpaper_data_url;
use crate::storage::sqlite::{
    bleeding_to_str, discharge_to_str, enqueue_cycle_upsert, enqueue_daily_log_upsert,
    enqueue_profile_upsert, get_daily_log_by_date, get_user_by_id, insert_cycle,
    list_active_cycles, list_active_daily_logs, now_epoch_ms, parse_bleeding, parse_discharge,
    require_active_user_id, upsert_daily_log, upsert_user_row, user_to_dto,
};
use chrono::DateTime;
use luna_core::date_utils::{format_iso_date, parse_iso_date};
use luna_core::error::{AppError, AppResult, ErrorCode};
use luna_core::models::{CycleRecord, DailyLogRecord, UserSettings};
use luna_core::validation::{validate_cycle_dates, validate_cycle_uniqueness, validate_settings};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportPayload {
    version: u32,
    exported_at: i64,
    profile: Option<UserProfileDto>,
    cycles: Vec<ExportCycleItem>,
    daily_logs: Vec<ExportLogItem>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportCycleItem {
    id: Option<String>,
    start_date: String,
    #[serde(alias = "endDate")]
    period_end_date: Option<String>,
    notes: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportLogItem {
    id: Option<String>,
    #[serde(alias = "date")]
    log_date: String,
    bleeding: Option<String>,
    discharge: Option<String>,
    #[serde(default)]
    symptoms: Vec<String>,
    #[serde(default, alias = "mood")]
    moods: Vec<String>,
    #[serde(default)]
    notes: String,
}

#[tauri::command]
pub fn update_profile(
    state: State<'_, AppRuntimeState>,
    input: UpdateProfileInput,
) -> AppResult<UserProfileDto> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let mut user =
        get_user_by_id(&conn, &user_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;

    if let Some(gender) = input.gender {
        if gender != "female" && gender != "male" {
            return Err(AppError::new(ErrorCode::Sys002));
        }
        user.gender = gender;
    }
    if let Some(partner_name) = input.partner_name {
        let trimmed = partner_name.trim().to_string();
        user.partner_name = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        };
    }
    if let Some(theme_bg) = input.theme_background {
        user.theme_background = theme_bg;
    }
    if let Some(icon) = input.period_icon {
        user.period_icon = icon;
    }

    let next_settings = UserSettings {
        average_cycle_length: input
            .average_cycle_length
            .unwrap_or(user.average_cycle_length),
        average_period_length: input
            .average_period_length
            .unwrap_or(user.average_period_length),
    };
    validate_settings(&next_settings)?;
    user.average_cycle_length = next_settings.average_cycle_length;
    user.average_period_length = next_settings.average_period_length;

    if let Some(preg_opt) = input.pregnancy_start_date {
        user.pregnancy_start_date = match preg_opt {
            Some(raw) if !raw.trim().is_empty() => {
                let parsed = parse_iso_date(&raw, ErrorCode::Cycle001)?;
                Some(format_iso_date(parsed))
            }
            _ => None,
        };
    }

    if let Some(locale) = input.locale {
        if locale != "vi" && locale != "en" {
            return Err(AppError::new(ErrorCode::Sys002));
        }
        user.locale = locale;
    }

    let now = now_epoch_ms();
    user.updated_at = now;
    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    upsert_user_row(&tx, &user)?;
    enqueue_profile_upsert(&tx, &user, now)?;
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(user_to_dto(&user, &state.app_data_dir))
}

#[tauri::command]
pub fn save_custom_wallpaper(
    state: State<'_, AppRuntimeState>,
    data_url: String,
) -> AppResult<UserProfileDto> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let mut user =
        get_user_by_id(&conn, &user_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;

    let rel_path = save_wallpaper_data_url(&state.app_data_dir, &user_id, &data_url)?;
    let now = now_epoch_ms();
    user.theme_background = "local".to_string();
    user.custom_bg_path = Some(rel_path);
    user.updated_at = now;
    upsert_user_row(&conn, &user)?;
    Ok(user_to_dto(&user, &state.app_data_dir))
}

#[tauri::command]
pub fn export_user_data(state: State<'_, AppRuntimeState>) -> AppResult<String> {
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let user = get_user_by_id(&conn, &user_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
    let cycles = list_active_cycles(&conn, &user_id)?;
    let logs = list_active_daily_logs(&conn, &user_id)?;

    let payload = ExportPayload {
        version: 1,
        exported_at: now_epoch_ms(),
        profile: Some(user_to_dto(&user, &state.app_data_dir)),
        cycles: cycles
            .into_iter()
            .map(|c| ExportCycleItem {
                id: Some(c.id),
                start_date: c.start_date,
                period_end_date: c.period_end_date,
                notes: c.notes,
            })
            .collect(),
        daily_logs: logs
            .into_iter()
            .map(|l| ExportLogItem {
                id: Some(l.id),
                log_date: l.log_date,
                bleeding: bleeding_to_str(l.bleeding).map(|s| s.to_string()),
                discharge: discharge_to_str(l.discharge).map(|s| s.to_string()),
                symptoms: l.symptoms,
                moods: l.moods,
                notes: l.notes,
            })
            .collect(),
    };

    serde_json::to_string_pretty(&payload).map_err(|_| AppError::new(ErrorCode::Sys001))
}

fn normalize_imported_date(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if let Ok(d) = parse_iso_date(trimmed, ErrorCode::Cycle001) {
        return Some(format_iso_date(d));
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(format_iso_date(dt.date_naive()));
    }
    if trimmed.len() >= 10 {
        if let Ok(d) = parse_iso_date(&trimmed[..10], ErrorCode::Cycle001) {
            return Some(format_iso_date(d));
        }
    }
    None
}

fn normalize_symptom_key(raw: &str) -> String {
    match raw.trim() {
        "Đau bụng" => "abdominalPain",
        "Chuột rút" => "cramps",
        "Đau lưng" => "backPain",
        "Đau đầu" => "headache",
        "Đầy hơi" => "bloating",
        "Nổi mụn" => "acne",
        "Mệt mỏi" => "fatigue",
        "Nhạy cảm ngực" => "breastTenderness",
        "Thèm ăn" => "cravings",
        other => other,
    }
    .to_string()
}

fn normalize_mood_key(raw: &str) -> String {
    match raw.trim() {
        "Vui vẻ" => "happy",
        "Tình cảm" => "affectionate",
        "Hưng phấn" => "excited",
        "Bình tĩnh" => "calm",
        "Buồn bã" => "sad",
        "Cáu kỉnh" => "irritable",
        "Lo âu" => "anxious",
        "Trầm cảm" => "depressed",
        "Căng thẳng" => "stressed",
        other => other,
    }
    .to_string()
}

#[tauri::command]
pub fn import_user_data(
    state: State<'_, AppRuntimeState>,
    raw_json: String,
) -> AppResult<ImportSummaryDto> {
    let parsed: ExportPayload =
        serde_json::from_str(&raw_json).map_err(|_| AppError::new(ErrorCode::Sys002))?;
    let conn = state.lock_db()?;
    let user_id = require_active_user_id(&conn)?;
    let mut existing_cycles = list_active_cycles(&conn, &user_id)?;
    let now = now_epoch_ms();
    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    let mut cycles_imported = 0usize;
    for item in parsed.cycles {
        let Some(start_str) = normalize_imported_date(&item.start_date) else {
            continue;
        };
        let end_str_opt = item
            .period_end_date
            .as_deref()
            .and_then(normalize_imported_date);
        let Ok((parsed_start, parsed_end)) =
            validate_cycle_dates(&start_str, end_str_opt.as_deref())
        else {
            continue;
        };
        if validate_cycle_uniqueness(parsed_start, parsed_end, &existing_cycles, None).is_err() {
            continue;
        }
        let record = CycleRecord {
            id: item.id.unwrap_or_else(|| Uuid::new_v4().to_string()),
            start_date: start_str,
            period_end_date: parsed_end.map(format_iso_date),
            notes: item.notes,
        };
        insert_cycle(&tx, &user_id, &record, now)?;
        enqueue_cycle_upsert(&tx, &record, now)?;
        existing_cycles.push(record);
        cycles_imported += 1;
    }

    let mut daily_logs_imported = 0usize;
    for item in parsed.daily_logs {
        let Some(date_str) = normalize_imported_date(&item.log_date) else {
            continue;
        };
        let bleeding = parse_bleeding(item.bleeding.as_deref()).unwrap_or(None);
        let discharge = parse_discharge(item.discharge.as_deref()).unwrap_or(None);
        let existing_id = get_daily_log_by_date(&tx, &user_id, &date_str)?
            .map(|l| l.id)
            .or(item.id)
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let record = DailyLogRecord {
            id: existing_id,
            log_date: date_str,
            bleeding,
            discharge,
            symptoms: item
                .symptoms
                .into_iter()
                .map(|s| normalize_symptom_key(&s))
                .collect(),
            moods: item
                .moods
                .into_iter()
                .map(|m| normalize_mood_key(&m))
                .collect(),
            notes: item.notes,
        };
        upsert_daily_log(&tx, &user_id, &record, now)?;
        enqueue_daily_log_upsert(&tx, &record, now)?;
        daily_logs_imported += 1;
    }

    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(ImportSummaryDto {
        cycles_imported,
        daily_logs_imported,
    })
}

use crate::dto::{SessionStateDto, SyncConfigDto};
use crate::state::AppRuntimeState;
use crate::storage::sqlite::{
    count_outbox, delete_outbox_ids, get_app_state, get_user_by_id, insert_cycle, list_outbox,
    require_active_user_id, set_app_state, upsert_daily_log, upsert_user_row, user_to_dto,
    StoredUserRow,
};
use crate::sync::client::{
    remote_pull, remote_push, remote_refresh, PushMutationPayload, RemoteUserPayload,
    SyncPullPayload,
};
use luna_core::error::{AppError, AppResult, ErrorCode};
use luna_core::models::{CycleRecord, DailyLogRecord};
use rusqlite::{params, Connection};
use tauri::State;

pub fn read_sync_config(conn: &Connection) -> AppResult<SyncConfigDto> {
    let api_base_url = get_app_state(conn, "api_base_url")?.unwrap_or_default();
    let last_sync_at = get_app_state(conn, "last_sync_at")?
        .and_then(|v| v.parse::<i64>().ok())
        .unwrap_or(0);
    let access_token = get_app_state(conn, "access_token")?;
    let pending_count = count_outbox(conn)?;
    Ok(SyncConfigDto {
        api_base_url,
        last_sync_at,
        pending_count,
        is_cloud_authenticated: access_token.map(|t| !t.is_empty()).unwrap_or(false),
    })
}

pub fn build_session_state(state: &AppRuntimeState) -> AppResult<SessionStateDto> {
    let conn = state.lock_db()?;
    let active_id = get_app_state(&conn, "active_user_id")?;
    let current_user = match active_id {
        Some(id) => get_user_by_id(&conn, &id)?.map(|u| user_to_dto(&u, &state.app_data_dir)),
        None => None,
    };
    let sync = read_sync_config(&conn)?;
    Ok(SessionStateDto { current_user, sync })
}

pub fn remote_user_to_stored(
    remote: &RemoteUserPayload,
    existing_custom_bg: Option<String>,
) -> StoredUserRow {
    StoredUserRow {
        id: remote.id.clone(),
        email: remote.email.clone(),
        password_hash: None,
        gender: remote.gender.clone(),
        partner_id: remote.partner_id.clone(),
        partner_name: remote.partner_name.clone(),
        partner_gender: remote.partner_gender.clone(),
        theme_background: remote.theme_background.clone(),
        custom_bg_path: existing_custom_bg,
        period_icon: remote.period_icon.clone(),
        average_cycle_length: remote.average_cycle_length,
        average_period_length: remote.average_period_length,
        pregnancy_start_date: remote.pregnancy_start_date.clone(),
        locale: remote.locale.clone(),
        created_at: remote.created_at,
        updated_at: remote.updated_at,
    }
}

pub fn upsert_user_with_optional_partner(
    conn: &Connection,
    user: &RemoteUserPayload,
    partner: Option<&RemoteUserPayload>,
) -> AppResult<()> {
    let existing_bg = get_user_by_id(conn, &user.id)?.and_then(|u| u.custom_bg_path);
    if let Some(p) = partner {
        let partner_bg = get_user_by_id(conn, &p.id)?.and_then(|u| u.custom_bg_path);
        let mut partner_stub = remote_user_to_stored(p, partner_bg);
        partner_stub.partner_id = None;
        upsert_user_row(conn, &partner_stub)?;
    }
    let mut user_row = remote_user_to_stored(user, existing_bg.clone());
    if user_row.theme_background.is_empty() && existing_bg.is_some() {
        let current = get_user_by_id(conn, &user.id)?;
        if current.as_ref().map(|u| u.theme_background.as_str()) == Some("local") {
            user_row.theme_background = "local".to_string();
        }
    }
    upsert_user_row(conn, &user_row)?;
    if let Some(p) = partner {
        let partner_bg = get_user_by_id(conn, &p.id)?.and_then(|u| u.custom_bg_path);
        upsert_user_row(conn, &remote_user_to_stored(p, partner_bg))?;
    }
    Ok(())
}

pub fn apply_pull_payload(conn: &Connection, pull: SyncPullPayload) -> AppResult<()> {
    let tx = conn
        .unchecked_transaction()
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    upsert_user_with_optional_partner(&tx, &pull.user, pull.partner.as_ref())?;

    for c in pull.cycles {
        if let Some(deleted_at) = c.deleted_at {
            tx.execute(
                "INSERT INTO cycles (id, user_id, start_date, period_end_date, notes, created_at, updated_at, deleted_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                 ON CONFLICT(id) DO UPDATE SET
                   deleted_at = excluded.deleted_at,
                   updated_at = excluded.updated_at
                 WHERE excluded.updated_at >= cycles.updated_at",
                params![
                    c.id,
                    c.user_id,
                    c.start_date,
                    c.period_end_date,
                    c.notes,
                    c.created_at,
                    c.updated_at,
                    deleted_at,
                ],
            )
            .map_err(|_| AppError::new(ErrorCode::Db002))?;
        } else {
            let record = CycleRecord {
                id: c.id,
                start_date: c.start_date,
                period_end_date: c.period_end_date,
                notes: c.notes,
            };
            insert_cycle(&tx, &c.user_id, &record, c.updated_at)?;
        }
    }

    for l in pull.daily_logs {
        if let Some(deleted_at) = l.deleted_at {
            let symptoms_json =
                serde_json::to_string(&l.symptoms).unwrap_or_else(|_| "[]".to_string());
            let moods_json = serde_json::to_string(&l.moods).unwrap_or_else(|_| "[]".to_string());
            tx.execute(
                "INSERT INTO daily_logs (id, user_id, log_date, bleeding, discharge, symptoms_json, moods_json, notes, created_at, updated_at, deleted_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
                 ON CONFLICT(id) DO UPDATE SET
                   deleted_at = excluded.deleted_at,
                   updated_at = excluded.updated_at
                 WHERE excluded.updated_at >= daily_logs.updated_at",
                params![
                    l.id,
                    l.user_id,
                    l.log_date,
                    l.bleeding,
                    l.discharge,
                    symptoms_json,
                    moods_json,
                    l.notes,
                    l.created_at,
                    l.updated_at,
                    deleted_at,
                ],
            )
            .map_err(|_| AppError::new(ErrorCode::Db002))?;
        } else {
            let record = DailyLogRecord {
                id: l.id,
                log_date: l.log_date,
                bleeding: crate::storage::sqlite::parse_bleeding(l.bleeding.as_deref())?,
                discharge: crate::storage::sqlite::parse_discharge(l.discharge.as_deref())?,
                symptoms: l.symptoms,
                moods: l.moods,
                notes: l.notes,
            };
            upsert_daily_log(&tx, &l.user_id, &record, l.updated_at)?;
        }
    }

    set_app_state(&tx, "last_sync_at", &pull.server_time.to_string())?;
    tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub async fn run_with_refresh<T, F, Fut>(state: &AppRuntimeState, action: F) -> AppResult<T>
where
    F: Fn(String, String) -> Fut,
    Fut: std::future::Future<Output = AppResult<T>>,
{
    let (base_url, access_token, refresh_token) = {
        let conn = state.lock_db()?;
        let base_url = get_app_state(&conn, "api_base_url")?.unwrap_or_default();
        let access_token = get_app_state(&conn, "access_token")?.unwrap_or_default();
        let refresh_token = get_app_state(&conn, "refresh_token")?.unwrap_or_default();
        (base_url, access_token, refresh_token)
    };

    if base_url.trim().is_empty() || access_token.is_empty() {
        return Err(AppError::new(ErrorCode::Sync001));
    }

    match action(base_url.clone(), access_token).await {
        Ok(res) => Ok(res),
        Err(err) if err.code == ErrorCode::Auth003 && !refresh_token.is_empty() => {
            let refreshed = remote_refresh(&state.http, &base_url, &refresh_token).await?;
            {
                let conn = state.lock_db()?;
                set_app_state(&conn, "access_token", &refreshed.access_token)?;
                set_app_state(&conn, "refresh_token", &refreshed.refresh_token)?;
            }
            action(base_url, refreshed.access_token).await
        }
        Err(err) => Err(err),
    }
}

pub async fn execute_sync(state: &AppRuntimeState) -> AppResult<SessionStateDto> {
    let (outbox, since_ms) = {
        let conn = state.lock_db()?;
        let _ = require_active_user_id(&conn)?;
        let items = list_outbox(&conn)?;
        let since = get_app_state(&conn, "last_sync_at")?
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(0);
        (items, since)
    };

    if !outbox.is_empty() {
        let mutations: Vec<PushMutationPayload> = outbox
            .iter()
            .filter_map(|item| {
                let payload = serde_json::from_str::<serde_json::Value>(&item.payload_json).ok()?;
                Some(PushMutationPayload {
                    entity_type: item.entity_type.clone(),
                    entity_id: item.entity_id.clone(),
                    operation: item.operation.clone(),
                    payload,
                })
            })
            .collect();

        if !mutations.is_empty() {
            let _ = run_with_refresh(state, |base_url, token| {
                let http = state.http.clone();
                let muts = mutations.clone();
                async move { remote_push(&http, &base_url, &token, &muts).await }
            })
            .await?;

            let ids: Vec<i64> = outbox.iter().map(|o| o.id).collect();
            let conn = state.lock_db()?;
            delete_outbox_ids(&conn, &ids)?;
        }
    }

    let pull = run_with_refresh(state, |base_url, token| {
        let http = state.http.clone();
        async move { remote_pull(&http, &base_url, &token, since_ms).await }
    })
    .await?;

    {
        let conn = state.lock_db()?;
        apply_pull_payload(&conn, pull)?;
    }
    build_session_state(state)
}

#[tauri::command]
pub fn get_sync_config(state: State<'_, AppRuntimeState>) -> AppResult<SyncConfigDto> {
    let conn = state.lock_db()?;
    read_sync_config(&conn)
}

#[tauri::command]
pub fn set_sync_config(
    state: State<'_, AppRuntimeState>,
    api_base_url: String,
) -> AppResult<SyncConfigDto> {
    let conn = state.lock_db()?;
    set_app_state(&conn, "api_base_url", api_base_url.trim())?;
    read_sync_config(&conn)
}

#[tauri::command]
pub async fn sync_now(state: State<'_, AppRuntimeState>) -> AppResult<SessionStateDto> {
    execute_sync(&state).await
}

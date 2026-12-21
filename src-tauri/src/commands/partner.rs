use crate::commands::sync::{
    execute_sync, run_with_refresh, upsert_user_with_optional_partner,
};
use crate::dto::UserProfileDto;
use crate::state::AppRuntimeState;
use crate::storage::sqlite::{
    get_app_state, get_user_by_id, now_epoch_ms, require_active_user_id, upsert_user_row,
    user_to_dto,
};
use crate::sync::client::{remote_link_partner, remote_unlink_partner};
use luna_core::error::{AppError, AppResult, ErrorCode};
use tauri::State;

#[tauri::command]
pub async fn link_partner(
    state: State<'_, AppRuntimeState>,
    partner_code: String,
    partner_name: Option<String>,
) -> AppResult<UserProfileDto> {
    let target_code = partner_code.trim().to_string();
    let display_name = partner_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let (active_id, has_cloud_auth) = {
        let conn = state.lock_db()?;
        let uid = require_active_user_id(&conn)?;
        if uid == target_code {
            return Err(AppError::new(ErrorCode::Partner001));
        }
        let api_url = get_app_state(&conn, "api_base_url")?.unwrap_or_default();
        let token = get_app_state(&conn, "access_token")?.unwrap_or_default();
        (uid, !api_url.trim().is_empty() && !token.is_empty())
    };

    if has_cloud_auth {
        let code_copy = target_code.clone();
        let name_copy = display_name.clone();
        let res = run_with_refresh(&state, |base_url, token| {
            let http = state.http.clone();
            let c = code_copy.clone();
            let n = name_copy.clone();
            async move { remote_link_partner(&http, &base_url, &token, &c, n.as_deref()).await }
        })
        .await?;

        {
            let conn = state.lock_db()?;
            let tx = conn
                .unchecked_transaction()
                .map_err(|_| AppError::new(ErrorCode::Db002))?;
            upsert_user_with_optional_partner(&tx, &res.user, res.partner.as_ref())?;
            tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
        }
        let _ = execute_sync(&state).await;
    } else {
        let conn = state.lock_db()?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|_| AppError::new(ErrorCode::Db002))?;
        let mut active =
            get_user_by_id(&tx, &active_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
        let mut partner = get_user_by_id(&tx, &target_code)?
            .ok_or_else(|| AppError::new(ErrorCode::Partner002))?;

        if active.partner_id.is_some() || partner.partner_id.is_some() {
            return Err(AppError::new(ErrorCode::Partner003));
        }

        let now = now_epoch_ms();
        let active_gender = active.gender.clone();
        let partner_gender = partner.gender.clone();

        active.partner_id = Some(partner.id.clone());
        active.partner_name = display_name;
        active.partner_gender = Some(partner_gender);
        active.updated_at = now;

        partner.partner_id = Some(active.id.clone());
        partner.partner_gender = Some(active_gender);
        partner.updated_at = now;

        upsert_user_row(&tx, &active)?;
        upsert_user_row(&tx, &partner)?;
        tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    }

    let conn = state.lock_db()?;
    let updated =
        get_user_by_id(&conn, &active_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
    Ok(user_to_dto(&updated, &state.app_data_dir))
}

#[tauri::command]
pub async fn unlink_partner(state: State<'_, AppRuntimeState>) -> AppResult<UserProfileDto> {
    let (active_id, has_cloud_auth) = {
        let conn = state.lock_db()?;
        let uid = require_active_user_id(&conn)?;
        let api_url = get_app_state(&conn, "api_base_url")?.unwrap_or_default();
        let token = get_app_state(&conn, "access_token")?.unwrap_or_default();
        (uid, !api_url.trim().is_empty() && !token.is_empty())
    };

    if has_cloud_auth {
        let res = run_with_refresh(&state, |base_url, token| {
            let http = state.http.clone();
            async move { remote_unlink_partner(&http, &base_url, &token).await }
        })
        .await?;
        let conn = state.lock_db()?;
        upsert_user_with_optional_partner(&conn, &res.user, None)?;
    } else {
        let conn = state.lock_db()?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|_| AppError::new(ErrorCode::Db002))?;
        let mut active =
            get_user_by_id(&tx, &active_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
        let partner_id = active
            .partner_id
            .take()
            .ok_or_else(|| AppError::new(ErrorCode::Partner004))?;
        let now = now_epoch_ms();
        active.partner_name = None;
        active.partner_gender = None;
        active.updated_at = now;
        upsert_user_row(&tx, &active)?;

        if let Some(mut partner) = get_user_by_id(&tx, &partner_id)? {
            partner.partner_id = None;
            partner.partner_name = None;
            partner.partner_gender = None;
            partner.updated_at = now;
            upsert_user_row(&tx, &partner)?;
        }
        tx.commit().map_err(|_| AppError::new(ErrorCode::Db002))?;
    }

    let conn = state.lock_db()?;
    let updated =
        get_user_by_id(&conn, &active_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
    Ok(user_to_dto(&updated, &state.app_data_dir))
}

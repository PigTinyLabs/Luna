use crate::commands::sync::{
    apply_pull_payload, build_session_state, remote_user_to_stored, run_with_refresh,
};
use crate::dto::SessionStateDto;
use crate::state::AppRuntimeState;
use crate::storage::sqlite::{
    delete_app_state, get_app_state, get_user_by_email, get_user_by_id, now_epoch_ms,
    require_active_user_id, set_app_state, upsert_user_row, StoredUserRow,
};
use crate::sync::client::{
    remote_change_password, remote_login, remote_logout, remote_pull, remote_register,
};
use argon2::password_hash::SaltString;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use luna_core::error::{AppError, AppResult, ErrorCode};
use rand_core::OsRng;
use tauri::State;
use uuid::Uuid;

fn normalize_email(raw: &str) -> AppResult<String> {
    let email = raw.trim().to_lowercase();
    let parts: Vec<&str> = email.split('@').collect();
    if parts.len() != 2 || parts[0].is_empty() || !parts[1].contains('.') {
        return Err(AppError::new(ErrorCode::Auth005));
    }
    Ok(email)
}

fn validate_password(password: &str) -> AppResult<()> {
    if password.chars().count() < 6 {
        return Err(AppError::new(ErrorCode::Auth004));
    }
    Ok(())
}

async fn hash_password_async(password: String) -> AppResult<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|_| AppError::new(ErrorCode::Sys001))
    })
    .await
    .map_err(|_| AppError::new(ErrorCode::Sys001))?
}

async fn verify_password_async(password: String, hash: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(parsed) = PasswordHash::new(&hash) else {
            return false;
        };
        Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok()
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
pub fn get_session_state(state: State<'_, AppRuntimeState>) -> AppResult<SessionStateDto> {
    build_session_state(&state)
}

#[tauri::command]
pub async fn register_user(
    state: State<'_, AppRuntimeState>,
    email: String,
    password: String,
    locale: Option<String>,
) -> AppResult<SessionStateDto> {
    let clean_email = normalize_email(&email)?;
    validate_password(&password)?;
    let chosen_locale = match locale.as_deref() {
        Some("en") => "en".to_string(),
        _ => "vi".to_string(),
    };

    let api_base_url = {
        let conn = state.lock_db()?;
        get_app_state(&conn, "api_base_url")?.unwrap_or_default()
    };

    let local_hash = hash_password_async(password.clone()).await?;

    if !api_base_url.trim().is_empty() {
        let auth_payload =
            remote_register(&state.http, &api_base_url, &clean_email, &password, &chosen_locale)
                .await?;
        let conn = state.lock_db()?;
        let mut stored = remote_user_to_stored(&auth_payload.user, None);
        stored.password_hash = Some(local_hash);
        upsert_user_row(&conn, &stored)?;
        set_app_state(&conn, "active_user_id", &stored.id)?;
        set_app_state(&conn, "access_token", &auth_payload.access_token)?;
        set_app_state(&conn, "refresh_token", &auth_payload.refresh_token)?;
        set_app_state(&conn, "last_sync_at", "0")?;
    } else {
        let conn = state.lock_db()?;
        if get_user_by_email(&conn, &clean_email)?.is_some() {
            return Err(AppError::new(ErrorCode::Auth002));
        }
        let now = now_epoch_ms();
        let row = StoredUserRow {
            id: Uuid::new_v4().to_string(),
            email: clean_email,
            password_hash: Some(local_hash),
            gender: "female".to_string(),
            partner_id: None,
            partner_name: None,
            partner_gender: None,
            theme_background: String::new(),
            custom_bg_path: None,
            period_icon: "🩸".to_string(),
            average_cycle_length: 28,
            average_period_length: 5,
            pregnancy_start_date: None,
            locale: chosen_locale,
            created_at: now,
            updated_at: now,
        };
        upsert_user_row(&conn, &row)?;
        set_app_state(&conn, "active_user_id", &row.id)?;
    }

    build_session_state(&state)
}

#[tauri::command]
pub async fn login_user(
    state: State<'_, AppRuntimeState>,
    email: String,
    password: String,
) -> AppResult<SessionStateDto> {
    let clean_email = normalize_email(&email)?;
    let api_base_url = {
        let conn = state.lock_db()?;
        get_app_state(&conn, "api_base_url")?.unwrap_or_default()
    };

    if !api_base_url.trim().is_empty() {
        match remote_login(&state.http, &api_base_url, &clean_email, &password).await {
            Ok(auth_payload) => {
                let local_hash = hash_password_async(password).await?;
                {
                    let conn = state.lock_db()?;
                    let existing_bg = get_user_by_id(&conn, &auth_payload.user.id)?
                        .and_then(|u| u.custom_bg_path);
                    let mut stored = remote_user_to_stored(&auth_payload.user, existing_bg);
                    stored.password_hash = Some(local_hash);
                    upsert_user_row(&conn, &stored)?;
                    set_app_state(&conn, "active_user_id", &stored.id)?;
                    set_app_state(&conn, "access_token", &auth_payload.access_token)?;
                    set_app_state(&conn, "refresh_token", &auth_payload.refresh_token)?;
                }
                if let Ok(pull) =
                    remote_pull(&state.http, &api_base_url, &auth_payload.access_token, 0).await
                {
                    let conn = state.lock_db()?;
                    apply_pull_payload(&conn, pull)?;
                }
                return build_session_state(&state);
            }
            Err(err) if err.code != ErrorCode::Sync001 => return Err(err),
            Err(_) => {}
        }
    }

    let (user_id, stored_hash) = {
        let conn = state.lock_db()?;
        let user = get_user_by_email(&conn, &clean_email)?
            .ok_or_else(|| AppError::new(ErrorCode::Auth001))?;
        let hash = user
            .password_hash
            .ok_or_else(|| AppError::new(ErrorCode::Auth001))?;
        (user.id, hash)
    };

    if !verify_password_async(password, stored_hash).await {
        return Err(AppError::new(ErrorCode::Auth001));
    }

    {
        let conn = state.lock_db()?;
        set_app_state(&conn, "active_user_id", &user_id)?;
    }

    build_session_state(&state)
}

#[tauri::command]
pub async fn change_password(
    state: State<'_, AppRuntimeState>,
    new_password: String,
) -> AppResult<()> {
    validate_password(&new_password)?;
    let (user_id, has_cloud_auth) = {
        let conn = state.lock_db()?;
        let uid = require_active_user_id(&conn)?;
        let api_url = get_app_state(&conn, "api_base_url")?.unwrap_or_default();
        let token = get_app_state(&conn, "access_token")?.unwrap_or_default();
        (uid, !api_url.trim().is_empty() && !token.is_empty())
    };

    if has_cloud_auth {
        let pw = new_password.clone();
        run_with_refresh(&state, |base_url, token| {
            let http = state.http.clone();
            let password_copy = pw.clone();
            async move { remote_change_password(&http, &base_url, &token, &password_copy).await }
        })
        .await?;
    }

    let new_hash = hash_password_async(new_password).await?;
    let conn = state.lock_db()?;
    let mut user =
        get_user_by_id(&conn, &user_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
    user.password_hash = Some(new_hash);
    user.updated_at = now_epoch_ms();
    upsert_user_row(&conn, &user)?;
    Ok(())
}

#[tauri::command]
pub async fn logout_user(state: State<'_, AppRuntimeState>) -> AppResult<SessionStateDto> {
    let remote_creds = {
        let conn = state.lock_db()?;
        let api_url = get_app_state(&conn, "api_base_url")?.unwrap_or_default();
        let access_token = get_app_state(&conn, "access_token")?.unwrap_or_default();
        let refresh_token = get_app_state(&conn, "refresh_token")?.unwrap_or_default();
        if !api_url.trim().is_empty() && !access_token.is_empty() {
            Some((api_url, access_token, refresh_token))
        } else {
            None
        }
    };

    if let Some((api_url, access_token, refresh_token)) = remote_creds {
        let _ = remote_logout(&state.http, &api_url, &access_token, &refresh_token).await;
    }

    {
        let conn = state.lock_db()?;
        delete_app_state(&conn, "active_user_id")?;
        delete_app_state(&conn, "access_token")?;
        delete_app_state(&conn, "refresh_token")?;
        delete_app_state(&conn, "last_sync_at")?;
    }
    build_session_state(&state)
}

use luna_core::error::{AppError, AppResult, ErrorCode};
use reqwest::Client;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteUserPayload {
    pub id: String,
    pub email: String,
    pub gender: String,
    pub partner_id: Option<String>,
    pub partner_name: Option<String>,
    pub partner_gender: Option<String>,
    pub theme_background: String,
    pub period_icon: String,
    pub average_cycle_length: u16,
    pub average_period_length: u16,
    pub pregnancy_start_date: Option<String>,
    pub locale: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSuccessPayload {
    pub access_token: String,
    pub refresh_token: String,
    pub user: RemoteUserPayload,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RefreshSuccessPayload {
    pub access_token: String,
    pub refresh_token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteCycleRow {
    pub id: String,
    pub user_id: String,
    pub start_date: String,
    pub period_end_date: Option<String>,
    pub notes: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteDailyLogRow {
    pub id: String,
    pub user_id: String,
    pub log_date: String,
    pub bleeding: Option<String>,
    pub discharge: Option<String>,
    pub symptoms: Vec<String>,
    pub moods: Vec<String>,
    pub notes: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPullPayload {
    pub server_time: i64,
    pub user: RemoteUserPayload,
    pub partner: Option<RemoteUserPayload>,
    pub cycles: Vec<RemoteCycleRow>,
    pub daily_logs: Vec<RemoteDailyLogRow>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PushMutationPayload {
    pub entity_type: String,
    pub entity_id: String,
    pub operation: String,
    pub payload: serde_json::Value,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPushResponse {
    pub applied: usize,
    pub server_time: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartnerActionResponse {
    pub user: RemoteUserPayload,
    pub partner: Option<RemoteUserPayload>,
}

fn normalize_base_url(base_url: &str) -> String {
    base_url.trim().trim_end_matches('/').to_string()
}

async fn parse_response<T: for<'de> Deserialize<'de>>(resp: reqwest::Response) -> AppResult<T> {
    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync002))?;
    if status.is_success() {
        serde_json::from_str::<T>(&text).map_err(|_| AppError::new(ErrorCode::Sync002))
    } else if let Ok(app_err) = serde_json::from_str::<AppError>(&text) {
        Err(app_err)
    } else {
        Err(AppError::new(ErrorCode::Sync002))
    }
}

pub async fn remote_register(
    http: &Client,
    base_url: &str,
    email: &str,
    password: &str,
    locale: &str,
) -> AppResult<AuthSuccessPayload> {
    let url = format!("{}/api/auth/register", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .json(&serde_json::json!({
            "email": email,
            "password": password,
            "locale": locale,
        }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_login(
    http: &Client,
    base_url: &str,
    email: &str,
    password: &str,
) -> AppResult<AuthSuccessPayload> {
    let url = format!("{}/api/auth/login", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .json(&serde_json::json!({
            "email": email,
            "password": password,
        }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_refresh(
    http: &Client,
    base_url: &str,
    refresh_token: &str,
) -> AppResult<RefreshSuccessPayload> {
    let url = format!("{}/api/auth/refresh", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .json(&serde_json::json!({ "refreshToken": refresh_token }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_logout(
    http: &Client,
    base_url: &str,
    access_token: &str,
    refresh_token: &str,
) -> AppResult<()> {
    let url = format!("{}/api/auth/logout", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .bearer_auth(access_token)
        .json(&serde_json::json!({ "refreshToken": refresh_token }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    let _: serde_json::Value = parse_response(resp).await?;
    Ok(())
}

pub async fn remote_change_password(
    http: &Client,
    base_url: &str,
    access_token: &str,
    new_password: &str,
) -> AppResult<()> {
    let url = format!("{}/api/auth/change-password", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .bearer_auth(access_token)
        .json(&serde_json::json!({ "newPassword": new_password }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    let _: serde_json::Value = parse_response(resp).await?;
    Ok(())
}

pub async fn remote_link_partner(
    http: &Client,
    base_url: &str,
    access_token: &str,
    partner_id: &str,
    partner_name: Option<&str>,
) -> AppResult<PartnerActionResponse> {
    let url = format!("{}/api/partner/link", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .bearer_auth(access_token)
        .json(&serde_json::json!({
            "partnerId": partner_id,
            "partnerName": partner_name,
        }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_unlink_partner(
    http: &Client,
    base_url: &str,
    access_token: &str,
) -> AppResult<PartnerActionResponse> {
    let url = format!("{}/api/partner/unlink", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .bearer_auth(access_token)
        .json(&serde_json::json!({}))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_push(
    http: &Client,
    base_url: &str,
    access_token: &str,
    mutations: &[PushMutationPayload],
) -> AppResult<SyncPushResponse> {
    let url = format!("{}/api/sync/push", normalize_base_url(base_url));
    let resp = http
        .post(url)
        .bearer_auth(access_token)
        .json(&serde_json::json!({ "mutations": mutations }))
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

pub async fn remote_pull(
    http: &Client,
    base_url: &str,
    access_token: &str,
    since_ms: i64,
) -> AppResult<SyncPullPayload> {
    let url = format!(
        "{}/api/sync/pull?since={}",
        normalize_base_url(base_url),
        since_ms
    );
    let resp = http
        .get(url)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|_| AppError::new(ErrorCode::Sync001))?;
    parse_response(resp).await
}

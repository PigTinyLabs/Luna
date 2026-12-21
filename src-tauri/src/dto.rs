use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserProfileDto {
    pub id: String,
    pub email: String,
    pub gender: String,
    pub partner_id: Option<String>,
    pub partner_name: Option<String>,
    pub partner_gender: Option<String>,
    pub theme_background: String,
    pub custom_bg_data_url: Option<String>,
    pub period_icon: String,
    pub average_cycle_length: u16,
    pub average_period_length: u16,
    pub pregnancy_start_date: Option<String>,
    pub locale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncConfigDto {
    pub api_base_url: String,
    pub last_sync_at: i64,
    pub pending_count: usize,
    pub is_cloud_authenticated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStateDto {
    pub current_user: Option<UserProfileDto>,
    pub sync: SyncConfigDto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummaryDto {
    pub cycles_imported: usize,
    pub daily_logs_imported: usize,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProfileInput {
    pub gender: Option<String>,
    pub partner_name: Option<String>,
    pub theme_background: Option<String>,
    pub period_icon: Option<String>,
    pub average_cycle_length: Option<u16>,
    pub average_period_length: Option<u16>,
    pub pregnancy_start_date: Option<Option<String>>,
    pub locale: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveDailyLogInput {
    pub log_date: String,
    pub bleeding: Option<String>,
    pub discharge: Option<String>,
    pub symptoms: Vec<String>,
    pub moods: Vec<String>,
    pub notes: String,
}

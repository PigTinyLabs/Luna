use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ErrorCode {
    #[serde(rename = "AUTH_001")]
    Auth001,
    #[serde(rename = "AUTH_002")]
    Auth002,
    #[serde(rename = "AUTH_003")]
    Auth003,
    #[serde(rename = "AUTH_004")]
    Auth004,
    #[serde(rename = "AUTH_005")]
    Auth005,
    #[serde(rename = "AUTH_006")]
    Auth006,
    #[serde(rename = "CYCLE_001")]
    Cycle001,
    #[serde(rename = "CYCLE_002")]
    Cycle002,
    #[serde(rename = "CYCLE_003")]
    Cycle003,
    #[serde(rename = "CYCLE_004")]
    Cycle004,
    #[serde(rename = "CYCLE_005")]
    Cycle005,
    #[serde(rename = "CYCLE_006")]
    Cycle006,
    #[serde(rename = "LOG_001")]
    Log001,
    #[serde(rename = "LOG_002")]
    Log002,
    #[serde(rename = "PARTNER_001")]
    Partner001,
    #[serde(rename = "PARTNER_002")]
    Partner002,
    #[serde(rename = "PARTNER_003")]
    Partner003,
    #[serde(rename = "PARTNER_004")]
    Partner004,
    #[serde(rename = "SETTINGS_001")]
    Settings001,
    #[serde(rename = "SETTINGS_002")]
    Settings002,
    #[serde(rename = "DB_001")]
    Db001,
    #[serde(rename = "DB_002")]
    Db002,
    #[serde(rename = "SYNC_001")]
    Sync001,
    #[serde(rename = "SYNC_002")]
    Sync002,
    #[serde(rename = "SYS_001")]
    Sys001,
    #[serde(rename = "SYS_002")]
    Sys002,
}

impl ErrorCode {
    pub fn as_str(self) -> &'static str {
        match self {
            ErrorCode::Auth001 => "AUTH_001",
            ErrorCode::Auth002 => "AUTH_002",
            ErrorCode::Auth003 => "AUTH_003",
            ErrorCode::Auth004 => "AUTH_004",
            ErrorCode::Auth005 => "AUTH_005",
            ErrorCode::Auth006 => "AUTH_006",
            ErrorCode::Cycle001 => "CYCLE_001",
            ErrorCode::Cycle002 => "CYCLE_002",
            ErrorCode::Cycle003 => "CYCLE_003",
            ErrorCode::Cycle004 => "CYCLE_004",
            ErrorCode::Cycle005 => "CYCLE_005",
            ErrorCode::Cycle006 => "CYCLE_006",
            ErrorCode::Log001 => "LOG_001",
            ErrorCode::Log002 => "LOG_002",
            ErrorCode::Partner001 => "PARTNER_001",
            ErrorCode::Partner002 => "PARTNER_002",
            ErrorCode::Partner003 => "PARTNER_003",
            ErrorCode::Partner004 => "PARTNER_004",
            ErrorCode::Settings001 => "SETTINGS_001",
            ErrorCode::Settings002 => "SETTINGS_002",
            ErrorCode::Db001 => "DB_001",
            ErrorCode::Db002 => "DB_002",
            ErrorCode::Sync001 => "SYNC_001",
            ErrorCode::Sync002 => "SYNC_002",
            ErrorCode::Sys001 => "SYS_001",
            ErrorCode::Sys002 => "SYS_002",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: ErrorCode,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub params: Option<BTreeMap<String, String>>,
}

impl AppError {
    pub fn new(code: ErrorCode) -> Self {
        Self { code, params: None }
    }

    pub fn with_param(code: ErrorCode, key: impl Into<String>, value: impl Into<String>) -> Self {
        let mut params = BTreeMap::new();
        params.insert(key.into(), value.into());
        Self {
            code,
            params: Some(params),
        }
    }
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.code.as_str())
    }
}

impl std::error::Error for AppError {}

pub type AppResult<T> = Result<T, AppError>;

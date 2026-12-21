use luna_core::error::{AppError, AppResult, ErrorCode};
use reqwest::Client;
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct AppRuntimeState {
    pub app_data_dir: PathBuf,
    pub db: Mutex<Connection>,
    pub http: Client,
}

impl AppRuntimeState {
    pub fn lock_db(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.db
            .lock()
            .map_err(|_| AppError::new(ErrorCode::Db002))
    }
}

pub mod commands;
pub mod dto;
pub mod state;
pub mod storage;
pub mod sync;

use reqwest::Client;
use state::AppRuntimeState;
use std::sync::Mutex;
use std::time::Duration;
use storage::sqlite::open_and_migrate;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let db_path = app_data_dir.join("luna.db");
            let conn = open_and_migrate(&db_path)?;
            let http = Client::builder()
                .timeout(Duration::from_secs(15))
                .connect_timeout(Duration::from_secs(5))
                .build()?;
            let runtime = AppRuntimeState {
                app_data_dir,
                db: Mutex::new(conn),
                http,
            };
            app.manage(runtime);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::auth::get_session_state,
            commands::auth::register_user,
            commands::auth::login_user,
            commands::auth::change_password,
            commands::auth::logout_user,
            commands::cycle::get_home_overview,
            commands::cycle::get_calendar_range,
            commands::cycle::get_insights_report,
            commands::cycle::get_all_cycles,
            commands::cycle::start_new_cycle,
            commands::cycle::add_historical_cycles_by_starts,
            commands::cycle::add_historical_cycles_by_period_days,
            commands::cycle::delete_cycle,
            commands::daily_log::get_daily_log,
            commands::daily_log::get_all_daily_logs,
            commands::daily_log::save_daily_log,
            commands::partner::link_partner,
            commands::partner::unlink_partner,
            commands::profile::update_profile,
            commands::profile::save_custom_wallpaper,
            commands::profile::export_user_data,
            commands::profile::import_user_data,
            commands::sync::get_sync_config,
            commands::sync::set_sync_config,
            commands::sync::sync_now,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

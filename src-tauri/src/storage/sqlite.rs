use crate::dto::UserProfileDto;
use crate::storage::media::read_wallpaper_data_url;
use chrono::Utc;
use luna_core::error::{AppError, AppResult, ErrorCode};
use luna_core::models::{
    BleedingLevel, CycleRecord, DailyLogRecord, DischargeLevel, UserSettings,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::Path;

const MIGRATIONS: &[(i64, &str)] = &[(1, include_str!("../../migrations/0001_init.sql"))];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredUserRow {
    pub id: String,
    pub email: String,
    pub password_hash: Option<String>,
    pub gender: String,
    pub partner_id: Option<String>,
    pub partner_name: Option<String>,
    pub partner_gender: Option<String>,
    pub theme_background: String,
    pub custom_bg_path: Option<String>,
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
pub struct OutboxItem {
    pub id: i64,
    pub entity_type: String,
    pub entity_id: String,
    pub operation: String,
    pub payload_json: String,
    pub created_at: i64,
}

pub fn now_epoch_ms() -> i64 {
    Utc::now().timestamp_millis()
}

pub fn open_and_migrate(db_path: &Path) -> AppResult<Connection> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|_| AppError::new(ErrorCode::Db001))?;
    }
    let conn = Connection::open(db_path).map_err(|_| AppError::new(ErrorCode::Db001))?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA busy_timeout = 5000;
         CREATE TABLE IF NOT EXISTS _schema_migrations (
           version INTEGER PRIMARY KEY,
           applied_at INTEGER NOT NULL
         );",
    )
    .map_err(|_| AppError::new(ErrorCode::Db001))?;

    for &(version, sql) in MIGRATIONS {
        let applied: Option<i64> = conn
            .query_row(
                "SELECT version FROM _schema_migrations WHERE version = ?1",
                params![version],
                |row| row.get(0),
            )
            .optional()
            .map_err(|_| AppError::new(ErrorCode::Db001))?;

        if applied.is_none() {
            let tx = conn
                .unchecked_transaction()
                .map_err(|_| AppError::new(ErrorCode::Db001))?;
            tx.execute_batch(sql)
                .map_err(|_| AppError::new(ErrorCode::Db001))?;
            tx.execute(
                "INSERT INTO _schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![version, now_epoch_ms()],
            )
            .map_err(|_| AppError::new(ErrorCode::Db001))?;
            tx.commit().map_err(|_| AppError::new(ErrorCode::Db001))?;
        }
    }

    Ok(conn)
}

pub fn get_app_state(conn: &Connection, key: &str) -> AppResult<Option<String>> {
    conn.query_row(
        "SELECT value FROM app_state WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
    .map_err(|_| AppError::new(ErrorCode::Db002))
}

pub fn set_app_state(conn: &Connection, key: &str, value: &str) -> AppResult<()> {
    conn.execute(
        "INSERT INTO app_state (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn delete_app_state(conn: &Connection, key: &str) -> AppResult<()> {
    conn.execute("DELETE FROM app_state WHERE key = ?1", params![key])
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn require_active_user_id(conn: &Connection) -> AppResult<String> {
    get_app_state(conn, "active_user_id")?.ok_or_else(|| AppError::new(ErrorCode::Auth006))
}

pub fn get_user_by_id(conn: &Connection, user_id: &str) -> AppResult<Option<StoredUserRow>> {
    conn.query_row(
        "SELECT id, email, password_hash, gender, partner_id, partner_name, partner_gender,
                theme_background, custom_bg_path, period_icon, average_cycle_length,
                average_period_length, pregnancy_start_date, locale, created_at, updated_at
         FROM users WHERE id = ?1",
        params![user_id],
        map_user_row,
    )
    .optional()
    .map_err(|_| AppError::new(ErrorCode::Db002))
}

pub fn get_user_by_email(conn: &Connection, email: &str) -> AppResult<Option<StoredUserRow>> {
    conn.query_row(
        "SELECT id, email, password_hash, gender, partner_id, partner_name, partner_gender,
                theme_background, custom_bg_path, period_icon, average_cycle_length,
                average_period_length, pregnancy_start_date, locale, created_at, updated_at
         FROM users WHERE email = ?1",
        params![email],
        map_user_row,
    )
    .optional()
    .map_err(|_| AppError::new(ErrorCode::Db002))
}

fn map_user_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<StoredUserRow> {
    let avg_cycle: i64 = row.get(10)?;
    let avg_period: i64 = row.get(11)?;
    Ok(StoredUserRow {
        id: row.get(0)?,
        email: row.get(1)?,
        password_hash: row.get(2)?,
        gender: row.get(3)?,
        partner_id: row.get(4)?,
        partner_name: row.get(5)?,
        partner_gender: row.get(6)?,
        theme_background: row.get(7)?,
        custom_bg_path: row.get(8)?,
        period_icon: row.get(9)?,
        average_cycle_length: avg_cycle as u16,
        average_period_length: avg_period as u16,
        pregnancy_start_date: row.get(12)?,
        locale: row.get(13)?,
        created_at: row.get(14)?,
        updated_at: row.get(15)?,
    })
}

pub fn user_to_dto(row: &StoredUserRow, app_data_dir: &Path) -> UserProfileDto {
    let custom_bg_data_url = if row.theme_background == "local" {
        row.custom_bg_path
            .as_deref()
            .and_then(|p| read_wallpaper_data_url(app_data_dir, p))
    } else {
        None
    };

    UserProfileDto {
        id: row.id.clone(),
        email: row.email.clone(),
        gender: row.gender.clone(),
        partner_id: row.partner_id.clone(),
        partner_name: row.partner_name.clone(),
        partner_gender: row.partner_gender.clone(),
        theme_background: row.theme_background.clone(),
        custom_bg_data_url,
        period_icon: row.period_icon.clone(),
        average_cycle_length: row.average_cycle_length,
        average_period_length: row.average_period_length,
        pregnancy_start_date: row.pregnancy_start_date.clone(),
        locale: row.locale.clone(),
    }
}

pub fn upsert_user_row(conn: &Connection, row: &StoredUserRow) -> AppResult<()> {
    conn.execute(
        "INSERT INTO users (
           id, email, password_hash, gender, partner_id, partner_name, partner_gender,
           theme_background, custom_bg_path, period_icon, average_cycle_length,
           average_period_length, pregnancy_start_date, locale, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
         ON CONFLICT(id) DO UPDATE SET
           email = excluded.email,
           password_hash = COALESCE(excluded.password_hash, users.password_hash),
           gender = excluded.gender,
           partner_id = excluded.partner_id,
           partner_name = excluded.partner_name,
           partner_gender = excluded.partner_gender,
           theme_background = excluded.theme_background,
           custom_bg_path = COALESCE(excluded.custom_bg_path, users.custom_bg_path),
           period_icon = excluded.period_icon,
           average_cycle_length = excluded.average_cycle_length,
           average_period_length = excluded.average_period_length,
           pregnancy_start_date = excluded.pregnancy_start_date,
           locale = excluded.locale,
           updated_at = excluded.updated_at",
        params![
            row.id,
            row.email,
            row.password_hash,
            row.gender,
            row.partner_id,
            row.partner_name,
            row.partner_gender,
            row.theme_background,
            row.custom_bg_path,
            row.period_icon,
            row.average_cycle_length as i64,
            row.average_period_length as i64,
            row.pregnancy_start_date,
            row.locale,
            row.created_at,
            row.updated_at,
        ],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn resolve_readable_target_id(conn: &Connection, requested_user_id: Option<&str>) -> AppResult<String> {
    let active_id = require_active_user_id(conn)?;
    let Some(target) = requested_user_id.filter(|s| !s.trim().is_empty()) else {
        return Ok(active_id);
    };
    if target == active_id {
        return Ok(active_id);
    }
    let active_user = get_user_by_id(conn, &active_id)?.ok_or_else(|| AppError::new(ErrorCode::Auth006))?;
    if active_user.partner_id.as_deref() == Some(target) {
        return Ok(target.to_string());
    }
    Err(AppError::new(ErrorCode::Cycle006))
}

pub fn load_user_settings_and_pregnancy(
    conn: &Connection,
    user_id: &str,
) -> AppResult<(UserSettings, Option<String>)> {
    let user = get_user_by_id(conn, user_id)?;
    match user {
        Some(u) => Ok((
            UserSettings {
                average_cycle_length: u.average_cycle_length,
                average_period_length: u.average_period_length,
            },
            u.pregnancy_start_date,
        )),
        None => Ok((UserSettings::default(), None)),
    }
}

pub fn list_active_cycles(conn: &Connection, user_id: &str) -> AppResult<Vec<CycleRecord>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, start_date, period_end_date, notes
             FROM cycles
             WHERE user_id = ?1 AND deleted_at IS NULL
             ORDER BY start_date DESC",
        )
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    let rows = stmt
        .query_map(params![user_id], |row| {
            Ok(CycleRecord {
                id: row.get(0)?,
                start_date: row.get(1)?,
                period_end_date: row.get(2)?,
                notes: row.get(3)?,
            })
        })
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    let mut result = Vec::new();
    for item in rows {
        result.push(item.map_err(|_| AppError::new(ErrorCode::Db002))?);
    }
    Ok(result)
}

pub fn insert_cycle(
    conn: &Connection,
    user_id: &str,
    cycle: &CycleRecord,
    timestamp_ms: i64,
) -> AppResult<()> {
    conn.execute(
        "UPDATE cycles
         SET deleted_at = ?1, updated_at = ?1
         WHERE user_id = ?2 AND start_date = ?3 AND id != ?4 AND deleted_at IS NULL AND updated_at <= ?1",
        params![timestamp_ms, user_id, cycle.start_date, cycle.id],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;

    conn.execute(
        "INSERT INTO cycles (id, user_id, start_date, period_end_date, notes, created_at, updated_at, deleted_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, NULL)
         ON CONFLICT(id) DO UPDATE SET
           start_date = excluded.start_date,
           period_end_date = excluded.period_end_date,
           notes = excluded.notes,
           updated_at = excluded.updated_at,
           deleted_at = NULL
         WHERE excluded.updated_at >= cycles.updated_at",
        params![
            cycle.id,
            user_id,
            cycle.start_date,
            cycle.period_end_date,
            cycle.notes,
            timestamp_ms,
        ],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn soft_delete_cycle(
    conn: &Connection,
    user_id: &str,
    cycle_id: &str,
    timestamp_ms: i64,
) -> AppResult<bool> {
    let changed = conn
        .execute(
            "UPDATE cycles
             SET deleted_at = ?1, updated_at = ?1
             WHERE id = ?2 AND user_id = ?3 AND deleted_at IS NULL",
            params![timestamp_ms, cycle_id, user_id],
        )
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(changed > 0)
}

pub fn parse_bleeding(raw: Option<&str>) -> AppResult<Option<BleedingLevel>> {
    match raw {
        None | Some("") => Ok(None),
        Some("light") => Ok(Some(BleedingLevel::Light)),
        Some("medium") => Ok(Some(BleedingLevel::Medium)),
        Some("heavy") => Ok(Some(BleedingLevel::Heavy)),
        _ => Err(AppError::new(ErrorCode::Log002)),
    }
}

pub fn parse_discharge(raw: Option<&str>) -> AppResult<Option<DischargeLevel>> {
    match raw {
        None | Some("") => Ok(None),
        Some("none") => Ok(Some(DischargeLevel::None)),
        Some("light") => Ok(Some(DischargeLevel::Light)),
        Some("creamy") => Ok(Some(DischargeLevel::Creamy)),
        Some("eggwhite") => Ok(Some(DischargeLevel::Eggwhite)),
        Some("heavy") => Ok(Some(DischargeLevel::Heavy)),
        _ => Err(AppError::new(ErrorCode::Log002)),
    }
}

pub fn bleeding_to_str(level: Option<BleedingLevel>) -> Option<&'static str> {
    match level {
        Some(BleedingLevel::Light) => Some("light"),
        Some(BleedingLevel::Medium) => Some("medium"),
        Some(BleedingLevel::Heavy) => Some("heavy"),
        None => None,
    }
}

pub fn discharge_to_str(level: Option<DischargeLevel>) -> Option<&'static str> {
    match level {
        Some(DischargeLevel::None) => Some("none"),
        Some(DischargeLevel::Light) => Some("light"),
        Some(DischargeLevel::Creamy) => Some("creamy"),
        Some(DischargeLevel::Eggwhite) => Some("eggwhite"),
        Some(DischargeLevel::Heavy) => Some("heavy"),
        None => None,
    }
}

fn map_daily_log_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<DailyLogRecord> {
    let bleeding_raw: Option<String> = row.get(2)?;
    let discharge_raw: Option<String> = row.get(3)?;
    let symptoms_raw: String = row.get(4)?;
    let moods_raw: String = row.get(5)?;
    let symptoms: Vec<String> = serde_json::from_str(&symptoms_raw).unwrap_or_default();
    let moods: Vec<String> = serde_json::from_str(&moods_raw).unwrap_or_default();
    let bleeding = parse_bleeding(bleeding_raw.as_deref()).unwrap_or(None);
    let discharge = parse_discharge(discharge_raw.as_deref()).unwrap_or(None);
    Ok(DailyLogRecord {
        id: row.get(0)?,
        log_date: row.get(1)?,
        bleeding,
        discharge,
        symptoms,
        moods,
        notes: row.get(6)?,
    })
}

pub fn get_daily_log_by_date(
    conn: &Connection,
    user_id: &str,
    log_date: &str,
) -> AppResult<Option<DailyLogRecord>> {
    conn.query_row(
        "SELECT id, log_date, bleeding, discharge, symptoms_json, moods_json, notes
         FROM daily_logs
         WHERE user_id = ?1 AND log_date = ?2 AND deleted_at IS NULL",
        params![user_id, log_date],
        map_daily_log_row,
    )
    .optional()
    .map_err(|_| AppError::new(ErrorCode::Db002))
}

pub fn list_active_daily_logs(conn: &Connection, user_id: &str) -> AppResult<Vec<DailyLogRecord>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, log_date, bleeding, discharge, symptoms_json, moods_json, notes
             FROM daily_logs
             WHERE user_id = ?1 AND deleted_at IS NULL
             ORDER BY log_date DESC",
        )
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    let rows = stmt
        .query_map(params![user_id], map_daily_log_row)
        .map_err(|_| AppError::new(ErrorCode::Db002))?;

    let mut result = Vec::new();
    for item in rows {
        result.push(item.map_err(|_| AppError::new(ErrorCode::Db002))?);
    }
    Ok(result)
}

pub fn upsert_daily_log(
    conn: &Connection,
    user_id: &str,
    record: &DailyLogRecord,
    timestamp_ms: i64,
) -> AppResult<()> {
    let symptoms_json =
        serde_json::to_string(&record.symptoms).map_err(|_| AppError::new(ErrorCode::Db002))?;
    let moods_json =
        serde_json::to_string(&record.moods).map_err(|_| AppError::new(ErrorCode::Db002))?;
    let bleeding_str = bleeding_to_str(record.bleeding);
    let discharge_str = discharge_to_str(record.discharge);

    conn.execute(
        "INSERT INTO daily_logs (
           id, user_id, log_date, bleeding, discharge, symptoms_json, moods_json, notes,
           created_at, updated_at, deleted_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, NULL)
         ON CONFLICT(user_id, log_date) WHERE deleted_at IS NULL DO UPDATE SET
           bleeding = excluded.bleeding,
           discharge = excluded.discharge,
           symptoms_json = excluded.symptoms_json,
           moods_json = excluded.moods_json,
           notes = excluded.notes,
           updated_at = excluded.updated_at
         WHERE excluded.updated_at >= daily_logs.updated_at",
        params![
            record.id,
            user_id,
            record.log_date,
            bleeding_str,
            discharge_str,
            symptoms_json,
            moods_json,
            record.notes,
            timestamp_ms,
        ],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn enqueue_outbox(
    conn: &Connection,
    entity_type: &str,
    entity_id: &str,
    operation: &str,
    payload: &serde_json::Value,
    timestamp_ms: i64,
) -> AppResult<()> {
    let payload_json =
        serde_json::to_string(payload).map_err(|_| AppError::new(ErrorCode::Db002))?;
    conn.execute(
        "DELETE FROM sync_outbox WHERE entity_type = ?1 AND entity_id = ?2",
        params![entity_type, entity_id],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    conn.execute(
        "INSERT INTO sync_outbox (entity_type, entity_id, operation, payload_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![entity_type, entity_id, operation, payload_json, timestamp_ms],
    )
    .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(())
}

pub fn enqueue_cycle_upsert(
    conn: &Connection,
    cycle: &CycleRecord,
    timestamp_ms: i64,
) -> AppResult<()> {
    enqueue_outbox(
        conn,
        "cycle",
        &cycle.id,
        "upsert",
        &json!({
            "id": cycle.id,
            "startDate": cycle.start_date,
            "periodEndDate": cycle.period_end_date,
            "notes": cycle.notes,
            "updatedAt": timestamp_ms,
        }),
        timestamp_ms,
    )
}

pub fn enqueue_cycle_delete(
    conn: &Connection,
    cycle_id: &str,
    timestamp_ms: i64,
) -> AppResult<()> {
    enqueue_outbox(
        conn,
        "cycle",
        cycle_id,
        "delete",
        &json!({
            "id": cycle_id,
            "deletedAt": timestamp_ms,
            "updatedAt": timestamp_ms,
        }),
        timestamp_ms,
    )
}

pub fn enqueue_daily_log_upsert(
    conn: &Connection,
    record: &DailyLogRecord,
    timestamp_ms: i64,
) -> AppResult<()> {
    enqueue_outbox(
        conn,
        "daily_log",
        &record.id,
        "upsert",
        &json!({
            "id": record.id,
            "logDate": record.log_date,
            "bleeding": bleeding_to_str(record.bleeding),
            "discharge": discharge_to_str(record.discharge),
            "symptoms": record.symptoms,
            "moods": record.moods,
            "notes": record.notes,
            "updatedAt": timestamp_ms,
        }),
        timestamp_ms,
    )
}

pub fn enqueue_profile_upsert(
    conn: &Connection,
    user: &StoredUserRow,
    timestamp_ms: i64,
) -> AppResult<()> {
    let mut payload = json!({
        "gender": user.gender,
        "partnerName": user.partner_name,
        "periodIcon": user.period_icon,
        "averageCycleLength": user.average_cycle_length,
        "averagePeriodLength": user.average_period_length,
        "pregnancyStartDate": user.pregnancy_start_date,
        "locale": user.locale,
        "updatedAt": timestamp_ms,
    });
    if user.theme_background != "local" {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert(
                "themeBackground".to_string(),
                json!(user.theme_background),
            );
        }
    }
    enqueue_outbox(conn, "profile", &user.id, "upsert", &payload, timestamp_ms)
}

pub fn count_outbox(conn: &Connection) -> AppResult<usize> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM sync_outbox", [], |row| row.get(0))
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    Ok(count.max(0) as usize)
}

pub fn list_outbox(conn: &Connection) -> AppResult<Vec<OutboxItem>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, entity_type, entity_id, operation, payload_json, created_at
             FROM sync_outbox ORDER BY id ASC",
        )
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    let rows = stmt
        .query_map([], |row| {
            Ok(OutboxItem {
                id: row.get(0)?,
                entity_type: row.get(1)?,
                entity_id: row.get(2)?,
                operation: row.get(3)?,
                payload_json: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|_| AppError::new(ErrorCode::Db002))?;
    let mut items = Vec::new();
    for item in rows {
        items.push(item.map_err(|_| AppError::new(ErrorCode::Db002))?);
    }
    Ok(items)
}

pub fn delete_outbox_ids(conn: &Connection, ids: &[i64]) -> AppResult<()> {
    for id in ids {
        conn.execute("DELETE FROM sync_outbox WHERE id = ?1", params![id])
            .map_err(|_| AppError::new(ErrorCode::Db002))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_db() -> Connection {
        let unique = format!(
            "luna-test-{}-{}-{}.db",
            std::process::id(),
            now_epoch_ms(),
            uuid::Uuid::new_v4()
        );
        let path = std::env::temp_dir().join(unique);
        let conn = open_and_migrate(&path).unwrap();
        let _ = std::fs::remove_file(path);
        conn
    }

    #[test]
    fn sqlite_crud_and_partner_authorization() {
        let conn = test_db();
        let now = now_epoch_ms();
        let user_a = StoredUserRow {
            id: "user-a".to_string(),
            email: "a@example.com".to_string(),
            password_hash: Some("hash".to_string()),
            gender: "female".to_string(),
            partner_id: Some("user-b".to_string()),
            partner_name: Some("B".to_string()),
            partner_gender: Some("female".to_string()),
            theme_background: String::new(),
            custom_bg_path: None,
            period_icon: "🩸".to_string(),
            average_cycle_length: 28,
            average_period_length: 5,
            pregnancy_start_date: None,
            locale: "vi".to_string(),
            created_at: now,
            updated_at: now,
        };
        let mut user_b = user_a.clone();
        user_b.id = "user-b".to_string();
        user_b.email = "b@example.com".to_string();
        user_b.partner_id = Some("user-a".to_string());

        let mut user_a_init = user_a.clone();
        user_a_init.partner_id = None;
        upsert_user_row(&conn, &user_a_init).unwrap();
        upsert_user_row(&conn, &user_b).unwrap();
        upsert_user_row(&conn, &user_a).unwrap();
        set_app_state(&conn, "active_user_id", "user-a").unwrap();

        assert_eq!(
            resolve_readable_target_id(&conn, Some("user-b")).unwrap(),
            "user-b"
        );
        assert!(resolve_readable_target_id(&conn, Some("stranger")).is_err());

        let c1 = CycleRecord {
            id: "c1".to_string(),
            start_date: "2026-10-01".to_string(),
            period_end_date: Some("2026-10-05".to_string()),
            notes: None,
        };
        insert_cycle(&conn, "user-a", &c1, now).unwrap();
        assert_eq!(list_active_cycles(&conn, "user-a").unwrap().len(), 1);
        assert!(soft_delete_cycle(&conn, "user-a", "c1", now + 1).unwrap());
        assert_eq!(list_active_cycles(&conn, "user-a").unwrap().len(), 0);

        let log = DailyLogRecord {
            id: "l1".to_string(),
            log_date: "2026-10-01".to_string(),
            bleeding: Some(BleedingLevel::Medium),
            discharge: Some(DischargeLevel::Creamy),
            symptoms: vec!["cramps".to_string()],
            moods: vec!["calm".to_string()],
            notes: "ok".to_string(),
        };
        upsert_daily_log(&conn, "user-a", &log, now).unwrap();
        let fetched = get_daily_log_by_date(&conn, "user-a", "2026-10-01")
            .unwrap()
            .unwrap();
        assert_eq!(fetched.bleeding, Some(BleedingLevel::Medium));
        assert_eq!(fetched.symptoms, vec!["cramps"]);
    }

    #[test]
    fn outbox_coalesces_repeated_mutations_and_cycle_lww_prevents_stale_overwrite() {
        let conn = test_db();
        let now = now_epoch_ms();
        let user = StoredUserRow {
            id: "u1".to_string(),
            email: "u1@example.com".to_string(),
            password_hash: Some("hash".to_string()),
            gender: "female".to_string(),
            partner_id: None,
            partner_name: None,
            partner_gender: None,
            theme_background: "local".to_string(),
            custom_bg_path: None,
            period_icon: "🩸".to_string(),
            average_cycle_length: 28,
            average_period_length: 5,
            pregnancy_start_date: None,
            locale: "vi".to_string(),
            created_at: now,
            updated_at: now,
        };
        upsert_user_row(&conn, &user).unwrap();

        enqueue_profile_upsert(&conn, &user, now).unwrap();
        enqueue_profile_upsert(&conn, &user, now + 100).unwrap();
        let items = list_outbox(&conn).unwrap();
        assert_eq!(items.len(), 1);
        assert!(!items[0].payload_json.contains("themeBackground"));

        let c_new = CycleRecord {
            id: "c-lww".to_string(),
            start_date: "2026-10-01".to_string(),
            period_end_date: Some("2026-10-06".to_string()),
            notes: Some("newer".to_string()),
        };
        let c_stale = CycleRecord {
            id: "c-lww".to_string(),
            start_date: "2026-10-01".to_string(),
            period_end_date: Some("2026-10-03".to_string()),
            notes: Some("stale".to_string()),
        };
        insert_cycle(&conn, "u1", &c_new, 2000).unwrap();
        insert_cycle(&conn, "u1", &c_stale, 1000).unwrap();
        let stored = list_active_cycles(&conn, "u1").unwrap();
        assert_eq!(stored[0].period_end_date.as_deref(), Some("2026-10-06"));
        assert_eq!(stored[0].notes.as_deref(), Some("newer"));
    }
}

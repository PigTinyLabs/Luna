# Luna — Database Design

## 1. Chiến lược lưu trữ

Luna dùng mô hình **Local-first SQLite + Cloud Sync (Cloudflare D1)**:
- **Local DB (`src-tauri`)**: SQLite nhúng (`rusqlite`), lưu tại `app_data_dir/luna.db`, bật `PRAGMA foreign_keys = ON` và `PRAGMA journal_mode = WAL`.
- **Remote DB (`backend/`)**: Cloudflare D1 (SQLite trên edge). Thiết kế bảng và kiểu dữ liệu đồng nhất giữa SQLite local và D1 để đơn giản hóa đồng bộ.
- Mọi ngày chu kỳ (`start_date`, `period_end_date`, `log_date`, `pregnancy_start_date`) lưu dạng `TEXT` chuẩn ISO `YYYY-MM-DD` theo lịch địa phương của người dùng.
- Mọi mốc thời gian audit/sync (`created_at`, `updated_at`, `deleted_at`) lưu dạng `INTEGER` Unix epoch milliseconds (UTC) để so sánh đồng bộ không lệch múi giờ.
- Sử dụng **soft delete** (`deleted_at IS NOT NULL`) cho `cycles` và `daily_logs` để đồng bộ xóa giữa nhiều thiết bị và bạn đời.

---

## 2. Lược đồ dữ liệu (ER Diagram)

```mermaid
erDiagram
  users ||--o{ cycles : owns
  users ||--o{ daily_logs : owns
  users ||--o| users : partner_of
  users ||--o{ auth_sessions : has
  users {
    TEXT id PK
    TEXT email UK
    TEXT password_hash
    TEXT gender
    TEXT partner_id FK
    TEXT partner_name
    TEXT theme_background
    TEXT custom_bg_path
    TEXT period_icon
    INTEGER average_cycle_length
    INTEGER average_period_length
    TEXT pregnancy_start_date
    TEXT locale
    INTEGER created_at
    INTEGER updated_at
  }
  cycles {
    TEXT id PK
    TEXT user_id FK
    TEXT start_date
    TEXT period_end_date
    TEXT notes
    INTEGER created_at
    INTEGER updated_at
    INTEGER deleted_at
  }
  daily_logs {
    TEXT id PK
    TEXT user_id FK
    TEXT log_date
    TEXT bleeding
    TEXT discharge
    TEXT symptoms_json
    TEXT moods_json
    TEXT notes
    INTEGER created_at
    INTEGER updated_at
    INTEGER deleted_at
  }
  auth_sessions {
    TEXT id PK
    TEXT user_id FK
    TEXT refresh_token_hash
    INTEGER expires_at
    INTEGER created_at
  }
```

---

## 3. Chi tiết bảng & ràng buộc

### 3.1. Bảng `users`
- `id`: `TEXT PRIMARY KEY` (UUID v4)
- `email`: `TEXT NOT NULL UNIQUE` (chuẩn hóa lowercase)
- `password_hash`: `TEXT` (nullable ở bản ghi bạn đời chỉ cache read-only cục bộ; bắt buộc trên D1 và tài khoản đăng nhập cục bộ)
- `gender`: `TEXT NOT NULL DEFAULT 'female' CHECK (gender IN ('female', 'male'))`
- `partner_id`: `TEXT NULL REFERENCES users(id) ON DELETE SET NULL`
- `partner_name`: `TEXT NULL`
- `theme_background`: `TEXT NOT NULL DEFAULT ''`
- `custom_bg_path`: `TEXT NULL` (đường dẫn file cục bộ trong app_data, không đẩy lên D1)
- `period_icon`: `TEXT NOT NULL DEFAULT '🩸'`
- `average_cycle_length`: `INTEGER NOT NULL DEFAULT 28 CHECK (average_cycle_length BETWEEN 18 AND 60)`
- `average_period_length`: `INTEGER NOT NULL DEFAULT 5 CHECK (average_period_length BETWEEN 2 AND 10)`
- `pregnancy_start_date`: `TEXT NULL` (`YYYY-MM-DD`)
- `locale`: `TEXT NOT NULL DEFAULT 'vi' CHECK (locale IN ('vi', 'en'))`
- `created_at`: `INTEGER NOT NULL`
- `updated_at`: `INTEGER NOT NULL`

### 3.2. Bảng `cycles`
- `id`: `TEXT PRIMARY KEY` (UUID v4)
- `user_id`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `start_date`: `TEXT NOT NULL` (`YYYY-MM-DD`)
- `period_end_date`: `TEXT NULL` (`YYYY-MM-DD`, nếu có phải `>= start_date` và chênh lệch `<= 14` ngày)
- `notes`: `TEXT NULL`
- `created_at`: `INTEGER NOT NULL`
- `updated_at`: `INTEGER NOT NULL`
- `deleted_at`: `INTEGER NULL`
- Ràng buộc duy nhất (partial unique index cho bản ghi chưa xóa): `CREATE UNIQUE INDEX idx_cycles_user_start_active ON cycles(user_id, start_date) WHERE deleted_at IS NULL;`

### 3.3. Bảng `daily_logs`
- `id`: `TEXT PRIMARY KEY` (UUID v4)
- `user_id`: `TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `log_date`: `TEXT NOT NULL` (`YYYY-MM-DD`)
- `bleeding`: `TEXT NULL CHECK (bleeding IN ('light', 'medium', 'heavy'))`
- `discharge`: `TEXT NULL CHECK (discharge IN ('none', 'light', 'creamy', 'eggwhite', 'heavy'))`
- `symptoms_json`: `TEXT NOT NULL DEFAULT '[]'`
- `moods_json`: `TEXT NOT NULL DEFAULT '[]'`
- `notes`: `TEXT NOT NULL DEFAULT ''`
- `created_at`: `INTEGER NOT NULL`
- `updated_at`: `INTEGER NOT NULL`
- `deleted_at`: `INTEGER NULL`
- Ràng buộc duy nhất: `CREATE UNIQUE INDEX idx_daily_logs_user_date_active ON daily_logs(user_id, log_date) WHERE deleted_at IS NULL;`

### 3.4. Bảng chỉ có trên Local SQLite (`src-tauri`)
1. `sync_outbox`: Hàng đợi mutation khi offline.
   - `id INTEGER PRIMARY KEY AUTOINCREMENT`
   - `entity_type TEXT NOT NULL CHECK (entity_type IN ('profile', 'cycle', 'daily_log'))`
   - `entity_id TEXT NOT NULL`
   - `operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete'))`
   - `payload_json TEXT NOT NULL`
   - `created_at INTEGER NOT NULL`
2. `app_state`: Lưu cấu hình phiên/sync cục bộ (`key TEXT PRIMARY KEY`, `value TEXT NOT NULL`).
   - Lưu `active_user_id`, `api_base_url`, `access_token`, `refresh_token`, `last_sync_at`.

### 3.5. Bảng chỉ có trên Cloudflare D1 (`backend/`)
1. `auth_sessions`: Lưu `refresh_token_hash` để thu hồi phiên khi đăng xuất hoặc đổi mật khẩu.

---

## 4. Chiến lược Index (tối ưu cho Cloudflare D1)

Cloudflare D1 tính hạn mức miễn phí theo **số dòng quét (rows scanned)**, nên mọi câu lệnh `SELECT` đều phải đi qua composite index:
- `idx_users_email` trên `users(email)`
- `idx_users_partner` trên `users(partner_id)`
- `idx_cycles_user_start_active` (UNIQUE) trên `cycles(user_id, start_date) WHERE deleted_at IS NULL`
- `idx_cycles_user_updated` trên `cycles(user_id, updated_at)`
- `idx_daily_logs_user_date_active` (UNIQUE) trên `daily_logs(user_id, log_date) WHERE deleted_at IS NULL`
- `idx_daily_logs_user_updated` trên `daily_logs(user_id, updated_at)`
- `idx_auth_sessions_user` trên `auth_sessions(user_id)`

---

## 5. Chiến lược Migration

1. **Local SQLite**:
   - Các file SQL đặt tại `src-tauri/migrations/0001_init.sql`, chạy tuần tự khi khởi động dựa trên bảng `_schema_migrations(version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)`.
2. **Cloudflare D1**:
   - Các file SQL đặt tại `backend/migrations/0001_init.sql`, áp dụng qua `wrangler d1 migrations apply`.
3. **Di chuyển dữ liệu từ Firebase cũ**:
   - Hỗ trợ chức năng **Import / Export JSON** trong `Settings` để người dùng đang có dữ liệu Firestore xuất bản sao JSON và nhập thẳng vào hệ thống mới mà không làm mất lịch sử chu kỳ.

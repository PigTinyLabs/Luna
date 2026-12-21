# Luna — Architecture Document

## 1. Tổng quan kiến trúc phân tầng

Luna tuân theo kiến trúc 4 tầng rõ ràng với chiều phụ thuộc một chiều:

```text
src/ (Presentation & Client Bridge)
  └── gọi IPC (Tauri invoke) ──▶ src-tauri/ (Application Shell, Local SQLite, Sync)
                                    ├── dùng ──▶ crates/luna-core/ (Pure Rust Domain & Engine)
                                    └── HTTPS ──▶ backend/ (Cloudflare Worker + D1 API)
```

### Quy tắc phụ thuộc
- `crates/luna-core`: **Không phụ thuộc** vào Tauri, SQLite, HTTP, mạng hay giao diện. Chỉ chứa domain types, thuật toán tính toán ngày/chu kỳ, validation và `ErrorCode`.
- `src-tauri`: Phụ thuộc `crates/luna-core` và `rusqlite`/`reqwest`/`tauri`. Chịu trách nhiệm lưu trữ SQLite cục bộ, quản lý ảnh nền trong thư mục `app_data_dir`, điều phối sync với `backend/`, và cung cấp Tauri Commands.
- `src`: Chỉ phụ thuộc API bridge (`src/shared/api/`), dictionary i18n (`locales/`), và component UI. **Cấm** chứa công thức tính chu kỳ, chuỗi lỗi tự do hay chuỗi giao diện hardcode.
- `backend`: API HTTP stateless chạy trên Cloudflare Workers + D1, chỉ xử lý Auth, lưu trữ bản sao dữ liệu người dùng, đồng bộ delta và phân quyền đọc dữ liệu bạn đời.

---

## 2. Cấu trúc thư mục mục tiêu

```text
Luna/
├── docs/
│   ├── design.md
│   ├── architecture.md
│   └── database.md
├── locales/
│   ├── en.json
│   └── vi.json
├── crates/
│   └── luna-core/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs
│           ├── error.rs
│           ├── models.rs
│           ├── validation.rs
│           ├── date_utils.rs
│           ├── prediction.rs
│           ├── status.rs
│           └── stats.rs
├── src-tauri/
│   ├── Cargo.toml
│   ├── build.rs
│   ├── tauri.conf.json
│   ├── capabilities/
│   │   └── default.json
│   ├── migrations/
│   │   └── 0001_init.sql
│   └── src/
│       ├── main.rs
│       ├── lib.rs
│       ├── commands/
│       │   ├── mod.rs
│       │   ├── auth.rs
│       │   ├── cycle.rs
│       │   ├── daily_log.rs
│       │   ├── partner.rs
│       │   ├── profile.rs
│       │   └── sync.rs
│       ├── storage/
│       │   ├── mod.rs
│       │   ├── sqlite.rs
│       │   └── media.rs
│       └── sync/
│           ├── mod.rs
│           └── client.rs
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── wrangler.toml
│   ├── migrations/
│   │   └── 0001_init.sql
│   └── src/
│       ├── index.ts
│       ├── errors.ts
│       ├── crypto.ts
│       ├── middleware/
│       │   └── auth.ts
│       └── routes/
│           ├── auth.ts
│           ├── partner.ts
│           ├── profile.ts
│           └── sync.ts
├── src/
│   ├── main.tsx
│   ├── app/
│   │   ├── App.tsx
│   │   ├── Router.tsx
│   │   └── ThemeWrapper.tsx
│   ├── shared/
│   │   ├── api/
│   │   │   ├── bridge.ts
│   │   │   ├── auth.ts
│   │   │   ├── cycle.ts
│   │   │   ├── dailyLog.ts
│   │   │   ├── partner.ts
│   │   │   └── profile.ts
│   │   ├── components/
│   │   │   ├── BottomNav.tsx
│   │   │   ├── ConfirmDialog.tsx
│   │   │   ├── ErrorBanner.tsx
│   │   │   └── PartnerToggle.tsx
│   │   ├── contexts/
│   │   │   ├── AuthContext.tsx
│   │   │   └── I18nContext.tsx
│   │   ├── errors/
│   │   │   └── errorCode.ts
│   │   ├── i18n/
│   │   │   └── index.ts
│   │   ├── styles/
│   │   │   └── index.css
│   │   └── types/
│   │       └── domain.ts
│   └── features/
│       ├── auth/
│       │   └── AuthPage.tsx
│       ├── home/
│       │   ├── HomePage.tsx
│       │   ├── components/
│       │   │   ├── CycleCircle.tsx
│       │   │   ├── CycleHistoryModal.tsx
│       │   │   ├── CycleStatsCard.tsx
│       │   │   ├── CycleTrendChart.tsx
│       │   │   ├── DailyCheckinModal.tsx
│       │   │   ├── DailyGuidanceCard.tsx
│       │   │   └── WeekStrip.tsx
│       ├── calendar/
│       │   └── CalendarPage.tsx
│       ├── log/
│       │   ├── LogPage.tsx
│       │   └── components/
│       │       └── LogCalendar.tsx
│       ├── insights/
│       │   └── InsightsPage.tsx
│       └── settings/
│           └── SettingsPage.tsx
├── public/
├── assets/
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### Quy ước đặt tên & Code style
- **Không viết comment trong code** (áp dụng cho cả Rust và TypeScript/SQL ngoại trừ phần bắt buộc của format config nếu có).
- **Không tạo thư mục `misc/` hoặc `helpers/`**. Tách rõ theo domain/feature.
- **Rust**: `snake_case` cho file/module/biến/hàm, `PascalCase` cho struct/enum/trait, `SCREAMING_SNAKE_CASE` cho constant.
- **TypeScript/React**: `PascalCase.tsx` cho component/page, `camelCase.ts` cho module/API/types.

---

## 3. Danh sách mã lỗi chung (`ErrorCode`)

Mọi tầng (`luna-core`, `src-tauri`, `backend`, `src`) trả lỗi theo chuẩn `AppError { code: ErrorCode, params?: Record<string, string | number> }`. Không ném chuỗi lỗi tự do ra UI.

| Mã lỗi | Domain | Ý nghĩa | Key i18n tương ứng |
| :--- | :--- | :--- | :--- |
| `AUTH_001` | Auth | Email hoặc mật khẩu không đúng | `errors.AUTH_001` |
| `AUTH_002` | Auth | Email đã được đăng ký | `errors.AUTH_002` |
| `AUTH_003` | Auth | Phiên đăng nhập hết hạn hoặc không hợp lệ | `errors.AUTH_003` |
| `AUTH_004` | Auth | Mật khẩu quá ngắn (tối thiểu 6 ký tự) | `errors.AUTH_004` |
| `AUTH_005` | Auth | Email không đúng định dạng | `errors.AUTH_005` |
| `AUTH_006` | Auth | Chưa đăng nhập | `errors.AUTH_006` |
| `CYCLE_001` | Cycle | Ngày không hợp lệ (cần `YYYY-MM-DD`) | `errors.CYCLE_001` |
| `CYCLE_002` | Cycle | Ngày kết thúc kỳ kinh trước ngày bắt đầu | `errors.CYCLE_002` |
| `CYCLE_003` | Cycle | Đã tồn tại chu kỳ bắt đầu vào ngày này | `errors.CYCLE_003` |
| `CYCLE_004` | Cycle | Khoảng ngày hành kinh quá dài (> 14 ngày) hoặc chồng lấn | `errors.CYCLE_004` |
| `CYCLE_005` | Cycle | Không tìm thấy chu kỳ | `errors.CYCLE_005` |
| `CYCLE_006` | Cycle | Không được phép thao tác dữ liệu ở chế độ xem bạn đời | `errors.CYCLE_006` |
| `LOG_001` | DailyLog | Ngày ghi chép không hợp lệ | `errors.LOG_001` |
| `LOG_002` | DailyLog | Giá trị lượng máu hoặc dịch tiết không hợp lệ | `errors.LOG_002` |
| `PARTNER_001` | Partner | Không thể tự kết nối với chính mình | `errors.PARTNER_001` |
| `PARTNER_002` | Partner | Không tìm thấy mã bạn đời | `errors.PARTNER_002` |
| `PARTNER_003` | Partner | Tài khoản hoặc đối phương đã kết nối với người khác | `errors.PARTNER_003` |
| `PARTNER_004` | Partner | Chưa kết nối bạn đời | `errors.PARTNER_004` |
| `SETTINGS_001` | Settings | Độ dài chu kỳ/kỳ kinh mặc định ngoài ngưỡng hợp lệ | `errors.SETTINGS_001` |
| `SETTINGS_002` | Settings | Tệp ảnh vượt quá 5MB hoặc sai định dạng | `errors.SETTINGS_002` |
| `DB_001` | Storage | Lỗi khởi tạo hoặc migration cơ sở dữ liệu cục bộ | `errors.DB_001` |
| `DB_002` | Storage | Lỗi đọc/ghi dữ liệu cục bộ | `errors.DB_002` |
| `SYNC_001` | Sync | Không thể kết nối máy chủ đồng bộ (đang offline) | `errors.SYNC_001` |
| `SYNC_002` | Sync | Máy chủ từ chối hoặc lỗi phản hồi | `errors.SYNC_002` |
| `SYS_001` | System | Lỗi hệ thống không xác định | `errors.SYS_001` |
| `SYS_002` | System | Dữ liệu đầu vào IPC không hợp lệ | `errors.SYS_002` |

---

## 4. Cấu trúc i18n và Quy ước đặt key

- Thư mục chứa dictionary: `locales/` ở root dự án (`locales/vi.json`, `locales/en.json`).
- Bắt buộc đồng bộ **cùng một tập key** giữa mọi file ngôn ngữ; bổ sung unit test xác minh hai file JSON có tập key giống hệt nhau.
- Quy ước phân cấp key (dot notation, lowercase `camelCase` cho nhóm và `UPPER_SNAKE_CASE` cho mã lỗi):
  - `common.*`: nút chung (`save`, `cancel`, `delete`, `confirm`, `loading`, `ok`, `days`, `dayUnit`, `copied`, `close`)
  - `nav.*`: điều hướng (`home`, `calendar`, `log`, `insights`, `settings`)
  - `auth.*`: đăng nhập/đăng ký (`loginTitle`, `registerTitle`, `email`, `password`, `loginAction`, `registerAction`, `switchToRegister`, `switchToLogin`, `subtitle`)
  - `home.*`: màn hình chính (header, vòng tròn, đếm ngược, thống kê chu kỳ, biểu đồ xu hướng, nút hành động, mẹo hằng ngày, modal check-in & nhập lịch sử)
  - `status.*`: trạng thái sinh học (`pregnant`, `menstruating`, `predictedPeriod`, `late`, `ovulation`, `fertileHigh`, `fertileLow`, `safe`, `unknown`)
  - `calendar.*`: màn hình lịch & chú giải
  - `log.*`: ghi chép hằng ngày (các mức máu, dịch tiết, danh sách triệu chứng theo key cố định thay vì chuỗi tiếng Việt, tâm trạng, ghi chú)
  - `insights.*`: phân tích sức khỏe, độ tin cậy, biểu đồ độ dài chu kỳ, kiến thức sức khỏe
  - `settings.*`: tài khoản, đổi mật khẩu, giới tính, chia sẻ bạn đời, giao diện, ngôn ngữ, đồng bộ/export-import
  - `errors.<ERROR_CODE>`: toàn bộ thông điệp lỗi ánh xạ 1-1 với `ErrorCode`.

### Chuẩn hóa key cho dữ liệu log (Symptoms / Moods)
Dữ liệu `symptoms` và `moods` lưu trong DB dùng **mã key ổn định** (`cramps`, `headache`, `happy`, `calm`, ...) thay vì chuỗi hiển thị tiếng Việt, giúp hiển thị đúng khi đổi giữa `vi` và `en` và vẫn tương thích khi đọc dữ liệu cũ nếu cần map.

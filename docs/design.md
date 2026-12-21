# Luna — Design Document

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Chuyển đổi ứng dụng theo dõi chu kỳ **Luna** từ ứng dụng web/Capacitor phụ thuộc Firebase sang ứng dụng **Desktop Rust + Tauri v2** theo kiến trúc phân tầng chuẩn, có:
- Engine tính toán chu kỳ duy nhất viết bằng **Rust** (`crates/luna-core`), khắc phục toàn bộ lỗi múi giờ, hardcode và sai lệch dự đoán ở bản cũ.
- Lưu trữ **Local-first SQLite** ngay trên máy người dùng để mở nhanh, hoạt động offline, bảo vệ dữ liệu sức khỏe cá nhân.
- Tùy chọn đồng bộ đa thiết bị và chia sẻ với bạn đời thông qua **Cloudflare Workers + Cloudflare D1**.
- Hệ thống mã lỗi tập trung (`ErrorCode`) và đa ngôn ngữ hoàn toàn (`locales/vi.json`, `locales/en.json`).

### Phạm vi giai đoạn này
1. Dọn dẹp cấu trúc thư mục gốc và tái cấu trúc `src/` theo từng tính năng (`features/`) và phần dùng chung (`shared/`).
2. Xây dựng crate `crates/luna-core` chứa domain models, `ErrorCode`, trình kiểm tra hợp lệ và thuật toán tính toán chu kỳ kèm unit test.
3. Xây dựng `src-tauri/` (Tauri v2 cho macOS Desktop trước), tích hợp SQLite local, Tauri IPC commands và đồng bộ API.
4. Xây dựng backend API đồng bộ trên `backend/` (Cloudflare Workers + D1 SQLite) với auth email/password + JWT, partner linking, cycle sync và daily log sync.
5. Refactor toàn bộ UI React/TypeScript để không còn logic tính toán nghiệp vụ hay chuỗi hardcode tiếng Việt trong component.

Ngoài phạm vi giai đoạn này:
- Build trực tiếp iOS native bằng Tauri Mobile (máy hiện tại mới cài Xcode Command Line Tools, chưa có Xcode.app đầy đủ; thư mục `ios/` Capacitor hiện có được giữ nguyên để không làm hỏng khả năng build iOS cũ cho tới khi sẵn sàng chuyển).

---

## 2. Yêu cầu chức năng & phi chức năng

### Chức năng cốt lõi
1. **Tài khoản & Xác thực**: Đăng ký, đăng nhập, đổi mật khẩu, đăng xuất, dùng offline với tài khoản cục bộ hoặc đồng bộ lên cloud.
2. **Theo dõi chu kỳ**:
   - Đánh dấu ngày bắt đầu kỳ kinh mới (tự động ghi nhận chảy máu ngày đầu theo ngày local `YYYY-MM-DD`).
   - Nhập lịch sử nhiều kỳ kinh cũ theo 2 chế độ: chọn các ngày hành kinh (tự tách các cụm ngày liên tiếp/gần nhau thành từng chu kỳ riêng, không gộp nhiều tháng thành 1 chu kỳ) hoặc chọn các ngày bắt đầu chu kỳ.
   - Chỉnh sửa/xóa chu kỳ đã ghi.
   - Đánh dấu bắt đầu/hủy trạng thái thai kỳ (40 tuần = 280 ngày).
3. **Dự đoán & Trạng thái theo ngày**:
   - Tự tính độ dài chu kỳ trung bình có trọng số tuyến tính trên tối đa 6 chu kỳ gần nhất hợp lệ (`16..=59` ngày).
   - Tự tính độ dài kỳ kinh trung bình có trọng số từ các chu kỳ có `period_end_date` hợp lệ (`2..=10` ngày), fallback về `user_settings.average_period_length`.
   - Tính ngày rụng trứng dự kiến (`next_period_start - 14`), cửa sổ thụ thai cao (`[ovulation - 5, ovulation + 1]`), vùng thụ thai thấp (`[ovulation - 8, ovulation - 6]` và `[ovulation + 2, ovulation + 3]`), ngày an toàn, trễ kinh và mang thai.
   - Hiển thị thống kê chu kỳ trước, xu hướng chu kỳ, điểm theo dõi sức khỏe.
4. **Ghi chép hằng ngày (Daily Log)**: Lượng máu (`light`, `medium`, `heavy`), dịch tiết (`none`, `light`, `creamy`, `eggwhite`, `heavy`), triệu chứng, tâm trạng, ghi chú theo ngày `YYYY-MM-DD`.
5. **Kết nối Bạn đời (Partner Sync)**:
   - Sinh mã kết nối, liên kết/hủy liên kết hai chiều, đặt tên hiển thị.
   - Tài khoản Nam tự động ở chế độ chỉ xem dữ liệu bạn đời; tài khoản Nữ có thể chuyển đổi xem dữ liệu của mình hoặc bạn đời (khi bạn đời cũng là Nữ).
6. **Cá nhân hóa & Đa ngôn ngữ**:
   - Đổi hình nền (mặc định, gradient, ảnh tải lên lưu vào thư mục app data thay vì `localStorage` dễ tràn).
   - Đổi biểu tượng kỳ kinh.
   - Chuyển đổi ngôn ngữ `vi` / `en`.

### Phi chức năng
- **Múi giờ an toàn**: Mọi ngày chu kỳ/ghi chép dùng ngày lịch cục bộ `YYYY-MM-DD` (`NaiveDate`), tuyệt đối không dùng `Date.toISOString().split('T')[0]` hay parse `new Date('YYYY-MM-DD')`.
- **Không comment trong code**: Tên hàm, biến, kiểu và module phải tự diễn giải rõ ràng.
- **Mọi lỗi đi qua `ErrorCode`**, ánh xạ sang key i18n ở tầng UI.
- **Không hardcode text hiển thị** trong code Rust hay TypeScript.

---

## 3. Luồng chính

```mermaid
flowchart LR
  UI["React UI (src/features)"] -->|"Tauri IPC invoke"| Cmd["Tauri Commands (src-tauri)"]
  Cmd -->|"Tính toán thuần"| Core["Rust Core (crates/luna-core)"]
  Cmd -->|"Đọc / Ghi offline"| SQLite["Local SQLite"]
  Cmd -->|"Đồng bộ nền / theo phiên"| Sync["Sync Client"]
  Sync -->|"HTTPS JSON + JWT"| Worker["Cloudflare Worker (backend/)"]
  Worker -->|"SQL (indexed)"| D1["Cloudflare D1"]
```

1. **Khởi động app**:
   - `src-tauri` mở SQLite local, chạy migration nếu cần, tải cấu hình người dùng và trạng thái phiên hiện tại.
   - UI đọc dictionary ngôn ngữ từ `locales/` và gọi `get_session_state`.
2. **Ghi chu kỳ / xem ngày**:
   - Người dùng chọn ngày hoặc vuốt thanh ngày/vòng tròn chính.
   - UI gửi danh sách ngày/tháng cần hiển thị xuống Tauri command -> `luna-core` tính toàn bộ `DailySummary`, `NextEvents`, `CycleStats`, `CalendarMonthView` trả về cho UI render.
   - Khi thêm/xóa chu kỳ, `src-tauri` validate qua `luna-core`, ghi SQLite local + đưa bản ghi vào hàng đợi đồng bộ (`sync_outbox`), rồi đồng bộ lên Cloudflare D1 khi online.
3. **Đồng bộ & Bạn đời**:
   - App đẩy các mutation chưa sync (`push`) và kéo thay đổi mới theo `updated_at` (`pull`) của chính user và `partner_id` (read-only).

---

## 4. Khắc phục các lỗi tính toán của phiên bản cũ

| Vấn đề ở bản cũ | Cách xử lý trong `crates/luna-core` |
| :--- | :--- |
| Lưu cứng `expectedNextPeriod = start + 28` vào DB rồi dùng trực tiếp làm mốc `isLate` | Không lưu dự đoán cố định trong DB; tính động từ toàn bộ lịch sử chu kỳ đã sort và `UserSettings`. |
| Hardcode kỳ kinh 5 ngày (`addDays(start, 4)`), bỏ qua `endDate` | Dùng `period_end_date` thực tế của từng chu kỳ; kỳ kinh hiện tại đang mở hoặc chu kỳ tương lai dùng trung bình có trọng số của các kỳ kinh hợp lệ (`2..=10` ngày), fallback `average_period_length`. |
| Lệch 1 ngày do `toISOString().split('T')[0]` và thiếu `startOfDay` | Dùng `NaiveDate` (`YYYY-MM-DD`) xuyên suốt ở Rust core, SQLite và API; frontend chỉ truyền chuỗi `YYYY-MM-DD` theo ngày local. |
| Thiếu mức `FertileLow` ở chu kỳ hiện tại và lịch sử | Thống nhất một hàm `evaluate_day_status(date, today, cycles, settings, pregnancy_start)` cho quá khứ, hiện tại, tương lai, `Home` và `Calendar`. |
| `Calendar.tsx` quên truyền `pregnancyStartDate` | `build_calendar_month` nhận đầy đủ `pregnancy_start_date` từ dữ liệu hồ sơ. |
| Vuốt tới ngày tương lai bị báo nhầm `Trễ kinh` | `is_late` và `late_days` chỉ tính theo mốc `today` thực tế (`today > expected_next_period`). Ngày quá hạn thực tế chỉ đánh dấu `Late` trong khoảng `(expected_next_period, today]`, các ngày sau `today` khi đang trễ trả về `Unknown`. |
| Chế độ chọn nhiều ngày rời rạc ở modal cũ gộp nhiều tháng thành 1 chu kỳ | Gom nhóm các ngày được chọn có khoảng cách liên tiếp (<= 2 ngày) thành các chu kỳ tách biệt; từ chối nếu độ dài kỳ kinh > 14 ngày hoặc trùng `start_date`. |

---

## 5. Quyết định kỹ thuật và Lý do (theo quy tắc dự án)

1. **Ứng dụng Desktop: Rust + Tauri v2 (giữ giao diện React 19 + TypeScript)**
   - Đáp ứng nguyên tắc dùng Rust và Tauri (system WebView, không Chromium/Electron).
   - **Lý do giữ frontend React + TS hiện có thay vì viết lại UI bằng egui/iced/Slint**: Dự án đã có sẵn bộ giao diện React + Framer Motion + Lucide hoàn chỉnh cho tất cả màn hình; tách toàn bộ logic nghiệp vụ sang Rust crate `crates/luna-core` còn React chỉ đóng vai trò presentation giúp tái sử dụng thiết kế sẵn có, giảm rủi ro vỡ UX và vẫn đạt hiệu năng/bộ nhớ của Tauri.
2. **Core Engine: Pure Rust (`crates/luna-core`)**
   - Toàn bộ thuật toán tính toán chu kỳ, validation, `ErrorCode` và kiểu dữ liệu chuẩn viết bằng Rust, kiểm thử tự động bằng `cargo test`.
3. **Database & Cloud Backend: Local SQLite (`rusqlite`) + Cloudflare Workers & Cloudflare D1**
   - **Lý do chọn Cloudflare D1 thay vì Render PostgreSQL**:
     - Gói miễn phí của Cloudflare D1 **không hết hạn** (500 MB/DB, tổng 5 GB, 5 triệu rows read/ngày, 100k rows write/ngày, Time Travel 7 ngày), còn gói miễn phí của Render PostgreSQL **hết hạn sau 30 ngày** và bị xóa sau 14 ngày grace.
     - Cloudflare Workers không bị sleep/cold-start nhiều chục giây như Render Free Web Service.
   - **Lý do viết Cloudflare Worker bằng TypeScript (Hono) thay vì Rust (`worker-rs`)**:
     - Môi trường build hiện tại dùng Homebrew Rust `1.99.1` chỉ có target `aarch64-apple-darwin` (chưa có `rustup` và `wasm32-unknown-unknown` để biên dịch Wasm cho Cloudflare).
     - `worker-rs` trên Wasm có giới hạn với nhiều crate async/SQL chuẩn. Dùng TypeScript + Hono mỏng làm lớp HTTP gateway + D1 binding giúp triển khai ổn định ngay, trong khi toàn bộ logic nghiệp vụ và tính toán vẫn nằm ở Rust (`crates/luna-core`) trên app Tauri. Nếu về sau chuyển sang server VPS/Render trả phí, schema SQL hiện tại tương thích để thay bằng backend Rust Axum + SQLx.
4. **Auth**: Dùng Email + Mật khẩu băm PBKDF2-SHA256 trên Web Crypto (tương thích Workers runtime) + JWT HS256 (access token + refresh token). Có cơ chế nhập/chuyển đổi dữ liệu JSON xuất từ Firestore cũ sang SQLite/D1.

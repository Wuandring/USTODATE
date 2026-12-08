# Tài liệu bàn giao USTODATE (Các hạng mục ngoài phạm vi phát triển Windows local)

Tài liệu này liệt kê những đầu việc cần nhân sự phụ trách hạ tầng phát hành, tài khoản tổ chức, thiết bị Apple/Linux hoặc phối hợp đơn vị trong trường thực hiện để đưa USTODATE từ bản hoàn chỉnh chạy cục bộ trên Windows thành bản phân phối rộng rãi cho sinh viên.

---

## 1. Hiện trạng mã nguồn đã hoàn thiện

Toàn bộ logic cốt lõi và giao diện desktop đã hoàn chỉnh, tự kiểm thử và chạy được trên Windows:

| Thành phần | Vị trí chính | Trạng thái hiện tại |
| --- | --- | --- |
| Main process, Tray, IPC, SQLite FTS5 | `src/main/index.ts`, `src/main/storage/` | Hoàn chỉnh (CRUD đầy đủ, `useDemoData: false` mặc định, xóa/đối soát tin cũ, sao lưu `.json`) |
| Connectors (Moodle Trường/Khoa, Outlook, Portal, Web CTSV, FB Bridge) | `src/main/connectors/` | Hoàn chỉnh (gộp trùng xuyên nguồn, giải mã HTML entities, hỗ trợ 2FA, `.ics` export) |
| Pipeline lọc & trích xuất lịch/địa điểm/override | `src/main/pipeline/` | Hoàn chỉnh (bắt buộc lọc bài hỏi đáp Group FB, fallback Gemini -> Heuristic cục bộ) |
| Xuất lịch iCalendar RFC 5545 | `src/main/export/CalendarIcsExporter.ts` | Hoàn chỉnh |
| Giao diện React + Tailwind v4 (Lịch, Hộp tin, Học vụ, Cài đặt, Tìm kiếm) | `src/renderer/` | Hoàn chỉnh (Light/Night theme, CRUD lịch/điểm/việc thủ công, bàn phím Ctrl+K / Ctrl+Shift+U) |
| Tiện ích Chrome/Edge Manifest V3 | `extension/` | Hoàn chỉnh bản unpacked |
| Kiểm thử tự động | `tests/` | Đầy đủ unit + integration (`npm run typecheck`, `npm test`, `npm run build`, `npm run smoke:hidden`) |

---

## 2. Đóng gói bộ cài & Ký số phát hành (Windows / macOS / Linux)

Hiện tại repo mới chạy trực tiếp qua Electron (`npm run build` + `electron .`), chưa tích hợp pipeline phát hành file cài đặt cuối cho người dùng không cài Node.js.

### 2.1 Windows (`.exe` / NSIS Installer)
- **Người phụ trách:** Release Engineer / DevOps trên Windows hoặc CI `windows-latest`.
- **Công việc cần làm:**
  1. Cài `electron-builder` làm `devDependency` và cấu hình `build` trong `package.json` (`appId: "vn.edu.hcmus.ustodate"`, `win.target: ["nsis"]`, `files: ["out/**/*", "extension/**/*", "vendor/fit-hcmus-mcp/dist/**/*", "resources/**/*"]`).
  2. Chuẩn bị file icon `.ico` đa kích thước (`256x256` trở xuống) từ `resources/logo.svg` để nhúng vào `.exe` và Shortcut Windows.
  3. **Ký số ứng dụng (Code Signing):** Mua/gắn chứng thư EV Code Signing (hoặc Azure Trusted Signing) để tránh cảnh báo *Windows Defender SmartScreen* chặn file `.exe` lạ khi sinh viên tải về.
  4. Cấu hình `electron-updater` trỏ về GitHub Releases để app tự kiểm tra cập nhật.

### 2.2 macOS (`.dmg` Universal) & Linux (`.AppImage` / `.deb`)
- **Người phụ trách:** Developer có máy Mac (Apple Silicon/Intel) và tài khoản Apple Developer Program (\$99/năm).
- **Công việc cần làm:**
  1. Thay thế nhánh Windows-only trong `src/main/lifecycle/TrayController.ts` (`applyWindowsStartupSetting`) và kiểm tra đường dẫn thư mục `app.getAppPath()` trên macOS `.app/Contents/Resources`.
  2. Chuyển đổi icon sang `.icns` (macOS) và PNG chuẩn Freedesktop (Linux).
  3. Cấu hình Apple Developer ID Application cert + Notarization (`appleId`, `appleIdPassword`/`API key`, `teamId`) trong GitHub Actions `macos-latest`, nếu không Gatekeeper trên macOS sẽ báo app hỏng.
  4. Kiểm tra lại giao diện font và kích thước system tray icon (`16x16`/`22x22` template image trên macOS menu bar).

---

## 3. Phát hành Tiện ích Chrome / Edge lên Store

Hiện nay người dùng phải tự bật **Developer mode -> Load unpacked** để dùng `extension/`. Bước này gây trở ngại cho sinh viên không rành kỹ thuật.

- **Người phụ trách:** Chủ tài khoản Chrome Web Store Developer (phí đăng ký 1 lần \$5) và Microsoft Partner Center (Edge Add-ons, miễn phí).
- **Công việc cần làm:**
  1. Đóng gói thư mục `extension/` (gồm `manifest.json`, `popup.html`, `popup.css`, `icons/`, `dist/`) sau khi chạy `npm run build:extension` thành tệp `.zip`.
  2. Chuẩn bị **Chính sách quyền riêng tư (Privacy Policy URL)** nêu rõ extension chỉ gửi dữ liệu bài viết từ các Group được người dùng cấu hình về `http://127.0.0.1:47821` trên chính máy người dùng, không thu thập hay truyền ra server bên thứ ba.
  3. Điền phần **Permission Justification** khi xét duyệt Store (giải thích lý do cần `storage` và `host_permissions` cho `*://*.facebook.com/*`, `*://*.hcmus.edu.vn/*`, `http://127.0.0.1:47821/*`).
  4. Cập nhật nút **Mở thư mục tiện ích** trong `SettingsNotebookView.tsx` thành link mở thẳng trang Chrome Web Store / Edge Add-ons ngay khi đã có ID extension chính thức.

---

## 4. Tích hợp API chính thức phía Trường / Khoa (Tùy chọn nâng cấp lâu dài)

Hiện tại các kênh **Outlook**, **Portal** và **Moodle trình duyệt** đang hoạt động dựa trên phiên đăng nhập hợp lệ bên trong Electron `BrowserWindow` và đọc cấu trúc DOM/AJAX hiện hành của trang trường. Cách này có ưu điểm chạy được ngay không cần cấp quyền admin, nhưng sẽ cần cập nhật selector nếu trường đổi giao diện lớn.

Nếu dự án có điều kiện phối hợp với Phòng Công nghệ Thông tin / Tổ quản trị mạng của HCMUS:

1. **Microsoft Entra ID (Outlook `@student.hcmus.edu.vn`):**
   - Đăng ký một **Public Client OAuth App** (PKCE, `redirect_uri: http://127.0.0.1`) với quyền đọc tối thiểu (`Mail.Read`, `offline_access`).
   - Cho phép thay thế lớp cào DOM trong `src/main/connectors/OutlookMailAdapter.ts` bằng Microsoft Graph `/me/messages` chính xác tuyệt đối theo ngày giờ và file đính kèm gốc.
2. **Moodle Web Service (`courses.hcmus.edu.vn` & Moodle từng Khoa):**
   - Đề xuất quản trị viên Moodle cho phép dịch vụ `moodle_mobile_app` hoặc cấp quyền `core_webservice_get_site_info`, `mod_assign_get_assignments`, `core_calendar_get_action_events_by_timesort` ổn định hơn cho token sinh viên.
3. **Portal Sinh viên (`portal.hcmus.edu.vn`):**
   - Nếu có JSON endpoint nội bộ (TKB, Lịch thi, Bảng điểm, Công nợ học phí) hoặc iCal feed chính thức, bổ sung vào `src/main/connectors/HcmusPortalAdapter.ts` thay vì phụ thuộc layout bảng HTML.

---

## 5. Ma trận Kiểm thử Thực địa (QA) với Tài khoản Sinh viên Thật

Trước khi phát hành rộng rãi cho toàn trường, cần test thực tế bằng tài khoản sinh viên thật (không phải môi trường mock) cho tối thiểu các nhóm sau:

| Khoa / Hệ đào tạo | Moodle sử dụng | Portal HTML layout | Hạng mục cần kiểm tra |
| --- | --- | --- | --- |
| Khoa CNTT (Đại trà / CLC / CNTN) | `courses.hcmus.edu.vn` + `courses.fit.hcmus.edu.vn` | TKB / Lịch thi / Bảng điểm Portal | Không trùng deadline giữa 2 Moodle, giữ đúng giờ nộp UTC+7 |
| Toán - Tin / Vật lý / Hóa học / Sinh học | `courses.hcmus.edu.vn` | Có/không có cột `STT` ở đầu bảng HTML | `parsePortalTimetableHtml`, `parsePortalExamsHtml`, `parsePortalGradesHtml` khớp cột 100% |
| Địa chất / Môi trường / Vật liệu / ĐTVT | `courses.hcmus.edu.vn` hoặc Google Classroom | Portal + Mail GV `@hcmus.edu.vn` | Phát hiện đúng thông báo đổi phòng/nghỉ học theo mã môn |
| Outlook 2FA (Microsoft Authenticator) | — | — | Phiên `persist:hcmus-outlook` không bị rớt đăng nhập sau khi khởi động lại app |
| Group FB có CTSV đăng bằng nick cá nhân | — | Extension Chrome/Edge | Không bị lọc nhầm thông báo thật, không lọt bài hỏi đáp của sinh viên |

---

## 6. Ý tưởng Mở rộng Giai đoạn 2 (Ngoài phạm vi v1.0)

- **Nhắc lịch trên điện thoại:** Cho phép app hoặc server trung gian cung cấp một đường dẫn `.ics` cá nhân hóa để sinh viên add trực tiếp vào Google Calendar / Apple Calendar trên điện thoại.
- **Google Classroom Sync:** Với các môn không dùng Moodle mà giao bài qua Google Classroom, tích hợp OAuth Google (`classroom.coursework.me.readonly`) thành một `ISourceConnector` mới.
- **Tự động cập nhật file `.env` / cấu hình selector từ xa:** Tải tập luật HTML selector nhẹ dạng JSON ký số để nếu Portal hoặc Moodle đổi giao diện, người dùng không cần đợi cập nhật toàn bộ file `.exe`.

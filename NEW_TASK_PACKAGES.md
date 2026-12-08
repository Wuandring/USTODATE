# New Task Packages (Phân công các gói việc phát hành & mở rộng USTODATE)

Các tính năng chạy cục bộ trên Windows của USTODATE (`src/main/`, `src/renderer/`, `extension/`, SQLite FTS5, bộ test tự động) đã hoàn chỉnh và kiểm thử xong. Dưới đây là **6 gói việc mới (`TP-01` đến `TP-06`)** cho những đầu việc cần hạ tầng phát hành, thiết bị macOS/Linux, tài khoản Store, hoặc phối hợp bên thứ ba, kèm gợi ý đúng người/vai trò nên nhận từng gói.

---

## Bảng phân công nhanh theo vai trò

| Mã gói | Nội dung chính | Giao cho thành viên nào | Ưu tiên | Kết quả bàn giao |
| --- | --- | --- | --- | --- |
| **TP-01** | Đóng gói bộ cài Windows `.exe` (NSIS), ký số & Auto-update | **DevOps / Release Engineer** (hoặc người giữ GitHub Repo & Build Windows) | **P0** | File `USTODATE-Setup.exe` tải về cài 1 click, không bị SmartScreen chặn |
| **TP-02** | Build & kiểm thử trên macOS (`.dmg` + Notarization) và Linux | **Desktop Engineer có máy Mac** (và thành viên dùng Linux nếu hỗ trợ) | **P1** | Bộ cài `.dmg` / `.AppImage` / `.deb` + fix startup macOS/Linux |
| **TP-03** | Phát hành Tiện ích lên Chrome Web Store & Edge Add-ons | **Frontend / Extension Maintainer** (+ người giữ tài khoản Store) | **P0** | Link cài Extension chính thức, bỏ bước Load unpacked |
| **TP-04** | Kiểm thử thực địa trên tài khoản sinh viên thật nhiều khoa | **QA / Cộng tác viên đại diện các khoa HCMUS** (không cần biết code) | **P0** | Báo cáo lỗi HTML selector / edge-case thực tế theo từng khoa |
| **TP-05** | Xin cấp quyền Microsoft Entra ID & API chính thức phía trường | **Tech Lead / Project Manager (PM)** (hoặc giảng viên/CLB bảo trợ) | **P2** | OAuth client ID `@student.hcmus.edu.vn` / endpoint Portal & Moodle |
| **TP-06** | Giai đoạn 2: Google Classroom & đồng bộ lịch sang điện thoại | **Full-stack / Backend Developer** (khi mở sprint v1.1+) | **P2** | Connector `ISourceConnector` mới + đồng bộ `.ics` tự động |

---

## TP-01 — Đóng gói bộ cài Windows (`.exe` NSIS), ký số & Auto-update

- **Người phụ trách:** DevOps / Release Engineer (người quản lý GitHub repository & CI/CD `windows-latest`).
- **Ưu tiên:** P0 (Cần làm trước khi gửi bản thử nghiệm cho sinh viên không cài Node.js).
- **Điều kiện cần có:** Quyền Admin repo GitHub, chứng thư số **EV Code Signing** hoặc tài khoản **Azure Trusted Signing**.
- **File liên quan trong repo:**
  - `package.json`
  - `resources/logo.svg`
  - `vendor/fit-hcmus-mcp/dist/index.js`
  - `extension/`
- **Công việc cụ thể:**
  1. Cài `electron-builder` vào `devDependencies` trong `package.json` và thêm cấu hình `"build"` (`appId: "vn.edu.hcmus.ustodate"`, `win.target: ["nsis"]`, đóng gói `out/**/*`, `extension/**/*`, `vendor/fit-hcmus-mcp/dist/**/*`, `resources/**/*`).
  2. Xuất icon `.ico` đa kích thước (`256x256` trở xuống) từ `resources/logo.svg` đặt vào `resources/icon.ico`.
  3. Cấu hình GitHub Actions workflow (`windows-latest`) tự chạy `npm ci`, `npm run setup`, `npm test`, `npm run build`, sau đó build & ký số `.exe`.
  4. Tích hợp `electron-updater` trỏ về GitHub Releases để app tự kiểm tra bản cập nhật mới.
- **Tiêu chí hoàn thành (DoD):**
  - Sinh viên tải file `.exe` trên máy Windows 10/11 trắng (chưa cài Node.js, Git), cài đặt bình thường và mở app không bị cảnh báo Windows Defender SmartScreen chặn.

---

## TP-02 — Đóng gói đa nền tảng macOS (`.dmg`) & Linux (`.AppImage` / `.deb`)

- **Người phụ trách:** Desktop Engineer có sẵn máy Mac (Apple Silicon/Intel) và tài khoản Apple Developer Program (\$99/năm).
- **Ưu tiên:** P1 (Nếu nhóm muốn hỗ trợ sinh viên HCMUS dùng MacBook hoặc Ubuntu).
- **Điều kiện cần có:** Máy macOS (hoặc GitHub Runner `macos-latest`), Apple Developer ID Application cert + thông tin Notarization.
- **File liên quan trong repo:**
  - `src/main/lifecycle/TrayController.ts` (`applyWindowsStartupSetting`)
  - `src/main/lifecycle/brandIcon.ts`
  - `src/main/index.ts` (đường dẫn `extension` qua `app.getAppPath()`)
- **Công việc cụ thể:**
  1. Chuyển icon sang `resources/icon.icns` cho macOS và PNG chuẩn cho Linux, kiểm tra kích thước template icon trên thanh menu bar của macOS.
  2. Hoàn thiện logic bật cùng hệ thống cho macOS trong `TrayController.ts` (khi đóng gói `.app`) và kiểm tra đường dẫn thư mục `extension` khi nằm bên trong `Contents/Resources`.
  3. Cấu hình **Notarization** cho `.dmg` để Gatekeeper trên macOS cho phép mở app không báo lỗi hỏng.
- **Tiêu chí hoàn thành (DoD):**
  - Mở được `.dmg` trên macOS Apple Silicon/Intel (không dính Gatekeeper) và khởi chạy được System Tray, Quick Search (`Cmd+Shift+U`), SQLite bình thường.

---

## TP-03 — Phát hành Tiện ích Chrome / Edge lên Store

- **Người phụ trách:** Frontend / Extension Maintainer phối hợp với thành viên đứng tên tài khoản Chrome Web Store Developer (phí đăng ký 1 lần \$5) và Microsoft Partner Center (Edge Add-ons, miễn phí).
- **Ưu tiên:** P0 (Giúp sinh viên cài tiện ích trong 1 cú click thay vì bật Developer Mode -> Load unpacked).
- **File liên quan trong repo:**
  - `extension/manifest.json`
  - `extension/popup.html`, `extension/popup.css`, `extension/icons/`
  - `extension/src/` & `scripts/build-extension.mjs`
  - `src/renderer/components/SettingsNotebookView.tsx` (mục **4. Group Facebook & Tiện ích Chrome/Edge**)
- **Công việc cụ thể:**
  1. Chạy `npm run build:extension` và nén toàn bộ nội dung cần thiết trong `extension/` (`manifest.json`, `popup.html`, `popup.css`, `icons/`, `dist/`) thành tệp `.zip`.
  2. Viết trang **Chính sách quyền riêng tư (Privacy Policy)** (đặt trên GitHub Pages của repo) giải thích rõ tiện ích chỉ gửi dữ liệu về `http://127.0.0.1:47821` trên máy người dùng, không gửi lên server ngoài.
  3. Điền **Permission Justification** khi gửi xét duyệt (giải trình quyền `storage` và `host_permissions` với `*://*.facebook.com/*`, `*://*.hcmus.edu.vn/*`, `http://127.0.0.1:47821/*`).
  4. Sau khi có link Store chính thức, bổ sung nút mở thẳng link cài Store ngay cạnh **Mở thư mục tiện ích** trong `SettingsNotebookView.tsx`.
- **Tiêu chí hoàn thành (DoD):**
  - Tiện ích được duyệt công khai trên Chrome Web Store / Edge Add-ons; cài mới về chạy nhận mã ghép nối và đẩy bài FB/Portal/Moodle về app bình thường.

---

## TP-04 — Kiểm thử thực địa trên tài khoản sinh viên thật nhiều khoa

- **Người phụ trách:** Thành viên QA hoặc nhóm cộng tác viên đại diện các khoa khác nhau trong HCMUS (không bắt buộc rành lập trình).
- **Ưu tiên:** P0 (Đây là bước quyết định độ chính xác thực tế vì dev cá nhân thường không có đủ tài khoản mọi khoa/khóa).
- **File liên quan trong repo:**
  - `src/main/connectors/HcmusPortalAdapter.ts`
  - `src/main/connectors/HcmusMoodleAdapter.ts`
  - `src/main/connectors/OutlookMailAdapter.ts`
  - `src/main/pipeline/FbPostClassifier.ts`
- **Ma trận kiểm thử cần thực hiện:**

| Nhóm kiểm thử | Nguồn kiểm tra | Hạng mục cần xác nhận & chụp ảnh gửi lại dev |
| --- | --- | --- |
| Sinh viên các khoa ngoài CNTT (Toán-Tin, Lý, Hóa, Sinh, Địa chất, Môi trường, Vật liệu, ĐTVT) | `courses.hcmus.edu.vn` + Portal | Deadline trên Moodle Trường đúng giờ UTC+7, không bị rớt môn khi đọc bảng TKB/Lịch thi/Điểm Portal (có hoặc không có cột STT) |
| Sinh viên Khoa CNTT (Đại trà / CLC / CNTN) | Cả `courses.hcmus.edu.vn` & `courses.fit.hcmus.edu.vn` | Bật cả 2 Moodle cùng lúc không bị lặp thẻ bài tập; giải mã ký tự đặc biệt sạch sẽ |
| Tài khoản Outlook bật xác thực 2 bước (Authenticator) | `@student.hcmus.edu.vn` | Đăng nhập 1 lần xong đóng/mở lại app vẫn tự cập nhật được mail mới |
| Group FB của trường / khoa (bao gồm bài CTSV dùng nick cá nhân đăng) | Chrome/Edge Extension | Giữ lại được bài thông báo chính thức; bỏ qua bài hỏi đáp sinh viên |

- **Tiêu chí hoàn thành (DoD):**
  - Có biên bản check qua đủ 4 nhóm trên; nếu trang Portal/Outlook của khoa nào có cấu trúc bảng HTML khác biệt thì lưu lại file HTML ẩn danh gửi dev bổ sung parser.

---

## TP-05 — Xin cấp quyền & API chính thức phía Nhà trường (Tùy chọn dài hạn)

- **Người phụ trách:** Tech Lead / Project Manager (PM) — người chịu trách nhiệm trao đổi với Phòng Công nghệ Thông tin, Phòng Đào tạo, hoặc giảng viên/CLB bảo trợ dự án.
- **Ưu tiên:** P2 (Không chặn bản v1.0, nhưng giúp app bền vững hơn nếu web trường thay đổi giao diện).
- **File liên quan trong repo:**
  - `src/main/connectors/OutlookMailAdapter.ts`
  - `src/main/connectors/HcmusMoodleAdapter.ts`
  - `src/main/connectors/HcmusPortalAdapter.ts`
- **Công việc cụ thể:**
  1. **Microsoft Entra ID (Outlook `@student.hcmus.edu.vn`):** Đề xuất đăng ký một **Public Client OAuth App** (PKCE, `redirect_uri: http://127.0.0.1`) với quyền tối thiểu `Mail.Read` để đọc mail qua Microsoft Graph thay vì đọc DOM hộp thư.
  2. **Moodle Web Service:** Đề xuất tổ quản trị Moodle cho phép các hàm API cơ bản (`core_webservice_get_site_info`, `mod_assign_get_assignments`, `core_calendar_get_action_events_by_timesort`) ổn định cho tài khoản sinh viên (giảm tình trạng `accessexception`).
  3. **Portal Sinh viên:** Nếu trường có API/JSON endpoint nội bộ cho TKB, Lịch thi, Bảng điểm hoặc Công nợ học phí, xin tài liệu đặc tả để tích hợp trực tiếp.
- **Tiêu chí hoàn thành (DoD):**
  - Có văn bản chấp thuận hoặc `Client ID` / tài liệu endpoint chính thức để đội dev chuyển connector sang API.

---

## TP-06 — Backlog Giai đoạn 2: Mở rộng nguồn & đồng bộ di động

- **Người phụ trách:** Full-stack / Backend Developer (khi mở sprint `v1.1+` sau khi `v1.0` chạy ổn định).
- **Ưu tiên:** P2.
- **File liên quan trong repo:**
  - `src/main/connectors/ISourceConnector.ts`
  - `src/main/export/CalendarIcsExporter.ts`
- **Đề xuất các gói tính năng tiếp theo:**
  1. **Google Classroom Connector:** Một số lớp ở trường dùng Google Classroom thay vì Moodle — triển khai connector mới kế thừa `ISourceConnector` dùng Google OAuth `classroom.coursework.me.readonly`.
  2. **Nhắc lịch trên điện thoại:** Bổ sung server trung gian nhẹ (hoặc xuất link `.ics` tự động cập nhật) để sinh viên gắn 1 lần vào Google Calendar / Apple Calendar trên điện thoại.
  3. **Rule selector cập nhật từ xa:** Tải file JSON selector nhẹ có chữ ký để khi Portal/Outlook đổi layout CSS, app tự cập nhật parser mà không cần sinh viên tải lại cả bộ cài `.exe`.

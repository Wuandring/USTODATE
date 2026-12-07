# 🌱 USTODATE — Bàn Học Thông Minh Chạy Nền cho Sinh Viên HCMUS / FIT

**USTODATE** là ứng dụng Desktop miễn phí 100%, chạy nền siêu nhẹ ngay khi bật Windows (`--hidden`), giúp sinh viên ĐH Khoa học Tự nhiên ĐHQG-HCM (đặc biệt Khoa CNTT — FIT) tự chủ hoàn toàn thông báo học tập, điểm rèn luyện, chuyên đề, mail giảng viên, lịch học, lịch thi và GPA trên giao diện **Bàn Học Nắng Sớm Indie Game + Lịch Bàn Locket**.

---

## ✨ Tính năng nổi bật

1. **Zero-Window Daemon (Chạy nền tối ưu RAM):**
   - Tự khởi động cùng Windows ở chế độ ẩn dưới khay hệ thống (`--hidden`), **không giữ cửa sổ Chromium Renderer** trong RAM khi thu gọn.
   - Đóng cửa sổ sẽ giải phóng hoàn toàn tiến trình giao diện; hệ thống vẫn quét tin định kỳ, chạy cầu nối Extension và bắn Windows Toast Notification cho deadline gấp / ĐRL / chuyên đề.
2. **Lịch Bàn Locket ("Nắng Sớm Tự Nhiên" & Chế độ Đèn Bàn Đêm):**
   - Lưới ô vuông bo tròn kiểu Locket kèm sticker phân loại (`📚 Học`, `⭐ ĐRL`, `🎤 Chuyên đề`, `⏰ Deadline`, `📝 Lịch thi`, `👩‍🏫 Giảng viên`).
   - Tự động nhận diện **2 cơ sở HCMUS**: **`CS1` (227 Nguyễn Văn Cừ, Q.5)**, **`CS2` (Linh Trung, Thủ Đức)**, và **`ONLINE`**.
   - **Cảnh báo chạy cơ sở trong ngày (`⚡ 1↔2`):** Tự động gắn cờ khi cùng một ngày vừa có lịch học ở CS2 vừa có chuyên đề/lịch thi ở CS1 (hoặc ngược lại).
   - Bấm vào icon **Đèn Bàn Học** trên góc phải để chuyển đổi mượt mà giữa **Nắng Sớm** và **Đèn Bàn Đêm**.
3. **Smart Search Tiếng Việt (`Ctrl + Shift + U` toàn cục):**
   - Tìm kiếm tức thì không dấu + hiểu từ viết tắt sinh viên KHTN (`drl`, `cd`, `seminar`, `cs1`, `nvc`, `cs2`, `lt`, `tkb`, `nghi hoc`, tên giảng viên) qua **SQLite FTS5**.
4. **Tóm tắt Mail & File Đính Kèm (`.pdf`, `.docx`, `.xlsx`):**
   - Đọc nội dung tệp đính kèm ngay trên máy và tóm tắt ngữ nghĩa 2–3 dòng bằng **Google Gemini 2.5 Flash (Free Tier)** — tự động fallback về bộ phân tích tiếng Việt cục bộ (`LocalHeuristicStrategy`) khi offline hoặc chưa nhập API key.
   - Tự bóc link Form đăng ký (`forms.gle`, `forms.office.com`, `hcmus.drl.vn`) thành nút bấm 1 chạm **Mở Form ĐK**.
   - Hỗ trợ kéo thả trực tiếp file `.pdf`, `.docx`, `.xlsx`, `.eml` lên bàn học để tóm tắt và ghim lên lịch.
5. **5 Kênh Dữ Liệu Hợp Nhất:**
   - **FIT@HCMUS Moodle** (`courses.fit.hcmus.edu.vn`) thông qua MCP Server [pnthuc/fit-hcmus-mcp](https://github.com/pnthuc/fit-hcmus-mcp) (gắn sẵn trong `vendor/fit-hcmus-mcp`).
   - **HCMUS Student Portal** (`student.hcmus.edu.vn` / `portal.hcmus.edu.vn`): đồng bộ Thời khóa biểu, Lịch thi, Bảng điểm và tự tính **GPA/CPA thang 4 & thang 10** (loại trừ GDTC/GDQP, giữ điểm cao nhất khi học cải thiện).
   - **Outlook Sinh viên (`@student.hcmus.edu.vn`)**: đăng nhập phiên cô lập hỗ trợ xác thực 2 lớp (2FA) mà không cần quyền Admin Azure AD của trường.
   - **Web chính thức (`ctsv.hcmus.edu.vn`, `fit.hcmus.edu.vn`)**: tự động quét tin mới.
   - **Group & Fanpage Facebook** (`extension/`): Extension Chrome/Edge Manifest V3 đẩy bài từ các Group kín trường/khoa về `127.0.0.1:47821` an toàn, không lo khóa tài khoản FB.

---

## 🏗️ Kiến trúc Hexagonal & 6 Design Patterns

| Design Pattern | Thành phần trong `src/main/` | Vai trò |
|---|---|---|
| **1. Adapter** | `connectors/ISourceConnector.ts`, `FitMoodleMcpAdapter.ts`, `HcmusPortalAdapter.ts`, `OutlookMailAdapter.ts`, `HcmusWebFeedAdapter.ts`, `FbExtensionBridgeAdapter.ts` | Chuẩn hóa 5 nguồn dữ liệu khác nhau về `RawAcademicItem` |
| **2. Chain of Responsibility** | `pipeline/IngestionPipeline.ts` | Chuỗi xử lý `Deduplication` → `AttachmentExtract` → `SummarizeClassify` → `CampusAndFormExtract` → `PersistAndNotify` |
| **3. Strategy + Fallback** | `pipeline/AttachmentParsers.ts`, `pipeline/SummarizerStrategies.ts` | Chọn bộ đọc PDF/DOCX/XLSX theo đuôi tệp; tóm tắt Gemini Flash tự rơi êm về `LocalHeuristicStrategy` |
| **4. Repository + Specification** | `storage/AcademicRepository.ts`, `storage/FilterSpecification.ts` | SQLite + FTS5 tiếng Việt không dấu; cây quy tắc lọc `And`/`Or`/`Not` cấu hình từ Settings |
| **5. Observer / Event Bus** | `events/DomainEventBus.ts`, `events/WindowsToastSubscriber.ts` | Phát sự kiện cho Toast Windows & UI IPC (tự hủy đăng ký khi đóng cửa sổ) |
| **6. Lazy Init + Disposable** | `lifecycle/WindowLifecycleManager.ts` | Khởi tạo lười & hủy hẳn `BrowserWindow` khi thu xuống Tray để giữ RAM ở mức tối thiểu |

---

## 🚀 Cài đặt & Chạy ứng dụng

### Yêu cầu
- **Windows 10/11** với **Node.js >= 22** (dùng sẵn `node:sqlite` + FTS5 tích hợp, **không cần** cài Visual Studio C++ Build Tools hay Rust).

### Các bước chạy
```powershell
# 1. Cài đặt phụ thuộc & build fit-hcmus-mcp (chạy 1 lần)
npm install
cd vendor/fit-hcmus-mcp; npm install; npm run build; cd ../..

# 2. Chạy chế độ phát triển
npm run dev

# 3. Build bản production + Extension Chrome/Edge
npm run build

# 4. Chạy ngầm ở khay hệ thống (Startup mode)
.\node_modules\.bin\electron.cmd . --hidden
```

### Nạp Extension cho Group Facebook & Portal (Chrome / Edge)
1. Chạy `npm run build` (hoặc `npm run build:extension`) để biên dịch thư mục `extension/`.
2. Mở Chrome/Edge → `chrome://extensions` (hoặc `edge://extensions`) → bật **Developer mode**.
3. Chọn **Load unpacked** → trỏ tới thư mục `e:\USTODATE\extension`.
4. Mở popup của Extension, đảm bảo mã ghép nối khớp với `ustodate-local-47821` trong tab **⚙️ Sổ Cài Đặt & Bộ Lọc**.

### Cấu hình Gemini Free Key & FIT Moodle Token
- **Gemini Key (0đ):** Tạo key miễn phí tại [Google AI Studio](https://aistudio.google.com/) rồi dán vào mục **AI Tóm tắt 0đ** trong tab **Sổ Cài Đặt**.
- **FIT Moodle Token:** Đăng nhập `https://courses.fit.hcmus.edu.vn/user/managetoken.php`, lấy Security Key của **Moodle mobile web service** và dán vào mục **FIT@HCMUS Moodle Security Key** (mọi mật khẩu/token được mã hóa cục bộ bằng Windows DPAPI).

---

## 🧪 Kiểm thử & Xác minh

```powershell
npm run typecheck          # Kiểm tra TypeScript cho cả App & Extension
npm test                   # Chạy toàn bộ unit & integration test (Vitest)
npm run smoke:hidden       # Kiểm tra Zero-Window Daemon (--hidden --smoke-test)
```

# USTODATE — Tài liệu Thiết kế Hệ thống (Design Specification)

## 1. Mục tiêu & Tầm nhìn sản phẩm
**USTODATE** là trợ lý học tập chạy nền miễn phí 100%, siêu nhẹ cho sinh viên ĐH Khoa học Tự nhiên ĐHQG-HCM (HCMUS — hỗ trợ mọi khoa), giải quyết tình trạng thông báo phân tán qua nhiều kênh (Moodle Trường `courses.hcmus.edu.vn`, Outlook, Portal đào tạo, CTSV/HCMUS web, Group Facebook, và tùy chọn Moodle Khoa CNTT `fit-hcmus-mcp`) giúp sinh viên tự chủ hoàn toàn lịch học, lịch thi, điểm rèn luyện (ĐRL), chuyên đề, học phí, mail giảng viên và GPA.

### Yêu cầu cốt lõi
- **Chạy nền nhẹ (Startup App):** Tự khởi động cùng Windows (`--hidden`), không giữ cửa sổ giao diện Chromium Renderer trong RAM khi thu xuống System Tray (`Zero-Window Daemon`).
- **Kênh dữ liệu hợp nhất đa khoa:** Moodle Trường (`courses.hcmus.edu.vn` qua `HcmusMoodleAdapter`), HCMUS Student Portal (`student.hcmus.edu.vn`), Outlook (`@student.hcmus.edu.vn`), Web chính thức (`ctsv.hcmus.edu.vn`, `hcmus.edu.vn`), Group/Fanpage Facebook (qua Chrome/Edge Manifest V3 Extension), và tùy chọn FIT@HCMUS Moodle (`pnthuc/fit-hcmus-mcp`).
- **Tóm tắt mail & file đính kèm (`.pdf`, `.docx`, `.xlsx`):** Dùng Google Gemini Free Tier API (`gemini-2.5-flash`) kết hợp fallback cục bộ không cần mạng (`LocalHeuristicStrategy`), bóc tách tóm tắt 2-3 câu, phân loại ngữ nghĩa, bóc ngày/giờ, link đăng ký (`forms.gle`, `forms.office.com`, `hcmus.drl.vn`).
- **Nhận diện 2 cơ sở HCMUS (`CS1` Nguyễn Văn Cừ Q.5 & `CS2` Linh Trung Thủ Đức):** Cảnh báo ngay khi trong cùng một ngày có sự kiện/ca học ở cả hai cơ sở (`⚡ CS1 ↔ CS2`).
- **Smart Search cục bộ:** SQLite FTS5 hỗ trợ tiếng Việt không dấu + từ đồng nghĩa sinh viên KHTN (`drl`, `cd`, `cs1`, `cs2`, `nvc`, `lt`, `tkb`, `gv`), mở nhanh toàn cục bằng `Ctrl + Shift + U`.
- **Giao diện "Bàn Học Nắng Sớm" Indie Game + Lịch Bàn Locket:** Sáng sủa, cel-shaded (`2px solid #243238`), thẻ ngày squircle kèm sticker die-cut, flip-stack thẻ ngày, đồng bộ lịch học/lịch thi/GPA từ Portal, chế độ Đèn Bàn Đêm ấm áp.

## 2. Kiến trúc Hexagonal & 6 Design Patterns
1. **Adapter Pattern (`ISourceConnector`)**: Chuẩn hóa các nguồn dữ liệu (`HcmusMoodleAdapter`, `HcmusWebFeedAdapter`, `HcmusPortalAdapter`, `OutlookMailAdapter`, tùy chọn `FitMoodleMcpAdapter`, và `FbExtensionBridgeAdapter`) về `RawAcademicItem`.
2. **Chain of Responsibility (`IngestionPipeline`)**: `DeduplicationHandler` → `AttachmentExtractHandler` → `SummarizeClassifyHandler` → `CampusAndFormExtractHandler` → `PersistAndNotifyHandler`.
3. **Strategy Pattern + Fallback (`ISummarizerStrategy`, `IAttachmentParserStrategy`)**: Tự động chọn parser theo phần mở rộng tệp (`.pdf`/`.docx`/`.xlsx`/text) và chiến lược tóm tắt Gemini Flash với fallback offline `LocalHeuristicStrategy`.
4. **Repository + Specification Pattern (`AcademicRepository`, `IFilterSpecification`)**: Lưu trữ SQLite + FTS5 và bộ lọc quy tắc dạng cây JSON có thể kết hợp `And`/`Or`/`Not` từ Settings.
5. **Observer / Event Bus Pattern (`DomainEventBus`)**: Phát sự kiện tới `WindowsToastSubscriber`, `TrayBadgeSubscriber`, và `UiIpcSubscriber` (tự hủy đăng ký khi đóng cửa sổ UI).
6. **Lazy Initialization + Disposable Lifecycle (`WindowLifecycleManager`)**: Chỉ tạo `BrowserWindow` khi người dùng mở, và gọi `destroy()` khi đóng để giải phóng RAM Renderer.

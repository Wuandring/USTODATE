# USTODATE — Tài liệu Thiết kế Hệ thống (Design Specification)

## 1. Mục tiêu & Tầm nhìn sản phẩm
**USTODATE** là trợ lý học tập chạy nền miễn phí 100%, siêu nhẹ cho sinh viên FIT@HCMUS / ĐH KHTN ĐHQG-HCM, giải quyết tình trạng thông báo phân tán qua nhiều kênh (Outlook, FIT Moodle, Portal đào tạo, CTSV/FIT web, Group Facebook kín) và giúp sinh viên tự chủ hoàn toàn lịch học, lịch thi, điểm rèn luyện (ĐRL), chuyên đề, mail giảng viên và GPA.

### Yêu cầu cốt lõi
- **Chạy nền nhẹ (Startup App):** Tự khởi động cùng Windows (`--hidden`), không giữ cửa sổ giao diện Chromium Renderer trong RAM khi thu xuống System Tray (`Zero-Window Daemon`).
- **5 kênh dữ liệu hợp nhất:** FIT@HCMUS Moodle (`pnthuc/fit-hcmus-mcp`), HCMUS Student Portal (`student.hcmus.edu.vn` / `portal.hcmus.edu.vn`), Outlook (`@student.hcmus.edu.vn`), Web chính thức (`ctsv.hcmus.edu.vn`, `fit.hcmus.edu.vn`, `hcmus.edu.vn`), và Group/Fanpage Facebook (qua Chrome/Edge Manifest V3 Extension).
- **Tóm tắt mail & file đính kèm (`.pdf`, `.docx`, `.xlsx`):** Dùng Google Gemini Free Tier API (`gemini-2.5-flash`) kết hợp fallback cục bộ không cần mạng (`LocalHeuristicStrategy`), bóc tách tóm tắt 2-3 câu, phân loại ngữ nghĩa, bóc ngày/giờ, link đăng ký (`forms.gle`, `forms.office.com`, `hcmus.drl.vn`).
- **Nhận diện 2 cơ sở HCMUS (`CS1` Nguyễn Văn Cừ Q.5 & `CS2` Linh Trung Thủ Đức):** Cảnh báo ngay khi trong cùng một ngày có sự kiện/ca học ở cả hai cơ sở (`⚡ CS1 ↔ CS2`).
- **Smart Search cục bộ:** SQLite FTS5 hỗ trợ tiếng Việt không dấu + từ đồng nghĩa sinh viên KHTN (`drl`, `cd`, `cs1`, `cs2`, `nvc`, `lt`, `tkb`, `gv`), mở nhanh toàn cục bằng `Ctrl + Shift + U`.
- **Giao diện "Bàn Học Nắng Sớm" Indie Game + Lịch Bàn Locket:** Sáng sủa, cel-shaded (`2px solid #243238`), thẻ ngày squircle kèm sticker die-cut, flip-stack thẻ ngày, đồng bộ lịch học/lịch thi/GPA từ Portal, chế độ Đèn Bàn Đêm ấm áp.

## 2. Kiến trúc Hexagonal & 6 Design Patterns
1. **Adapter Pattern (`ISourceConnector`)**: Chuẩn hóa 5 nguồn dữ liệu khác nhau về `RawAcademicItem`.
2. **Chain of Responsibility (`IngestionPipeline`)**: `DeduplicationHandler` → `AttachmentExtractHandler` → `SummarizeClassifyHandler` → `CampusAndFormExtractHandler` → `PersistAndNotifyHandler`.
3. **Strategy Pattern + Fallback (`ISummarizerStrategy`, `IAttachmentParserStrategy`)**: Tự động chọn parser theo phần mở rộng tệp (`.pdf`/`.docx`/`.xlsx`/text) và chiến lược tóm tắt Gemini Flash với fallback offline `LocalHeuristicStrategy`.
4. **Repository + Specification Pattern (`AcademicRepository`, `IFilterSpecification`)**: Lưu trữ SQLite + FTS5 và bộ lọc quy tắc dạng cây JSON có thể kết hợp `And`/`Or`/`Not` từ Settings.
5. **Observer / Event Bus Pattern (`DomainEventBus`)**: Phát sự kiện tới `WindowsToastSubscriber`, `TrayBadgeSubscriber`, và `UiIpcSubscriber` (tự hủy đăng ký khi đóng cửa sổ UI).
6. **Lazy Initialization + Disposable Lifecycle (`WindowLifecycleManager`)**: Chỉ tạo `BrowserWindow` khi người dùng mở, và gọi `destroy()` khi đóng để giải phóng RAM Renderer.

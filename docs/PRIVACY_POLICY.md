# Chính sách Quyền riêng tư / Privacy Policy — USTODATE & USTODATE Companion

**Cập nhật lần cuối:** 08/12/2026

## Tiếng Việt

1. **Nguyên tắc lưu trữ cục bộ (Local-first):**
   - Toàn bộ lịch học, hạn nộp bài tập, bảng điểm, lịch thi, thông báo và email đã lọc được lưu trực tiếp trong cơ sở dữ liệu SQLite trên máy tính cá nhân của bạn.
   - Mã đăng nhập/token và cookie phiên đăng nhập được mã hóa tại chỗ bằng cơ chế bảo vệ của hệ điều hành (`Electron safeStorage` / Windows DPAPI).

   - Khi đã liên kết, ứng dụng desktop dùng lại phiên đăng nhập riêng để tự mở trang trong cửa sổ ẩn. Outlook đọc danh sách thư, Portal đọc các bảng học vụ, Moodle đọc lịch và thông báo. Facebook chỉ tự kiểm tra các link nhóm đã lưu trong app. Danh sách link lưu trong SQLite. Đóng cửa sổ chính vẫn cho phép đồng bộ. Để dừng, thoát hẳn app hoặc hủy liên kết. Nếu bật Gemini, văn bản thư và bài nhóm cũng có thể được gửi đến Google.

2. **Dữ liệu mà Tiện ích trình duyệt (USTODATE Companion) truy cập:**
   - Tiện ích chỉ đọc nội dung hiển thị trên trang khi bạn chủ động mở `facebook.com` (các Group/Page bạn cấu hình trong popup), `portal.hcmus.edu.vn` / `student.hcmus.edu.vn`, hoặc `courses.*.hcmus.edu.vn`.
   - Dữ liệu chỉ được gửi qua mạng nội bộ loopback `http://127.0.0.1:47821` về chính ứng dụng USTODATE đang chạy trên máy của bạn, có xác thực bằng mã ghép nối cục bộ (`X-USTODATE-Token`).
   - Tiện ích **không** thu thập, **không** theo dõi lịch sử duyệt web, và **không** gửi bất kỳ dữ liệu cá nhân nào lên máy chủ bên thứ ba.

3. **Tùy chọn AI bên thứ ba (Google Gemini API):**
   - Tính năng tóm tắt bằng Gemini hoàn toàn **tắt mặc định** cho đến khi bạn tự nhập khóa Google AI Studio của riêng mình trong mục Cài đặt. Khi bật, chỉ nội dung văn bản thông báo đang xử lý được gửi trực tiếp từ máy bạn tới API Google Gemini theo khóa của bạn.

4. **Quyền kiểm soát của người dùng:**
   - Bạn có thể bấm **Hủy liên kết** bất kỳ kênh nào hoặc dùng nút xóa dữ liệu cũ trong Cài đặt để xóa toàn bộ thông tin đã lưu khỏi máy.

---

## English

1. **Local-First Architecture:**
   - All schedules, assignment deadlines, exam timetables, grades, and filtered announcements are stored locally in SQLite on your personal device.
   - Credentials, tokens, and session cookies are encrypted locally using OS-level secure storage (`Electron safeStorage` / Windows DPAPI).

   - The desktop app uses persistent sign-in sessions in temporary hidden windows to check Outlook inbox previews, Portal academic tables, Moodle events and notifications, and the Facebook groups you choose. Group links are stored in SQLite. Closing the main window keeps sync running. Quit the app or disconnect the source to stop it. When Gemini is enabled, text from emails and group posts may be sent to Google.

2. **Browser Extension (`USTODATE Companion`) Data Handling:**
   - The extension only reads visible content on user-visited pages under `facebook.com` (groups configured in the extension popup), `portal.hcmus.edu.vn` / `student.hcmus.edu.vn`, and `courses.*.hcmus.edu.vn`.
   - Extracted posts, schedules, or deadlines are sent strictly to your local desktop app via `http://127.0.0.1:47821` using your local pairing token (`X-USTODATE-Token`).
   - We operate **no backend servers**, collect **no analytics**, and never sell or share user data with third parties.

3. **Optional User-Supplied Gemini API Key:**
   - AI summarization with Google Gemini is optional and disabled until you enter your own API key in Settings. Otherwise, all filtering and summarization runs offline locally on your device.

4. **User Control & Deletion:**
   - You can disconnect any channel (`Hủy liên kết`) or purge cached data at any time from Settings.

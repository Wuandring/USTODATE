<p align="center">
  <img src="./resources/logo.svg" width="96" alt="Logo USTODATE" />
</p>

# USTODATE

Ứng dụng desktop chạy trên Windows dành cho sinh viên **tất cả các khoa** của Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM (HCMUS). USTODATE gom hạn nộp Moodle, mail Outlook, lịch học – lịch thi – bảng điểm Portal, thông báo CTSV và bài đăng Group Facebook về một lịch chung trên máy, tự thu gọn xuống khay hệ thống (System Tray) và nhắc đúng lúc trước giờ nộp.

---

## Tính năng hiện có

- **Lịch tháng + Quản lý việc theo ngày:** Xem tiết học theo cơ sở (**CS1 Nguyễn Văn Cừ**, **CS2 Linh Trung**, **Online**), cảnh báo khi cùng ngày phải di chuyển cả 2 cơ sở, đổi phòng/báo nghỉ trực tiếp trên từng tiết học và thêm việc hoặc hạn nộp cá nhân (`+ Thêm việc`).
- **Moodle Trường & Moodle Khoa:** Hỗ trợ `courses.hcmus.edu.vn` và tùy chọn bật thêm Moodle riêng của Khoa (ví dụ `courses.fit.hcmus.edu.vn`), gộp trùng thông minh giữa phiên trình duyệt, `.ics` và Web Service API để không lặp deadline.
- **Mail Outlook & Tài liệu đính kèm:** Tự lọc mail từ giảng viên/phòng ban, đọc nội dung từ `.pdf`, `.docx`, `.xlsx`, `.eml` (kéo thả trực tiếp vào cửa sổ app để đọc nhanh và ghim lên lịch), lọc bỏ bài hỏi đáp/spam trong Group Facebook.
- **Học vụ (Thời khóa biểu, Lịch thi, Bảng điểm GPA):** Lấy dữ liệu từ Portal hoặc tự nhập/chỉnh sửa thủ công theo từng học kỳ; tự loại GDTC/GDQP khỏi mẫu số GPA và giữ điểm cao nhất đối với môn học cải thiện.
- **Tìm kiếm nhanh & Sao lưu:** Nhấn `Ctrl + K` (hoặc `Ctrl + Shift + U` trên toàn hệ thống) để tìm tiếng Việt không dấu; xuất toàn bộ lịch ra `.ics` (Google/Apple Calendar) hoặc sao lưu `.json` trong tab **Cài đặt**.

---

## Cài đặt & Chạy lần đầu

1. Cài **Node.js** bản LTS (v22+) từ `nodejs.org`.
2. Mở **PowerShell** trong thư mục `USTODATE` và chạy:
   ```powershell
   npm install
   npm run setup
   ```
3. Mở ứng dụng:
   ```powershell
   npm run dev
   ```
   Hoặc chạy bản build chạy ngầm ở khay hệ thống:
   ```powershell
   npm run build
   .\node_modules\.bin\electron.cmd . --hidden
   ```

> Lần đầu mở ứng dụng, danh sách sẽ trống hoàn toàn để sẵn sàng nhận dữ liệu thật của bạn (hoặc bấm **Xem thử dữ liệu mẫu** nếu muốn xem trước giao diện mẫu).

---

## Kết nối các kênh của trường

Mở tab **Cài đặt**:

1. **Moodle (`courses.hcmus.edu.vn` & tùy chọn Moodle Khoa):** Bấm **Đăng nhập Moodle Trường** (không cần token) hoặc dán link Xuất lịch `.ics` trong mục *Nâng cao*. Sinh viên khoa có Moodle riêng (như CNTT) tích thêm *Dùng thêm Moodle riêng của Khoa*.
2. **Outlook (`@student.hcmus.edu.vn`):** Bấm **Đăng nhập Outlook**, hoàn tất xác thực 2 bước Microsoft và chờ hộp thư tải xong vài giây.
3. **Portal Sinh viên:** Bấm **Đăng nhập Portal**, mở lần lượt *Thời khóa biểu*, *Lịch thi* và *Bảng điểm* để đồng bộ về tab **Học vụ**.
4. **Chrome/Edge Extension (Group Facebook & Đẩy nhanh Portal/Moodle):** Bấm **Mở thư mục tiện ích**, vào `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** trỏ tới thư mục `extension/`, sau đó nhập mã ghép nối từ app (mặc định `ustodate-local-47821`).
5. **Tóm tắt dài với Gemini AI (tùy chọn):** Mặc định app tự tóm tắt cục bộ không cần mạng. Có thể dán API key miễn phí từ Google AI Studio nếu muốn tóm tắt văn bản dài chi tiết hơn.

---

## Quyền riêng tư

- Dữ liệu lịch học, thông báo và bảng điểm lưu cục bộ trong SQLite (`node:sqlite`) trên máy cá nhân; token và cookie được mã hóa bằng cơ chế bảo vệ của hệ điều hành (`safeStorage`/DPAPI).
- Tiện ích Chrome/Edge chỉ đọc bài viết khi bạn tự mở Group trên trình duyệt và gửi về `127.0.0.1:47821` trên máy của bạn.

---

## Lệnh kiểm tra & Tài liệu bàn giao

```powershell
npm run typecheck
npm test
npm run build
npm run smoke:hidden
```

- Các hạng mục phát hành ngoài phạm vi máy Windows local (ký số EV Code Signing, đóng gói NSIS/macOS/Linux, đẩy Chrome Web Store, tích hợp Microsoft Entra ID / API chính thức phía trường, kiểm thử thực địa đa khoa) được tổng hợp chi tiết tại [HANDOFF.md](./HANDOFF.md).
- Phát hành theo giấy phép [MIT](./LICENSE).

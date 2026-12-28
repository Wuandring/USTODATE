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

Mở **Cài đặt**, bấm vào từng dòng để xem hướng dẫn và thao tác. Mở dòng khác sẽ thu gọn dòng hiện tại. Trong **Nguồn tin**, dấu ✓ cho biết đã có lần đồng bộ thành công và lần kiểm tra gần nhất không báo lỗi. Nếu thấy **Cần kiểm tra**, mở dòng đó để đọc lỗi và xem lần thành công gần nhất. Các mục trong **Tùy chỉnh** đều không bắt buộc.

Mỗi bản cài đặt có mã ghép nối riêng. Nếu đã dùng bản thử nghiệm, hãy cập nhật cả app lẫn tiện ích và chép lại mã từ **Cài đặt → Tiện ích Chrome/Edge**. Giữ kín mã này và các đường dẫn lịch cá nhân.

1. **Moodle (`courses.hcmus.edu.vn` & tùy chọn Moodle Khoa):** Bấm **Đăng nhập Moodle Trường** (không cần token) hoặc dán link Xuất lịch `.ics` trong mục *Nâng cao*. Sinh viên khoa có Moodle riêng (như CNTT) tích thêm *Dùng thêm Moodle riêng của Khoa*.
2. **Outlook (`@student.hcmus.edu.vn`):** Bấm **Đăng nhập Outlook**, hoàn tất xác thực 2 bước Microsoft và chờ hộp thư tải xong vài giây.
3. **Portal Sinh viên** Bấm **Đăng nhập Portal** và đợi app nhận ra menu học vụ. Đóng cửa sổ để app tự tìm các trang thời khóa biểu, lịch thi, bảng điểm và học phí.
4. **Nhóm Facebook** Dán link trang chủ từng nhóm trong Cài đặt, mỗi dòng một link. Chọn **Lưu nhóm và đăng nhập Facebook**, đợi app nhận bài đầu tiên rồi đóng cửa sổ. Chỉ các nhóm được chọn mới được app kiểm tra nền. Tiện ích trình duyệt là tùy chọn.
5. **Tin FIT** Bật **Tự lấy tin công khai Khoa CNTT**. Moodle Khoa dùng kết nối riêng trong mục 1.
6. **Tiện ích Chrome/Edge** Mở thư mục tiện ích, bật chế độ nhà phát triển tại `chrome://extensions` hoặc `edge://extensions`, chọn **Load unpacked** và thư mục chứa manifest.json. Bấm **Chép mã ghép nối** trong app. Dán vào tiện ích, chọn **Lưu cấu hình** rồi **Kiểm tra kết nối**.
7. **Gemini tùy chọn** Mở Google AI Studio từ Cài đặt, chọn dự án và tạo API key. Dán vào ô Gemini rồi bấm **Lưu khóa**. Dữ liệu văn bản có thể được gửi đến Google và có thể phát sinh phí.

Sau khi liên kết, giữ app dưới khay hệ thống. App kiểm tra khi khởi động, khi máy thức dậy và định kỳ (mặc định 15 phút). Nguồn báo lỗi được thử lại sau 2 phút. Giờ yên lặng vẫn đồng bộ dữ liệu. Khi thấy **Chưa cập nhật đủ**, mở **Cài đặt** để xem nguồn bị ảnh hưởng. Hết phiên hoặc yêu cầu xác thực bổ sung cần đăng nhập lại.

Xem [hướng dẫn kết nối, độ phủ nguồn tin và kết quả đo chạy nền](./docs/KIEM_TRA_USTODATE.md). Trong app, mở **Nâng cao** dưới từng Moodle để xem cách lấy link lịch hoặc token.

---

## Quyền riêng tư

- Dữ liệu lịch học, thông báo và bảng điểm lưu cục bộ trong SQLite (`node:sqlite`) trên máy cá nhân; token và cookie được mã hóa bằng cơ chế bảo vệ của hệ điều hành (`safeStorage`/DPAPI).
- Tiện ích Chrome/Edge chỉ đọc bài viết khi bạn tự mở Group trên trình duyệt và gửi về `127.0.0.1:47821` trên máy của bạn.

---

## Đóng gói bộ cài & Kiểm thử

```powershell
npm run typecheck
npm test
npm run build
npm run pack:extension   # Tạo dist/ustodate-extension.zip để dùng hoặc đẩy lên Store
npm run dist:win         # Đóng gói file cài đặt Windows (.exe NSIS + portable) vào release/
npm run smoke:hidden
node scripts/test-background.mjs  # Kiểm tra 4 nguồn bằng trang mô phỏng trong Electron
```

- Các gói công việc còn lại chia cho nhóm 4 thành viên (phát hành GitHub Releases, đẩy Edge Add-ons 0đ, kiểm thử thực địa đa khoa, tổng hợp phản hồi Group FB) được tổng hợp tại [NEW_TASK_PACKAGES.md](./NEW_TASK_PACKAGES.md).
- Chính sách quyền riêng tư song ngữ xem tại [docs/PRIVACY_POLICY.md](./docs/PRIVACY_POLICY.md).
- Phát hành theo giấy phép [MIT](./LICENSE).

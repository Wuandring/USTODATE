<p align="center">
  <img src="./resources/logo.svg" width="96" alt="Logo USTODATE" />
</p>

# USTODATE — Bàn học gọn gàng cho sinh viên ĐH Khoa học Tự nhiên (HCMUS)

**USTODATE** là ứng dụng miễn phí chạy trên Windows dành cho sinh viên **tất cả các khoa** của Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM. Ứng dụng gom những thông báo dễ trôi nhất trong ngày — từ **Moodle Trường (`courses.hcmus.edu.vn`), email Outlook trường, lịch thi & học phí trên Portal, trang tin CTSV** đến **bài đăng trong các Group Facebook** — về chung một tờ lịch trực quan ngay trên màn hình.

Ứng dụng tự thu gọn xuống khay hệ thống (góc dưới bên phải thanh Windows) để chạy nền rất nhẹ. Bạn chỉ cần bật máy là yên tâm làm việc khác; tới gần hạn nộp bài, đóng học phí hay đợt cộng điểm rèn luyện thì thông báo sẽ tự hiện lên nhắc đúng lúc.

---

## Những việc USTODATE làm giúp bạn

1. **Nhắc kịp lúc, không bỏ lỡ việc quan trọng:**
   - Tự giữ lại các thông báo về **điểm rèn luyện (ĐRL), chuyên đề, đóng học phí, đăng ký học phần, lịch thi, bài tập** và **thư từ giảng viên**.
   - Với các bài đăng trong **Group Facebook**, ứng dụng phân biệt bài thông báo chính thức (kể cả khi cán bộ trường hay Đoàn - Hội đăng bằng nick cá nhân) và tự động bỏ qua bài hỏi đáp, tìm đồ để bảng tin luôn sạch sẽ.
2. **Xem lịch trực quan theo ngày và cơ sở học:**
   - Tách rõ hoạt động nào ở **CS1 (227 Nguyễn Văn Cừ)**, **CS2 (Linh Trung)** hay **Học trực tuyến**.
   - Nếu cùng một ngày bạn vừa có tiết ở CS2 vừa có lịch thi hoặc chuyên đề ở CS1, lịch sẽ đánh dấu cảnh báo để bạn kịp sắp xếp di chuyển.
   - Khi một sự kiện yêu cầu điền form trước ngày diễn ra, cả **ngày hết hạn điền form** lẫn **ngày diễn ra** đều hiện rõ trên lịch.
3. **Tự cập nhật đổi phòng hoặc báo nghỉ đột xuất:**
   - Khi nhận email giảng viên báo đổi phòng, nghỉ học hoặc học Online (tất cả mã môn các khoa như `MTH...`, `PHY...`, `CHE...`, `BIO...`, `CSC...`), lịch hôm đó tự cập nhật phòng mới hoặc gạch ngang nếu được nghỉ. Bạn cũng có thể bấm **Đổi phòng** hoặc **Báo nghỉ** trực tiếp trên thẻ môn học.
4. **Đọc hộ email dài và file đính kèm:**
   - Tự đọc và tóm tắt ngắn gọn nội dung trong file PDF, Word, Excel đính kèm, đồng thời lôi sẵn đường link form đăng ký (`forms.gle`, `hcmus.drl.vn`, Portal) ra nút bấm bên ngoài.
   - Kéo thả trực tiếp bất kỳ tệp PDF/Word/Excel thông báo nào vào cửa sổ ứng dụng để xem tóm tắt nhanh và tự ghim lên lịch.
5. **Tìm kiếm tiếng Việt không dấu cực nhanh (`Ctrl + Shift + U`):**
   - Nhấn `Ctrl + Shift + U` ở bất kỳ đâu trên Windows, gõ ngắn gọn như `drl`, `chuyen de cs2`, `hoc phi`, `doi phong` hay tên thầy cô là tìm ra ngay.

---

## Cách mở ứng dụng lần đầu

Chỉ cần chuẩn bị đúng 1 lần đầu tiên:

1. Tải và cài **Node.js** bản LTS từ `nodejs.org`.
2. Mở cửa sổ **PowerShell** tại thư mục `USTODATE` và chạy:
   ```powershell
   npm install
   npm run setup
   ```
3. Mở ứng dụng lên bằng lệnh:
   ```powershell
   npm run dev
   ```
   *(Hoặc chạy chế độ mở ẩn ở khay hệ thống: `.\node_modules\.bin\electron.cmd . --hidden`)*

Lần đầu mở app, bạn sẽ thấy sẵn một bộ **dữ liệu ví dụ** để dễ hình dung cách lịch và thông báo hoạt động. Khi đã kết nối xong tài khoản thật của mình, bấm **Tắt dữ liệu ví dụ** ngay thanh trên cùng hoặc trong **Cài đặt**.

---

## Cách kết nối các kênh thông tin của trường

Mở tab **Cài đặt** trong ứng dụng, mọi bước đều có sẵn nút bấm đi kèm:

1. **Moodle Trường (`courses.hcmus.edu.vn` — áp dụng cho mọi khoa):**
   - Nếu khoa bạn dùng Moodle chính của trường, giữ nguyên địa chỉ `https://courses.hcmus.edu.vn` (hoặc sửa lại nếu khoa dùng tên miền riêng).
   - Bấm **Mở trang lấy mã** để vào trang *Khóa bảo mật*, sao chép mã ở dòng *Moodle mobile web service*, dán vào ô rồi bấm **Lưu & Kiểm tra**.
   - *(Tùy chọn cho sinh viên Khoa CNTT)*: Nếu học các môn trên `courses.fit.hcmus.edu.vn`, đánh dấu mục **Dùng thêm Moodle riêng của Khoa CNTT** ngay bên dưới để dán thêm mã FIT Moodle.
2. **Mail Outlook trường (`@student.hcmus.edu.vn`):**
   - Bấm **Đăng nhập Outlook**, cửa sổ đăng nhập Microsoft quen thuộc sẽ hiện ra (hỗ trợ xác nhận 2 bước qua điện thoại). Đăng nhập xong và để cửa sổ ở hộp thư đến vài giây để app đồng bộ thư mới.
3. **Portal Sinh viên (Thời khóa biểu, Lịch thi, Học phí, Điểm & GPA):**
   - Bấm **Đăng nhập Portal**, sau khi đăng nhập bạn mở lần lượt mục *Thời khóa biểu*, *Lịch thi* và *Kết quả học tập* để app lấy lịch và tự tính GPA hệ 4 lẫn hệ 10.
4. **Group & Fanpage Facebook của trường / khoa:**
   - Bấm **Mở thư mục tiện ích** trong Cài đặt để Windows mở thư mục `extension`.
   - Mở trình duyệt Chrome hoặc Edge, vào `chrome://extensions`, bật **Developer mode**, bấm **Load unpacked** rồi chọn đúng thư mục `extension` vừa mở.
   - Bấm biểu tượng USTODATE trên thanh trình duyệt, điền mã ghép nối giống với Cài đặt (mặc định `ustodate-local-47821`). Khi bạn tự lướt các Group đã theo dõi, bài thông báo mới sẽ tự gửi về app.
5. **Tóm tắt bằng Gemini AI (không bắt buộc, miễn phí):**
   - Ứng dụng vốn đã tự lọc và tóm tắt ngay trên máy bạn kể cả khi mất mạng. Nếu muốn tóm tắt mượt hơn cho văn bản dài, bấm **Tạo khóa miễn phí** lấy 1 mã từ Google AI Studio và dán vào Cài đặt.

---

## Quyền riêng tư và an toàn tài khoản

- **Dữ liệu ở yên trên máy bạn:** Email, lịch học, bảng điểm, mật khẩu và token được lưu cục bộ trong SQLite và mã hóa bằng cơ chế bảo vệ sẵn có của Windows. Không gửi thông tin cá nhân lên máy chủ ngoài.
- **An toàn cho tài khoản Facebook:** Tiện ích trình duyệt chỉ đọc bài viết hiển thị khi bạn đang mở Group trên trình duyệt thật, không tự động đăng nhập ngầm hay quét liên tục.

---

## Góc kỹ thuật (dành cho đóng góp mã nguồn)

- **Kiến trúc:** Electron + React 19 + TypeScript + Tailwind CSS v4 + SQLite tích hợp sẵn (`node:sqlite` FTS5) + `unpdf` / `mammoth` / `xlsx` (thuần JavaScript, không cần C++ build tools) + tiện ích Chrome Manifest V3.
- **Kiểm tra trước khi đẩy lên GitHub:**
  ```powershell
  npm run typecheck
  npm test
  npm run build
  npm run smoke:hidden
  ```
- **Giấy phép:** Phát hành theo giấy phép [MIT](./LICENSE).

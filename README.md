# USTODATE — Góc học tập gọn gàng cho sinh viên Tự Nhiên

**USTODATE** là ứng dụng miễn phí chạy trên Windows, giúp bạn gom tất cả những thông báo dễ bị trôi nhất trong ngày — từ **email Outlook của trường, bài tập trên Moodle, lịch thi & học phí trên Portal, tin tức CTSV** cho đến **bài đăng trong các Group Facebook trường** — về chung một tờ lịch gọn nhẹ trên màn hình.

Ứng dụng tự thu xuống khay hệ thống (góc dưới bên phải màn hình Windows) để chạy ngầm rất nhẹ. Bạn chỉ cần bật máy lên là có thể yên tâm làm việc khác, tới gần hạn nộp bài, đóng học phí hay có đợt cộng điểm rèn luyện thì thông báo sẽ tự hiện lên.

---

## Những việc USTODATE làm giúp bạn

1. **Nhắc kịp lúc, không bỏ lỡ việc quan trọng:**
   - Tự giữ lại các thông báo về **điểm rèn luyện (ĐRL), chuyên đề, đóng học phí, đăng ký học phần, lịch thi, bài tập** và **thư từ thầy cô**.
   - Với các bài đăng trong **Group Facebook trường**, ứng dụng phân biệt đâu là bài thông báo thật (dù cán bộ trường hay anh chị Đoàn - Hội dùng tài khoản cá nhân để đăng) và tự động bỏ qua các bài hỏi đáp hoặc tìm đồ linh tinh của sinh viên để bảng tin luôn sạch.
2. **Xem lịch trực quan theo ngày và cơ sở học:**
   - Tự tách rõ hoạt động nào diễn ra ở **CS1 (227 Nguyễn Văn Cừ)** và **CS2 (Linh Trung)** hay **Học trực tuyến**.
   - Nếu cùng một ngày bạn vừa có tiết ở CS2 vừa có chuyên đề hoặc lịch thi ở CS1, lịch sẽ báo màu đỏ ở góc ô ngày để bạn kịp sắp xếp thời gian di chuyển.
   - Khi có sự kiện yêu cầu điền form trước ngày diễn ra, cả **ngày hết hạn điền form** lẫn **ngày diễn ra** đều được đánh dấu riêng trên lịch.
3. **Tự cập nhật đổi phòng hoặc báo nghỉ đột xuất:**
   - Khi nhận được email thầy cô báo đổi phòng, nghỉ học hoặc chuyển sang học Online, buổi học hôm đó trên lịch sẽ tự cập nhật lại phòng mới (hoặc gạch ngang nếu được nghỉ). Bạn cũng có thể tự bấm **Đổi phòng** hay **Báo nghỉ** ngay trên thẻ môn học.
4. **Đọc hộ email dài và file đính kèm:**
   - Tóm tắt ngắn gọn nội dung chính trong file PDF, Word, Excel đính kèm và lôi sẵn đường link form đăng ký (`forms.gle`, `hcmus.drl.vn`, cổng Portal) ra nút bấm bên ngoài.
   - Bạn có thể kéo thả bất kỳ file PDF/Word/Excel thông báo nào trực tiếp vào cửa sổ ứng dụng để xem tóm tắt nhanh và tự ghim lên lịch.
5. **Tìm kiếm tiếng Việt không dấu cực nhanh (`Ctrl + Shift + U`):**
   - Nhấn tổ hợp phím `Ctrl + Shift + U` ở bất kỳ đâu trên máy tính, gõ ngắn gọn như `drl`, `chuyen de cs2`, `hoc phi`, `doi phong` hay tên thầy cô là tìm ra ngay cả tin cũ lẫn mới.

---

## Cách mở ứng dụng lần đầu

Nếu bạn chưa quen dùng dòng lệnh, chỉ cần làm đúng 3 bước sau (chỉ làm 1 lần đầu tiên):

1. Cài đặt **Node.js** (bản LTS mới nhất từ trang chủ `nodejs.org`, cứ bấm Next tới khi xong).
2. Mở cửa sổ **PowerShell** tại thư mục `USTODATE` và chạy lần lượt:
   ```powershell
   npm install
   cd vendor/fit-hcmus-mcp; npm install; npm run build; cd ../..
   ```
3. Mở ứng dụng lên bằng lệnh:
   ```powershell
   npm run dev
   ```
   *(Hoặc chạy chế độ mở ẩn ở khay hệ thống: `.\node_modules\.bin\electron.cmd . --hidden`)*

Lần đầu mở app, bạn sẽ thấy sẵn một vài **dữ liệu ví dụ** để dễ hình dung cách lịch và thông báo hoạt động. Khi đã kết nối tài khoản thật của mình, bạn chỉ cần bấm **Tắt dữ liệu ví dụ** ở thanh trên cùng hoặc trong mục **Cài đặt**.

---

## Cách kết nối các kênh thông tin của trường

Mở tab **Cài đặt** trong ứng dụng, mọi bước đều có sẵn nút bấm đi kèm:

1. **Mail Outlook trường (`@student.hcmus.edu.vn`):**
   - Bấm **Đăng nhập Outlook**, một cửa sổ đăng nhập Microsoft quen thuộc sẽ mở ra (hỗ trợ xác nhận 2 bước qua điện thoại như bình thường). Đăng nhập xong và để cửa sổ hiện hộp thư đến vài giây để ứng dụng đọc thư mới.
2. **Portal Sinh viên (Lịch học, Lịch thi, Học phí, Điểm số & GPA):**
   - Bấm **Đăng nhập Portal**, sau khi đăng nhập bạn mở qua các trang *Thời khóa biểu*, *Lịch thi* và *Kết quả học tập* để ứng dụng tự ghi nhận lịch và tự tính GPA hệ 4 lẫn hệ 10.
3. **Moodle Khoa CNTT (`courses.fit.hcmus.edu.vn`):**
   - Bấm **Mở trang lấy mã** trong Cài đặt để truy cập trang *Khóa bảo mật* trên Moodle.
   - Ở dòng *Moodle mobile web service*, bấm *Tái lập* rồi sao chép chuỗi ký tự dán vào ô trong app, bấm **Lưu & Kiểm tra**.
4. **Group & Fanpage Facebook của trường / khoa:**
   - Bấm **Mở thư mục tiện ích** trong Cài đặt để Windows mở sẵn thư mục `extension`.
   - Mở trình duyệt Chrome hoặc Edge, gõ `chrome://extensions` lên thanh địa chỉ, bật công tắc **Developer mode** (góc trên bên phải), bấm **Load unpacked** rồi chọn đúng thư mục `extension` đó.
   - Bấm vào biểu tượng USTODATE trên thanh công cụ trình duyệt, điền mã ghép nối giống với mã hiển thị trong Cài đặt của app (mặc định là `ustodate-local-47821`). Từ đó khi bạn lướt các Group trường đã theo dõi, bài thông báo mới sẽ tự gửi về lịch mà không lo ảnh hưởng tài khoản Facebook.
5. **Tóm tắt tài liệu thông minh bằng Gemini (không bắt buộc, miễn phí):**
   - Ứng dụng vốn đã tự lọc và tóm tắt được ngay trên máy bạn kể cả khi không có mạng. Nếu muốn AI đọc và tóm tắt mượt hơn với các văn bản dài, bạn bấm **Tạo khóa miễn phí** để lấy 1 mã từ Google AI Studio rồi dán vào Cài đặt.

---

## Quyền riêng tư và an toàn tài khoản

- **Mọi dữ liệu nằm hoàn toàn trên máy bạn:** Email, lịch học, bảng điểm, mật khẩu và mã khóa được lưu trong cơ sở dữ liệu cục bộ và mã hóa bằng cơ chế bảo vệ sẵn có của Windows. Ứng dụng không gửi dữ liệu của bạn lên bất kỳ máy chủ trung gian nào.
- **An toàn cho tài khoản Facebook:** Tiện ích trình duyệt chỉ đọc các bài hiển thị khi chính bạn đang mở Group trên trình duyệt thật, tuyệt đối không tự động đăng nhập ngầm hay gửi yêu cầu dò quét liên tục.

---

## Một vài mẹo nhỏ khi dùng hằng ngày

- **Đóng cửa sổ cho nhẹ máy:** Khi bấm dấu `×` đóng cửa sổ, giao diện sẽ tắt hẳn để trả lại RAM cho Windows, phần chạy ngầm vẫn ở khay hệ thống để canh deadline và gửi thông báo cho bạn. Muốn mở lại chỉ cần bấm vào biểu tượng nhỏ ở góc dưới màn hình hoặc nhấn `Ctrl + Shift + U`.
- **Chuyển giao diện Sáng / Đêm:** Bấm nút **Nắng sớm / Đèn đêm** ở góc trên bên phải nếu bạn học khuya muốn dịu mắt hơn.
- **Đánh dấu nhanh khi thầy cô báo đột xuất trên lớp:** Ngay trên thẻ môn học của ngày hôm đó, bạn có thể bấm **Đổi phòng**, **Báo nghỉ** hoặc **Học Online** để cập nhật lịch tức thì.

---

## Góc kỹ thuật (dành cho bạn muốn đọc hoặc mở rộng mã nguồn)

- **Công nghệ chính:** Electron, React, TypeScript, Tailwind CSS, SQLite tích hợp sẵn (`node:sqlite` + FTS5 tiếng Việt không dấu), `unpdf` / `mammoth` / `xlsx` (đọc PDF/DOCX/Excel thuần JavaScript, không cần cài bộ biên dịch C++), và `vendor/fit-hcmus-mcp` (kết nối qua `@modelcontextprotocol/sdk`).
- **Kiến trúc & Design Patterns trong `src/main/`:**
  - *Adapter (`connectors/`)*: Chuẩn hóa 5 nguồn dữ liệu về `RawAcademicItem`.
  - *Chain of Responsibility (`pipeline/IngestionPipeline.ts`)*: Khử trùng → Đọc file đính kèm → Phân loại & lọc bỏ hỏi đáp FB (`FbPostClassifier.ts`) → Tách cơ sở/hạn nộp/đổi phòng (`CampusExtractor.ts`, `ScheduleOverrideExtractor.ts`) → Lưu SQLite & phát sự kiện.
  - *Strategy + Fallback (`pipeline/SummarizerStrategies.ts`, `AttachmentParsers.ts`)*: Tóm tắt Gemini Flash tự rơi về bộ lọc cục bộ khi offline.
  - *Repository + Specification (`storage/AcademicRepository.ts`, `storage/FilterSpecification.ts`)*: Truy vấn SQLite FTS5 và bộ luật lọc JSON `And/Or/Not`.
  - *Observer (`events/DomainEventBus.ts`)* & *Lazy Disposable Lifecycle (`lifecycle/WindowLifecycleManager.ts`)*.
- **Lệnh kiểm thử:**
  ```powershell
  npm run typecheck
  npm test
  npm run build
  npm run smoke:hidden
  ```

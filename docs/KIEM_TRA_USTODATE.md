# USTODATE dùng hằng ngày tại HCMUS

**Kết luận** Có thể dùng để gom lịch và nhắc việc trên Windows. Sinh viên vẫn cần kiểm tra nguồn chính thức, nhất là khi thi, đóng học phí, đăng ký học phần hoặc có thay đổi đột xuất. Chưa có thử nghiệm người dùng đa khoa để khẳng định app dễ dùng với mọi sinh viên.

## Kết nối lần đầu

Trong **Cài đặt**, bấm tên mục hoặc dùng Tab rồi Enter để mở hướng dẫn. Bấm lại để thu gọn. **Chờ đồng bộ** nghĩa là chưa ghi nhận lần đồng bộ thành công. Nếu **Cần kiểm tra**, mở mục đó để đọc lỗi, kiểm tra kết nối mạng hoặc đăng nhập lại khi hết phiên, rồi bấm **Làm mới**.

1. Mở **Cài đặt → Moodle Trường → Đăng nhập Moodle Trường**. Nếu lớp dùng Moodle riêng, bật thêm Moodle Khoa và kiểm tra đúng tên miền. Đăng nhập trực tiếp không yêu cầu API key. Chờ app nhận phiên rồi đóng cửa sổ đăng nhập.
2. Muốn thay bằng lịch cá nhân, mở **Nâng cao → Mở trang Xuất lịch** trên đúng Moodle. Chọn tất cả sự kiện và khoảng thời gian muốn theo dõi. Bấm **Get calendar URL** rồi chép nguyên URL HTTPS vào ô link. Nếu nhận tệp .ics, quay lại lấy URL. Link có thể chứa thông tin truy cập riêng và được lưu trong cài đặt SQLite trên máy.
3. Nếu muốn dùng token, mở **Tùy chọn → Khóa bảo mật** từ ảnh đại diện Moodle. Chép mã Web services của Moodle mobile, dán vào ô mã của đúng trang. Nếu chỉ có RSS hoặc không thấy mã, dùng đăng nhập trực tiếp hoặc link lịch. Xem [MoodleDocs về khóa bảo mật](https://docs.moodle.org/501/en/How_to_get_a_security_key) và [xuất lịch](https://docs.moodle.org/en/Calendar_export).
4. Với cách 2 hoặc 3, chọn **Lưu & Kiểm tra**, sau đó **Làm mới**. So sánh tên bài và giờ hạn với ít nhất một bài của lớp. Nếu thiếu, kiểm tra khoảng ngày, đúng tên miền và trạng thái đăng nhập. Một lần kết nối thành công chưa chứng minh đã tải đủ môn.
5. Đăng nhập **Outlook**, hoàn tất xác thực Microsoft và chờ hộp thư hiển thị. Đăng nhập **Portal**, đợi app nhận menu học vụ. Đóng cửa sổ đăng nhập để bắt đầu lấy dữ liệu nền. Lịch học, lịch thi và điểm hiển thị trong **Học vụ**. App báo khi phát hiện thay đổi và giữ dữ liệu cũ nếu không đọc được bảng.
6. Trong **Cài đặt → Nhóm Facebook**, dán mỗi dòng một link dạng `https://www.facebook.com/groups/123456789/`. Không dùng tên nhóm hay link bài viết. Chọn **Lưu nhóm và đăng nhập Facebook**, đăng nhập tài khoản được phép xem các nhóm đã chọn. Đợi tiêu đề cửa sổ xác nhận đọc được nhóm đầu tiên rồi đóng cửa sổ. App tự kiểm tra các nhóm khi Chrome đã đóng. Dùng **Ngắt kết nối và xóa tin nhóm** để dừng và xóa phiên trong app. Tiện ích Chrome/Edge có cấu hình riêng. Tắt tiện ích nếu muốn dừng cả việc đẩy bài khi duyệt web.
7. Chỉ cần khóa Gemini nếu muốn dùng AI của Google. Mở [AI Studio](https://aistudio.google.com/apikey), đăng nhập, chọn **Create API key**, chọn hoặc tạo dự án rồi sao chép khóa. Dán vào ô Gemini và bấm **Lưu khóa**. Thư, tin và nội dung trích từ tài liệu có thể gửi tới Google. Kiểm tra hạn mức và thanh toán của dự án. “Đã lưu khóa” chỉ xác nhận lưu cục bộ. Nếu API lỗi, app chuyển về tóm tắt trên máy. **Xóa khóa** dừng sử dụng khóa trong app. Nếu lộ khóa, thu hồi ở AI Studio. Xem [hướng dẫn Google](https://ai.google.dev/gemini-api/docs/api-key) và [vòng đời mô hình](https://ai.google.dev/gemini-api/docs/deprecations).

Không gửi mật khẩu, OTP, token hoặc ảnh chụp chứa khóa cho người khác.

## Phạm vi đã kiểm tra

| Nguồn | Kết quả và giới hạn |
|---|---|
| [Trang trường](https://hcmus.edu.vn/) và [CTSV](https://ctsv.hcmus.edu.vn/) | Lần thử trực tiếp lấy 13 tiêu đề trang trường và 10 tin CTSV mới nhất. Lưu 23 mục, 13 quan trọng, nhập lại vẫn 23. Chưa bao phủ kho lưu trữ hoặc toàn bộ tệp đính kèm. |
| Moodle | Kiểm thử bằng dữ liệu mẫu. Trang và lịch xuất chỉ có thể chứa một phần môn. App giữ hạn tương lai khi thiếu trong lần quét sau, nên có thể còn bài đã hủy. |
| FIT | Trang tin công khai và Moodle Khoa có trạng thái riêng. App thử trang tin rồi trang chủ FIT. Khi kiểm tra trực tiếp, trang FIT trả 503 hoặc không kết nối được. Đã thử Moodle Khoa với lịch và thông báo mô phỏng. Chưa xác minh tài khoản thật. |
| Outlook | Quét tối đa 16 lượt mỗi mục, thử mục Khác nếu nhận diện được. Có thể thiếu thư sâu, thư trong thư mục khác, tệp đính kèm và nội dung ngoài bản xem trước. |
| Portal | Tự tìm liên kết học vụ cùng nguồn, đọc bảng, cảnh báo khi không nhận diện đủ mục. Có thể không đọc được điều hướng chỉ dùng nút, bộ lọc học kỳ hoặc bảng phân trang. Các mục cũ giữ lại có thể đã bị trường hủy. |
| Facebook | Cuộn một phần bảng tin từng nhóm đã chọn, lọc thông báo. Thứ tự do Facebook quyết định, bài ẩn, nội dung bị cắt hoặc bài bị bộ lọc nhận nhầm có thể bị sót. |
| Hộp tin và lịch | Hộp tin lấy 150 mục mới nhất cùng tất cả mục đã ghim và chưa đọc. Bấm Xem thêm để đọc tiếp. Lịch truy vấn theo ngày. Thanh đầu lịch xếp hạn, lịch thi và sự kiện quan trọng trong 72 giờ, học phí trong 14 ngày. Đọc tin không có nghĩa đã nộp bài. |

App kiểm tra hạn đã lưu mỗi phút và khi khởi động, nhắc một lần trong 24 giờ trước hạn. Đóng cửa sổ vẫn chạy ở khay, thoát hẳn hoặc tắt máy sẽ dừng nhắc. Giờ yên lặng chỉ tắt thông báo. Đồng bộ chạy khi khởi động, khi máy thức dậy, sau đăng nhập và theo chu kỳ. Nguồn lỗi được thử lại sau 2 phút. Nếu vẫn lỗi, app có thể nhắc kiểm tra Cài đặt, tối đa một lần mỗi 6 giờ. Nếu hạn qua trong thời gian này sẽ không nhắc bù. Hệ điều hành cũng có thể chặn thông báo.

## Hiệu năng và Rust

Đo bằng Electron trên Windows, mỗi lượt chờ 3 giây rồi lấy 12 mẫu cách nhau 5 giây, ba tiến trình, không có cửa sổ chính. Dùng SQLite trong bộ nhớ, bộ hẹn giờ và cầu nối cục bộ. Không có khay hệ thống thật trong phép đo, không đăng nhập và chưa đến chu kỳ tải mạng.

| Trung vị xấp xỉ | Trước khi trì hoãn nạp thư viện | Sau |
|---|---:|---:|
| Bộ nhớ riêng cộng theo tiến trình | 203 MiB | 163 MiB |
| Tổng working set, có thể đếm trùng trang chia sẻ | 246 MiB | 215 MiB |
| CPU theo Electron | dưới 0,01% | dưới 0,01% |

Nạp bộ đọc PDF, Word, Excel và MCP khi cần giúp giảm khoảng 40 MiB lúc chờ. Chưa đo sau khi đã mở các thư viện này hoặc khi Outlook và Moodle mở cửa sổ ẩn. Chưa có phép đo pin, tải dài hạn hay bản Rust đối chứng.

**Khuyến nghị** Giữ Electron cho phiên bản hiện tại. Viết lại phần xử lý bằng Rust mà vẫn giữ Electron không loại bỏ các tiến trình Chromium. Nếu cần giảm thêm RAM, thử tiến trình Rust độc lập chỉ làm lịch nhắc và lưu trữ, mở giao diện khi cần. So sánh trên cùng máy với bản đóng gói, cùng dữ liệu, ít nhất một chu kỳ đồng bộ thật, đo cả đỉnh RAM, khôi phục sau sleep, đăng nhập và độ trễ thông báo trước khi chọn kiến trúc.

## Cách kiểm tra lại

```powershell
npm run typecheck
npm test
npm run build
npm run smoke:hidden -- --profile-idle
node scripts/test-background.mjs
$env:USTODATE_LIVE_WEB='1'
npm test -- portal-and-web-parsers
Remove-Item Env:USTODATE_LIVE_WEB
```

Bài thử Electron dùng hồ sơ tạm và dữ liệu mô phỏng cho bốn nguồn. Kiểm tra Portal nhập 3 bảng và học phí, giữ lịch thi khi hết phiên, Outlook đọc 32 thư chính và 1 thư Khác, Facebook lọc trùng, FIT Moodle nhận hạn và thông báo. Xác nhận không hiện cửa sổ và không còn cửa sổ sau lượt thử. Không dùng tài khoản thật trong bài này.

Trước khi phát hành rộng, đối chiếu một tuần thông báo gốc với dữ liệu trong app cho sinh viên có và không có Moodle Khoa. Ghi riêng tin thiếu, sai giờ, nhắc trùng và báo sai. Thử lần đầu kết nối không cần trợ giúp, đổi phòng, mất mạng, hết phiên, ngủ máy và bật lại. Kiểm tra bản cài, nâng cấp giữ dữ liệu, khôi phục sao lưu và quyền nhận thông báo Windows. Hiện JSON chỉ là bản xuất dữ liệu, chưa có luồng phục hồi trong giao diện.

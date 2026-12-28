# New Task Packages (Phân công cho nhóm 4 thành viên)

Tất cả phần **miễn phí có thể dựng trực tiếp trong repo** đã được hoàn thiện sẵn:
- Cấu hình đóng gói bộ cài đa nền tảng bằng `electron-builder` ([electron-builder.yml](./electron-builder.yml)): Windows `.exe` (NSIS installer + bản Portable), macOS `.dmg`, Linux `.AppImage` / `.deb`.
- Script tự sinh icon đa kích thước miễn phí (`resources/icon.ico`, `resources/icon.png` và `extension/icons/icon*.png`) tại [scripts/build-extension.mjs](./scripts/build-extension.mjs) và đóng gói tiện ích thành `dist/ustodate-extension.zip` tại [scripts/pack-extension.mjs](./scripts/pack-extension.mjs).
- Tự xử lý đường dẫn tài nguyên khi app đã đóng gói (`process.resourcesPath` trong [FitMoodleMcpAdapter.ts](./src/main/connectors/FitMoodleMcpAdapter.ts) & [src/main/index.ts](./src/main/index.ts)) và tự chạy ngầm trên Windows/macOS ([TrayController.ts](./src/main/lifecycle/TrayController.ts)).
- Quy trình GitHub Actions **miễn phí** ([.github/workflows/ci.yml](./.github/workflows/ci.yml) kiểm thử tự động & [.github/workflows/release.yml](./.github/workflows/release.yml) tự build `.exe` / `.dmg` / `.AppImage` / `.deb` + `ustodate-extension.zip` đẩy lên GitHub Releases mỗi khi gắn tag `v*`).
- Chính sách quyền riêng tư song ngữ sẵn sàng xuất bản tại [docs/PRIVACY_POLICY.md](./docs/PRIVACY_POLICY.md).

*(Lưu ý: Trong lịch sử chat/repo chưa có tên và bảng phân công cụ thể của 4 thành viên, nên bên dưới chia sẵn thành **4 gói việc thực tế còn lại** — mỗi thành viên nhận 1 gói và điền tên vào ô phụ trách.)*

---

## Bảng phân công 4 gói việc cho 4 thành viên

| Gói việc | Thành viên nhận | Việc cần làm (0đ / thao tác thực tế) | File / Lệnh liên quan |
| --- | --- | --- | --- |
| **TP-01** | **Thành viên 1** *(Điền tên)* | Đẩy GitHub Releases & kiểm thử cài đặt bộ cài trên máy sạch (`.exe` / `.dmg` / `.AppImage`) | `.github/workflows/release.yml`, `npm run dist:win` |
| **TP-02** | **Thành viên 2** *(Điền tên)* | Đẩy Extension lên **Microsoft Edge Add-ons (0đ)** & bật GitHub Pages cho Privacy Policy | `npm run pack:extension`, `docs/PRIVACY_POLICY.md` |
| **TP-03** | **Thành viên 3** *(Điền tên)* | Kiểm thử tài khoản sinh viên thật thuộc nhiều khoa (Portal, Moodle Trường/Khoa, Outlook 2FA) | `src/main/connectors/` |
| **TP-04** | **Thành viên 4** *(Điền tên)* | Kiểm thử lọc tin Group Facebook thực tế & tổng hợp phản hồi / backlog v1.1 (Google Classroom) | `extension/`, `src/main/pipeline/FbPostClassifier.ts` |

---

## Chi tiết từng gói

### TP-01 — Phát hành bản cài đặt qua GitHub Releases & Kiểm thử trên máy trắng
- **Thành viên phụ trách:** Thành viên 1 *(quản lý repo GitHub & build release)*.
- **Việc cần làm:**
  1. Đẩy nhánh `master` lên GitHub và gắn tag phát hành (ví dụ `git tag v1.0.0; git push origin v1.0.0`) để `.github/workflows/release.yml` tự build miễn phí bộ cài Windows, macOS, Linux và upload lên trang **Releases**.
  2. Tải thử `USTODATE Setup 1.0.0.exe` (và bản `.dmg` nếu có thành viên dùng Mac) cài trên máy chưa cài Node.js để xác nhận: mở app bình thường, System Tray chạy đúng, nút **Đăng nhập FIT Moodle** gọi được MCP đi kèm, nút **Mở thư mục tiện ích** mở đúng thư mục `extension`.
- **Hoàn thành khi:** Có link GitHub Release v1.0.0 hoạt động và test mở thành công trên máy người dùng cuối.

### TP-02 — Đưa Tiện ích lên Microsoft Edge Add-ons (Miễn phí 0đ) & Xuất bản Privacy Policy
- **Thành viên phụ trách:** Thành viên 2 *(phụ trách tiện ích trình duyệt & tài liệu công khai)*.
- **Việc cần làm:**
  1. Chạy `npm run pack:extension` để lấy file `dist/ustodate-extension.zip` (hoặc lấy trực tiếp artifact từ GitHub Actions).
  2. Bật **GitHub Pages** (miễn phí) cho repo hoặc trỏ tới file `docs/PRIVACY_POLICY.md` để lấy URL công khai cho Chính sách quyền riêng tư.
  3. Đăng ký tài khoản **Microsoft Partner Center (Edge Add-ons — miễn phí 0đ)**, tải lên `dist/ustodate-extension.zip`, dán URL Privacy Policy và giải trình quyền chỉ gửi dữ liệu về `http://127.0.0.1:47821`.
  4. *(Tùy chọn)* Nếu nhóm có tài khoản Chrome Web Store (\$5) thì đẩy luôn file zip này để dùng chung trên Chrome.
- **Hoàn thành khi:** Tiện ích cài được trực tiếp từ Store mà không cần bật Developer Mode.

### TP-03 — Kiểm thử thực địa Portal, Moodle & Outlook 2FA trên tài khoản thật nhiều khoa
- **Thành viên phụ trách:** Thành viên 3 *(hoặc nhờ thêm bạn bè ở các khoa ngoài CNTT test chéo)*.
- **Việc cần làm:**
  1. Test đăng nhập **Moodle Trường (`courses.hcmus.edu.vn`)**, **Moodle Khoa CNTT** (nếu học CNTT), **Outlook 2FA (`@student.hcmus.edu.vn`)** và **Portal Sinh viên**.
  2. Đối chiếu: hạn nộp trên lịch có đúng giờ UTC+7 không; bảng TKB/Lịch thi/Bảng điểm của các khoa (Toán-Tin, Lý, Hóa, Sinh, Địa chất, Môi trường, Vật liệu, ĐTVT, CNTT) có đọc đủ cột hay lệch cột STT không.
  3. Nếu gặp trang Portal/Outlook bị thiếu cột hoặc chưa bắt được lịch, lưu lại đoạn HTML ẩn danh mở issue kèm ảnh chụp để fix ngay trong parser.
- **Hoàn thành khi:** Đã xác nhận chạy đúng trên tài khoản thật tối thiểu ở 2–3 khoa/hệ đào tạo khác nhau.

### TP-04 — Kiểm thử lọc thông báo Group Facebook thực tế & Backlog v1.1
- **Thành viên phụ trách:** Thành viên 4 *(tổng hợp phản hồi & đầu mối nâng cấp v1.1)*.
- **Việc cần làm:**
  1. Cài `extension/` lên trình duyệt thật, ghép nối mã với app và lướt qua các Group Facebook trường/khoa đang theo dõi (bao gồm bài CTSV/Đoàn-Hội đăng bằng tài khoản cá nhân và bài sinh viên hỏi đáp).
  2. Ghi nhận các mẫu bài bị lọc sót hoặc lọt nhầm bài hỏi đáp để tinh chỉnh từ khóa trong `FbPostClassifier.ts`.
  3. Tổng hợp đề xuất cho v1.1 từ sinh viên dùng thử (ví dụ: bổ sung connector **Google Classroom**, tự cập nhật selector Portal từ xa, hoặc liên hệ CLB/Phòng CNTT nếu muốn xin Microsoft Entra ID OAuth chính thức).
- **Hoàn thành khi:** Có danh sách case thực tế từ Group Facebook thật và chốt danh sách cải tiến cho phiên bản `v1.1`.

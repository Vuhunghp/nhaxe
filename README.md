# DocVault — Kho tài liệu công khai trên GitHub

Website tĩnh tiếng Việt, responsive, không cần máy chủ riêng. Người xem công khai có thể tìm, lọc, chia sẻ và tải xuống. Một tài khoản GitHub quản trị viên được xác định trong cấu hình có thể chọn/kéo thả nhiều tệp và tải lên trực tiếp từ giao diện.

## 1. Tạo repository và triển khai

1. Đăng nhập GitHub, chọn **New repository**, đặt tên (ví dụ: `docvault`), chọn **Public**. Tạo repository thuộc tài khoản cá nhân của người quản trị, không cấp quyền ghi cho người khác.
2. Giải nén bộ mã nguồn. Chỉnh `config.json` (ví dụ giả định, thay bằng thông tin thực tế):

   ```json
   {
     "title": "Kho tài liệu",
     "owner": "ten-github-cua-ban",
     "repository": "docvault",
     "branch": "main",
     "admin": "ten-github-cua-ban"
   }
   ```

3. Đưa **nội dung bên trong thư mục DocVault** vào thư mục gốc của repository (giữ cả tệp ẩn `.nojekyll`, thư mục `assets`, `data`). Có thể dùng Git:

   ```bash
   cd DocVault
   git init -b main
   git add .
   git commit -m "Initial DocVault"
   git remote add origin https://github.com/TEN_GITHUB/docvault.git
   git push -u origin main
   ```

   Nếu repository đã có commit (README...), hãy clone repository rồi chép nội dung vào bản clone thay vì khởi tạo lịch sử Git mới.

4. Repository → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: main → / (root) → Save**.
5. Đợi GitHub Pages thông báo thành công. Địa chỉ thông thường: `https://TEN_GITHUB.github.io/docvault/`. Kiểm tra bằng trình duyệt ẩn danh.

Tài liệu chính thức: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 2. Cấp quyền cho một quản trị viên

- Vào https://github.com/settings/personal-access-tokens/new trong tài khoản được ghi tại `admin`.
- Tạo **Fine-grained personal access token**, thời hạn ngắn phù hợp; Resource owner là chủ repo; Repository access: Only select repositories → chọn riêng repository DocVault.
- Repository permissions: **Contents: Read and write**; Metadata: Read (thường được đặt tự động).
- Không cấp thêm quyền nếu không cần. Giữ token bí mật, không đưa vào config, commit, ảnh chụp hoặc chat.
- Vào website đã triển khai, chọn **Quản trị viên**, nhập token; hệ thống xác minh danh tính qua GitHub API và kiểm tra repo public, quyền push.
- Chọn **Tải lên**, thêm nhiều file, kiểm tra danh sách rồi tải lên GitHub. Token chỉ giữ trong bộ nhớ phiên, mất khi đăng xuất hoặc tải lại trang; không dùng localStorage, cookie hay database.

GitHub là lớp kiểm soát quyền thực sự. Kiểm tra admin ở giao diện không thay thế quyền GitHub: chỉ cấp quyền ghi repository cho đúng một người và không chia sẻ token. Một cộng tác viên được cấp quyền ghi ở GitHub có thể sửa repository ngoài website. Rule bảo vệ main nếu có phải cho phép tài khoản quản trị cập nhật nhánh mà không force push.

## 3. Cách vận hành

- Danh mục công khai: `data/index.json`; dữ liệu thực: `data/files/<uuid>.<ext>`.
- Mỗi lượt tải tạo blob cho từng file rồi tạo một Git tree, commit và cập nhật nhánh bằng non-force ref update. File và danh mục được xuất bản cùng một commit. Tên gốc được bảo toàn trong danh mục; UUID ngăn ghi đè trùng tên.
- Link chia sẻ dùng `?file=<uuid>`, mở đúng hộp tài liệu. Link tệp GitHub raw cũng được cung cấp. Nút tải xuống lấy byte rồi lưu với tên gốc; nếu Pages chưa cập nhật, thử lấy trực tiếp từ GitHub raw.
- Website hoạt động công khai không cần token đọc; dữ liệu và trang được xuất bản trên GitHub Pages sau khi push. Việc xuất bản có thể mất vài phút; nếu chia sẻ một tài liệu vừa tải lên, người nhận có thể cần đợi Pages cập nhật.
- Nếu mất mạng hoặc tranh chấp commit, ứng dụng báo lỗi; kiểm tra lịch sử commit trước khi tải lại để tránh tạo bản trùng.
- Giới hạn do ứng dụng đặt để giảm rủi ro quá tải: **20 tệp/lần, 20 MiB/tệp, tổng 50 MiB/lần**. Cho phép PDF, Office, TXT, CSV, hình ảnh phổ biến, ZIP/RAR/7Z, MP3/WAV/MP4/MOV. Không nhận HTML, JS, SVG và tệp thực thi. Nhà quản trị phải kiểm tra nội dung và mã độc trước khi tải lên.
- Website và thư mục dữ liệu đều công khai. Không dùng cho thông tin nhạy cảm, bí mật, dữ liệu cá nhân không có quyền công bố. Xóa tệp khỏi nhánh chưa xóa lịch sử Git; một bản đã công khai có thể vẫn tồn tại bên ngoài. GitHub Pages/repository có giới hạn kích thước, dung lượng và lưu lượng riêng; đây là giải pháp cho thư viện vừa và nhỏ. Thư viện cực lớn nên chuyển sang kho object storage.
- Phiên bản này không tự động xóa/đổi tên tài liệu và không quét virus; người quản trị có thể thực hiện chỉnh sửa Git có kiểm soát (cập nhật cả file và danh mục trong cùng commit).

## 4. Chạy thử trên máy

Không cần cài Node để chạy website:

```bash
python -m http.server 8000
```

Mở http://localhost:8000. Danh mục ban đầu rỗng, không chứa dữ liệu giả. Chức năng quản trị chỉ hoạt động sau khi điền thông tin repo và có token hợp lệ.

## 5. Kiểm thử

- `node --check assets/app.js`
- `node tests/core.cjs` (Node 18+, không cần dependency).
- Kiểm thử giao diện và luồng GitHub giả lập (tùy chọn): `npm install --no-save playwright`, `npx playwright install chromium`, `node tests/smoke.cjs`. Có thể đặt biến môi trường `CHROMIUM_PATH` để dùng Chromium có sẵn. Không có token xác thực thật trong test.
- Sau triển khai cần kiểm thử thực tế trên repository: vào link ẩn danh, từ chối token tài khoản khác, tải 2 file nhỏ, kiểm tra commit, chờ Pages rồi thử chia sẻ/tải xuống từ cửa sổ ẩn danh.

## Cấu trúc

```
DocVault/
  index.html
  config.json
  .nojekyll
  assets/  style.css, app.js
  data/    index.json, files/
  tests/   core.cjs, smoke.cjs
  README.md
```

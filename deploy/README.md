# Triển khai easyupenglish.edu.vn

Máy chủ chạy ứng dụng Python bằng tài khoản hệ thống `centeredu`; Nginx nhận HTTP/HTTPS và chuyển tiếp vào `127.0.0.1:8000`. Chỉ kích hoạt sau khi nhánh phát hành đạt kiểm thử và được đưa vào `main`.

## Thư mục và cấu hình

- Mã: `/srv/center-edu/releases/<commit>`; `current` là symlink tới bản đang chạy.
- Dữ liệu: `/var/lib/center-edu/center-edu.sqlite3`, quyền của `centeredu`.
- Môi trường: `/etc/center-edu/center-edu.env`, quyền `0640`, sở hữu `root:centeredu`. Cần `CENTER_EDU_PRODUCTION=1`, `CENTER_EDU_COOKIE_SECURE=1` và `CENTER_EDU_ADMIN_PASSWORD_FILE=/etc/center-edu/admin-password` khi khởi tạo database mới.
- Mật khẩu admin: file riêng `/etc/center-edu/admin-password`, quyền `0640`, sở hữu `root:centeredu`. Không đưa file này hoặc database vào Git.

## Thứ tự phát hành

1. Xác nhận `main` chứa đúng commit đã kiểm thử; tạo release ở `/srv/center-edu/releases/<commit>` rồi cập nhật symlink `current`.
2. Cài unit trong `deploy/center-edu.service`; tạo database mới ở `/var/lib/center-edu` bằng lần khởi động đầu. Kiểm tra chỉ có admin và không có dữ liệu nghiệp vụ.
3. Cài cấu hình `deploy/nginx-easyupenglish.conf`, kiểm tra `nginx -t`, thử bằng `curl` với header `Host` trước khi đổi DNS.
4. Đổi bản ghi A của tên miền gốc sang IP máy chủ. Khi DNS đã phân giải đúng, cấp chứng chỉ bằng Certbot với Nginx và bật chuyển hướng HTTPS.
5. Kiểm tra đăng nhập, tạo/sửa/xóa trên dữ liệu thử riêng, tải lại trang, các báo cáo chính, quyền truy cập và log ứng dụng. Dọn các bản ghi thử được tạo trong database phát hành trước khi bàn giao.

## Quay lui

Trước mỗi lần cập nhật, dùng SQLite backup API để sao lưu database vào thư mục ngoài Git và giữ symlink release trước đó. Nếu smoke test thất bại, đưa `current` về bản trước và khởi động lại dịch vụ. Không khôi phục database cũ lên bản mới khi chưa kiểm tra tương thích schema; giữ nguyên bản sao lưu để phục hồi có kiểm soát.

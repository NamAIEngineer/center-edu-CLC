# Triển khai easyupenglish.edu.vn

Máy chủ chạy ứng dụng Python bằng tài khoản hệ thống `centeredu`; Nginx nhận HTTP/HTTPS và chuyển tiếp vào `127.0.0.1:8000`. Chỉ kích hoạt sau khi nhánh phát hành đạt kiểm thử và được đưa vào `main`.

## Thư mục và cấu hình

- Mã: `/srv/center-edu/releases/<commit>`; `current` là symlink tới bản đang chạy.
- Dữ liệu: `CENTER_EDU_DB` trong `/etc/center-edu/center-edu.env`; mặc định
  `/var/lib/center-edu/center-edu.sqlite3`, quyền của `centeredu`. Khi cấp một
  database sạch, trỏ biến này tới đường dẫn mới và giữ nguyên database cũ để
  quay lui hoặc đối soát.
- Môi trường: `/etc/center-edu/center-edu.env`, quyền `0640`, sở hữu `root:centeredu`. Cần `CENTER_EDU_PRODUCTION=1`, `CENTER_EDU_COOKIE_SECURE=1` và `CENTER_EDU_ADMIN_PASSWORD_FILE=/etc/center-edu/admin-password` khi khởi tạo database mới.
- Mật khẩu admin: file riêng `/etc/center-edu/admin-password`, quyền `0640`, sở hữu `root:centeredu`. Không đưa file này hoặc database vào Git.

## Thứ tự phát hành

1. Xác nhận `main` chứa đúng commit đã kiểm thử; tạo release ở `/srv/center-edu/releases/<commit>` rồi cập nhật symlink `current`.
2. Cài unit trong `deploy/center-edu.service`; đặt `CENTER_EDU_DB` trong env file. Với database phát hành mới, dùng đường dẫn mới ở `/var/lib/center-edu` để lần khởi động đầu tạo tài khoản admin; giữ nguyên database hiện tại. Kiểm tra database mới chỉ có admin và không có dữ liệu nghiệp vụ.
3. Cài cấu hình `deploy/nginx-easyupenglish.conf`, kiểm tra `nginx -t`, thử bằng `curl` với header `Host` trước khi đổi DNS.
4. Đổi bản ghi A của tên miền gốc sang IP máy chủ. Khi DNS đã phân giải đúng, cấp chứng chỉ bằng Certbot với Nginx và bật chuyển hướng HTTPS.
5. Kiểm tra đăng nhập, tạo/sửa/xóa trên dữ liệu thử riêng, tải lại trang, các báo cáo chính, quyền truy cập và log ứng dụng. Dọn các bản ghi thử được tạo trong database phát hành trước khi bàn giao.

## Quay lui

Trước mỗi lần cập nhật, dùng SQLite backup API để sao lưu database vào thư mục ngoài Git và giữ symlink release trước đó. Nếu smoke test thất bại, đưa `current` về bản trước và khởi động lại dịch vụ. Không khôi phục database cũ lên bản mới khi chưa kiểm tra tương thích schema; giữ nguyên bản sao lưu để phục hồi có kiểm soát.

## Sao lưu tự động

Cài timer `deploy/center-edu-backup.service` + `deploy/center-edu-backup.timer`
để tự chạy `ops/backup-rotate.sh` hằng ngày (gzip, giữ `CENTER_EDU_BACKUP_KEEP`
bản gần nhất, mặc định 14). Chi tiết cài đặt và biến môi trường mẫu nằm ở
`ops/backup.example.env` và mục "Scheduled backup" trong `ops/runbook.md`.
Thư mục sao lưu phải nằm ngoài Git và ngoài `/srv/center-edu`, quyền chỉ
`centeredu` đọc/viết được.

## Danh sách kiểm tra trước khi mở cho khách thật

- Mật khẩu admin: không dùng `CENTER_EDU_DEMO_PASSWORD` mẫu
  (`replace-before-first-start`). Khởi tạo database mới bằng
  `CENTER_EDU_PRODUCTION=1` cùng `CENTER_EDU_ADMIN_PASSWORD_FILE` (hoặc
  `CENTER_EDU_ADMIN_PASSWORD`) trỏ tới một secret thật, theo mục "Production
  bootstrap" trong `ops/runbook.md`.
- Tự khởi động lại: `systemctl enable --now center-edu.service` để service
  tự chạy lại khi tiến trình crash (`Restart=on-failure`) và khi máy chủ
  reboot (`WantedBy=multi-user.target`). Xác nhận bằng
  `systemctl is-enabled center-edu.service`.
- Sao lưu tự động đã được cài và timer đã chạy thử ít nhất một lần thành công
  (xem mục "Sao lưu tự động" trên).
- `CENTER_EDU_COOKIE_SECURE=1` chỉ khi Nginx/Certbot đã phát HTTPS thật;
  `CENTER_EDU_ACCESS_LOG=0` trừ khi log đang được rà soát có kiểm soát.
- Nginx: đã chạy `nginx -t` sau khi cài `deploy/nginx-easyupenglish.conf` (hoặc
  bản tổng quát `deploy/nginx-center-edu.example.conf` cho tên miền khác) và
  đã bật chuyển hướng HTTPS bằng Certbot trước khi đổi DNS công khai.

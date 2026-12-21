# Luồng tạo và quản lý lớp — 2026-12-21

## Kết quả

- Luồng trình duyệt local: `PASS` trên database SQLite tạm do test tự tạo; test tự đóng server và xóa thư mục database trong `finally`.
- Tạo lớp, ghi danh học viên, mở danh sách lớp, lưu hai buổi học hằng tuần, sửa lớp và lịch, dời buổi, hủy buổi, thay buổi: `PASS`.
- Console browser: không có lỗi trong lần chạy đạt.
- Demo: bước lớp → lịch → học viên đã được thao tác qua UI với một lớp QA riêng; lớp QA đã được xóa và kiểm tra vắng mặt khỏi danh sách.
- Toàn bộ parity sản phẩm chưa được xác nhận. Ảnh demo cho thấy lịch trình được trình bày thành bảng có cột giáo viên; local hiện dùng hai thẻ lịch cố định và giáo viên của lớp. Đây là khác biệt giao diện và cần xác nhận nếu lớp cần giáo viên khác nhau theo từng buổi.

## Sửa lỗi

Sau khi lưu thao tác dời, hủy hoặc thay buổi, luồng phát `popstate` để tải lại danh sách lớp. Trước thay đổi, lần tải lại làm đóng chi tiết lớp, khiến người dùng mất ngay khu vực thao tác tiếp theo. Chi tiết lớp nay được giữ mở trong trạng thái lịch sử của trang và được mở lại sau khi bảng tải xong. Khi người dùng chủ động đóng chi tiết, trạng thái được xóa.

Browser test cũng chờ panel lịch thực sự tải xong trước khi thao tác tiếp; trước đó, các lượt kiểm tra tiếp theo có thể chạy trước khi yêu cầu mở chi tiết hoàn tất.

## Bằng chứng

- `01-schedule-two-weekly-days.png` — hai ngày học trong tuần có chọn ngày, giờ và phòng.
- `02-class-list-after-save.png` — lớp đã lưu và số học viên.
- `03-class-roster-after-save.png` — học viên đã ghi danh, trạng thái và lịch học.
- `04-edit-class-and-schedule.png` — form sửa lớp có hai buổi lịch.
- `05-session-after-reschedule.png` — lịch sử giữ buổi cũ đã hủy và buổi mới đã lên lịch.
- `06-session-after-cancel.png` — buổi đã hủy, còn hành động thay thế.
- `07-session-after-replacement.png` — buổi thay thế đã lưu, lớp vẫn mở phần lịch.

Ảnh local dùng dữ liệu giả lập. Ảnh demo không được đưa vào repository vì có tên nhân viên của trung tâm.

## Kiểm thử

```text
node --check static/modules/training_routes.js — PASS
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-class-audit-20261221-fixed node tests/browser/customer-feedback-class-flow.mjs — PASS
python3 test_all.py — 447/447 PASS (110 root, 309 tests/, 28 modules/tests/)
```

Test browser bao gồm tạo lớp, ghi danh học viên, hai ngày học mỗi tuần, kiểm tra lỗi trùng mã và lỗi tải danh mục, sửa lịch lớp, giữ panel qua CRUD buổi, lưu lịch sử dời/hủy/thay, cùng kiểm tra console sạch. Database của test được tạo dưới `/tmp`; test tự dọn sau khi chạy.

## Git và triển khai

- Commit `ef94fe9` đã được đẩy lên `main`.
- Public `/modules/training_routes.js` trả HTTP 200 nhưng SHA-256 live là `5d1ed4248082e194efd8004aac7680d69dc3e36770ef55231e9d2ab1d763f7c5`, khác SHA-256 local `f71731ac0d85de7ba99115b838c8be56b57c9584da59f51aadb3d096bb4ffdbd`. Vì vậy bản sửa chưa chạy trên production.
- Kiểm tra SSH không dùng credential qua `BatchMode` bị từ chối `Permission denied (publickey,password)`. ORCA không còn cửa sổ Terminal đang chạy; trình duyệt đang mở tab khác. Chưa có phiên shell VPS đã xác thực để chuyển release.
- Không thay đổi production database hoặc dữ liệu lớp trên demo trong phần sửa này.

EasyUp brand/invoice là lát cắt đã triển khai trước đó; xem [báo cáo cấu hình thương hiệu](../easyup-branding-20261221/report.md). Teacher/parent app parity vẫn chưa xác minh vì tài khoản demo tương ứng bị từ chối đăng nhập trong lần thử đã ghi nhận.

## Rerun on the current release branch — 2026-12-22

The class workflow was rerun on the clean worktree based on the current release branch after the mobile attendance fix was pushed:

```sh
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-class-audit-20261222-resume \
node tests/browser/customer-feedback-class-flow.mjs
```

Result: **PASS** — class create, learner roster, two weekly sessions, schedule edit, syllabus, session reschedule/cancel/replacement history, clean browser console. The browser test used a disposable SQLite database and removed it after the run. The fresh screenshots retain synthetic QA records only:

- [`08-weekly-schedule.png`](rerun-20261222/08-weekly-schedule.png)
- [`09-class-list-after-save.png`](rerun-20261222/09-class-list-after-save.png)
- [`10-roster-after-save.png`](rerun-20261222/10-roster-after-save.png)
- [`11-class-edit-mobile.png`](rerun-20261222/11-class-edit-mobile.png)
- [`12-replacement-history.png`](rerun-20261222/12-replacement-history.png)

The fresh rerun confirms the local class flow only. It does not change the recorded demo parity limits or show that this code is live in production.

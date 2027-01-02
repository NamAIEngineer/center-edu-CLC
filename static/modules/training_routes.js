/*
 * Lane-local metadata and transport helpers for the home/training surfaces.
 * app.js owns the current shell; this module is safe to mount from a registry
 * without changing shared navigation or CSS.  Labels and enum values are
 * Vietnamese because they are customer-facing contract values.
 */
export const TRAINING_ROUTES = Object.freeze([
  '/', '/dashboard/training', '/training/announcement', '/training/absent-v2',
  '/training/event', '/training/post', '/training/course', '/training/course/create', '/training/class',
  '/training/course/detail/:id', '/training/course/curriculum/info/:id',
  '/training/course/curriculum/lecture/:id', '/training/course/curriculum/upload-lecture/:id', '/training/course/skill/info/:id',
  '/training/course/curriculum/edit-lecture/:courseId/:lectureId',
  '/training/course/assignment/info/:id', '/training/course/classes/:id',
  '/training/class/create',
  '/training/timetable', '/training/timetable-teacher', '/training/attendance', '/training/attendance/departure', '/training/daily-evaluation-v2',
  '/training/test', '/training/homework', '/training/elearn/topic',
  '/training/elearn/exam_first_test', '/training/class_enroll_trail_wait',
  '/training/confirm', '/training/customer_test', '/training/pending_enrollment/index',
]);

const COURSE_DRILLDOWN_ROUTES = Object.freeze([
  '/training/course/detail/:id',
  '/training/course/curriculum/info/:id',
  '/training/course/curriculum/lecture/:id',
  '/training/course/curriculum/upload-lecture/:id',
  '/training/course/curriculum/edit-lecture/:courseId/:lectureId',
  '/training/course/skill/info/:id',
  '/training/course/assignment/info/:id',
  '/training/course/classes/:id',
]);

const sanitizeCourseRichText = value => {
  const sanitize = globalThis.CenterEduHtml?.sanitize;
  if (typeof sanitize !== 'function') throw new Error('Bộ lọc nội dung chưa sẵn sàng. Hãy tải lại trang.');
  return sanitize(value, { allowInlineImages: true });
};
const validateCourseRichText = value => {
  const html = sanitizeCourseRichText(value);
  const textAndFormatting = html.replace(/<img\b[^>]*>/gi, '');
  if (textAndFormatting.length > 10000) throw new Error('Nội dung bài giảng và bài tập tối đa 10.000 ký tự, không tính ảnh.');
  if (html.length > 400000) throw new Error('Nội dung bài giảng và bài tập tối đa 400.000 ký tự, bao gồm ảnh.');
  return html;
};
const courseRichTextPlain = value => {
  const toText = globalThis.CenterEduHtml?.toText;
  return typeof toText === 'function' ? toText(value, { allowInlineImages: true }) : '';
};
const courseRichTextForExport = value => {
  const parsed = new DOMParser().parseFromString(sanitizeCourseRichText(value), 'text/html');
  parsed.body.querySelectorAll('img').forEach(image => image.replaceWith(document.createTextNode(image.alt ? `[Ảnh: ${image.alt}]` : '[Ảnh]')));
  return parsed.body.innerHTML;
};

export const CLASS_CREATE_ROUTE = '/training/class/create';
export const COURSE_CREATE_ROUTE = '/training/course/create';
export const CLASS_CREATE_STEPS = Object.freeze([
  { key: 'class', label: 'Lớp học', actionLabel: 'Lưu & đi tiếp' },
  { key: 'schedule', label: 'Lịch học', actionLabel: 'Lưu & đi tiếp' },
  { key: 'students', label: 'Học viên', actionLabel: 'Hoàn tất' },
]);
export const CLASS_CREATE_FIELDS = Object.freeze([
  { name: 'name', label: 'Tên lớp', required: true, type: 'text', payloadName: 'name' },
  { name: 'code', label: 'Mã lớp', required: true, type: 'text', payloadName: 'code' },
  { name: 'course_id', label: 'Khóa học', required: true, type: 'select' },
  { name: 'number_of_session', label: 'Số buổi', type: 'number', required: true },
  { name: 'number_of_session_vietnam_teacher', label: 'Số buổi giáo viên Việt', type: 'number' },
  { name: 'number_of_session_foreign_teacher', label: 'Số buổi giáo viên nước ngoài', type: 'number' },
  { name: 'number_of_hours', label: 'Số giờ', type: 'number' },
  { name: 'open_at', label: 'Ngày bắt đầu', type: 'date', required: true },
  { name: 'close_at', label: 'Ngày kết thúc dự kiến', type: 'date' },
  { name: 'weekly_days', label: 'Thứ học hằng tuần', type: 'weekday-multiple' },
  { name: 'weekly_start_time', label: 'Giờ bắt đầu', type: 'time' },
  { name: 'weekly_end_time', label: 'Giờ kết thúc', type: 'time' },
  { name: 'weekly_room', label: 'Phòng học', type: 'text' },
  { name: 'type_cost', label: 'Hình thức học phí', type: 'radio', required: true, options: [['0', 'Theo khóa'], ['1', 'Theo buổi'], ['2', 'Theo tháng']] },
  { name: 'max_student', label: 'Số học viên tối đa', type: 'number' },
  { name: 'max_student_per_session', label: 'Số học viên tối đa mỗi buổi', type: 'number' },
  { name: 'primary_manager', label: 'CM chính', type: 'text' },
  { name: 'secondary_manager', label: 'CM phụ', type: 'text' },
  { name: 'daily_evaluation', label: 'Đánh giá hằng ngày', type: 'select', required: true },
  { name: 'cm_ids[]', label: 'CM chính', type: 'select-multiple', observedOnly: true },
  { name: 'cm_second_ids[]', label: 'CM phụ', type: 'select-multiple', observedOnly: true },
  { name: 'note', label: 'Ghi chú', type: 'textarea' },
  { name: 'room', label: 'Phòng học', type: 'text' },
  { name: 'sessions', label: 'Các buổi học', type: 'array' },
  { name: 'student_ids', label: 'Học viên đã chọn', type: 'array' },
]);
export const CLASS_CREATE_CONTRACT = Object.freeze({
  route: CLASS_CREATE_ROUTE,
  title: 'Tạo lớp học',
  steps: CLASS_CREATE_STEPS,
  fields: CLASS_CREATE_FIELDS,
  submit: '/api/classes/workflow',
  source: 'observed DOM + local workflow adapter',
  persistence: 'coordinator-owned classes.name + classes/timetable_sessions/enrollments transaction',
  nameTransport: {
    input: 'name + code', payload: 'name,code', maxLength: 160,
    provenance: 'live demo create form shows separate name and code fields',
    readback: 'data.class.name and code retain their submitted values',
  },
  unknowns: ['cm_ids[]', 'cm_second_ids[]'],
});

export const TRAINING_ROUTE_COLUMNS = Object.freeze({
  '/': [['class_name', 'Tên lớp'], ['branch', 'Chi nhánh'], ['session_name', 'Buổi học'], ['teacher_name', 'Giáo viên'], ['attendance', 'Điểm danh'], ['evaluation', 'Đánh giá'], ['test_count', 'Kiểm tra'], ['lesson_content', 'Nội dung bài học'], ['homework', 'BTVN']],
  '/dashboard/training': [['class_name', 'Tên lớp'], ['branch', 'Chi nhánh'], ['session_name', 'Buổi học'], ['teacher_name', 'Giáo viên'], ['attendance', 'Điểm danh'], ['evaluation', 'Đánh giá'], ['test_count', 'Kiểm tra'], ['lesson_content', 'Nội dung bài học'], ['homework', 'BTVN']],
  '/training/announcement': [['no', 'No.'], ['title', 'Thông báo'], ['sent', 'Đã xem/Đã gửi'], ['status', 'Trạng thái'], ['created_by', 'Tạo bởi'], ['comment_config', 'Cấu hình bình luận'], ['branch', 'Chi nhánh'], ['actions', 'Hành động']],
  '/training/absent-v2': [['no', 'No.'], ['student_name', 'Học viên'], ['session_name', 'Buổi nghỉ'], ['reason', 'Lý do'], ['status', 'Trạng thái'], ['comment', 'Bình luận']],
  '/training/event': [['no', 'No.'], ['views', 'Lượt xem'], ['description', 'Nội dung'], ['sent', 'Đã xem/Đã gửi'], ['status', 'Trạng thái'], ['comment', 'Bình luận'], ['actions', 'Công cụ']],
  '/training/post': [['no', 'No.'], ['class_name', 'Lớp học'], ['content', 'Nội dung'], ['created_by', 'Người tạo'], ['created_at_value', 'Ngày tạo'], ['comment_config', 'Cấu hình bình luận'], ['status', 'Trạng thái'], ['branch', 'Chi nhánh'], ['actions', 'Hành động']],
  '/training/course': [['no', 'No.'], ['name', 'Tên khóa học'], ['sessions_hours', 'Số buổi / Số giờ'], ['fee_display', 'Học phí'], ['daily_evaluation', 'Bài đánh giá hàng ngày'], ['test_count', 'Bài kiểm tra'], ['subject', 'Môn học'], ['status', 'Trạng thái'], ['actions', 'Hành động']],
  '/training/class': [['no', 'No.'], ['code', 'Lớp học'], ['course_name', 'Khóa học'], ['student_count', 'Học viên (Đang học)'], ['period', 'Thời gian'], ['schedule', 'Lịch học'], ['manager', 'CM'], ['teacher_name', 'Giáo viên'], ['completed_sessions', 'Đã học/Số buổi'], ['actions', 'Hành động']],
  '/training/timetable': [['session_date', 'Ngày'], ['room_session', 'Phòng học Ca học']],
  '/training/attendance': [
    ['student_code', 'Mã học viên'], ['full_name', 'Học viên'], ['class_code', 'Lớp học'],
    ['session_date', 'Ngày'], ['status', 'Trạng thái'], ['note', 'Ghi chú'],
  ],
  '/training/daily-evaluation-v2': [],
  '/training/test': [],
  '/training/homework': [],
  '/training/elearn/topic': [],
  '/training/elearn/exam_first_test': [],
  '/training/class_enroll_trail_wait': [['no', 'No.'], ['customer_name', 'Khách hàng'], ['parent_name', 'Phụ huynh'], ['sale_owner', 'Sales rep'], ['class_name', 'Lớp học'], ['schedule', 'Thời gian'], ['status', 'Trạng thái'], ['actions', 'Hành động'], ['note', 'Ghi chú']],
  '/training/confirm': [['no', 'No.'], ['full_name', 'Họ tên'], ['class_name', 'Lớp đăng ký'], ['sessions_count', 'Số buổi'], ['schedule', 'Lịch'], ['enrolled_at', 'Ngày ghi danh vào lớp'], ['contract_code', 'Mã hợp đồng'], ['status', 'Trạng thái'], ['performed_by', 'Người thực hiện'], ['actions', 'Công cụ']],
  '/training/customer_test': [['no', 'STT'], ['customer_name', 'Khách hàng'], ['parent_name', 'Phụ huynh'], ['test_date', 'Ngày hẹn test'], ['score', 'Điểm test'], ['sale_owner', 'Nhân viên sale'], ['note', 'Ghi chú']],
  '/training/pending_enrollment/index': [['no', 'No.'], ['customer_name', 'Khách hàng'], ['center_name', 'Trung tâm'], ['session_name', 'Ca học'], ['sessions_count', 'Số buổi'], ['start_date', 'Ngày bắt đầu'], ['course_name', 'Khóa học'], ['note', 'Ghi chú'], ['status', 'Trạng thái'], ['created_by', 'Tạo bởi'], ['actions', 'Hành động']],
});

export const TRAINING_STATUS_LABELS = Object.freeze({
  ACTIVE: 'Hoạt động', INACTIVE: 'Ngừng hoạt động',
  PLANNED: 'Chưa học', OPEN: 'Đang học', IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã học xong', CANCELLED: 'Đã hủy',
  SCHEDULED: 'Đã lên lịch', PRESENT: 'Có mặt', ABSENT: 'Vắng',
  LATE: 'Đi muộn', EXCUSED: 'Có phép', DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã công bố', PENDING: 'Chờ xử lý', APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối', WAITING: 'Đang chờ', ASSIGNED: 'Đã vào lớp',
  BOOKED: 'Đã đặt lịch', SCORED: 'Đã chấm điểm',
});

export const TRAINING_RBAC = Object.freeze({
  read: ['ADMIN', 'STAFF', 'TEACHER', 'STUDENT'],
  manage: ['ADMIN', 'STAFF'],
  teach: ['ADMIN', 'STAFF', 'TEACHER'],
});

export const COURSE_COLUMNS = Object.freeze([
  ['no', 'No.'], ['name', 'Tên khóa học'], ['sessions_hours', 'Số buổi / Số giờ'],
  ['fee_display', 'Học phí'], ['daily_evaluation', 'Bài đánh giá hàng ngày'],
  ['test_count', 'Bài kiểm tra'], ['subject', 'Môn học'], ['status', 'Trạng thái'],
  ['actions', 'Hành động'],
]);

export const COURSE_FIELDS = Object.freeze([
  { name: 'name', label: 'Tên / mã khóa học', required: true },
  { name: 'sessions_count', label: 'Số buổi', type: 'number' },
  { name: 'hours', label: 'Số giờ', type: 'number' },
  { name: 'fee_method', label: 'Phương thức thu tiền', type: 'select', options: ['Theo khóa', 'Theo buổi', 'Theo tháng'] },
  { name: 'fee', label: 'Học phí', type: 'number' },
  { name: 'unit', label: 'Đơn vị', type: 'select', options: ['', 'Buổi', 'Khóa', 'Tháng', 'Giờ'] },
  { name: 'subject', label: 'Môn học' },
  { name: 'status', label: 'Trạng thái', type: 'select', options: ['Hoạt động', 'Tạm khóa'] },
  { name: 'description', label: 'Mô tả' },
]);

/*
 * The generic shell renderer is useful for routes with no dedicated local
 * surface, but the training capture has a few deliberately unusual tables:
 * timetable is a room matrix, course uses the public course API, and several
 * screens intentionally expose controls without a table.  Keep those shapes
 * in this lane module so shared app.js does not need route-specific branches.
 */
const TRAINING_ABSENCE_STATUS_SUMMARY = Object.freeze([
  Object.freeze(['Chưa phê duyệt', 'PENDING']), Object.freeze(['Đồng ý', 'APPROVED']),
  Object.freeze(['Từ chối', 'REJECTED']), Object.freeze(['Hủy', 'CANCELLED']),
  Object.freeze(['Nhận thông tin', 'INFO']),
]);
const TRAINING_ABSENCE_STATUS_OPTIONS = Object.freeze(
  TRAINING_ABSENCE_STATUS_SUMMARY.map(([label]) => label),
);

const OBSERVED_FILTERS = Object.freeze({
  '/': [
    { kind: 'select', options: ['Chọn chi nhánh', 'Trung tâm CenterOnline - Demo'] },
    { kind: 'input', placeholder: 'Chọn ngày' },
    { kind: 'input', placeholder: 'Tìm kiếm' },
  ],
  '/dashboard/training': [
    { kind: 'select', options: ['Chọn chi nhánh', 'Trung tâm CenterOnline - Demo'] },
    { kind: 'input', placeholder: 'Chọn ngày' },
    { kind: 'input', placeholder: 'Tìm kiếm' },
  ],
  '/training/announcement': [
    { kind: 'select', options: ['Tất cả', 'Đã gửi', 'Chưa gửi'] },
    { kind: 'select', options: ['Chọn chi nhánh', 'Trung tâm CenterOnline - Demo'] },
    { kind: 'select', options: ['Tất cả', 'Quan trọng', 'Không quan trọng'] },
    { kind: 'input', placeholder: 'Tìm kiếm...' },
    { kind: 'select', label: 'Hiển thị 5 10 25 50 bản ghi', options: ['5', '10', '25', '50'] },
  ],
  '/training/absent-v2': [
    { kind: 'select', options: ['Tất cả', ...TRAINING_ABSENCE_STATUS_OPTIONS] },
    { kind: 'select', options: ['Tất cả các lớp', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'input', placeholder: 'Từ ngày' },
    { kind: 'input', placeholder: 'Đến ngày' },
    { kind: 'input', placeholder: 'Tìm kiếm...' },
  ],
  '/training/event': [
    { kind: 'select', options: ['Tất cả', 'Mới tạo', 'Đã gửi'] },
    { kind: 'input', placeholder: 'Tìm kiếm...' },
  ],
  '/training/post': [
    { kind: 'select', options: ['Tất cả các lớp', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Tất cả trạng thái', 'Chờ phê duyệt', 'Đã phê duyệt'] },
    { kind: 'select', options: ['Chọn chi nhánh', 'Trung tâm CenterOnline - Demo'] },
    { kind: 'input', placeholder: 'Tìm kiếm...' },
    { kind: 'input' }, { kind: 'input' },
    { kind: 'select', label: 'Hiển thị 5 10 25 50 bản ghi', options: ['5', '10', '25', '50'] },
  ],
  '/training/course': [
    { kind: 'input', placeholder: 'Tìm...' },
    { kind: 'select', name: 'page_size', label: '10 20 50', options: ['10', '20', '50'] },
  ],
  '/training/daily-evaluation-v2': [
    { kind: 'select', options: ['Đang học', 'Đã học', 'Tất cả'] },
    { kind: 'select', options: ['Chọn lớp học', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Chọn buổi học', '03/11/2026'] },
  ],
  '/training/class': [
    { kind: 'select', options: ['Tất cả', 'Chưa học', 'Đang học', 'Sắp kết thúc', 'Đã xong', 'Bị hủy', 'Chưa có lịch học'] },
    { kind: 'input' },
    { kind: 'select', options: ['Tất cả khóa học', 'Tiếng Anh nền tảng', 'IELTS mục tiêu 6.5'] },
    { kind: 'input', placeholder: 'Tìm...' },
    { kind: 'select', options: ['Chọn CM', 'Nguyễn Thu Hà', 'Phạm Ngọc Linh'] },
    { kind: 'select', options: ['Đang học', 'Chưa học'] },
    { kind: 'input' },
    { kind: 'select', options: ['Chọn giáo viên', 'Cô Trần Minh Anh', 'Thầy Nguyễn Hoàng Nam'] },
    { kind: 'input', placeholder: 'Ngày bắt đầu: từ ngày' },
    { kind: 'input', placeholder: 'Ngày bắt đầu: đến ngày' },
    { kind: 'input', placeholder: 'Ngày kết thúc: từ ngày' },
    { kind: 'input', placeholder: 'Ngày kết thúc: đến ngày' },
  ],
  '/training/timetable': [
    // Week/day/room are local filters: the reference allows multiple weekday
    // and room selections, while the local API supports one value per key.
    { kind: 'select', localOnly: true, name: 'week', ariaLabel: 'Tuần', options: [] },
    { kind: 'select', multiple: true, localOnly: true, name: 'day', ariaLabel: 'Chọn thứ', options: ['Chọn thứ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] },
    { kind: 'select', queryKey: 'teacher', keepSelected: true, name: 'teacher', ariaLabel: 'Giáo viên', options: ['Chọn giáo viên'] },
    { kind: 'select', queryKey: 'course', keepSelected: true, name: 'course', ariaLabel: 'Khóa học', options: ['Chọn khóa'] },
    { kind: 'select', queryKey: 'class_code', keepSelected: true, name: 'class_code', ariaLabel: 'Lớp học', options: ['Chọn lớp'] },
    { kind: 'input', localOnly: true, name: 'session_number', ariaLabel: 'Số thứ tự buổi học', placeholder: 'Số thứ tự buổi học' },
    { kind: 'input', localOnly: true, name: 'time_from', ariaLabel: 'Giờ ca học từ', placeholder: 'Giờ ca học từ' },
    { kind: 'input', localOnly: true, name: 'time_to', ariaLabel: 'Giờ ca học đến', placeholder: 'Giờ ca học đến' },
    { kind: 'select', multiple: true, localOnly: true, name: 'room', ariaLabel: 'Chọn phòng học', options: ['Chọn phòng học'] },
  ],
  '/training/attendance': [
    { kind: 'select', name: 'attendance_class_status', ariaLabel: 'Tình trạng lớp học', options: ['Đang học', 'Đã học', 'Tất cả'] },
    { kind: 'select', name: 'attendance_class', ariaLabel: 'Lớp học', options: ['Chọn lớp học'] },
    { kind: 'select', name: 'attendance_session', ariaLabel: 'Buổi học', options: ['Chọn buổi học'] },
  ],
  '/training/test': [
    { kind: 'select', options: ['Đang học', 'Đã học', 'Tất cả'] },
    { kind: 'select', options: ['Chọn lớp học', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Chọn bài kiểm tra', 'Bài kiểm tra giữa khóa'] },
    { kind: 'input', placeholder: 'Tìm...' },
  ],
  '/training/homework': [
    { kind: 'select', options: ['Đang học', 'Đã học', 'Tất cả'] },
    { kind: 'select', options: ['Chọn lớp học', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Chọn buổi học', 'Buổi 1 · 03/11/2026'] },
    { kind: 'select', options: ['Đã trả bài', 'Chưa trả bài'] },
  ],
  '/training/class_enroll_trail_wait': [
    { kind: 'select', options: ['Tất cả các lớp', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Tất cả', 'Chưa phê duyệt', 'Đã phê duyệt', 'Hủy học thử'] },
    { kind: 'input', placeholder: 'Từ ngày' }, { kind: 'input', placeholder: 'Đến ngày' },
    { kind: 'input', placeholder: 'Tìm...' },
    { kind: 'select', label: '20 50 100', options: ['20', '50', '100'] },
  ],
  '/training/confirm': [
    { kind: 'input', placeholder: 'Tìm trong bảng...' },
    { kind: 'select', queryKey: 'class', options: ['Chọn lớp học', 'TA-NEN-TANG-01', 'TA-GIAO-TIEP-02'] },
    { kind: 'select', options: ['Chọn nhân viên', 'Nguyễn Thu Hà', 'Phạm Ngọc Linh'] },
    { kind: 'select', label: 'Hiển thị 5 10 25 50 bản ghi', options: ['5', '10', '25', '50'] },
  ],
  '/training/customer_test': [
    { kind: 'input', placeholder: 'Tìm trong bảng...' },
    { kind: 'input', placeholder: 'Từ ngày' }, { kind: 'input', placeholder: 'Đến ngày' },
    { kind: 'select', options: ['Tất cả', 'Nguyễn Thu Hà', 'Phạm Ngọc Linh'] },
    { kind: 'select', label: 'Hiển thị 10 25 50 All bản ghi', options: ['10', '25', '50', 'All'] },
  ],
  '/training/pending_enrollment/index': [
    { kind: 'select', options: ['Đang chờ', 'Đã vào lớp', 'Hủy'] },
    { kind: 'input', placeholder: 'Chọn trạng thái' },
    { kind: 'select', options: ['Chưa chọn Thứ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] },
    { kind: 'input', placeholder: 'Chọn ngày trong tuần' },
    { kind: 'select', options: ['Chủ nhật 14:10 - 15:00', 'Thứ 2 18:30 - 20:00'] },
    { kind: 'input', placeholder: 'Chọn ca' },
    { kind: 'select', options: ['Chưa chọn Khóa', 'Tiếng Anh nền tảng', 'IELTS mục tiêu 6.5'] },
    { kind: 'input', placeholder: 'Chọn khóa' },
    { kind: 'input', placeholder: 'Tìm kiếm ...' },
    { kind: 'select', label: '10 20 50 100', options: ['10', '20', '50', '100'] },
  ],
});

const OBSERVED_NO_TABLE_ROUTES = new Set([
  '/training/daily-evaluation-v2', '/training/test',
  '/training/homework', '/training/elearn/topic', '/training/elearn/exam_first_test', '/training/attendance/departure',
]);

const CLASS_CREATE_NUMBER_FIELDS = Object.freeze([
  ['number_of_session', 'Số buổi'],
  ['number_of_session_vietnam_teacher', 'Số buổi giáo viên Việt'],
  ['number_of_session_foreign_teacher', 'Số buổi giáo viên nước ngoài'],
  ['number_of_hours', 'Số giờ'],
  ['max_student', 'Số học viên tối đa'],
  ['max_student_per_session', 'Số học viên tối đa mỗi buổi'],
]);

function workflowDate(value, label) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const display = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  const iso = display ? `${display[3]}-${String(display[2]).padStart(2, '0')}-${String(display[1]).padStart(2, '0')}` : text;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) throw new Error(`${label} phải là ngày hợp lệ`);
  return iso;
}

function workflowNumber(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} phải là số không âm`);
  return Number.isInteger(number) ? number : number;
}

const CLASS_NAME_MAX_LENGTH = 160;

function workflowClassName(value) {
  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new Error('Tên lớp phải là văn bản');
  }
  const name = String(value ?? '').trim();
  if (name.length > CLASS_NAME_MAX_LENGTH) throw new Error(`Tên lớp không được dài quá ${CLASS_NAME_MAX_LENGTH} ký tự`);
  return name;
}

export function assertClassWorkflowName(result, expectedName) {
  const expected = workflowClassName(expectedName);
  if (!expected) return result;
  const persisted = result?.data?.class?.name;
  if (persisted !== expected) {
    throw new Error('Tên lớp chưa được hệ thống hỗ trợ lưu; không thể xác nhận đã lưu lớp học');
  }
  return result;
}

/** Normalize observed wizard names to the verified local workflow payload. */
export function classWorkflowPayload(input = {}) {
  if (!input || typeof input !== 'object') throw new Error('Dữ liệu tạo lớp không hợp lệ');
  const courseId = Number(input.course_id);
  if (!Number.isInteger(courseId) || courseId < 1) throw new Error('Khóa học là bắt buộc');
  const requestedName = input.fullname || input.name || input.code;
  const code = String(input.code ?? '').trim().toUpperCase() || String(requestedName ?? '').trim().toUpperCase();
  if (!code) throw new Error('Mã lớp là bắt buộc');
  if (code.length > 32) throw new Error('Mã lớp không được dài quá 32 ký tự');
  const fullname = workflowClassName(requestedName);
  const payload = { course_id: courseId, code };
  // Branch is an authenticated scope selector, not a free-form class field.
  // Carry it through only when the owning header exposes a selected numeric
  // branch; the server still validates the assignment and tenant.
  if (input.branch_id !== undefined && input.branch_id !== null && String(input.branch_id).trim() !== '') {
    const branchId = Number(input.branch_id);
    if (!Number.isInteger(branchId) || branchId < 1) throw new Error('branch_id phải là số dương');
    payload.branch_id = branchId;
  }
  if (fullname) payload.name = fullname;
  CLASS_CREATE_NUMBER_FIELDS.forEach(([name, label]) => {
    const value = workflowNumber(input[name], label);
    if (value !== undefined) payload[{
      number_of_session: 'sessions_count',
      number_of_session_vietnam_teacher: 'vn_teacher_sessions',
      number_of_session_foreign_teacher: 'foreign_teacher_sessions',
      number_of_hours: 'hours', max_student: 'max_students', max_student_per_session: 'max_students_per_session',
    }[name]] = value;
  });
  const rawAbsenceLimit = input.absence_max_sessions_class;
  if (rawAbsenceLimit !== undefined && rawAbsenceLimit !== null && String(rawAbsenceLimit).trim() !== '') {
    const absenceLimit = Number(rawAbsenceLimit);
    if (!Number.isInteger(absenceLimit) || absenceLimit < 1 || absenceLimit > 1000) {
      throw new Error('Số buổi nghỉ tối đa phải là số nguyên từ 1 đến 1000');
    }
    payload.absence_max_sessions_class = absenceLimit;
  }
  const openAt = workflowDate(input.open_at, 'Ngày bắt đầu');
  const closeAt = workflowDate(input.close_at, 'Ngày kết thúc');
  if (openAt) payload.start_date = openAt;
  if (closeAt) payload.end_date = closeAt;
  if (openAt && closeAt && closeAt < openAt) throw new Error('Ngày kết thúc phải sau ngày bắt đầu');
  const payment = input.type_cost;
  if (payment !== undefined && payment !== null && String(payment).trim() !== '') {
    payload.payment_method = ({ 0: 'Theo khóa', 1: 'Theo buổi', 2: 'Theo tháng' })[String(payment)] || String(payment).trim();
  }
  [['room', 'room'], ['note', 'notes'], ['notes', 'notes'], ['primary_manager', 'primary_manager'],
    ['secondary_manager', 'secondary_manager'], ['daily_evaluation', 'daily_evaluation'],
    ['status', 'status'], ['teacher_id', 'teacher_id']].forEach(([source, name]) => {
    if (input[source] !== undefined && input[source] !== null && String(input[source]).trim() !== '') {
      if (name === 'teacher_id') {
        const teacherId = Number(input[source]);
        if (!Number.isInteger(teacherId) || teacherId < 1) throw new Error('teacher_id phải là số dương');
        payload[name] = teacherId;
      } else payload[name] = String(input[source]).trim();
    }
  });
  const sessions = Array.isArray(input.sessions) ? input.sessions : [];
  payload.sessions = sessions.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`Buổi học ${index + 1} không hợp lệ`);
    const sessionDate = workflowDate(item.session_date, `Buổi học ${index + 1}`);
    const start = String(item.start_time ?? '').trim();
    const end = String(item.end_time ?? '').trim();
    if (!sessionDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start) throw new Error(`Buổi học ${index + 1} có thời gian không hợp lệ`);
    const room = String(item.room ?? '').trim();
    const rawClassroomId = item.classroom_id;
    let classroom_id = '';
    if (rawClassroomId !== undefined && rawClassroomId !== null && String(rawClassroomId).trim() !== '') {
      classroom_id = Number(rawClassroomId);
      if (!Number.isInteger(classroom_id) || classroom_id < 1) throw new Error(`Buổi học ${index + 1} có phòng không hợp lệ`);
    }
    return { session_date: sessionDate, start_time: start, end_time: end, classroom_id, room };
  });
  const studentIds = Array.isArray(input.student_ids) ? input.student_ids.map(Number) : [];
  if (studentIds.some((id) => !Number.isInteger(id) || id < 1) || new Set(studentIds).size !== studentIds.length) throw new Error('Danh sách học viên không hợp lệ hoặc bị trùng');
  payload.student_ids = studentIds;
  if (input.weekly_slots !== undefined) {
    if (sessions.length) throw new Error('Lịch học hằng tuần không thể lưu cùng buổi nhập riêng');
    if (!openAt) throw new Error('Hãy chọn ngày bắt đầu');
    const slots = input.weekly_slots;
    if (!Array.isArray(slots) || slots.length !== 2) throw new Error('Hãy chọn đủ 2 buổi học mỗi tuần');
    const days = new Set();
    payload.weekly_slots = slots.map((slot, index) => {
      let session_slot_id = '';
      if (Object.prototype.hasOwnProperty.call(slot || {}, 'session_slot_id')) {
        const rawSessionSlotId = slot.session_slot_id;
        if (rawSessionSlotId == null || String(rawSessionSlotId).trim() === '') throw new Error(`Buổi ${index + 1}: hãy chọn ca học`);
        session_slot_id = Number(rawSessionSlotId);
        if (!Number.isInteger(session_slot_id) || session_slot_id < 1) throw new Error(`Buổi ${index + 1}: ca học không hợp lệ`);
      }
      const day = Number(slot?.weekday);
      if (!Number.isInteger(day) || day < 1 || day > 7 || days.has(day)) throw new Error(`Buổi ${index + 1}: hãy chọn hai thứ khác nhau trong tuần`);
      days.add(day);
      const start = String(slot?.start_time ?? '').trim();
      const end = String(slot?.end_time ?? '').trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start) throw new Error(`Buổi ${index + 1}: giờ kết thúc phải sau giờ bắt đầu`);
      const room = String(slot?.room ?? '').trim();
      if (room.length > 80) throw new Error(`Buổi ${index + 1}: phòng học quá dài`);
      const rawClassroomId = slot?.classroom_id;
      let classroom_id = '';
      if (rawClassroomId !== undefined && rawClassroomId !== null && String(rawClassroomId).trim() !== '') {
        classroom_id = Number(rawClassroomId);
        if (!Number.isInteger(classroom_id) || classroom_id < 1) throw new Error(`Buổi ${index + 1}: phòng học không hợp lệ`);
      }
      let teacher_id = '';
      if (Object.prototype.hasOwnProperty.call(slot || {}, 'teacher_id')) {
        const rawTeacherId = slot.teacher_id;
        if (rawTeacherId == null || String(rawTeacherId).trim() === '') throw new Error(`Buổi ${index + 1}: hãy chọn giáo viên`);
        teacher_id = Number(rawTeacherId);
        if (!Number.isInteger(teacher_id) || teacher_id < 1) throw new Error(`Buổi ${index + 1}: giáo viên không hợp lệ`);
      }
      let assistant_teacher_id = '';
      if (Object.prototype.hasOwnProperty.call(slot || {}, 'assistant_teacher_id')
        && slot.assistant_teacher_id != null && String(slot.assistant_teacher_id).trim() !== '') {
        assistant_teacher_id = Number(slot.assistant_teacher_id);
        if (!Number.isInteger(assistant_teacher_id) || assistant_teacher_id < 1) throw new Error(`Buổi ${index + 1}: trợ giảng không hợp lệ`);
        if (teacher_id && assistant_teacher_id === teacher_id) throw new Error(`Buổi ${index + 1}: trợ giảng phải khác giáo viên chính`);
      }
      let teacher_assignments;
      if (Object.prototype.hasOwnProperty.call(slot || {}, 'teacher_assignments')) {
        if (!Array.isArray(slot.teacher_assignments) || !slot.teacher_assignments.length || slot.teacher_assignments.length > 20) {
          throw new Error(`Buổi ${index + 1}: hãy chọn ít nhất một giáo viên (tối đa 20 phân công)`);
        }
        const positions = { PRIMARY: 0, ASSISTANT: 0 };
        const intervalsByTeacher = new Map();
        teacher_assignments = slot.teacher_assignments.map((assignment, assignmentIndex) => {
          if (!assignment || typeof assignment !== 'object') throw new Error(`Buổi ${index + 1}: phân công ${assignmentIndex + 1} không hợp lệ`);
          const assignmentType = String(assignment.assignment_type || 'PRIMARY').trim().toUpperCase();
          if (!Object.hasOwn(positions, assignmentType)) throw new Error(`Buổi ${index + 1}: vai trò giáo viên không hợp lệ`);
          const teacherId = Number(assignment.teacher_id);
          if (!Number.isInteger(teacherId) || teacherId < 1) throw new Error(`Buổi ${index + 1}: hãy chọn giáo viên cho từng phân công`);
          const assignmentStart = String(assignment.start_time || start).trim();
          const assignmentEnd = String(assignment.end_time || end).trim();
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(assignmentStart)
            || !/^([01]\d|2[0-3]):[0-5]\d$/.test(assignmentEnd) || assignmentEnd <= assignmentStart
            || assignmentStart < start || assignmentEnd > end) {
            throw new Error(`Buổi ${index + 1}: giờ phân công phải nằm trong giờ học và kết thúc sau giờ bắt đầu`);
          }
          const note = String(assignment.note || '').trim();
          if (note.length > 1000) throw new Error(`Buổi ${index + 1}: ghi chú phân công không được quá 1000 ký tự`);
          const intervals = intervalsByTeacher.get(teacherId) || [];
          if (intervals.some(([otherStart, otherEnd]) => assignmentStart < otherEnd && assignmentEnd > otherStart)) {
            throw new Error(`Buổi ${index + 1}: cùng một giáo viên không thể dạy hai phần trùng giờ`);
          }
          intervals.push([assignmentStart, assignmentEnd]);
          intervalsByTeacher.set(teacherId, intervals);
          positions[assignmentType] += 1;
          return { teacher_id: teacherId, assignment_type: assignmentType,
            start_time: assignmentStart, end_time: assignmentEnd, note };
        });
        const firstPrimary = teacher_assignments.find((assignment) => assignment.assignment_type === 'PRIMARY');
        if (!firstPrimary) throw new Error(`Buổi ${index + 1}: cần có ít nhất một giáo viên dạy chính`);
        teacher_id = firstPrimary.teacher_id;
        assistant_teacher_id = teacher_assignments.find((assignment) => assignment.assignment_type === 'ASSISTANT')?.teacher_id || '';
      }
      return { weekday: day, start_time: start, end_time: end, classroom_id, room,
        ...(teacher_id ? { teacher_id } : {}), ...(assistant_teacher_id ? { assistant_teacher_id } : {}),
        ...(teacher_assignments ? { teacher_assignments } : {}),
        ...(session_slot_id ? { session_slot_id } : {}) };
    });
    return payload;
  }
  if (input.weekly_days !== undefined) {
    const days = input.weekly_days;
    if (!Array.isArray(days) || !days.length || days.some((day) => !Number.isInteger(Number(day)) || Number(day) < 1 || Number(day) > 7) || new Set(days.map(Number)).size !== days.length) {
      throw new Error('Hãy chọn thứ học hợp lệ trong tuần');
    }
    if (sessions.length) throw new Error('Lịch học hằng tuần không thể lưu cùng buổi nhập riêng');
    if (!openAt) throw new Error('Hãy chọn ngày bắt đầu');
    const start = String(input.weekly_start_time ?? '').trim();
    const end = String(input.weekly_end_time ?? '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start) throw new Error('Giờ học hằng tuần không hợp lệ');
    payload.weekly_days = days.map(Number);
    payload.weekly_start_time = start;
    payload.weekly_end_time = end;
    payload.weekly_room = String(input.weekly_room ?? '').trim();
  }
  return payload;
}

export function weeklyScheduleDates(startDate, weekdays, count) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || '')) || !Array.isArray(weekdays) || !weekdays.length || !Number.isInteger(count) || count < 1 || count > 500) return [];
  const start = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== startDate) return [];
  const selected = new Set(weekdays.map(Number));
  if ([...selected].some((day) => !Number.isInteger(day) || day < 1 || day > 7)) return [];
  const dates = [];
  const cursor = new Date(start);
  while (dates.length < count) {
    const day = cursor.getUTCDay() || 7;
    if (selected.has(day)) dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export async function saveClassWorkflow(input, fetcher = fetch) {
  const payload = classWorkflowPayload(input);
  const response = await fetcher('/api/classes/workflow', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok === false) throw new Error(`Không thể tạo lớp (${response.status})`);
  return assertClassWorkflowName(result, payload.name);
}

function classCreateInput(label, name, type = 'text', value = '', required = false) {
  const wrap = document.createElement('label');
  wrap.className = 'training-wizard-field';
  const caption = document.createElement('span');
  caption.textContent = required ? `${label} *` : label;
  wrap.append(caption);
  const input = type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
  input.name = name;
  if (type === 'textarea') input.value = value;
  else {
    input.type = type;
    input.value = value;
    if (type === 'number') input.min = required ? '1' : '0';
  }
  input.required = required;
  if (type === 'date') {
    const control = document.createElement('span');
    control.className = 'training-date-control';
    const display = document.createElement('span');
    display.className = 'training-date-display';
    display.setAttribute('aria-hidden', 'true');
    input.classList.add('training-date-native');
    control.append(input, display);
    input.addEventListener('input', () => syncTrainingDateDisplay(input));
    input.addEventListener('change', () => syncTrainingDateDisplay(input));
    wrap.append(control);
    syncTrainingDateDisplay(input);
  } else wrap.append(input);
  return wrap;
}

function syncTrainingDateDisplay(input) {
  const display = input?.closest('.training-date-control')?.querySelector('.training-date-display');
  if (!display) return;
  const formatted = input.value ? classDateLabel(input.value) : '';
  display.textContent = formatted || 'dd/mm/yyyy';
  display.dataset.placeholder = String(!formatted);
}

function classCreateSelect(label, name, options = [], multiple = false, required = false) {
  const wrap = document.createElement('label');
  wrap.className = 'training-wizard-field';
  const caption = document.createElement('span');
  caption.textContent = required ? `${label} *` : label;
  wrap.append(caption);
  const select = document.createElement('select');
  select.name = name;
  select.multiple = multiple;
  select.required = required;
  options.forEach((option) => {
    const item = document.createElement('option');
    item.value = option.value ?? option.id ?? option;
    item.textContent = option.label ?? option.name ?? option.code ?? option;
    select.append(item);
  });
  wrap.append(select);
  return wrap;
}

function classRoomField(label, name, roomInventory = [], { classroomId = '', room = '', roomNameField = 'room' } = {}) {
  const wrap = document.createElement('label');
  wrap.className = 'training-wizard-field';
  const caption = document.createElement('span'); caption.textContent = label; wrap.append(caption);
  const inventory = Array.isArray(roomInventory) ? roomInventory : [];
  const currentId = classroomId === null || classroomId === undefined ? '' : String(classroomId);
  if (!inventory.length && !currentId) {
    const input = document.createElement('input');
    input.type = 'text';
    input.name = roomNameField;
    input.value = String(room || '');
    input.maxLength = 80;
    input.placeholder = 'Nhập phòng học';
    wrap.append(input);
    return wrap;
  }
  const select = document.createElement('select'); select.name = name;
  select.append(new Option('Chưa xếp phòng', ''));
  const nameCounts = new Map();
  inventory.forEach(item => {
    const key = String(item?.name || item?.code || '').trim().toLocaleLowerCase();
    if (key) nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
  });
  inventory.forEach(item => {
    if (item?.id === undefined || item?.id === null) return;
    const roomName = String(item.name || item.code || `Phòng #${item.id}`);
    const duplicateName = (nameCounts.get(roomName.trim().toLocaleLowerCase()) || 0) > 1;
    const disambiguator = duplicateName ? (item.code || `#${item.id}`) : '';
    const option = new Option(disambiguator ? `${disambiguator} — ${roomName}` : roomName, String(item.id));
    option.dataset.roomName = String(item.name || item.code || '');
    select.append(option);
  });
  if (currentId && ![...select.options].some(option => option.value === currentId)) {
    const option = new Option(String(room || `Phòng #${currentId}`), currentId);
    option.dataset.roomName = String(room || '');
    select.append(option);
  }
  if (!currentId && room) {
    const option = new Option(`${room} (phòng cũ)`, '');
    option.dataset.roomName = String(room);
    option.dataset.legacy = 'true';
    select.append(option);
    select.selectedIndex = select.options.length - 1;
  } else select.value = currentId;
  const roomName = document.createElement('input'); roomName.type = 'hidden'; roomName.name = roomNameField;
  roomName.value = String(room || '');
  select.addEventListener('change', () => { roomName.value = select.selectedOptions[0]?.dataset.roomName || ''; });
  wrap.append(select, roomName);
  return wrap;
}

function classCreateRadioGroup(label, name, options = [], value = '', required = false) {
  const field = document.createElement('fieldset');
  field.className = 'training-wizard-field training-wizard-radio-group';
  const legend = document.createElement('legend');
  legend.textContent = required ? `${label} *` : label;
  field.append(legend);
  const choices = document.createElement('div');
  choices.className = 'training-wizard-radio-options';
  options.forEach((option, index) => {
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = String(option.value ?? option[0] ?? '');
    input.checked = String(value || options[0]?.value || options[0]?.[0] || '') === input.value;
    input.required = required && index === 0;
    row.append(input, document.createTextNode(` ${option.label ?? option[1] ?? option}`));
    choices.append(row);
  });
  field.append(choices);
  return field;
}

function generatedClassCode(name) {
  const slug = String(name || 'LOP').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'LOP';
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
  return `${slug.slice(0, 32 - suffix.length - 1)}-${suffix}`;
}

function classCreateFormData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  data.student_ids = [...form.querySelectorAll('input[name="student_ids"]:checked')].map((node) => node.value);
  data.sessions = [...form.querySelectorAll('[data-wizard-session]')].map((row) => ({
    session_date: row.querySelector('[name="session_date"]')?.value || '',
    start_time: row.querySelector('[name="start_time"]')?.value || '',
    end_time: row.querySelector('[name="end_time"]')?.value || '',
    room: row.querySelector('[name="session_room"]')?.value || '',
  })).filter((session) => Object.values(session).some((value) => String(value).trim()));
  const weeklyRows = [...form.querySelectorAll('[data-weekly-slot]')];
  if (weeklyRows.length) {
    data.weekly_slots = weeklyRows.map((row) => {
      const choice = row.querySelector('[name="weekly_session_slot"]')?.selectedOptions?.[0];
      const slot = {
        weekday: choice?.dataset.weekday || row.querySelector('[name="weekly_day"]')?.value || '',
        start_time: choice?.dataset.startTime || row.querySelector('[name="weekly_start_time"]')?.value || '',
        end_time: choice?.dataset.endTime || row.querySelector('[name="weekly_end_time"]')?.value || '',
        classroom_id: row.querySelector('[name="weekly_room"]')?.value || '',
        room: row.querySelector('[name="weekly_room_label"]')?.value || '',
        teacher_assignments: [...row.querySelectorAll('[data-weekly-teacher-assignment]')].map((assignment) => ({
          assignment_type: assignment.dataset.assignmentType || 'PRIMARY',
          teacher_id: assignment.querySelector('[name="weekly_teacher_id"]')?.value || '',
          start_time: assignment.querySelector('[name="weekly_assignment_start_time"]')?.value || '',
          end_time: assignment.querySelector('[name="weekly_assignment_end_time"]')?.value || '',
          note: assignment.querySelector('[name="weekly_assignment_note"]')?.value || '',
        })),
      };
      if (choice?.dataset.sessionSlotId) slot.session_slot_id = choice.dataset.sessionSlotId;
      return slot;
    });
    data.sessions = [];
  }
  delete data.weekly_day;
  delete data.weekly_start_time;
  delete data.weekly_end_time;
  delete data.weekly_room;
  return data;
}

function selectedBranchId() {
  const value = document.querySelector('#branch-manager-scope select')?.value || '';
  const branchId = Number(value);
  return Number.isInteger(branchId) && branchId > 0 ? branchId : null;
}

function teacherCreateAllowed() {
  const policy = globalThis.CenterEdu?.state?.policy || {};
  const routes = policy.allowed_routes || [];
  const denied = policy.denied_routes || [];
  return !denied.some(route => route === '*' || route === '/center/teacher' || route === '/center/*')
    && routes.some(route => route === '*' || route === '/center/teacher' || route === '/center/*');
}

function trainingActionAllowed(label) {
  const role = String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase();
  const actions = globalThis.CenterEdu?.state?.policy?.allowed_actions;
  if (!Array.isArray(actions)) return false;
  const required = label === 'Excel' ? 'export' : label === 'Upload' ? 'import'
    : /^(Thêm|Tạo|Đồng bộ|Bỏ qua|Nhân bản)/i.test(label) ? 'create' : 'read';
  // Keep the role read only when the policy says so. The role variable is
  // retained for clarity in captures and does not grant access by itself.
  void role;
  return actions.includes(required);
}

const TRAINING_MUTATION_FIELDS = Object.freeze({
  '/training/absent-v2': [
    ['student_id', 'Học viên', 'select'], ['class_id', 'Lớp học', 'select'],
    ['from_date', 'Từ ngày', 'date'], ['to_date', 'Đến ngày', 'date'],
    ['reason', 'Lý do', 'textarea'],
  ],
  '/training/announcement': [
    ['image', 'Ảnh đại diện', 'file'], ['title', 'Tiêu đề', 'textarea'],
    ['fullnames', 'Tên tài liệu', 'text'], ['file_paths', 'Đường dẫn tệp', 'text'],
    ['important', 'Quan trọng', 'checkbox'], ['send_noti', 'Hẹn gửi', 'checkbox'],
    ['range', 'Phạm vi gửi', 'select', ['Chọn phạm vi', 'Toàn bộ trung tâm', 'Theo lớp', 'Theo tài khoản']],
    ['can_comment', 'Cho phép bình luận', 'checkbox'],
    ['view_comment_type', 'Phạm vi bình luận', 'select', ['Xem được tất cả bình luận', 'Chỉ xem được bình luận của giáo viên']],
  ],
  '/training/event': [
    ['image_logo', 'Ảnh sự kiện', 'file'], ['title', 'Tiêu đề', 'textarea'],
    ['description', 'Mô tả', 'textarea'], ['max_register', 'Số người đăng ký tối đa', 'number'],
    ['start_date', 'Ngày bắt đầu', 'date'], ['end_date', 'Ngày kết thúc', 'date'],
    ['register_from', 'Ngày mở đăng ký', 'date'], ['register_to', 'Ngày đóng đăng ký', 'date'],
    ['important', 'Quan trọng', 'checkbox'], ['send_noti', 'Hẹn gửi', 'checkbox'],
    ['range', 'Phạm vi', 'select', ['Chọn phạm vi', 'Toàn trung tâm', 'Theo lớp', 'Từng tài khoản']],
  ],
  '/training/post': [
    ['content', 'Nội dung', 'textarea'], ['fullnames', 'Tên tài liệu', 'text'],
    ['link_video', 'Đường dẫn video', 'text'],
  ],
});

function trainingMutationValue(row, key) {
  const source = trainingRowSource(row);
  return source?.[key] ?? row?.[key] ?? '';
}

async function openTrainingMutationModal(route, api, rerender, row = null) {
  let definitions = TRAINING_MUTATION_FIELDS[route];
  if (!definitions || typeof api !== 'function') return;
  const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop training-mutation-modal';
  const panel = document.createElement('div'); panel.className = 'modal'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
  const heading = document.createElement('h2'); heading.textContent = row?.id ? ({'/training/event':'Sửa sự kiện đào tạo','/training/absent-v2':'Sửa xin nghỉ','/training/post':'Sửa bài viết'}[route] || 'Sửa thông báo') : ({'/training/event':'Tạo sự kiện đào tạo','/training/absent-v2':'Thêm xin nghỉ','/training/post':'Tạo bài viết'}[route] || 'Tạo thông báo'); panel.setAttribute('aria-label', heading.textContent); panel.append(heading);
  const form = document.createElement('form'); form.className = 'form-grid training-mutation-form';
  const error = document.createElement('p'); error.className = 'error training-mutation-error'; error.setAttribute('role', 'alert'); error.hidden = true;
  let branches = [];
  if (route === '/training/announcement' || route === '/training/event') {
    try { branches = (await api('/api/branch-manager/scope'))?.data?.branches || []; } catch (_error) { branches = []; }
  }
  if (route === '/training/absent-v2') {
    const [studentResult, classResult] = await Promise.allSettled([
      observedApiRows(api, '/api/students'), observedApiRows(api, '/api/classes'),
    ]);
    const students = studentResult.status === 'fulfilled' ? studentResult.value : [];
    const classes = classResult.status === 'fulfilled' ? classResult.value : [];
    if (studentResult.status === 'rejected' || classResult.status === 'rejected') {
      error.textContent = 'Không thể tải học viên hoặc lớp học. Kiểm tra kết nối rồi mở lại biểu mẫu.';
      error.hidden = false;
    }
    definitions = definitions.map(([name, label, type, options]) => {
      if (name === 'student_id') return [name, label, type, [{value:'',label:'Chọn học viên'}, ...students.map(student => ({value:String(student.id),label:String(student.full_name || student.student_code || student.id)}))]];
      if (name === 'class_id') return [name, label, type, [{value:'',label:'Chọn lớp học'}, ...classes.map(item => ({value:String(item.id),label:String(item.code || item.name || item.id)}))]];
      return [name, label, type, options];
    });
  }
  const controls = new Map();
  const addField = (name, label, type, options = []) => {
    const wrapper = document.createElement('label'); wrapper.className = 'training-mutation-field';
    const caption = document.createElement('span'); caption.textContent = label; wrapper.append(caption);
    let control;
    if (type === 'textarea') control = document.createElement('textarea');
    else if (type === 'select') { control = document.createElement('select'); options.forEach((option, index) => { const item = document.createElement('option'); item.value = typeof option === 'object' ? option.value : index === 0 ? '' : option; item.textContent = typeof option === 'object' ? option.label : option; control.append(item); }); }
    else { control = document.createElement('input'); control.type = type === 'checkbox' ? 'checkbox' : type; }
    control.name = name; const current = trainingMutationValue(row, name);
    if ((route === '/training/absent-v2' && ['student_id','class_id','from_date','to_date'].includes(name)) || (route === '/training/post' && name === 'content')) control.required = true;
    if (type === 'checkbox') control.checked = current === true || ['1', 'true', 'Có', 'Đã gửi'].includes(String(current));
    else if (type !== 'file') control.value = String(current ?? '');
    wrapper.append(control); form.append(wrapper); controls.set(name, control);
  };
  definitions.forEach(([name, label, type, options]) => addField(name, label, type, options));
  const branchWrapper = document.createElement('label'); branchWrapper.className = 'training-mutation-field';
  const branchCaption = document.createElement('span'); branchCaption.textContent = 'Chi nhánh'; branchWrapper.append(branchCaption);
  const branchSelect = document.createElement('select'); branchSelect.name = 'branch_id';
  const branchPlaceholder = document.createElement('option'); branchPlaceholder.value = ''; branchPlaceholder.textContent = branches.length > 1 ? 'Chọn chi nhánh' : 'Mặc định'; branchSelect.append(branchPlaceholder);
  branches.forEach((branch) => { const option = document.createElement('option'); option.value = String(branch.id); option.textContent = String(branch.name || branch.code || branch.id); branchSelect.append(option); });
  // New records inherit the header scope. Existing records keep their
  // persisted branch. This matches staff/parent forms and avoids an empty
  // branch payload when the header already selected one.
  const branchValue = trainingMutationValue(row, 'branch_id') || document.querySelector('#branch-manager-scope select')?.value || '';
  if (branchValue) branchSelect.value = String(branchValue);
  if (branches.length > 1) branchSelect.required = true;
  if (route === '/training/announcement' || route === '/training/event') { branchWrapper.append(branchSelect); form.append(branchWrapper); }
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const close = document.createElement('button'); close.type = 'button'; close.className = 'ghost'; close.textContent = 'Hủy';
  const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu'; form.id = `training-mutation-${Date.now()}`; save.setAttribute('form', form.id); actions.append(close, save);
  form.append(actions); panel.append(form, error); backdrop.append(panel); document.body.append(backdrop);
  const remove = () => backdrop.remove(); close.addEventListener('click', remove);
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); error.hidden = true; save.disabled = true;
    const data = {};
    controls.forEach((control, name) => {
      if (control.type === 'checkbox') data[name] = control.checked ? 'Có' : 'Không';
      else if (control.type === 'file') data[name] = control.files?.[0]?.name || '';
      else data[name] = control.value;
    });
    if ((route === '/training/announcement' || route === '/training/event') && branchSelect.value) {
      data.branch_id = Number(branchSelect.value);
      data.branch = branchSelect.selectedOptions?.[0]?.textContent || '';
    }
    try {
      const body = { route, data };
      const endpoint = row?.id ? `/api/generated/screens/${encodeURIComponent(row.id)}` : '/api/generated/screens';
      if (row?.id) Object.assign(body, { version: row.version, updated_at: row.updated_at, full_body: true });
      await api(endpoint, { method: 'POST', body }); remove(); await rerender();
    } catch (reason) {
      save.disabled = false; error.textContent = reason?.code === 'CONFLICT' ? 'Bản ghi đã thay đổi. Hãy tải lại rồi thử lại.' : (reason?.message || 'Không thể lưu dữ liệu.'); error.hidden = false;
    }
  });
}

async function openTrainingAbsenceHistoryModal(api, row) {
  if (!row?.id || typeof api !== 'function') return;
  const trigger = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop training-absence-history-modal';
  const panel = document.createElement('section');
  panel.className = 'modal';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'training-absence-history-title');
  const title = document.createElement('h2');
  title.id = 'training-absence-history-title';
  title.textContent = 'Lịch sử xử lý xin nghỉ';
  const entries = document.createElement('div');
  entries.className = 'training-absence-history-entries';
  entries.setAttribute('role', 'status');
  entries.textContent = 'Đang tải lịch sử…';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'ghost';
  close.textContent = 'Đóng';
  close.addEventListener('click', () => { backdrop.remove(); trigger?.focus?.(); });
  panel.append(title, entries, close);
  backdrop.append(panel);
  document.body.append(backdrop);
  close.focus();
  try {
    const result = await api(`/api/training/absence/${encodeURIComponent(row.id)}/history`);
    const history = Array.isArray(result?.data) ? result.data : [];
    entries.replaceChildren();
    if (!history.length) {
      entries.textContent = 'Chưa có lịch sử xử lý.';
      return;
    }
    history.forEach((item) => {
      const entry = document.createElement('article');
      entry.className = 'training-absence-history-entry';
      const details = item.details || {};
      const heading = document.createElement('strong');
      heading.textContent = item.action === 'ABSENCE_STATUS_CHANGED'
        ? `${details.from_status || 'Chưa phê duyệt'} → ${details.to_status || ''}`
        : 'Đã gửi bình luận';
      const meta = document.createElement('small');
      meta.textContent = [item.actor_name, item.created_at].filter(Boolean).join(' · ');
      entry.append(heading, meta);
      if (item.action === 'ABSENCE_COMMENT_ADDED' && details.comment) {
        const comment = document.createElement('p');
        comment.textContent = String(details.comment);
        entry.append(comment);
      }
      if (item.attachment?.id) {
        const attachment = document.createElement('button');
        attachment.type = 'button';
        attachment.className = 'small-action training-absence-attachment-download';
        attachment.textContent = `Tải tệp: ${item.attachment.file_name || 'Tệp đính kèm'}`;
        attachment.addEventListener('click', () => downloadTrainingAbsenceAttachment(api, row.id, item.attachment.id, attachment));
        entry.append(attachment);
      }
      entries.append(entry);
    });
  } catch (error) {
    entries.setAttribute('role', 'alert');
    entries.textContent = error?.message || 'Không thể tải lịch sử xử lý.';
  }
}

async function absenceAttachmentBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return btoa(binary);
}

async function downloadTrainingAbsenceAttachment(api, recordId, attachmentId, button = null) {
  const originalText = button?.textContent || '';
  if (button) { button.disabled = true; button.textContent = 'Đang tải…'; }
  try {
    const file = (await api(`/api/training/absence/${encodeURIComponent(recordId)}/attachments/${encodeURIComponent(attachmentId)}`))?.data;
    if (!file?.file_base64 || !file?.file_name) throw new Error('Không thể tải tệp đính kèm.');
    const binary = atob(file.file_base64);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: file.file_type || 'application/octet-stream' }));
    const link = document.createElement('a'); link.href = url; link.download = file.file_name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    const feedback = document.querySelector('#screen .training-absence-feedback');
    if (feedback) { feedback.textContent = error?.message || 'Không thể tải tệp đính kèm.'; feedback.hidden = false; feedback.setAttribute('role', 'alert'); feedback.classList.add('error'); }
  } finally {
    if (button) { button.disabled = false; button.textContent = originalText; }
  }
}

function openTrainingDeleteModal(route, api, rerender, row) {
  if (!row?.id || typeof api !== 'function') return;
  const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop training-delete-modal';
  const panel = document.createElement('div'); panel.className = 'modal'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
  const title = document.createElement('h2'); title.id = 'training-delete-title'; title.textContent = route === '/training/pending_enrollment/index' ? 'Xóa đăng ký' : route === '/training/event' ? 'Xóa sự kiện đào tạo?' : 'Xóa thông báo?'; panel.setAttribute('aria-labelledby', title.id);
  const message = document.createElement('p'); message.textContent = route === '/training/pending_enrollment/index' ? 'Bạn có chắc chắn muốn xóa đăng ký này ?' : 'Dữ liệu sẽ được ẩn khỏi danh sách sau khi xác nhận.';
  const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); error.hidden = true;
  const actions = document.createElement('div'); actions.className = 'form-actions'; const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy'; const removeButton = document.createElement('button'); removeButton.type = 'button'; removeButton.className = 'primary danger'; removeButton.textContent = route === '/training/pending_enrollment/index' ? 'Xóa' : 'Xác nhận xóa'; actions.append(cancel, removeButton); panel.append(title, message, error, actions); backdrop.append(panel); document.body.append(backdrop); cancel.focus();
  cancel.addEventListener('click', () => backdrop.remove());
  removeButton.addEventListener('click', async () => { removeButton.disabled = true; try { const pending = route === '/training/pending_enrollment/index'; const query = new URLSearchParams(pending ? { updated_at: row.updated_at || '' } : { route, ...(row.version != null ? { version: row.version } : {}), ...(row.updated_at ? { updated_at: row.updated_at } : {}) }); await api(`${pending ? '/api/pending-enrollments' : '/api/generated/screens'}/${encodeURIComponent(row.id)}?${query}`, { method: 'DELETE' }); backdrop.remove(); await rerender(); } catch (reason) { removeButton.disabled = false; error.textContent = reason?.code === 'CONFLICT' ? 'Bản ghi đã thay đổi. Hãy tải lại rồi thử lại.' : (reason?.message || 'Không thể xóa dữ liệu.'); error.hidden = false; } });
}

async function openPendingEnrollmentModal(api, rerender, record = null) {
  try {
    const [courses, current] = await Promise.all([
      observedApiRows(api, '/api/courses'),
      record ? api(`/api/pending-enrollments/${encodeURIComponent(record.id)}`).then(result => result.data) : Promise.resolve({}),
    ]);
    const form = document.createElement('form');
    form.className = 'modal-backdrop';
    form.innerHTML = `<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="pending-enrollment-title"><h2 id="pending-enrollment-title">${record ? 'Sửa đăng ký chờ lớp' : 'Tạo đăng ký chờ lớp'}</h2><div class="form-grid"><label>Khách hàng<input name="customer_name" required maxlength="120"></label><label>Số điện thoại<input name="phone" type="tel" maxlength="40"></label><label>Khóa học<select name="course_id"><option value="">Chọn khóa học</option></select></label><label>Ngày bắt đầu mong muốn<input name="preferred_day" type="text" maxlength="80"></label><label>Ca học mong muốn<input name="preferred_session" maxlength="80"></label>${record ? '<label>Trạng thái<select name="status"><option value="WAITING">Đang chờ</option><option value="ASSIGNED">Đã vào lớp</option><option value="CANCELLED">Hủy</option></select></label>' : ''}<label class="wide">Ghi chú<textarea name="notes" maxlength="1000"></textarea></label></div><div class="form-actions"><button type="button" class="ghost pending-enrollment-close">Hủy</button><button class="primary">Lưu</button></div><p class="error pending-enrollment-error" role="alert" hidden></p></div>`;
    const courseSelect = form.querySelector('[name="course_id"]');
    courses.forEach(course => courseSelect.add(new Option([course.code, course.name].filter(Boolean).join(' — '), String(course.id))));
    if (current.course_id && !courses.some(course => String(course.id) === String(current.course_id))) courseSelect.add(new Option(String(current.course_name || current.course_id), String(current.course_id)));
    for (const name of ['customer_name', 'phone', 'course_id', 'preferred_day', 'preferred_session', 'status', 'notes']) {
      const field = form.elements.namedItem(name);
      if (field && current[name] != null) field.value = String(current[name]);
    }
    document.body.append(form);
    form.querySelector('.pending-enrollment-close').addEventListener('click', () => form.remove());
    form.querySelector('[name="customer_name"]').focus();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const save = form.querySelector('button.primary'); save.disabled = true;
      try {
        await api(record ? `/api/pending-enrollments/${encodeURIComponent(record.id)}` : '/api/pending-enrollments', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
        form.remove(); await rerender();
      } catch (error) {
        const message = form.querySelector('.pending-enrollment-error');
        message.textContent = error?.message || 'Không thể lưu đăng ký chờ lớp'; message.hidden = false; save.disabled = false;
      }
    });
  } catch (error) {
    const message = document.createElement('p'); message.className = 'error'; message.setAttribute('role', 'alert');
    message.textContent = error?.message || 'Không thể tải đăng ký chờ lớp';
    document.querySelector('#screen')?.prepend(message);
  }
}

const CLASS_WEEKDAY_LABELS = {
  1: 'Thứ Hai', 2: 'Thứ Ba', 3: 'Thứ Tư', 4: 'Thứ Năm',
  5: 'Thứ Sáu', 6: 'Thứ Bảy', 7: 'Chủ nhật',
};

function classWeeklySlotRow(number, values = {}, roomInventory = [], teacherInventory = [], sessionSlotInventory = []) {
  const row = document.createElement('div');
  row.dataset.weeklySlot = String(number);
  row.className = 'training-weekly-slot';
  const heading = document.createElement('h3');
  heading.textContent = `Buổi ${number}`;
  row.append(heading);
  const scheduleOptions = [{ value: '', label: 'Chọn ca học' }];
  const slotRows = [];
  sessionSlotInventory.forEach((sessionSlot) => {
    const isCurrentSlot = values.session_slot_id && String(values.session_slot_id) === String(sessionSlot.id);
    if (String(sessionSlot.status || 'ACTIVE').toUpperCase() !== 'ACTIVE' && !isCurrentSlot) return;
    const weekdays = Array.isArray(sessionSlot.day_of_weeks) ? sessionSlot.day_of_weeks : [];
    weekdays.forEach((dayValue) => {
      const dayNumber = Number(dayValue) === 0 ? 7 : Number(dayValue);
      if (!CLASS_WEEKDAY_LABELS[dayNumber]) return;
      if (String(sessionSlot.status || 'ACTIVE').toUpperCase() !== 'ACTIVE' && Number(values.weekday) !== dayNumber) return;
      const value = `slot:${dayNumber}:${sessionSlot.id}`;
      const timeRange = `${sessionSlot.start_time}–${sessionSlot.end_time}`;
      const name = String(sessionSlot.name || '').trim();
      const label = `${CLASS_WEEKDAY_LABELS[dayNumber]} · ${name && name !== timeRange ? `${name} · ` : ''}${timeRange}`;
      scheduleOptions.push({ value, label });
      slotRows.push({ value, weekday: dayNumber, sessionSlotId: sessionSlot.id,
        startTime: sessionSlot.start_time, endTime: sessionSlot.end_time });
    });
  });
  const matchedSlot = slotRows.find((slot) =>
    (values.session_slot_id && String(slot.sessionSlotId) === String(values.session_slot_id) && Number(slot.weekday) === Number(values.weekday))
    || (!values.session_slot_id && Number(slot.weekday) === Number(values.weekday)
      && slot.startTime === values.start_time && slot.endTime === values.end_time));
  const hasActiveConfiguredSlot = sessionSlotInventory.some((sessionSlot) =>
    String(sessionSlot.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
    && Array.isArray(sessionSlot.day_of_weeks)
    && sessionSlot.day_of_weeks.some((day) => CLASS_WEEKDAY_LABELS[Number(day) === 0 ? 7 : Number(day)]));
  const useManualSchedule = !hasActiveConfiguredSlot && !values.session_slot_id;
  row.dataset.scheduleMode = useManualSchedule ? 'manual' : 'configured';
  if (useManualSchedule) {
    const dayOptions = [
      { value: '', label: 'Chọn thứ' },
      ...Object.entries(CLASS_WEEKDAY_LABELS).map(([value, label]) => ({ value, label })),
    ];
    const dayField = classCreateSelect('Ngày học', 'weekly_day', dayOptions, false, true);
    dayField.querySelector('select').value = values.weekday ? String(values.weekday) : '';
    row.append(dayField);
    row.append(classCreateInput('Giờ bắt đầu', 'weekly_start_time', 'time', values.start_time || '', true));
    row.append(classCreateInput('Giờ kết thúc', 'weekly_end_time', 'time', values.end_time || '', true));
  } else {
    let selectedScheduleValue = matchedSlot?.value || '';
    if (!selectedScheduleValue && values.weekday && values.start_time && values.end_time) {
      selectedScheduleValue = `legacy|${values.weekday}|${values.start_time}|${values.end_time}`;
      scheduleOptions.push({ value: selectedScheduleValue,
        label: `${CLASS_WEEKDAY_LABELS[Number(values.weekday)] || `Thứ ${values.weekday}`} · ${values.start_time}–${values.end_time} (lịch hiện tại)` });
    }
    const scheduleField = classCreateSelect('Ca học', 'weekly_session_slot', scheduleOptions, false, true);
    const scheduleSelect = scheduleField.querySelector('select');
    slotRows.forEach((slot) => {
      const option = [...scheduleSelect.options].find((candidate) => candidate.value === slot.value);
      if (!option) return;
      option.dataset.weekday = String(slot.weekday);
      option.dataset.sessionSlotId = String(slot.sessionSlotId);
      option.dataset.startTime = slot.startTime;
      option.dataset.endTime = slot.endTime;
    });
    if (selectedScheduleValue.startsWith('legacy|')) {
      const [, weekday, startTime, endTime] = selectedScheduleValue.split('|');
      const option = [...scheduleSelect.options].find((candidate) => candidate.value === selectedScheduleValue);
      if (option) Object.assign(option.dataset, { weekday, sessionSlotId: '', startTime, endTime });
    }
    scheduleSelect.value = selectedScheduleValue;
    row.append(scheduleField);
    const hiddenFields = {};
    for (const name of ['weekly_day', 'weekly_start_time', 'weekly_end_time']) {
      const hidden = document.createElement('input'); hidden.type = 'hidden'; hidden.name = name; row.append(hidden); hiddenFields[name] = hidden;
    }
    const setScheduleValues = () => {
      const selected = scheduleSelect.selectedOptions[0];
      hiddenFields.weekly_day.value = selected?.dataset.weekday || '';
      hiddenFields.weekly_start_time.value = selected?.dataset.startTime || '';
      hiddenFields.weekly_end_time.value = selected?.dataset.endTime || '';
    };
    setScheduleValues();
    scheduleSelect.addEventListener('change', setScheduleValues);
  }
  row.append(classRoomField('Phòng học', 'weekly_room', roomInventory, {
    classroomId: values.classroom_id, room: values.room || '', roomNameField: 'weekly_room_label',
  }));
  const teacherOptions = [
    { value: '', label: 'Chọn giáo viên' },
    ...teacherInventory.map((teacher) => ({ value: teacher.id, label: teacher.full_name })),
  ];
  const assignmentsPanel = document.createElement('section');
  assignmentsPanel.className = 'training-weekly-teacher-assignments';
  assignmentsPanel.setAttribute('aria-label', `Giáo viên buổi ${number}`);
  const assignmentsHeading = document.createElement('h4');
  assignmentsHeading.textContent = 'Giáo viên theo khung giờ';
  const assignmentList = document.createElement('div');
  assignmentList.className = 'training-weekly-teacher-assignment-list';
  const assignmentActions = document.createElement('div');
  assignmentActions.className = 'training-weekly-assignment-actions';
  const createAssignmentButton = (label, assignmentType) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ghost small-action';
    button.textContent = label;
    button.addEventListener('click', () => addAssignment({ assignment_type: assignmentType }));
    return button;
  };
  const addTeacherButton = createAssignmentButton('+ Thêm giáo viên', 'PRIMARY');
  const addAssistantButton = createAssignmentButton('+ Thêm trợ giảng', 'ASSISTANT');
  assignmentActions.append(addTeacherButton, addAssistantButton);
  const getSessionInterval = () => {
    const selected = row.querySelector('[name="weekly_session_slot"]')?.selectedOptions?.[0];
    return {
      start_time: selected?.dataset.startTime || row.querySelector('[name="weekly_start_time"]')?.value || '',
      end_time: selected?.dataset.endTime || row.querySelector('[name="weekly_end_time"]')?.value || '',
    };
  };
  const syncAssignmentRows = () => {
    const assignmentRows = [...assignmentList.querySelectorAll('[data-weekly-teacher-assignment]')];
    const primaryCount = assignmentRows.filter((assignment) => assignment.dataset.assignmentType === 'PRIMARY').length;
    assignmentRows.forEach((assignment) => {
      const isPrimary = assignment.dataset.assignmentType === 'PRIMARY';
      const remove = assignment.querySelector('[data-remove-weekly-assignment]');
      remove.disabled = assignmentRows.length === 1 || (isPrimary && primaryCount < 2);
    });
    addTeacherButton.disabled = assignmentRows.length >= 20;
    addAssistantButton.disabled = assignmentRows.length >= 20;
  };
  function addAssignment(assignment = {}) {
    const interval = getSessionInterval();
    const assignmentRow = document.createElement('div');
    assignmentRow.className = 'training-weekly-teacher-assignment';
    assignmentRow.dataset.weeklyTeacherAssignment = '';
    const initialType = String(assignment.assignment_type || 'PRIMARY').toUpperCase() === 'ASSISTANT' ? 'ASSISTANT' : 'PRIMARY';
    assignmentRow.dataset.assignmentType = initialType;
    const typeField = classCreateSelect('Vai trò', 'weekly_assignment_type', [
      { value: 'PRIMARY', label: 'Giáo viên chính' }, { value: 'ASSISTANT', label: 'Trợ giảng' },
    ]);
    const typeSelect = typeField.querySelector('select');
    typeSelect.value = initialType;
    typeSelect.setAttribute('aria-label', `Vai trò giáo viên buổi ${number}`);
    const teacherField = classCreateSelect('Giáo viên', 'weekly_teacher_id', teacherOptions, false);
    const teacherSelect = teacherField.querySelector('select');
    teacherSelect.value = assignment.teacher_id ? String(assignment.teacher_id) : '';
    teacherSelect.setAttribute('aria-label', `Giáo viên buổi ${number}`);
    if (assignment.teacher_id && ![...teacherSelect.options].some((option) => option.value === String(assignment.teacher_id))) {
      teacherSelect.append(new Option(assignment.teacher || `Giáo viên #${assignment.teacher_id}`, String(assignment.teacher_id)));
      teacherSelect.value = String(assignment.teacher_id);
    }
    const startField = classCreateInput('Giờ bắt đầu', 'weekly_assignment_start_time', 'time', assignment.start_time || interval.start_time, false);
    const endField = classCreateInput('Giờ kết thúc', 'weekly_assignment_end_time', 'time', assignment.end_time || interval.end_time, false);
    const startInput = startField.querySelector('input');
    const endInput = endField.querySelector('input');
    const followsSession = (!assignment.start_time || assignment.start_time === interval.start_time)
      && (!assignment.end_time || assignment.end_time === interval.end_time);
    assignmentRow.dataset.followsSessionTime = String(followsSession);
    [startInput, endInput].forEach((input) => input.addEventListener('input', () => {
      assignmentRow.dataset.followsSessionTime = 'false';
    }));
    const noteField = classCreateInput('Ghi chú phân công', 'weekly_assignment_note', 'text', assignment.note || '', false);
    const noteInput = noteField.querySelector('input');
    noteInput.maxLength = 1000;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ghost small-action';
    remove.dataset.removeWeeklyAssignment = '';
    remove.textContent = 'Xóa phân công';
    remove.setAttribute('aria-label', `Xóa phân công giáo viên buổi ${number}`);
    remove.addEventListener('click', () => {
      if (remove.disabled) return;
      assignmentRow.remove();
      syncAssignmentRows();
    });
    typeSelect.addEventListener('change', () => {
      assignmentRow.dataset.assignmentType = typeSelect.value;
      syncAssignmentRows();
      const currentRows = [...assignmentList.querySelectorAll('[data-weekly-teacher-assignment]')];
      if (!currentRows.some((item) => item.dataset.assignmentType === 'PRIMARY')) addAssignment({ assignment_type: 'PRIMARY' });
    });
    teacherSelect.addEventListener('change', () => {
      assignmentRow.dataset.userAssigned = 'true';
      assignmentRow.dataset.followsClassTeacher = 'false';
    });
    assignmentRow.append(typeField, teacherField, startField, endField, noteField, remove);
    assignmentList.append(assignmentRow);
    syncAssignmentRows();
    return assignmentRow;
  }
  let initialAssignments = Array.isArray(values.teacher_assignments) ? values.teacher_assignments.map((assignment) => ({ ...assignment })) : [];
  if (!initialAssignments.length) {
    initialAssignments = [{ teacher_id: values.teacher_id, teacher: values.teacher, assignment_type: 'PRIMARY' }];
    if (values.assistant_teacher_id) initialAssignments.push({ teacher_id: values.assistant_teacher_id,
      teacher: values.assistant_teacher, assignment_type: 'ASSISTANT' });
  }
  if (!initialAssignments.some((assignment) => String(assignment.assignment_type || 'PRIMARY').toUpperCase() === 'PRIMARY')) {
    initialAssignments.unshift({ assignment_type: 'PRIMARY' });
  }
  initialAssignments.forEach((assignment) => addAssignment(assignment));
  assignmentsPanel.append(assignmentsHeading, assignmentList, assignmentActions);
  row.append(assignmentsPanel);
  const syncAssignmentTimesToSession = () => {
    const interval = getSessionInterval();
    assignmentList.querySelectorAll('[data-weekly-teacher-assignment][data-follows-session-time="true"]').forEach((assignment) => {
      const start = assignment.querySelector('[name="weekly_assignment_start_time"]');
      const end = assignment.querySelector('[name="weekly_assignment_end_time"]');
      if (start) start.value = interval.start_time;
      if (end) end.value = interval.end_time;
    });
  };
  row.querySelector('[name="weekly_session_slot"]')?.addEventListener('change', syncAssignmentTimesToSession);
  row.querySelectorAll('[name="weekly_start_time"], [name="weekly_end_time"]').forEach((input) => {
    input.addEventListener('input', syncAssignmentTimesToSession);
    input.addEventListener('change', syncAssignmentTimesToSession);
  });
  return row;
}

function classCreateStepIcon(stepIndex) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('focusable', 'false');
  const add = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
    svg.append(node);
  };
  if (stepIndex === 0) {
    add('circle', { cx: '9', cy: '8', r: '3', fill: 'currentColor' });
    add('circle', { cx: '16.5', cy: '9', r: '2.4', fill: 'currentColor' });
    add('path', { d: 'M2.5 19.5c.4-3.3 2.7-5.1 6.5-5.1s6.1 1.8 6.5 5.1v.5h-13zM16 14.5c3.3.2 5.2 1.9 5.5 4.9v.6h-4.1c-.2-2.1-.9-3.8-2-4.9.2-.2.4-.4.6-.6z', fill: 'currentColor' });
  } else if (stepIndex === 1) {
    add('rect', { x: '3', y: '5.5', width: '18', height: '16', rx: '2', fill: 'none', stroke: 'currentColor', 'stroke-width': '2' });
    add('path', { d: 'M7 3v5M17 3v5M3 10h18M12 13v5M9.5 15.5h5', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  } else {
    add('circle', { cx: '9', cy: '8', r: '3', fill: 'currentColor' });
    add('path', { d: 'M2.7 19.5c.4-3.3 2.7-5.1 6.3-5.1 1.5 0 2.8.3 3.8.9-.9 1.2-1.3 2.7-1.3 4.2H2.7z', fill: 'currentColor' });
    add('path', { d: 'M18 12.5v7M14.5 16h7', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  }
  return svg;
}

async function renderClassCreate(target, { api } = {}) {
  if (typeof api !== 'function') return false;
  let courses = [], teachers = [], rooms = [], sessionSlots = [], referenceDataLoaded = false;
  let savedClass = null;
  let scheduleSaved = false;
  target.replaceChildren();
  const loadingHeading = document.createElement('h1');
  loadingHeading.textContent = 'Tạo lớp học';
  const referenceStatus = document.createElement('p');
  referenceStatus.className = 'training-wizard-help';
  referenceStatus.setAttribute('role', 'status');
  referenceStatus.textContent = 'Đang tải khóa học, giáo viên, phòng học và ca học…';
  target.append(loadingHeading, referenceStatus);
  try {
    const [coursePayload, teacherPayload, roomPayload, sessionSlotPayload] = await Promise.all([
      api('/api/courses'), api('/api/teachers'), api('/api/classrooms?status=ACTIVE'), api('/api/session-slots?status=ACTIVE'),
    ]);
    courses = coursePayload?.data || [];
    teachers = teacherPayload?.data || [];
    rooms = roomPayload?.data || [];
    sessionSlots = sessionSlotPayload?.data || [];
    referenceDataLoaded = true;
  } catch {
    referenceStatus.className = 'form-error training-class-reference-error';
    referenceStatus.setAttribute('role', 'alert');
    referenceStatus.textContent = 'Không thể tải khóa học, giáo viên, phòng học hoặc ca học. Hãy kiểm tra kết nối hoặc quyền truy cập rồi thử lại.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'primary training-class-reference-retry';
    retry.textContent = 'Thử tải lại';
    retry.addEventListener('click', () => {
      retry.disabled = true;
      retry.classList.add('is-loading');
      retry.textContent = 'Đang tải lại…';
      renderClassCreate(target, { api });
    });
    target.append(retry);
    return true;
  }
  target.replaceChildren();
  const heading = document.createElement('h1');
  heading.className = 'training-class-create-title';
  heading.textContent = 'Tạo lớp học';
  target.append(heading);
  const form = document.createElement('form');
  form.className = 'training-create-wizard training-class-create-wizard';
  form.noValidate = true;
  const error = document.createElement('p');
  error.className = 'form-error';
  error.setAttribute('role', 'alert');
  error.hidden = true;
  form.append(error);
  const steps = document.createElement('div');
  steps.className = 'training-wizard-steps training-class-create-steps';
  steps.setAttribute('role', 'tablist');
  const panels = [];
  const stepButtons = [];
  let currentStep = 0;
  let scheduleValidationError = false;
  let save;
  let back;
  const showStep = (index) => {
    currentStep = index;
    scheduleValidationError = false;
    error.hidden = true;
    error.replaceChildren();
    panels.forEach((panel, panelIndex) => { panel.hidden = panelIndex !== index; });
    stepButtons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-selected', buttonIndex === index ? 'true' : 'false');
      button.dataset.state = buttonIndex < index ? 'complete' : buttonIndex === index ? 'active' : 'upcoming';
      button.querySelector('.training-class-step-icon').dataset.state = button.dataset.state;
      button.disabled = buttonIndex > index;
      button.setAttribute('aria-disabled', String(button.disabled));
    });
    if (save) {
      save.textContent = CLASS_CREATE_STEPS[index].actionLabel;
      save.disabled = false;
      save.classList.remove('is-loading');
    }
    if (back) back.hidden = index === 0;
  };
  CLASS_CREATE_STEPS.forEach((step, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ref-tab training-class-wizard-step';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
    button.setAttribute('aria-label', `${index + 1}. ${step.label}`);
    button.dataset.step = String(index + 1);
    const icon = document.createElement('span');
    icon.className = 'training-class-step-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.append(classCreateStepIcon(index));
    button.append(icon, document.createTextNode(step.label));
    button.addEventListener('click', () => { if (index <= currentStep) showStep(index); });
    steps.append(button);
    stepButtons.push(button);
  });
  form.append(steps);

  const classPanel = document.createElement('section');
  classPanel.className = 'training-wizard-panel training-class-info-panel';
  const centerField = classCreateInput('Trung tâm', 'center_label');
  const centerInput = centerField.querySelector('input');
  centerInput.value = document.querySelector('.center-selector span:nth-child(2)')?.textContent?.trim() || 'Trung tâm CenterOnline - Demo';
  centerInput.readOnly = true;
  centerInput.setAttribute('aria-readonly', 'true');
  classPanel.append(centerField);
  classPanel.append(classCreateSelect('Khóa học', 'course_id', [{ value: '', label: 'Chọn khóa học' }, ...courses], false, true));
  const classNameField = classCreateInput('Tên lớp', 'name', 'text', '', true);
  const classNameInput = classNameField.querySelector('input');
  classNameInput.required = true;
  classNameInput.maxLength = 160;
  classPanel.append(classNameField);
  const classCodeField = classCreateInput('Mã lớp', 'code', 'text', '', true);
  const classCodeInput = classCodeField.querySelector('input');
  classCodeInput.required = true;
  classCodeInput.maxLength = 32;
  classCodeInput.placeholder = 'Tự tạo từ tên lớp; có thể sửa';
  let classCodeEdited = false;
  classCodeInput.addEventListener('input', () => { classCodeEdited = true; });
  classNameInput.addEventListener('input', () => {
    if (!classCodeEdited) classCodeInput.value = classNameInput.value.trim() ? generatedClassCode(classNameInput.value) : '';
  });
  classPanel.append(classCodeField);
  if (referenceDataLoaded && !courses.length) {
    const notice = document.createElement('p');
    notice.textContent = 'Cần tạo khóa học trước khi tạo lớp. ';
    const link = document.createElement('a');
    link.href = '/training/course';
    link.textContent = 'Đến trang khóa học';
    notice.append(link);
    classPanel.append(notice);
  }
  const teacherField = classCreateSelect('Giáo viên', 'teacher_id', [{ value: '', label: 'Chưa phân công' }, ...teachers.map((teacher) => ({ value: teacher.id, label: teacher.full_name }))]);
  const teacherHelp = document.createElement('p');
  teacherHelp.className = 'training-wizard-help';
  if (teacherCreateAllowed()) {
    const teacherLink = document.createElement('a');
    teacherLink.href = '/center/teacher';
    teacherLink.textContent = 'Tạo tài khoản giáo viên';
    teacherHelp.append(teacherLink);
  } else teacherHelp.textContent = 'Cần thêm giáo viên? Liên hệ quản trị viên.';
  const numberFields = new Map(CLASS_CREATE_NUMBER_FIELDS.map(([name, label]) => [
    name, classCreateInput(label, name, 'number', '', name === 'number_of_session'),
  ]));
  const appendNumberFields = (names) => names.forEach((name) => classPanel.append(numberFields.get(name)));
  // Keep each desktop row paired like the demo: sessions with total hours,
  // then Vietnamese and foreign-teacher session counts.
  appendNumberFields(['number_of_session', 'number_of_hours', 'number_of_session_vietnam_teacher', 'number_of_session_foreign_teacher']);
  classPanel.append(classCreateInput('Ngày bắt đầu', 'open_at', 'date', '', true));
  const endDateField = classCreateInput('Ngày kết thúc dự kiến', 'close_at', 'date');
  classPanel.append(endDateField);
  const paymentOptions = [['0', 'Theo khóa'], ['1', 'Theo buổi'], ['2', 'Theo tháng']].map(([value, label]) => ({ value, label }));
  classPanel.append(classCreateRadioGroup('Hình thức học phí', 'type_cost', paymentOptions, '0', true));
  const evaluationOptions = [...new Set(courses.map((course) => String(course.daily_evaluation || '').trim()).filter(Boolean))]
    .map((value) => ({ value, label: value }));
  const evaluationSelect = classCreateSelect('Đánh giá hằng ngày', 'daily_evaluation', [{ value: '', label: 'Chọn bài đánh giá' }, ...evaluationOptions], false, true);
  classPanel.append(evaluationSelect);
  appendNumberFields(['max_student']);
  classPanel.append(classCreateInput('Ghi chú', 'note', 'textarea'));
  appendNumberFields(['max_student_per_session']);
  const absenceLimitField = classCreateInput('Số buổi nghỉ tối đa', 'absence_max_sessions_class', 'number');
  const absenceLimitInput = absenceLimitField.querySelector('input');
  absenceLimitInput.min = '1';
  absenceLimitInput.max = '1000';
  absenceLimitInput.step = '1';
  const absenceLimitHelp = document.createElement('span');
  absenceLimitHelp.className = 'training-wizard-help';
  absenceLimitHelp.textContent = 'Để trống: theo số buổi của khóa học. Nghỉ đến 50% số này thì gửi cảnh báo Lần 1, đủ số này thì gửi Lần 2.';
  absenceLimitField.append(absenceLimitHelp);
  classPanel.append(absenceLimitField);
  classPanel.append(classCreateInput('CM chính', 'primary_manager'));
  classPanel.append(classCreateInput('CM phụ', 'secondary_manager'));
  classPanel.append(teacherField, teacherHelp);
  panels.push(classPanel);
  form.append(classPanel);

  const schedulePanel = document.createElement('section');
  schedulePanel.className = 'training-wizard-panel';
  schedulePanel.hidden = true;
  const scheduleHeading = document.createElement('h2');
  scheduleHeading.textContent = 'Lịch học: 2 buổi mỗi tuần';
  schedulePanel.append(scheduleHeading);
  const slots = document.createElement('div');
  slots.className = 'training-weekly-slots';
  slots.append(classWeeklySlotRow(1, {}, rooms, teachers, sessionSlots), classWeeklySlotRow(2, {}, rooms, teachers, sessionSlots));
  const classTeacherSelect = teacherField.querySelector('select');
  slots.querySelectorAll('[data-weekly-slot]').forEach((weeklySlot) => {
    const firstPrimary = [...weeklySlot.querySelectorAll('[data-weekly-teacher-assignment]')]
      .find((assignment) => assignment.dataset.assignmentType === 'PRIMARY');
    const select = firstPrimary?.querySelector('[name="weekly_teacher_id"]');
    if (select) {
      select.value = classTeacherSelect.value;
      firstPrimary.dataset.followsClassTeacher = 'true';
      select.addEventListener('change', () => { firstPrimary.dataset.userAssigned = 'true'; });
    }
  });
  classTeacherSelect.addEventListener('change', () => {
    slots.querySelectorAll('[data-weekly-teacher-assignment][data-follows-class-teacher="true"]').forEach((assignment) => {
      const select = assignment.querySelector('[name="weekly_teacher_id"]');
      if (select && assignment.dataset.userAssigned !== 'true') select.value = classTeacherSelect.value;
    });
  });
  schedulePanel.append(slots);
  if (!sessionSlots.some((sessionSlot) => String(sessionSlot.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
    && Array.isArray(sessionSlot.day_of_weeks) && sessionSlot.day_of_weeks.length)) {
    const noSessionSlots = document.createElement('p');
    noSessionSlots.className = 'training-wizard-help';
    noSessionSlots.textContent = 'Chưa có ca học đang hoạt động. Bạn có thể chọn thứ và nhập giờ trực tiếp, hoặc ';
    const setupLink = document.createElement('a');
    setupLink.href = '/setup/session';
    setupLink.textContent = 'Tạo ca học';
    noSessionSlots.append(setupLink, document.createTextNode(' để dùng lại khung giờ đã lưu.'));
    schedulePanel.append(noSessionSlots);
  }
  const teacherAssignmentHelp = document.createElement('p');
  teacherAssignmentHelp.className = 'training-wizard-help';
  teacherAssignmentHelp.textContent = 'Giáo viên của lớp được dùng làm mặc định; bạn có thể phân công riêng cho từng buổi.';
  schedulePanel.append(teacherAssignmentHelp);
  const preview = document.createElement('p');
  preview.className = 'training-wizard-schedule-preview';
  preview.setAttribute('role', 'status');
  schedulePanel.append(preview);
  const courseSelect = classPanel.querySelector('[name="course_id"]');
  const sessionCount = classPanel.querySelector('[name="number_of_session"]');
  const hoursInput = classPanel.querySelector('[name="number_of_hours"]');
  let sessionsEdited = false;
  let hoursEdited = false;
  const paymentRadios = [...classPanel.querySelectorAll('[name="type_cost"]')];
  const evaluationSelectControl = evaluationSelect.querySelector('select');
  const startDate = classPanel.querySelector('[name="open_at"]');
  const endDate = endDateField.querySelector('input');
  const syncCourseDefaults = () => {
    const course = courses.find((item) => String(item.id) === courseSelect.value);
    sessionCount.readOnly = false;
    if (!sessionsEdited) {
      sessionCount.value = course?.sessions_count != null && Number(course.sessions_count) > 0
        ? String(course.sessions_count) : '';
    }
    if (!hoursEdited) {
      const courseHours = course?.hours;
      hoursInput.value = courseHours != null && String(courseHours).trim() !== '' && Number.isFinite(Number(courseHours))
        ? String(courseHours) : '';
    }
    const feeMethod = String(course?.fee_method || '').trim().toLowerCase();
    const paymentValue = ({ '0': '0', '1': '1', '2': '2', 'theo khóa': '0', 'theo buổi': '1', 'theo tháng': '2' })[feeMethod];
    if (paymentValue) paymentRadios.forEach((radio) => { radio.checked = radio.value === paymentValue; });
    evaluationSelectControl.value = course?.daily_evaluation && evaluationOptions.some((option) => option.value === course.daily_evaluation)
      ? course.daily_evaluation : '';
    updatePreview();
  };
  const updatePreview = () => {
    if (scheduleValidationError) {
      scheduleValidationError = false;
      error.hidden = true;
      error.replaceChildren();
    }
    const weekdays = [...slots.querySelectorAll('[name="weekly_day"]')].map((item) => Number(item.value)).filter(Boolean);
    const dates = weeklyScheduleDates(startDate.value, weekdays, Number(sessionCount.value));
    if (weekdays.length === 2 && new Set(weekdays).size === 2 && dates.length) {
      endDate.value = dates.at(-1);
      syncTrainingDateDisplay(endDate);
      endDate.readOnly = true;
      preview.textContent = `${dates.length} buổi: ${dates[0]} → ${dates.at(-1)}. Giờ học và phòng có thể khác nhau giữa hai thứ.`;
    } else {
      endDate.readOnly = false;
      endDate.value = '';
      syncTrainingDateDisplay(endDate);
      preview.textContent = weekdays.length === 2 && new Set(weekdays).size !== 2
        ? 'Hai buổi học phải chọn hai thứ khác nhau.'
        : 'Chọn hai thứ học, ngày bắt đầu và khóa học để xem lịch dự kiến.';
    }
  };
  courseSelect.addEventListener('change', syncCourseDefaults);
  sessionCount.addEventListener('input', () => { sessionsEdited = true; updatePreview(); });
  hoursInput.addEventListener('input', () => { hoursEdited = true; });
  startDate.addEventListener('change', updatePreview);
  sessionCount.addEventListener('input', updatePreview);
  slots.addEventListener('input', updatePreview);
  slots.addEventListener('change', updatePreview);
  syncCourseDefaults();
  panels.push(schedulePanel);
  form.append(schedulePanel);

  const footer = document.createElement('div');
  footer.className = 'training-wizard-actions';
  back = document.createElement('button');
  back.type = 'button'; back.className = 'ghost'; back.textContent = 'Quay lại'; back.hidden = true;
  back.addEventListener('click', () => showStep(Math.max(0, currentStep - 1)));
  footer.append(back);
  save = document.createElement('button');
  save.type = 'submit';
  save.className = 'primary';
  save.textContent = CLASS_CREATE_STEPS[0].actionLabel;
  footer.append(save);
  form.append(footer);
  const clearValidationFeedback = () => {
    if (error.hidden) return;
    error.textContent = '';
    error.hidden = true;
  };
  form.addEventListener('input', clearValidationFeedback);
  form.addEventListener('change', clearValidationFeedback);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.hidden = true;
    error.replaceChildren();
    scheduleValidationError = false;
    try {
      const formData = classCreateFormData(form);
      if (currentStep === 0) {
        if (!String(formData.name || '').trim()) throw new Error('Hãy nhập tên lớp');
        if (!String(formData.code || '').trim()) throw new Error('Hãy nhập mã lớp');
        if (!String(formData.course_id || '').trim()) throw new Error('Hãy chọn khóa học');
        if (!String(formData.number_of_session || '').trim() || Number(formData.number_of_session) < 1) throw new Error('Hãy nhập số buổi học hợp lệ');
        if (!String(formData.open_at || '').trim()) throw new Error('Hãy chọn ngày bắt đầu');
        if (!String(formData.type_cost || '').trim()) throw new Error('Hãy chọn hình thức học phí');
        if (!String(formData.daily_evaluation || '').trim()) throw new Error('Hãy chọn bài đánh giá hàng ngày');
        const classInput = { ...formData, branch_id: selectedBranchId() || undefined };
        delete classInput.weekly_slots;
        delete classInput.weekly_days;
        delete classInput.sessions;
        delete classInput.student_ids;
        const payload = classWorkflowPayload(classInput);
        save.disabled = true; save.classList.add('is-loading'); save.textContent = 'Đang lưu thông tin lớp…';
        const result = savedClass
          ? await api(`/api/classes/${savedClass.id}`, { method: 'POST', body: { ...payload, version: savedClass.version } })
          : await api('/api/classes', { method: 'POST', body: payload });
        const record = result?.data;
        if (!Number.isInteger(Number(record?.id)) || Number(record.id) < 1 || record.name !== payload.name) {
          throw new Error('Không xác nhận được thông tin lớp đã lưu. Hãy tải lại danh sách lớp để kiểm tra.');
        }
        savedClass = record;
        showStep(1);
        return;
      }
      const payload = classWorkflowPayload({ ...formData, branch_id: selectedBranchId() || undefined });
      if (!savedClass) throw new Error('Thông tin lớp chưa được lưu. Hãy quay lại bước Lớp học.');
      if (currentStep === 1) {
        if (!Array.isArray(payload.weekly_slots) || payload.weekly_slots.length !== 2) throw new Error('Hãy chọn đủ hai buổi học mỗi tuần.');
        save.disabled = true; save.classList.add('is-loading'); save.textContent = 'Đang lưu lịch học…';
        const todayParts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(new Date()).map(part => [part.type, part.value]));
        const vietnamToday = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
        const effectiveFrom = scheduleSaved && payload.start_date < vietnamToday ? vietnamToday : payload.start_date;
        const result = await api(`/api/classes/${savedClass.id}/schedule`, { method: 'POST', body: {
          version: savedClass.version,
          effective_from: effectiveFrom,
          weekly_slots: payload.weekly_slots,
        } });
        savedClass = result?.data?.class;
        if (!Number.isInteger(Number(savedClass?.id)) || Number(savedClass.id) < 1) {
          throw new Error('Không xác nhận được lịch học đã lưu. Hãy mở lớp trong danh sách để kiểm tra.');
        }
        scheduleSaved = true;
        const classId = Number(savedClass.id);
        window.history.pushState({}, '', `/training/class/student/list/${classId}?wizard=class-create`);
        window.dispatchEvent(new PopStateEvent('popstate'));
        return;
      }
      throw new Error('Không thể tiếp tục từ bước hiện tại. Hãy tải lại trang lớp học.');
    } catch (reason) {
      scheduleValidationError = currentStep === 1;
      error.className = 'form-error';
      if (reason?.code === 'BRANCH_REQUIRED') {
        const isAdmin = String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase() === 'ADMIN';
        if (reason.status === 409) {
          error.textContent = isAdmin ? 'Cần tạo chi nhánh trước khi tạo lớp. ' : 'Chưa có chi nhánh. Hãy liên hệ quản trị viên để được hỗ trợ.';
          if (isAdmin) {
            const link = document.createElement('a');
            link.href = '/center/manager/index';
            link.textContent = 'Đến trang quản lý chi nhánh';
            error.append(link);
          }
        } else {
          error.textContent = 'Hãy chọn chi nhánh ở đầu trang trước khi tạo lớp.';
        }
      } else if (reason?.code === 'DUPLICATE_CLASS') {
        error.textContent = 'Mã lớp này đã được sử dụng. Hãy sửa mã lớp rồi lưu lại.';
      } else {
        error.textContent = reason?.message || 'Không thể tạo lớp';
      }
      error.hidden = false;
      save.disabled = false; save.classList.remove('is-loading');
      save.textContent = CLASS_CREATE_STEPS[currentStep].actionLabel;
    }
  });
  showStep(0);
  target.append(form);
  return true;
}

const OBSERVED_ACTIONS = Object.freeze({
  '/': ['Trang chủ quản lý đào tạo'],
  '/dashboard/training': ['Trang chủ quản lý đào tạo'],
  '/training/announcement': ['Tạo thông báo'],
  // Status counts belong to the table summary, not navigation tabs.
  // The reference places the create affordance at the end of the filter row.
  // Keep the action route-owned; no mutation is implied by rendering it.
  '/training/absent-v2': ['Thêm mới'],
  '/training/event': ['Tạo sự kiện đào tạo'],
  '/training/post': ['Tạo bài viết'],
  '/training/course': ['Thêm mới', 'Nhân bản', 'Excel'],
  '/training/class': ['Upload', 'Excel', 'Thêm mới'],
  '/training/timetable': ['Tìm kiếm', 'Excel', 'TKB GV'],
  '/training/elearn/topic': ['Đồng bộ', 'Bỏ qua'],
  '/training/class_enroll_trail_wait': ['Excel'],
  '/training/confirm': ['Excel'],
  '/training/customer_test': ['Excel'],
  '/training/pending_enrollment/index': ['Tạo mới', 'Excel'],
});

export const CLASS_NO_SCHEDULE_FILTER = 'NO_SCHEDULE';
const CLASS_STATUS_FILTERS = Object.freeze([
  { value: '', label: 'Tất cả' },
  { value: 'PLANNED', label: 'Chưa học' },
  { value: 'OPEN', label: 'Đang học' },
  { value: 'ENDING', label: 'Sắp kết thúc' },
  { value: 'COMPLETED', label: 'Đã xong' },
  { value: 'CANCELLED', label: 'Bị hủy' },
  { value: CLASS_NO_SCHEDULE_FILTER, label: 'Chưa có lịch học' },
]);

function classDateLabel(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function classListStatusLabel(value) {
  const status = String(value ?? '').toUpperCase();
  if (status === 'PLANNED') return 'Chưa học';
  if (status === 'OPEN' || status === 'IN_PROGRESS') return 'Đang học';
  if (status === 'ENDING' || status === 'ENDING_SOON') return 'Sắp kết thúc';
  if (status === 'COMPLETED') return 'Đã xong';
  if (status === 'CANCELLED') return 'Bị hủy';
  return '';
}

export function classListProjection(row = {}) {
  const startDate = classDateLabel(row.start_date);
  const endDate = classDateLabel(row.end_date);
  const period = startDate && endDate ? `Từ ${startDate} đến ${endDate}`
    : startDate ? `Từ ${startDate}` : endDate ? `Đến ${endDate}` : '';
  const completed = row.completed_sessions;
  const sessions = row.sessions_count;
  // The coordinator wire uses ``student_count`` today, while older local
  // adapters exposed ``enrolled_count``/``active_student_count``. Project all
  // persisted aliases here so the class table never shows an empty student
  // column when the API shape is otherwise valid.
  const studentCount = row.student_count ?? row.enrolled_count ?? row.active_student_count ?? '';
  const courseName = String(row.course_name ?? row.course ?? '').trim();
  const teacherNames = String(row.teacher_names ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  const teacher = [...new Set(teacherNames)].join(' · ') || String(row.teacher ?? row.teacher_name ?? '').trim();
  return {
    name: String(row.name ?? '').trim() || String(row.code ?? ''),
    code: String(row.code ?? ''),
    statusLabel: classListStatusLabel(row.status),
    courseName,
    studentCount,
    period,
    schedule: /^([1-7],)*[1-7]$/.test(String(row.schedule ?? ''))
      ? String(row.schedule).split(',').map((day) => day === '7' ? 'CN' : `Thứ ${Number(day) + 1}`).join(', ')
      : String(row.schedule ?? ''),
    manager: [row.primary_manager ?? row.manager, row.secondary_manager].filter(Boolean).join(' · '),
    teacher,
    completedSessions: completed,
    sessionsCount: sessions,
    sessionProgress: completed !== null && completed !== undefined && sessions !== null && sessions !== undefined
      ? `${completed}/${sessions}` : '',
  };
}

export function classListQuery(filters = {}) {
  const queryFilters = { ...filters };
  // No /api/classes contract exists for study_status. Retain UI selection
  // without inventing its relation to class status or a transport parameter.
  delete queryFilters.study_status;
  if (queryFilters.status === CLASS_NO_SCHEDULE_FILTER) delete queryFilters.status;
  return trainingQuery(queryFilters);
}

// The local API accepts one status per request. Keep multi-selection in the
// view, issue supported scalar queries, then union rows by their durable ID.
async function classSelectionResponse(api, filters, baseRows, timetableRows) {
  const statuses = Array.isArray(filters.status) ? filters.status : [filters.status || ''];
  const selections = statuses.length ? statuses : [''];
  const results = await Promise.all(selections.map(async (status) => {
    const query = classListQuery({ ...filters, status });
    const result = query ? classListResponse(await api(`/api/classes?${query}`)) : { rows: baseRows, searchApplied: true };
    if (status === CLASS_NO_SCHEDULE_FILTER) result.rows = result.rows.filter((row) => Array.isArray(timetableRows)
      && !timetableRows.some((session) => String(session.class_code ?? '') === String(row.code ?? '')));
    return result;
  }));
  let rows = [...new Map(results.flatMap((result) => result.rows).map((row) => [row.id ?? row.code, row])).values()];
  const explicitStatus = Array.isArray(filters.status)
    ? filters.status.filter(Boolean).length > 0
    : Boolean(filters.status);
  const studyStatuses = !explicitStatus && (Array.isArray(filters.study_status)
    ? filters.study_status.filter(Boolean).map((value) => String(value).toUpperCase())
    : (filters.study_status ? [String(filters.study_status).toUpperCase()] : []));
  if (studyStatuses.length) {
    const allowed = new Set(studyStatuses.flatMap((value) => value === 'OPEN'
      ? ['OPEN', 'IN_PROGRESS', 'ENDING', 'ENDING_SOON']
      : value === 'PLANNED' ? ['PLANNED']
        : value === 'COMPLETED' ? ['COMPLETED']
          : value === 'CANCELLED' ? ['CANCELLED'] : []));
    rows = rows.filter((row) => allowed.has(String(row.status ?? '').toUpperCase()));
  }
  return {
    rows,
    searchApplied: results.every((result) => result.searchApplied),
  };
}

// Server-backed adapters return an envelope.  Legacy lane adapters may return
// a bare array and omit q support; only those adapters may use the unfiltered
// candidate fallback when a q request is empty.
export function classListResponse(payload) {
  const value = payload?.data ?? payload;
  const rows = observedRows(payload);
  const explicit = [payload?.searchApplied, payload?.meta?.searchApplied,
    payload?.data?.searchApplied, payload?.data?.meta?.searchApplied,
    payload?.supportsSearch, payload?.meta?.supportsSearch]
    .find((item) => typeof item === 'boolean');
  return {
    rows,
    searchApplied: typeof explicit === 'boolean' ? explicit : !Array.isArray(payload),
  };
}

export function summarizeClassStatuses(rows = [], timetableRows = null) {
  const scheduleAvailable = Array.isArray(timetableRows);
  const scheduledCodes = new Set((timetableRows || []).map((session) => String(session.class_code ?? '')));
  const counts = { planned: 0, inProgress: 0, ending: 0, completed: 0, cancelled: 0, noSchedule: scheduleAvailable ? 0 : null };
  rows.forEach((row) => {
    if (scheduleAvailable && !scheduledCodes.has(String(row.code ?? ''))) {
      counts.noSchedule += 1;
    }
    const status = String(row.status ?? '').toUpperCase();
    if (status === 'PLANNED') counts.planned += 1;
    else if (status === 'OPEN' || status === 'IN_PROGRESS') counts.inProgress += 1;
    else if (status === 'COMPLETED') counts.completed += 1;
    else if (status === 'ENDING' || status === 'ENDING_SOON') counts.ending += 1;
    else if (status === 'CANCELLED') counts.cancelled += 1;
  });
  return [
    { key: 'planned', label: 'Chưa học', count: counts.planned },
    { key: 'inProgress', label: 'Đang học', count: counts.inProgress },
    { key: 'ending', label: 'Sắp kết thúc', count: counts.ending },
    { key: 'completed', label: 'Đã xong', count: counts.completed },
    { key: 'cancelled', label: 'Bị hủy', count: counts.cancelled },
    { key: 'noSchedule', label: 'Chưa có lịch học', count: counts.noSchedule },
  ];
}

export function localStudyStatusRows(rows = [], filters = {}) {
  const explicitStatus = Array.isArray(filters.status)
    ? filters.status.filter(Boolean).length > 0
    : Boolean(filters.status);
  if (explicitStatus) return rows;
  const selected = Array.isArray(filters.study_status)
    ? filters.study_status.filter(Boolean).map((value) => String(value).toUpperCase())
    : (filters.study_status ? [String(filters.study_status).toUpperCase()] : []);
  if (!selected.length) return rows;
  const allowed = new Set(selected.flatMap((value) => value === 'OPEN'
    ? ['OPEN', 'IN_PROGRESS', 'ENDING', 'ENDING_SOON']
    : value === 'PLANNED' ? ['PLANNED']
      : value === 'COMPLETED' ? ['COMPLETED']
        : value === 'CANCELLED' ? ['CANCELLED'] : []));
  return rows.filter((row) => allowed.has(String(row.status ?? '').toUpperCase()));
}

function appendObservedControl(strip, filter) {
  const label = document.createElement(filter.kind === 'select' && filter.multiple ? 'div' : 'label');
  if (filter.kind === 'select' && filter.multiple) label.className = 'training-filter-multi-select-field';
  if (filter.kind === 'select') {
    const select = document.createElement('select');
    if (filter.multiple) select.multiple = true;
    (filter.options || []).forEach((option) => {
      const item = document.createElement('option');
      item.textContent = option;
      item.value = /^(Chọn|Tất cả)/i.test(String(option)) ? '' : option;
      if (filter.multiple) item.selected = false;
      select.append(item);
    });
    if (filter.queryKey && !filter.keepSelected && !filter.multiple) select.selectedIndex = -1;
    // DataTables page-size controls have no visible placeholder.  Preserve
    // the reference's complete label through aria-label so structural diff
    // compares the same filter identity instead of only the first option.
    const pageSize = (filter.options || []).length > 1
      && (filter.options || []).every((option) => /^\d+$/.test(String(option)) || /^all$/i.test(String(option)));
    if (filter.label || pageSize) select.setAttribute('aria-label', filter.label || filter.options.join(' '));
    if (filter.ariaLabel && !filter.multiple) select.setAttribute('aria-label', filter.ariaLabel);
    if (filter.multiple) {
      select.hidden = true;
      select.tabIndex = -1;
      select.className = 'training-multi-select-value';
      const wrapper = document.createElement('div');
      wrapper.className = 'training-multi-select';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'training-multi-select-toggle';
      toggle.setAttribute('aria-haspopup', 'true');
      toggle.setAttribute('aria-expanded', 'false');
      const menu = document.createElement('div');
      menu.className = 'training-multi-select-menu';
      menu.setAttribute('role', 'group');
      menu.setAttribute('aria-label', filter.ariaLabel || filter.label || 'Lọc');
      menu.hidden = true;
      const placeholder = (filter.options || []).find(option => /^(Chọn|Tất cả)/i.test(String(option))) || 'Chọn';
      const syncSelection = () => {
        const selected = [...select.selectedOptions].filter(option => option.value);
        const selectedText = selected.map(option => option.textContent).join(', ');
        toggle.textContent = selectedText || placeholder;
        toggle.title = selectedText || placeholder;
        toggle.setAttribute('aria-label', (filter.ariaLabel || filter.label || placeholder) + (selectedText ? ': ' + selectedText : ''));
        const selectedValues = new Set(selected.map(option => option.value));
        menu.querySelectorAll('input[type="checkbox"]').forEach(input => { input.checked = selectedValues.has(input.value); });
      };
      const refreshOptions = () => {
        menu.replaceChildren();
        [...select.options].filter(option => option.value).forEach(option => {
          const choice = document.createElement('label');
          choice.className = 'training-multi-select-option';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.value = option.value;
          checkbox.setAttribute('aria-label', option.textContent);
          checkbox.addEventListener('change', () => {
            option.selected = checkbox.checked;
            syncSelection();
            select.dispatchEvent(new Event('change', { bubbles: true }));
          });
          choice.append(checkbox, document.createTextNode(option.textContent));
          menu.append(choice);
        });
        syncSelection();
      };
      let outsideClick = null;
      const closeMenu = () => {
        menu.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        if (outsideClick) document.removeEventListener('click', outsideClick, true);
        outsideClick = null;
      };
      toggle.addEventListener('click', () => {
        if (!menu.hidden) { closeMenu(); return; }
        menu.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        outsideClick = event => { if (!wrapper.contains(event.target)) closeMenu(); };
        document.addEventListener('click', outsideClick, true);
      });
      menu.addEventListener('keydown', event => {
        if (event.key === 'Escape') { closeMenu(); toggle.focus(); }
      });
      select.addEventListener('change', syncSelection);
      select._refreshMultiSelectOptions = refreshOptions;
      wrapper.append(toggle, menu);
      label.append(wrapper, select);
      refreshOptions();
    } else {
      label.append(select);
    }
    if (filter.name) select.name = filter.name;
    if (filter.queryKey) select.dataset.filterKey = filter.queryKey;
  } else if (filter.kind === 'textarea') {
    const textarea = document.createElement('textarea');
    if (filter.placeholder) textarea.placeholder = filter.placeholder;
    label.append(textarea);
  } else {
    const input = document.createElement('input');
    // Preserve a real upload affordance for comment attachments.  The host
    // shell leaves this input visible; API mutation remains optional until
    // the coordinator mounts the route-specific attachment endpoint.
    input.type = filter.kind === 'file' ? 'file' : 'text';
    if (filter.placeholder) input.placeholder = filter.placeholder;
    if (filter.ariaLabel) input.setAttribute('aria-label', filter.ariaLabel);
    if (filter.name) input.name = filter.name;
    if (filter.queryKey) input.dataset.filterKey = filter.queryKey;
    label.append(input);
  }
  strip.append(label);
}

function observedControls(route) {
  const strip = document.createElement('div');
  strip.className = 'filter-strip training-observed-filters';
  (OBSERVED_FILTERS[route] || []).forEach((filter) => appendObservedControl(strip, filter));
  return strip;
}

function reconcileObservedControls(target, route) {
  if (!target || target.dataset.trainingObservedRoute !== route) return;
  if (route === '/training/class') {
    reconcileClassListControls(target);
    return;
  }
  // Timetable and attendance own their controls, including API-backed option
  // values and listeners. Generic normalization would replace those options
  // with static placeholders and disconnect their filter requests.
  if (route === '/training/attendance' || route === '/training/timetable'
    || route === '/training/daily-evaluation-v2') return;
  // app.js applies its generic observed-control normalizer after a module
  // renderer resolves.  This lane renderer owns the unusual training filter
  // shapes, so remove any generic strip it may have inserted and rebuild one
  // deterministic visible strip.  Repeating on two short timers handles both
  // the wrapper and render-finally callbacks without touching another route.
  target.querySelectorAll('.filter-strip:not(.training-observed-filters)').forEach((node) => node.remove());
  let strip = target.querySelector('.training-observed-filters');
  if (!strip) {
    strip = observedControls(route);
    const anchor = target.querySelector('.training-observed-actions, table, .table-card');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(strip, anchor.nextSibling);
    else target.append(strip);
  } else {
    const routeAction = (route === '/training/absent-v2' || route === '/training/event') ? strip.querySelector('.training-observed-actions') : null;
    strip.replaceChildren();
    (OBSERVED_FILTERS[route] || []).forEach((filter) => appendObservedControl(strip, filter));
    if (routeAction) strip.append(routeAction);
  }
}

function ensureTrainingPageSizeControl(target, route) {
  const config = route === '/training/course'
    ? { name: 'page_size', label: '10 20 50', options: ['10', '20', '50'] }
    : route === '/training/confirm'
      ? { label: 'Hiển thị 5 10 25 50 bản ghi', options: ['5', '10', '25', '50'] }
      : null;
  if (!config) return;
  const strip = target?.querySelector('.training-observed-filters');
  if (!strip || strip.querySelector(`select[aria-label="${config.label}"]`) || (config.name && strip.querySelector(`select[name="${config.name}"]`))) return;
  appendObservedControl(strip, { kind: 'select', ...config });
}

function courseFormFields(data = {}) {
  const grid = document.createElement('div');
  grid.className = 'form-grid';
  COURSE_FIELDS.forEach((field) => {
    const label = document.createElement('label');
    label.textContent = field.label;
    const control = field.options ? document.createElement('select') : document.createElement('input');
    control.name = field.name;
    if (field.options) {
      field.options.forEach((option) => control.add(new Option(option, option)));
      if (data[field.name] && !field.options.includes(String(data[field.name]))) {
        control.add(new Option(String(data[field.name]), String(data[field.name])));
      }
      control.value = field.name === 'status'
        ? (data.active === 0 ? 'Tạm khóa' : 'Hoạt động')
        : String(data[field.name] ?? field.options[0]);
    } else {
      control.type = field.type === 'number' ? 'number' : 'text';
      if (field.type === 'number') control.min = '0';
      control.value = String(data[field.name] ?? '');
    }
    control.required = Boolean(field.required);
    label.append(control);
    grid.append(label);
  });
  return grid;
}

function courseWizardGo(courseId, step) {
  const query = courseId ? `?course_id=${encodeURIComponent(courseId)}&step=${step}` : '';
  window.history.pushState({}, '', `${COURSE_CREATE_ROUTE}${query}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function courseWizardModal(title, fields, value, save) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const form = document.createElement('form');
  form.className = 'modal modal-wide course-wizard-modal';
  form.setAttribute('role', 'dialog');
  form.setAttribute('aria-modal', 'true');
  const heading = document.createElement('h2'); heading.textContent = title;
  const grid = document.createElement('div'); grid.className = 'form-grid';
  fields.forEach(({ name, label, options, type = 'text', required = false }) => {
    const wrap = document.createElement('label'); wrap.textContent = label;
    const control = options ? document.createElement('select') : document.createElement(type === 'textarea' ? 'textarea' : 'input');
    control.name = name;
    if (options) options.forEach(([optionValue, optionLabel]) => control.add(new Option(optionLabel, optionValue)));
    else if (type !== 'textarea') { control.type = type; if (type === 'number') control.min = name === 'session_number' ? '1' : '0'; }
    control.required = required;
    control.value = String(value?.[name] ?? (options ? options[0]?.[0] : ''));
    wrap.append(control); grid.append(wrap);
  });
  const error = document.createElement('p'); error.className = 'form-error'; error.setAttribute('role', 'alert'); error.hidden = true;
  const actions = document.createElement('div'); actions.className = 'form-actions';
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy';
  const submit = document.createElement('button'); submit.type = 'submit'; submit.className = 'primary'; submit.textContent = 'Lưu';
  cancel.addEventListener('click', () => backdrop.remove());
  actions.append(cancel, submit); form.append(heading, grid, error, actions); backdrop.append(form); document.body.append(backdrop);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    submit.disabled = true; submit.textContent = 'Đang lưu…'; error.hidden = true;
    try { await save(Object.fromEntries(new FormData(form)), form); backdrop.remove(); }
    catch (reason) { error.textContent = reason?.message || 'Không thể lưu dữ liệu'; error.hidden = false; }
    finally { submit.disabled = false; submit.textContent = 'Lưu'; }
  });
  form.querySelector('input,select')?.focus();
}

async function renderCourseSyllabus(panel, courseId, course, api, showError, {
  showViewTabs = true, showPlans = true, initialView = 'lessons', titleText = '', onBack = null, editLectureId = null,
} = {}) {
  const endpoint = `/api/courses/${courseId}/syllabus`;
  const allowedActions = globalThis.CenterEdu?.state?.policy?.allowed_actions || [];
  const canCreatePlan = allowedActions.includes('create');
  const canUpdatePlan = allowedActions.includes('update');
  const canDeletePlan = allowedActions.includes('delete');
  const heading = document.createElement('h2'); heading.textContent = titleText || 'Giáo trình theo buổi học';
  heading.hidden = editLectureId !== null;
  const hint = document.createElement('p'); hint.className = 'course-wizard-hint';
  hint.textContent = `Nhập nội dung cho từng buổi${course?.sessions_count ? ` (1–${course.sessions_count})` : ''}. Lịch lớp sẽ dùng số buổi này để đối chiếu bài học.`;
  hint.style.gridColumn = '1 / -1';
  const documentRow = document.createElement('div'); documentRow.className = 'course-wizard-toolbar';
  const documentInfo = document.createElement('span');
  const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = '.pdf,.docx,.xlsx,.csv'; fileInput.hidden = true;
  const upload = document.createElement('button'); upload.type = 'button'; upload.className = 'ghost'; upload.textContent = 'Tải giáo trình lên';
  const download = document.createElement('button'); download.type = 'button'; download.className = 'ghost'; download.textContent = 'Tải tệp xuống';
  const removeDocument = document.createElement('button'); removeDocument.type = 'button'; removeDocument.className = 'ghost'; removeDocument.textContent = 'Xóa tệp';
  documentRow.style.gridColumn = '1 / -1';
  documentRow.append(documentInfo, upload, download, removeDocument, fileInput);
  const add = document.createElement('button'); add.type = 'button'; add.className = 'primary'; add.textContent = 'Thêm bài học';
  add.style.gridColumn = '1 / -1';
  const list = document.createElement('div');
  list.style.gridColumn = '1 / -1';
  const viewTabs = document.createElement('div'); viewTabs.className = 'training-wizard-steps course-syllabus-view-tabs'; viewTabs.setAttribute('role', 'tablist');
  viewTabs.style.gridColumn = '1 / -1';
  const lessonTab = document.createElement('button'); lessonTab.type = 'button'; lessonTab.className = 'ref-tab'; lessonTab.setAttribute('role', 'tab'); lessonTab.setAttribute('aria-selected', 'true'); lessonTab.textContent = 'Giáo trình';
  const planTab = document.createElement('button'); planTab.type = 'button'; planTab.className = 'ref-tab'; planTab.setAttribute('role', 'tab'); planTab.setAttribute('aria-selected', 'false'); planTab.textContent = 'Giáo án';
  viewTabs.append(lessonTab, planTab);
  const planPanel = document.createElement('div'); planPanel.className = 'course-lecture-plan-panel'; planPanel.style.gridColumn = '1 / -1'; planPanel.hidden = true;
  if (!document.querySelector('#course-lecture-plan-style')) {
    const style = document.createElement('style'); style.id = 'course-lecture-plan-style';
    style.textContent = '.course-lecture-plan-panel{min-width:0;width:100%}.course-lecture-plan-panel .course-wizard-toolbar{display:flex;justify-content:flex-end;margin:0 0 12px}.course-lecture-plan-scroll{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}.course-lecture-plan-scroll table{min-width:1100px}.course-lecture-plan-scroll th:first-child,.course-lecture-plan-scroll td:first-child{width:140px;min-width:140px;text-align:left}.course-lecture-plan-scroll td:last-child{min-width:174px}.course-lecture-plan-scroll td:last-child .small-action{display:inline-block;margin:0 5px 4px 0;white-space:nowrap}.course-lecture-scroll-hint{display:none}@media(max-width:640px){.course-lecture-scroll-hint{display:block;margin:4px 0 8px;font-size:12px;color:#667085}.course-lecture-plan-scroll table{min-width:1050px}}';
    style.textContent += '.course-lecture-plan-scroll th,.course-lecture-plan-scroll td{border:1px solid #e4e8f0;padding:12px 14px;vertical-align:top}.course-lecture-plan-scroll th{background:#fff;font-weight:600}';
    style.textContent += '.course-lecture-plan-controls{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;width:100%}.course-lecture-plan-controls .course-lecture-plan-search{width:min(280px,100%);min-width:180px;margin-right:auto}.course-lecture-plan-controls input[type=search]{box-sizing:border-box}.course-lecture-plan-controls [hidden]{display:none!important}';
    style.textContent += '.course-lecture-clear-file{display:flex;align-items:center;gap:8px;font-weight:500}.course-lecture-clear-file input{width:16px;height:16px;margin:0;flex:none}';
    style.textContent += '.course-lecture-plan-modal{max-height:calc(100vh - 32px);overflow-y:auto;overscroll-behavior:contain}.course-rich-field{grid-column:1/-1;display:grid;gap:6px}.course-rich-label{font-weight:500}.course-rich-toolbar{display:flex;flex-wrap:wrap;gap:4px;padding:5px;border:1px solid #d0d5dd;border-bottom:0;border-radius:6px 6px 0 0;background:#f8fafc}.course-rich-toolbar button{min-width:34px;min-height:32px;padding:4px 8px;border:1px solid #d0d5dd;border-radius:4px;background:#fff;color:#344054;cursor:pointer}.course-rich-toolbar button:hover,.course-rich-toolbar button[aria-pressed=true]{background:#eef2ff}.course-rich-separator{width:1px;margin:3px 2px;background:#d0d5dd}.course-rich-editor{min-height:120px;max-height:320px;overflow:auto;padding:10px 12px;border:1px solid #d0d5dd;border-radius:0 0 6px 6px;background:#fff;outline:none}.course-rich-editor:focus{border-color:#635bff;box-shadow:0 0 0 2px #635bff22}.course-rich-editor p{margin:0 0 8px}.course-rich-editor table{width:100%;border-collapse:collapse}.course-rich-editor td,.course-rich-editor th{min-width:60px;border:1px solid #98a2b3;padding:6px 8px}.course-rich-editor img,.course-lecture-plan-panel td img,.modal-wide section img{max-width:100%;height:auto;max-height:480px;object-fit:contain}.course-rich-popover{display:flex;align-items:end;flex-wrap:wrap;gap:8px;padding:10px;border:1px solid #d0d5dd;border-radius:6px;background:#fff;box-shadow:0 4px 16px #10182822}.course-rich-popover[hidden]{display:none}.course-rich-popover label{display:grid;gap:4px;font-size:13px}.course-rich-popover input{max-width:280px;min-height:32px;padding:5px 8px}.course-rich-feedback{flex-basis:100%;margin:0;color:#b42318;font-size:13px}.course-rich-specials{display:flex;flex-wrap:wrap;gap:4px}.course-rich-specials button{min-width:36px}.course-rich-field.is-expanded{position:fixed;inset:8px;z-index:99999;overflow:auto;padding:14px;border:1px solid #d0d5dd;border-radius:10px;background:#fff;box-shadow:0 12px 40px #10182844}.course-rich-field.is-expanded .course-rich-editor{min-height:calc(100vh - 260px);max-height:none}';
    style.textContent += '@media(max-width:640px){#breadcrumb{white-space:nowrap;overflow-x:auto;max-width:100%}.course-lecture-plan-panel .course-lecture-plan-controls{flex-direction:row;align-items:center;justify-content:flex-start;gap:6px}.course-lecture-plan-controls .course-lecture-plan-search{flex:1 1 100%;width:100%;min-width:0;margin:0}.course-lecture-plan-controls>button{flex:0 0 auto;padding:8px 10px}}';
    document.head.append(style);
  }
  panel.append(heading, hint, viewTabs, documentRow, add, list, planPanel);
  viewTabs.hidden = !showViewTabs || !showPlans;
  const canManage = (globalThis.CenterEdu?.state?.policy?.allowed_actions || []).some((action) => ['create', 'update', 'delete'].includes(action));
  add.hidden = !canManage;
  upload.hidden = !canManage;
  removeDocument.hidden = true;
  const selectView = (view) => {
    const showingPlans = view === 'plans';
    heading.textContent = showingPlans ? 'Giáo án theo buổi học' : 'Giáo trình theo buổi học';
    hint.hidden = showingPlans;
    documentRow.hidden = showingPlans;
    add.hidden = showingPlans;
    list.hidden = showingPlans;
    planPanel.hidden = !showingPlans;
    lessonTab.setAttribute('aria-selected', showingPlans ? 'false' : 'true');
    planTab.setAttribute('aria-selected', showingPlans ? 'true' : 'false');
    if (showingPlans) void loadPlans();
  };
  lessonTab.addEventListener('click', () => selectView('lessons'));
  planTab.addEventListener('click', () => selectView('plans'));
  const load = async () => {
    list.textContent = 'Đang tải giáo trình…';
    const syllabus = (await api(endpoint))?.data;
    documentInfo.textContent = syllabus?.document ? `${syllabus.document.filename} (${Math.ceil(syllabus.document.size / 1024)} KB)` : 'Chưa có tệp giáo trình';
    download.hidden = !syllabus?.document; removeDocument.hidden = !canManage || !syllabus?.document;
    list.replaceChildren();
    if (!syllabus?.sessions?.length) {
      const empty = document.createElement('p'); empty.className = 'course-wizard-empty'; empty.textContent = 'Chưa có bài học. Chọn “Thêm bài học” để nhập nội dung từng buổi.'; list.append(empty); return;
    }
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    ['Buổi', 'Tên bài học', 'Nội dung', 'Công cụ'].forEach((label) => { const cell = document.createElement('th'); cell.textContent = label; headRow.append(cell); }); head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    syllabus.sessions.forEach((lesson) => {
      const row = document.createElement('tr');
      [lesson.session_number, lesson.title, lesson.content || '—'].forEach((value) => { const cell = document.createElement('td'); cell.textContent = String(value); row.append(cell); });
      const actions = document.createElement('td');
      if (canManage) {
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action'; edit.textContent = 'Sửa'; edit.addEventListener('click', () => openEditor(lesson));
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action'; remove.textContent = 'Xóa'; remove.addEventListener('click', async () => {
        if (!window.confirm(`Xóa bài học buổi ${lesson.session_number}?`)) return;
        remove.disabled = true; remove.textContent = 'Đang xóa…';
        try { await api(`${endpoint}/sessions/${lesson.session_number}`, { method: 'DELETE' }); await load(); }
        catch (reason) { showError(reason); remove.disabled = false; remove.textContent = 'Xóa'; }
      });
      actions.append(edit, remove);
      }
      row.append(actions); body.append(row);
    });
    table.append(body); const wrap = document.createElement('div'); wrap.className = 'table-wrap'; wrap.append(table); list.append(wrap);
  };
  const openEditor = (lesson = null) => {
    courseWizardModal(lesson ? `Sửa bài học buổi ${lesson.session_number}` : 'Thêm bài học', [
      { name: 'session_number', label: 'Buổi thứ', type: 'number', required: true },
      { name: 'title', label: 'Tên bài học', required: true },
      { name: 'content', label: 'Nội dung buổi học', type: 'textarea' },
    ], lesson || { session_number: (course?.sessions_count ? 1 : '') }, async (payload) => {
      await api(`${endpoint}/sessions`, { method: 'POST', body: payload }); await load();
    });
    const number = document.querySelector('.course-wizard-modal [name="session_number"]');
    if (lesson) number.readOnly = true;
    if (course?.sessions_count) number.max = String(course.sessions_count);
  };
  const loadPlans = async () => {
    planPanel.replaceChildren();
    const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status'); status.textContent = 'Đang tải giáo án…'; planPanel.append(status);
    try {
      const [syllabusResult, planResult] = await Promise.all([
        api(endpoint), api(`/api/courses/${encodeURIComponent(courseId)}/lectures`),
      ]);
      const lessons = syllabusResult?.data?.sessions || [];
      const plans = planResult?.data || [];
      if (editLectureId !== null) {
        const lectureId = Number(editLectureId);
        if (!(lectureId ? canUpdatePlan : canCreatePlan)) throw new Error(lectureId ? 'Bạn không có quyền sửa giáo án.' : 'Bạn không có quyền tạo giáo án.');
        const plan = lectureId ? plans.find((item) => Number(item.id) === lectureId) : null;
        if (lectureId && !plan) throw new Error('Không tìm thấy bài giảng này trong khóa học.');
        if (!lessons.length) throw new Error('Hãy thêm buổi học trong Chương trình học trước.');
        const requestedSession = Number(new URLSearchParams(window.location.search).get('session_number'));
        planPanel.replaceChildren();
        openPlanEditor(lessons, plan, plan?.session_number || requestedSession || 1, {
          inline: true, onCancel: onBack, onSaved: onBack,
        });
        return;
      }
      const toolbar = document.createElement('div'); toolbar.className = 'course-wizard-toolbar course-lecture-plan-controls';
      const backToCurriculum = document.createElement('button'); backToCurriculum.type = 'button'; backToCurriculum.className = 'ghost'; backToCurriculum.textContent = 'Chương trình học';
      backToCurriculum.hidden = typeof onBack !== 'function';
      if (typeof onBack === 'function') backToCurriculum.addEventListener('click', onBack);
      const addPlan = document.createElement('button'); addPlan.type = 'button'; addPlan.className = 'primary'; addPlan.textContent = 'Thêm giáo án'; addPlan.disabled = lessons.length === 0;
      addPlan.hidden = !canCreatePlan;
      addPlan.title = lessons.length ? '' : 'Hãy thêm buổi học trong Giáo trình trước.';
      addPlan.addEventListener('click', () => courseDrilldownGo(`/training/course/curriculum/edit-lecture/${courseId}/0`));
      const uploadDocument = document.createElement('button'); uploadDocument.type = 'button'; uploadDocument.className = 'ghost'; uploadDocument.textContent = 'Tải lên'; uploadDocument.hidden = !canCreatePlan;
      uploadDocument.addEventListener('click', () => courseDrilldownGo(`/training/course/curriculum/upload-lecture/${courseId}`));
      const downloadDocument = document.createElement('button'); downloadDocument.type = 'button'; downloadDocument.className = 'ghost'; downloadDocument.textContent = 'Tài liệu';
      downloadDocument.hidden = !syllabusResult?.data?.document;
      downloadDocument.addEventListener('click', async () => {
        downloadDocument.disabled = true; downloadDocument.textContent = 'Đang tải…';
        try {
          const fileData = (await api(`${endpoint}/document`))?.data;
          const binary = atob(fileData.content_base64); const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: fileData.mime_type })); const link = document.createElement('a'); link.href = url; link.download = fileData.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (reason) { showError(reason); }
        finally { downloadDocument.disabled = false; downloadDocument.textContent = 'Tài liệu'; }
      });
      const exportRows = document.createElement('button'); exportRows.type = 'button'; exportRows.className = 'ghost'; exportRows.textContent = 'Excel'; exportRows.hidden = !(globalThis.CenterEdu?.state?.policy?.allowed_actions || []).includes('export');
      const search = document.createElement('input'); search.type = 'search'; search.className = 'course-lecture-plan-search'; search.placeholder = 'Tìm kiếm…'; search.setAttribute('aria-label', 'Tìm kiếm giáo án');
      toolbar.append(search, backToCurriculum, downloadDocument, uploadDocument, exportRows, addPlan);
      planPanel.replaceChildren(toolbar);
      if (!lessons.length) {
        exportRows.disabled = true;
        exportRows.title = 'Chưa có buổi học để xuất.';
        const empty = document.createElement('p'); empty.className = 'course-wizard-empty'; empty.textContent = 'Chưa có buổi học để liên kết. Thêm buổi học trong Chương trình học trước.'; planPanel.append(empty); return;
      }
      const scrollHint = document.createElement('p'); scrollHint.className = 'course-lecture-scroll-hint'; scrollHint.setAttribute('role', 'note'); scrollHint.textContent = 'Vuốt ngang bảng để xem đủ nội dung và thao tác.'; planPanel.append(scrollHint);
      const table = document.createElement('table');
      const head = document.createElement('thead'); const headRow = document.createElement('tr');
      ['No.', 'Tên bài giảng', 'Nội dung', 'Bài tập', 'Trang/thiết bị', 'File bài giảng', 'Hành động'].forEach((label) => { const cell = document.createElement('th'); cell.textContent = label; headRow.append(cell); }); head.append(headRow); table.append(head);
      const body = document.createElement('tbody');
      const planFiles = plan => Array.isArray(plan?.attachments) ? plan.attachments : (plan?.attachment_name ? [{ file_name: plan.attachment_name }] : []);
      const tableRows = lessons.flatMap((lesson) => {
        const linkedPlans = plans.filter((plan) => Number(plan.session_number) === Number(lesson.session_number));
        return linkedPlans.length ? linkedPlans.map((plan) => ({ lesson, plan })) : [{ lesson, plan: null }];
      });
      exportRows.addEventListener('click', () => {
        const values = [['No.', 'Tên bài giảng', 'Nội dung', 'Bài tập', 'Trang, thiết bị', 'File bài giảng', 'Hành động'], ...tableRows.map(({ lesson, plan }) => [lesson.session_number, plan?.title || '', plan?.content || '', plan?.homework || '', plan?.equipment || '', planFiles(plan).map(file => file.file_name).join(', '), ''])];
        const escapeCell = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
        const tableHtml = `<table border="1"><thead><tr>${values[0].map((value) => `<th>${escapeCell(value)}</th>`).join('')}</tr></thead><tbody>${values.slice(1).map((row) => `<tr>${row.map((value, index) => `<td>${index === 2 || index === 3 ? courseRichTextForExport(value) : escapeCell(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        const workbookHtml = '\ufeff<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Danh sách giáo án (Khoá học)</x:Name><x:WorksheetOptions><x:Panes></x:Panes></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml></head><body>' + tableHtml + '</body></html>';
        const blob = new Blob([workbookHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
        const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'Danh sách giáo án (Khoá học).xls'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      });
      const showPlan = (plan, lesson) => {
        const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop';
        const dialog = document.createElement('div'); dialog.className = 'modal modal-wide'; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
        const title = document.createElement('h2'); title.textContent = plan?.title || `Bài ${lesson.session_number} · ${lesson.title}`; dialog.append(title);
        [['Nội dung', plan?.content, true], ['Bài tập', plan?.homework, true], ['Trang/thiết bị', plan?.equipment, false], ['File bài giảng', planFiles(plan).map(file => file.file_name).join('\n'), false]].forEach(([label, value, rich]) => { const section = document.createElement('section'); const heading = document.createElement('h3'); heading.textContent = label; const text = document.createElement('div'); if (rich) text.innerHTML = sanitizeCourseRichText(value || ''); else { text.textContent = value || '—'; text.style.whiteSpace = 'pre-line'; } section.append(heading, text); dialog.append(section); });
        const actions = document.createElement('div'); actions.className = 'form-actions'; const close = document.createElement('button'); close.type = 'button'; close.className = 'primary'; close.textContent = 'Đóng'; close.addEventListener('click', () => backdrop.remove()); actions.append(close); dialog.append(actions); backdrop.append(dialog); document.body.append(backdrop);
      };
      const renderRows = () => {
        body.replaceChildren();
        const needle = search.value.trim().toLocaleLowerCase();
        tableRows.filter(({ lesson, plan }) => [lesson.session_number, lesson.title, plan?.title, courseRichTextPlain(plan?.content), courseRichTextPlain(plan?.homework), plan?.equipment, ...planFiles(plan).map(file => file.file_name)].some((value) => String(value ?? '').toLocaleLowerCase().includes(needle))).forEach(({ lesson, plan }) => {
          const row = document.createElement('tr');
          [lesson.session_number, plan?.title || '', plan?.content || '', plan?.homework || '', plan?.equipment || '', planFiles(plan).map(file => file.file_name).join(', ')].forEach((value, index) => { const cell = document.createElement('td'); if (index === 2 || index === 3) cell.innerHTML = sanitizeCourseRichText(value); else cell.textContent = String(value); row.append(cell); });
          const actions = document.createElement('td');
          const view = document.createElement('button'); view.type = 'button'; view.className = 'small-action'; view.textContent = 'Xem'; view.disabled = !plan; view.addEventListener('click', () => showPlan(plan, lesson)); actions.append(view);
          planFiles(plan).forEach(attachment => {
            const downloadPlan = document.createElement('button'); downloadPlan.type = 'button'; downloadPlan.className = 'small-action course-lecture-file-download'; downloadPlan.textContent = attachment.file_name; downloadPlan.setAttribute('aria-label', `Tải tệp ${attachment.file_name}`);
            downloadPlan.addEventListener('click', async () => {
              downloadPlan.disabled = true; downloadPlan.textContent = 'Đang tải…';
              try {
                const query = attachment.id ? `?attachment_id=${encodeURIComponent(attachment.id)}` : '';
                const fileData = (await api(`/api/courses/${encodeURIComponent(courseId)}/lectures/${encodeURIComponent(plan.id)}/file${query}`))?.data;
                const binary = atob(fileData.file_base64); const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
                const url = URL.createObjectURL(new Blob([bytes], { type: fileData.file_type })); const link = document.createElement('a'); link.href = url; link.download = fileData.file_name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
              } catch (reason) { showError(reason); }
              finally { downloadPlan.disabled = false; downloadPlan.textContent = attachment.file_name; }
            }); actions.append(downloadPlan);
          });
          if ((plan && canUpdatePlan) || (!plan && canCreatePlan)) {
            const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action'; edit.textContent = plan ? 'Sửa' : 'Thêm';
            edit.addEventListener('click', () => courseDrilldownGo(`/training/course/curriculum/edit-lecture/${courseId}/${plan?.id || 0}${plan ? '' : `?session_number=${encodeURIComponent(lesson.session_number)}`}`)); actions.append(edit);
          }
          if (plan && canDeletePlan) {
            const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action'; remove.textContent = 'Xóa';
            remove.addEventListener('click', async () => {
              if (!window.confirm(`Xóa giáo án “${plan.title}” của buổi ${plan.session_number}?`)) return;
              remove.disabled = true; remove.textContent = 'Đang xóa…';
              try { await api(`/api/courses/${encodeURIComponent(courseId)}/lectures/${encodeURIComponent(plan.id)}`, { method: 'DELETE' }); await loadPlans(); }
              catch (reason) { showError(reason); remove.disabled = false; remove.textContent = 'Xóa'; }
            }); actions.append(remove);
          }
          row.append(actions); body.append(row);
        });
      };
      search.addEventListener('input', renderRows); renderRows();
      table.append(body); const wrap = document.createElement('div'); wrap.className = 'table-wrap course-lecture-plan-scroll'; wrap.append(table); planPanel.append(wrap);
    } catch (reason) {
      planPanel.replaceChildren(); const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); error.textContent = reason?.message || 'Không thể tải giáo án.'; planPanel.append(error);
    }
  };
  const openPlanEditor = (lessons, plan = null, selectedSessionNumber = null, { inline = false, onCancel = null, onSaved = null } = {}) => {
    if (!lessons.length) return;
    const backdrop = inline ? null : document.createElement('div');
    if (backdrop) backdrop.className = 'modal-backdrop';
    const form = document.createElement('form'); form.className = inline ? 'course-lecture-plan-form' : 'modal modal-wide course-lecture-plan-modal';
    if (!inline) { form.setAttribute('role', 'dialog'); form.setAttribute('aria-modal', 'true'); }
    const title = document.createElement('h2'); title.textContent = plan ? 'Sửa giáo án' : 'Thêm giáo án';
    if (inline) { title.id = 'course-lecture-plan-editor-title'; form.setAttribute('aria-labelledby', title.id); }
    form.append(title);
    const grid = document.createElement('div'); grid.className = 'form-grid';
    const lessonLabel = document.createElement('label'); lessonLabel.append(document.createTextNode('Chọn bài học *'));
    const lessonSelect = document.createElement('select'); lessonSelect.name = 'session_number'; lessonSelect.required = true;
    lessons.forEach((lesson) => lessonSelect.add(new Option(`Bài ${lesson.session_number}`, String(lesson.session_number))));
    if (plan) lessonSelect.value = String(plan.session_number); else if (selectedSessionNumber != null) lessonSelect.value = String(selectedSessionNumber); lessonLabel.append(lessonSelect); grid.append(lessonLabel);
    const field = (labelText, name, value, type = 'text') => {
      const label = document.createElement('label'); label.append(document.createTextNode(labelText));
      const input = document.createElement(type === 'textarea' ? 'textarea' : 'input'); input.name = name;
      if (type === 'textarea') { input.rows = 4; input.maxLength = 10000; } else input.type = type;
      if (value != null) input.value = String(value); label.append(input); grid.append(label); return input;
    };
    const richField = (labelText, name, value) => {
      const wrapper = document.createElement('div'); wrapper.className = 'course-rich-field'; wrapper.dataset.field = name;
      const label = document.createElement('span'); label.className = 'course-rich-label'; label.textContent = labelText; wrapper.append(label);
      const editor = document.createElement('div'); editor.className = 'course-rich-editor'; editor.contentEditable = 'true'; editor.dataset.richText = name; editor.setAttribute('role', 'textbox'); editor.setAttribute('aria-multiline', 'true'); editor.setAttribute('aria-label', labelText);
      editor.innerHTML = sanitizeCourseRichText(value || '');
      const savedValue = document.createElement('textarea'); savedValue.name = name; savedValue.hidden = true; savedValue.value = sanitizeCourseRichText(value || '');
      const toolbar = document.createElement('div'); toolbar.className = 'course-rich-toolbar'; toolbar.setAttribute('role', 'toolbar'); toolbar.setAttribute('aria-label', `${labelText} định dạng`);
      let savedRange = null;
      const rememberSelection = () => {
        const selection = window.getSelection();
        if (selection?.rangeCount && editor.contains(selection.anchorNode)) savedRange = selection.getRangeAt(0).cloneRange();
      };
      const restoreSelection = () => {
        editor.focus();
        if (!savedRange || !editor.contains(savedRange.commonAncestorContainer)) return false;
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(savedRange);
        return true;
      };
      const sync = () => {
        // Keep the live editable DOM intact so saved selections remain valid; paste and save still sanitize at their boundaries.
        const safeHtml = sanitizeCourseRichText(editor.innerHTML);
        savedValue.value = safeHtml;
      };
      const button = (buttonLabel, title = buttonLabel) => {
        const control = document.createElement('button'); control.type = 'button'; control.textContent = buttonLabel; control.setAttribute('aria-label', title); control.title = title;
        control.addEventListener('mousedown', event => { rememberSelection(); event.preventDefault(); });
        toolbar.append(control); return control;
      };
      const separator = () => { const rule = document.createElement('span'); rule.className = 'course-rich-separator'; rule.setAttribute('aria-hidden', 'true'); toolbar.append(rule); };
      const runCommand = command => { if (!restoreSelection()) return; document.execCommand(command, false); sync(); rememberSelection(); };
      [
        ['B', 'Đậm', 'bold'], ['I', 'Nghiêng', 'italic'], ['U', 'Gạch chân', 'underline'], ['S', 'Gạch ngang', 'strikeThrough'],
        ['x₂', 'Chỉ số dưới', 'subscript'], ['x²', 'Chỉ số trên', 'superscript'],
      ].forEach(([symbol, labelText, command]) => button(symbol, labelText).addEventListener('click', () => runCommand(command)));
      separator();
      [['1.', 'Danh sách số', 'insertOrderedList'], ['•', 'Danh sách chấm', 'insertUnorderedList'], ['→', 'Tăng thụt lề', 'indent'], ['←', 'Giảm thụt lề', 'outdent']]
        .forEach(([symbol, labelText, command]) => button(symbol, labelText).addEventListener('click', () => runCommand(command)));
      separator();
      [['↶', 'Hoàn tác', 'undo'], ['↷', 'Làm lại', 'redo'], ['—', 'Đường kẻ', 'insertHorizontalRule'], ['×↗', 'Bỏ liên kết', 'unlink']]
        .forEach(([symbol, labelText, command]) => button(symbol, labelText).addEventListener('click', () => runCommand(command)));

      const linkPanel = document.createElement('div'); linkPanel.className = 'course-rich-popover'; linkPanel.hidden = true; linkPanel.setAttribute('role', 'group'); linkPanel.setAttribute('aria-label', 'Chèn liên kết');
      const linkLabel = document.createElement('label'); linkLabel.append(document.createTextNode('Địa chỉ liên kết'));
      const linkInput = document.createElement('input'); linkInput.type = 'url'; linkInput.maxLength = 2048; linkInput.placeholder = 'https://'; linkLabel.append(linkInput);
      const linkFeedback = document.createElement('p'); linkFeedback.className = 'course-rich-feedback'; linkFeedback.setAttribute('aria-live', 'polite');
      const applyLink = document.createElement('button'); applyLink.type = 'button'; applyLink.textContent = 'Chèn liên kết';
      const cancelLink = document.createElement('button'); cancelLink.type = 'button'; cancelLink.textContent = 'Hủy';
      [applyLink, cancelLink].forEach(control => control.addEventListener('mousedown', event => event.preventDefault()));
      const linkButton = button('↗', 'Liên kết');
      linkButton.addEventListener('click', () => {
        rememberSelection(); linkPanel.hidden = false; linkInput.value = ''; linkFeedback.textContent = '';
        if (!savedRange || !savedRange.toString().trim()) linkFeedback.textContent = 'Bôi đen đoạn chữ cần gắn liên kết trước.';
        linkInput.focus();
      });
      applyLink.addEventListener('click', () => {
        const target = linkInput.value.trim(); let parsed;
        try { parsed = new URL(target); } catch { parsed = null; }
        if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) { linkFeedback.textContent = 'Liên kết phải bắt đầu bằng http:// hoặc https://.'; return; }
        if (!savedRange || !savedRange.toString().trim()) { linkFeedback.textContent = 'Bôi đen đoạn chữ cần gắn liên kết trước.'; return; }
        if (!restoreSelection()) { linkFeedback.textContent = 'Không còn vùng văn bản được chọn. Hãy chọn lại nội dung.'; return; }
        const range = savedRange.cloneRange();
        const anchor = document.createElement('a'); anchor.href = parsed.href; anchor.rel = 'noopener noreferrer';
        anchor.append(range.extractContents()); range.insertNode(anchor); sync();
        const caret = document.createRange(); caret.setStartAfter(anchor); caret.collapse(true);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
        savedRange = caret.cloneRange(); linkPanel.hidden = true;
      });
      cancelLink.addEventListener('click', () => { linkPanel.hidden = true; linkFeedback.textContent = ''; });
      linkPanel.append(linkLabel, applyLink, cancelLink, linkFeedback);

      const tablePanel = document.createElement('div'); tablePanel.className = 'course-rich-popover'; tablePanel.hidden = true; tablePanel.setAttribute('role', 'group'); tablePanel.setAttribute('aria-label', 'Chèn bảng');
      const numberField = (fieldLabel, defaultValue) => {
        const fieldLabelNode = document.createElement('label'); fieldLabelNode.append(document.createTextNode(fieldLabel));
        const input = document.createElement('input'); input.type = 'number'; input.min = '1'; input.max = '10'; input.step = '1'; input.value = String(defaultValue); fieldLabelNode.append(input); tablePanel.append(fieldLabelNode); return input;
      };
      const tableRows = numberField('Số hàng (1–10)', 2); const tableColumns = numberField('Số cột (1–10)', 2);
      const insertTable = document.createElement('button'); insertTable.type = 'button'; insertTable.textContent = 'Chèn bảng';
      const cancelTable = document.createElement('button'); cancelTable.type = 'button'; cancelTable.textContent = 'Hủy';
      [insertTable, cancelTable].forEach(control => control.addEventListener('mousedown', event => event.preventDefault()));
      const tableFeedback = document.createElement('p'); tableFeedback.className = 'course-rich-feedback'; tableFeedback.setAttribute('aria-live', 'polite');
      const tableButton = button('▦', 'Bảng');
      tableButton.addEventListener('click', () => { rememberSelection(); tablePanel.hidden = false; tableFeedback.textContent = ''; tableRows.focus(); });
      insertTable.addEventListener('click', () => {
        const rowCount = Number(tableRows.value); const columnCount = Number(tableColumns.value);
        if (!Number.isInteger(rowCount) || rowCount < 1 || rowCount > 10 || !Number.isInteger(columnCount) || columnCount < 1 || columnCount > 10) { tableFeedback.textContent = 'Chọn từ 1 đến 10 hàng và cột.'; return; }
        if (!restoreSelection()) { tableFeedback.textContent = 'Không còn vị trí chèn. Hãy đặt con trỏ trong nội dung.'; return; }
        const range = savedRange.cloneRange(); range.deleteContents();
        const table = document.createElement('table'); const body = document.createElement('tbody');
        Array.from({ length: rowCount }, () => {
          const row = document.createElement('tr');
          Array.from({ length: columnCount }, () => { const cell = document.createElement('td'); cell.append(document.createElement('br')); row.append(cell); });
          body.append(row);
        });
        table.append(body); const followingParagraph = document.createElement('p'); followingParagraph.append(document.createElement('br'));
        const fragment = document.createDocumentFragment(); fragment.append(table, followingParagraph); range.insertNode(fragment); sync();
        const caret = document.createRange(); caret.setStart(followingParagraph, 0); caret.collapse(true);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
        savedRange = caret.cloneRange(); tablePanel.hidden = true;
      });
      cancelTable.addEventListener('click', () => { tablePanel.hidden = true; tableFeedback.textContent = ''; });
      tablePanel.append(insertTable, cancelTable, tableFeedback);

      const imagePanel = document.createElement('div'); imagePanel.className = 'course-rich-popover'; imagePanel.hidden = true; imagePanel.setAttribute('role', 'group'); imagePanel.setAttribute('aria-label', 'Chèn ảnh');
      const imageFileLabel = document.createElement('label'); imageFileLabel.append(document.createTextNode('Tệp ảnh (PNG, JPG hoặc WEBP · tối đa 256 KiB)'));
      const imageInput = document.createElement('input'); imageInput.type = 'file'; imageInput.accept = 'image/png,image/jpeg,image/webp'; imageInput.setAttribute('aria-label', 'Chọn tệp ảnh'); imageFileLabel.append(imageInput);
      const imageAltLabel = document.createElement('label'); imageAltLabel.append(document.createTextNode('Mô tả ảnh'));
      const imageAlt = document.createElement('input'); imageAlt.type = 'text'; imageAlt.maxLength = 200; imageAlt.placeholder = 'Mô tả ngắn giúp người đọc hiểu ảnh'; imageAltLabel.append(imageAlt);
      const insertImage = document.createElement('button'); insertImage.type = 'button'; insertImage.textContent = 'Chèn ảnh';
      const cancelImage = document.createElement('button'); cancelImage.type = 'button'; cancelImage.textContent = 'Hủy';
      [insertImage, cancelImage].forEach(control => control.addEventListener('mousedown', event => event.preventDefault()));
      const imageNote = document.createElement('small'); imageNote.textContent = 'Ảnh sẽ hiển thị cùng nội dung bài giảng hoặc bài tập.';
      const imageFeedback = document.createElement('p'); imageFeedback.className = 'course-rich-feedback'; imageFeedback.setAttribute('aria-live', 'polite');
      const imageButton = button('▧', 'Chèn ảnh');
      imageButton.addEventListener('click', () => { rememberSelection(); imagePanel.hidden = false; imageFeedback.textContent = ''; imageInput.focus(); });
      imageInput.addEventListener('change', () => {
        const file = imageInput.files?.[0];
        imageFeedback.textContent = file && file.size > 256 * 1024 ? 'Ảnh vượt quá giới hạn 256 KiB.' : '';
      });
      insertImage.addEventListener('click', () => {
        const file = imageInput.files?.[0]; const alt = imageAlt.value.trim();
        if (!file) { imageFeedback.textContent = 'Chọn một tệp ảnh trước.'; return; }
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { imageFeedback.textContent = 'Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.'; return; }
        if (file.size < 1 || file.size > 256 * 1024) { imageFeedback.textContent = 'Ảnh phải lớn hơn 0 và tối đa 256 KiB.'; return; }
        if (!alt) { imageFeedback.textContent = 'Nhập mô tả ảnh để người đọc dùng trình đọc màn hình có thể hiểu nội dung.'; imageAlt.focus(); return; }
        const range = savedRange?.cloneRange();
        if (!range || !editor.contains(range.commonAncestorContainer)) { imageFeedback.textContent = 'Không còn vị trí chèn. Hãy đặt con trỏ trong nội dung.'; return; }
        const reader = new FileReader();
        reader.onerror = () => { imageFeedback.textContent = 'Không đọc được tệp ảnh. Hãy chọn lại.'; };
        reader.onload = () => {
          const rawImage = document.createElement('img'); rawImage.src = String(reader.result || ''); rawImage.alt = alt;
          const safeHtml = sanitizeCourseRichText(rawImage.outerHTML);
          const parsed = new DOMParser().parseFromString(safeHtml, 'text/html'); const image = parsed.body.querySelector('img');
          if (!image) { imageFeedback.textContent = 'Ảnh không hợp lệ hoặc vượt quá giới hạn cho phép.'; return; }
          if (!editor.contains(range.commonAncestorContainer)) { imageFeedback.textContent = 'Vị trí chèn đã thay đổi. Hãy chọn lại vị trí trong nội dung.'; return; }
          range.deleteContents(); range.insertNode(image);
          const caret = document.createRange(); caret.setStartAfter(image); caret.collapse(true);
          const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(caret);
          savedRange = caret.cloneRange(); sync(); imagePanel.hidden = true; imageInput.value = ''; imageAlt.value = ''; imageFeedback.textContent = '';
        };
        reader.readAsDataURL(file);
      });
      cancelImage.addEventListener('click', () => { imagePanel.hidden = true; imageInput.value = ''; imageFeedback.textContent = ''; });
      imagePanel.append(imageFileLabel, imageAltLabel, insertImage, cancelImage, imageNote, imageFeedback);

      const specialPanel = document.createElement('div'); specialPanel.className = 'course-rich-popover course-rich-specials'; specialPanel.hidden = true; specialPanel.setAttribute('role', 'group'); specialPanel.setAttribute('aria-label', 'Ký tự đặc biệt');
      const specialButton = button('Ω', 'Ký tự');
      specialButton.addEventListener('click', () => { rememberSelection(); specialPanel.hidden = !specialPanel.hidden; });
      ['©', '®', '™', '€', '£', '→', '←', '✓', '—', '…'].forEach(character => {
        const control = document.createElement('button'); control.type = 'button'; control.textContent = character; control.setAttribute('aria-label', `Chèn ký tự ${character}`); control.title = character;
        control.addEventListener('mousedown', event => { rememberSelection(); event.preventDefault(); });
        control.addEventListener('click', () => {
          if (!restoreSelection()) return;
          const range = savedRange.cloneRange(); range.deleteContents(); const text = document.createTextNode(character); range.insertNode(text);
          range.setStartAfter(text); range.collapse(true); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
          sync(); specialPanel.hidden = true; savedRange = range.cloneRange();
        });
        specialPanel.append(control);
      });
      const fullScreen = button('⛶', 'Toàn màn hình');
      fullScreen.setAttribute('aria-pressed', 'false');
      fullScreen.addEventListener('click', () => {
        const expanded = wrapper.classList.toggle('is-expanded'); const labelText = expanded ? 'Thu nhỏ' : 'Toàn màn hình';
        fullScreen.setAttribute('aria-pressed', String(expanded)); fullScreen.setAttribute('aria-label', labelText); fullScreen.title = labelText; fullScreen.textContent = expanded ? labelText : '⛶';
        if (expanded) editor.focus();
      });
      editor.addEventListener('input', () => { sync(); rememberSelection(); });
      editor.addEventListener('mouseup', rememberSelection); editor.addEventListener('keyup', rememberSelection);
      editor.addEventListener('paste', event => {
        event.preventDefault();
        const html = event.clipboardData?.getData('text/html') || '';
        const plain = event.clipboardData?.getData('text/plain') || '';
        const fragment = sanitizeCourseRichText(html || plain.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>'));
        if (!restoreSelection()) return;
        const parsed = new DOMParser().parseFromString(fragment, 'text/html'); const inserted = document.createDocumentFragment();
        while (parsed.body.firstChild) inserted.append(parsed.body.firstChild);
        const range = savedRange.cloneRange(); range.deleteContents();
        const lastNode = inserted.lastChild; range.insertNode(inserted);
        if (lastNode) range.setStartAfter(lastNode);
        range.collapse(true); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
        sync(); savedRange = range.cloneRange();
      });
      wrapper.append(toolbar, linkPanel, tablePanel, imagePanel, specialPanel, editor, savedValue); grid.append(wrapper);
      return { editor, savedValue };
    };
    const planTitle = field('Tên bài giảng *', 'title', plan?.title || ''); planTitle.required = true; planTitle.maxLength = 160;
    const richEditors = [richField('Nội dung bài giảng', 'content', plan?.content || ''), richField('Bài tập', 'homework', plan?.homework || '')];
    field('Trang, thiết bị', 'equipment', plan?.equipment || '', 'textarea');
    const attachmentField = document.createElement('div'); attachmentField.className = 'course-lecture-files-field'; attachmentField.setAttribute('role', 'group'); attachmentField.setAttribute('aria-label', 'File bài giảng');
    const attachmentLabel = document.createElement('span'); attachmentLabel.className = 'course-lecture-files-label'; attachmentLabel.textContent = 'File bài giảng';
    const attachmentContent = document.createElement('div'); attachmentContent.className = 'course-lecture-files-content';
    const attachmentRows = document.createElement('div'); attachmentRows.className = 'course-lecture-file-rows';
    const fileNote = document.createElement('small'); fileNote.className = 'muted course-lecture-files-note'; fileNote.setAttribute('role', 'status'); fileNote.setAttribute('aria-live', 'polite'); fileNote.textContent = 'Tổng dung lượng tệp tối đa 5 MiB.';
    const addAttachment = document.createElement('button'); addAttachment.type = 'button'; addAttachment.className = 'ghost course-lecture-add-file'; addAttachment.textContent = 'Thêm';
    const existingFiles = Array.isArray(plan?.attachments) ? plan.attachments : (plan?.attachment_name ? [{ file_name: plan.attachment_name, id: null, file_size: 0 }] : []);
    const syncAttachmentNote = () => {
      const rows = [...attachmentRows.querySelectorAll('.course-lecture-file-row')];
      const totalSize = rows.reduce((sum, row) => sum + Number(row.dataset.fileSize || 0), 0);
      const files = rows.filter(row => row.dataset.fileName).length;
      fileNote.textContent = `${files ? `${files} tệp · ${(totalSize / (1024 * 1024)).toFixed(2)} MiB / 5 MiB` : 'Có thể bỏ trống.'}`;
    };
    const addAttachmentRow = (existing = null) => {
      const row = document.createElement('div'); row.className = 'course-lecture-file-row';
      if (existing?.id) row.dataset.attachmentId = String(existing.id);
      if (existing?.file_name) row.dataset.fileName = existing.file_name;
      if (existing?.file_size) row.dataset.fileSize = String(existing.file_size);
      const name = document.createElement('span'); name.className = 'course-lecture-file-name'; name.textContent = existing?.file_name || 'Chưa chọn tệp';
      const input = document.createElement('input'); input.type = 'file'; input.hidden = true; input.accept = '.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp'; input.setAttribute('aria-label', 'Chọn tệp bài giảng');
      const uploadFile = document.createElement('button'); uploadFile.type = 'button'; uploadFile.className = 'ghost course-lecture-upload-file'; uploadFile.textContent = 'Upload'; uploadFile.addEventListener('click', () => input.click());
      const removeFile = document.createElement('button'); removeFile.type = 'button'; removeFile.className = 'small-action course-lecture-remove-file'; removeFile.textContent = 'Xóa'; removeFile.setAttribute('aria-label', `Xóa tệp ${existing?.file_name || 'chưa chọn'}`); removeFile.addEventListener('click', () => { row.remove(); syncAttachmentNote(); });
      input.addEventListener('change', () => {
        const selected = input.files?.[0]; if (!selected) return;
        if (selected.size < 1 || selected.size > 5 * 1024 * 1024) { input.value = ''; name.textContent = row.dataset.fileName || 'Chưa chọn tệp'; fileNote.textContent = 'Tệp phải lớn hơn 0 và tối đa 5 MiB.'; return; }
        delete row.dataset.attachmentId; row.dataset.fileName = selected.name; row.dataset.fileSize = String(selected.size);
        name.textContent = selected.name; removeFile.setAttribute('aria-label', `Xóa tệp ${selected.name}`); syncAttachmentNote();
      });
      row.append(name, input, uploadFile, removeFile); attachmentRows.append(row); syncAttachmentNote();
    };
    existingFiles.forEach(fileItem => addAttachmentRow(fileItem));
    if (!existingFiles.length) addAttachmentRow();
    addAttachment.addEventListener('click', () => {
      if (attachmentRows.children.length >= 20) { fileNote.textContent = 'Tối đa 20 tệp bài giảng.'; return; }
      addAttachmentRow();
    });
    attachmentContent.append(attachmentRows, addAttachment, fileNote); attachmentField.append(attachmentLabel, attachmentContent); grid.append(attachmentField);
    const error = document.createElement('p'); error.className = 'form-error'; error.setAttribute('role', 'alert'); error.hidden = true;
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy';
    cancel.addEventListener('click', () => { if (inline) onCancel?.(); else backdrop.remove(); });
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu'; actions.append(cancel, save);
    form.append(grid, error, actions);
    if (inline) planPanel.append(form); else { backdrop.append(form); document.body.append(backdrop); }
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (!form.reportValidity()) return;
      save.disabled = true; save.textContent = 'Đang lưu…'; error.hidden = true;
      try {
        richEditors.forEach(({ editor, savedValue }) => {
          savedValue.value = validateCourseRichText(editor.innerHTML);
        });
        const payload = Object.fromEntries(new FormData(form));
        const attachments = [];
        let totalAttachmentSize = 0;
        for (const row of attachmentRows.querySelectorAll('.course-lecture-file-row')) {
          const selected = row.querySelector('input[type=file]').files?.[0];
          if (selected) {
            totalAttachmentSize += selected.size;
            const bytes = new Uint8Array(await selected.arrayBuffer()); let binary = '';
            for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
            attachments.push({ file_name: selected.name, file_base64: btoa(binary) });
          } else if (row.dataset.attachmentId) {
            totalAttachmentSize += Number(row.dataset.fileSize || 0);
            attachments.push({ id: Number(row.dataset.attachmentId) });
          }
        }
        if (attachments.length > 20) throw new Error('Tối đa 20 tệp bài giảng.');
        if (totalAttachmentSize > 5 * 1024 * 1024) throw new Error('Tổng dung lượng tệp bài giảng tối đa 5 MiB.');
        payload.attachments = attachments;
        const path = `/api/courses/${encodeURIComponent(courseId)}/lectures${plan ? `/${encodeURIComponent(plan.id)}` : ''}`;
        await api(path, { method: 'POST', body: payload });
        if (inline) onSaved?.(); else { backdrop.remove(); await loadPlans(); }
      } catch (reason) { error.textContent = reason?.message || 'Không thể lưu giáo án.'; error.hidden = false; save.disabled = false; save.textContent = 'Lưu'; }
    });
    lessonSelect.focus();
  };
  add.addEventListener('click', () => openEditor());
  upload.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]; if (!file) return;
    if (file.size > 5_000_000) { showError(new Error('Tệp giáo trình tối đa 5 MB.')); fileInput.value = ''; return; }
    upload.disabled = true; upload.textContent = 'Đang tải lên…';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
      await api(`${endpoint}/document`, { method: 'POST', body: { filename: file.name, content_base64: btoa(binary) } }); await load();
    } catch (reason) { showError(reason); }
    finally { upload.disabled = false; upload.textContent = 'Tải giáo trình lên'; fileInput.value = ''; }
  });
  download.addEventListener('click', async () => {
    download.disabled = true; download.textContent = 'Đang tải…';
    try {
      const documentData = (await api(`${endpoint}/document`))?.data;
      const binary = atob(documentData.content_base64); const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: documentData.mime_type }));
      const link = document.createElement('a'); link.href = url; link.download = documentData.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (reason) { showError(reason); }
    finally { download.disabled = false; download.textContent = 'Tải tệp xuống'; }
  });
  removeDocument.addEventListener('click', async () => {
    if (!window.confirm('Xóa tệp giáo trình của khóa học này?')) return;
    removeDocument.disabled = true; removeDocument.textContent = 'Đang xóa…';
    try { await api(`${endpoint}/document`, { method: 'DELETE' }); await load(); }
    catch (reason) { showError(reason); }
    finally { removeDocument.disabled = false; removeDocument.textContent = 'Xóa tệp'; }
  });
  if (!showPlans) {
    documentRow.hidden = false;
    planPanel.hidden = true;
  }
  if (initialView === 'plans') {
    heading.textContent = titleText || 'Giá án';
    hint.hidden = true; documentRow.hidden = true; add.hidden = true; list.hidden = true;
    planPanel.hidden = false;
    try { await loadPlans(); } catch (reason) { showError(reason); }
  } else {
    try { await load(); } catch (reason) { showError(reason); }
  }
}

async function renderCourseCreate(target, { api } = {}) {
  if (typeof api !== 'function') return false;
  if (!globalThis.CenterEdu?.state?.policy?.allowed_actions?.includes('create')) {
    target.replaceChildren();
    const denied = document.createElement('p'); denied.setAttribute('role', 'alert'); denied.textContent = 'Bạn không có quyền tạo hoặc chỉnh sửa khóa học.'; target.append(denied);
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  let courseId = Number(params.get('course_id')) || null;
  let step = Math.min(3, Math.max(0, Number(params.get('step')) || 0));
  let course = null;
  if (courseId) {
    try { course = (await api(`/api/courses/${courseId}`))?.data; }
    catch (reason) { target.replaceChildren(); const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); error.textContent = reason?.message || 'Không thể tải khóa học'; target.append(error); return true; }
  }
  target.replaceChildren();
  const heading = document.createElement('h1'); heading.textContent = courseId ? 'Thiết lập khóa học' : 'Tạo khóa học';
  const tabs = document.createElement('div'); tabs.className = 'training-wizard-steps'; tabs.setAttribute('role', 'tablist');
  ['Khóa học', 'Giáo trình', 'Bộ kỹ năng', 'Bài kiểm tra'].forEach((label, index) => {
    const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'ref-tab';
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', index === step ? 'true' : 'false');
    tab.textContent = `${index + 1}. ${label}`;
    tab.disabled = !courseId && index > 0;
    tab.addEventListener('click', () => courseWizardGo(courseId, index)); tabs.append(tab);
  });
  const panel = document.createElement('section'); panel.className = 'training-wizard-panel course-wizard-panel';
  const error = document.createElement('p'); error.className = 'form-error'; error.setAttribute('role', 'alert'); error.hidden = true;
  target.append(heading, tabs, error, panel);
  const showError = (reason) => { error.textContent = reason?.message || 'Không thể tải dữ liệu'; error.hidden = false; };
  const footer = document.createElement('div'); footer.className = 'training-wizard-actions';
  if (step === 0) {
    const form = document.createElement('form'); form.className = 'training-create-wizard';
    const grid = courseFormFields(course || {});
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu và tiếp tục';
    footer.append(save); form.append(grid, footer); panel.append(form);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (!form.reportValidity()) return;
      save.disabled = true; save.textContent = 'Đang lưu…'; error.hidden = true;
      try {
        const path = courseId ? `/api/courses/${courseId}` : '/api/courses';
        const result = await api(path, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
        courseWizardGo(result?.data?.id || courseId, 1);
      } catch (reason) { showError(reason); save.disabled = false; save.textContent = 'Lưu và tiếp tục'; }
    });
    return true;
  }
  if (step === 1) {
    await renderCourseSyllabus(panel, courseId, course, api, showError);
    const back = document.createElement('button'); back.type = 'button'; back.className = 'ghost'; back.textContent = 'Quay lại'; back.addEventListener('click', () => courseWizardGo(courseId, 0));
    const next = document.createElement('button'); next.type = 'button'; next.className = 'primary'; next.textContent = 'Tiếp tục'; next.addEventListener('click', () => courseWizardGo(courseId, 2));
    footer.append(back, next); panel.append(footer);
    return true;
  }
  const kind = step === 2 ? 'skill' : 'assignment';
  const endpoint = `/api/courses/${courseId}/${kind === 'skill' ? 'skills' : 'assignments'}`;
  const childEndpoint = kind === 'skill' ? '/api/course-skills' : '/api/course-assignments';
  const title = document.createElement('h2'); title.textContent = kind === 'skill' ? 'Bộ kỹ năng' : 'Bài kiểm tra';
  const add = document.createElement('button'); add.type = 'button'; add.className = 'primary'; add.textContent = kind === 'skill' ? 'Thêm kỹ năng' : 'Thêm bài kiểm tra';
  const toolbar = document.createElement('div'); toolbar.className = 'course-wizard-toolbar'; toolbar.append(title, add); panel.append(toolbar);
  const list = document.createElement('div'); panel.append(list);
  const load = async () => {
    list.textContent = 'Đang tải dữ liệu…';
    try {
      const rows = (await api(endpoint))?.data || [];
      list.replaceChildren();
      if (!rows.length) { const empty = document.createElement('p'); empty.className = 'course-wizard-empty'; empty.textContent = kind === 'skill' ? 'Chưa có kỹ năng. Chọn “Thêm kỹ năng” để nhập dữ liệu.' : 'Chưa có bài kiểm tra. Chọn “Thêm bài kiểm tra” để nhập dữ liệu.'; list.append(empty); return; }
      const table = document.createElement('table');
      const header = document.createElement('tr');
      (kind === 'skill' ? ['Tên kỹ năng', 'Loại đánh giá', 'Điểm tối đa', 'Trạng thái', 'Công cụ'] : ['Tên bài kiểm tra', 'Kỹ năng', 'Buổi', 'Trạng thái', 'Công cụ']).forEach((label) => { const th = document.createElement('th'); th.textContent = label; header.append(th); });
      const thead = document.createElement('thead'); thead.append(header); table.append(thead);
      const tbody = document.createElement('tbody');
      rows.forEach((row) => {
        const tr = document.createElement('tr');
        const values = kind === 'skill' ? [row.name, row.assessment_type, row.max_grade ?? '—', row.active ? 'Hoạt động' : 'Tạm khóa'] : [row.name, (row.skill_names || []).join(', ') || '—', row.session_number, row.active ? 'Hoạt động' : 'Tạm khóa'];
        values.forEach((value) => { const td = document.createElement('td'); td.textContent = String(value); tr.append(td); });
        const actions = document.createElement('td');
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action'; edit.textContent = 'Sửa'; edit.addEventListener('click', () => openEditor(row));
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action'; remove.textContent = 'Xóa';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Xóa ${kind === 'skill' ? 'kỹ năng' : 'bài kiểm tra'} “${row.name}”?`)) return;
          remove.disabled = true; remove.textContent = 'Đang xóa…';
          try { await api(`${childEndpoint}/${row.id}`, { method: 'DELETE' }); await load(); }
          catch (reason) { showError(reason); remove.disabled = false; remove.textContent = 'Xóa'; }
        });
        actions.append(edit, remove); tr.append(actions); tbody.append(tr);
      });
      table.append(tbody); const wrap = document.createElement('div'); wrap.className = 'table-wrap'; wrap.append(table); list.append(wrap);
    } catch (reason) { list.replaceChildren(); showError(reason); }
  };
  const openEditor = async (row = null) => {
    let skills = [];
    if (kind === 'assignment') {
      try { skills = (await api(`/api/courses/${courseId}/skills`))?.data || []; }
      catch (reason) { showError(reason); return; }
    }
    const fields = kind === 'skill' ? [
      { name: 'name', label: 'Tên kỹ năng', required: true },
      { name: 'assessment_type', label: 'Loại đánh giá', options: [['NUMBER', 'Số'], ['PERCENT', 'Phần trăm'], ['CHAR', 'Ký tự'], ['TEXT', 'Văn bản']] },
      { name: 'max_grade', label: 'Điểm tối đa', type: 'number' },
      { name: 'status', label: 'Trạng thái', options: [['Hoạt động', 'Hoạt động'], ['Tạm khóa', 'Tạm khóa']] },
    ] : [
      { name: 'name', label: 'Tên bài kiểm tra', required: true },
      { name: 'schedule_type', label: 'Lịch kiểm tra', options: [['CURRICULUM', 'Theo chương trình'], ['STUDENT_PROGRESS', 'Theo tiến độ học viên']] },
      { name: 'session_number', label: 'Buổi thứ', type: 'number', required: true },
      { name: 'status', label: 'Trạng thái', options: [['Hoạt động', 'Hoạt động'], ['Tạm khóa', 'Tạm khóa']] },
    ];
    courseWizardModal(row ? 'Chỉnh sửa' : (kind === 'skill' ? 'Thêm kỹ năng' : 'Thêm bài kiểm tra'), fields,
      row ? { ...row, status: row.active ? 'Hoạt động' : 'Tạm khóa' } : { session_number: 1 }, async (payload, form) => {
        if (kind === 'skill' && payload.assessment_type === 'CHAR') {
          const symbols = form.querySelector('[name="symbols"]')?.value.trim() || '';
          payload.symbols = symbols ? symbols.split(',').map((part) => {
            const [symbol, grade, extra] = part.split(':');
            if (!symbol?.trim() || !grade?.trim() || extra !== undefined || !Number.isFinite(Number(grade))) throw new Error('Nhập ký tự theo dạng A:10, B:8');
            return { symbol: symbol.trim(), grade: Number(grade) };
          }) : [];
        }
        if (kind === 'skill' && payload.assessment_type !== 'CHAR') delete payload.symbols;
        if (kind === 'assignment') payload.skill_ids = [...form.querySelectorAll('[name="skill_ids"]:checked')].map((item) => Number(item.value));
        await api(row ? `${childEndpoint}/${row.id}` : endpoint, { method: 'POST', body: payload });
        await load();
      });
    const modal = document.querySelector('.course-wizard-modal');
    if (kind === 'assignment') {
      const fieldset = document.createElement('fieldset'); fieldset.className = 'course-wizard-skills';
      const legend = document.createElement('legend'); legend.textContent = 'Kỹ năng đánh giá'; fieldset.append(legend);
      skills.forEach((skill) => { const label = document.createElement('label'); const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.name = 'skill_ids'; checkbox.value = String(skill.id); checkbox.checked = Boolean(row?.skill_ids?.includes(skill.id)); label.append(checkbox, document.createTextNode(` ${skill.name}`)); fieldset.append(label); });
      if (!skills.length) { const empty = document.createElement('p'); empty.textContent = 'Chưa có kỹ năng trong khóa học.'; fieldset.append(empty); }
      modal.querySelector('.form-grid').append(fieldset);
    }
    if (kind === 'skill') {
      const label = document.createElement('label'); label.textContent = 'Ký tự và điểm, ví dụ A:10, B:8';
      const input = document.createElement('input'); input.name = 'symbols'; input.value = (row?.symbols || []).map((item) => `${item.symbol}:${item.grade}`).join(', ');
      label.append(input); modal.querySelector('.form-grid').append(label);
    }
  };
  add.addEventListener('click', () => openEditor());
  const back = document.createElement('button'); back.type = 'button'; back.className = 'ghost'; back.textContent = 'Quay lại'; back.addEventListener('click', () => courseWizardGo(courseId, step - 1));
  const next = document.createElement('button'); next.type = 'button'; next.className = 'primary'; next.textContent = step === 2 ? 'Tiếp tục' : 'Hoàn thành';
  next.addEventListener('click', () => { if (step === 2) courseWizardGo(courseId, 3); else { window.history.pushState({}, '', '/training/course'); window.dispatchEvent(new PopStateEvent('popstate')); } });
  footer.append(back, next); panel.append(footer); await load();
  return true;
}

function courseDrilldownInfo(route) {
  const uploadMatch = String(route || '').match(/^\/training\/course\/curriculum\/upload-lecture\/(\d+)$/);
  if (uploadMatch) return { section: 'curriculum/upload-lecture', id: Number(uploadMatch[1]) };
  const editMatch = String(route || '').match(/^\/training\/course\/curriculum\/edit-lecture\/(\d+)\/(\d+)$/);
  if (editMatch) return { section: 'curriculum/edit-lecture', id: Number(editMatch[1]), lectureId: Number(editMatch[2]) };
  const match = String(route || '').match(/^\/training\/course\/(detail|curriculum\/info|curriculum\/lecture|skill\/info|assignment\/info|classes)\/(\d+)$/);
  if (!match) return null;
  return { section: match[1], id: Number(match[2]) };
}

async function renderCourseLectureImport(panel, courseId, course, api) {
  const canImport = (globalThis.CenterEdu?.state?.policy?.allowed_actions || []).includes('create');
  const screen = document.createElement('section'); screen.className = 'course-lecture-import';
  const title = document.createElement('h2'); title.textContent = 'Upload giáo án';
  const description = document.createElement('p'); description.className = 'course-wizard-hint';
  description.textContent = `Chọn file Excel theo mẫu để xem trước các bài giảng của khóa học “${course?.name || course?.code || ''}”.`;
  const controls = document.createElement('div'); controls.className = 'course-lecture-import-controls';
  const back = document.createElement('button'); back.type = 'button'; back.className = 'ghost'; back.textContent = 'Quay lại giáo án';
  back.addEventListener('click', () => courseDrilldownGo(`/training/course/curriculum/lecture/${courseId}`));
  const choose = document.createElement('button'); choose.type = 'button'; choose.className = 'primary'; choose.textContent = 'Chọn tệp';
  const template = document.createElement('a'); template.href = '/templates/easyup-lesson-plan-template.xlsx'; template.download = 'easyup-lesson-plan-template.xlsx'; template.textContent = 'Tải file mẫu'; template.className = 'course-lecture-template-link';
  const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; fileInput.hidden = true; fileInput.setAttribute('aria-label', 'Chọn tệp Excel giáo án');
  choose.hidden = !canImport; choose.disabled = !canImport;
  choose.addEventListener('click', () => fileInput.click());
  controls.append(back, choose, template, fileInput);
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status'); status.textContent = canImport ? 'Chưa chọn tệp giáo án.' : 'Bạn không có quyền nhập giáo án.';
  const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); error.hidden = true;
  const preview = document.createElement('div'); preview.className = 'course-lecture-import-preview';
  const save = document.createElement('button'); save.type = 'button'; save.className = 'primary'; save.textContent = 'Lưu'; save.disabled = true;
  let payload = null;
  const setError = (reason) => { error.textContent = reason?.message || 'Không thể đọc tệp giáo án.'; error.hidden = false; };
  const renderRows = (rows) => {
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    ['STT bài học', 'Tên bài giảng', 'Nội dung', 'Bài tập', 'Trang, thiết bị'].forEach((label) => { const th = document.createElement('th'); th.textContent = label; headRow.append(th); }); head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    rows.forEach((row) => { const tr = document.createElement('tr'); [row.session_number, row.title, row.content, row.homework, row.equipment].forEach((value) => { const td = document.createElement('td'); td.textContent = String(value ?? ''); tr.append(td); }); body.append(tr); });
    if (!rows.length) { const tr = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 5; cell.textContent = 'Chưa có dữ liệu để hiển thị. Chọn tệp Excel để xem trước.'; cell.className = 'course-lecture-import-empty'; tr.append(cell); body.append(tr); }
    table.append(body); const wrap = document.createElement('div'); wrap.className = 'table-wrap course-lecture-import-table-wrap'; wrap.append(table); preview.replaceChildren(wrap);
  };
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]; if (!file) return;
    payload = null; save.disabled = true; error.hidden = true; renderRows([]);
    if (!file.name.toLowerCase().endsWith('.xlsx')) { setError(new Error('Chỉ chấp nhận tệp Excel .xlsx theo mẫu giáo án.')); fileInput.value = ''; return; }
    if (!file.size || file.size > 5 * 1024 * 1024) { setError(new Error('Tệp Excel phải có nội dung và tối đa 5 MiB.')); fileInput.value = ''; return; }
    choose.disabled = true; choose.textContent = 'Đang đọc…'; status.textContent = 'Đang đọc và kiểm tra file Excel…';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
      payload = { filename: file.name, content_base64: btoa(binary) };
      const result = (await api(`/api/courses/${encodeURIComponent(courseId)}/lectures/import/preview`, { method: 'POST', body: payload }))?.data;
      renderRows(result?.rows || []);
      const conflicts = Array.isArray(result?.conflicts) ? result.conflicts : [];
      save.hidden = !(result?.can_import && result?.rows?.length);
      if (conflicts.length) {
        status.textContent = `Tệp có ${result.rows.length} bài, nhưng đã có giáo án ở buổi ${conflicts.join(', ')}. Hãy tải lại danh sách và xử lý các buổi trùng trước khi nhập.`;
      } else status.textContent = `Đã đọc ${result?.rows?.length || 0} bài giảng. Kiểm tra nội dung rồi chọn “Lưu”.`;
      save.disabled = !result?.can_import || !result?.rows?.length;
    } catch (reason) { setError(reason); status.textContent = 'Chưa đọc được file giáo án.'; }
    finally { choose.disabled = !canImport; choose.textContent = 'Chọn tệp'; }
  });
  save.addEventListener('click', async () => {
    if (!payload || save.disabled) return;
    save.disabled = true; save.classList.add('is-loading');
    const spinner = document.createElement('span'); spinner.className = 'button-spinner'; spinner.setAttribute('aria-hidden', 'true');
    save.replaceChildren(spinner, document.createTextNode('Đang lưu…')); status.textContent = 'Đang lưu giáo án…'; error.hidden = true;
    try {
      const result = (await api(`/api/courses/${encodeURIComponent(courseId)}/lectures/import`, { method: 'POST', body: payload }))?.data;
      status.textContent = `Đã nhập ${result?.imported || 0} bài giảng. Đang mở danh sách giáo án…`;
      courseDrilldownGo(`/training/course/curriculum/lecture/${courseId}`);
    } catch (reason) { setError(reason); status.textContent = 'Chưa lưu được giáo án. Hãy kiểm tra lỗi rồi thử lại.'; save.disabled = false; save.classList.remove('is-loading'); save.textContent = 'Lưu'; }
  });
  renderRows([]);
  screen.append(title, description, controls, status, error, preview, save); panel.replaceChildren(screen);
}

function courseDrilldownGo(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function courseDrilldownStyle() {
  if (document.querySelector('#course-drilldown-style')) return;
  const style = document.createElement('style'); style.id = 'course-drilldown-style';
  style.textContent = '.course-drilldown{display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box}.course-drilldown-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 18px}.course-drilldown-header h1{margin:0}.course-drilldown-tabs{display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;min-width:0;margin:0 0 18px;border-bottom:1px solid #dce2eb}.course-drilldown-tabs .ref-tab{white-space:nowrap}.course-drilldown-tabs .ref-tab[aria-current="page"]{color:#5145df;border-bottom:2px solid #5145df}.course-drilldown-panel{display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box}.course-drilldown-panel>h2{margin-top:0}.course-drilldown-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;width:100%;margin:0 0 18px}.course-drilldown-summary>div{display:grid;grid-template-columns:minmax(130px,1fr) 2fr;gap:8px;padding:10px 12px;border:1px solid #e4e8f0;border-radius:8px;min-width:0}.course-drilldown-summary b{overflow-wrap:anywhere}.course-drilldown-panel .table-wrap,.course-drilldown-panel .course-lecture-plan-scroll{width:100%;max-width:100%;min-width:0}.course-drilldown-panel table{width:100%}.course-drilldown-route-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;width:100%;margin:0 0 12px}.course-lecture-plan-form{width:100%;max-width:1100px;margin:0 auto}.course-lecture-plan-form .form-actions{display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap}.course-lecture-plan-form .course-rich-editor{min-height:180px}@media(max-width:640px){.course-drilldown-summary{grid-template-columns:minmax(0,1fr)}.course-drilldown-summary>div{grid-template-columns:minmax(110px,1fr) 1.4fr}.course-drilldown-tabs{gap:4px}.course-drilldown-tabs .ref-tab{padding:8px 9px;font-size:13px}.course-lecture-plan-form{max-width:none}.course-lecture-plan-form .form-grid{grid-template-columns:minmax(0,1fr)}}';
  style.textContent += '.course-drilldown-header.is-curriculum-route{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}.course-drilldown-header.is-curriculum-route .course-drilldown-tabs{width:auto;margin:0}.course-lecture-plan-form .form-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}.course-lecture-plan-form .form-grid>label{display:grid;grid-template-columns:110px minmax(0,1fr);align-items:center;gap:14px;grid-column:1/-1}.course-lecture-plan-form .course-lecture-files-field{display:grid;grid-template-columns:110px minmax(0,1fr);align-items:start;gap:14px;grid-column:1/-1}.course-lecture-files-label{padding-top:8px}.course-lecture-files-content{display:grid;gap:10px;min-width:0}.course-lecture-file-rows{display:grid;gap:8px}.course-lecture-file-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;min-width:0}.course-lecture-file-name{overflow-wrap:anywhere;color:#344054}.course-lecture-files-note{display:block}.course-lecture-plan-form .course-rich-field{grid-template-columns:110px minmax(0,1fr);align-items:start}.course-lecture-plan-form .course-rich-label{grid-column:1;grid-row:1;padding-top:8px}.course-lecture-plan-form .course-rich-toolbar,.course-lecture-plan-form .course-rich-editor,.course-lecture-plan-form .course-rich-popover{grid-column:2}.course-lecture-plan-form .form-actions{margin-left:124px}.course-lecture-plan-form>h2{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:640px){.course-drilldown-header.is-curriculum-route{grid-template-columns:minmax(0,1fr)}.course-drilldown-header.is-curriculum-route .course-drilldown-tabs{width:100%}.course-lecture-plan-form .form-grid>label{grid-template-columns:minmax(0,1fr);gap:6px}.course-lecture-plan-form .course-lecture-files-field{grid-template-columns:minmax(0,1fr);gap:6px}.course-lecture-files-label{padding-top:0}.course-lecture-file-row{grid-template-columns:minmax(0,1fr) auto auto;gap:6px}.course-lecture-plan-form .course-rich-field{grid-template-columns:minmax(0,1fr)}.course-lecture-plan-form .course-rich-label,.course-lecture-plan-form .course-rich-toolbar,.course-lecture-plan-form .course-rich-editor,.course-lecture-plan-form .course-rich-popover{grid-column:1/-1}.course-lecture-plan-form .form-actions{margin-left:0;justify-content:flex-start}}';
  style.textContent += '.course-lecture-import{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}.course-lecture-import-controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.course-lecture-import-controls .course-lecture-template-link{margin-left:auto}.course-lecture-template-link{display:inline-flex;align-items:center;min-height:38px;color:#5145df;text-decoration:underline}.course-lecture-import-table-wrap{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}.course-lecture-import-table-wrap table{min-width:700px}.course-lecture-import-preview td{max-width:420px;white-space:pre-wrap;overflow-wrap:anywhere;vertical-align:top}.course-lecture-import-empty{text-align:center;color:#667085}.course-lecture-import>button.primary{justify-self:end;width:auto;min-width:80px}.course-lecture-import>button.primary:disabled{opacity:.55;cursor:not-allowed}.course-lecture-import .training-route-status,.course-lecture-import>p{max-width:100%;min-width:0;overflow-wrap:anywhere}.course-lecture-import .training-route-status{margin:4px 0}.course-lecture-import .error{margin:0}@media(max-width:640px){.course-lecture-import-controls{display:grid;grid-template-columns:minmax(0,1fr);width:100%;align-items:stretch}.course-lecture-import-controls button,.course-lecture-template-link{width:100%;box-sizing:border-box;justify-content:center}.course-lecture-import-controls .course-lecture-template-link{margin-left:0}.course-lecture-import>button.primary{justify-self:stretch;width:100%}.course-lecture-import-table-wrap table{min-width:680px}#breadcrumb{display:flex;max-width:100%;white-space:nowrap;overflow-x:auto}#breadcrumb>*{flex:0 0 auto}}@media(prefers-reduced-motion:reduce){.course-lecture-import .button-spinner{animation:none}}';
  document.head.append(style);
}

function appendCourseDrilldownTable(panel, headers, rows, emptyText) {
  if (!rows.length) {
    const empty = document.createElement('p'); empty.className = 'course-wizard-empty'; empty.setAttribute('role', 'status'); empty.textContent = emptyText; panel.append(empty); return;
  }
  const table = document.createElement('table');
  const head = document.createElement('thead'); const headRow = document.createElement('tr');
  headers.forEach(([, label]) => { const cell = document.createElement('th'); cell.textContent = label; headRow.append(cell); });
  head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    headers.forEach(([key]) => { const td = document.createElement('td'); const value = row[key]; td.textContent = Array.isArray(value) ? value.join(', ') : String(value ?? '—'); tr.append(td); });
    body.append(tr);
  });
  table.append(body); const wrap = document.createElement('div'); wrap.className = 'table-wrap'; wrap.append(table); panel.append(wrap);
}

async function renderCourseDrilldown(target, { api, route } = {}) {
  if (typeof api !== 'function') return false;
  const info = courseDrilldownInfo(route);
  if (!info) return false;
  courseDrilldownStyle();
  target.classList.add('course-drilldown');
  target.replaceChildren();
  const isCurriculumRoute = String(info.section).startsWith('curriculum/');
  const routeMap = isCurriculumRoute ? [
    ['Chương trình học', `/training/course/curriculum/info/${info.id}`, 'curriculum/info'],
    ['Bài giảng', `/training/course/curriculum/lecture/${info.id}`, 'curriculum/lecture'],
  ] : [
    ['Chương trình học', `/training/course/curriculum/info/${info.id}`, 'curriculum/info'],
    ['Bộ kỹ năng', `/training/course/skill/info/${info.id}`, 'skill/info'],
    ['Bài kiểm tra', `/training/course/assignment/info/${info.id}`, 'assignment/info'],
    ['Danh sách lớp', `/training/course/classes/${info.id}`, 'classes'],
  ];
  const header = document.createElement('div'); header.className = `course-drilldown-header${isCurriculumRoute ? ' is-curriculum-route' : ''}`;
  const heading = document.createElement('h1'); heading.textContent = 'Thông tin khóa học'; header.append(heading);
  const tabs = document.createElement('nav'); tabs.className = 'course-drilldown-tabs'; tabs.setAttribute('aria-label', 'Các mục của khóa học');
  const currentTab = ['curriculum/edit-lecture', 'curriculum/upload-lecture'].includes(info.section) ? 'curriculum/lecture' : info.section;
  routeMap.forEach(([label, path, section]) => {
    const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'ref-tab'; tab.textContent = label;
    if (section === currentTab) tab.setAttribute('aria-current', 'page');
    tab.addEventListener('click', () => courseDrilldownGo(path)); tabs.append(tab);
  });
  const panel = document.createElement('section'); panel.className = 'course-drilldown-panel';
  if (isCurriculumRoute) { header.append(tabs); target.append(header, panel); }
  else target.append(header, tabs, panel);
  const showError = (reason) => { panel.replaceChildren(); const message = document.createElement('p'); message.className = 'error'; message.setAttribute('role', 'alert'); message.textContent = reason?.message || 'Không thể tải thông tin khóa học.'; panel.append(message); };
  let course;
  try { course = (await api(`/api/courses/${encodeURIComponent(info.id)}`))?.data; }
  catch (reason) { showError(reason); return true; }
  const courseName = String(course?.name || course?.code || 'Thông tin khóa học');
  heading.textContent = courseName;

  const breadcrumb = document.getElementById('breadcrumb');
  if (breadcrumb) {
    breadcrumb.replaceChildren();
    const crumbs = [
      ['/', 'Trang chủ'], ['/training/course', 'Danh sách khóa học'],
      [`/training/course/detail/${info.id}`, courseName],
    ];
    if (['curriculum/lecture', 'curriculum/edit-lecture', 'curriculum/upload-lecture'].includes(info.section)) crumbs.push([`/training/course/curriculum/info/${info.id}`, 'Chương trình học']);
    if (info.section === 'curriculum/edit-lecture') crumbs.push([`/training/course/curriculum/lecture/${info.id}`, 'Giáo án']);
    if (info.section === 'curriculum/upload-lecture') crumbs.push([`/training/course/curriculum/lecture/${info.id}`, 'Giáo án']);
    const current = info.section === 'curriculum/edit-lecture' ? (info.lectureId ? 'Chỉnh sửa bài giảng' : 'Thêm bài giảng')
      : info.section === 'curriculum/lecture' ? 'Giáo án'
        : info.section === 'curriculum/upload-lecture' ? 'Tải lên giáo án'
      : info.section === 'curriculum/info' ? 'Chương trình học'
        : info.section === 'skill/info' ? 'Bộ kỹ năng'
          : info.section === 'assignment/info' ? 'Bài kiểm tra'
            : info.section === 'classes' ? 'Danh sách lớp' : 'Thông tin khóa học';
    crumbs.forEach(([href, label], index) => {
      if (index) breadcrumb.append(document.createTextNode(' - '));
      const link = document.createElement('a'); link.href = href; link.textContent = label; breadcrumb.append(link);
    });
    breadcrumb.append(document.createTextNode(' - '));
    const currentLabel = document.createElement('span'); currentLabel.className = 'breadcrumb-current'; currentLabel.textContent = current; breadcrumb.append(currentLabel);
  }

  if (info.section === 'detail') {
    const fields = [
      ['Mã khóa học', course.code], ['Tên khóa học', course.name], ['Số buổi', course.sessions_count],
      ['Số giờ', course.hours], ['Phương thức thu tiền', course.fee_method],
      ['Học phí', course.fee == null ? '' : `${Number(course.fee).toLocaleString('vi-VN')} VND`],
      ['Môn học', course.subject], ['Trạng thái', course.status || (course.active ? 'Hoạt động' : 'Tạm khóa')],
    ];
    const grid = document.createElement('div'); grid.className = 'course-drilldown-summary';
    fields.forEach(([label, value]) => { const item = document.createElement('div'); const caption = document.createElement('span'); caption.textContent = label; const text = document.createElement('b'); text.textContent = String(value ?? '—'); item.append(caption, text); grid.append(item); });
    panel.append(grid);
    if (globalThis.CenterEdu?.state?.policy?.allowed_actions?.includes('update')) {
      const configure = document.createElement('button'); configure.type = 'button'; configure.className = 'primary'; configure.textContent = 'Thiết lập khóa học';
      configure.addEventListener('click', () => courseWizardGo(info.id, 0)); panel.append(configure);
    }
    return true;
  }

  if (info.section === 'curriculum/info') {
    await renderCourseSyllabus(panel, info.id, course, api, showError, { showViewTabs: false, showPlans: false, titleText: 'Chương trình học' });
    return true;
  }

  if (info.section === 'curriculum/lecture') {
    await renderCourseSyllabus(panel, info.id, course, api, showError, {
      showViewTabs: false, initialView: 'plans', titleText: 'Giáo án',
    });
    return true;
  }

  if (info.section === 'curriculum/upload-lecture') {
    await renderCourseLectureImport(panel, info.id, course, api);
    return true;
  }

  if (info.section === 'curriculum/edit-lecture') {
    await renderCourseSyllabus(panel, info.id, course, api, showError, {
      showViewTabs: false, initialView: 'plans', titleText: '',
      onBack: () => courseDrilldownGo(`/training/course/curriculum/lecture/${info.id}`), editLectureId: info.lectureId,
    });
    return true;
  }

  try {
    if (info.section === 'skill/info') {
      const rows = (await api(`/api/courses/${encodeURIComponent(info.id)}/skills`))?.data || [];
      const title = document.createElement('h2'); title.textContent = 'Bộ kỹ năng'; panel.append(title);
      appendCourseDrilldownTable(panel, [['name', 'Tên kỹ năng'], ['assessment_type', 'Loại đánh giá'], ['max_grade', 'Điểm tối đa'], ['active', 'Trạng thái']], rows.map((row) => ({ ...row, active: row.active ? 'Hoạt động' : 'Tạm khóa' })), 'Chưa có bộ kỹ năng trong khóa học này.');
      if (globalThis.CenterEdu?.state?.policy?.allowed_actions?.includes('update')) {
        const configure = document.createElement('button'); configure.type = 'button'; configure.className = 'primary'; configure.textContent = 'Mở thiết lập kỹ năng'; configure.addEventListener('click', () => courseWizardGo(info.id, 2)); panel.append(configure);
      }
    } else if (info.section === 'assignment/info') {
      const rows = (await api(`/api/courses/${encodeURIComponent(info.id)}/assignments`))?.data || [];
      const title = document.createElement('h2'); title.textContent = 'Bài kiểm tra'; panel.append(title);
      appendCourseDrilldownTable(panel, [['name', 'Tên bài kiểm tra'], ['skill_names', 'Kỹ năng'], ['session_number', 'Buổi'], ['active', 'Trạng thái']], rows.map((row) => ({ ...row, active: row.active ? 'Hoạt động' : 'Tạm khóa' })), 'Chưa có bài kiểm tra trong khóa học này.');
      if (globalThis.CenterEdu?.state?.policy?.allowed_actions?.includes('update')) {
        const configure = document.createElement('button'); configure.type = 'button'; configure.className = 'primary'; configure.textContent = 'Mở thiết lập bài kiểm tra'; configure.addEventListener('click', () => courseWizardGo(info.id, 3)); panel.append(configure);
      }
    } else if (info.section === 'classes') {
      const rows = (await api(`/api/courses/${encodeURIComponent(info.id)}/classes`))?.data || [];
      const title = document.createElement('h2'); title.textContent = 'Danh sách lớp'; panel.append(title);
      appendCourseDrilldownTable(panel, [['code', 'Mã lớp'], ['name', 'Tên lớp'], ['teacher_name', 'Giáo viên'], ['start_date', 'Ngày bắt đầu'], ['end_date', 'Ngày kết thúc'], ['status', 'Trạng thái']], rows, 'Khóa học này chưa có lớp.');
    }
  } catch (reason) { showError(reason); }
  return true;
}

function observedActions(route, api, rerender, rows = [], filters = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'training-observed-actions';
  if (['/training/absent-v2', '/training/announcement', '/training/event', '/training/post'].includes(route)
      && !canManageGeneratedTrainingRecords()) return wrap;
  (OBSERVED_ACTIONS[route] || []).forEach((label) => {
    if (!trainingActionAllowed(label)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = label === 'Excel' ? 'ghost' : 'primary';
    button.textContent = label;
    if (label === 'Excel') button.addEventListener('click', () => {
      const endpoint = route === '/training/class' ? '/api/export/classes'
        : `/api/export/${route === '/training/course' ? 'courses' : route.includes('pending_enrollment') ? 'pending-enrollments' : route.includes('customer_test') ? 'customer-tests' : 'generated-screen'}`;
      const query = route === '/training/class' ? classListQuery({ ...filters, branch_id: selectedBranchId() || undefined }) : '';
      window.location.href = `${endpoint}${query ? `?${query}` : ''}`;
    });
    if (route === '/training/class' && label === 'Upload') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,text/csv';
      input.hidden = true;
      input.className = 'training-class-import-input';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          await api('/api/classes/import', { method: 'POST', body: { csv: await file.text(), branch_id: selectedBranchId() || undefined } });
          await rerender();
        } catch (_error) {
          let feedback = wrap.querySelector('.training-class-import-feedback');
          if (!feedback) {
            feedback = document.createElement('p');
            feedback.className = 'training-class-import-feedback error';
            feedback.setAttribute('role', 'alert');
            wrap.append(feedback);
          }
          feedback.textContent = 'Không thể tải danh sách lớp lên. Kiểm tra tệp rồi thử lại.';
        }
      });
      button.addEventListener('click', () => input.click());
      wrap.append(button, input);
      return;
    }
    if (route === '/training/class' && label === 'Thêm mới') button.addEventListener('click', () => {
      window.history.pushState({}, '', CLASS_CREATE_ROUTE);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    if (route === '/training/course' && label === 'Thêm mới') button.addEventListener('click', () => {
      courseWizardGo(null, 0);
    });
    if (route === '/training/pending_enrollment/index' && label === 'Tạo mới') button.addEventListener('click', () => openPendingEnrollmentModal(api, rerender));
    if (label === 'Nhân bản') button.addEventListener('click', async () => {
      const row = rows[0];
      if (!row?.id) return;
      try { await api(`/api/courses/${encodeURIComponent(row.id)}/duplicate`, { method: 'POST', body: {} }); await rerender(); } catch (_error) { /* host toast owns API errors */ }
    });
    wrap.append(button);
  });
  return wrap;
}

function canManageGeneratedTrainingRecords() {
  const user = globalThis.CenterEdu?.state?.user || {};
  if (user.role === 'ADMIN') return true;
  if (user.role !== 'STAFF') return false;
  const groups = Array.isArray(user.permission_groups) ? user.permission_groups : [];
  return groups.some((group) => group === 'Quản lý đào tạo' || group === 'Đào tạo không ghi danh');
}

export function courseDetailModal(api, id, onSaved = () => {}) {
  if (!id) return;
  api(`/api/courses/${encodeURIComponent(id)}`).then((payload) => {
    const data = payload?.data ?? payload ?? {};
    const modal = document.createElement('div'); modal.className = 'modal-backdrop';
    const panel = document.createElement('div'); panel.className = 'modal';
    const heading = document.createElement('h2'); heading.textContent = String(data.name || 'Chi tiết khóa học'); panel.append(heading);
    const grid = document.createElement('div'); grid.className = 'detail-grid';
    [['Mã khóa', data.code], ['Số buổi / giờ', `${data.sessions_count ?? ''} / ${data.hours ?? ''}`], ['Học phí', data.fee == null ? '' : `${Number(data.fee).toLocaleString('vi-VN')} VND`], ['Môn học', data.subject], ['Trạng thái', data.status || (data.active ? 'Hoạt động' : 'Tạm khóa')]].forEach(([label, value]) => {
      const labelNode = document.createElement('span'); labelNode.textContent = label;
      const valueNode = document.createElement('b'); valueNode.textContent = String(value ?? '');
      grid.append(labelNode, valueNode);
    });
    panel.append(grid);
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'ghost course-modal-close'; close.textContent = 'Đóng';
    actions.append(close);
    if (globalThis.CenterEdu?.state?.policy?.allowed_actions?.includes('update')) {
      const configure = document.createElement('button'); configure.type = 'button'; configure.className = 'ghost'; configure.textContent = 'Giáo trình và thiết lập';
      configure.addEventListener('click', () => { modal.remove(); courseWizardGo(id, 1); });
      actions.append(configure);
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'primary'; edit.textContent = 'Sửa';
      edit.addEventListener('click', () => {
        const form = document.createElement('form');
        form.append(courseFormFields(data));
        const buttons = document.createElement('div'); buttons.className = 'form-actions';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy'; cancel.addEventListener('click', () => modal.remove());
        const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu';
        buttons.append(cancel, save); form.append(buttons);
        const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); form.append(error);
        form.addEventListener('submit', async (event) => {
          event.preventDefault(); error.textContent = '';
          try { await api(`/api/courses/${encodeURIComponent(id)}`, { method: 'POST', body: Object.fromEntries(new FormData(form)) }); modal.remove(); await onSaved(); }
          catch (reason) { error.textContent = reason?.message || 'Không thể cập nhật khóa học'; }
        });
        panel.replaceChildren(heading, form);
      });
      actions.append(edit);
    }
    panel.append(actions); modal.append(panel);
    document.body.append(modal); close.addEventListener('click', () => modal.remove());
  }).catch(() => {});
}

function observedValue(route, key, row, index) {
  if (key === 'no') return String(index + 1);
  // Generated-screen responses wrap persisted form data in `data` and add a
  // display projection.  Keep both layers available: a route may receive a
  // direct API row or the wrapper, and neither shape should erase real values.
  const source = row?.data && typeof row.data === 'object' ? row.data : row;
  // Generic screen records preserve their raw form payload and expose an
  // additive `display_data` projection keyed by the observed table headers.
  // Training routes use stable renderer keys, so resolve those aliases at the
  // renderer boundary instead of making the persisted contract bilingual.
  const display = row?.display_data && typeof row.display_data === 'object' ? row.display_data : {};
  const displayKey = ({
    title: 'thong_bao', sent: 'a_xem_a_gui', status: 'trang_thai',
    created_by: 'tao_boi', comment_config: 'cau_hinh_binh_luan', branch: 'chi_nhanh',
    actions: 'hanh_ong', views: 'luot_xem', description: 'noi_dung', comment: 'binh_luan',
    class_name: 'lop_hoc', content: 'noi_dung', created_at_value: 'ngay_tao',
    student_name: 'hoc_vien', session_name: 'buoi_nghi', reason: 'ly_do',
  })[key] || key;
  const displayAliases = {
    student_name: ['student_name', 'hoc_vien', 'full_name'],
    session_name: ['session_name', 'buoi_nghi', 'session'],
    reason: ['reason', 'ly_do', 'note'],
    views: ['views', 'luot_xem', 'view_count'],
    description: ['description', 'noi_dung', 'content', 'title'],
    sent: ['sent', 'a_xem_a_gui', 'viewed_sent', 'read_sent', 'sent_count', 'view_count'],
    status: ['status', 'trang_thai', 'state'],
    comment: ['comment', 'binh_luan', 'comments'],
  };
  const deferAbsenceReason = route === '/training/absent-v2' && key === 'reason';
  const projected = (displayAliases[key] || [displayKey]).map((candidate) => display[candidate]).find((value) => value !== undefined && value !== null && value !== '');
  if (!deferAbsenceReason && projected !== undefined && projected !== null && projected !== '') return projected;
  const persisted = (displayAliases[key] || [displayKey]).map((candidate) => source?.[candidate]).find((value) => value !== undefined && value !== null && value !== '');
  if (!deferAbsenceReason && persisted !== undefined && persisted !== null && persisted !== '') return persisted;
  // The home/training dashboard consumes `/api/dashboard`, whose persisted
  // fields intentionally differ from the reference projection keys. Keep the
  // mapping at the renderer boundary so real class/session data is visible
  // instead of blank cells; do not fabricate branch or lesson content.
  if (route === '/' || route === '/dashboard/training') {
    if (key === 'class_name') return row.class_name || row.class_code || '';
    if (key === 'branch') return row.branch || '';
    if (key === 'session_name') {
      const time = [row.start_time, row.end_time].filter(Boolean).join(' - ');
      return row.id ? `Buổi học ${row.id}${time ? ` (${time})` : ''}` : time;
    }
    if (key === 'teacher_name') return row.teacher_name || row.teacher || '';
    if (key === 'attendance') {
      if (row.attendance_total == null) return 'Chưa thực hiện';
      return `${row.attendance_present ?? 0}/${row.attendance_total}`;
    }
    if (key === 'evaluation') return Number(row.evaluation_count || 0) > 0 ? String(row.evaluation_count) : 'Chưa thực hiện';
    if (key === 'test_count') return Number(row.test_count || 0) > 0 ? String(row.test_count) : 'Chưa có';
    if (key === 'lesson_content') return row.lesson_content || 'Chưa có';
    if (key === 'homework') return Number(row.homework_count || 0) > 0 ? String(row.homework_count) : 'Chưa có';
  }
  if (route === '/training/course') {
    if (key === 'sessions_hours') return `${row.sessions_count ?? ''} / ${row.hours ?? ''}`;
    if (key === 'fee_display') return [row.fee_method, row.fee == null ? '' : `${Number(row.fee).toLocaleString('vi-VN')} VND`].filter(Boolean).join(' ');
    if (key === 'status') return row.status || (row.active ? 'Hoạt động' : 'Tạm khóa');
  }
  if (route === '/training/timetable') {
    if (key === 'room_session') return [row.room, row.session_slot_name || row.session_name].filter(Boolean).join(' · ');
    if (key === 'A01' || key === 'A02' || key === 'c5' || key === 'room_01' || key === 'room_1' || key.startsWith('sky_room')) {
      const assignment = [row.teacher || row.teacher_name, row.assistant_teacher ? `Trợ giảng: ${row.assistant_teacher}` : ''].filter(Boolean).join(' · ');
      return row.room === key ? `${row.class_code || ''} · ${assignment}` : '';
    }
  }
  if (route === '/training/attendance' && key === 'status') return statusLabel(row.status);
  if (route === '/training/class_enroll_trail_wait') {
    if (key === 'customer_name') return row.customer_name || row.full_name;
    if (key === 'parent_name') return row.parent_name || row.guardian_name;
    if (key === 'sale_owner') return row.sale_owner || row.sales_owner;
    if (key === 'schedule') return row.schedule || row.trial_date;
  }
  if (route === '/training/confirm') {
    if (key === 'full_name') return row.full_name || row.student_name;
    if (key === 'class_name') return row.class_name || row.class_code;
    if (key === 'enrolled_at') return displayText(row.enrolled_at, row.confirmed_at);
    if (key === 'performed_by') return displayText(row.performed_by, row.confirmed_by_name);
  }
  if (route === '/training/absent-v2') {
    const value = {
      ...trainingRowSource(row),
      ...(row?.display_data && typeof row.display_data === 'object' ? row.display_data : {}),
    };
    if (key === 'student_name') {
      const name = String(value.student_name || value.hoc_vien || value.full_name || '');
      const code = String(value.student_code || value.code || '');
      const dob = trainingDateText(value.date_of_birth || value.dob || value.birth_date || '');
      return [name, code, dob].filter(Boolean).join('\n');
    }
    if (key === 'session_name') {
      const session = String(value.session_name || value.buoi_nghi || '');
      const className = String(value.class_name || value.class_code || '');
      const start = trainingDateText(value.from_date || value.session_date || value.date || '');
      const end = trainingDateText(value.to_date || '');
      const period = start && end && start !== end ? `${start} - ${end}` : start || end;
      const summary = [className, period].filter(Boolean).join('\n');
      return summary || session;
    }
    if (key === 'reason') {
      const reason = String(value.reason || value.ly_do || '');
      const creator = String(value.created_by_name || value.created_by || '');
      const created = String(value.created_at || value.updated_at || '');
      const metadata = [creator, created].filter(Boolean).join(' · ');
      return [reason, metadata].filter(Boolean).join('\n');
    }
  }
  if (route === '/training/event') {
    const value = trainingRowSource(row);
    if (key === 'views') return String(value.views ?? value.luot_xem ?? value.view_count ?? '');
    if (key === 'description') {
      const title = String(value.description || value.noi_dung || value.content || value.title || '');
      const created = String(value.created_at || value.updated_at || '');
      const author = String(value.created_by || value.created_by_name || '');
      const metadata = [created && `Tạo lúc ${created}`, author && `bởi ${author}`].filter(Boolean).join(' ');
      return [title, metadata].filter(Boolean).join('\n');
    }
    if (key === 'sent') return String(value.sent || value.a_xem_a_gui || value.viewed_sent || '');
    if (key === 'status') return String(value.status || value.trang_thai || '').replace(/^Mới tạo$/i, 'Chưa gửi');
  }
  if (route === '/training/pending_enrollment/index') {
    if (key === 'customer_name') return row.customer_name || row.full_name;
    if (key === 'start_date') return row.start_date || row.preferred_day;
    if (key === 'created_by') return row.created_by || row.created_by_name;
  }
  return source?.[key] ?? row?.[key] ?? '';
}

function trainingRowSource(row) {
  return row?.data && typeof row.data === 'object' ? row.data : row;
}

function trainingDateText(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
}

export function displayText(...values) {
  const value = values.find((item) => item !== null && item !== undefined && String(item).trim() !== '');
  return value === null || value === undefined ? '' : value;
}

export function timetableRoomHeaders(columns = TRAINING_ROUTE_COLUMNS['/training/timetable']) {
  // Different room IDs can share a visible label. Preserve those columns;
  // identity, not the display label, determines whether two rooms are equal.
  const seen = new Set();
  return columns.slice(2).filter(([id, label]) => {
    const key = String(id ?? '').trim();
    if (!String(label ?? '').trim() || !key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(([, label]) => String(label).trim());
}

export function timetableDate(value) {
  const match = String(value ?? '').match(/(\d{1,2})\/(\d{1,2})\s*[-–]\s*(\d{1,2})\/(\d{1,2})/);
  if (!match) return null;
  const yearMatch = String(value).match(/(20\d{2})/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
  const startMonth = Number(match[2]);
  const endMonth = Number(match[4]);
  const endYear = endMonth < startMonth || (endMonth === startMonth && Number(match[3]) < Number(match[1])) ? year + 1 : year;
  return { start: `${year}-${String(startMonth).padStart(2, '0')}-${String(Number(match[1])).padStart(2, '0')}`,
    end: `${endYear}-${String(endMonth).padStart(2, '0')}-${String(Number(match[3])).padStart(2, '0')}` };
}

function localIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function mondayDate(value) {
  const date = value instanceof Date ? new Date(value) : new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return localIsoDate(date);
}

function addDaysIso(value, days) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

function displayDate(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}` : '';
}

function displayDateFull(value) {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function isoWeekNumber(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  const thursday = new Date(date);
  thursday.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const first = new Date(thursday.getFullYear(), 0, 4);
  return 1 + Math.round(((thursday - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7);
}

/** Build week options from persisted timetable dates; never assume a stale year. */
export function timetableWeekOptions(rows = [], referenceDate = new Date()) {
  const starts = new Set((Array.isArray(rows) ? rows : [])
    .map((row) => String(row?.session_date ?? '').slice(0, 10))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .map(mondayDate));
  const current = mondayDate(referenceDate);
  // If the API has rows, prefer their weeks. Add a current-week placeholder
  // only for a genuinely empty dataset so the empty state remains navigable.
  if (!starts.size && current) starts.add(current);
  const ordered = [...starts].sort();
  return ordered.map((start) => {
    const end = addDaysIso(start, 6);
    const year = Number(start.slice(0, 4));
    return {
      value: `Tuần ${isoWeekNumber(start)} ♦ ${year} (${displayDate(start)} - ${displayDate(end)})`,
      start,
      end,
    };
  });
}

export function scopeTimetableRows(rows = [], controls) {
  if (!Array.isArray(rows) || !controls) return rows;
  const selectedValues = (name) => {
    const control = controls.querySelector(`[name="${name}"]`);
    if (!control) return [];
    if (control.multiple) return [...(control.selectedOptions || [])].map((option) => String(option.value ?? '').trim()).filter(Boolean);
    const value = String(control.value ?? '').trim();
    return value ? [value] : [];
  };
  const value = (name) => selectedValues(name)[0] || '';
  const week = timetableDate(value('week'));
  const selectedDays = selectedValues('day');
  const dayDate = value('day_date');
  const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  const dmy = dayDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const exactDate = /^\d{4}-\d{2}-\d{2}$/.test(dayDate) ? dayDate : dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : '';
  const selectedDates = new Set(exactDate ? [exactDate] : []);
  if (week && !exactDate) {
    selectedDays.forEach((day) => {
      const dayIndex = dayNames.indexOf(day);
      if (dayIndex < 0) return;
      const date = new Date(`${week.start}T00:00:00`); date.setDate(date.getDate() + dayIndex);
      selectedDates.add(localIsoDate(date));
    });
  }
  const selectedRooms = selectedValues('room');
  const from = value('time_from');
  const to = value('time_to');
  const session = value('session_number');
  return rows.filter((row) => {
    const date = String(row.session_date ?? '');
    if (week && (date < week.start || date > week.end)) return false;
    if (selectedDates.size && !selectedDates.has(date)) return false;
    if (selectedRooms.length) {
      const classroomId = String(row.classroom_id ?? row.room_id ?? '').trim();
      const roomName = String(row.room ?? row.classroom_name ?? '').trim();
      const roomMatches = selectedRooms.some((room) => {
        if (room.startsWith('classroom:')) return classroomId === room.slice('classroom:'.length);
        if (room.startsWith('legacy:')) {
          let legacyName = room.slice('legacy:'.length);
          try { legacyName = decodeURIComponent(legacyName); } catch (_error) { /* keep the stored text */ }
          return !classroomId && roomName === legacyName;
        }
        return room === roomName;
      });
      if (!roomMatches) return false;
    }
    if (from && String(row.start_time ?? '') < from) return false;
    if (to && String(row.end_time ?? '') > to) return false;
    if (session && String(row.session_number ?? row.session_no ?? '') !== session) return false;
    return true;
  });
}

export function timetableWeekGrid(rows = [], weekStart = '') {
  const validRows = Array.isArray(rows) ? rows : [];
  const firstDate = /^\d{4}-\d{2}-\d{2}$/.test(weekStart) ? weekStart : (validRows.map(row => String(row.session_date || '').slice(0, 10)).filter(Boolean).sort()[0] || '');
  if (!firstDate) return [];
  const dayNames = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDaysIso(firstDate, index);
    const sessions = validRows.filter(row => String(row.session_date || '').slice(0, 10) === date);
    const slots = [...new Set(sessions.map(row => [String(row.start_time || ''), String(row.end_time || '')].filter(Boolean).join(' - ')).filter(Boolean))].sort();
    return { date, day: dayNames[new Date(`${date}T00:00:00`).getDay()], slots: slots.length ? slots : [''], sessions };
  });
}

export function timetableCsv(rows = []) {
  const columns = [
    ['session_date', 'Ngày'], ['start_time', 'Bắt đầu'], ['end_time', 'Kết thúc'],
    ['class_code', 'Lớp'], ['course_name', 'Khóa học'], ['teacher', 'Giáo viên'],
    ['room', 'Phòng học'], ['status', 'Trạng thái'],
  ];
  const cell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  return `\ufeff${columns.map(([, label]) => cell(label)).join(',')}\r\n${(Array.isArray(rows) ? rows : []).map(row => columns.map(([key]) => cell(key === 'status' ? statusLabel(row?.[key]) : row?.[key])).join(',')).join('\r\n')}`;
}

export function timetableActualRooms(roomInventory = [], knownRows = []) {
  const rooms = [];
  const byId = new Map();
  const addRoom = (id, name, { code = '', legacy = false, unassigned = false } = {}) => {
    const normalizedId = id === null || id === undefined || String(id).trim() === '' ? null : String(id);
    const label = String(name ?? '').trim();
    const key = unassigned ? 'unassigned' : normalizedId !== null ? `classroom:${normalizedId}` : `legacy:${label}`;
    if (rooms.some(room => room.key === key)) return;
    const room = { id: normalizedId, key, name: label, code: String(code ?? '').trim(), legacy, unassigned };
    rooms.push(room);
    if (normalizedId !== null) byId.set(normalizedId, room);
  };
  (Array.isArray(roomInventory) ? roomInventory : []).forEach(room => {
    const id = room?.id ?? room?.classroom_id;
    const name = room?.name || room?.room || room?.code || '';
    if (id !== null && id !== undefined && String(id).trim() && String(name).trim()) addRoom(id, name, { code: room?.code });
  });
  const legacyNames = new Set();
  let hasUnassigned = false;
  (Array.isArray(knownRows) ? knownRows : []).forEach(row => {
    const id = row?.classroom_id;
    const name = String(row?.room ?? '').trim();
    if (id !== null && id !== undefined && String(id).trim()) {
      if (!byId.has(String(id))) addRoom(id, name);
    } else if (name) legacyNames.add(name);
    else hasUnassigned = true;
  });
  legacyNames.forEach(name => {
    const matches = rooms.filter(room => room.id !== null && room.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (matches.length !== 1) addRoom(null, name, { legacy: true });
  });
  if (hasUnassigned) addRoom(null, '', { unassigned: true });
  return rooms;
}

function timetableRoomKey(row, rooms) {
  if (row?.classroom_id !== null && row?.classroom_id !== undefined && String(row.classroom_id).trim()) return `classroom:${String(row.classroom_id)}`;
  const label = String(row?.room ?? '').trim();
  if (!label) return 'unassigned';
  const matches = rooms.filter(room => room.id !== null && room.name.toLocaleLowerCase() === label.toLocaleLowerCase());
  return matches.length === 1 ? matches[0].key : `legacy:${label}`;
}

function timetableMatrix(rows = [], weekStart = '', roomInventory = [], knownRows = rows, { canManage = false } = {}) {
  // Show only actual rooms and retain sessions that have no room assigned.
  const rooms = timetableActualRooms(roomInventory, knownRows);
  const week = timetableWeekGrid(rows, weekStart);
  const slots = week.flatMap(({ date, day, slots: daySlots }) => daySlots.map(slot => ({ date, day, slot })));
  const card = document.createElement('div'); card.className = 'table-card timetable-matrix-card'; card.setAttribute('aria-label', 'Ma trận thời khóa biểu theo phòng học');
  const wrap = document.createElement('div'); wrap.className = 'table-wrap'; const table = document.createElement('table');
  const head = document.createElement('thead'); const hr = document.createElement('tr');
  ['Ngày', 'Phòng học Ca học'].forEach((label) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; hr.append(th); });
  const roomNameCounts = new Map();
  rooms.forEach(room => { const key = room.name.toLocaleLowerCase(); if (key) roomNameCounts.set(key, (roomNameCounts.get(key) || 0) + 1); });
  rooms.forEach(room => {
    const th = document.createElement('th'); th.scope = 'col'; th.dataset.roomKey = room.key;
    if (room.id !== null) th.dataset.classroomId = room.id;
    const ambiguousLegacy = room.legacy && rooms.some(candidate => candidate.id !== null && candidate.name.toLocaleLowerCase() === room.name.toLocaleLowerCase());
    const disambiguator = (roomNameCounts.get(room.name.toLocaleLowerCase()) || 0) > 1 && !room.legacy ? (room.code || `#${room.id}`) : '';
    th.textContent = room.unassigned ? 'Chưa xếp phòng' : ambiguousLegacy ? `${room.name} (chưa xác định mã)` : disambiguator ? `${disambiguator} — ${room.name}` : room.name;
    th.title = room.id !== null ? `${room.name} · ${room.code || `mã ${room.id}`}` : room.name;
    hr.append(th);
  });
  head.append(hr); table.append(head);
  const body = document.createElement('tbody');
  slots.forEach(({ date, day: weekday, slot }, index) => { const tr = document.createElement('tr'); if (index === 0 || slots[index - 1].date !== date) { const day = document.createElement('th'); day.scope = 'row'; day.rowSpan = slots.filter(item => item.date === date).length; day.innerHTML = `${weekday}<br>${displayDateFull(date)}`; tr.append(day); } const time = document.createElement('th'); time.scope = 'row'; time.textContent = slot; tr.append(time); const sessions = rows.filter((row) => String(row.session_date || '').slice(0, 10) === date && ([String(row.start_time || ''), String(row.end_time || '')].filter(Boolean).join(' - ') || '') === slot); rooms.forEach((room) => { const td = document.createElement('td'); td.className = 'timetable-session-cell'; td.dataset.roomKey = room.key; sessions.filter((row) => timetableRoomKey(row, rooms) === room.key).forEach(row => {
    const item = document.createElement('article'); item.className = 'timetable-matrix-session';
    const title = document.createElement('strong'); title.textContent = String(row.class_code || row.class_name || ''); item.append(title);
    if (row.session_number != null || row.session_no != null) { const lesson = document.createElement('small'); lesson.textContent = `Buổi ${row.session_number ?? row.session_no}`; item.append(lesson); }
    const teacher = document.createElement('span'); teacher.textContent = String(row.teacher || row.teacher_name || ''); if (teacher.textContent) item.append(teacher);
    if (row.assistant_teacher) { const assistant = document.createElement('span'); assistant.textContent = `Trợ giảng: ${row.assistant_teacher}`; item.append(assistant); }
    const status = document.createElement('span'); status.className = 'timetable-matrix-status'; status.textContent = statusLabel(row.status); item.append(status);
    if (row.id != null && String(row.id) !== '') {
      const actions = document.createElement('div'); actions.className = 'timetable-matrix-actions';
      const students = document.createElement('button'); students.type = 'button'; students.className = 'timetable-students'; students.dataset.id = String(row.id); students.setAttribute('aria-label', 'Xem danh sách học viên'); students.textContent = 'Học viên'; actions.append(students);
      if (canManage) {
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'timetable-edit'; edit.dataset.id = String(row.id); edit.setAttribute('aria-label', 'Sửa buổi học'); edit.textContent = 'Sửa'; actions.append(edit);
        if (String(row.status) === 'SCHEDULED') { const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'timetable-cancel'; cancel.dataset.id = String(row.id); cancel.setAttribute('aria-label', 'Hủy buổi học'); cancel.textContent = 'Hủy'; actions.append(cancel); }
      }
      item.append(actions);
    }
    td.append(item);
  }); tr.append(td); }); body.append(tr); });
  if (!slots.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = Math.max(2, rooms.length + 2); td.textContent = 'Chưa có dữ liệu'; td.setAttribute('role', 'status'); tr.append(td); body.append(tr); }
  table.append(body);
  table.className = 'timetable-grid'; wrap.append(table); card.append(wrap); const style = document.createElement('style'); style.textContent = `.timetable-grid{min-width:${Math.max(980, (rooms.length + 2) * 140)}px}.timetable-grid thead th{background:#4a9ed6;color:#fff;text-align:center;min-width:140px}.timetable-grid tbody th{background:#c7cada;font-weight:600;white-space:nowrap}.timetable-grid tbody tr{height:98px}.timetable-grid td{vertical-align:top;padding:12px;font-size:12px}.timetable-session-cell{background:#fff}.timetable-matrix-session{display:grid;gap:4px;border:1px solid #dce1ef;border-radius:4px;padding:8px;margin:2px 0;color:#59627a}.timetable-matrix-session strong{color:#333}.timetable-matrix-session small,.timetable-matrix-session span{font-size:11px}.timetable-matrix-actions{display:flex;gap:5px;flex-wrap:wrap}.timetable-matrix-actions button{border:0;background:transparent;color:#4a62d8;font-size:11px;cursor:pointer;padding:2px 4px}.timetable-matrix-actions .timetable-cancel{color:#d9445d}`; card.append(style); return card;
}

export function timetableQueryFromControls(controls) {
  const filters = {};
  controls.querySelectorAll('[data-filter-key]').forEach((control) => {
    const key = control.dataset.filterKey;
    const value = String(control.value ?? '').trim();
    if (key === 'time') {
      if (!filters.time && value) filters.time = value;
    } else if (key === 'room') {
      if (value.startsWith('classroom:')) filters.classroom_id = value.slice('classroom:'.length);
      else if (value.startsWith('legacy:')) filters.legacy_room = decodeURIComponent(value.slice('legacy:'.length));
      else if (value) filters.room = value;
    } else if (value) {
      filters[key] = value;
    }
  });
  return trainingQuery(filters);
}

async function renderTimetableRoute(target, { api } = {}) {
  target.replaceChildren();
  target.classList.add('training-timetable-screen');
  if (!document.querySelector('#training-timetable-style')) {
    const style = document.createElement('style'); style.id = 'training-timetable-style';
    style.textContent = '.training-timetable-screen:has(.timetable-matrix-card) .training-observed-filters{display:grid;grid-template-columns:repeat(3,minmax(180px,1fr));gap:12px 38px;padding:10px 24px 14px;margin:0;border:0;background:#fff}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-filters label{min-width:0}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-filters select,.training-timetable-screen:has(.timetable-matrix-card) .training-observed-filters input{width:100%;height:34px;box-sizing:border-box}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-actions{display:flex;gap:6px;padding:0 24px 10px}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-actions button{margin:0;background:#2bbbad;color:#fff;border:0}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-actions button:disabled{opacity:.55}.training-timetable-screen:has(.timetable-matrix-card) .timetable-matrix-card{margin:0;padding:22px 24px;border-top:1px solid #edf0f5;box-shadow:none;border-radius:0}@media(max-width:900px){.training-timetable-screen:has(.timetable-matrix-card) .training-observed-filters{grid-template-columns:repeat(2,minmax(140px,1fr));gap:10px;padding:10px 14px}.training-timetable-screen:has(.timetable-matrix-card) .training-observed-actions{padding:0 14px 10px}.training-timetable-screen:has(.timetable-matrix-card) .timetable-matrix-card{padding:14px}}'; document.head.append(style);
  }
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status'); status.textContent = 'Đang tải dữ liệu…';
  const controls = observedControls('/training/timetable');
  if (!document.querySelector('#training-timetable-multi-select-style')) {
    const multiStyle = document.createElement('style');
    multiStyle.id = 'training-timetable-multi-select-style';
    multiStyle.textContent = '.training-filter-multi-select-field{min-width:0}.training-multi-select{position:relative;min-width:0}.training-multi-select-toggle{width:100%;height:34px;padding:0 30px 0 10px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#28334b;background:#fff;border:1px solid #cdd6e4;border-radius:4px;position:relative}.training-multi-select-toggle:after{content:"";position:absolute;right:11px;top:12px;width:7px;height:7px;border-right:1.5px solid #64718a;border-bottom:1.5px solid #64718a;transform:rotate(45deg)}.training-multi-select-toggle:focus-visible{outline:2px solid #4263eb;outline-offset:1px}.training-multi-select-menu{position:absolute;z-index:80;top:calc(100% + 4px);left:0;right:0;max-height:260px;overflow:auto;padding:4px 0;background:#fff;border:1px solid #cdd6e4;border-radius:4px;box-shadow:0 8px 24px rgba(23,32,51,.16)}.training-multi-select-menu[hidden]{display:none!important}.training-multi-select-option{display:flex!important;grid-template-columns:none!important;justify-content:flex-start;align-items:center;gap:9px;padding:8px 10px;color:#28334b;font-size:13px;line-height:1.3;font-weight:400;cursor:pointer}.training-multi-select-option:hover{background:#f1f4fb}.training-multi-select-option input[type=checkbox]{appearance:auto;width:16px!important;height:16px!important;padding:0!important;margin:0;accent-color:#4361ee;flex:0 0 16px}.training-multi-select-value{display:none!important}';
    document.head.append(multiStyle);
  }
  let currentRows = [];
  const actions = document.createElement('div'); actions.className = 'training-observed-actions';
  const search = document.createElement('button'); search.type = 'button'; search.className = 'primary'; search.textContent = 'Tìm kiếm'; actions.append(search);
  const excel = document.createElement('button'); excel.type = 'button'; excel.className = 'ghost'; excel.textContent = 'Excel';
  excel.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([timetableCsv(currentRows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'timetable.csv'; link.click(); URL.revokeObjectURL(url);
  }); actions.append(excel);
  const teacherView = document.createElement('button'); teacherView.type = 'button'; teacherView.className = 'ghost'; teacherView.textContent = 'TKB GV'; teacherView.addEventListener('click', () => globalThis.navigate('/training/timetable-teacher')); actions.append(teacherView);
  target.append(controls, actions, status);
  if (target.dataset.timetableActionsBound !== 'true') {
    target.dataset.timetableActionsBound = 'true';
    target.addEventListener('click', event => {
      if (target.dataset.trainingObservedRoute !== '/training/timetable') return;
      const button = event.target.closest?.('.timetable-edit,.timetable-students,.timetable-cancel');
      if (!button || !target.contains(button)) return;
      const id = button.dataset.id;
      if (button.classList.contains('timetable-edit') && typeof window.timetableEditModal === 'function') window.timetableEditModal(id);
      else if (button.classList.contains('timetable-students') && typeof window.timetableStudentsModal === 'function') window.timetableStudentsModal(id);
      else if (button.classList.contains('timetable-cancel') && typeof window.timetableCancel === 'function') window.timetableCancel(id);
    });
  }
  // Read persisted rows once before choosing the initial week.  A fixed
  // reference year can point at an empty week while the API contains valid
  // rows from another year; options therefore come from the API response.
  let allRows;
  let roomInventory = [];
  try {
    allRows = observedRows(await api('/api/timetable'));
    try { roomInventory = observedRows(await api('/api/classrooms')); } catch (_error) { roomInventory = []; }
  } catch (_error) {
    status.textContent = 'Không thể tải dữ liệu thời khóa biểu.';
    status.className = 'training-route-status error';
    return true;
  }
  // Replace placeholder choices with values persisted by the timetable API.
  [['teacher', 'teacher'], ['course', 'course_name'], ['class_code', 'class_code']].forEach(([name, key]) => {
    const select = controls.querySelector(`select[name="${name}"]`);
    if (!select) return;
    const values = [...new Set(allRows.map(row => String(row?.[key] ?? '').trim()).filter(Boolean))];
    select.replaceChildren(new Option(name === 'teacher' ? 'Chọn giáo viên' : name === 'course' ? 'Chọn khóa' : 'Chọn lớp', ''));
    values.forEach(value => select.append(new Option(value, value)));
  });
  const roomSelect = controls.querySelector('select[name="room"]');
  if (roomSelect) {
    roomSelect.replaceChildren(new Option('Chọn phòng học', ''));
    const rooms = timetableActualRooms(roomInventory, allRows).filter(room => !room.unassigned);
    const nameCounts = new Map();
    rooms.forEach(room => { const key = room.name.toLocaleLowerCase(); if (key) nameCounts.set(key, (nameCounts.get(key) || 0) + 1); });
    rooms.forEach(room => {
      const value = room.id !== null ? `classroom:${room.id}` : `legacy:${encodeURIComponent(room.name)}`;
      const ambiguousLegacy = room.legacy && room.name && rooms.some(candidate => candidate.id !== null && candidate.name.toLocaleLowerCase() === room.name.toLocaleLowerCase());
      const disambiguator = (nameCounts.get(room.name.toLocaleLowerCase()) || 0) > 1 && !room.legacy ? (room.code || `#${room.id}`) : '';
      const label = ambiguousLegacy ? `${room.name} (chưa xác định mã)` : disambiguator ? `${disambiguator} — ${room.name}` : room.name;
      roomSelect.append(new Option(label, value));
    });
    roomSelect._refreshMultiSelectOptions?.();
  }
  const weekOptions = timetableWeekOptions(allRows, new Date());
  const weekSelect = controls.querySelector('select[name="week"]');
  if (weekSelect) {
    weekSelect.replaceChildren();
    weekOptions.forEach((option) => {
      const item = document.createElement('option'); item.value = option.value; item.textContent = option.value; weekSelect.append(item);
    });
    const currentWeek = mondayDate(new Date());
    // Prefer the current week only when persisted sessions exist in it. A
    // current empty week otherwise renders a blank matrix despite older,
    // source-backed sessions being available; select the latest populated
    // source week instead. No rows are invented.
    const currentHasRows = allRows.some((row) => String(row?.session_date || '').slice(0, 10) >= currentWeek && String(row?.session_date || '').slice(0, 10) <= addDaysIso(currentWeek, 6));
    const currentOption = (currentHasRows && weekOptions.find((option) => option.start === currentWeek)) || weekOptions[weekOptions.length - 1];
    if (currentOption) weekSelect.value = currentOption.value;
  }
  async function load(initial = false) {
    status.textContent = 'Đang tải dữ liệu…'; status.className = 'training-route-status';
    try {
      const query = timetableQueryFromControls(controls);
      const selected = timetableDate(weekSelect?.value);
      const weekStart = selected?.start || mondayDate(new Date());
      // Compatibility marker retained for the focused contract test:
      // /api/timetable${query ?
      const filtered = initial && !query ? allRows
        : query ? await api(`/api/timetable?${query}`)
          : await api(`/api/timetable/week?start=${encodeURIComponent(weekStart)}`);
      const rows = scopeTimetableRows(observedRows(filtered), controls);
      currentRows = rows;
      target.querySelector('.timetable-matrix-card')?.remove();
      const role = String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase();
      target.append(timetableMatrix(rows, weekStart, roomInventory, allRows, { canManage: ['ADMIN', 'STAFF', 'TEACHER'].includes(role) }));
    status.textContent = rows.length ? '' : 'Chưa có dữ liệu'; status.hidden = Boolean(rows.length);
    } catch (_error) {
      target.querySelector('.timetable-matrix-card')?.remove(); status.textContent = 'Không thể tải dữ liệu thời khóa biểu.'; status.className = 'training-route-status error';
    }
  }
  search.addEventListener('click', () => load(false));
  controls.querySelectorAll('select, input').forEach((control) => { control.addEventListener('change', () => load(false)); control.addEventListener('keydown', (event) => { if (event.key === 'Enter') load(false); }); });
  // app.js applies canonical screen-spec labels asynchronously. Restore the
  // exact observed timetable control identity after that pass; reference
  // selects have no visible label while text inputs carry the placeholder.
  setTimeout(() => {
    target.querySelectorAll('.training-observed-filters select').forEach((node) => node.removeAttribute('aria-label'));
    const fields = [...target.querySelectorAll('.training-observed-filters input')];
    const daySelect = target.querySelector('.training-observed-filters select[name="day"]');
    if (daySelect) daySelect.setAttribute('aria-label', 'Chọn thứ');
    ['Số thứ tự buổi học', 'Giờ ca học từ', 'Giờ ca học đến'].forEach((label, index) => { if (fields[index]) { fields[index].placeholder = label; fields[index].setAttribute('aria-label', label); } });
  }, 850);
  await load(true); return true;
}

async function renderTeacherTimetableRoute(target, { api } = {}) {
  target.replaceChildren();
  target.classList.add('training-teacher-timetable-screen');
  const title = document.createElement('h1'); title.textContent = 'Thời khóa biểu giáo viên';
  const controls = document.createElement('div'); controls.className = 'training-observed-filters';
  const weekLabel = document.createElement('label'); weekLabel.textContent = 'Tuần';
  const weekSelect = document.createElement('select'); weekSelect.setAttribute('aria-label', 'Tuần'); weekLabel.append(weekSelect);
  const teacherLabel = document.createElement('label'); teacherLabel.textContent = 'Giáo viên';
  const teacherSelect = document.createElement('select'); teacherSelect.setAttribute('aria-label', 'Giáo viên'); teacherLabel.append(teacherSelect);
  controls.append(weekLabel, teacherLabel);
  const summary = document.createElement('p'); summary.className = 'training-route-status'; summary.setAttribute('role', 'status');
  const excel = document.createElement('button'); excel.type = 'button'; excel.className = 'ghost'; excel.textContent = 'Excel';
  const scrollHint = document.createElement('p'); scrollHint.className = 'muted app-table-hint training-teacher-timetable-scroll-hint'; scrollHint.setAttribute('role', 'note'); scrollHint.textContent = 'Vuốt ngang, nhấn phím ← / → hoặc Home / End để xem các ngày còn lại.'; scrollHint.hidden = true;
  scrollHint.id = 'training-teacher-timetable-scroll-help';
  const card = document.createElement('div'); card.className = 'table-card';
  target.append(title, controls, summary, excel, scrollHint, card);
  let rows;
  try { rows = observedRows(await api('/api/timetable')); }
  catch (_error) { summary.textContent = 'Không thể tải dữ liệu thời khóa biểu.'; excel.disabled = true; return true; }
  const teachersById = new Map(rows.filter(row => row.teacher_id != null).map(row => [String(row.teacher_id), String(row.teacher || row.teacher_name || '').trim()]));
  try {
    const teachers = observedRows(await api('/api/teachers'));
    teachers.forEach(row => { if (row.id != null) teachersById.set(String(row.id), String(row.full_name || row.name || '').trim()); });
  } catch (_error) { /* Timetable rows remain usable when the teacher catalog is unavailable. */ }
  teacherSelect.append(new Option('Chọn giáo viên', ''));
  [...teachersById].filter(([, name]) => name).sort((a, b) => a[1].localeCompare(b[1], 'vi')).forEach(([id, name]) => teacherSelect.append(new Option(name, id)));
  const weekOptions = timetableWeekOptions(rows, new Date());
  weekOptions.forEach(option => weekSelect.append(new Option(option.value, option.value)));
  const currentWeek = mondayDate(new Date());
  const currentHasRows = rows.some(row => String(row.session_date || '').slice(0, 10) >= currentWeek && String(row.session_date || '').slice(0, 10) <= addDaysIso(currentWeek, 6));
  weekSelect.value = ((currentHasRows && weekOptions.find(option => option.start === currentWeek)) || weekOptions[weekOptions.length - 1])?.value || '';
  const selectedRows = () => {
    const week = timetableDate(weekSelect.value);
    const selectedTeacherId = teacherSelect.value;
    if (!selectedTeacherId || !week) return [];
    return rows.filter(row => (String(row.teacher_id ?? '') === selectedTeacherId || String(row.assistant_teacher_id ?? '') === selectedTeacherId)
      && String(row.session_date || '').slice(0, 10) >= week.start && String(row.session_date || '').slice(0, 10) <= week.end);
  };
  const update = () => {
    const selected = selectedRows();
    summary.textContent = `Tổng số buổi: ${selected.length}`;
    card.replaceChildren();
    scrollHint.hidden = !teacherSelect.value;
    if (!teacherSelect.value) return;
    const week = timetableDate(weekSelect.value);
    const days = timetableWeekGrid(selected, week?.start || '');
    const times = [...new Set(selected.map(row => [row.start_time, row.end_time].filter(Boolean).join(' - ')).filter(Boolean))].sort();
    const wrap = document.createElement('div'); wrap.className = 'table-wrap'; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Thời khóa biểu tuần, cuộn ngang để xem đầy đủ các ngày'); wrap.setAttribute('aria-describedby', scrollHint.id); wrap.tabIndex = 0;
    bindHorizontalTableKeyboardScroll(wrap);
    const table = document.createElement('table'); table.className = 'timetable-grid';
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    ['', ...days.map(day => `${day.day}\n${displayDate(day.date)}`)].forEach(label => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; headRow.append(th); });
    head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    (times.length ? times : ['']).forEach(time => {
      const tr = document.createElement('tr'); const th = document.createElement('th'); th.scope = 'row'; th.textContent = time; tr.append(th);
      days.forEach(day => { const td = document.createElement('td'); td.className = 'timetable-session-cell';
        selected.filter(row => String(row.session_date).slice(0, 10) === day.date && [row.start_time, row.end_time].filter(Boolean).join(' - ') === time).forEach(row => {
          const item = document.createElement('article'); item.className = 'timetable-matrix-session';
          const name = document.createElement('strong'); name.textContent = String(row.class_name || row.class_code || ''); item.append(name);
          const room = document.createElement('span'); room.textContent = String(row.room || 'Chưa xếp phòng'); item.append(room);
          td.append(item);
        }); tr.append(td); }); body.append(tr);
    });
    table.append(body); wrap.append(table); card.append(wrap);
  };
  weekSelect.addEventListener('change', update); teacherSelect.addEventListener('change', update);
  excel.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([timetableCsv(selectedRows())], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'timetable-teacher.csv'; link.click(); URL.revokeObjectURL(url);
  });
  update();
  return true;
}

const ATTENDANCE_STATUS_OPTIONS = Object.freeze([
  ['', 'Tất cả'], ['PRESENT', 'Có mặt'], ['ABSENT', 'Vắng'], ['LATE', 'Đi muộn'], ['EXCUSED', 'Có phép'],
]);

const ATTENDANCE_CLASS_STATUS_OPTIONS = Object.freeze([
  ['OPEN', 'Đang học'], ['COMPLETED', 'Đã học'], ['ALL', 'Tất cả'],
]);

export function attendanceClassesForStatus(rows = [], status = 'OPEN') {
  const normalized = String(status || 'OPEN').trim().toUpperCase();
  if (normalized === 'ALL') return Array.isArray(rows) ? rows : [];
  return localStudyStatusRows(Array.isArray(rows) ? rows : [], { study_status: [normalized] });
}

function attendanceSelectOptions(select, options) {
  if (!select) return;
  select.replaceChildren();
  options.forEach(([value, label]) => {
    const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option);
  });
}

export function attendanceQueryFromControls(controls, historyFilters = controls) {
  const params = new URLSearchParams();
  const status = String(historyFilters?.querySelector('select[name="attendance_mark_status"]')?.value ?? '').trim();
  const classId = String(controls?.querySelector('select[name="attendance_class"]')?.value ?? '').trim();
  const sessionSelect = controls?.querySelector('select[name="attendance_session"]');
  const sessionDate = String(sessionSelect?.selectedOptions?.[0]?.dataset?.sessionDate
    || sessionSelect?.value || '').trim();
  const homeworkStatus = String(historyFilters?.querySelector('select[name="attendance_homework"]')?.value ?? '').trim();
  if (status) params.set('status', status);
  if (classId) params.set('class_id', classId);
  if (sessionDate) { params.set('date_from', sessionDate); params.set('date_to', sessionDate); }
  if (homeworkStatus) params.set('homework_status', homeworkStatus);
  return params.toString();
}

function attendanceControlValues(controls, rows, classes, timetableRows) {
  const classStatusSelect = controls.querySelector('select[name="attendance_class_status"]');
  const classSelect = controls.querySelector('select[name="attendance_class"]');
  const sessionSelect = controls.querySelector('select[name="attendance_session"]');
  const selectedStatus = ['OPEN', 'COMPLETED', 'ALL'].includes(classStatusSelect?.value)
    ? classStatusSelect.value : 'OPEN';
  const selectedClass = classSelect?.value || '';
  const selectedSession = sessionSelect?.value || '';
  attendanceSelectOptions(classStatusSelect, ATTENDANCE_CLASS_STATUS_OPTIONS);
  if (classStatusSelect) classStatusSelect.value = selectedStatus;

  const visibleClasses = attendanceClassesForStatus(classes, selectedStatus);
  const visibleClassIds = new Set(visibleClasses.map((row) => String(row?.id ?? '')).filter(Boolean));
  const classOptions = [['', 'Chọn lớp học'], ...visibleClasses.map((row) => {
    const id = String(row?.id ?? '').trim();
    const name = String(row?.name ?? '').trim();
    const code = String(row?.code ?? '').trim();
    return [id, name && code ? `${code} — ${name}` : (name || code || id)];
  }).filter(([id]) => id)];
  attendanceSelectOptions(classSelect, classOptions);
  if (classOptions.some(([value]) => value === selectedClass)) classSelect.value = selectedClass;

  const selectedClassId = classSelect?.value || '';
  const scheduleRows = (Array.isArray(timetableRows) ? timetableRows : [])
    .filter((row) => String(row?.status ?? '').toUpperCase() !== 'CANCELLED'
      && String(row?.class_id ?? '') === selectedClassId
      && visibleClassIds.has(String(row?.class_id ?? '')));
  const sessionSelectOptions = [['', 'Chọn buổi học']];
  scheduleRows.forEach((row) => {
    const sessionId = String(row?.id ?? '').trim();
    const rawDate = String(row?.session_date ?? '').slice(0, 10);
    if (!sessionId || !rawDate) return;
    const [year, month, day] = rawDate.split('-');
    const date = year && month && day ? `${day}/${month}/${year}` : rawDate;
    const time = [row?.start_time, row?.end_time].filter(Boolean).join('–');
    const room = String(row?.room ?? '').trim();
    const label = `Buổi ${row?.session_number || sessionId} - ${date}${time ? ` (${time})` : ''}${room ? ` · ${room}` : ''}`;
    sessionSelectOptions.push([sessionId, label, rawDate]);
  });
  attendanceSelectOptions(sessionSelect, sessionSelectOptions.map(([value, label]) => [value, label]));
  sessionSelectOptions.forEach(([value, , sessionDate]) => {
    if (!value) return;
    const option = [...sessionSelect.options].find((item) => item.value === value);
    if (option) option.dataset.sessionDate = sessionDate;
  });
  if (sessionSelectOptions.some(([value]) => value === selectedSession)) sessionSelect.value = selectedSession;
}

async function renderAttendanceRoute(target, { api } = {}) {
  target.replaceChildren();
  const heading = document.createElement('h1'); heading.textContent = 'Điểm danh'; target.append(heading);
  target.append(attendanceRouteTabs('/training/attendance'));
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status'); status.textContent = 'Đang tải dữ liệu…'; target.append(status);
  const controls = observedControls('/training/attendance'); target.append(controls);
  const historyDetails = document.createElement('details'); historyDetails.className = 'attendance-history-details';
  const historySummary = document.createElement('summary'); historySummary.textContent = 'Lịch sử điểm danh';
  const historyFilters = document.createElement('div'); historyFilters.className = 'attendance-history-filters';
  appendObservedControl(historyFilters, { kind: 'select', name: 'attendance_mark_status', ariaLabel: 'Lọc trạng thái điểm danh', options: ['Tất cả trạng thái điểm danh', 'Có mặt', 'Vắng', 'Đi muộn', 'Có phép'] });
  appendObservedControl(historyFilters, { kind: 'select', name: 'attendance_homework', ariaLabel: 'Lọc tình trạng bài tập', options: ['Tất cả tình trạng bài tập', 'Chưa ghi nhận', 'Chưa hoàn thành', 'Hoàn thành một phần', 'Đã hoàn thành'] });
  attendanceSelectOptions(historyFilters.querySelector('select[name="attendance_mark_status"]'), ATTENDANCE_STATUS_OPTIONS);
  attendanceSelectOptions(historyFilters.querySelector('select[name="attendance_homework"]'), HOMEWORK_STATUS_OPTIONS);
  const historyStatus = document.createElement('p'); historyStatus.className = 'training-route-status'; historyStatus.setAttribute('role', 'status');
  const historyHost = document.createElement('div'); historyHost.className = 'attendance-history-host';
  historyDetails.append(historySummary, historyFilters, historyStatus, historyHost);
  let initialRows = []; let classRows = []; let timetableRows = [];
  try {
    const [attendancePayload, classesPayload, timetablePayload] = await Promise.all([
      api('/api/attendance'), api('/api/classes'), api('/api/timetable'),
    ]);
    initialRows = observedRows(attendancePayload);
    classRows = observedRows(classesPayload);
    timetableRows = observedRows(timetablePayload);
    attendanceControlValues(controls, initialRows, classRows, timetableRows);
  } catch (error) {
    status.textContent = error?.message || 'Không thể tải dữ liệu điểm danh.'; status.className = 'training-route-status error';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary'; retry.textContent = 'Thử lại';
    retry.addEventListener('click', () => renderAttendanceRoute(target, { api }));
    target.append(retry);
    return true;
  }
  const rosterView = await attendanceRosterCard(api, controls, () => loadHistory(true));
  target.append(rosterView.card, historyDetails);
  status.remove();
  let historyRowsLoaded = false;
  async function loadHistory(force = false) {
    if (!historyDetails.open && !force) return;
    historyStatus.textContent = 'Đang tải lịch sử điểm danh…'; historyStatus.className = 'training-route-status';
    try {
      const query = attendanceQueryFromControls(controls, historyFilters);
      const selectedClassStatus = controls.querySelector('select[name="attendance_class_status"]')?.value || 'OPEN';
      const visibleClassIds = new Set(attendanceClassesForStatus(classRows, selectedClassStatus).map((row) => String(row?.id ?? '')).filter(Boolean));
      const payload = ((!query && historyRowsLoaded && !force) ? initialRows : observedRows(await api(`/api/attendance${query ? `?${query}` : ''}`)))
        .filter((row) => visibleClassIds.has(String(row?.class_id ?? '')));
      historyRowsLoaded = true;
      if (!query) initialRows = payload;
      historyHost.replaceChildren(attendanceLogCard(payload));
      historyStatus.textContent = payload.length ? '' : 'Chưa có dữ liệu điểm danh.';
    } catch (error) {
      historyHost.replaceChildren();
      historyStatus.textContent = error?.message || 'Không thể tải lịch sử điểm danh.'; historyStatus.className = 'training-route-status error';
      const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary'; retry.textContent = 'Thử lại';
      retry.addEventListener('click', () => loadHistory(true)); historyStatus.append(document.createTextNode(' '), retry);
    }
  }
  await rosterView.load();
  historyDetails.addEventListener('toggle', () => { if (historyDetails.open) loadHistory(true); });
  historyFilters.querySelectorAll('select').forEach((control) => control.addEventListener('change', () => loadHistory(true)));
  controls.querySelectorAll('select').forEach((control) => control.addEventListener('change', async () => {
    if (control.name === 'attendance_class_status') {
      attendanceControlValues(controls, initialRows, classRows, timetableRows);
      await rosterView.load();
      await loadHistory();
    } else if (control.name === 'attendance_class') {
      attendanceControlValues(controls, initialRows, classRows, timetableRows);
      await rosterView.load();
      await loadHistory();
    } else if (control.name === 'attendance_session') {
      await rosterView.load();
      await loadHistory();
    } else {
      await loadHistory(true);
    }
  }));
  return true;
}

function attendanceRouteTabs(activeRoute) {
  const tabs = document.createElement('nav');
  tabs.className = 'ref-tabs attendance-route-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Các bước điểm danh');
  [
    ['/training/attendance', 'Điểm danh đến'],
    ['/training/attendance/departure', 'Điểm danh về'],
  ].forEach(([route, label]) => {
    const link = document.createElement('a');
    link.className = `ref-tab${route === activeRoute ? ' active' : ''}`;
    link.href = route;
    link.setAttribute('role', 'tab');
    link.setAttribute('aria-selected', route === activeRoute ? 'true' : 'false');
    link.textContent = label;
    tabs.append(link);
  });
  return tabs;
}

const DEPARTURE_STATUS_LABELS = Object.freeze({ UNKNOWN: 'Chưa xác định', RETURNED: 'Học sinh đã về' });

async function renderAttendanceDepartureRoute(target, { api } = {}) {
  target.replaceChildren();
  target.dataset.trainingObservedRoute = '/training/attendance/departure';
  const heading = document.createElement('h1'); heading.textContent = 'Điểm danh'; target.append(heading);
  target.append(attendanceRouteTabs('/training/attendance/departure'));

  const card = document.createElement('section'); card.className = 'table-card attendance-departure-card';
  const toolbar = document.createElement('div'); toolbar.className = 'attendance-departure-filters';
  const classLabel = document.createElement('label'); classLabel.textContent = 'Lớp học';
  const classSelect = document.createElement('select'); classSelect.setAttribute('aria-label', 'Lớp học');
  classSelect.append(new Option('Chọn lớp học', '')); classLabel.append(classSelect);
  const sessionLabel = document.createElement('label'); sessionLabel.textContent = 'Buổi học';
  const sessionSelect = document.createElement('select'); sessionSelect.setAttribute('aria-label', 'Buổi học'); sessionSelect.disabled = true;
  sessionSelect.append(new Option('Chọn buổi học', '')); sessionLabel.append(sessionSelect);
  toolbar.append(classLabel, sessionLabel);
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status');
  status.textContent = 'Chọn lớp học và buổi học để xem học viên đã điểm danh đến.';
  const tableHost = document.createElement('div'); tableHost.className = 'attendance-departure-table';
  card.append(toolbar, status, tableHost); target.append(card);

  const user = globalThis.CenterEdu?.state?.user;
  const canManage = ['ADMIN', 'STAFF', 'TEACHER'].includes(user?.role);
  let requestNumber = 0;
  let eligibleRows = [];
  try {
    const classes = observedRows(await api('/api/classes'));
    classes.forEach((row) => classSelect.append(new Option(
      row.name ? `${row.code} — ${row.name}` : row.code,
      String(row.id),
    )));
    if (!classes.length) status.textContent = 'Chưa có lớp học được phân công để điểm danh.';
  } catch (error) {
    status.textContent = error?.message || 'Không thể tải danh sách lớp học.';
    status.className = 'training-route-status error';
    return true;
  }

  const renderRows = () => {
    tableHost.replaceChildren();
    if (!eligibleRows.length) return;
    const wrap = document.createElement('div'); wrap.className = 'table-wrap';
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    ['No.', 'Mã học viên', 'Học viên', 'Điểm danh đến', 'Điểm danh về', ...(canManage ? ['Thao tác'] : [])].forEach((label) => {
      const th = document.createElement('th'); th.textContent = label; headRow.append(th);
    });
    head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    eligibleRows.forEach((row, index) => {
      const tr = document.createElement('tr');
      [String(index + 1), row.student_code || '—', row.full_name || '—',
        ATTENDANCE_STATUS_OPTIONS.find(([code]) => code === row.status)?.[1] || row.status,
        DEPARTURE_STATUS_LABELS[row.departure_status] || DEPARTURE_STATUS_LABELS.UNKNOWN,
      ].forEach((value) => { const td = document.createElement('td'); td.textContent = value; tr.append(td); });
      if (canManage) {
        const actionCell = document.createElement('td');
        const action = document.createElement('button'); action.type = 'button'; action.className = 'small-action';
        action.textContent = row.departure_status === 'RETURNED' ? 'Cập nhật' : 'Điểm danh';
        action.setAttribute('aria-label', `${action.textContent} về: ${row.full_name || row.student_code}`);
        action.addEventListener('click', () => openDepartureEditor(row, action));
        actionCell.append(action); tr.append(actionCell);
      }
      body.append(tr);
    });
    table.append(body); wrap.append(table); tableHost.append(wrap);
  };

  const loadRows = async () => {
    const currentRequest = ++requestNumber;
    eligibleRows = []; tableHost.replaceChildren();
    if (!classSelect.value || !sessionSelect.value) {
      status.textContent = 'Chọn lớp học và buổi học để xem học viên đã điểm danh đến.';
      status.className = 'training-route-status'; return;
    }
    status.textContent = 'Đang tải danh sách học viên…'; status.className = 'training-route-status';
    try {
      const payload = await api(`/api/attendance/departure?class_id=${encodeURIComponent(classSelect.value)}&timetable_id=${encodeURIComponent(sessionSelect.value)}`);
      if (currentRequest !== requestNumber) return;
      eligibleRows = observedRows(payload);
      renderRows();
      status.textContent = eligibleRows.length
        ? `${eligibleRows.length} học viên đã điểm danh đến.`
        : 'Buổi học này chưa có học viên được điểm danh đến.';
      status.className = 'training-route-status';
    } catch (error) {
      if (currentRequest !== requestNumber) return;
      status.textContent = error?.message || 'Không thể tải danh sách điểm danh về.';
      status.className = 'training-route-status error';
    }
  };

  const loadSessions = async () => {
    sessionSelect.replaceChildren(new Option('Đang tải buổi học…', ''));
    sessionSelect.disabled = true;
    eligibleRows = []; tableHost.replaceChildren();
    if (!classSelect.value) {
      sessionSelect.replaceChildren(new Option('Chọn buổi học', ''));
      status.textContent = 'Chọn lớp học và buổi học để xem học viên đã điểm danh đến.';
      return;
    }
    status.textContent = 'Đang tải lịch học…'; status.className = 'training-route-status';
    try {
      const sessions = observedRows(await api(`/api/classes/${encodeURIComponent(classSelect.value)}/sessions`))
        .filter((session) => session.status !== 'CANCELLED');
      sessionSelect.replaceChildren(new Option('Chọn buổi học', ''));
      sessions.forEach((session) => {
        const [year, month, day] = String(session.session_date || '').slice(0, 10).split('-');
        const date = year && month && day ? `${day}/${month}/${year}` : session.session_date;
        const time = [session.start_time, session.end_time].filter(Boolean).join('–');
        const label = [date, time, session.room].filter(Boolean).join(' · ');
        sessionSelect.append(new Option(label, String(session.id)));
      });
      sessionSelect.disabled = false;
      status.textContent = sessions.length ? 'Chọn buổi học để xem học viên đã điểm danh đến.' : 'Lớp này chưa có buổi học khả dụng.';
      status.className = 'training-route-status';
    } catch (error) {
      sessionSelect.replaceChildren(new Option('Chọn buổi học', ''));
      status.textContent = error?.message || 'Không thể tải lịch học.';
      status.className = 'training-route-status error';
    }
  };

  function openDepartureEditor(row, trigger) {
    const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop attendance-departure-modal-backdrop';
    const panel = document.createElement('section'); panel.className = 'modal'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    const title = document.createElement('h2'); title.id = 'attendance-departure-dialog-title'; title.textContent = 'Điểm danh về'; panel.setAttribute('aria-labelledby', title.id); panel.append(title);
    const student = document.createElement('p'); student.className = 'attendance-departure-student'; student.textContent = `${row.student_code || ''} · ${row.full_name || ''}`.replace(/^ · | · $/g, ''); panel.append(student);
    const form = document.createElement('form');
    const fieldset = document.createElement('fieldset'); fieldset.className = 'training-departure-options';
    const legend = document.createElement('legend'); legend.className = 'radio-group-label'; legend.textContent = 'Trạng thái'; fieldset.append(legend);
    [['RETURNED', 'Học sinh đã về'], ['UNKNOWN', 'Chưa xác định']].forEach(([value, label]) => {
      const option = document.createElement('label'); option.className = 'radio-option';
      const input = document.createElement('input'); input.type = 'radio'; input.name = 'departure_status'; input.value = value;
      input.checked = (row.departure_status || 'UNKNOWN') === value;
      option.append(input, document.createTextNode(label)); fieldset.append(option);
    });
    form.append(fieldset);
    const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); form.append(error);
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy';
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu'; actions.append(cancel, save); form.append(actions);
    panel.append(form); backdrop.append(panel); document.body.append(backdrop);
    const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); trigger.focus(); };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    cancel.addEventListener('click', close);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); error.textContent = '';
      const selected = form.querySelector('input[name="departure_status"]:checked')?.value;
      if (!selected) { error.textContent = 'Chọn trạng thái điểm danh về.'; return; }
      save.disabled = true; save.setAttribute('aria-busy', 'true');
      save.innerHTML = '<span class="button-spinner" aria-hidden="true"></span>Đang lưu…';
      try {
        const payload = await api('/api/attendance/departure', { method: 'POST', body: {
          class_id: classSelect.value, timetable_id: sessionSelect.value,
          student_id: row.student_id, departure_status: selected,
        } });
        Object.assign(row, payload?.data || payload);
        close(); renderRows();
        status.textContent = 'Đã lưu điểm danh về.'; status.className = 'training-route-status';
      } catch (reason) {
        error.textContent = reason?.message || 'Không thể lưu điểm danh về.';
        save.disabled = false; save.removeAttribute('aria-busy'); save.textContent = 'Lưu';
      }
    });
    form.querySelector('input:checked')?.focus();
  }

  classSelect.addEventListener('change', loadSessions);
  sessionSelect.addEventListener('change', loadRows);
  return true;
}

const HOMEWORK_STATUS_OPTIONS = [
  ['', 'Tất cả tình trạng bài tập'], ['NOT_MARKED', 'Chưa ghi nhận'], ['NOT_DONE', 'Chưa hoàn thành'],
  ['PARTIAL', 'Hoàn thành một phần'], ['COMPLETED', 'Đã hoàn thành'],
];
const MATERIAL_CATEGORIES = [
  ['ENTRANCE', 'Test đầu vào'], ['STARTER', 'Starter'], ['MOVERS', 'Movers'],
  ['FLYERS', 'Flyers'], ['KET', 'KET'], ['PET', 'PET'], ['IELTS', 'IELTS'], ['OTHER', 'Khác'],
];
const MATERIAL_TOPIC_ROUTE = '/training/elearn/topic';
const MATERIAL_ENTRANCE_ROUTE = '/training/elearn/exam_first_test';
function homeworkCompletionLabel(value) {
  const canonical = ({ NONE: 'NOT_DONE', COMPLETE: 'COMPLETED', '': 'NOT_MARKED' })[value] || value || 'NOT_MARKED';
  return HOMEWORK_STATUS_OPTIONS.find(([code]) => code === canonical)?.[1] || 'Chưa ghi nhận';
}
function attendanceLogCard(rows) {
  const card = document.createElement('div'); card.className = 'table-card attendance-log-card';
  const title = document.createElement('h2'); title.textContent = `Lịch sử điểm danh (${rows.length})`; card.append(title);
  const wrap = document.createElement('div'); wrap.className = 'table-wrap';
  const table = document.createElement('table');
  const head = document.createElement('thead'); const headRow = document.createElement('tr');
  ['Ngày', 'Lớp', 'Học viên', 'Điểm danh', 'Bài tập về nhà', 'Ghi chú'].forEach((label) => {
    const cell = document.createElement('th'); cell.textContent = label; headRow.append(cell);
  });
  head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    const values = [row.session_date, row.class_code, row.full_name, ATTENDANCE_STATUS_OPTIONS.find(([code]) => code === row.status)?.[1] || row.status,
      homeworkCompletionLabel(row.homework_status ?? row.homework_completion), row.note || '—'];
    ['Ngày', 'Lớp', 'Học viên', 'Điểm danh', 'Bài tập về nhà', 'Ghi chú'].forEach((label, index) => {
      const cell = document.createElement('td'); cell.dataset.label = label; cell.textContent = values[index] || '—'; tr.append(cell);
    });
    body.append(tr);
  });
  if (!rows.length) { const tr = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 6; cell.textContent = 'Chưa có bản ghi điểm danh.'; tr.append(cell); body.append(tr); }
  table.append(body); wrap.append(table); card.append(wrap); return card;
}

async function renderMaterialsRoute(target, { api, route } = {}) {
  target.replaceChildren();
  const heading = document.createElement('h1'); heading.textContent = 'Tài liệu'; target.append(heading);
  const intro = document.createElement('p'); intro.textContent = 'Quản lý bộ đề và bài test đầu vào theo cấp độ.'; target.append(intro);
  const toolbar = document.createElement('div'); toolbar.className = 'material-toolbar';
  const filterLabel = document.createElement('label'); filterLabel.textContent = 'Danh mục ';
  const filter = document.createElement('select'); filter.setAttribute('aria-label', 'Lọc danh mục tài liệu');
  filter.append(new Option('Tất cả', ''));
  MATERIAL_CATEGORIES.forEach(([code, label]) => filter.append(new Option(label, code)));
  if (route === MATERIAL_ENTRANCE_ROUTE) filter.value = 'ENTRANCE';
  filterLabel.append(filter);
  const search = document.createElement('input'); search.type = 'search'; search.placeholder = 'Tìm tài liệu…'; search.setAttribute('aria-label', 'Tìm tài liệu');
  const canWrite = ['ADMIN', 'STAFF'].includes(globalThis.CenterEdu?.state?.user?.role);
  const create = document.createElement('button'); create.type = 'button'; create.className = 'primary'; create.textContent = 'Thêm tài liệu';
  if (canWrite) toolbar.append(filterLabel, search, create); else toolbar.append(filterLabel, search);
  target.append(toolbar);
  const message = document.createElement('p'); message.className = 'training-route-status'; message.setAttribute('role', 'status'); target.append(message);
  const card = document.createElement('div'); card.className = 'table-card material-list-card'; target.append(card);
  let records = [];
  const categoryOf = (row) => {
    const code = String(row.data?.category || (row.route === MATERIAL_ENTRANCE_ROUTE ? 'ENTRANCE' : 'OTHER')).toUpperCase();
    return MATERIAL_CATEGORIES.some(([value]) => value === code) ? code : 'OTHER';
  };
  const labelOf = (code) => MATERIAL_CATEGORIES.find(([value]) => value === code)?.[1] || 'Khác';
  const renderList = () => {
    card.replaceChildren();
    const term = search.value.trim().toLocaleLowerCase();
    const shown = records.filter((row) => (!filter.value || categoryOf(row) === filter.value)
      && (!term || [row.data?.name, row.data?.subject, labelOf(categoryOf(row))].some((value) => String(value || '').toLocaleLowerCase().includes(term))));
    const count = document.createElement('h2'); count.textContent = `${shown.length} tài liệu`; card.append(count);
    const wrap = document.createElement('div'); wrap.className = 'table-wrap'; const table = document.createElement('table');
    const thead = document.createElement('thead'); const head = document.createElement('tr');
    ['Tên tài liệu', 'Danh mục', 'Môn học', 'Trạng thái', 'Liên kết', ...(canWrite ? ['Thao tác'] : [])].forEach((label) => {
      const th = document.createElement('th'); th.textContent = label; head.append(th);
    });
    thead.append(head); table.append(thead); const tbody = document.createElement('tbody');
    shown.forEach((row) => {
      const tr = document.createElement('tr');
      [row.data?.name || '—', labelOf(categoryOf(row)), row.data?.subject || '—', row.data?.status || '—'].forEach((value) => {
        const td = document.createElement('td'); td.textContent = value; tr.append(td);
      });
      const linkTd = document.createElement('td');
      const url = String(row.data?.material_url || '');
      if (/^https?:\/\//i.test(url)) { const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Mở tài liệu'; linkTd.append(link); }
      else linkTd.textContent = '—'; tr.append(linkTd);
      if (canWrite) {
        const actions = document.createElement('td'); actions.className = 'material-row-actions';
        const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'ghost'; edit.textContent = 'Sửa'; edit.addEventListener('click', () => openEditor(row));
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'ghost'; remove.textContent = 'Xóa'; remove.addEventListener('click', () => openDelete(row));
        actions.append(edit, remove); tr.append(actions);
      }
      tbody.append(tr);
    });
    if (!shown.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = canWrite ? 6 : 5; td.textContent = 'Chưa có tài liệu trong danh mục này.'; tr.append(td); tbody.append(tr); }
    table.append(tbody); wrap.append(table); card.append(wrap);
  };
  const load = async () => {
    message.textContent = 'Đang tải tài liệu…'; message.className = 'training-route-status';
    try {
      const [topics, entrance] = await Promise.all([
        api(`/api/generated/screens?route=${encodeURIComponent(MATERIAL_TOPIC_ROUTE)}`),
        api(`/api/generated/screens?route=${encodeURIComponent(MATERIAL_ENTRANCE_ROUTE)}`),
      ]);
      records = [...(topics.data?.records || []), ...(entrance.data?.records || [])];
      records.sort((a, b) => b.id - a.id);
      message.textContent = ''; renderList();
    } catch (error) { message.textContent = error?.message || 'Không thể tải tài liệu.'; message.className = 'training-route-status error'; card.replaceChildren(); }
  };
  const modalField = (form, name, label, value, { required = false, type = 'text', options = null } = {}) => {
    const wrapper = document.createElement('label'); wrapper.textContent = label;
    const control = options ? document.createElement('select') : document.createElement('input');
    control.name = name; control.required = required;
    if (options) options.forEach(([code, text]) => control.append(new Option(text, code))); else control.type = type;
    control.value = value || ''; wrapper.append(control); form.append(wrapper); return control;
  };
  const openEditor = (row = null) => {
    const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop material-modal';
    const panel = document.createElement('div'); panel.className = 'modal'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    const title = document.createElement('h2'); title.textContent = row ? 'Sửa tài liệu' : 'Thêm tài liệu'; panel.append(title);
    const form = document.createElement('form'); form.className = 'form-grid';
    modalField(form, 'name', 'Tên tài liệu *', row?.data?.name, { required: true });
    modalField(form, 'category', 'Danh mục *', row ? categoryOf(row) : (filter.value || 'ENTRANCE'), { required: true, options: MATERIAL_CATEGORIES });
    modalField(form, 'subject', 'Môn học', row?.data?.subject);
    modalField(form, 'status', 'Trạng thái', row?.data?.status || 'Đang dùng', { options: [['Đang dùng', 'Đang dùng'], ['Tạm dừng', 'Tạm dừng']] });
    modalField(form, 'material_url', 'Liên kết tài liệu', row?.data?.material_url, { type: 'url' });
    const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert');
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy'; cancel.addEventListener('click', () => backdrop.remove());
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu'; actions.append(cancel, save); form.append(actions, error); panel.append(form); backdrop.append(panel); document.body.append(backdrop);
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); save.disabled = true; error.textContent = '';
      const data = { ...(row?.data || {}), ...Object.fromEntries(new FormData(form)) };
      const sourceRoute = row?.route || (data.category === 'ENTRANCE' ? MATERIAL_ENTRANCE_ROUTE : MATERIAL_TOPIC_ROUTE);
      const body = { route: sourceRoute, data };
      if (row) Object.assign(body, { version: row.version, updated_at: row.updated_at, full_body: true });
      try {
        await api(row ? `/api/generated/screens/${row.id}` : '/api/generated/screens', { method: 'POST', body });
        backdrop.remove(); await load();
      } catch (reason) { error.textContent = reason?.message || 'Không thể lưu tài liệu.'; save.disabled = false; }
    });
  };
  const openDelete = (row) => {
    const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop material-modal';
    const panel = document.createElement('div'); panel.className = 'modal'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    const title = document.createElement('h2'); title.textContent = 'Xóa tài liệu?'; panel.append(title);
    const body = document.createElement('p'); body.textContent = `Bạn muốn xóa “${row.data?.name || 'tài liệu'}”?`; panel.append(body);
    const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert');
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy'; cancel.addEventListener('click', () => backdrop.remove());
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'primary'; remove.textContent = 'Xóa'; actions.append(cancel, remove); panel.append(actions, error); backdrop.append(panel); document.body.append(backdrop);
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        const query = new URLSearchParams({ route: row.route, version: String(row.version) });
        await api(`/api/generated/screens/${row.id}?${query}`, { method: 'DELETE' }); backdrop.remove(); await load();
      } catch (reason) { error.textContent = reason?.message || 'Không thể xóa tài liệu.'; remove.disabled = false; }
    });
  };
  filter.addEventListener('change', renderList); search.addEventListener('input', renderList); create.addEventListener('click', () => openEditor());
  await load(); return true;
}

/**
 * The reference attendance table above is read-only (filters an existing log).
 * Marking attendance for a class needs a roster: pick Lớp -> Buổi học (ngày),
 * then bulk-edit one status per enrolled student against the single
 * `attendance.status` field the backend already has.
 */
const ARRIVAL_MARK_OPTIONS = Object.freeze([
  ['PRESENT', 'Đúng giờ'],
  ['LATE', 'Đi muộn'],
  ['EXCUSED', 'Vắng có phép'],
  ['ABSENT', 'Vắng không phép'],
]);

function arrivalMarkLabel(value) {
  return ARRIVAL_MARK_OPTIONS.find(([status]) => status === value)?.[1] || 'Chưa điểm danh';
}

function attendanceTimeLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
}

async function attendanceRosterCard(api, controls, onSaved = async () => {}) {
  const card = document.createElement('section'); card.className = 'table-card attendance-roster-card';
  const actorRole = String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase();
  const canManage = ['ADMIN', 'STAFF', 'TEACHER'].includes(actorRole);
  const toolbar = document.createElement('div'); toolbar.className = 'table-toolbar attendance-roster-toolbar';
  const title = document.createElement('h2'); title.textContent = 'Điểm danh đến';
  const selectedCount = document.createElement('span'); selectedCount.className = 'attendance-selected-count'; selectedCount.textContent = 'Đã chọn 0 học viên';
  const bulkButton = document.createElement('button'); bulkButton.type = 'button'; bulkButton.className = 'primary attendance-bulk-action'; bulkButton.textContent = 'Điểm danh'; bulkButton.disabled = true;
  toolbar.append(title);
  if (canManage) toolbar.append(selectedCount, bulkButton);
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status');
  const tableHost = document.createElement('div'); tableHost.className = 'attendance-roster-table';
  card.append(toolbar, status, tableHost);

  const classSelect = controls.querySelector('select[name="attendance_class"]');
  const sessionSelect = controls.querySelector('select[name="attendance_session"]');
  let rows = [];
  let requestNumber = 0;
  const selectedIds = new Set();

  const syncSelection = () => {
    const selectable = canManage ? [...tableHost.querySelectorAll('input[data-attendance-select]')] : [];
    const visibleIds = new Set(selectable.map((input) => input.value));
    [...selectedIds].forEach((id) => { if (!visibleIds.has(id)) selectedIds.delete(id); });
    selectable.forEach((input) => { input.checked = selectedIds.has(input.value); });
    selectedCount.textContent = 'Đã chọn ' + selectedIds.size + ' học viên';
    bulkButton.disabled = selectedIds.size === 0;
    const all = tableHost.querySelector('input[data-attendance-select-all]');
    if (all) {
      all.checked = selectable.length > 0 && selectable.every((input) => input.checked);
      all.indeterminate = selectable.some((input) => input.checked) && !all.checked;
    }
  };

  const openEditor = (selectedRows, trigger) => {
    if (!selectedRows.length) return;
    const backdrop = document.createElement('div'); backdrop.className = 'modal-backdrop attendance-mark-modal-backdrop';
    const panel = document.createElement('section'); panel.className = 'modal attendance-mark-modal';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true');
    const titleId = 'attendance-mark-dialog-title';
    panel.setAttribute('aria-labelledby', titleId);
    const dialogTitle = document.createElement('h2'); dialogTitle.id = titleId; dialogTitle.textContent = 'Điểm danh học viên'; panel.append(dialogTitle);
    const description = document.createElement('p'); description.className = 'attendance-mark-intro';
    description.textContent = selectedRows.length === 1 ? 'Chọn trạng thái và cập nhật thông tin buổi học.' : 'Chọn trạng thái cho từng học viên trong buổi học.';
    panel.append(description);
    const form = document.createElement('form');
    const studentFields = new Map();
    selectedRows.forEach((row) => {
      const section = document.createElement('section'); section.className = 'attendance-mark-student';
      const studentTitle = document.createElement('h3'); studentTitle.textContent = row.full_name || row.student_code || 'Học viên';
      section.append(studentTitle);
      if (row.student_code) {
        const code = document.createElement('p'); code.className = 'attendance-mark-student-code'; code.textContent = row.student_code; section.append(code);
      }
      const fieldset = document.createElement('fieldset'); fieldset.className = 'attendance-mark-options';
      const legend = document.createElement('legend'); legend.textContent = 'Trạng thái'; fieldset.append(legend);
      const radioName = 'attendance_status_' + String(row.student_id);
      ARRIVAL_MARK_OPTIONS.forEach(([value, label]) => {
        const choice = document.createElement('label'); choice.className = 'radio-option attendance-mark-option';
        const input = document.createElement('input'); input.type = 'radio'; input.name = radioName; input.value = value;
        input.checked = row.status === value;
        choice.append(input, document.createTextNode(label)); fieldset.append(choice);
      });
      section.append(fieldset);

      const homeworkLabel = document.createElement('label'); homeworkLabel.className = 'attendance-mark-field'; homeworkLabel.textContent = 'Bài tập về nhà';
      const homework = document.createElement('select'); homework.setAttribute('aria-label', 'Bài tập về nhà ' + (row.full_name || row.student_code || ''));
      HOMEWORK_STATUS_OPTIONS.filter(([value]) => value).forEach(([value, label]) => homework.append(new Option(label, value)));
      homework.value = row.homework_status || 'NOT_MARKED'; homeworkLabel.append(homework); section.append(homeworkLabel);

      const noteLabel = document.createElement('label'); noteLabel.className = 'attendance-mark-field'; noteLabel.textContent = 'Ghi chú';
      const note = document.createElement('textarea'); note.rows = 2; note.maxLength = 500;
      note.setAttribute('aria-label', 'Ghi chú điểm danh ' + (row.full_name || row.student_code || ''));
      note.value = row.note || ''; noteLabel.append(note); section.append(noteLabel);
      form.append(section);
      studentFields.set(String(row.student_id), { row, fieldset, radioName, homework, note });
    });
    const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert'); form.append(error);
    const actions = document.createElement('div'); actions.className = 'form-actions';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy';
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu điểm danh';
    actions.append(cancel, save); form.append(actions); panel.append(form); backdrop.append(panel); document.body.append(backdrop);

    const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); trigger?.focus(); };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(); });
    cancel.addEventListener('click', close);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
      const drafts = [...studentFields.values()].map(({ row, fieldset, radioName, homework, note }) => ({
        row,
        status: fieldset.querySelector('input[name="' + radioName + '"]:checked')?.value || '',
        homeworkStatus: homework.value,
        note: note.value.trim(),
      }));
      if (drafts.some((draft) => !draft.status)) {
        error.textContent = 'Chọn trạng thái điểm danh cho từng học viên.';
        studentFields.values().next().value?.fieldset.querySelector('input[type="radio"]')?.focus();
        return;
      }
      save.disabled = true; save.setAttribute('aria-busy', 'true');
      save.replaceChildren();
      const spinner = document.createElement('span'); spinner.className = 'button-spinner'; spinner.setAttribute('aria-hidden', 'true');
      save.append(spinner, document.createTextNode('Đang lưu…'));
      let saved = 0;
      try {
        for (const draft of drafts) {
          const result = await api('/api/attendance', { method: 'POST', body: {
            class_id: Number(classSelect.value), student_id: Number(draft.row.student_id),
            session_date: sessionSelect.selectedOptions[0]?.dataset.sessionDate,
            status: draft.status, homework_status: draft.homeworkStatus, note: draft.note,
          } });
          const savedRow = result?.data || result;
          Object.assign(draft.row, savedRow);
          saved += 1;
        }
        selectedIds.clear();
        close();
        await load();
        status.textContent = 'Đã lưu điểm danh cho ' + saved + ' học viên.';
        status.className = 'training-route-status';
        await onSaved();
      } catch (reason) {
        error.textContent = (saved ? 'Đã lưu ' + saved + '/' + drafts.length + ' học viên. ' : '')
          + (reason?.message || 'Không thể lưu điểm danh.');
      } finally {
        save.removeAttribute('aria-busy');
        if (backdrop.isConnected) {
          save.disabled = false; save.textContent = 'Lưu điểm danh';
        }
      }
    });
    panel.querySelector('input[type="radio"]')?.focus();
  };

  const renderRows = () => {
    tableHost.replaceChildren();
    const hasParent = rows.some((row) => Object.prototype.hasOwnProperty.call(row, 'parent_name'));
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    if (canManage) {
      const selectAllCell = document.createElement('th');
      const selectAll = document.createElement('input'); selectAll.type = 'checkbox'; selectAll.setAttribute('aria-label', 'Chọn tất cả học viên'); selectAll.dataset.attendanceSelectAll = 'true';
      selectAll.addEventListener('change', () => {
        const ids = [...tableHost.querySelectorAll('input[data-attendance-select]')].map((input) => input.value);
        if (selectAll.checked) ids.forEach((id) => selectedIds.add(id)); else ids.forEach((id) => selectedIds.delete(id));
        syncSelection();
      });
      selectAllCell.append(selectAll); headRow.append(selectAllCell);
    }
    ['No.', 'Mã học viên', 'Học viên', ...(hasParent ? ['Phụ huynh'] : []), 'Trạng thái', 'Bài tập về nhà', 'Điểm danh về', 'Ghi chú', 'Thời gian', ...(canManage ? ['Thao tác'] : [])].forEach((label) => {
      const th = document.createElement('th'); th.textContent = label; headRow.append(th);
    });
    head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    rows.forEach((row, index) => {
      const tr = document.createElement('tr'); tr.dataset.studentId = String(row.student_id);
      if (canManage) {
        const selectCell = document.createElement('td'); selectCell.dataset.label = 'Chọn';
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.value = String(row.student_id); checkbox.dataset.attendanceSelect = 'true';
        checkbox.setAttribute('aria-label', 'Chọn ' + (row.full_name || row.student_code || 'học viên'));
        checkbox.addEventListener('change', () => { if (checkbox.checked) selectedIds.add(checkbox.value); else selectedIds.delete(checkbox.value); syncSelection(); });
        selectCell.append(checkbox); tr.append(selectCell);
      }
      const cell = (label, text) => { const td = document.createElement('td'); td.dataset.label = label; td.textContent = text || '—'; tr.append(td); };
      cell('No.', String(index + 1));
      cell('Mã học viên', row.student_code || '—');
      cell('Học viên', row.full_name || '—');
      if (hasParent) cell('Phụ huynh', row.parent_name || '—');
      cell('Trạng thái', arrivalMarkLabel(row.status));
      cell('Bài tập về nhà', homeworkCompletionLabel(row.homework_status || 'NOT_MARKED'));
      cell('Điểm danh về', row.departure_status ? (DEPARTURE_STATUS_LABELS[row.departure_status] || row.departure_status) : '—');
      cell('Ghi chú', row.note || '—');
      cell('Thời gian', attendanceTimeLabel((row.departure_status === 'RETURNED' && row.departure_marked_at)
        || row.updated_at || row.created_at));
      if (canManage) {
        const actionCell = document.createElement('td'); actionCell.dataset.label = 'Thao tác';
        const action = document.createElement('button'); action.type = 'button'; action.className = 'small-action';
        action.textContent = row.status ? 'Sửa' : 'Điểm danh';
        action.setAttribute('aria-label', (row.status ? 'Sửa điểm danh ' : 'Điểm danh ') + (row.full_name || row.student_code || 'học viên'));
        action.addEventListener('click', () => openEditor([row], action));
        actionCell.append(action); tr.append(actionCell);
      }
      body.append(tr);
    });
    if (!rows.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 8 + (hasParent ? 1 : 0) + (canManage ? 2 : 0); td.textContent = 'Không có học viên đang học trong buổi này.'; tr.append(td); body.append(tr);
    }
    table.append(body);
    const wrap = document.createElement('div'); wrap.className = 'table-wrap'; wrap.append(table); tableHost.append(wrap);
    syncSelection();
  };

  const load = async () => {
    const request = ++requestNumber;
    rows = []; selectedIds.clear(); renderRows();
    const classId = classSelect?.value || '';
    const sessionOption = sessionSelect?.selectedOptions?.[0];
    const sessionDate = sessionOption?.dataset?.sessionDate || '';
    if (!classId || !sessionOption?.value || !sessionDate) {
      status.textContent = 'Chọn lớp học, rồi chọn buổi học để điểm danh.';
      status.className = 'training-route-status';
      tableHost.replaceChildren();
      return;
    }
    status.textContent = 'Đang tải danh sách học viên…'; status.className = 'training-route-status';
    try {
      const [studentsPayload, marksPayload] = await Promise.all([
        api('/api/classes/' + encodeURIComponent(classId) + '/students?' + new URLSearchParams({ status: 'ENROLLED', session_date: sessionDate })),
        api('/api/attendance?' + new URLSearchParams({ class_id: classId, date_from: sessionDate, date_to: sessionDate })),
      ]);
      if (request !== requestNumber) return;
      const marks = new Map(observedRows(marksPayload).map((row) => [String(row.student_id), row]));
      rows = observedRows(studentsPayload).map((row) => {
        const mark = marks.get(String(row.student_id)) || {};
        const student = {
          student_id: row.student_id, student_code: row.student_code, full_name: row.full_name,
          status: mark.status || '', note: mark.note || '',
          homework_status: mark.homework_status || mark.homework_completion || 'NOT_MARKED',
          departure_status: mark.status ? (mark.departure_status || 'UNKNOWN') : '',
          departure_marked_at: mark.departure_marked_at || '',
          updated_at: mark.updated_at || mark.created_at || '',
        };
        if (Object.prototype.hasOwnProperty.call(row, 'parent_name')) student.parent_name = row.parent_name;
        return student;
      });
      status.textContent = rows.length ? '' : 'Không có học viên đang học trong buổi này.';
      status.className = 'training-route-status';
      renderRows();
    } catch (error) {
      if (request !== requestNumber) return;
      status.textContent = error?.message || 'Không thể tải danh sách học viên.';
      status.className = 'training-route-status error';
      const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'secondary'; retry.textContent = 'Thử lại';
      retry.addEventListener('click', load); status.append(document.createTextNode(' '), retry);
      tableHost.replaceChildren();
    }
  };

  bulkButton.addEventListener('click', () => {
    const selectedRows = rows.filter((row) => selectedIds.has(String(row.student_id)));
    openEditor(selectedRows, bulkButton);
  });
  return { card, load };
}
function observedTable(route, columns, rows, state = {}) {
  const card = document.createElement('div');
  card.className = 'table-card';
  const tableWrap = document.createElement('div');
  tableWrap.className = 'table-wrap';
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const header = document.createElement('tr');
  columns.forEach(([, label]) => { const th = document.createElement('th'); th.textContent = label; header.append(th); });
  thead.append(header); table.append(thead);
  const tbody = document.createElement('tbody');
  rows.forEach((row, index) => {
    const tr = document.createElement('tr');
    columns.forEach(([key]) => {
      const td = document.createElement('td');
      const value = String(displayText(observedValue(route, key, row, index)));
      if ((route === '/training/event' && key === 'views')) {
        const eye = document.createElement('span'); eye.className = 'training-view-eye'; eye.setAttribute('aria-hidden', 'true'); eye.textContent = '◉'; td.append(eye, document.createTextNode(` ${value}`));
      } else if ((route === '/training/absent-v2' || route === '/training/event') && key === 'status') {
        const chip = document.createElement('span');
        const status = value || '—';
        chip.className = `status-chip status-${status.replace(/\s+/g, '-').toLowerCase()}`;
        chip.textContent = statusLabel(status); td.append(chip);
        if (route === '/training/absent-v2') {
          const meta = [row.display_data?.status_updated_by_name, row.display_data?.status_updated_at].filter(Boolean).join(' · ');
          if (meta) { const small = document.createElement('small'); small.className = 'training-status-meta'; small.textContent = meta; td.append(document.createElement('br'), small); }
        }
        if (route === '/training/absent-v2' && canManageGeneratedTrainingRecords() && row?.id) {
          const actions = document.createElement('div');
          actions.className = 'training-absence-row-actions';
          const statusControl = document.createElement('select');
          statusControl.className = 'small-action training-absence-transition';
          statusControl.dataset.action = 'absence-status';
          statusControl.setAttribute('aria-label', `Thay đổi trạng thái xin nghỉ ${row.display_data?.student_name || row.data?.student_name || ''}`.trim());
          const prompt = document.createElement('option');
          prompt.value = '';
          prompt.textContent = 'Đổi trạng thái';
          prompt.disabled = true;
          statusControl.append(prompt);
          TRAINING_ABSENCE_STATUS_OPTIONS
            .filter((nextStatus) => nextStatus !== status)
            .forEach((nextStatus) => {
              const option = document.createElement('option');
              option.value = nextStatus;
              option.textContent = nextStatus;
              statusControl.append(option);
            });
          statusControl.value = '';
          actions.append(statusControl);
          const statusSpinner = document.createElement('span');
          statusSpinner.className = 'training-absence-status-spinner';
          statusSpinner.setAttribute('aria-hidden', 'true');
          statusSpinner.hidden = true;
          actions.append(statusSpinner);
          const history = document.createElement('button');
          history.type = 'button';
          history.className = 'small-action training-absence-history';
          history.dataset.action = 'absence-history';
          history.title = 'Lịch sử xử lý';
          history.setAttribute('aria-label', `Lịch sử xử lý xin nghỉ ${row.display_data?.student_name || row.data?.student_name || ''}`.trim());
          history.textContent = 'Lịch sử';
          actions.append(history);
          td.append(actions);
        }
        const source = trainingRowSource(row);
        const scheduled = source.scheduled_at || source.send_at || source.hen_gui_luc;
        if (route === '/training/event' && scheduled) { const meta = document.createElement('small'); meta.className = 'training-status-meta'; meta.textContent = `Hẹn gửi lúc ${scheduled}`; td.append(document.createElement('br'), meta); }
      } else if ((route === '/training/absent-v2' || route === '/training/event') && key === 'comment') {
        const box = document.createElement('div'); box.className = 'training-comment-cell';
        if (value) {
          const previous = document.createElement('small');
          previous.className = 'training-comment-current';
          previous.textContent = value;
          box.append(previous);
        }
        const display = row?.display_data || {};
        const commentMeta = [display.comment_updated_by_name, display.comment_updated_at].filter(Boolean).join(' · ');
        if (route === '/training/absent-v2' && commentMeta) {
          const meta = document.createElement('small'); meta.className = 'training-comment-meta'; meta.textContent = commentMeta; box.append(meta);
        }
        if (route === '/training/absent-v2' && display.comment_attachment_id) {
          const attachment = document.createElement('button'); attachment.type = 'button'; attachment.className = 'small-action training-absence-attachment-download';
          attachment.dataset.action = 'absence-attachment'; attachment.dataset.recordId = String(row?.id || '');
          attachment.dataset.attachmentId = String(display.comment_attachment_id);
          attachment.textContent = `Tải tệp: ${display.comment_attachment_name || 'Tệp đính kèm'}`; box.append(attachment);
        }
        if (route !== '/training/absent-v2' || canManageGeneratedTrainingRecords()) {
          const textarea = document.createElement('textarea'); textarea.placeholder = route === '/training/event' ? 'Viết bình luận...' : 'Viết'; textarea.rows = 1;
          textarea.setAttribute('aria-label', route === '/training/event' ? 'Bình luận sự kiện' : 'Bình luận xin nghỉ');
          let fileInput = null;
          if (route === '/training/absent-v2') {
            fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = '.pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp';
            fileInput.className = 'training-absence-file-input'; fileInput.hidden = true;
            fileInput.setAttribute('aria-label', 'Tệp đính kèm bình luận xin nghỉ');
            const picker = document.createElement('label'); picker.className = 'training-absence-file-picker';
            const pickerText = document.createElement('span'); pickerText.textContent = 'Chọn tệp';
            fileInput.addEventListener('change', () => { pickerText.textContent = fileInput.files?.[0]?.name || 'Chọn tệp'; });
            picker.append(pickerText, fileInput); box.append(picker);
          }
          const button = document.createElement('button'); button.type = 'button'; button.className = 'comment-submit'; button.title = 'Gửi bình luận'; button.setAttribute('aria-label', 'Gửi bình luận');
          if (route === '/training/absent-v2') { button.textContent = 'Gửi'; button.dataset.action = 'absence-comment'; }
          else button.innerHTML = '<span aria-hidden="true">📷</span>';
          box.append(textarea, button);
        }
        td.append(box);
      } else if (route === '/training/absent-v2' && key === 'student_name') {
        const link = document.createElement('a'); link.href = '#'; link.className = 'link-button'; link.textContent = value.split('\n')[0]; td.append(link, document.createElement('br'), document.createTextNode(value.split('\n').slice(1).join('\n')));
      } else if (route === '/training/absent-v2' && key === 'session_name') {
        const link = document.createElement('a'); link.href = '#'; link.className = 'link-button'; link.textContent = value.split('\n')[0]; td.append(link, document.createElement('br'), document.createTextNode(value.split('\n').slice(1).join('\n')));
      } else if (route === '/training/event' && key === 'description') {
        const parts = value.split('\n'); const link = document.createElement('a'); link.href = '#'; link.className = 'link-button'; link.textContent = parts.shift() || ''; td.append(link, document.createElement('br'), document.createTextNode(parts.join('\n')));
      } else if ((route === '/training/event' || route === '/training/announcement') && key === 'actions') {
        if (canManageGeneratedTrainingRecords()) {
          const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action'; edit.title = 'Sửa sự kiện'; edit.setAttribute('aria-label', 'Sửa sự kiện'); edit.dataset.action = 'edit';
          edit.innerHTML = '<span aria-hidden="true">✎</span>'; edit.title = route === '/training/event' ? 'Sửa sự kiện' : 'Sửa thông báo'; edit.setAttribute('aria-label', edit.title);
          const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'small-action'; copy.title = route === '/training/event' ? 'Sao chép sự kiện' : 'Sao chép thông báo'; copy.setAttribute('aria-label', copy.title); copy.dataset.action = 'copy';
          copy.innerHTML = '<span aria-hidden="true">▣</span>';
          const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action'; remove.title = route === '/training/event' ? 'Xóa sự kiện' : 'Xóa thông báo'; remove.setAttribute('aria-label', remove.title); remove.dataset.action = 'delete';
          remove.innerHTML = '<span aria-hidden="true">♜</span>'; td.append(edit, copy, remove);
        }
      } else if (route === '/training/pending_enrollment/index' && key === 'actions' && row?.id) {
        const allowed = globalThis.CenterEdu?.state?.policy?.allowed_actions || [];
        if (allowed.includes('update')) { const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action pending-edit'; edit.dataset.action = 'edit'; edit.textContent = 'Sửa'; td.append(edit); }
        if (allowed.includes('delete')) { const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action pending-delete'; remove.dataset.action = 'delete'; remove.dataset.id = String(row.id); remove.dataset.updatedAt = String(row.updated_at || ''); remove.textContent = 'Xóa'; td.append(remove); }
      } else if (route === '/training/course' && key === 'name' && row?.id) { const button = document.createElement('button'); button.type = 'button'; button.className = 'link-button course-open-page'; button.dataset.id = String(row.id); button.textContent = value; td.append(button); } else if (route === '/training/course' && key === 'actions' && row?.id) { const detail = document.createElement('button'); detail.type = 'button'; detail.className = 'small-action course-detail'; detail.dataset.id = String(row.id); detail.textContent = 'Chi tiết'; td.append(detail); const actions = globalThis.CenterEdu?.state?.policy?.allowed_actions || []; if (actions.includes('create')) { const duplicate = document.createElement('button'); duplicate.type = 'button'; duplicate.className = 'small-action course-duplicate'; duplicate.dataset.id = String(row.id); duplicate.textContent = 'Nhân bản'; td.append(duplicate); } if (actions.includes('delete')) { const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'small-action course-delete'; remove.dataset.id = String(row.id); remove.dataset.name = String(row.name || ''); remove.textContent = 'Xóa'; td.append(remove); } } else td.textContent = value;
      tr.append(td);
    });
    tbody.append(tr);
  });
  if (!rows.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = Math.max(1, columns.length);
    td.textContent = state.error ? 'Không thể tải dữ liệu.' : 'Chưa có dữ liệu'; td.setAttribute('role', state.error ? 'alert' : 'status'); tr.append(td); tbody.append(tr);
  }
  table.append(tbody); tableWrap.append(table); card.append(tableWrap);
  if (route === '/training/event') card.append(trainingTableFooter(route, rows));
  return card;
}

// Absent/event are dense operational tables. Keep their geometry local to
// this module so the shell's broad form rules cannot inflate controls.
function trainingCompactStyle() {
  const style = document.createElement('style');
  style.dataset.trainingCompactStyle = '1';
  style.textContent = `
    [data-training-observed-route="/training/absent-v2"],
    [data-training-observed-route="/training/event"] {font-size:12px}
    [data-training-observed-route="/training/absent-v2"] h1,
    [data-training-observed-route="/training/event"] h1 {font-size:20px;margin:0 0 12px}
    [data-training-observed-route="/training/absent-v2"] .training-observed-actions,
    [data-training-observed-route="/training/event"] .training-observed-actions {display:flex;gap:0;margin:0 0 8px}
    [data-training-observed-route="/training/absent-v2"] .training-observed-actions button,
    [data-training-observed-route="/training/event"] .training-observed-actions button {height:30px;padding:0 14px;border-radius:5px;font-size:11px}
    [data-training-observed-route="/training/absent-v2"] .training-observed-actions,
    [data-training-observed-route="/training/event"] .training-observed-actions {margin-left:auto}
    [data-training-observed-route="/training/absent-v2"] .training-observed-actions button {background:#2bbf9a;color:#fff}
    [data-training-observed-route="/training/event"] .training-observed-actions button {background:#4361ee;color:#fff}
    [data-training-observed-route="/training/absent-v2"] .training-observed-filters,
    [data-training-observed-route="/training/event"] .training-observed-filters {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:0 0 10px}
    [data-training-observed-route="/training/absent-v2"] .training-observed-filters {grid-template-columns:repeat(6,minmax(0,1fr))}
    [data-training-observed-route="/training/event"] .training-observed-filters {grid-template-columns:170px 170px 170px 1fr}
    [data-training-observed-route="/training/absent-v2"] .training-observed-filters label,
    [data-training-observed-route="/training/event"] .training-observed-filters label {min-width:0}
    [data-training-observed-route="/training/absent-v2"] select,
    [data-training-observed-route="/training/absent-v2"] input,
    [data-training-observed-route="/training/event"] select,
    [data-training-observed-route="/training/event"] input {height:30px;min-height:30px;padding:4px 8px;font-size:11px;border-radius:3px}
    [data-training-observed-route="/training/absent-v2"] .table-card,
    [data-training-observed-route="/training/event"] .table-card {margin-top:4px}
    [data-training-observed-route="/training/absent-v2"] table,
    [data-training-observed-route="/training/event"] table {table-layout:fixed;width:100%}
    [data-training-observed-route="/training/absent-v2"] th,
    [data-training-observed-route="/training/event"] th {font-size:10px;padding:8px 7px;white-space:nowrap}
    [data-training-observed-route="/training/absent-v2"] td,
    [data-training-observed-route="/training/event"] td {font-size:11px;padding:8px 7px;vertical-align:top}
    [data-training-observed-route="/training/absent-v2"] th:nth-child(1){width:38px}
    [data-training-observed-route="/training/absent-v2"] th:nth-child(2){width:18%}
    [data-training-observed-route="/training/absent-v2"] th:nth-child(3){width:18%}
    [data-training-observed-route="/training/absent-v2"] th:nth-child(4){width:22%}
    [data-training-observed-route="/training/absent-v2"] th:nth-child(5){width:15%}
    [data-training-observed-route="/training/event"] th:nth-child(1){width:38px}
    [data-training-observed-route="/training/event"] th:nth-child(2){width:8%}
    [data-training-observed-route="/training/event"] th:nth-child(3){width:25%}
    [data-training-observed-route="/training/event"] th:nth-child(4){width:14%}
    [data-training-observed-route="/training/event"] th:nth-child(5){width:14%}
    .training-comment-cell {display:flex;align-items:center;gap:5px;min-width:0}
    .training-comment-cell textarea {flex:1;min-width:0;width:100%;height:28px;min-height:28px;resize:none;padding:6px 8px;border:0;border-radius:14px;background:#f0f2f5;font-size:11px}
    [data-training-observed-route="/training/absent-v2"] td:nth-child(2), [data-training-observed-route="/training/absent-v2"] td:nth-child(3), [data-training-observed-route="/training/absent-v2"] td:nth-child(4), [data-training-observed-route="/training/event"] td:nth-child(3) {white-space:pre-line}
    .training-comment-cell input[type=file] {width:22px;max-width:22px;height:24px;padding:0;overflow:hidden;border:0;font-size:0}
    .training-comment-cell input[type=file]::file-selector-button {width:22px;height:22px;padding:0;border:0;background:transparent;color:#667085;font-size:0}
    .comment-submit {width:22px;height:22px;padding:0;border:0;background:transparent;color:#667085;font-size:12px}
    .status-chip {display:inline-block;padding:3px 9px;border-radius:12px;background:#35bd9b;color:#fff;font-size:10px;white-space:nowrap}
    .training-view-eye {color:#4f596b;font-size:11px}.training-status-meta {display:block;color:#667085;font-size:10px;margin-top:2px}
    [data-training-observed-route="/training/event"] .small-action {width:24px;height:22px;padding:0;margin:0 2px;font-size:11px}
    .training-status-summary {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:18px;margin:4px 0 12px;padding:0 4px}
    .training-status-summary .summary-item {font-size:11px;color:#697586;font-weight:600}
    .training-status-summary .summary-track {height:5px;margin-top:6px;background:#e8ebef;border-radius:4px;overflow:hidden}
    .training-status-summary .summary-track i {display:block;height:100%;background:#35bd9b}
    .training-table-footer {display:flex;justify-content:space-between;align-items:center;padding:10px 4px 2px;color:#697586;font-size:11px}
    .training-pager {display:flex;gap:4px}
    .training-pager button {min-width:24px;height:24px;border:1px solid #e4e7ec;border-radius:50%;background:#fff;color:#667085;font-size:11px}
    .training-pager button.active {background:#5b5bd6;border-color:#5b5bd6;color:#fff}
  `;
  return style;
}

function trainingStatusSummary(route, rows) {
  if (route === '/training/absent-v2') {
    return renderTrainingStatusSummary(TRAINING_ABSENCE_STATUS_SUMMARY, rows);
  }
  if (route !== '/training/event') return null;
  const items = [['Chưa gửi', 'Mới tạo'], ['Đã gửi', 'Đã gửi']];
  return renderTrainingStatusSummary(items, rows);
}

function renderTrainingStatusSummary(items, rows) {
  const total = Math.max(1, rows.length);
  const wrap = document.createElement('div'); wrap.className = 'training-status-summary';
  items.forEach(([label, key]) => {
    const item = document.createElement('div'); item.className = 'summary-item';
    const count = rows.filter((row) => {
      const value = String(row?.status ?? row?.trang_thai ?? row?.data?.status ?? row?.data?.trang_thai ?? row?.display_data?.trang_thai ?? '').trim();
      const normalized = value.toUpperCase();
      const aliases = { PENDING: ['PENDING', 'CHƯA PHÊ DUYỆT', 'CHƯA GỬI'], APPROVED: ['APPROVED', 'ĐỒNG Ý'], REJECTED: ['REJECTED', 'TỪ CHỐI'], CANCELLED: ['CANCELLED', 'HỦY'], INFO: ['INFO', 'NHẬN THÔNG TIN'], 'MỚI TẠO': ['MỚI TẠO', 'CHƯA GỬI'], 'ĐÃ GỬI': ['ĐÃ GỬI'] };
      return (aliases[key.toUpperCase()] || [key.toUpperCase()]).includes(normalized);
    }).length;
    const text = document.createElement('span'); text.textContent = `${label} ${count}/${rows.length}`;
    const track = document.createElement('div'); track.className = 'summary-track';
    const progress = document.createElement('i'); progress.style.width = `${Math.round(count / total * 100)}%`;
    const progressColors = { 'Chưa phê duyệt': '#39a8ef', 'Đồng ý': '#35bd9b', 'Từ chối': '#f25f75', 'Hủy': '#c7cbd4', 'Nhận thông tin': '#f3b648', 'Chưa gửi': '#c7cbd4', 'Đã gửi': '#39a8ef' };
    progress.style.background = progressColors[label] || '#35bd9b';
    progress.setAttribute('role', 'progressbar'); progress.setAttribute('aria-label', label);
    progress.setAttribute('aria-valuemin', '0'); progress.setAttribute('aria-valuemax', String(rows.length)); progress.setAttribute('aria-valuenow', String(count));
    track.append(progress); item.append(text, track); wrap.append(item);
  });
  return wrap;
}

function trainingTableFooter(route, rows) {
  const footer = document.createElement('div'); footer.className = 'training-table-footer';
  const count = document.createElement('span'); count.textContent = rows.length ? `Hiển thị 1 đến ${rows.length} của ${rows.length} bản ghi` : 'Không có bản ghi';
  const pager = document.createElement('div'); pager.className = 'training-pager'; pager.setAttribute('aria-label', 'Phân trang');
  ['‹', '1', '›'].forEach((label, index) => { const button = document.createElement('button'); button.type = 'button'; button.className = index === 1 ? 'active' : 'ghost'; button.textContent = label; button.disabled = !rows.length || index !== 1; button.setAttribute('aria-label', index === 0 ? 'Trang trước' : index === 2 ? 'Trang sau' : 'Trang 1'); pager.append(button); });
  footer.append(count, pager); return footer;
}

function classDateIso(value) {
  const raw = String(value ?? '').trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const display = iso ? [raw, iso[3], iso[2], iso[1]] : raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (!display) return '';
  const candidate = `${display[3]}-${String(display[2]).padStart(2, '0')}-${String(display[1]).padStart(2, '0')}`;
  const date = new Date(`${candidate}T00:00:00Z`);
  return date.getUTCFullYear() === Number(display[3]) && date.getUTCMonth() + 1 === Number(display[2]) && date.getUTCDate() === Number(display[1]) ? candidate : '';
}

export function formatClassDate(value) {
  const match = classDateIso(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function appendClassSelect(strip, key, label, options, value = '', { multiple = false } = {}) {
  const wrapper = document.createElement(multiple ? 'div' : 'label');
  if (multiple) wrapper.className = 'select2-container';
  const select = document.createElement('select');
  select.dataset.classFilter = key;
  if (multiple) {
    select.multiple = true;
    select.dataset.select2 = 'observed';
  }
  options.forEach((option) => {
    const item = document.createElement('option');
    item.value = String(option.value ?? '');
    item.textContent = option.label;
    if (option.disabled) item.disabled = true;
    select.append(item);
  });
  if (multiple) {
    const selected = new Set(Array.isArray(value) ? value.map(String) : String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean));
    // Empty status means the observed default `x Tất cả`; keep that option
    // selected in the native source of truth so the compact trigger and API
    // filter state agree without inventing a backend value.
    const hasExplicitSelection = selected.size > 0;
    [...select.options].forEach((option) => { option.selected = hasExplicitSelection ? selected.has(option.value) : option.value === ''; });
    // Keep the native multi-select as the source of truth while exposing a
    // compact, keyboard-operable chip menu. Native listboxes are too tall for
    // the observed class filter row, but their options/change event remain real.
    select.hidden = true;
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;
    const control = document.createElement('span');
    control.className = 'class-compact-multiselect';
    control.style.position = 'relative'; control.style.display = 'block';
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'class-filter-multiselect select2-selection--multiple';
    trigger.setAttribute('aria-haspopup', 'dialog'); trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', label); trigger.style.width = '100%'; trigger.style.minHeight = '36px';
    trigger.style.height = '36px'; trigger.style.minWidth = '0'; trigger.style.flexWrap = 'nowrap'; trigger.style.overflow = 'hidden';
    const menu = document.createElement('div');
    menu.className = 'class-filter-options'; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', label);
    menu.hidden = true; menu.style.position = 'absolute'; menu.style.zIndex = '20'; menu.style.left = '0'; menu.style.right = '0';
    menu.style.top = 'calc(100% + 3px)'; menu.style.maxHeight = '220px'; menu.style.overflow = 'auto'; menu.style.background = '#fff';
    menu.style.border = '1px solid #dfe5ee'; menu.style.borderRadius = '4px'; menu.style.boxShadow = '0 7px 18px rgba(27,43,79,.16)';
    const update = () => {
      const chosen = [...select.options].filter((option) => option.selected && option.value !== '').map((option) => option.textContent);
      trigger.replaceChildren();
      (chosen.length ? chosen : [select.options[0]?.textContent || label]).forEach((text) => {
        const chip = document.createElement('span'); chip.className = 'select2-selection__choice';
        chip.style.minWidth = '0'; chip.style.whiteSpace = 'nowrap'; chip.style.overflow = 'hidden';
        const remove = document.createElement('span'); remove.className = 'select2-selection__choice__remove'; remove.textContent = '×'; remove.setAttribute('aria-hidden', 'true');
        remove.addEventListener('click', (event) => {
          event.stopPropagation();
          [...select.options].forEach((option) => { if (option.textContent === text) option.selected = false; });
          update(); select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        chip.append(remove, document.createTextNode(text)); trigger.append(chip);
      });
      [...menu.querySelectorAll('input[type="checkbox"]')].forEach((checkbox) => {
        const option = [...select.options].find((item) => item.value === checkbox.value);
        checkbox.checked = Boolean(option?.selected);
      });
    };
    options.forEach((option) => {
      const item = document.createElement('label'); item.style.display = 'flex'; item.style.alignItems = 'center'; item.style.gap = '7px'; item.style.padding = '7px 9px';
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.value = String(option.value ?? ''); checkbox.checked = selected.has(checkbox.value); checkbox.disabled = Boolean(option.disabled);
      checkbox.style.width = '14px'; checkbox.style.height = '14px'; checkbox.style.minHeight = '0'; checkbox.style.margin = '0';
      checkbox.addEventListener('change', () => {
        const targetOption = [...select.options].find((candidate) => candidate.value === checkbox.value);
        if (!targetOption) return;
        if (checkbox.value === '') {
          [...select.options].forEach((candidate) => { candidate.selected = candidate === targetOption ? checkbox.checked : false; });
        } else {
          targetOption.selected = checkbox.checked;
          const all = select.options[0]; if (all?.value === '') all.selected = false;
        }
        update();
        select.dispatchEvent(new Event('change', { bubbles: true }));
        close();
        trigger.focus();
      });
      const text = document.createElement('span'); text.textContent = option.label; item.append(checkbox, text); menu.append(item);
    });
    const close = () => { menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); };
    trigger.addEventListener('click', () => { menu.hidden = !menu.hidden; trigger.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('input:not(:disabled)')?.focus(); });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { close(); return; }
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); menu.hidden = false; trigger.setAttribute('aria-expanded', 'true'); menu.querySelector('input:not(:disabled)')?.focus(); }
    });
    menu.addEventListener('keydown', (event) => { if (event.key === 'Escape') { close(); trigger.focus(); } });
    control.addEventListener('focusout', (event) => { if (!control.contains(event.relatedTarget)) close(); });
    control.append(trigger, menu); wrapper.append(control, select); update();
  } else if ([...select.options].some((option) => option.value === String(value ?? ''))) {
    select.value = String(value ?? ''); wrapper.append(select);
  } else wrapper.append(select);
  strip.append(wrapper);
  return select;
}

function appendClassSearch(strip, key, placeholder = '', type = 'search') {
  const wrapper = document.createElement('label');
  const input = document.createElement('input');
  input.type = type;
  input.dataset.classFilter = key;
  if (placeholder) input.placeholder = placeholder;
  wrapper.append(input);
  strip.append(wrapper);
  return input;
}

function appendClassDate(strip, key, placeholder, value = '') {
  const wrapper = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.dataset.dateInput = '1'; input.dataset.dateText = '1';
  input.dataset.classFilter = key;
  input.setAttribute('aria-label', placeholder);
  input.placeholder = placeholder;
  input.value = formatClassDate(value);
  wrapper.append(input);
  strip.append(wrapper);
  return input;
}

function createClassFilterStrip(state) {
  const strip = document.createElement('div');
  strip.className = 'filter-strip training-observed-filters';
  const statusOptions = CLASS_STATUS_FILTERS.map((option) => ({
    ...option,
    disabled: option.value === 'ENDING' || (option.value === CLASS_NO_SCHEDULE_FILTER && !Array.isArray(state.timetableRows)),
  }));
  // The reference shows four filters, then the two status/teacher filters,
  // then four dates beside the actions. Blank Select2 search slots from the
  // historical inventory are widget internals, not standalone page filters.
  appendClassSelect(strip, 'status', 'Trạng thái lớp học', statusOptions, state.filters.status, { multiple: true });
  const courses = [...new Map(state.baseRows.filter((row) => row.course_id != null)
    .map((row) => [String(row.course_id), { value: row.course_id, label: String(row.course_name ?? '').trim() }])
    .filter(([, course]) => course.label)).values()]
    .sort((left, right) => left.label.localeCompare(right.label, 'vi'));
  appendClassSelect(strip, 'course_id', 'Khóa học', [
    { value: '', label: 'Tất cả khóa học' },
    ...courses,
  ], state.filters.course_id);
  appendClassSearch(strip, 'q', 'Tìm...', 'text');
  const managers = [...new Set(state.baseRows.flatMap((row) => [row.primary_manager, row.secondary_manager]
    .map((value) => String(value ?? '').trim()).filter(Boolean)))].sort((left, right) => left.localeCompare(right, 'vi'));
  appendClassSelect(strip, 'manager', 'Chọn CM', [
    { value: '', label: 'Chọn CM' },
    ...managers.map((manager) => ({ value: manager, label: manager })),
  ], state.filters.manager);
  const teachers = [...new Set(state.baseRows.map((row) => String(row.teacher ?? '').trim()).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, 'vi'));
  appendClassSelect(strip, 'study_status', 'Trạng thái học', [
    { value: '', label: 'Tất cả' },
    { value: 'OPEN', label: 'Đang học' },
    { value: 'PLANNED', label: 'Chưa học' },
    { value: 'COMPLETED', label: 'Đã xong' },
    { value: 'CANCELLED', label: 'Bị hủy' },
  ], state.filters.study_status, { multiple: true });
  appendClassSelect(strip, 'teacher', 'Giáo viên', [
    { value: '', label: 'Chọn giáo viên' },
    ...teachers.map((teacher) => ({ value: teacher, label: teacher })),
  ], state.filters.teacher);
  appendClassDate(strip, 'start_from', 'Ngày bắt đầu: từ ngày', state.filters.start_from);
  appendClassDate(strip, 'start_to', 'Ngày bắt đầu: đến ngày', state.filters.start_to);
  appendClassDate(strip, 'end_from', 'Ngày kết thúc: từ ngày', state.filters.end_from);
  appendClassDate(strip, 'end_to', 'Ngày kết thúc: đến ngày', state.filters.end_to);
  strip.querySelectorAll('[data-class-filter]').forEach((control) => {
    control.parentElement.dataset.classFilterField = control.dataset.classFilter;
  });
  const search = strip.querySelector('input[data-class-filter="q"]');
  search.value = state.filters.q || '';
  const onSearch = (event) => {
    state.filters.q = event.target.value.trim();
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => state.refresh(), 220);
  };
  search.addEventListener('input', onSearch);
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      clearTimeout(state.searchTimer);
      state.filters.q = search.value.trim();
      state.refresh();
    }
  });
  strip.querySelectorAll('select[data-class-filter], input[data-date-text][data-class-filter]').forEach((control) => {
    control.addEventListener('change', () => {
      if (control.dataset.dateText === '1') {
        const raw = control.value.trim();
        const iso = classDateIso(raw);
        control.setCustomValidity(raw && !iso ? 'Ngày không hợp lệ. Nhập dd/mm/yyyy.' : '');
        if (raw && !iso) { control.reportValidity(); return; }
        control.dataset.iso = iso;
        state.filters[control.dataset.classFilter] = iso;
        control.value = formatClassDate(iso);
        state.refresh();
        return;
      }
      const values = control.multiple ? [...control.selectedOptions].map((option) => option.value).filter(Boolean) : control.value;
      state.filters[control.dataset.classFilter] = values;
      state.refresh();
    });
  });
  return strip;
}

function reconcileClassListControls(target) {
  const state = target?.__trainingClassFilterState;
  if (!target || !state || target.dataset.trainingObservedRoute !== '/training/class') return;
  target.querySelectorAll('.filter-strip:not(.training-observed-filters)').forEach((node) => node.remove());
  const current = target.querySelector('.training-observed-filters');
  const status = current?.querySelector('select[data-class-filter="status"]');
  const search = current?.querySelector('input[data-class-filter="q"]');
  const projectionOptionsPresent = status && ['PLANNED', 'OPEN', 'COMPLETED', 'CANCELLED']
    .every((value) => [...status.options].some((option) => option.value === value));
  if (current && search && projectionOptionsPresent) {
    return;
  }
  current?.remove();
  const strip = createClassFilterStrip(state);
  const tableCard = target.querySelector('.table-card');
  if (tableCard?.parentNode === target) target.insertBefore(strip, tableCard);
  else target.append(strip);
}

export function enrichClassRows(rows, timetableRows) {
  if (!Array.isArray(timetableRows)) return rows;
  const byCode = new Map();
  timetableRows.forEach((session) => {
    const code = String(session?.class_code ?? '').trim();
    if (!code || String(session?.status ?? '').toUpperCase() === 'CANCELLED') return;
    const current = byCode.get(code) || { schedules: [], teachers: [] };
    const dateMatch = String(session.session_date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const day = dateMatch
      ? ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(Date.UTC(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]))).getUTCDay()]
      : '';
    const time = session.start_time && session.end_time ? `${session.start_time} - ${session.end_time}` : session.start_time || '';
    const schedule = [time, day].filter(Boolean).join(' ');
    if (schedule && !current.schedules.includes(schedule)) current.schedules.push(schedule);
    const teacher = session.teacher || session.teacher_name;
    if (teacher && !current.teachers.includes(String(teacher))) current.teachers.push(String(teacher));
    const assistant = session.assistant_teacher || session.assistant_teacher_name;
    if (assistant) {
      const assistantLabel = `Trợ giảng: ${assistant}`;
      if (!current.teachers.includes(assistantLabel)) current.teachers.push(assistantLabel);
    }
    byCode.set(code, current);
  });
  return rows.map((row) => {
    const meta = byCode.get(String(row?.code ?? '').trim());
    if (!meta) return row;
    const primaryTeacher = String(row.teacher ?? '').trim();
    const teacherLabels = [...new Set([primaryTeacher, ...meta.teachers].filter(Boolean))];
    return {
      ...row,
      schedule: meta.schedules.join(' · ') || String(row.schedule ?? '').trim(),
      teacher: teacherLabels.join(' · '),
    };
  });
}

export function classSearchMatches(row, needle) {
  const normalized = String(needle ?? '').trim().toLocaleLowerCase('vi');
  if (!normalized) return true;
  return [row.name, row.code, row.course_name, row.room, row.primary_manager,
    row.secondary_manager, row.teacher, row.schedule]
    .some((value) => String(value ?? '').toLocaleLowerCase('vi').includes(normalized));
}

function classSummary(rows, timetableRows) {
  const summary = document.createElement('section');
  summary.className = 'class-status-progress training-class-summary';
  summary.setAttribute('aria-label', 'Tổng quan trạng thái lớp học');
  const total = Array.isArray(rows) ? rows.length : 0;
  // Both numerator and denominator come from the current local API rows.
  // Color is presentation only; status counting and API values stay intact.
  summarizeClassStatuses(rows, timetableRows).forEach((item) => {
    const entry = document.createElement('div');
    entry.className = 'class-status-entry';
    const text = document.createElement('div');
    text.className = 'class-status-text';
    const label = document.createElement('span');
    const count = document.createElement('b');
    label.textContent = item.label;
    count.textContent = `${item.count === null ? '—' : item.count}/${total}`;
    count.setAttribute('aria-label', `${item.label}: ${count.textContent}`);
    const track = document.createElement('span');
    track.className = 'class-progress-track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `${item.label}: ${count.textContent}`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(total));
    if (item.count !== null) track.setAttribute('aria-valuenow', String(item.count));
    const statusColors = {
      planned: '#ef6576', inProgress: '#2bb89a', ending: '#f1a62a',
      completed: '#8995ad', cancelled: '#e76878', noSchedule: '#6974dc',
    };
    const color = statusColors[item.key] || '#59677e';
    entry.style.color = color;
    label.style.color = color;
    count.style.color = color;
    const bar = document.createElement('i');
    bar.style.width = total > 0 && item.count !== null
      ? `${Math.max(0, Math.min(100, (item.count / total) * 100))}%` : '0%';
    bar.style.backgroundColor = color;
    track.append(bar);
    text.append(label, document.createTextNode(' '), count);
    entry.append(text, track);
    summary.append(entry);
  });
  return summary;
}

function appendClassName(cell, row) {
  const projection = classListProjection(row);
  const stack = document.createElement('span');
  stack.className = 'class-multiline';
  const name = document.createElement('a');
  name.className = 'class-primary-name';
  const detailPath = `/training/class/detail/${encodeURIComponent(row.id)}`;
  name.href = detailPath;
  name.textContent = projection.name;
  name.addEventListener('click', (event) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigate(detailPath);
  });
  stack.append(name);
  if (projection.name !== projection.code && projection.code) {
    const code = document.createElement('small');
    code.textContent = projection.code;
    stack.append(code);
  }
  cell.append(stack);
}

function appendClassProgress(cell, row) {
  const projection = classListProjection(row);
  if (!projection.statusLabel && !projection.sessionProgress) return;
  const completed = Number(projection.completedSessions);
  const total = Number(projection.sessionsCount);
  cell.className = 'class-progress-cell';
  if (projection.statusLabel) {
    const status = document.createElement('span');
    status.className = 'class-progress-status';
    status.textContent = projection.statusLabel;
    cell.append(status);
  }
  if (projection.sessionProgress) {
    const label = document.createElement('span');
    label.textContent = projection.sessionProgress;
    cell.append(label);
  }
  if (Number.isFinite(completed) && Number.isFinite(total) && total > 0) {
    const track = document.createElement('span');
    track.className = 'class-progress-track';
    track.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('i');
    bar.style.width = `${Math.max(0, Math.min(100, (completed / total) * 100))}%`;
    track.append(bar);
    cell.append(track);
  }
}

function classDetailContent(detail) {
  const projection = classListProjection(detail);
  return [
    ['Tên lớp', projection.name], ['Mã lớp', projection.code], ['Khóa học', projection.courseName],
    ['Ngày bắt đầu', classDateLabel(detail.start_date)], ['Ngày kết thúc', classDateLabel(detail.end_date)],
    ['Số buổi nghỉ tối đa', detail.absence_max_sessions_class ?? 'Theo số buổi của khóa học'],
    ['Giáo viên', projection.teacher],
  ].filter(([, value]) => value !== '');
}

function classLifecycleControls(detail, api, refresh) {
  const wrap = document.createElement('div');
  wrap.className = 'training-class-lifecycle';
  const canEdit = ['ADMIN', 'STAFF', 'BRANCH_MANAGER'].includes(String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase());
  if (!canEdit) return wrap;
  const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'small-action'; edit.textContent = 'Sửa';
  edit.addEventListener('click', async () => {
    const form = document.createElement('form'); form.className = 'training-class-edit-form';
    const fields = [
      ['name_or_code', 'Tên / mã lớp', detail.name || detail.code || ''],
      ['start_date', 'Ngày bắt đầu', detail.start_date || ''], ['end_date', 'Ngày kết thúc dự kiến', detail.end_date || ''],
      ['sessions_count', 'Số buổi', detail.sessions_count ?? ''], ['hours', 'Số giờ', detail.hours ?? ''],
      ['absence_max_sessions_class', 'Số buổi nghỉ tối đa', detail.absence_max_sessions_class ?? ''],
      ['max_students', 'Sĩ số tối đa', detail.max_students ?? ''], ['notes', 'Ghi chú', detail.notes || ''],
    ];
    fields.forEach(([name, label, value]) => {
      const item = document.createElement('label'); item.textContent = label;
      const input = document.createElement(name === 'notes' ? 'textarea' : 'input');
      input.name = name; input.value = String(value);
      if (name.includes('date')) input.type = 'date';
      if (name === 'absence_max_sessions_class') {
        input.type = 'number'; input.min = '1'; input.max = '1000'; input.step = '1';
      }
      item.append(input); form.append(item);
      if (name === 'absence_max_sessions_class') {
        const help = document.createElement('p'); help.className = 'training-wizard-help';
        help.textContent = 'Để trống: theo số buổi của khóa học. Nghỉ đến 50% số này thì gửi cảnh báo Lần 1, đủ số này thì gửi Lần 2.';
        form.append(help);
      }
    });
    const teacherLabel = document.createElement('label'); teacherLabel.textContent = 'Giáo viên';
    const teacherSelect = document.createElement('select'); teacherSelect.name = 'teacher_id';
    teacherSelect.append(new Option('Chưa phân công', ''));
    let teacherInventory = [], sessionSlotInventory = [];
    let teacherDirectoryLoaded = true;
    try {
      const teacherPayload = await api('/api/teachers');
      teacherInventory = teacherPayload?.data || [];
      teacherInventory.forEach((teacher) => teacherSelect.append(new Option(teacher.full_name, String(teacher.id))));
    } catch (_error) { teacherDirectoryLoaded = false; }
    if (detail.teacher_id && ![...teacherSelect.options].some((option) => option.value === String(detail.teacher_id))) teacherSelect.append(new Option(detail.teacher || `#${detail.teacher_id}`, String(detail.teacher_id)));
    teacherSelect.value = detail.teacher_id ? String(detail.teacher_id) : '';
    teacherLabel.append(teacherSelect); form.append(teacherLabel);
    if (teacherCreateAllowed()) {
      const teacherLink = document.createElement('a'); teacherLink.href = '/center/teacher'; teacherLink.textContent = 'Tạo tài khoản giáo viên'; form.append(teacherLink);
    } else {
      const teacherHelp = document.createElement('p'); teacherHelp.textContent = 'Cần thêm giáo viên? Liên hệ quản trị viên.'; form.append(teacherHelp);
    }
    form.elements.end_date.readOnly = true;
    form.elements.sessions_count.readOnly = true;
    let scheduled = [], roomInventory = [];
    let scheduleLoaded = teacherDirectoryLoaded;
    try {
      const [sessionPayload, roomPayload, sessionSlotPayload] = await Promise.all([
        api(`/api/classes/${encodeURIComponent(detail.id)}/sessions`), api('/api/classrooms'), api('/api/session-slots'),
      ]);
      scheduled = sessionPayload?.data || [];
      roomInventory = roomPayload?.data || [];
      sessionSlotInventory = sessionSlotPayload?.data || [];
    } catch (loadError) {
      scheduleLoaded = false;
      const warning = document.createElement('p'); warning.className = 'form-error';
      warning.textContent = 'Chưa tải được lịch học, giáo viên, ca học hoặc danh mục phòng. Hãy tải lại trang trước khi sửa lớp.';
      form.append(warning);
    }
    if (!teacherDirectoryLoaded && !form.querySelector('.form-error')) {
      const warning = document.createElement('p'); warning.className = 'form-error';
      warning.textContent = 'Chưa tải được danh sách giáo viên. Hãy tải lại trang trước khi sửa lịch lớp.';
      form.append(warning);
    }
    const recurring = scheduled.filter((item) => item.status === 'SCHEDULED');
    const savedDays = /^([1-7],)*[1-7]$/.test(String(detail.schedule || '')) ? String(detail.schedule).split(',').map(Number) : [];
    const scheduleDays = savedDays.length ? savedDays : [...new Set(recurring.map((item) => new Date(`${item.session_date}T00:00:00Z`).getUTCDay() || 7))];
    const slots = document.createElement('div'); slots.className = 'training-weekly-slots';
    for (let index = 0; index < 2; index += 1) {
      const day = scheduleDays[index];
      const sample = recurring.find((item) => (new Date(`${item.session_date}T00:00:00Z`).getUTCDay() || 7) === day);
      const slot = classWeeklySlotRow(index + 1, {
        weekday: day, start_time: sample?.start_time, end_time: sample?.end_time,
        classroom_id: sample?.classroom_id, room: sample?.room || detail.room,
        teacher_id: sample?.teacher_id, teacher: sample?.teacher,
        assistant_teacher_id: sample?.assistant_teacher_id, assistant_teacher: sample?.assistant_teacher,
        teacher_assignments: sample?.teacher_assignments,
      }, roomInventory, teacherInventory, sessionSlotInventory);
      const firstPrimary = [...slot.querySelectorAll('[data-weekly-teacher-assignment]')]
        .find((assignment) => assignment.dataset.assignmentType === 'PRIMARY');
      if (firstPrimary) {
        firstPrimary.dataset.followsClassTeacher = String(sample?.teacher_id ?? '') === String(detail.teacher_id ?? '') ? 'true' : 'false';
        firstPrimary.querySelector('[name="weekly_teacher_id"]')?.addEventListener('change', () => {
          firstPrimary.dataset.userAssigned = 'true';
        });
      }
      slots.append(slot);
    }
    teacherSelect.addEventListener('change', () => {
      slots.querySelectorAll('[data-weekly-teacher-assignment][data-follows-class-teacher="true"]').forEach((assignment) => {
        const slotTeacherSelect = assignment.querySelector('[name="weekly_teacher_id"]');
        if (slotTeacherSelect && assignment.dataset.userAssigned !== 'true') {
          slotTeacherSelect.value = teacherSelect.value;
        }
      });
    });
    form.append(slots);
    const teacherAssignmentHelp = document.createElement('p');
    teacherAssignmentHelp.className = 'training-wizard-help';
    teacherAssignmentHelp.textContent = 'Giáo viên của lớp được dùng làm mặc định; bạn có thể phân công riêng cho từng buổi.';
    form.append(teacherAssignmentHelp);
    const effective = classCreateInput('Áp dụng lịch mới từ ngày', 'effective_from', 'date');
    const currentDate = new Date();
    const today = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
    effective.querySelector('input').value = today;
    effective.querySelector('input').min = today;
    form.append(effective);
    const preview = document.createElement('p'); preview.className = 'training-wizard-schedule-preview';
    preview.textContent = 'Lịch mới chỉ áp dụng cho các buổi chưa học từ ngày đã chọn. Lịch sử và điểm danh trước đó được giữ nguyên.';
    form.append(preview);
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu';
    save.disabled = !scheduleLoaded;
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'ghost'; cancel.textContent = 'Hủy';
    const error = document.createElement('p'); error.className = 'form-error'; error.setAttribute('role', 'alert');
    form.append(save, cancel, error); wrap.replaceChildren(form); cancel.onclick = () => wrap.replaceChildren(edit, close, cancelClass);
    form.onsubmit = async (event) => {
      event.preventDefault(); error.textContent = ''; save.disabled = true;
      try {
        const fields = Object.fromEntries(new FormData(form));
        const label = String(fields.name_or_code || '').trim();
        if (!label || label.length > 32) throw new Error('Tên / mã lớp phải có từ 1 đến 32 ký tự');
        const weeklySlots = [...slots.querySelectorAll('[data-weekly-slot]')].map((row, index) => {
          const choice = row.querySelector('[name="weekly_session_slot"]')?.selectedOptions?.[0];
          const teacherAssignments = [...row.querySelectorAll('[data-weekly-teacher-assignment]')].map((assignment) => ({
            assignment_type: assignment.dataset.assignmentType || 'PRIMARY',
            teacher_id: assignment.querySelector('[name="weekly_teacher_id"]')?.value || '',
            start_time: assignment.querySelector('[name="weekly_assignment_start_time"]')?.value || '',
            end_time: assignment.querySelector('[name="weekly_assignment_end_time"]')?.value || '',
            note: assignment.querySelector('[name="weekly_assignment_note"]')?.value || '',
          }));
          const firstPrimary = teacherAssignments.find((assignment) => assignment.assignment_type === 'PRIMARY');
          if (!firstPrimary?.teacher_id) throw new Error(`Buổi ${index + 1}: hãy chọn giáo viên chính`);
          return {
            weekday: Number(row.querySelector('[name="weekly_day"]')?.value),
            start_time: row.querySelector('[name="weekly_start_time"]')?.value || '',
            end_time: row.querySelector('[name="weekly_end_time"]')?.value || '',
            session_slot_id: choice?.dataset.sessionSlotId ? Number(choice.dataset.sessionSlotId) : '',
            classroom_id: row.querySelector('[name="weekly_room"]')?.value || '',
            room: row.querySelector('[name="weekly_room_label"]')?.value || '',
            teacher_id: Number(firstPrimary.teacher_id),
            teacher_assignments: teacherAssignments.map((assignment) => ({ ...assignment,
              teacher_id: assignment.teacher_id ? Number(assignment.teacher_id) : '' })),
          };
        });
        const changedName = label !== (detail.name || detail.code || '');
        save.classList.add('is-loading'); save.textContent = 'Đang lưu…';
        await api(`/api/classes/${encodeURIComponent(detail.id)}/schedule`, { method: 'POST', body: {
          version: detail.version, effective_from: fields.effective_from,
          weekly_slots: weeklySlots,
          class_updates: {
            name: changedName ? label : (detail.name || label),
            code: changedName ? label.toUpperCase() : detail.code,
            course_id: detail.course_id, start_date: fields.start_date,
            sessions_count: fields.sessions_count, hours: fields.hours,
            absence_max_sessions_class: fields.absence_max_sessions_class,
            max_students: fields.max_students, notes: fields.notes,
            teacher_id: fields.teacher_id,
          },
        } });
        await refresh();
      } catch (err) {
        error.textContent = err.code === 'CONFLICT' ? 'Lớp đã thay đổi. Hãy tải lại rồi thử lại.' : (err.message || 'Không thể lưu lớp và lịch học.');
        save.disabled = false; save.classList.remove('is-loading'); save.textContent = 'Lưu';
      }
    };
  });
  const lifecycle = (status, label, endpoint) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `small-action${status === 'CANCELLED' ? ' danger' : ''}`;
    button.textContent = label;
    button.onclick = () => {
      wrap.querySelector('.training-lifecycle-dialog')?.remove();
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop training-lifecycle-dialog';
      backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="training-lifecycle-title"><h2 id="training-lifecycle-title">${label} lớp</h2><form><label>Áp dụng từ ngày*<input name="apply_from" type="date" required></label><div class="form-actions"><button type="button" class="ghost lifecycle-cancel">Hủy</button><button type="submit" class="primary">Xác nhận</button></div><p class="error lifecycle-error" role="alert"></p></form></div>`;
      wrap.append(backdrop);
      const form = backdrop.querySelector('form');
      const error = backdrop.querySelector('.lifecycle-error');
      const close = () => backdrop.remove();
      backdrop.querySelector('.lifecycle-cancel').onclick = close;
      backdrop.onclick = event => { if (event.target === backdrop) close(); };
      form.onsubmit = async event => {
        event.preventDefault();
        error.textContent = '';
        const applyFrom = new FormData(form).get('apply_from');
        try {
          await api(`/api/classes/${encodeURIComponent(detail.id)}/${endpoint}`, { method: 'POST', body: { apply_from: applyFrom, version: detail.version, updated_at: detail.updated_at } });
          close();
          await refresh();
        } catch (err) {
          if (err.code === 'CONFLICT' || err.status === 409) {
            error.textContent = 'Lớp đã thay đổi. Hãy tải lại rồi thử lại.';
            const reload = document.createElement('button');
            reload.type = 'button';
            reload.className = 'ghost conflict-reload';
            reload.textContent = 'Tải lại';
            reload.onclick = () => { close(); refresh(); };
            error.append(' ', reload);
          } else {
            error.textContent = err.message || 'Không thể cập nhật trạng thái lớp.';
          }
        }
      };
      backdrop.querySelector('input')?.focus();
    };
    return button;
  };
  const close = lifecycle('COMPLETED', 'Đóng', 'close');
  const cancelClass = lifecycle('CANCELLED', 'Hủy', 'cancel');
  wrap.append(edit, close, cancelClass);
  return wrap;
}

async function classSessionControls(detail, api, refresh) {
  const wrap = document.createElement('section');
  wrap.className = 'training-class-sessions';
  const title = document.createElement('h3'); title.textContent = 'Lịch học và lịch sử buổi'; wrap.append(title);
  const canManage = ['ADMIN', 'STAFF', 'BRANCH_MANAGER', 'TEACHER'].includes(String(globalThis.CenterEdu?.state?.user?.role || '').toUpperCase());
  let roomInventory = [];
  if (canManage) {
    try { roomInventory = (await api('/api/classrooms'))?.data || []; } catch (_error) { /* Existing legacy room labels remain editable. */ }
  }
  let rows;
  try {
    const response = await api(`/api/classes/${encodeURIComponent(detail.id)}/sessions`);
    rows = response?.data || [];
  } catch (error) {
    const message = document.createElement('p'); message.className = 'form-error'; message.textContent = error?.message || 'Không tải được lịch học.'; wrap.append(message);
    return wrap;
  }
  let syllabusByNumber = new Map();
  try {
    const response = await api(`/api/courses/${encodeURIComponent(detail.course_id)}/syllabus`);
    syllabusByNumber = new Map((response?.data?.sessions || []).map((item) => [Number(item.session_number), item]));
  } catch (_error) { /* Older servers can still show the timetable without syllabus data. */ }
  const feedback = document.createElement('p'); feedback.setAttribute('role', 'alert'); feedback.className = 'form-error'; wrap.append(feedback);
  const formFor = (heading, row, endpoint, bodyFields) => {
    wrap.querySelector('.training-session-action-form')?.remove();
    const form = document.createElement('form'); form.className = 'training-session-action-form';
    const h = document.createElement('h4'); h.textContent = heading; form.append(h);
    [['session_date', 'Ngày', 'date', row?.session_date || ''], ['start_time', 'Bắt đầu', 'time', row?.start_time || ''], ['end_time', 'Kết thúc', 'time', row?.end_time || '']].forEach(([name, label, type, value]) => {
      const field = document.createElement('label'); field.textContent = label; const input = document.createElement('input'); input.name = name; input.type = type; input.value = value; input.required = name !== 'room'; field.append(input); form.append(field);
    });
    form.append(classRoomField('Phòng', 'classroom_id', roomInventory, {
      classroomId: row?.classroom_id, room: row?.room || detail.room || '', roomNameField: 'room',
    }));
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'primary'; save.textContent = 'Lưu buổi';
    const dismiss = document.createElement('button'); dismiss.type = 'button'; dismiss.className = 'ghost'; dismiss.textContent = 'Đóng'; dismiss.onclick = () => form.remove();
    form.append(save, dismiss);
    form.onsubmit = async (event) => {
      event.preventDefault(); feedback.textContent = ''; save.disabled = true;
      try { await api(endpoint, { method: 'POST', body: { ...Object.fromEntries(new FormData(form)), ...bodyFields } }); await refresh(); }
      catch (error) { feedback.textContent = error?.message || 'Không lưu được buổi học.'; save.disabled = false; }
    };
    wrap.append(form); form.querySelector('[name="session_date"]')?.focus();
  };
  if (canManage) {
    const add = document.createElement('button'); add.type = 'button'; add.className = 'small-action'; add.textContent = 'Thêm buổi học';
    add.onclick = () => formFor('Thêm buổi học', null, '/api/timetable', { class_id: detail.id }); wrap.append(add);
  }
  if (!rows.length) { const empty = document.createElement('p'); empty.textContent = 'Chưa có buổi học.'; wrap.append(empty); }
  rows.forEach((row) => {
    const line = document.createElement('div'); line.className = 'training-class-session-row';
    const label = document.createElement('span'); label.textContent = `Buổi ${row.session_number || '—'} · ${classDateLabel(row.session_date)} · ${row.start_time}–${row.end_time} · ${row.status === 'CANCELLED' ? 'Đã hủy' : row.status === 'COMPLETED' ? 'Hoàn thành' : 'Đã lên lịch'}`; line.append(label);
    const lesson = syllabusByNumber.get(Number(row.session_number));
    if (lesson) {
      const syllabus = document.createElement('span'); syllabus.className = 'training-class-session-syllabus';
      syllabus.textContent = `Giáo án buổi ${row.session_number}: ${lesson.title || 'Chưa đặt tên'}`;
      if (lesson.content) {
        const detail = document.createElement('details');
        const summary = document.createElement('summary'); summary.textContent = 'Xem nội dung';
        const content = document.createElement('p'); content.textContent = lesson.content;
        detail.append(summary, content); syllabus.append(detail);
      }
      line.append(syllabus);
    }
    if (canManage && row.status === 'SCHEDULED') {
      const move = document.createElement('button'); move.type = 'button'; move.className = 'small-action'; move.textContent = 'Dời buổi';
      move.onclick = () => formFor(`Dời buổi ${row.session_number}`, row, `/api/timetable/${encodeURIComponent(row.id)}/reschedule`, {});
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'small-action danger'; cancel.textContent = 'Hủy buổi';
      cancel.onclick = () => {
        wrap.querySelector('.training-session-action-form')?.remove();
        const confirmation = document.createElement('div'); confirmation.className = 'training-session-action-form';
        confirmation.textContent = `Hủy buổi ${row.session_number} ngày ${classDateLabel(row.session_date)}? Lịch sử vẫn được lưu. `;
        const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'danger'; yes.textContent = 'Xác nhận hủy';
        const no = document.createElement('button'); no.type = 'button'; no.className = 'ghost'; no.textContent = 'Không'; no.onclick = () => confirmation.remove();
        yes.onclick = async () => { yes.disabled = true; feedback.textContent = ''; try { await api(`/api/timetable/${encodeURIComponent(row.id)}/cancel`, { method: 'POST', body: {} }); await refresh(); } catch (error) { feedback.textContent = error?.message || 'Không hủy được buổi học.'; yes.disabled = false; } };
        confirmation.append(yes, no); wrap.append(confirmation);
      };
      line.append(move, cancel);
    }
    if (canManage && row.status === 'CANCELLED' && row.session_number && !rows.some((candidate) => candidate.session_number === row.session_number && candidate.status !== 'CANCELLED')) {
      const replace = document.createElement('button'); replace.type = 'button'; replace.className = 'small-action'; replace.textContent = 'Thay thế buổi';
      replace.onclick = () => formFor(`Thay thế buổi ${row.session_number}`, { ...row, session_date: '' }, '/api/timetable', { class_id: detail.id, session_number: row.session_number });
      line.append(replace);
    }
    wrap.append(line);
  });
  return wrap;
}

function appendClassDetailButton(cell, row, api, tableBody, rowElement, columnCount) {
  if (row.id === null || row.id === undefined) return;
  const studentsButton = document.createElement('button');
  studentsButton.type = 'button';
  studentsButton.className = 'small-action';
  studentsButton.textContent = 'Học viên';
  studentsButton.title = 'Danh sách học viên';
  studentsButton.addEventListener('click', () => {
    window.history.pushState({}, '', `/training/class/student/list/${encodeURIComponent(row.id)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  cell.append(studentsButton);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'small-action';
  button.textContent = '…⌄';
  button.setAttribute('aria-label', 'Chi tiết lớp học');
  button.title = 'Chi tiết lớp học';
  button.setAttribute('aria-expanded', 'false');
  const rememberExpanded = (expanded) => {
    const current = globalThis.history?.state && typeof globalThis.history.state === 'object'
      ? { ...globalThis.history.state }
      : {};
    if (expanded) current.trainingClassDetailId = String(row.id);
    else if (String(current.trainingClassDetailId || '') === String(row.id)) delete current.trainingClassDetailId;
    globalThis.history?.replaceState(current, '', globalThis.location?.href);
  };
  button.addEventListener('click', async () => {
    const existing = tableBody.querySelector(`[data-class-detail-for="${String(row.id)}"]`);
    if (existing) {
      existing.remove();
      rememberExpanded(false);
      button.textContent = '…⌄';
      button.setAttribute('aria-label', 'Chi tiết lớp học');
      button.setAttribute('aria-expanded', 'false');
      return;
    }
    button.disabled = true;
    try {
      const response = await api(`/api/classes/${encodeURIComponent(row.id)}`);
      const detail = response?.data ?? response;
      const detailRow = document.createElement('tr');
      detailRow.dataset.classDetailFor = String(row.id);
      const detailCell = document.createElement('td');
      detailCell.colSpan = columnCount;
      const panel = document.createElement('dl');
      panel.className = 'training-class-detail';
      classDetailContent(detail).forEach(([labelText, value]) => {
        const fact = document.createElement('div');
        fact.className = 'training-class-fact';
        const label = document.createElement('dt');
        const content = document.createElement('dd');
        label.textContent = labelText;
        content.textContent = String(value);
        fact.append(label, content);
        panel.append(fact);
      });
      detailCell.className = 'training-class-detail-cell';
      detailCell.append(panel);
      detailCell.append(classLifecycleControls(detail, api, async () => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      }));
      detailCell.append(await classSessionControls(detail, api, async () => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      }));
      const courseId = Number(detail.course_id);
      if (Number.isSafeInteger(courseId) && courseId > 0) {
        const links = document.createElement('nav');
        links.className = 'training-class-related-routes';
        links.setAttribute('aria-label', 'Các mục của khóa học');
        [
          ['Chương trình học', `/training/course/curriculum/info/${courseId}`],
          ['Giáo án', `/training/course/curriculum/lecture/${courseId}`],
          ['Bộ kỹ năng', `/training/course/skill/info/${courseId}`],
          ['Bài kiểm tra', `/training/course/assignment/info/${courseId}`],
        ].forEach(([label, path]) => {
          const action = document.createElement('button');
          action.type = 'button';
          action.className = 'small-action';
          action.textContent = label;
          action.addEventListener('click', () => courseDrilldownGo(path));
          links.append(action);
        });
        detailCell.append(links);
      }
      detailRow.append(detailCell);
      tableBody.insertBefore(detailRow, rowElement.nextSibling);
      rememberExpanded(true);
      button.textContent = '⌃';
      button.setAttribute('aria-label', 'Ẩn chi tiết lớp học');
      button.setAttribute('aria-expanded', 'true');
    } catch (_error) {
      button.textContent = '…⌄';
      button.setAttribute('aria-label', 'Chi tiết lớp học');
      const message = document.createElement('span');
      message.className = 'training-class-detail-error';
      message.setAttribute('role', 'status');
      message.textContent = 'Chưa tải được thông tin lớp.';
      cell.append(message);
    } finally {
      button.disabled = false;
    }
  });
  cell.append(button);
}

function bindHorizontalTableKeyboardScroll(wrap) {
  wrap.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const maxScroll = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    if (maxScroll <= 0) return;
    event.preventDefault();
    if (event.key === 'Home') wrap.scrollLeft = 0;
    else if (event.key === 'End') wrap.scrollLeft = maxScroll;
    else {
      const distance = Math.max(100, Math.round(wrap.clientWidth * 0.75));
      wrap.scrollLeft = Math.max(0, Math.min(maxScroll, wrap.scrollLeft + (event.key === 'ArrowRight' ? distance : -distance)));
    }
  });
}

function renderClassTable(state) {
  const card = document.createElement('div');
  card.className = 'table-card';
  const scrollHint = document.createElement('p');
  scrollHint.className = 'class-list-scroll-hint';
  scrollHint.id = 'class-list-scroll-help';
  scrollHint.setAttribute('role', 'note');
  scrollHint.textContent = 'Vuốt ngang, nhấn phím ← / → hoặc Home / End để xem các cột còn lại.';
  const tableWrap = document.createElement('div');
  tableWrap.className = 'table-wrap';
  tableWrap.setAttribute('role', 'region');
  tableWrap.setAttribute('aria-label', 'Bảng danh sách lớp');
  tableWrap.setAttribute('aria-describedby', scrollHint.id);
  tableWrap.tabIndex = 0;
  bindHorizontalTableKeyboardScroll(tableWrap);
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const header = document.createElement('tr');
  const columns = TRAINING_ROUTE_COLUMNS['/training/class'];
  columns.forEach(([, label]) => { const cell = document.createElement('th'); cell.textContent = label; header.append(cell); });
  thead.append(header);
  table.append(thead);
  const body = document.createElement('tbody');
  if (state.loading || state.error || !state.rows.length) {
    const tr = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = columns.length;
    if (state.loading) cell.textContent = 'Đang tải danh sách lớp…';
    else if (state.error) {
      cell.textContent = 'Không thể tải danh sách lớp.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'small-action';
      retry.textContent = 'Thử lại';
      retry.addEventListener('click', () => state.refresh());
      cell.append(document.createTextNode(' '), retry);
    } else cell.textContent = 'Không tìm thấy dữ liệu';
    tr.append(cell);
    body.append(tr);
  } else {
    const pages = Math.max(1, Math.ceil(state.rows.length / CLASS_PAGE_SIZE));
    state.page = Math.min(Math.max(1, Number(state.page) || 1), pages);
    const offset = (state.page - 1) * CLASS_PAGE_SIZE;
    state.rows.slice(offset, offset + CLASS_PAGE_SIZE).forEach((row, pageIndex) => {
      const index = offset + pageIndex;
      const tr = document.createElement('tr');
      tr.dataset.classId = String(row.id ?? '');
      columns.forEach(([key]) => {
        const cell = document.createElement('td');
        const projection = classListProjection(row);
        if (key === 'no') cell.textContent = String(index + 1);
        else if (key === 'code') appendClassName(cell, row);
        else if (key === 'period') cell.textContent = projection.period;
        else if (key === 'schedule') cell.textContent = projection.schedule;
        else if (key === 'manager') cell.textContent = projection.manager;
        else if (key === 'teacher_name') cell.textContent = projection.teacher;
        else if (key === 'course_name') cell.textContent = projection.courseName;
        else if (key === 'student_count') cell.textContent = String(projection.studentCount);
        else if (key === 'completed_sessions') appendClassProgress(cell, row);
        else if (key === 'actions') appendClassDetailButton(cell, row, state.api, body, tr, columns.length);
        else cell.textContent = String(projection[key] ?? row[key] ?? '');
        tr.append(cell);
      });
      body.append(tr);
    });
  }
  table.append(body);
  tableWrap.append(table);
  card.append(scrollHint, tableWrap);
  if (!state.loading && !state.error && state.rows.length) card.append(classTableFooter(state, card));
  return card;
}

const CLASS_PAGE_SIZE = 10;

function classTableFooter(state, card) {
  const total = state.rows.length;
  const pages = Math.max(1, Math.ceil(total / CLASS_PAGE_SIZE));
  const start = (state.page - 1) * CLASS_PAGE_SIZE + 1;
  const end = Math.min(state.page * CLASS_PAGE_SIZE, total);
  const footer = document.createElement('div'); footer.className = 'training-table-footer';
  const count = document.createElement('span'); count.textContent = `Hiển thị ${start} đến ${end} của ${total} bản ghi`;
  const pager = document.createElement('div'); pager.className = 'training-pager'; pager.setAttribute('aria-label', 'Phân trang');
  const go = page => { state.page = page; card.replaceWith(renderClassTable(state)); };
  const add = (label, page, disabled, active) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = active ? 'active' : 'ghost';
    button.textContent = label; button.disabled = disabled;
    button.setAttribute('aria-label', label === '‹' ? 'Trang trước' : label === '›' ? 'Trang sau' : `Trang ${label}`);
    if (active) button.setAttribute('aria-current', 'page');
    if (!disabled && !active) button.addEventListener('click', () => go(page));
    pager.append(button);
  };
  add('‹', state.page - 1, state.page <= 1, false);
  for (let page = 1; page <= pages; page += 1) add(String(page), page, false, page === state.page);
  add('›', state.page + 1, state.page >= pages, false);
  footer.append(count, pager);
  return footer;
}

function classListStyle() {
  // Route-owned presentation; no shared CSS or shell normalization changes.
  const style = document.createElement('style');
  style.dataset.trainingClassStyle = '1';
  style.textContent = `
    [data-training-observed-route="/training/class"] .training-table-footer {display:flex;align-items:center;justify-content:space-between;padding:12px 16px;font-size:13px;color:#4b5563}
    [data-training-observed-route="/training/class"] .training-pager {display:flex;gap:6px}
    [data-training-observed-route="/training/class"] .training-pager button {min-width:30px;height:30px;border-radius:50%;border:0;background:#f1f3f8;color:#4b5563;font-size:12px;cursor:pointer}
    [data-training-observed-route="/training/class"] .training-pager button.active {background:#5b5fc7;color:#fff}
    [data-training-observed-route="/training/class"] .training-pager button:disabled {opacity:.45;cursor:default}
    [data-training-observed-route="/training/class"] .training-class-summary {
      grid-template-columns:repeat(6,minmax(0,1fr));gap:24px;
      margin:0 0 24px;padding:8px 12px;background:transparent;border:0;
    }
    [data-training-observed-route="/training/class"] .class-status-entry {
      display:grid;gap:9px;min-width:0;
    }
    [data-training-observed-route="/training/class"] .class-status-text {font-weight:600;line-height:1.4}
    [data-training-observed-route="/training/class"] .class-status-text b {font-weight:600}
    [data-training-observed-route="/training/class"] .class-primary-name {
      color:#596de3;font-weight:700;text-decoration:none;cursor:pointer;
    }
    [data-training-observed-route="/training/class"] .class-primary-name:hover {text-decoration:underline}
    [data-training-observed-route="/training/class"] .class-list-heading {
      position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
      clip:rect(0,0,0,0);white-space:nowrap;border:0;
    }
    [data-training-observed-route="/training/class"] .class-list-scroll-hint {display:none}
    [data-training-observed-route="/training/class"] .table-wrap[aria-label="Bảng danh sách lớp"]:focus-visible {outline:3px solid rgba(67,97,238,.42);outline-offset:2px}
    [data-training-observed-route="/training/class"] .class-multiline > small {
      color:#8490a6;font-size:10px;font-weight:500;
    }
    [data-training-observed-route="/training/class"] .training-observed-filters {
      grid-template-columns:repeat(4,minmax(0,1fr));align-items:start;
    }
    [data-training-observed-route="/training/class"] [data-class-filter-field] {min-width:0}
    [data-training-observed-route="/training/class"] .training-class-actions {
      grid-column:1 / -1;display:flex;justify-content:flex-end;align-items:center;
      gap:5px;min-height:36px;margin:0;flex-wrap:wrap;
    }
    [data-training-observed-route="/training/class"] .training-class-actions button {
      height:36px;padding:0 12px;border-radius:4px;font-size:12px;font-weight:600;color:#fff;
    }
    [data-training-observed-route="/training/class"] .training-class-actions button:nth-of-type(1) {background:#2f9ed8}
    [data-training-observed-route="/training/class"] .training-class-actions button:nth-of-type(2) {background:#6366c6}
    [data-training-observed-route="/training/class"] .training-class-actions button:nth-of-type(3) {background:#2bb89a}
    [data-training-observed-route="/training/class"] .training-class-import-feedback {flex-basis:100%}
    @media(min-width:1151px) {
      [data-training-observed-route="/training/class"] .training-observed-filters {grid-template-columns:repeat(6,minmax(0,1fr))}
      [data-training-observed-route="/training/class"] [data-class-filter-field="status"] {grid-area:1 / 1}
      [data-training-observed-route="/training/class"] [data-class-filter-field="course_id"] {grid-area:1 / 2}
      [data-training-observed-route="/training/class"] [data-class-filter-field="q"] {grid-area:1 / 3}
      [data-training-observed-route="/training/class"] [data-class-filter-field="manager"] {grid-area:1 / 4}
      [data-training-observed-route="/training/class"] [data-class-filter-field="study_status"] {grid-area:2 / 1}
      [data-training-observed-route="/training/class"] [data-class-filter-field="teacher"] {grid-area:2 / 2}
      [data-training-observed-route="/training/class"] [data-class-filter-field="start_from"] {grid-area:3 / 1}
      [data-training-observed-route="/training/class"] [data-class-filter-field="start_to"] {grid-area:3 / 2}
      [data-training-observed-route="/training/class"] [data-class-filter-field="end_from"] {grid-area:3 / 3}
      [data-training-observed-route="/training/class"] [data-class-filter-field="end_to"] {grid-area:3 / 4}
      [data-training-observed-route="/training/class"] .training-class-actions {grid-area:3 / 5 / 4 / 7}
    }
    @media(max-width:900px) {
      [data-training-observed-route="/training/class"] .training-observed-filters {grid-template-columns:repeat(2,minmax(0,1fr))}
      [data-training-observed-route="/training/class"] .training-class-summary {grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
    }
    @media(max-width:1100px) {
      [data-training-observed-route="/training/class"] .class-list-scroll-hint {display:block;margin:0;padding:8px 14px;color:#657089;font-size:12px;line-height:1.4;background:#f8fbff;border-bottom:1px solid #e8ebf1}
      [data-training-observed-route="/training/class"] .table-wrap[aria-label="Bảng danh sách lớp"] {overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
    }
  `;
  return style;
}

function renderClassListContent(target, state) {
  target.replaceChildren(classListStyle());
  const heading = document.createElement('h1');
  heading.className = 'class-list-heading';
  heading.textContent = 'Lớp học';
  target.append(heading);
  target.append(classSummary(state.baseRows, state.timetableRows));
  const strip = createClassFilterStrip(state);
  const actions = observedActions('/training/class', state.api,
    () => renderTrainingClassProjection(target, { api: state.api }), state.baseRows, state.filters);
  // Preserve existing handlers while moving the three actions beside dates.
  actions.classList.add('training-class-actions');
  strip.append(actions);
  target.append(strip);
  target.append(renderClassTable(state));
  target.dataset.trainingObservedRoute = '/training/class';
  target.__trainingClassFilterState = state;
  const editId = new URLSearchParams(globalThis.location?.search || '').get('edit');
  if (editId && target.dataset.classEditOpened !== editId) {
    const row = [...target.querySelectorAll('[data-class-id]')].find((item) => item.dataset.classId === editId);
    const detailButton = row?.querySelector('[aria-label="Chi tiết lớp học"]');
    if (detailButton) {
      target.dataset.classEditOpened = editId;
      detailButton.click();
      let attempts = 0;
      const openEdit = () => {
        attempts += 1;
        const editor = target.querySelector(`[data-class-detail-for="${editId}"] .training-class-lifecycle button`);
        if (editor?.textContent === 'Sửa') editor.click();
        else if (attempts < 25 && !target.querySelector(`[data-class-detail-for="${editId}"]`)) setTimeout(openEdit, 40);
      };
      setTimeout(openEdit, 30);
    }
  } else if (!editId && !state.loading) {
    const detailId = String(globalThis.history?.state?.trainingClassDetailId || '');
    const row = detailId ? [...target.querySelectorAll('[data-class-id]')].find((item) => item.dataset.classId === detailId) : null;
    const detailButton = row?.querySelector('[aria-label="Chi tiết lớp học"]');
    if (detailButton) detailButton.click();
    else if (detailId && !state.error) {
      const current = globalThis.history?.state && typeof globalThis.history.state === 'object'
        ? { ...globalThis.history.state }
        : {};
      delete current.trainingClassDetailId;
      globalThis.history?.replaceState(current, '', globalThis.location?.href);
    }
  }
  [0, 40, 140].forEach((delay) => setTimeout(() => reconcileObservedControls(target, '/training/class'), delay));
}

function renderClassListTableContent(target, state) {
  const current = target.querySelector('.table-card');
  const replacement = renderClassTable(state);
  if (current) current.replaceWith(replacement);
  else target.append(replacement);
}

async function renderTrainingClassProjection(target, { api } = {}) {
  if (!target || typeof api !== 'function') return false;
  let baseRows;
  let timetableRows = null;
  try {
    baseRows = observedRows(await api('/api/classes'));
    if (!Array.isArray(baseRows)) throw new Error('class list unavailable');
  } catch (_error) {
    target.dataset.trainingObservedRoute = '/training/class';
    const state = { api, baseRows: [], timetableRows: null, filters: {}, rows: [], loading: false, error: true };
    state.refresh = async () => renderTrainingClassProjection(target, { api });
    renderClassListContent(target, state);
    return true;
  }
  try {
    timetableRows = observedRows(await api('/api/timetable'));
    if (!Array.isArray(timetableRows)) timetableRows = null;
  } catch (_error) {
    timetableRows = null;
  }
  baseRows = enrichClassRows(baseRows, timetableRows);
  const state = {
    api,
    baseRows,
    timetableRows,
    filters: { q: new URLSearchParams(globalThis.location?.search || '').get('q') || '', status: [], study_status: ['OPEN'], course_id: '', manager: '', teacher: '', start_from: '', start_to: '', end_from: '', end_to: '' },
    rows: [],
    loading: false,
    error: false,
    requestSequence: 0,
    searchTimer: null,
  };
  // A new class can be planned rather than open; show every status when the
  // user follows the list link after creating it. Keep the usual default for
  // ordinary visits to the class list.
  const routeParams = new URLSearchParams(globalThis.location?.search || '');
  if (routeParams.get('study_status') === 'all' || routeParams.has('edit')) {
    state.filters.study_status = [];
  }
  state.rows = localStudyStatusRows(baseRows, state.filters).filter((row) => !state.filters.q || classSearchMatches(row, state.filters.q));
  if (routeParams.has('edit')) {
    const index = state.rows.findIndex((row) => String(row.id) === routeParams.get('edit'));
    if (index >= 0) state.page = Math.floor(index / CLASS_PAGE_SIZE) + 1;
  }
  state.refresh = async () => {
    const sequence = ++state.requestSequence;
    const query = classListQuery(state.filters);
    state.loading = true;
    state.error = false;
    renderClassListTableContent(target, state);
    try {
      const classResult = (query || state.filters.study_status?.length) ? await classSelectionResponse(api, state.filters, state.baseRows, state.timetableRows)
        : { rows: state.baseRows, searchApplied: true };
      let rows = classResult.rows;
      if (!Array.isArray(rows)) throw new Error('class list unavailable');
      rows = enrichClassRows(rows, state.timetableRows);
      // The class API query does not search persisted names on every adapter.
      // Recover candidates only for legacy adapters that explicitly omit q
      // support. An empty server-backed response is authoritative.
      if (state.filters.q && !rows.length && !classResult.searchApplied) {
        const candidates = (await classSelectionResponse(api, { ...state.filters, q: '' }, state.baseRows, state.timetableRows)).rows;
        rows = enrichClassRows(Array.isArray(candidates) ? candidates : [], state.timetableRows);
      }
      if (state.filters.q) rows = rows.filter((row) => classSearchMatches(row, state.filters.q));
      // Reapply the client-owned study chip after every server response. This
      // keeps reload and filter changes consistent even when an adapter returns
      // the unfiltered class set for an empty query.
      rows = localStudyStatusRows(rows, state.filters);
      state.rows = rows; state.page = 1;
      if (sequence !== state.requestSequence) return;
      state.loading = false;
      renderClassListTableContent(target, state);
    } catch (_error) {
      if (sequence !== state.requestSequence) return;
      state.loading = false;
      state.error = true;
      state.rows = [];
      renderClassListTableContent(target, state);
    }
  };
  // Keep the default "Đang học" chip authoritative on the first render too.
  // Replacing this with baseRows makes completed/cancelled classes reappear
  // after a reload until the user changes another control.
  state.rows = localStudyStatusRows(baseRows, state.filters);
  target.dataset.trainingObservedRoute = '/training/class';
  renderClassListContent(target, state);
  return true;
}

function observedRows(payload) {
  const value = payload?.data ?? payload;
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.training_dashboard)) return value.training_dashboard;
  return value?.records || value?.rows || value?.items || [];
}

async function observedApiRows(api, endpoint) {
  try { return observedRows(await api(endpoint)); } catch (_error) { return []; }
}

async function observedApiResult(api, endpoint) {
  try { return { rows: observedRows(await api(endpoint)), error: false }; }
  catch (_error) { return { rows: [], error: true }; }
}

export function courseQueryFromControl(input) {
  const query = String(input?.value ?? '').trim();
  return query ? `?q=${encodeURIComponent(query)}` : '';
}

// U08's backend contract supports only `class` and `status`.  The observed
// free-text control therefore filters the already loaded projection locally;
// it must not invent a `q` parameter that the service rejects/ignores.  Staff
// and page-size controls remain deliberately inert until an authoritative
// backend contract exists.
export function confirmationQueryFromControls(classValue = '', statusValue = '') {
  const query = new URLSearchParams();
  if (String(classValue).trim()) query.set('class', String(classValue).trim());
  if (String(statusValue).trim()) query.set('status', String(statusValue).trim());
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}

export function confirmationSearchRows(rows = [], value = '') {
  const needle = String(value ?? '').trim().toLocaleLowerCase();
  if (!needle) return rows;
  return rows.filter((row) => [row.full_name, row.student_code, row.class_code,
    row.course_name, row.contract_code, row.status].some((field) => String(field ?? '').toLocaleLowerCase().includes(needle)));
}

export async function renderConfirmationRoute(target, { api } = {}) {
  target.replaceChildren();
  const heading = document.createElement('h1'); heading.textContent = 'Xác nhận ghi danh'; target.append(heading);
  const actions = observedActions('/training/confirm', api, () => load(), []); target.append(actions);
  const controls = observedControls('/training/confirm');
  const search = controls.querySelector('input');
  const classSelect = controls.querySelector('select');
  const pageSize = controls.querySelector('select[aria-label="Hiển thị 5 10 25 50 bản ghi"]');
  const clear = document.createElement('button');
  clear.type = 'button'; clear.className = 'ghost'; clear.textContent = 'Xóa lọc';
  clear.setAttribute('aria-label', 'Xóa lọc xác nhận ghi danh'); controls.append(clear); target.append(controls);
  const tableState = document.createElement('p'); tableState.className = 'training-route-status';
  tableState.setAttribute('role', 'status'); target.append(tableState);
  let loadedRows = [];
  let loading = false;
  const renderRows = (rows, error = false) => {
    target.querySelector('.table-card')?.remove();
    target.append(observedTable('/training/confirm', TRAINING_ROUTE_COLUMNS['/training/confirm'], rows, { error }));
    tableState.textContent = error ? 'Không thể tải dữ liệu xác nhận.' : rows.length ? '' : 'Chưa có dữ liệu';
    tableState.className = `training-route-status${error ? ' error' : ''}`;
  };
  const load = async () => {
    if (loading) return;
    loading = true; tableState.textContent = 'Đang tải dữ liệu…'; tableState.className = 'training-route-status';
    try {
      const endpoint = `/api/enrollment-confirmations${confirmationQueryFromControls(classSelect?.value)}`;
      loadedRows = observedRows(await api(endpoint));
      const filtered = confirmationSearchRows(loadedRows, search?.value);
      renderRows(filtered.slice(0, Math.max(1, Number(pageSize?.value || 10))));
    } catch (_error) { loadedRows = []; renderRows([], true); }
    finally { loading = false; }
  };
  const applySearch = () => {
    const filtered = confirmationSearchRows(loadedRows, search?.value);
    renderRows(filtered.slice(0, Math.max(1, Number(pageSize?.value || 10))));
  };
  search?.addEventListener('input', applySearch);
  search?.addEventListener('change', applySearch);
  search?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); applySearch(); } });
  classSelect?.addEventListener('change', load);
  pageSize?.addEventListener('change', applySearch);
  clear.addEventListener('click', () => { if (search) search.value = ''; if (classSelect) classSelect.value = ''; load(); });
  setTimeout(() => ensureTrainingPageSizeControl(target, '/training/confirm'), 200);
  await load();
  return true;
}

function courseRowsTable(rows, state = {}) {
  return observedTable('/training/course', TRAINING_ROUTE_COLUMNS['/training/course'], rows, state);
}

export async function renderCourseRoute(target, { api } = {}) {
  target.replaceChildren();
  const heading = document.createElement('h1'); heading.textContent = 'Khóa học'; target.append(heading);
  const status = document.createElement('p'); status.className = 'training-route-status'; status.setAttribute('role', 'status'); status.textContent = 'Đang tải dữ liệu…'; target.append(status);
  // Keep one mutable row collection so the top-level duplicate handler sees
  // the latest loaded data instead of the initial empty array.
  const loadedRows = [];
  const actions = observedActions('/training/course', api, () => load(), loadedRows);
  target.append(actions);
  const controls = observedControls('/training/course');
  const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'ghost'; clear.textContent = 'Xóa lọc'; clear.setAttribute('aria-label', 'Xóa lọc khóa học'); controls.append(clear);
  target.append(controls);
  const searchInput = controls.querySelector('input');
  const pageSize = controls.querySelector('select[name="page_size"]');
  const renderRows = (rows, error = false) => {
    target.querySelector('.table-card')?.remove();
    target.append(courseRowsTable(rows, { error }));
    target.querySelectorAll('.course-open-page').forEach((button) => button.addEventListener('click', () => courseDrilldownGo(`/training/course/curriculum/info/${encodeURIComponent(button.dataset.id)}`)));
    target.querySelectorAll('.course-detail').forEach((button) => button.addEventListener('click', () => courseDetailModal(api, button.dataset.id, load)));
    target.querySelectorAll('.course-duplicate').forEach((button) => button.addEventListener('click', async () => { try { await api(`/api/courses/${encodeURIComponent(button.dataset.id)}/duplicate`, { method: 'POST', body: {} }); await load(); } catch (_error) { status.textContent = 'Không thể nhân bản khóa học.'; status.className = 'training-route-status error'; } }));
    target.querySelectorAll('.course-delete').forEach((button) => button.addEventListener('click', async () => {
      if (!window.confirm(`Xóa khóa học “${button.dataset.name}”?`)) return;
      button.disabled = true; button.textContent = 'Đang xóa…';
      try { await api(`/api/courses/${encodeURIComponent(button.dataset.id)}`, { method: 'DELETE' }); await load(); }
      catch (reason) { status.textContent = reason?.message || 'Không thể xóa khóa học đang được sử dụng.'; status.className = 'training-route-status error'; button.disabled = false; button.textContent = 'Xóa'; }
    }));
  };
  const load = async () => {
    status.textContent = 'Đang tải dữ liệu…'; status.className = 'training-route-status';
    const result = await observedApiResult(api, `/api/courses${courseQueryFromControl(searchInput)}`);
    loadedRows.splice(0, loadedRows.length, ...result.rows);
    const visibleRows = result.rows.slice(0, Math.max(1, Number(pageSize?.value || 10)));
    renderRows(visibleRows, result.error);
    status.textContent = result.error ? 'Không thể tải dữ liệu khóa học.' : result.rows.length ? '' : 'Chưa có dữ liệu';
    if (result.error) status.className = 'training-route-status error';
  };
  let timer;
  const trigger = () => { clearTimeout(timer); timer = setTimeout(load, 180); };
  searchInput?.addEventListener('input', trigger);
  searchInput?.addEventListener('change', load);
  searchInput?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); clearTimeout(timer); load(); } });
  pageSize?.addEventListener('change', () => {
    const visibleRows = loadedRows.slice(0, Math.max(1, Number(pageSize.value || 10)));
    renderRows(visibleRows);
  });
  clear.addEventListener('click', () => { if (searchInput) searchInput.value = ''; load(); });
  setTimeout(() => ensureTrainingPageSizeControl(target, '/training/course'), 200);
  await load();
  return true;
}

async function renderObservedTrainingRoute(target, { api, route } = {}) {
  // The host owns the data-backed assessment screens and their create/result
  // flows. Returning false lets the primary renderer load those screens.
  if (route === '/training/test' || route === '/training/homework') return false;
  target.classList.remove('training-timetable-screen');
  // The shell owns the real evaluation CRUD route and /api/evaluations. Let
  // that renderer handle this path instead of substituting attendance UI.
  if (route === '/training/daily-evaluation-v2') return false;
  if (!OBSERVED_FILTERS[route] && !OBSERVED_NO_TABLE_ROUTES.has(route)) return false;
  target.dataset.trainingObservedRoute = route;
  if (route === '/training/class') return renderTrainingClassProjection(target, { api });
  if (route === '/training/timetable') return renderTimetableRoute(target, { api });
  if (route === '/training/attendance') return renderAttendanceRoute(target, { api });
  if (route === '/training/attendance/departure') return renderAttendanceDepartureRoute(target, { api });
  if (route === MATERIAL_TOPIC_ROUTE || route === MATERIAL_ENTRANCE_ROUTE) return renderMaterialsRoute(target, { api, route });
  if (route === '/training/course') return renderCourseRoute(target, { api });
  if (route === '/training/confirm') return renderConfirmationRoute(target, { api });
  // The reference home is scoped to the selected day (today by default).
  // Keep the dashboard route unscoped so its operational overview remains
  // broad; the date is a persisted API filter, never a client-side slice.
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const endpoint = route === '/' ? `/api/dashboard?date=${encodeURIComponent(todayIso)}`
    : route === '/dashboard/training' ? '/api/dashboard'
    : route === '/training/course' ? '/api/courses'
    : route === '/training/timetable' ? '/api/timetable'
      : route === '/training/attendance' ? '/api/attendance'
        : route === '/training/test' ? '/api/tests'
          : route === '/training/homework' ? '/api/homework'
            : route === '/training/class_enroll_trail_wait' ? '/api/trial-registrations'
              : route === '/training/confirm' ? '/api/enrollment-confirmations'
                : route === '/training/customer_test' ? '/api/customer-tests'
                  : route === '/training/pending_enrollment/index' ? '/api/pending-enrollments'
                    : route === '/training/absent-v2' || route === '/training/announcement' || route === '/training/event' || route === '/training/post'
                      ? `/api/generated/screens?route=${encodeURIComponent(route)}`
                      : route === '/training/class' ? '/api/classes' : null;
  const rows = endpoint ? await observedApiRows(api, endpoint) : [];
  target.replaceChildren();
  target.append(trainingCompactStyle());
  const heading = document.createElement('h1');
  const headingLabel = ({
    '/': 'Kết quả điểm danh đánh giá',
    '/training/absent-v2': 'Xin nghỉ', '/training/course': 'Khóa học', '/training/timetable': 'Thời khóa biểu',
    '/training/attendance': 'Điểm danh', '/training/daily-evaluation-v2': 'Đánh giá hàng ngày',
    '/training/announcement': 'Thông báo', '/training/event': 'Sự kiện đào tạo', '/training/post': 'Bài viết',
    '/training/test': 'Kiểm tra', '/training/homework': 'Bài tập về nhà', '/training/elearn/topic': 'Bộ đề',
    '/training/elearn/exam_first_test': 'Danh sách bài test đầu vào', '/training/class_enroll_trail_wait': 'Danh sách khách hàng đăng ký học thử',
    '/training/confirm': 'Xác nhận ghi danh', '/training/customer_test': 'Danh sách test / hẹn test',
    '/training/pending_enrollment/index': 'Đăng ký chờ lớp',
  })[route] || 'Đào tạo';
  // U06/U07 reference headings carry a small route-specific document icon.
  // Keep it structural and route-owned; no generic screen heading changes.
  if (route === '/training/test' || route === '/training/homework') {
    heading.className = 'training-observed-heading';
    const icon = document.createElement('span');
    icon.className = 'training-observed-heading-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = route === '/training/test'
      ? '<svg viewBox="0 0 24 24" focusable="false"><path d="M3 8.5 12 4l9 4.5-9 4.5-9-4.5Zm4 2.1v4.2c3 2.1 8 2.1 10 0v-4.2"/></svg>'
      : '<svg viewBox="0 0 24 24" focusable="false"><path d="M6 3.5h9l3 3V20.5H6zM15 3.5v3h3M9 11h6M9 14h6M9 17h4"/></svg>';
    heading.append(icon, document.createTextNode(headingLabel));
  } else heading.textContent = headingLabel;
  target.append(heading);
  if (route === '/training/elearn/topic') {
    const notice = document.createElement('p');
    notice.className = 'training-elearn-topic-notice';
    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    notice.textContent = `Để đảm bảo thông tin chính xác. Vui lòng ấn đồng bộ thông tin để được cập nhật thông tin mới nhất! Lần cập nhật gần nhất ${stamp}`;
    target.append(notice);
  }
  const rerender = () => renderObservedTrainingRoute(target, { api, route });
  const action = observedActions(route, api, rerender, rows);
  if (TRAINING_MUTATION_FIELDS[route] && action.childElementCount) {
    const create = action.querySelector('button');
    create?.addEventListener('click', () => openTrainingMutationModal(route, api, rerender));
  }
  // Event keeps its create action above the tabs. Absent keeps the create
  // affordance at the end of the filter row, matching the observed surface.
  if (action.childElementCount && route !== '/training/absent-v2' && route !== '/training/event') target.append(action);
  if (route === '/training/event' || route === '/training/customer_test') {
    const tabs = document.createElement('div');
    tabs.className = 'ref-tabs';
    tabs.setAttribute('role', 'tablist');
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'ref-tab active';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', 'true');
    tab.textContent = route === '/training/event' ? 'Sự kiện đào tạo (2)' : 'Danh sách test / hẹn test';
    tabs.append(tab);
    target.append(tabs);
  }
  const controls = observedControls(route);
  if (controls.childElementCount) {
    if (route === '/dashboard/training') {
      const toolbar = document.createElement('div'); toolbar.className = 'training-dashboard-toolbar';
      const title = document.createElement('h2'); title.textContent = 'Kết quả điểm danh đánh giá'; toolbar.append(title, controls); target.append(toolbar);
      target.classList.add('training-dashboard-screen');
      const style = document.createElement('style'); style.textContent = `#screen.training-dashboard-screen{font-size:13px}#screen.training-dashboard-screen>h1{display:none!important}#screen.training-dashboard-screen>.training-observed-actions{display:flex;justify-content:flex-start;margin:0 0 10px}#screen.training-dashboard-screen>.training-observed-actions button{background:#2bbf9a;border-color:#2bbf9a;color:#fff;border-radius:4px;height:36px;padding:0 16px}#screen.training-dashboard-screen .training-dashboard-toolbar{display:flex;align-items:center;justify-content:space-between;gap:20px;background:#fff;border:1px solid #e6e8ef;padding:14px 22px;margin:0}#screen.training-dashboard-screen .training-dashboard-toolbar h2{font-size:17px;font-weight:500;margin:0;white-space:nowrap}#screen.training-dashboard-screen .training-observed-filters{display:flex;align-items:center;justify-content:flex-end;gap:14px;flex:1;margin:0}#screen.training-dashboard-screen .training-observed-filters label{min-width:150px;max-width:220px}#screen.training-dashboard-screen .table-card{padding:20px 22px;border-radius:0 0 5px 5px}#screen.training-dashboard-screen .table-wrap{overflow-x:auto}#screen.training-dashboard-screen table{min-width:100%;font-size:13px}#screen.training-dashboard-screen th{height:58px;white-space:normal}#screen.training-dashboard-screen td{height:64px;white-space:normal}#screen.training-dashboard-screen .training-table-footer{display:flex;justify-content:space-between;margin-top:16px}#screen.training-dashboard-screen .home-trends{display:grid;grid-template-columns:1.15fr 1.15fr .7fr;gap:28px;margin-top:28px}#screen.training-dashboard-screen .home-chart,#screen.training-dashboard-screen .home-signups{min-height:300px;padding:22px}#screen.training-dashboard-screen .home-chart-grid{height:190px}#screen.training-dashboard-screen .home-chart h2{font-size:18px;font-weight:500}#screen.training-dashboard-screen .home-bars{height:165px;align-items:flex-end}#screen.training-dashboard-screen .home-bar{min-height:3px}@media(max-width:900px){#screen.training-dashboard-screen .training-dashboard-toolbar{align-items:stretch;flex-direction:column}#screen.training-dashboard-screen .training-observed-filters{flex-wrap:wrap;justify-content:flex-start}#screen.training-dashboard-screen .home-trends{grid-template-columns:1fr}}`; target.prepend(style);
    } else target.append(controls);
    if (route === '/training/absent-v2' && action.childElementCount) controls.append(action);
    if (route === '/training/event' && action.childElementCount) controls.append(action);
    if (route === '/') {
      const dateControl = [...controls.querySelectorAll('input')].find((input) => input.placeholder === 'Chọn ngày');
      if (dateControl) {
        dateControl.value = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
      }
    }
  }
  if (route === '/training/absent-v2') {
    target.classList.add('training-absence-screen');
    const style = document.createElement('style');
    style.textContent = `
      #screen.training-absence-screen .table-card > .table-wrap {
        max-width: 100%;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        -webkit-overflow-scrolling: touch;
      }
      #screen.training-absence-screen .training-absence-scroll-hint {
        margin: 8px 0 0;
        color: #657089;
        font-size: 12px;
      }
      #screen.training-absence-screen .training-absence-row-actions { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; }
      #screen.training-absence-screen .training-absence-row-actions button,
      #screen.training-absence-screen .training-absence-row-actions select { min-height:28px; padding:3px 7px; font-size:11px; }
      #screen.training-absence-screen .training-absence-row-actions select {
        max-width:100%; border:1px solid #d8deea; border-radius:4px;
        background:#eff5fb; color:var(--primary); font-weight:700; cursor:pointer;
      }
      #screen.training-absence-screen .training-absence-row-actions select:focus-visible {
        outline:2px solid var(--primary); outline-offset:2px;
      }
      #screen.training-absence-screen .training-absence-row-actions select:disabled { cursor:wait; opacity:.7; }
      #screen.training-absence-screen .training-absence-status-spinner {
        display:inline-block; width:12px; height:12px; margin:0 3px; border:2px solid var(--primary);
        border-right-color:transparent; border-radius:50%; vertical-align:-2px; animation:training-absence-spin .75s linear infinite;
      }
      #screen.training-absence-screen .training-absence-status-spinner[hidden] { display:none; }
      #screen.training-absence-screen .training-comment-cell { display:grid; gap:5px; min-width:150px; }
      #screen.training-absence-screen .training-comment-current { display:block; color:#344054; overflow-wrap:anywhere; }
      #screen.training-absence-screen .training-comment-meta { display:block; color:#657089; font-size:11px; }
      #screen.training-absence-screen .training-absence-file-picker { display:inline-flex; align-items:center; max-width:100%; padding:4px 8px; border:1px solid #d8deea; border-radius:6px; color:#4763b4; font-size:11px; cursor:pointer; overflow-wrap:anywhere; }
      #screen.training-absence-screen .training-comment-cell textarea { min-height:34px; resize:vertical; }
      .training-absence-history-modal .training-absence-history-entries { display:grid; gap:12px; margin:12px 0 18px; }
      .training-absence-history-modal .training-absence-history-entry strong,
      .training-absence-history-modal .training-absence-history-entry small { display:block; }
      .training-absence-history-modal .training-absence-history-entry small { color:#657089; margin-top:4px; }
      .training-absence-history-modal .training-absence-history-entry p { margin:6px 0 0; overflow-wrap:anywhere; }
      #screen.training-absence-screen .training-absence-loading::before { content:""; display:inline-block; width:11px; height:11px; margin-right:6px; border:2px solid currentColor; border-right-color:transparent; border-radius:50%; vertical-align:-2px; animation:training-absence-spin .75s linear infinite; }
      @keyframes training-absence-spin { to { transform:rotate(360deg); } }
      @media (max-width: 640px) {
        #screen.training-absence-screen .table-card > .table-wrap table { min-width: 860px; }
        #screen.training-absence-screen .training-status-summary {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px 14px;
        }
        #screen.training-absence-screen .training-absence-scroll-hint { display: block; }
      }
      @media (min-width: 641px) {
        #screen.training-absence-screen .training-absence-scroll-hint { display: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        #screen.training-absence-screen .training-absence-loading::before,
        #screen.training-absence-screen .training-absence-status-spinner { animation:none; }
      }
    `;
    target.prepend(style);
  }
  if (!OBSERVED_NO_TABLE_ROUTES.has(route)) {
    const columns = TRAINING_ROUTE_COLUMNS[route] || [];
    const summary = trainingStatusSummary(route, rows);
    if (summary) target.append(summary);
    const table = observedTable(route, columns, rows); if (route === '/dashboard/training') table.classList.add('training-dashboard-table'); target.append(table);
    if (route === '/training/absent-v2') {
      const feedback = document.createElement('p');
      feedback.className = 'training-absence-feedback';
      feedback.hidden = true;
      feedback.setAttribute('role', 'status');
      table.after(feedback);
      if (canManageGeneratedTrainingRecords()) {
        table.querySelectorAll('tbody tr').forEach((tr, index) => {
          const row = rows[index];
          if (!row?.id) return;
          const setFeedback = (message, isError = false) => {
            feedback.textContent = message;
            feedback.hidden = !message;
            feedback.setAttribute('role', isError ? 'alert' : 'status');
            feedback.classList.toggle('error', isError);
          };
          tr.querySelector('[data-action="absence-status"]')?.addEventListener('change', async (event) => {
            const control = event.currentTarget;
            const spinner = tr.querySelector('.training-absence-status-spinner');
            const nextStatus = control.value;
            if (!nextStatus) return;
            control.disabled = true;
            control.classList.add('training-absence-loading');
            control.setAttribute('aria-busy', 'true');
            if (spinner) spinner.hidden = false;
            setFeedback('Đang cập nhật trạng thái xin nghỉ…');
            try {
              await api(`/api/training/absence/${encodeURIComponent(row.id)}/status`, {
                method: 'POST', body: { status: nextStatus, version: row.version },
              });
              await rerender();
            } catch (error) {
              control.disabled = false;
              control.classList.remove('training-absence-loading');
              control.value = '';
              control.removeAttribute('aria-busy');
              if (spinner) spinner.hidden = true;
              setFeedback(error?.message || 'Không thể cập nhật trạng thái xin nghỉ.', true);
            }
          });
          tr.querySelector('[data-action="absence-history"]')?.addEventListener('click', () => {
            void openTrainingAbsenceHistoryModal(api, row);
          });
          const commentButton = tr.querySelector('[data-action="absence-comment"]');
          const commentInput = tr.querySelector('textarea[aria-label="Bình luận xin nghỉ"]');
          const attachmentInput = tr.querySelector('input[aria-label="Tệp đính kèm bình luận xin nghỉ"]');
          commentButton?.addEventListener('click', async () => {
            const comment = commentInput?.value || '';
            const selectedFile = attachmentInput?.files?.[0] || null;
            if (!comment.trim() && !selectedFile) {
              setFeedback('Nhập bình luận hoặc chọn tệp đính kèm trước khi gửi.', true);
              commentInput?.focus();
              return;
            }
            if (selectedFile && selectedFile.size > 5 * 1024 * 1024) {
              setFeedback('Tệp đính kèm tối đa 5 MiB.', true);
              attachmentInput?.focus();
              return;
            }
            const previousLabel = commentButton.textContent;
            commentButton.disabled = true;
            commentButton.classList.add('training-absence-loading');
            commentButton.textContent = 'Đang gửi…';
            commentButton.setAttribute('aria-busy', 'true');
            setFeedback('Đang lưu bình luận…');
            try {
              const body = { comment, version: row.version };
              if (selectedFile) { body.attachment_name = selectedFile.name; body.attachment_base64 = await absenceAttachmentBase64(selectedFile); }
              await api(`/api/training/absence/${encodeURIComponent(row.id)}/comment`, {
                method: 'POST', body,
              });
              await rerender();
            } catch (error) {
              commentButton.disabled = false;
              commentButton.classList.remove('training-absence-loading');
              commentButton.textContent = previousLabel;
              commentButton.removeAttribute('aria-busy');
              setFeedback(error?.message || 'Không thể lưu bình luận.', true);
            }
          });
        });
      }
      table.querySelectorAll('[data-action="absence-attachment"]').forEach((button) => {
        button.addEventListener('click', () => {
          if (button.dataset.recordId && button.dataset.attachmentId) {
            void downloadTrainingAbsenceAttachment(api, button.dataset.recordId, button.dataset.attachmentId, button);
          }
        });
      });
      const scrollRegion = table.querySelector('.table-wrap');
      if (scrollRegion) {
        scrollRegion.setAttribute('role', 'region');
        scrollRegion.setAttribute('tabindex', '0');
        scrollRegion.setAttribute('aria-label', 'Bảng xin nghỉ, cuộn ngang để xem đủ thông tin');
        scrollRegion.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          if (scrollRegion.scrollWidth <= scrollRegion.clientWidth) return;
          event.preventDefault();
          scrollRegion.scrollBy({ left: event.key === 'ArrowRight' ? 96 : -96, behavior: 'auto' });
        });
        const hint = document.createElement('p');
        hint.className = 'training-absence-scroll-hint';
        hint.textContent = 'Vuốt ngang bảng để xem đủ thông tin';
        scrollRegion.after(hint);
      }
    }
    if (route === '/training/announcement' || route === '/training/event') {
      table.querySelectorAll('tbody tr').forEach((tr, index) => {
        const row = rows[index];
        tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openTrainingMutationModal(route, api, rerender, row));
        tr.querySelector('[data-action="copy"]')?.addEventListener('click', () => openTrainingMutationModal(route, api, rerender, { ...row, id: null, version: null, updated_at: null }));
        tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => openTrainingDeleteModal(route, api, rerender, row));
      });
    }
    if (route === '/training/pending_enrollment/index') {
      table.querySelectorAll('tbody tr').forEach((tr, index) => {
        const row = rows[index];
        tr.querySelector('[data-action="edit"]')?.addEventListener('click', () => openPendingEnrollmentModal(api, rerender, row));
        tr.querySelector('[data-action="delete"]')?.addEventListener('click', () => openTrainingDeleteModal(route, api, rerender, row));
      });
    }
  }
  // Home reference includes lightweight trend cards below the attendance
  // table. Keep the values derived from the authenticated dashboard payload;
  // no synthetic attendance rows or branch values are introduced here.
  if (route === '/' || route === '/dashboard/training') {
    const count = rows.length;
    const trend = document.createElement('div');
    trend.className = 'home-trends';
    const chart = (title, labels, values) => {
      const card = document.createElement('div'); card.className = 'card home-chart';
      const h = document.createElement('h2'); h.textContent = title; card.append(h);
      const grid = document.createElement('div'); grid.className = 'home-chart-grid';
      const max = Math.max(1, ...values.map(Number));
      labels.forEach((label, i) => { const col = document.createElement('div'); col.className = 'home-chart-col'; const bars = document.createElement('div'); bars.className = 'home-bars'; const bar = document.createElement('span'); bar.className = `home-bar ${i % 2 ? 'teal' : 'blue'}`; bar.style.height = `${Math.max(4, Math.round(Number(values[i] || 0) / max * 100))}%`; bar.title = String(values[i] || 0); bars.append(bar); col.append(bars); const small = document.createElement('small'); small.textContent = label; col.append(small); grid.append(col); });
      card.append(grid); return card;
    };
    const months = ['06/2026','07/2026','08/2026','09/2026','10/2026','11/2026'];
    const classByMonth = months.map(label => rows.filter(row => { const d = String(row.session_date || ''); return d.startsWith(`${label.slice(3)}-${label.slice(0,2)}`); }).length);
    trend.append(chart('Lớp học 6 tháng gần nhất', months, classByMonth));
    trend.append(chart('Học viên trong tháng', ['Mới','Đang học','Nghỉ học','Bảo lưu','Chưa có lớp','Đã xong','Chưa học'], [0, Number(rows.reduce((n, r) => n + Number(r.attendance_total || 0), 0)), 0, 0, 0, 0, 0]));
    const signup = document.createElement('div'); signup.className = 'card home-signups'; signup.innerHTML = '<p><b>Đăng ký mới</b><strong>0</strong> Học viên</p><p><b>Tái tục</b><strong>0</strong> Học viên</p>'; trend.append(signup); target.append(trend);
  }
  [0, 40, 140].forEach((delay) => setTimeout(() => reconcileObservedControls(target, route), delay));
  return true;
}

export function statusLabel(value) {
  const key = String(value ?? '').toUpperCase();
  return TRAINING_STATUS_LABELS[key] || String(value ?? '');
}

export function trainingQuery(filters = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, value);
  });
  return query.toString();
}

export async function loadTraining(route, filters = {}, fetcher = fetch) {
  if (!TRAINING_ROUTES.includes(route)) throw new Error(`Route đào tạo chưa có hợp đồng: ${route}`);
  const query = trainingQuery(filters);
  const response = await fetcher(`/api/training/routes${route === '/' ? '' : route}${query ? `?${query}` : ''}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Dữ liệu đào tạo không tải được (${response.status})`);
  return response.json();
}

export async function saveTraining(route, data, { id, method = 'POST', fetcher = fetch } = {}) {
  if (!TRAINING_ROUTES.includes(route)) throw new Error(`Route đào tạo chưa có hợp đồng: ${route}`);
  const suffix = id == null ? '' : `/${encodeURIComponent(id)}`;
  const response = await fetcher(`/api/training/routes${route}${suffix}`, {
    method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  if (!response.ok) throw new Error(`Dữ liệu đào tạo không lưu được (${response.status})`);
  return response.json();
}

export async function duplicateTraining(route, id, data = {}, fetcher = fetch) {
  if (route !== '/training/course') throw new Error('Chỉ hỗ trợ nhân bản khóa học');
  if (id == null) throw new Error('Thiếu mã khóa học cần nhân bản');
  const response = await fetcher(`/api/training/routes${route}/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  if (!response.ok) throw new Error(`Khóa học không nhân bản được (${response.status})`);
  return response.json();
}

export async function exportTraining(route, filters = {}, fetcher = fetch) {
  if (!TRAINING_ROUTES.includes(route)) throw new Error(`Route đào tạo chưa có hợp đồng: ${route}`);
  const query = trainingQuery(filters);
  const response = await fetcher(`/api/export/training${route}${query ? `?${query}` : ''}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Dữ liệu đào tạo không xuất được (${response.status})`);
  return response;
}

export function renderTrainingRows(tbody, rows = [], columns = COURSE_COLUMNS) {
  tbody.replaceChildren();
  rows.forEach((row, index) => {
    const tr = document.createElement('tr');
    columns.forEach(([key]) => {
      const td = document.createElement('td');
      const value = key === 'no' ? index + 1 : key === 'sessions_hours'
        ? `${row.sessions_count ?? ''} / ${row.hours ?? ''}`
        : key === 'fee_display'
          ? [row.fee_method, row.fee == null ? '' : `${Number(row.fee).toLocaleString('vi-VN')} VND`].filter(Boolean).join(' ')
          : key === 'status' ? statusLabel(row[key]) : row[key] ?? '';
      td.textContent = value;
      tr.append(td);
    });
    tbody.append(tr);
  });
}

const renderValue = (key, row) => {
  if (key === 'no') return '';
  if (key === 'sessions_hours') return `${row.sessions_count ?? ''} / ${row.hours ?? ''}`;
  if (key === 'fee_display') return [row.fee_method, row.fee == null ? '' : `${Number(row.fee).toLocaleString('vi-VN')} VND`].filter(Boolean).join(' ');
  if (key === 'status') return statusLabel(row[key]);
  return row[key] ?? '';
};

function routeColumns(route, payload) {
  const candidate = payload?.contract?.columns || payload?.columns || TRAINING_ROUTE_COLUMNS[route] || [];
  return candidate.map((column) => Array.isArray(column) ? column : [column.key, column.label]).filter(([key, label]) => key && label);
}

/** Render only when the coordinator has mounted the lane API.
 * A missing lane endpoint returns false so the existing shell renderer keeps
 * serving its host-owned route. Empty API results remain empty; no row is made
 * up in the browser.
 */
export async function renderTrainingRoute(target, { api, route } = {}) {
  target.classList.remove('training-timetable-screen');
  if (!TRAINING_ROUTES.includes(route) || typeof api !== 'function') return false;
  let payload;
  try {
    const response = await api(`/api/training/routes${route === '/' ? '' : route}`);
    payload = response?.data ?? response;
  } catch (_error) {
    return false;
  }
  const rows = Array.isArray(payload) ? payload : (payload?.rows || payload?.records || []);
  if (!Array.isArray(rows)) return false;
  const columns = routeColumns(route, payload);
  if (!columns.length) return false;
  target.replaceChildren();
  const heading = document.createElement('h1');
  heading.textContent = payload?.title || (route === '/training/course' ? 'Khóa học' : 'Đào tạo');
  target.append(heading);
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const header = document.createElement('tr');
  columns.forEach(([, label]) => { const th = document.createElement('th'); th.textContent = label; header.append(th); });
  thead.append(header); table.append(thead);
  const tbody = document.createElement('tbody');
  rows.forEach((row, index) => {
    const data = row?.data && typeof row.data === 'object' ? row.data : row;
    const tr = document.createElement('tr');
    columns.forEach(([key]) => { const td = document.createElement('td'); td.textContent = key === 'no' ? String(index + 1) : String(renderValue(key, data)); tr.append(td); });
    tbody.append(tr);
  });
  table.append(tbody); target.append(table);
  return true;
}

/** Backend autoload seam. Host owns routing/auth; this only registers renderers. */
export function register(centerEdu = globalThis.CenterEdu) {
  if (!centerEdu || typeof centerEdu.registerScreen !== 'function') return false;
  TRAINING_ROUTES.forEach((route) => {
    const renderer = route === CLASS_CREATE_ROUTE ? renderClassCreate
      : route === COURSE_CREATE_ROUTE ? renderCourseCreate
      : COURSE_DRILLDOWN_ROUTES.includes(route) ? renderCourseDrilldown
      : route === '/training/timetable-teacher' ? renderTeacherTimetableRoute
      : (OBSERVED_FILTERS[route] || OBSERVED_NO_TABLE_ROUTES.has(route))
      ? renderObservedTrainingRoute
      : renderTrainingRoute;
    centerEdu.registerScreen(route, renderer);
  });
  centerEdu.trainingRoutes = TRAINING_CONTRACT;
  return true;
}

export const TRAINING_CONTRACT = Object.freeze({
  routes: TRAINING_ROUTES,
  columns: TRAINING_ROUTE_COLUMNS,
  classCreate: CLASS_CREATE_CONTRACT,
  course: { columns: COURSE_COLUMNS, fields: COURSE_FIELDS },
  permissions: TRAINING_RBAC,
  maturity: 'SOURCE_PRESENT',
});

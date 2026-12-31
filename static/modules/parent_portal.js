const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const asArray = value => Array.isArray(value) ? value : [];
const formatDate = value => {
  const raw = String(value ?? '').slice(0, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('vi-VN') : '—';
};
const formatTime = value => {
  const raw = String(value ?? '').trim();
  return /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : raw || '—';
};
const statusName = value => ({ PRESENT: 'Có mặt', ABSENT: 'Vắng', LATE: 'Đi muộn', EXCUSED: 'Có phép', SCHEDULED: 'Theo lịch', COMPLETED: 'Đã học', OPEN: 'Đang mở', CLOSED: 'Đã đóng' }[String(value ?? '').toUpperCase()] || String(value ?? '—'));
const sortedByDate = values => [...asArray(values)].sort((a, b) => String(b.session_date || b.test_date || b.due_date || b.posted_at || '').localeCompare(String(a.session_date || a.test_date || a.due_date || a.posted_at || '')));

function statusBadge(value) {
  const raw = String(value || '').toUpperCase();
  const tone = ['PRESENT', 'COMPLETED', 'PUBLISHED'].includes(raw) ? 'is-good' : ['ABSENT', 'LATE'].includes(raw) ? 'is-attention' : '';
  return `<span class="parent-status ${tone}">${escapeHtml(statusName(value))}</span>`;
}

function empty(message) {
  return `<div class="parent-empty"><span aria-hidden="true">◎</span><p>${escapeHtml(message)}</p></div>`;
}

function sessionCard(session) {
  return `<article class="parent-row"><div class="parent-row-date"><b>${escapeHtml(formatDate(session.session_date))}</b><span>${escapeHtml(formatTime(session.start_time))}–${escapeHtml(formatTime(session.end_time))}</span></div><div class="parent-row-main"><strong>${escapeHtml(session.class_name || session.course_name || 'Buổi học')}</strong><span>${escapeHtml(session.class_code || '')}${session.teacher_name ? ` · ${escapeHtml(session.teacher_name)}` : ''}${session.room ? ` · Phòng ${escapeHtml(session.room)}` : ''}</span></div>${statusBadge(session.status)}</article>`;
}

function attendanceCard(item) {
  return `<article class="parent-row"><div class="parent-row-date"><b>${escapeHtml(formatDate(item.session_date))}</b><span>${escapeHtml(item.class_name || item.class_code || 'Lớp học')}</span></div><div class="parent-row-main">${item.homework_status ? `<span>Bài tập: ${escapeHtml(statusName(item.homework_status))}</span>` : '<span>Điểm danh</span>'}</div>${statusBadge(item.status)}</article>`;
}

function renderPanel(tab, data, today) {
  const sessions = sortedByDate(data.sessions);
  const futureSessions = sessions.filter(item => String(item.session_date || '') >= today && item.status !== 'CANCELLED').reverse().slice(0, 4);
  const attendance = sortedByDate(data.attendance);
  const evaluations = sortedByDate(data.evaluations);
  const tests = sortedByDate(data.tests);
  const homework = sortedByDate(data.homework);
  const submissions = sortedByDate(data.submissions);
  const posts = sortedByDate(data.class_posts);
  const absenceRequests = sortedByDate(data.absence_requests);
  if (tab === 'absence') {
    const activeClasses = asArray(data.classes).filter(item => item.enrollment_status === 'ENROLLED');
    const options = activeClasses.map(item => `<option value="${Number(item.id)}">${escapeHtml(item.name || item.code || 'Lớp học')}${item.course_name ? ` · ${escapeHtml(item.course_name)}` : ''}</option>`).join('');
    const requests = absenceRequests.length ? `<div class="parent-absence-list">${absenceRequests.map(item => `<article class="parent-absence-item"><div><strong>${escapeHtml(item.class_name || 'Lớp học')}</strong><small>${escapeHtml(formatDate(item.from_date))}${item.to_date && item.to_date !== item.from_date ? ` – ${escapeHtml(formatDate(item.to_date))}` : ''}</small><p>${escapeHtml(item.reason || '')}</p></div>${statusBadge(item.status)}</article>`).join('')}</div>` : empty('Chưa có yêu cầu xin nghỉ cho hồ sơ này.');
    return `<section class="parent-section"><div class="parent-section-head"><div><p class="parent-kicker">Hỗ trợ học viên</p><h2>Xin nghỉ</h2></div></div><p class="parent-absence-help">Gửi yêu cầu cho trung tâm. Trạng thái xử lý sẽ hiển thị trong danh sách bên dưới.</p>${activeClasses.length ? `<form class="parent-absence-form" data-parent-absence-form aria-busy="false"><label>Lớp học<select name="class_id" required>${options}</select></label><div class="parent-absence-dates"><label>Từ ngày<input name="from_date" type="date" required></label><label>Đến ngày<input name="to_date" type="date" required></label></div><label>Lý do xin nghỉ<textarea name="reason" rows="3" maxlength="2000" required></textarea></label><p class="parent-absence-feedback" data-parent-absence-feedback role="status" aria-live="polite"></p><button class="primary" type="submit" data-parent-absence-submit>Gửi yêu cầu xin nghỉ</button></form>` : `<div class="parent-empty"><span aria-hidden="true">◎</span><p>Học viên chưa có lớp đang ghi danh để gửi yêu cầu xin nghỉ.</p></div>`}<section class="parent-panel parent-panel-spaced"><div class="parent-section-head"><h3>Yêu cầu đã gửi</h3><span>${absenceRequests.length}</span></div>${requests}</section></section>`;
  }
  if (tab === 'schedule') {
    return `<section class="parent-section"><div class="parent-section-head"><div><p class="parent-kicker">Lịch học</p><h2>Các buổi học</h2></div><span>${sessions.length} buổi gần đây</span></div>${sessions.length ? `<div class="parent-list">${[...sessions].reverse().map(sessionCard).join('')}</div>` : empty('Chưa có lịch học được ghi nhận cho học viên này.')}</section>`;
  }
  if (tab === 'progress') {
    return `<section class="parent-section"><div class="parent-section-head"><div><p class="parent-kicker">Theo dõi học tập</p><h2>Điểm danh và kết quả</h2></div></div><div class="parent-progress-grid"><article class="parent-panel"><h3>Điểm danh gần đây</h3>${attendance.length ? `<div class="parent-list">${attendance.slice(0, 8).map(attendanceCard).join('')}</div>` : empty('Chưa có dữ liệu điểm danh.')}</article><article class="parent-panel"><h3>Nhận xét buổi học</h3>${evaluations.length ? `<div class="parent-result-list">${evaluations.slice(0, 8).map(item => `<article><div><b>${escapeHtml(item.class_name || item.class_code || 'Lớp học')}</b><small>${escapeHtml(formatDate(item.session_date))}</small></div><strong>${item.score == null ? '—' : escapeHtml(item.score)}</strong><p>${escapeHtml(item.note || 'Chưa có nhận xét.')}</p></article>`).join('')}</div>` : empty('Chưa có nhận xét được công bố.')}</article></div><article class="parent-panel parent-panel-spaced"><h3>Bài kiểm tra</h3>${tests.length ? `<div class="parent-list">${tests.map(item => `<article class="parent-row"><div class="parent-row-date"><b>${escapeHtml(formatDate(item.test_date))}</b><span>${escapeHtml(item.class_name || item.class_code || '')}</span></div><div class="parent-row-main"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.note || '')}</span></div><span class="parent-score">${item.score == null ? '—' : escapeHtml(item.score)}${item.max_score == null ? '' : ` / ${escapeHtml(item.max_score)}`}</span></article>`).join('')}</div>` : empty('Chưa có kết quả bài kiểm tra.')}</article><article class="parent-panel parent-panel-spaced"><h3>Bài tập</h3>${homework.length ? `<div class="parent-list">${homework.map(item => `<article class="parent-row"><div class="parent-row-date"><b>Hạn ${escapeHtml(formatDate(item.due_date))}</b><span>${escapeHtml(item.class_name || item.class_code || '')}</span></div><div class="parent-row-main"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.description || '')}</span></div>${statusBadge(item.status)}</article>`).join('')}</div>` : empty('Chưa có bài tập được giao.')}</article><article class="parent-panel parent-panel-spaced"><h3>Bài nộp của học viên</h3>${submissions.length ? `<div class="parent-list">${submissions.map(item => `<article class="parent-row"><div class="parent-row-date"><b>${escapeHtml(formatDate(item.session_date))}</b><span>${escapeHtml(item.class_name || item.class_code || '')}</span></div><div class="parent-row-main"><strong>${item.session_number == null ? 'Bài tập buổi học' : `Bài tập buổi ${escapeHtml(item.session_number)}`}</strong><span>${item.submitted_at ? 'Đã ghi nhận bài nộp' : 'Chưa ghi nhận thời điểm nộp'}</span></div><span class="parent-score">${item.score == null ? 'Chưa chấm' : `Điểm ${escapeHtml(item.score)}`}</span></article>`).join('')}</div>` : empty('Chưa có bài nộp được ghi nhận.')}</article></section>`;
  }
  if (tab === 'updates') {
    return `<section class="parent-section"><div class="parent-section-head"><div><p class="parent-kicker">Tin từ lớp học</p><h2>Thông báo lớp</h2></div></div>${posts.length ? `<div class="parent-post-list">${posts.map(post => `<article class="parent-post"><div><strong>${escapeHtml(post.class_name || post.class_code || 'Lớp học')}</strong><time>${escapeHtml(formatDate(post.posted_at))}</time></div><p>${escapeHtml(post.content)}</p></article>`).join('')}</div>` : empty('Chưa có thông báo lớp được đăng.')}</section>`;
  }
  const presentCount = attendance.filter(item => item.status === 'PRESENT').length;
  const absentCount = attendance.filter(item => ['ABSENT', 'LATE'].includes(item.status)).length;
  return `<section class="parent-welcome"><div><p class="parent-kicker">Tổng quan học tập</p><h2>Chào ${escapeHtml(data.student?.full_name || 'gia đình')}</h2><p>Theo dõi lịch học, điểm danh và kết quả học tập của học viên.</p></div><span class="parent-student-code">${escapeHtml(data.student?.student_code || '')}</span></section><section class="parent-metrics" aria-label="Tóm tắt học tập"><article><span>Lớp đang theo học</span><strong>${asArray(data.classes).filter(item => !['COMPLETED', 'CANCELLED'].includes(item.status)).length}</strong></article><article><span>Buổi đã điểm danh</span><strong>${attendance.length}</strong></article><article><span>Có mặt</span><strong>${presentCount}</strong></article><article><span>Cần theo dõi</span><strong>${absentCount}</strong></article></section><div class="parent-dashboard-grid"><section class="parent-panel"><div class="parent-section-head"><h3>Lịch học sắp tới</h3><button type="button" class="parent-inline-link" data-parent-tab="schedule">Xem lịch</button></div>${futureSessions.length ? `<div class="parent-list">${futureSessions.map(sessionCard).join('')}</div>` : empty('Chưa có buổi học sắp tới trong lịch.')}</section><section class="parent-panel"><div class="parent-section-head"><h3>Lớp học</h3></div>${asArray(data.classes).length ? `<div class="parent-class-list">${asArray(data.classes).map(item => `<article><span aria-hidden="true">${escapeHtml((item.name || 'L').slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(item.name || item.code)}</strong><small>${escapeHtml(item.course_name || item.code || '')}</small></div>${statusBadge(item.status)}</article>`).join('')}</div>` : empty('Học viên chưa được xếp vào lớp.')}</section></div><section class="parent-panel parent-panel-spaced"><div class="parent-section-head"><h3>Cập nhật từ lớp</h3><button type="button" class="parent-inline-link" data-parent-tab="updates">Xem thông báo</button></div>${posts.length ? `<div class="parent-latest-post"><strong>${escapeHtml(posts[0].class_name || 'Lớp học')} · ${escapeHtml(formatDate(posts[0].posted_at))}</strong><p>${escapeHtml(posts[0].content)}</p></div>` : empty('Chưa có thông báo lớp được đăng.')}</section>`;
}

function renderShell(root, brand, user) {
  const logo = String(brand?.logo_data || '');
  const hotline = String(brand?.hotline || '').trim();
  const phone = hotline.replace(/[^\d+]/g, '');
  root.innerHTML = `<div class="parent-app-shell"><header class="parent-app-header"><a class="parent-brand" href="/" aria-label="Trang chủ ${escapeHtml(brand?.name || 'Center EDU')}">${logo ? `<img src="${escapeHtml(logo)}" alt="">` : '<span class="parent-brand-mark" aria-hidden="true">E</span>'}<span>${escapeHtml(brand?.name || 'Center EDU')}</span></a><div class="parent-account"><span>Xin chào, <b>${escapeHtml(user?.full_name || 'Phụ huynh')}</b></span><button type="button" data-parent-logout>Đăng xuất</button></div></header><main class="parent-app-main"><section class="parent-page-title"><div><p class="parent-kicker">Cổng gia đình</p><h1>Thông tin học tập</h1></div>${hotline ? `<a class="parent-contact" href="tel:${escapeHtml(phone)}">Liên hệ trung tâm <b>${escapeHtml(hotline)}</b></a>` : ''}</section><section class="parent-child-control" aria-label="Chọn học viên"><label for="parent-child-select">Hồ sơ học viên</label><div><select id="parent-child-select" aria-label="Chọn hồ sơ học viên"></select><span class="parent-child-caption">Chỉ hiển thị hồ sơ được liên kết với tài khoản này.</span></div></section><nav class="parent-tabs" aria-label="Mục phụ huynh" role="tablist"><button type="button" role="tab" data-parent-tab="home">Tổng quan</button><button type="button" role="tab" data-parent-tab="schedule">Lịch học</button><button type="button" role="tab" data-parent-tab="progress">Kết quả học tập</button><button type="button" role="tab" data-parent-tab="updates">Thông báo lớp</button><button type="button" role="tab" data-parent-tab="absence">Xin nghỉ</button></nav><div class="parent-portal-content" aria-live="polite" aria-busy="true"></div><footer class="parent-footer">${escapeHtml(brand?.website || '')}${hotline ? ` · Hotline: ${escapeHtml(hotline)}` : ''}</footer></main></div>`;
}

async function mount(root, { api, user, brand, logout }) {
  renderShell(root, brand || {}, user || {});
  const content = root.querySelector('.parent-portal-content');
  let children = [];
  let activeId = '';
  let dashboard = null;
  let activeTab = 'home';
  let loadToken = 0;
  let errorText = '';
  let isLoading = false;
  let isSubmittingAbsence = false;
  let absenceDraft = { class_id: '', from_date: '', to_date: '', reason: '' };
  let absenceFeedback = '';
  let absenceFeedbackError = false;
  root.querySelector('[data-parent-logout]')?.addEventListener('click', () => logout?.());

  const paint = () => {
    const select = root.querySelector('#parent-child-select');
    select.innerHTML = children.map(child => `<option value="${Number(child.id)}">${escapeHtml(child.full_name || child.student_code || `Học viên ${child.id}`)}</option>`).join('');
    select.value = String(activeId || '');
    select.disabled = children.length < 2;
    root.querySelectorAll('[data-parent-tab][role="tab"]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.parentTab === activeTab)));
    if (errorText) {
      content.setAttribute('aria-busy', 'false');
      content.innerHTML = `<section class="parent-load-state" role="alert"><h2>Chưa tải được dữ liệu</h2><p>${escapeHtml(errorText)}</p><button class="primary" type="button" data-parent-retry>Thử lại</button></section>`;
      content.querySelector('[data-parent-retry]')?.addEventListener('click', load);
      return;
    }
    if (!children.length && isLoading) {
      content.setAttribute('aria-busy', 'true');
      content.innerHTML = '<section class="parent-load-state" role="status"><span class="parent-spinner" aria-hidden="true"></span><p>Đang tải hồ sơ học viên…</p></section>';
      return;
    }
    if (!children.length) {
      content.setAttribute('aria-busy', 'false');
      content.innerHTML = `<section class="parent-load-state"><h2>Chưa có hồ sơ học viên</h2><p>Tài khoản chưa được liên kết với hồ sơ học viên. Vui lòng liên hệ trung tâm để được hỗ trợ.</p></section>`;
      return;
    }
    if (!dashboard) {
      content.setAttribute('aria-busy', 'true');
      content.innerHTML = '<section class="parent-load-state" role="status"><span class="parent-spinner" aria-hidden="true"></span><p>Đang tải thông tin học tập…</p></section>';
      return;
    }
    content.setAttribute('aria-busy', 'false');
    content.innerHTML = renderPanel(activeTab, dashboard, globalThis.CenterEdu.helpers.centerTodayISO());
    content.querySelectorAll('[data-parent-tab]:not([role="tab"])').forEach(button => button.addEventListener('click', () => { activeTab = button.dataset.parentTab; paint(); }));
    const absenceForm = content.querySelector('[data-parent-absence-form]');
    if (absenceForm) {
      for (const [name, value] of Object.entries(absenceDraft)) {
        const field = absenceForm.elements.namedItem(name);
        if (field && value) field.value = value;
      }
      const feedback = content.querySelector('[data-parent-absence-feedback]');
      if (feedback) {
        feedback.textContent = absenceFeedback;
        if (absenceFeedbackError) feedback.setAttribute('role', 'alert');
      }
      const submit = content.querySelector('[data-parent-absence-submit]');
      if (submit && isSubmittingAbsence) {
        submit.disabled = true;
        submit.innerHTML = '<span class="parent-spinner" aria-hidden="true"></span> Đang gửi…';
        absenceForm.setAttribute('aria-busy', 'true');
      }
      absenceForm.addEventListener('input', () => {
        absenceDraft = Object.fromEntries(new FormData(absenceForm));
      });
      absenceForm.addEventListener('submit', async event => {
        event.preventDefault();
        absenceDraft = Object.fromEntries(new FormData(absenceForm));
        absenceFeedback = '';
        absenceFeedbackError = false;
        isSubmittingAbsence = true;
        paint();
        try {
          await api(`/api/parent/children/${encodeURIComponent(activeId)}/absence-requests`, { method: 'POST', body: absenceDraft });
          absenceDraft = { class_id: '', from_date: '', to_date: '', reason: '' };
          absenceFeedback = 'Đã gửi yêu cầu xin nghỉ. Trung tâm sẽ cập nhật trạng thái tại đây.';
          isSubmittingAbsence = false;
          await load();
        } catch (error) {
          isSubmittingAbsence = false;
          absenceFeedback = String(error?.message || 'Không gửi được yêu cầu. Hãy thử lại.');
          absenceFeedbackError = true;
          paint();
        }
      });
    }
  };

  async function load() {
    const token = ++loadToken;
    errorText = '';
    isLoading = true;
    dashboard = null;
    paint();
    try {
      if (!children.length) {
        const response = await api('/api/parent/children');
        if (token !== loadToken) return;
        children = asArray(response?.data);
        if (children.length) activeId = String(children.find(child => String(child.id) === activeId)?.id || children[0].id);
      }
      if (!children.length) { isLoading = false; paint(); return; }
      const response = await api(`/api/parent/children/${encodeURIComponent(activeId)}/dashboard`);
      if (token !== loadToken) return;
      dashboard = response?.data || null;
      if (!dashboard?.student) throw new Error('Dữ liệu học viên không hợp lệ.');
      isLoading = false;
      paint();
    } catch (error) {
      if (token !== loadToken) return;
      isLoading = false;
      errorText = String(error?.message || 'Không thể kết nối với trung tâm.');
      paint();
    }
  }

  root.querySelector('#parent-child-select')?.addEventListener('change', event => {
    activeId = String(event.currentTarget.value || '');
    absenceDraft = { class_id: '', from_date: '', to_date: '', reason: '' };
    absenceFeedback = '';
    absenceFeedbackError = false;
    load();
  });
  root.querySelectorAll('[data-parent-tab][role="tab"]').forEach(button => button.addEventListener('click', () => { activeTab = button.dataset.parentTab; paint(); }));
  await load();
}

export function register(centerEdu = globalThis.CenterEdu) {
  centerEdu.parentPortal = { mount };
  return centerEdu.parentPortal;
}

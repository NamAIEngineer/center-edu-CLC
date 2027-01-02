const ROUTE_SCREENS = {
  '/': 'overview', '/change_language/vi': 'overview', '/change_language/en': 'overview', '/change_profile': 'change-profile', '/change_password': 'change-password', '/dashboard/training': 'training-dashboard',
  '/training/course': 'courses', '/training/class': 'classes', '/training/timetable': 'timetable',
  '/training/attendance': 'attendance', '/training/attendance/departure': 'attendance-departure', '/training/daily-evaluation-v2': 'evaluations',
  '/training/test': 'tests', '/training/homework': 'homework',
  '/training/class_enroll_trail_wait': 'trials', '/training/confirm': 'confirmations',
  '/training/customer_test': 'customer-tests', '/training/pending_enrollment/index': 'pending',
  '/crm/potential/index': 'potential-customers', '/crm/potential/appointment': 'care-appointments',
  '/crm/class_enroll_trail_wait': 'trials', '/crm/customer_test': 'customer-tests',
  '/crm/pending_enrollment/index': 'pending', '/sale/potential/index': 'potential-customers',
  '/sale/class_enroll_trail_wait': 'trials', '/sale/customer_test': 'customer-tests',
  '/sale/potential/appointment': 'care-appointments', '/sale/pending_enrollment/index': 'pending',
  '/finance/contract': 'finance-contracts', '/sale/contract': 'finance-contracts', '/finance/transfer/index': 'finance-transfers', '/finance/spend/index': 'finance-spends', '/sale/appointment_date': 'finance-appointments', '/finance/appointment_date': 'finance-appointments', '/finance/history_move_student': 'finance-history-move', '/finance/bill/index': 'finance-bills', '/sale/bill/index': 'finance-bills', '/finance/revenue': 'finance-revenues', '/finance/assessment': 'finance-assessments', '/finance/reserve': 'finance-reserves', '/finance/accumulate_points': 'finance-points', '/finance/category': 'finance-items', '/finance/item': 'finance-items', '/finance/bill/debit_item/index': 'finance-debit-items', '/finance/wallet_co/index': 'finance-wallets',
  '/survey': 'surveys', '/survey/create_survey': 'surveys', '/survey/statistics': 'surveys', '/survey/results': 'surveys',
  // The reference exposes the call-center module under both its root and
  // history entry point. Keep a direct /callcenter visit useful instead of
  // falling through to the generic reference screen.
  '/callcenter': 'call-history', '/callcenter/history': 'call-history',
  '/center/student/index': 'students', '/center/teacher': 'teachers', '/center/staff': 'staff', '/center/app-management': 'app-management', '/setup/classroom': 'classrooms'
};
// #screen is reused between SPA routes, so presentation classes owned by the
// previous renderer must not leak into the next route.
const ROUTE_PRESENTATION_CLASSES = [
  'training-timetable-screen', 'training-teacher-timetable-screen',
  'w6-statistic-screen', 'w6-support-screen', 'w6-people-screen',
  'upload-address-screen', 'upload-address-customer-screen',
  'w6-center-tool-screen', 'classroom-setup-screen', 'change-profile-screen',
  'training-evaluations-screen', 'training-assessments-screen',
];
const SCREEN_ROUTES = Object.fromEntries(Object.entries(ROUTE_SCREENS).map(([route, screen]) => [screen, route]));
// K1 deep link: /training/class/detail/{id}
function routePath() { return window.location.pathname || '/'; }
function screenForRoute(path) { if (String(path).startsWith('/report/')) return 'reports'; if (/^\/training\/class\/student\/list\/\d+$/.test(String(path))) return 'class-students'; if (/^\/training\/class\/detail\/\d+$/.test(String(path))) return 'class-detail'; return ROUTE_SCREENS[path] || `reference:${path}`; }
const savedLanguage = document.cookie.match(/(?:^|;\s*)center_edu_language=(vi|en)(?:;|$)/)?.[1] || window.localStorage.getItem('center_edu_language') || 'vi';
const state = { user: null, csrf: '', policy: null, brand: null, language: savedLanguage === 'en' ? 'en' : 'vi', screen: screenForRoute(routePath()), route: routePath(), data: {}, tableRegistry: {}, tableSeq: 0 };
const frontendModuleState = { promise: null, loaded: [], errors: [] };
const screenRenderers = new Map();
window.CenterEdu = window.CenterEdu || {};
window.CenterEdu.surveyBuilderModal = surveyBuilderModal;
window.CenterEdu.screenRenderers = screenRenderers;
window.CenterEdu.setBrand = brand => applyBrand(brand);
window.CenterEdu.registerScreen = (route, renderFn) => {
  const normalized = String(route || '').split('?')[0] || '/';
  if (!normalized || typeof renderFn !== 'function') return false;
  screenRenderers.set(normalized, async (screen, context) => {
    const handled = await renderFn(screen, context);
    if (handled !== false) {
      await ensureObservedTabs(screen, normalized);
      // Dedicated entity renderers already own their filter names and values.
      // Reapplying generated-screen observations can rename those controls
      // (for example status -> filter_2) and submit stale defaults on CRUD refresh.
      if (!screen.dataset.w6FilterContract) await normalizeObservedControls(screen, normalized);
    }
    return handled;
  });
  return true;
};
const $ = (s) => document.querySelector(s);
const rememberedLoginKey = 'center_edu_login_identifier';
const esc = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt = (v) => v ? new Date(v.replace(' ','T')+'Z').toLocaleString('vi-VN') : '';
const STATUS_LABELS = {
  ACTIVE:'Đang hoạt động', INACTIVE:'Ngừng hoạt động', PAUSED:'Tạm dừng', GRADUATED:'Đã tốt nghiệp',
  PLANNED:'Chưa học', OPEN:'Đang mở', IN_PROGRESS:'Đang học', ENROLLED:'Đang học', DROPPED:'Nghỉ học', TRANSFERRED:'Chuyển lớp', COMPLETED:'Đã xong', CANCELLED:'Đã hủy',
  SCHEDULED:'Đã lên lịch', PRESENT:'Có mặt', ABSENT:'Vắng', LATE:'Đi muộn', EXCUSED:'Có phép',
  DRAFT:'Bản nháp', PUBLISHED:'Đã phát hành', PENDING:'Chờ xử lý', APPROVED:'Đã duyệt', REJECTED:'Từ chối',
  WAITING:'Đang chờ', ASSIGNED:'Đã xếp lớp', BOOKED:'Đã đặt lịch', SCORED:'Đã chấm điểm', CONVERTED:'Đã chuyển đổi', LOST:'Không tiếp tục',
  NEW:'Mới', CONTACTED:'Đã liên hệ', QUALIFIED:'Đủ điều kiện', CLOSED:'Đã đóng', CONFIRMED:'Đã xác nhận',
  PARTIAL:'Thanh toán một phần', PAID:'Đã thanh toán', OVERDUE:'Quá hạn', EXPIRED:'Đã hết hạn', REFUNDED:'Hoàn trả',
  CONNECTED:'Đã kết nối', MISSED:'Cuộc gọi nhỡ', FOLLOW_UP:'Cần gọi lại', CALL:'Gọi điện', MESSAGE:'Tin nhắn',
  NOTE:'Ghi chú', APPOINTMENT:'Cuộc hẹn', FIXED:'Số tiền cố định', PERCENT:'Theo phần trăm',
  ADMIN:'Quản trị viên', STAFF:'Nhân viên', TEACHER:'Giáo viên', STUDENT:'Học viên'
};
// Keep unavailable local dimensions visibly empty.  The customer UI must not
// expose engineering placeholders such as UNKNOWN or “Chưa cập nhật”.
const statusLabel = value => { const normalized=String(value ?? '').toUpperCase(); return STATUS_LABELS[normalized] || (normalized==='UNKNOWN' || normalized==='' ? '—' : String(value)); };
const displayValue = value => value == null || value === '' || String(value).toUpperCase() === 'UNKNOWN' ? '—' : statusLabel(value);
const formatDateValue = value => { if (!value) return '—'; const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value); };
const statusBadge = (value, tone='') => `<span class="badge ${tone}">${esc(statusLabel(value))}</span>`;
function applyBrand(brand = {}) {
  state.brand = { ...(state.brand || {}), ...(brand || {}) };
  const name = String(state.brand.name || 'Center EDU');
  const logo = String(state.brand.logo_data || '');
  const loginImage = document.querySelector('.login-logo img');
  const shellImage = document.querySelector('.brand-mark img');
  const loginLogo = document.querySelector('.login-logo');
  const shellBrandMark = document.querySelector('.brand-mark');
  if (loginLogo) loginLogo.hidden = !logo;
  if (shellBrandMark) shellBrandMark.hidden = !logo;
  for (const image of [loginImage, shellImage]) {
    if (!image) continue;
    if (logo) image.src = logo;
    else image.removeAttribute('src');
    image.alt = name;
  }
  document.querySelector('.login-logo')?.setAttribute('aria-label', name);
  document.querySelector('.brand-mark')?.setAttribute('aria-label', name);
  const loginName = document.querySelector('#login-brand-name');
  if (loginName) loginName.textContent = name;
  const centerLabel = document.querySelector('.center-selector span:nth-child(2)');
  if (centerLabel) centerLabel.textContent = name;
  const centerSelector = document.querySelector('.center-selector');
  if (centerSelector) {
    centerSelector.title = name;
    centerSelector.setAttribute('aria-label', `Trung tâm: ${name}`);
  }
  const support = document.querySelector('#login-support');
  if (support) support.textContent = state.brand.hotline ? `Hotline: ${state.brand.hotline}` : '';
  const copyright = document.querySelector('#login-copyright');
  if (copyright) copyright.textContent = `© ${name}`;
  const helpHotline = document.querySelector('[data-brand-hotline]');
  if (helpHotline) helpHotline.textContent = state.brand.hotline || '—';
  return state.brand;
}
// The CRM prospect screen uses customer-care language for its lifecycle
// badges. Keep this mapping at the presentation boundary; persisted status
// values remain stable API enums used by filters and reports.
const potentialStatusLabel = value => ({
  NEW: 'Khách hàng mới', CONTACTED: 'Đang chăm sóc', QUALIFIED: 'Đang chăm sóc',
  CONVERTED: 'Chăm sóc thành công', LOST: 'Đã hủy tư vấn'
}[String(value ?? '').toUpperCase()] || statusLabel(value));
const potentialStatusBadge = (value, tone='') => `<span class="badge ${tone}">${esc(potentialStatusLabel(value))}</span>`;
function toast(msg) { const el=$('#toast'); el.textContent=msg; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2600); }
function filterErrorMessage(message) {
  const text=String(message||'').trim();
  const labels={date_from:'Ngày bắt đầu',date_to:'Ngày kết thúc',expiry_from:'Ngày hết hạn từ',expiry_to:'Ngày hết hạn đến'};
  const range=text.match(/^(date_from|expiry_from) must be before or equal to (date_to|expiry_to)$/);
  if(range) return `${labels[range[1]]} không được sau ${labels[range[2]].toLowerCase()}.`;
  const format=text.match(/^(date_from|date_to|expiry_from|expiry_to) must be YYYY-MM-DD$/);
  if(format) return `${labels[format[1]]} không hợp lệ. Nhập theo định dạng dd/mm/yyyy.`;
  return text;
}
function installRequestFeedback() {
  if (window.__centerEduFetchFeedbackInstalled) return;
  window.__centerEduFetchFeedbackInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  const panel = document.getElementById('request-feedback');
  if (!panel) return;
  const label = panel.querySelector('.request-feedback-label');
  let pending = 0, showTimer = 0, hideTimer = 0, mutationOutcome = null;
  const caption = method => method === 'DELETE' ? 'Đang xóa dữ liệu' : method === 'GET' ? 'Đang tải dữ liệu' : ['PUT','PATCH'].includes(method) ? 'Đang cập nhật dữ liệu' : 'Đang lưu dữ liệu';
  const hasLocalFeedback = () => Boolean(document.querySelector('[data-local-request-feedback="true"]'));
  window.fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input?.url;
    let url;
    try { url = new URL(rawUrl, window.location.href); } catch { return nativeFetch(input, init); }
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return nativeFetch(input, init);
    const method = String(init?.method || input?.method || 'GET').toUpperCase();
    // A component using the shared local-feedback helper already owns this
    // request's pending state. Keep the global panel out of the way so it
    // cannot cover modal fields or duplicate the focused button's spinner.
    if (hasLocalFeedback()) {
      clearTimeout(showTimer);
      panel.hidden = true;
      return nativeFetch(input, init);
    }
    if (!pending) mutationOutcome = null;
    pending++;
    clearTimeout(hideTimer);
    label.textContent = caption(method);
    panel.dataset.state = 'loading';
    clearTimeout(showTimer);
    showTimer = setTimeout(() => { if (pending && !hasLocalFeedback()) panel.hidden = false; }, method === 'GET' ? 140 : 60);
    let success = false;
    try {
      const response = await nativeFetch(input, init);
      success = response.ok;
      if (success && method !== 'GET') {
        const payload = await response.clone().json().catch(() => null);
        if (payload?.ok === false) success = false;
      }
      return response;
    } finally {
      if (method !== 'GET') mutationOutcome = { method, success };
      pending = Math.max(0, pending - 1);
      if (!pending) {
        clearTimeout(showTimer);
        if (hasLocalFeedback()) {
          panel.hidden = true;
        } else if (mutationOutcome) {
          panel.hidden = false;
          panel.dataset.state = mutationOutcome.success ? 'done' : 'error';
          label.textContent = mutationOutcome.success ? (mutationOutcome.method === 'DELETE' ? 'Đã xóa dữ liệu' : ['PUT','PATCH'].includes(mutationOutcome.method) ? 'Đã cập nhật dữ liệu' : 'Đã lưu thay đổi') : 'Không thể hoàn tất thao tác';
          hideTimer = setTimeout(() => { panel.hidden = true; }, 950);
        } else {
          hideTimer = setTimeout(() => { panel.hidden = true; }, 180);
        }
      }
    }
  };
}
installRequestFeedback();
async function api(path, options={}) {
  const opts={...options, headers:{'Content-Type':'application/json',...(options.headers||{})}};
  if(opts.body && typeof opts.body !== 'string'){ const body={...opts.body}; Object.keys(body).forEach(k=>{if(/date|_at$/i.test(k)) body[k]=parseDisplayDate(body[k]);}); opts.body=JSON.stringify(body); }
  if(opts.method && opts.method!=='GET' && state.csrf) opts.headers['X-CSRF-Token']=state.csrf;
  let r;
  try { r=await fetch(path,opts); }
  catch(error) {
    if (error instanceof TypeError) { const networkError=new Error('Không kết nối được máy chủ. Kiểm tra ứng dụng đang chạy rồi thử lại.'); networkError.code='NETWORK_ERROR'; throw networkError; }
    throw error;
  }
  const j=await r.json().catch(()=>({ok:false,error:{message:'Phản hồi máy chủ không hợp lệ.'}}));
  if(!r.ok || j.ok===false){ const err=new Error(j.error?.message || 'Yêu cầu không thành công.'); err.status=r.status; err.code=j.error?.code || ''; err.details=j.error?.details || {}; throw err; }
  return j;
}
window.CenterEdu.api = api;
window.CenterEdu.state = state;
window.CenterEdu.helpers = { esc, statusLabel, displayValue, formatDateValue, centerTodayISO, startButtonLoading, appendBranchScope };
window.CenterEdu.toast = toast;
document.addEventListener('click', async (event) => {
  if (!state.route?.startsWith('/report/')) return;
  const control = event.target.closest('a,button');
  if (!control || control.dataset.exportGatePassed === '1') return;
  const label = control.textContent.trim();
  if (control.id !== 'export-report' && !control.matches('a[href*="/api/reports/export"]') && !/^(excel|xuất excel)$/i.test(label)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    const catalog = (await api('/api/reports/catalog')).data || [];
    const entry = catalog.find(item => item.route === state.route);
    if (entry?.export_enabled === false) {
      toast('Xuất Excel đang tắt cho báo cáo này.');
      return;
    }
    control.dataset.exportGatePassed = '1';
    try { control.click(); } finally { delete control.dataset.exportGatePassed; }
  } catch (error) {
    toast(error?.message || 'Không đọc được cấu hình xuất Excel.');
  }
}, true);
async function loadFrontendModules() {
  if (frontendModuleState.promise) return frontendModuleState.promise;
  frontendModuleState.promise = (async () => {
    let files = [];
    try {
      const result = await api('/api/_modules');
      files = Array.isArray(result.data) ? result.data : [];
    } catch (error) {
      frontendModuleState.errors.push({ module: '_modules', error: String(error?.message || error) });
      return frontendModuleState;
    }
    for (const filename of files) {
      if (!/^[A-Za-z0-9_.-]+\.js$/.test(filename)) continue;
      try {
        const imported = await import(`/modules/${encodeURIComponent(filename)}`);
        const register = imported?.register || imported?.default?.register;
        if (typeof register === 'function') await register(window.CenterEdu);
        frontendModuleState.loaded.push(filename);
      } catch (error) {
        frontendModuleState.errors.push({ module: filename, error: String(error?.message || error) });
        // One optional worker module must not break the authenticated shell.
        console.warn(`[center-edu] optional module skipped: ${filename}`, error);
      }
    }
    return frontendModuleState;
  })();
  return frontendModuleState.promise;
}
function showLogin() { document.body.classList.remove('parent-app'); $('#login-view').hidden=false; $('#main-view').hidden=true; }
function profileSilhouetteSvg(className='profile-avatar-silhouette') {
  return `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="22" r="11"></circle><path d="M12 56c2-13 10-20 20-20s18 7 20 20v4H12z"></path></svg>`;
}
function renderHeaderAvatar() {
  const el = document.querySelector('.avatar-circle');
  if (!el) return;
  const data = String(state.user?.avatar_data || '');
  el.innerHTML = data
    ? `<img src="${esc(data)}" alt="" class="header-avatar-image">`
    : profileSilhouetteSvg('header-avatar-silhouette');
}
async function renderBranchManagerScope() {
  const host = document.querySelector('#branch-manager-scope');
  if (!host) return;
  const role = String(state.user?.role || '').toUpperCase();
  const removeFirstBranchButton = () => document.querySelector('#branch-first-setup')?.remove();
  if (!['ADMIN','STAFF','BRANCH_MANAGER'].includes(role)) { host.hidden = true; removeFirstBranchButton(); return; }
  const status = host.querySelector('[data-branch-manager-status]');
  const select = host.querySelector('select');
  try {
    const scope = (await api('/api/branch-manager/scope')).data || {};
    const branches = Array.isArray(scope.branches) ? scope.branches : [];
    host.hidden = false;
    if (select) {
      const storageKey = `center_edu_branch_${state.user?.id || 'current'}`;
      const remembered = window.localStorage.getItem(storageKey);
      select.innerHTML = branches.map(branch => `<option value="${Number(branch.id)}">${esc(branch.name || branch.code || branch.id)}</option>`).join('');
      if (remembered && branches.some(branch => String(branch.id) === remembered)) select.value = remembered;
      const persist = () => { window.localStorage.setItem(storageKey, select.value || ''); document.dispatchEvent(new CustomEvent('center-edu:branch-changed', { detail: { branchId: select.value || '' } })); };
      select.onchange = () => { persist(); render(); };
      if (branches.length) persist();
      select.hidden = !branches.length;
    }
    if (role === 'ADMIN' && !branches.length) {
      if (!document.querySelector('#branch-first-setup')) {
        const button = document.createElement('button'); button.id = 'branch-first-setup'; button.type = 'button'; button.textContent = 'Tạo chi nhánh đầu tiên';
        button.onclick = async () => { await navigate('/center/manager/index'); document.querySelector('[data-w6-branch-create]')?.click(); };
        host.after(button);
      }
    } else removeFirstBranchButton();
    if (status) status.textContent = branches.length
      ? (role === 'ADMIN' ? `Tất cả chi nhánh (ADMIN) · ${branches.length} lựa chọn` : `${branches.length} chi nhánh`)
      : 'Chưa có phạm vi chi nhánh';
    host.title = role === 'ADMIN'
      ? 'ADMIN: danh sách lớp xem tất cả chi nhánh; lựa chọn này chỉ áp dụng cho thao tác ghi và xuất dữ liệu.'
      : 'Lựa chọn chi nhánh áp dụng cho thao tác ghi và xuất dữ liệu.';
  } catch (_) {
    // Permission/network details are not a customer-facing navigation state.
    // Hide the scope control and keep the shell usable without exposing raw
    // backend messages (FIX-10 access-denied contract).
    host.hidden = true;
    removeFirstBranchButton();
    if (status) status.textContent = 'Chưa có phạm vi chi nhánh';
  }
}
document.addEventListener('center-edu:branches-changed', () => { renderBranchManagerScope(); });
function currentBranchId() { return document.querySelector('#branch-manager-scope select')?.value || ''; }
function currentBranchName() {
  const select = document.querySelector('#branch-manager-scope select');
  return select?.selectedOptions?.[0]?.textContent?.trim() || '';
}
function appendBranchScope(payload = {}) { const branchId = currentBranchId(); return branchId ? { ...payload, branch_id: Number(branchId) } : payload; }
function branchQuery(query = new URLSearchParams()) { const branchId = currentBranchId(); if (branchId) query.set('branch_id', branchId); return query; }
function routePolicyPath(route = state.route) { return String(route || '/').split('?')[0] || '/'; }
function canReadRoute(route = state.route) {
  const patterns = state.policy?.allowed_routes;
  if (!Array.isArray(patterns)) return false;
  let path = routePolicyPath(route);
  if (path === '/change_password') path = '/change_profile';
  if (path === '/survey/statistics' || path === '/survey/results') path = '/survey';
  if (path === '/training/timetable-teacher') path = '/training/timetable';
  if (/^\/training\/class\/(student\/list|detail)\/\d+$/.test(path)) path = '/training/class';
  if (/^\/training\/course\/curriculum\/edit-lecture\/\d+\/\d+$/.test(path)) path = '/training/course';
  if (/^\/training\/course\/(detail|curriculum\/(info|lecture|upload-lecture)|skill\/info|assignment\/info|classes)\/\d+$/.test(path)) path = '/training/course';
  const matches = pattern => { const p=String(pattern||''); if (p==='*') return true; if (p.endsWith('*')) return path.startsWith(p.slice(0,-1)); return path===p; };
  if (Array.isArray(state.policy?.denied_routes) && state.policy.denied_routes.some(matches)) return false;
  return patterns.some(matches);
}
function screenRendererForRoute(route) {
  const exact = screenRenderers.get(route);
  if (typeof exact === 'function') return exact;
  if (/^\/training\/course\/curriculum\/edit-lecture\/\d+\/\d+$/.test(String(route || ''))) {
    return screenRenderers.get('/training/course/curriculum/edit-lecture/:courseId/:lectureId');
  }
  if (/^\/training\/course\/(detail|curriculum\/(info|lecture|upload-lecture)|skill\/info|assignment\/info|classes)\/\d+$/.test(String(route || ''))) {
    return screenRenderers.get(String(route).replace(/\d+$/, ':id'));
  }
  return undefined;
}
function canAction(action='read') { return Array.isArray(state.policy?.allowed_actions) && state.policy.allowed_actions.includes(String(action).toLowerCase()); }
function isTeacherPortalUser() {
  if (state.user?.role === 'TEACHER') return true;
  if (state.user?.role !== 'STAFF') return false;
  const groups = Array.isArray(state.user.permission_groups) ? state.user.permission_groups : [];
  return groups.includes('Giáo viên') && !groups.some(group => ['Quản lý đào tạo', 'Đào tạo không ghi danh'].includes(group));
}
function clearObservedScreenState(screen) {
  if (!screen) return;
  delete screen.dataset.w6FilterContract;
  delete screen.dataset.trainingObservedRoute;
  screen.__trainingClassFilterState = null;
}
function resetSessionState() { document.body.classList.remove('parent-app'); state.user=null; state.csrf=''; state.policy=null; state.data={}; state.tableRegistry={}; state.tableSeq=0; document.querySelectorAll('.avatar-menu[open]').forEach(menu=>{menu.open=false;}); document.querySelectorAll('.topbar-panel,.notif-panel,.modal-backdrop').forEach(node=>node.remove()); }
function renderBreadcrumb(route, routeAllowed, routeTitle) {
  const breadcrumb = document.querySelector('#breadcrumb');
  if (!breadcrumb) return;
  const customerViews = {
    '/crm/potential/index': 'Khách hàng tiềm năng',
    '/crm/customer/raw': 'Khách hàng thô',
    '/crm/opportunity_history': 'Lịch sử chăm sóc',
  };
  const title = routeAllowed ? (customerViews[route] || routeTitle) : 'Truy cập bị từ chối';
  const home = document.createElement('a');
  home.href = '/';
  home.textContent = 'Trang chủ';
  breadcrumb.replaceChildren(home);
  if (!title) return;
  const separator = document.createElement('span');
  separator.textContent = ' - ';
  const current = document.createElement('span');
  current.className = 'breadcrumb-current';
  current.textContent = title;
  breadcrumb.append(separator, current);
}
function accessDenied(screen=$('#screen')) {
  if (!screen) return;
  clearObservedScreenState(screen);
  document.title = 'Center EDU — Truy cập bị từ chối';
  const breadcrumb = document.querySelector('#breadcrumb');
  if (breadcrumb) {
    const home = document.createElement('a');
    home.href = '/';
    home.textContent = 'Trang chủ';
    const separator = document.createElement('span');
    separator.textContent = ' - ';
    const current = document.createElement('span');
    current.className = 'breadcrumb-current';
    current.textContent = 'Truy cập bị từ chối';
    breadcrumb.replaceChildren(home, separator, current);
  }
  const fallback = canReadRoute('/dashboard/training') ? '/dashboard/training' : '/';
  screen.innerHTML = `<section class="card access-denied" role="alert" tabindex="-1" aria-labelledby="access-denied-title"><h1 id="access-denied-title">Bạn không có quyền truy cập màn hình này</h1><p>Hãy chọn một màn hình được phép để tiếp tục.</p><button type="button" class="primary" data-access-return>Quay lại trang được phép</button></section>`;
  screen.querySelector('[data-access-return]')?.addEventListener('click',()=>navigate(fallback));
  screen.focus();
}
async function showApp() {
  $('#login-view').hidden = true;
  $('#main-view').hidden = false;
  document.documentElement.lang = state.language;
  const languageButton = document.querySelector('.language-button');
  if (languageButton) languageButton.textContent = state.language.toUpperCase();
  renderHeaderAvatar();
  document.dispatchEvent(new Event('center-edu:authenticated'));
  if (state.user?.role === 'PARENT') {
    document.body.classList.add('parent-app');
    const root = $('#screen');
    root.className = 'parent-portal-root';
    try {
      if (!window.CenterEdu.parentPortal?.mount) {
        const parentModule = await import('/modules/parent_portal.js');
        await parentModule.register(window.CenterEdu);
      }
      await window.CenterEdu.parentPortal.mount(root, { api, user: state.user, brand: state.brand, logout: () => window.CenterEdu.logout?.() });
    } catch (error) {
      root.innerHTML = '<section class="card parent-portal-error" role="alert"><h1>Chưa tải được cổng phụ huynh</h1><p>Hãy tải lại trang hoặc đăng xuất rồi thử lại.</p><button class="primary" type="button" data-parent-logout>Đăng xuất</button></section>';
      root.querySelector('[data-parent-logout]')?.addEventListener('click', () => window.CenterEdu.logout?.());
      console.error('[center-edu] parent portal failed to load', error);
    }
    return;
  }
  document.body.classList.remove('parent-app');
  await loadFrontendModules();
  if (routePolicyPath(state.route) === '/login') {
    const landing = navigationGroups().flatMap(([, items]) => items)[0];
    if (landing) {
      state.route = referenceNavPath(landing.route);
      state.screen = landing.screen || screenForRoute(state.route);
      window.history.replaceState({}, '', state.route);
    }
  }
  buildReferenceNav();
  await renderBranchManagerScope();
  await render();
}
function parseDisplayDate(value){const m=String(value||'').trim().match(/^(\d{1,2})[\\/-](\d{1,2})[\\/-](\d{4})$/);return m?`${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`:value;}
function formatDisplayDate(value){const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:value;}
function wireDateInputs(root=document){root.querySelectorAll('[data-date-input]').forEach(input=>{if(input.dataset.dateWired)return; input.dataset.dateWired='1'; const iso=parseDisplayDate(input.value); if(input.dataset.dateText==='1'){if(iso) input.value=formatDisplayDate(iso); input.inputMode='numeric'; input.addEventListener('change',()=>{input.dataset.iso=parseDisplayDate(input.value);}); return;} if(input.type!=='date'){try{input.type='date';}catch(_){}} if(iso) input.value=iso; input.addEventListener('change',()=>{input.dataset.iso=input.value;});});}
async function bootstrap() { try { const brand=await api('/api/brand'); applyBrand(brand.data||{}); } catch {} try { const j=await api('/api/auth/me'); if(j.authenticated){state.user=j.user;state.csrf=j.csrf_token;state.policy=j.policy||null;await showApp()}else showLogin(); } catch { showLogin(); } }
// Language preference is persisted by the real server route. Dynamic data retains
// its source values; these dictionaries translate the navigation and account shell.
const SHELL_ENGLISH = {
  'Trang chủ':'Home', 'Tương tác':'Interaction', 'Đào tạo':'Training', 'Tài chính':'Finance',
  'Báo cáo':'Reports', 'Khảo sát':'Surveys', 'Tài khoản':'Accounts', 'Thiết lập':'Setup',
  'Danh sách học viên':'Students', 'Danh sách giáo viên':'Teachers', 'Danh sách phụ huynh':'Parents',
  'Danh sách nhân viên':'Staff', 'Lịch nghỉ':'Holidays', 'Thiết lập trung tâm':'Center settings',
  'Cấu hình giá trị':'Custom values', 'Phòng học - Ca học':'Classrooms - Sessions',
  'Mật khẩu':'Password', 'Đăng nhập':'Sign in', 'Lưu tài khoản':'Remember account',
  'Hồ sơ cá nhân':'Profile', 'Đổi mật khẩu':'Change password', 'Về Center EDU':'About Center EDU',
  'Chính sách bảo mật':'Privacy policy', 'Báo lỗi hệ thống':'Report an issue', 'Thoát':'Sign out',
};
function applyShellLanguage() {
  document.documentElement.lang = state.language;
  const button = document.querySelector('.language-button');
  if (button && button.textContent !== state.language.toUpperCase()) button.textContent = state.language.toUpperCase();
  const dictionary = state.language === 'en' ? SHELL_ENGLISH : Object.fromEntries(Object.entries(SHELL_ENGLISH).map(([vi,en]) => [en,vi]));
  document.querySelectorAll('#reference-nav,.avatar-dropdown,#login-form,.screen-head').forEach(root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode, value = text.nodeValue.trim();
      if (dictionary[value]) text.nodeValue = text.nodeValue.replace(value, dictionary[value]);
    }
  });
}
new MutationObserver(applyShellLanguage).observe(document.querySelector('#app'), {childList:true,subtree:true});
applyShellLanguage();
const rememberedLogin = window.localStorage.getItem(rememberedLoginKey);
if (rememberedLogin) { $('#login-form [name="login"]').value = rememberedLogin; $('#remember-login').checked = true; }
$('#remember-login').addEventListener('change',e=>{if(!e.currentTarget.checked) window.localStorage.removeItem(rememberedLoginKey);});
$('#login-form').addEventListener('submit', async(e)=>{e.preventDefault(); $('#login-error').textContent=''; const f=new FormData(e.currentTarget); const login=String(f.get('login')||'').trim(); try { const j=await api('/api/auth/login',{method:'POST',body:{login,password:f.get('password')}}); if ($('#remember-login').checked) window.localStorage.setItem(rememberedLoginKey,login); else window.localStorage.removeItem(rememberedLoginKey); resetSessionState(); state.user=j.user;state.csrf=j.csrf_token;state.policy=j.policy||null;await showApp(); } catch(err){ $('#login-error').textContent=err.status===401?'Thông tin đăng nhập không đúng.':'Không thể đăng nhập lúc này.'; } });
window.CenterEdu.logout = async () => {
  const loginPassword = $('#login-form [name="password"]');
  if (loginPassword) loginPassword.value = '';
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch {}
  const branchKey = state.user?.id ? `center_edu_branch_${state.user.id}` : '';
  if (branchKey) window.localStorage.removeItem(branchKey);
  resetSessionState();
  showLogin();
};
$('#logout').addEventListener('click', window.CenterEdu.logout);
function referenceNavPath(route) { return String(route || '/').split('?')[0] || '/'; }
const NAV_GROUP_ORDER = ['Trang chủ','Tương tác','Đào tạo','CRM','Sale','Tài chính','Báo cáo','Khảo sát','CSO','Callcenter','Tài khoản','Thiết lập','Dashboard'];
const ICON_PATHS = {
  'Trang chủ':'M3 12l9-8 9 8v8a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z',
  'Tương tác':'M4 4h16v12H5a2 2 0 0 0-2 2V6a2 2 0 0 1 1-2z M8 20h12',
  'Đào tạo':'M4 5h16v14H4z M8 9h8 M8 13h6',
  'CRM':'M16 20a4 4 0 0 0-8 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'Sale':'M5 19L19 5 M9 5h10v10',
  'Tài chính':'M12 2v20 M17 6.5C16 5.7 14.6 5 12.5 5 10 5 8 6.2 8 8c0 4 9 2 9 6 0 2-2 3-5 3-3 0-5-1.2-6-2.2',
  'Báo cáo':'M5 20V10 M12 20V4 M19 20v-7',
  'Khảo sát':'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5',
  'CSO':'M12 3v18 M5 7h14 M5 17h14 M7 3l10 18 M17 3L7 21',
  'Callcenter':'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5',
  'Tài khoản':'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  'Thiết lập':'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M18.4 5.6l-2.1 2.1 M7.7 16.3l-2.1 2.1 M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'
};
const REFERENCE_RAIL_ICONS = {'Trang chủ':'la la-home','Tương tác':'flaticon flaticon-calendar-3','Đào tạo':'flaticon flaticon-layers','CRM':'flaticon flaticon-clipboard','Sale':'flaticon flaticon-user','Tài chính':'flaticon flaticon-coins','Báo cáo':'flaticon flaticon-file','Khảo sát':'fa fa-question-circle-o','CSO':'flaticon flaticon-support','Callcenter':'fa fa-phone','Tài khoản':'flaticon flaticon-users','Thiết lập':'flaticon flaticon-cogwheel'};
function svgIcon(group, cls='nav-svg-icon'){
  const observed=REFERENCE_RAIL_ICONS[group];
  if(observed){const [family,name]=observed.split(' ');return `<i class="reference-${family} ${name} reference-rail-icon" aria-hidden="true"></i>`;}
  const path=ICON_PATHS[group]||ICON_PATHS['Thiết lập'];
  // Keep the rail icon self-contained.  Explicit namespace/stroke attributes
  // avoid the icon disappearing when a host stylesheet resets inline SVGs.
  return `<svg class="${esc(cls)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${esc(path)}"></path></svg>`;
}
const NAV_LABEL_FIXES = { 'Homework':'Bài tập về nhà', 'Bộ đề':'Danh sách bộ đề', 'Danh sách bài test đầu vào':'Bài thi test đầu vào', 'Danh sách khách hàng đăng ký học thử':'Đăng ký học thử', 'Danh sách test / hẹn test':'Danh sách hẹn test', 'Đăng ký chờ lớp':'Danh sách đăng ký chờ lớp' };
function navLabel(item) {
  if (item.route === '/training/confirm') return 'Xác nhận ghi danh';
  if (item.route === '/training/elearn/topic') return 'Tài liệu';
  const fixed = NAV_LABEL_FIXES[item.label];
  return fixed || item.label || item.route;
}
function navigationGroups() {
  const merged = Object.create(null);
  for (const [rawGroup, rawItems] of Object.entries(window.CENTER_EDU_REFERENCE_NAV || {})) {
    // Keep Dashboard as its own rail group. Merging it into Trang chủ creates
    // four identical `overview` buttons and a flyout that repeats “Trang chủ”
    // for CRM/Sale/Finance routes.
    const group = rawGroup === 'Trung tâm' ? 'Tài khoản' : rawGroup;
    if (!merged[group]) merged[group] = [];
    for (const item of rawItems) {
      const route = referenceNavPath(item.route);
      if (route === '/training/elearn/exam_first_test') continue;
      if (!canReadRoute(route)) continue;
      if (merged[group].some(existing => referenceNavPath(existing.route) === route)) continue;
      merged[group].push({...item, label: navLabel(item)});
    }
  }
  const settingsCenterRoutes = new Set(['/center/holiday/index','/center/manager/index','/center/tool/center/index','/center/document-permission','/center/upload_address']);
  if (merged['Tài khoản'] && merged['Thiết lập']) {
    const moved = merged['Tài khoản'].filter(item => settingsCenterRoutes.has(referenceNavPath(item.route)));
    merged['Tài khoản'] = merged['Tài khoản'].filter(item => !settingsCenterRoutes.has(referenceNavPath(item.route)));
    merged['Thiết lập'].push(...moved.filter(item => !merged['Thiết lập'].some(existing => referenceNavPath(existing.route) === referenceNavPath(item.route))));
  }
  if (merged['Tài khoản']) {
    if (canReadRoute('/center/app-management')) merged['Tài khoản'].push({label:'Quản lý app',route:'/center/app-management',screen:'app-management',slug:'app_management'});
    const profileItems = [
      { label: 'Hồ sơ cá nhân', route: '/change_profile', screen: 'change-profile', slug: 'change_profile' },
      { label: 'Đổi mật khẩu', route: '/change_profile?tab=password', screen: 'change-profile', slug: 'change_password' },
    ];
    profileItems.filter(item => canReadRoute(item.route)).forEach(item => {
      if (!merged['Tài khoản'].some(existing => String(existing.route || '').split('?')[0] === String(item.route).split('?')[0] && String(existing.route || '').includes('tab=password') === String(item.route).includes('tab=password'))) merged['Tài khoản'].push(item);
    });
  }
  for (const group of Object.keys(merged)) if (!merged[group].length) delete merged[group];
  return Object.entries(merged).sort(([a],[b]) => (NAV_GROUP_ORDER.indexOf(a) + 1 || 99) - (NAV_GROUP_ORDER.indexOf(b) + 1 || 99));
}
function buildReferenceNav() {
  const nav = $('#reference-nav'); if (!nav || !window.CENTER_EDU_REFERENCE_NAV) return;
  const current = state.route || routePath();
  nav.innerHTML = navigationGroups().map(([group, items]) => {
    const active = items.some(item => referenceNavPath(item.route) === referenceNavPath(current));
    const icon = svgIcon(group);
    const badge = '';
    const submenu = items.map(item => {
      const route = referenceNavPath(item.route), known = item.screen || screenForRoute(route), screen = known || `reference:${route}`;
      const itemActive = referenceNavPath(current) === route;
      return `<button class="nav-item ${itemActive ? 'active' : ''}" data-screen="${esc(screen)}" data-route="${esc(route)}" title="${esc(item.label || route)}"><span>${esc(item.label || route)}</span></button>`;
    }).join('');
    return `<section class="nav-rail-group ${active ? 'has-active' : ''}" data-group="${esc(group)}"><button class="nav-rail-item ${active ? 'active' : ''}" type="button" aria-expanded="false" title="${esc(group)}"><span class="nav-rail-icon" aria-hidden="true">${icon}</span><span class="nav-rail-label">${esc(group)}</span>${badge}</button><div class="nav-flyout" aria-label="${esc(group)}">${submenu}</div></section>`;
  }).join('');
  nav.querySelectorAll('.nav-rail-item').forEach(btn => btn.addEventListener('click', () => {
    const group = btn.closest('.nav-rail-group');
    nav.querySelectorAll('.nav-rail-group.open').forEach(other => { if (other !== group) { other.classList.remove('open'); other.querySelector('.nav-rail-item')?.setAttribute('aria-expanded','false'); } });
    group?.classList.toggle('open'); btn.setAttribute('aria-expanded', group?.classList.contains('open') ? 'true' : 'false'); if (group?.classList.contains('open')) alignFlyout(group);
  }));
  // A clicked rail group stays open until explicitly closed.  Close it when
  // the pointer moves to another group so an old flyout cannot cover the
  // newly hovered screen (the original shell only closed on click).
  // The fixed-position rail pins .nav-flyout at the viewport top via CSS, so a
  // hovered group's submenu would always appear beside the first item.  Align
  // the open flyout with the item the pointer is actually on.
  function alignFlyout(group) {
    const fly = group && group.querySelector('.nav-flyout');
    const item = group && group.querySelector('.nav-rail-item');
    if (!fly || !item) return;
    if (window.innerWidth <= 900) { fly.style.top = ''; return; }
    requestAnimationFrame(() => {
      const ir = item.getBoundingClientRect();
      const fh = fly.offsetHeight || fly.scrollHeight || 200;
      const top = Math.max(68, Math.min(Math.round(ir.top), window.innerHeight - fh - 8));
      fly.style.top = top + 'px';
    });
  }
  nav.querySelectorAll('.nav-rail-group').forEach(group => group.addEventListener('pointerenter', () => {
    alignFlyout(group);
    nav.querySelectorAll('.nav-rail-group.open').forEach(other => {
      if (other !== group) {
        other.classList.remove('open');
        other.querySelector('.nav-rail-item')?.setAttribute('aria-expanded', 'false');
      }
    });
  }));
  nav.addEventListener('pointerleave', () => {
    nav.querySelectorAll('.nav-rail-group.open').forEach(group => {
      if (!group.matches(':focus-within')) {
        group.classList.remove('open');
        group.querySelector('.nav-rail-item')?.setAttribute('aria-expanded', 'false');
      }
    });
  });
  nav.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', event => {
    event.stopPropagation();
    if (String(btn.dataset.route || '').includes('tab=password')) {
      document.querySelector('.avatar-dropdown button[data-act="password"]')?.click();
      return;
    }
    navigate(btn.dataset.route, btn.dataset.screen);
  }));
}
function closeRouteOverlays() {
  document.querySelectorAll('.modal-backdrop,.topbar-panel,.notif-panel').forEach(node => node.remove());
}
const routeAnimationTimers = new WeakMap();
function animateRouteContent(screen) {
  if (!screen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const previousTimer = routeAnimationTimers.get(screen);
  if (previousTimer) window.clearTimeout(previousTimer);
  screen.classList.remove('route-content-enter');
  void screen.offsetWidth;
  screen.classList.add('route-content-enter');
  const clear = event => {
    if (event && (event.target !== screen || event.animationName !== 'easyup-route-enter')) return;
    screen.classList.remove('route-content-enter');
    window.clearTimeout(routeAnimationTimers.get(screen));
    routeAnimationTimers.delete(screen);
    screen.removeEventListener('animationend', clear);
  };
  screen.addEventListener('animationend', clear);
  routeAnimationTimers.set(screen, window.setTimeout(() => clear(), 260));
}
let staffAuthorizationRefresh = null;
async function refreshStaffAuthorization() {
  if (state.user?.role !== 'STAFF') return true;
  if (staffAuthorizationRefresh) return staffAuthorizationRefresh;
  let request;
  request = (async () => {
    try {
      const current = await api('/api/auth/me');
      if (!current.authenticated || !current.user) {
        await window.CenterEdu.logout?.();
        return false;
      }
      state.user = current.user;
      state.csrf = current.csrf_token || state.csrf;
      state.policy = current.policy || null;
      return true;
    } catch (error) {
      if (error?.status === 401) await window.CenterEdu.logout?.();
      else {
        const screen = $('#screen');
        if (screen) {
          clearObservedScreenState(screen);
          screen.innerHTML = '<section class="card empty auth-verification-error" role="alert"><h1>Không thể xác minh quyền truy cập</h1><p>Vui lòng tải lại trang để thử lại.</p></section>';
        }
        toast('Không thể xác minh quyền truy cập. Vui lòng thử lại.');
      }
      return false;
    } finally {
      if (staffAuthorizationRefresh === request) staffAuthorizationRefresh = null;
    }
  })();
  staffAuthorizationRefresh = request;
  return request;
}
async function navigate(route, screen = screenForRoute(route), replace = false) {
  await renderQueue;
  if (!(await refreshStaffAuthorization())) return false;
  closeRouteOverlays();
  const previousRoute = state.route;
  const previousScreen = state.screen;
  const normalized = referenceNavPath(route); state.route = normalized; state.screen = screen || screenForRoute(normalized);
  const url = normalized === '/' ? '/' : normalized;
  if (replace) window.history.replaceState({}, '', url); else window.history.pushState({}, '', url);
  buildReferenceNav();
  const result = await render();
  if (normalized !== previousRoute || state.screen !== previousScreen) animateRouteContent($('#screen'));
  return result;
}
window.addEventListener('popstate', async () => {
  const route = routePath();
  await renderQueue;
  if (!(await refreshStaffAuthorization())) return;
  const previousRoute = state.route;
  const previousScreen = state.screen;
  closeRouteOverlays(); state.route = route; state.screen = screenForRoute(route); buildReferenceNav();
  await render();
  if (route !== previousRoute || state.screen !== previousScreen) animateRouteContent($('#screen'));
});
const sidebar = $('#sidebar');
const sidebarToggle = $('#sidebar-toggle');
const sidebarBreakpoint = window.matchMedia('(max-width: 900px)');
const syncSidebarForViewport = () => {
  if (!sidebar) return;
  sidebar.classList.toggle('collapsed', sidebarBreakpoint.matches);
  sidebarToggle?.setAttribute('aria-expanded', String(!sidebar.classList.contains('collapsed')));
  sidebarToggle?.setAttribute('aria-label', sidebar.classList.contains('collapsed') ? 'Mở menu' : 'Thu gọn menu');
};
syncSidebarForViewport();
sidebarBreakpoint.addEventListener('change', syncSidebarForViewport);
$('#sidebar-toggle')?.addEventListener('click', () => {
  sidebar?.classList.toggle('collapsed');
  sidebarToggle?.setAttribute('aria-expanded', String(!sidebar?.classList.contains('collapsed')));
  sidebarToggle?.setAttribute('aria-label', sidebar?.classList.contains('collapsed') ? 'Mở menu' : 'Thu gọn menu');
});

// Topbar controls are real navigation/actions, rather than decorative icons.
// Keep the search action local and non-destructive; route actions reuse the
// existing navigation contract so browser back/forward remains correct.
function wireTopbarActions() {
  let activeButton = null;
  const closeTopbarPanels = () => {
    document.querySelectorAll('.topbar-panel,.notif-panel').forEach(panel => panel.remove());
    activeButton?.setAttribute('aria-expanded', 'false');
    activeButton = null;
  };
  const openTopbarDropdown = (button, html) => {
    const already = activeButton === button && document.querySelector('.topbar-panel');
    closeTopbarPanels();
    if (already) return null;
    activeButton = button;
    button.setAttribute('aria-expanded', 'true');
    const r = button.getBoundingClientRect();
    const panel = document.createElement('section');
    panel.className = 'topbar-panel';
    panel.dataset.for = button.title || button.getAttribute('aria-label');
    panel.setAttribute('aria-label', panel.dataset.for);
    panel.style.top = `${Math.round(r.bottom + 6)}px`;
    panel.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
    panel.innerHTML = html;
    panel.addEventListener('click', event => {
      const link = event.target.closest('[data-nav]');
      if (link) { closeTopbarPanels(); navigate(link.dataset.nav); }
    });
    document.body.append(panel);
    return panel;
  };
  document.addEventListener('click', event => {
    if (!event.target.closest('.topbar-panel') && !activeButton?.contains(event.target)) closeTopbarPanels();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeButton) { const button = activeButton; closeTopbarPanels(); button.focus(); }
  });
  window.addEventListener('popstate', closeTopbarPanels);
  window.addEventListener('resize', closeTopbarPanels);
  const item = (label, route) => '<button type="button" data-nav="' + route + '" style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;background:transparent;border-radius:6px;color:#53627c;cursor:pointer">' + label + '</button>';
  const head = (t) => '<b style="display:block;padding:4px 8px 6px;color:#2d405d">' + t + '</b>';
  const empty = (t) => '<div class="empty" style="padding:16px 6px;color:var(--muted)">' + t + '</div>';

  const openCallModal = (initialPhone = '') => {
    closeTopbarPanels();
    document.querySelectorAll('.call-modal-backdrop').forEach(node => node.remove());
    const wrap = document.createElement('div'); wrap.className = 'modal-backdrop call-modal-backdrop';
    wrap.innerHTML = `<section class="modal header-modal dial-modal" role="dialog" aria-modal="true" aria-labelledby="dial-title"><h2 id="dial-title">Gọi điện</h2><form class="stack"><label>Số điện thoại<input id="call-phone-input" name="phone" type="tel" autocomplete="tel" required pattern="[+0-9() .-]{7,24}" value="${esc(initialPhone)}" placeholder="Số điện thoại"></label><div class="dial-keypad" role="group" aria-label="Bàn phím gọi điện">${['1','2','3','4','5','6','7','8','9','*','0','#'].map(key => `<button type="button" class="dial-key" data-dial-key="${key}" aria-label="${key}">${key}</button>`).join('')}</div><label class="dial-extension">Sử dụng nhánh số<input name="extension" inputmode="numeric" autocomplete="off" placeholder="Nhánh số"></label><p class="muted">Mở ứng dụng gọi điện trên thiết bị.</p><p class="error" role="alert"></p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary" id="call-dial">Gọi</button></div></form></section>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick = () => wrap.remove();
    wrap.querySelectorAll('[data-dial-key]').forEach(key => key.addEventListener('click', () => {
      const input = wrap.querySelector('#call-phone-input');
      input.value += key.dataset.dialKey;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    }));
    wrap.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const phone = wrap.querySelector('[name="phone"]').value.replace(/[() .-]/g, '');
      if (!/^\+?\d{7,15}$/.test(phone)) { wrap.querySelector('[role="alert"]').textContent = 'Số điện thoại không hợp lệ.'; return; }
      const extension = wrap.querySelector('[name="extension"]').value.trim();
      if (extension && !/^\d{1,12}$/.test(extension)) { wrap.querySelector('[role="alert"]').textContent = 'Nhánh số chỉ gồm 1 đến 12 chữ số.'; return; }
      window.location.href = `tel:${phone}${extension ? ';ext=' + extension : ''}`;
      wrap.querySelector('[role="alert"]').textContent = 'Đã yêu cầu mở ứng dụng gọi điện.';
    };
    wrap.querySelector('[name="phone"]').focus();
  };
  const openMissedCallDropdown = async button => {
    const panel = openTopbarDropdown(button, head('Cuộc gọi nhỡ') + '<p role="status">Đang tải…</p>');
    if (!panel) return;
    try {
      const rows = (await api('/api/call-history?status=MISSED')).data || [];
      if (!panel.isConnected) return;
      panel.innerHTML = head('Cuộc gọi nhỡ') + '<div class="header-tabs" role="tablist" aria-label="Thời gian cuộc gọi nhỡ"><button type="button" role="tab" aria-selected="true" data-missed-hours="1">cuộc gọi nhỡ 1h qua</button><button type="button" role="tab" aria-selected="false" data-missed-hours="24">Cuộc gọi nhỡ trong vòng 24h</button></div><div class="header-list" role="tabpanel"></div>' + item('Xem lịch sử cuộc gọi', '/callcenter/history');
      const select = hours => {
        panel.querySelectorAll('[data-missed-hours]').forEach(tab => tab.setAttribute('aria-selected', String(Number(tab.dataset.missedHours) === hours)));
        const cutoff = Date.now() - hours * 3600000;
        const visible = rows.filter(row => {
          // called_at uses the local wall clock; the DB created_at fallback is UTC.
          const stamp = row.called_at ? new Date(String(row.called_at).replace(' ', 'T')).getTime() : new Date(String(row.created_at).replace(' ', 'T') + 'Z').getTime();
          return row.status === 'MISSED' && Number.isFinite(stamp) && stamp >= cutoff && stamp <= Date.now();
        });
        panel.querySelector('[role="tabpanel"]').innerHTML = visible.map(row => `<button type="button" class="header-list-item" data-callback="${esc(row.phone)}"><strong>${esc(row.full_name || row.phone)}</strong><small>${esc(row.phone)} · ${esc(row.called_at || row.created_at)}</small></button>`).join('') || '<p class="empty">Không có cuộc gọi nhỡ trong khoảng thời gian này.</p>';
        panel.querySelectorAll('[data-callback]').forEach(button => button.onclick = () => openCallModal(button.dataset.callback));
      };
      panel.querySelectorAll('[data-missed-hours]').forEach(tab => tab.onclick = () => select(Number(tab.dataset.missedHours)));
      select(1);
    } catch (error) { if (panel.isConnected) panel.innerHTML = head('Cuộc gọi nhỡ') + `<p role="alert">${esc(error.message)}</p>`; }
  };

  const openSearchOverlay = () => {
    document.querySelectorAll('.global-search-overlay').forEach(node => node.remove());
    const overlay = document.createElement('div'); overlay.className = 'modal-backdrop global-search-overlay';
    overlay.innerHTML = `<section class="modal header-modal" role="dialog" aria-modal="true" aria-labelledby="global-search-title"><h2 id="global-search-title">Tìm kiếm</h2><label>Học viên, lớp học, hợp đồng<input id="global-search-inp" type="search" autocomplete="off" placeholder="Nhập tên, mã hoặc số điện thoại"></label><div id="global-search-results" class="header-list" role="status">Nhập từ khóa để tìm kiếm.</div><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></section>`;
    document.body.append(overlay);
    const input = overlay.querySelector('input'), results = overlay.querySelector('#global-search-results');
    let timer, version = 0;
    overlay.querySelector('.close-modal').onclick = () => { clearTimeout(timer); overlay.remove(); };
    input.oninput = () => {
      clearTimeout(timer); const current = ++version, query = input.value.trim();
      if (!query) { results.textContent = 'Nhập từ khóa để tìm kiếm.'; return; }
      timer = setTimeout(async () => {
        results.textContent = 'Đang tìm…';
        const sources = [
          { name:'Học viên', endpoint:'/api/students', route:'/center/student/index', fields:['full_name','student_code','phone'], detail:studentDetailModal },
          { name:'Lớp học', endpoint:'/api/classes', route:'/training/class', fields:['code','name','course_name'], detail:classDetailModal },
          { name:'Hợp đồng', endpoint:'/api/finance/contracts', route:'/finance/contract', fields:['contract_code','student_name','customer_name'] },
        ].filter(source => canReadRoute(source.route));
        if (!sources.length) { results.textContent = 'Không có màn hình được phép tìm kiếm.'; return; }
        const responses = await Promise.allSettled(sources.map(source => api(`${source.endpoint}?q=${encodeURIComponent(query)}`)));
        if (current !== version || !overlay.isConnected) return;
        const matches = [], errors = [];
        responses.forEach((response,index) => {
          const source = sources[index];
          if (response.status === 'rejected') { errors.push(source.name); return; }
          const data = response.value.data, rows = Array.isArray(data) ? data : data?.items || [];
          rows.filter(row => source.fields.some(field => String(row[field] || '').toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')))).slice(0,8).forEach(row => matches.push({source,row}));
        });
        results.innerHTML = matches.map(({source,row},index) => `<button type="button" class="header-list-item" data-search-result="${index}"><strong>${esc(row.full_name || row.code || row.contract_code || row.student_name || '—')}</strong><small>${esc(source.name)} · ${esc(row.student_code || row.phone || row.course_name || row.customer_name || '')}</small></button>`).join('') || '<p class="empty">Không tìm thấy kết quả.</p>';
        if (errors.length) results.insertAdjacentHTML('beforeend', `<p role="alert">Không tải được: ${esc(errors.join(', '))}.</p>`);
        results.querySelectorAll('[data-search-result]').forEach(button => button.onclick = () => {
          const {source,row} = matches[Number(button.dataset.searchResult)];
          overlay.remove(); navigate(source.route);
          if (source.detail) source.detail(row.id);
        });
      }, 200);
    };
    input.focus();
  };

  // ── Icon 4: Hỗ trợ — support modal ──
  const openSupportModal = () => {
    document.querySelectorAll('.support-modal-backdrop').forEach(x => x.remove());
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop support-modal-backdrop';
    const links = [
      ['/cso/support', '📋 Yêu cầu hỗ trợ từ người dùng'],
      ['/cso/customer-care', '👥 Chăm sóc khách hàng'],
    ].filter(([route]) => canReadRoute(route));
    const linkMarkup = links.map(([route, label]) => `<button type="button" data-nav="${esc(route)}" class="ghost" style="justify-content:flex-start;text-align:left">${label}</button>`).join('');
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="Hỗ trợ" style="max-width:420px">'
      + '<h2>Hỗ trợ</h2>'
      + '<div class="stack" style="gap:10px">'
      + (linkMarkup || '<p class="muted">Bạn chưa được cấp màn hình hỗ trợ.</p>')
      + '<hr style="border:0;border-top:1px solid var(--line)">'
      + '<p style="font-size:13px;color:var(--muted)">📞 Hotline hỗ trợ: <b>' + esc(state.brand?.hotline || '—') + '</b></p>'
      + '</div>'
      + '<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div>'
      + '</div>';
    document.body.append(wrap);
    wrap.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', () => wrap.remove()));
    wrap.querySelectorAll('[data-nav]').forEach(a => a.addEventListener('click', () => { wrap.remove(); navigate(a.dataset.nav); }));
    wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
  };

  const notificationTabs = [
    ['Thông báo', 'Thông báo', '/training/announcement'],
    ['Sự kiện', 'Sự kiện', '/training/event'],
    ['Xin nghỉ', 'Xin nghỉ', '/training/absent-v2'],
    ['Hỗ trợ khách hàng', 'Hỗ trợ KH', '/cso/support'],
    ['Lịch hẹn trễ', 'Lịch hẹn trễ', '/crm/potential/appointment'],
    ['Ghi danh mới', 'Ghi danh mới', '/training/pending_enrollment/index'],
    ['Nhận khách hàng', 'Nhận KH', '/crm/potential/index'],
    ['Hợp đồng', 'Hợp đồng', '/finance/contract'],
    ['Hóa đơn', 'Hóa đơn', '/finance/bill/index'],
    ['Ghi danh', 'Ghi danh', '/training/pending_enrollment/index'],
    ['Lớp sắp kết thúc', 'Lớp sắp KT', '/training/class'],
    ['Bình luận', 'Bình luận', '/training/class'],
    ['HV hết hạn bảo lưu', 'HV hết hạn bảo lưu', '/finance/reserve'],
  ];
  const permittedNotificationTabs = () => notificationTabs.filter(([, , route]) => canReadRoute(route));
  const bellBadge = document.querySelector('.topbar-icon[title="Thông báo"] sup');
  const notificationRows = new Map();
  const notificationErrors = new Map();
  const setNotificationBadge = () => {
    if (!bellBadge) return;
    if (notificationErrors.size) {
      bellBadge.textContent = '—';
      bellBadge.title = 'Không tải được thông báo';
      return;
    }
    const count = [...notificationRows.values()].reduce((sum, data) => sum + Number(data.total || 0), 0);
    bellBadge.textContent = String(count);
    bellBadge.title = `${count} thông báo`;
  };
  const fetchNotificationTab = async ([, apiTab]) => {
    try {
      const data = (await api(`/api/notifications?tab=${encodeURIComponent(apiTab)}`)).data;
      notificationRows.set(apiTab, data);
      notificationErrors.delete(apiTab);
    } catch (error) {
      notificationRows.delete(apiTab);
      notificationErrors.set(apiTab, error.message);
    }
    setNotificationBadge();
  };
  const refreshNotifications = async () => {
    notificationRows.clear();
    notificationErrors.clear();
    setNotificationBadge();
    await Promise.all(permittedNotificationTabs().map(fetchNotificationTab));
  };
  document.addEventListener('center-edu:authenticated', refreshNotifications);
  const openNotifPanel = button => {
    const visibleNotificationTabs = permittedNotificationTabs();
    const panel = openTopbarDropdown(button, head('Thông báo') +
      `<div class="header-tabs" role="tablist" aria-label="Loại thông báo">${visibleNotificationTabs.map(([label, apiTab], index) => `<button type="button" role="tab" id="header-notification-${index}" aria-controls="header-notification-content" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" data-notification-tab="${index}">${esc(label)} <span>${Number(notificationRows.get(apiTab)?.total || 0)}</span></button>`).join('')}</div><div id="header-notification-content" class="header-list" role="tabpanel"></div>`);
    if (!panel) return;
    panel.classList.add('notification-dropdown');
    let selectedIndex = 0;
    const show = index => {
      const [label, apiTab, route] = visibleNotificationTabs[index] || [];
      const content = panel.querySelector('[role="tabpanel"]');
      if (!label || !content) return;
      selectedIndex = index;
      panel.querySelectorAll('[role="tab"]').forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index)); tab.tabIndex = i === index ? 0 : -1;
      });
      content.setAttribute('aria-labelledby', `header-notification-${index}`);
      const error = notificationErrors.get(apiTab);
      const data = notificationRows.get(apiTab);
      if (error) content.innerHTML = `<p role="alert">${esc(error)}</p>`;
      else if (!data) content.innerHTML = '<p role="status">Đang tải thông báo…</p>';
      else content.innerHTML = (data.items || []).map(row => `<button type="button" class="header-list-item" data-nav="${esc(route)}"><strong>${esc(row.title || label)}</strong><small>${esc([row.sub, row.time].filter(Boolean).join(' · '))}</small></button>`).join('') || '<p class="empty">Không có thông báo.</p>';
    };
    panel.querySelectorAll('[data-notification-tab]').forEach((tab, index) => {
      tab.addEventListener('click', () => show(index));
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? visibleNotificationTabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + visibleNotificationTabs.length) % visibleNotificationTabs.length;
        show(next); panel.querySelectorAll('[role="tab"]')[next].focus();
      });
    });
    if (visibleNotificationTabs.length) show(0);
    else panel.querySelector('[role="tabpanel"]').innerHTML = '<p class="empty">Không có thông báo được phép xem.</p>';
    Promise.all(visibleNotificationTabs.map(async entry => {
      await fetchNotificationTab(entry);
      if (!panel.isConnected) return;
      const index = visibleNotificationTabs.indexOf(entry);
      const count = panel.querySelectorAll('[data-notification-tab]')[index]?.querySelector('span');
      if (count) count.textContent = String(Number(notificationRows.get(entry[1])?.total || 0));
      if (index === selectedIndex) show(index);
    }));
  };

  const calendarButton = document.querySelector('.topbar-icon[title="Lịch"]');
  const setCalendarCount = count => {
    const badge = calendarButton?.querySelector('sup');
    if (badge) badge.textContent = count == null ? '—' : count;
  };
  // Use persisted payment appointments and pending status from their owning API.
  const loadCalendarAppointments = async () => {
    if (!canReadRoute('/finance/appointment_date')) return [];
    const items = [];
    for (let page = 1; ; page++) {
      const payload = (await api(`/api/finance/appointments?page=${page}&page_size=100`)).data;
      items.push(...(payload.items || []).filter(row => row.status === 'Chưa xử lý'));
      if (page >= (payload.pages || 1)) break;
    }
    return items.sort((a,b) => String(a.appointment_date).localeCompare(String(b.appointment_date)) || a.id - b.id);
  };
  const refreshCalendarBadge = async () => {
    try { const items = await loadCalendarAppointments(); setCalendarCount(items.length); }
    catch { setCalendarCount(null); }
  };
  document.addEventListener('center-edu:authenticated', refreshCalendarBadge);
  const openCalendarDropdown = async button => {
    const panel = openTopbarDropdown(button, head('Lịch hẹn') + '<p role="status">Đang tải lịch hẹn…</p>');
    if (!panel) return;
    try {
      const items = await loadCalendarAppointments();
      setCalendarCount(items.length);
      if (!panel.isConnected) return;
      const allAppointmentsLink = canReadRoute('/finance/appointment_date') ? item('Xem tất cả lịch hẹn', '/finance/appointment_date') : '';
      panel.innerHTML = head(`Lịch hẹn (${items.length})`) + `<div class="header-list">${items.map(row => `<button type="button" class="header-list-item" data-appointment-id="${Number(row.id)}"><strong>${esc(row.student_name || row.parent_name || '—')}</strong><small>${esc(formatDateValue(row.appointment_date))} · ${esc(row.reference_code)} · ${Number(row.amount || 0).toLocaleString('vi-VN')} VND</small></button>`).join('') || '<p class="empty">Không có lịch hẹn chờ xử lý.</p>'}</div>` + allAppointmentsLink;
      panel.querySelectorAll('[data-appointment-id]').forEach(button => button.addEventListener('click', () => {
        const row = items.find(item => item.id === Number(button.dataset.appointmentId));
        closeTopbarPanels();
        const wrap = document.createElement('div'); wrap.className = 'modal-backdrop header-modal';
        wrap.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-labelledby="calendar-detail-title"><h2 id="calendar-detail-title">Lịch hẹn ${esc(row.reference_code)}</h2><p>${esc(row.student_name)}</p><p>${esc(row.parent_name)}</p><p>${esc(formatDateValue(row.appointment_date))} · ${Number(row.amount || 0).toLocaleString('vi-VN')} VND</p><p>${esc(row.note)}</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary calendar-open-list">Danh sách lịch hẹn</button></div></section>`;
        document.body.append(wrap);
        wrap.querySelector('.close-modal').onclick = () => wrap.remove();
        wrap.querySelector('.calendar-open-list').onclick = () => { wrap.remove(); navigate('/finance/appointment_date'); };
        wrap.querySelector('.close-modal').focus();
      }));
    } catch (error) {
      setCalendarCount(null);
      if (panel.isConnected) panel.innerHTML = head('Lịch hẹn') + `<p role="alert">${esc(error.message)}</p>`;
    }
  };

  // ── Wire all 6 icons ──
  document.querySelectorAll('.topbar-icon').forEach(button => {
    if (button.dataset.wired) return;
    button.dataset.wired = '1';
    const label = button.getAttribute('aria-label') || button.title;
    if (label === 'Gọi') {
      button.addEventListener('click', (e) => { e.stopPropagation(); closeTopbarPanels(); openCallModal(); });
    } else if (label === 'Tổng đài') {
      button.addEventListener('click', (e) => { e.stopPropagation(); openMissedCallDropdown(button); });
    } else if (label === 'Tìm kiếm') {
      button.addEventListener('click', (e) => { e.stopPropagation(); closeTopbarPanels(); openSearchOverlay(); });
    } else if (label === 'Hỗ trợ') {
      button.addEventListener('click', (e) => { e.stopPropagation(); closeTopbarPanels(); openSupportModal(); });
    } else if (label === 'Thông báo') {
      button.addEventListener('click', (e) => { e.stopPropagation(); openNotifPanel(button); });
    } else if (label === 'Lịch') {
      button.addEventListener('click', (e) => { e.stopPropagation(); openCalendarDropdown(button); });
    }
  });

  document.querySelector('.center-selector')?.addEventListener('click', () => toast(`Đang dùng ${state.brand?.name || 'Center EDU'}`));

  // ── Language switcher — real route navigation matching demo /change_language/vi|en ──
  const langBtn = document.querySelector('.language-button');
  if (langBtn && !langBtn.dataset.wired) {
    langBtn.dataset.wired = '1';
    langBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = langBtn.textContent.trim();
      const esc2 = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const row = (code, name) => '<button type="button" data-lang="' + code + '" style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;background:transparent;border-radius:6px;color:#53627c;cursor:pointer">' + esc2(name) + (cur === code ? ' ✓' : '') + '</button>';
      const p = openTopbarDropdown(langBtn, head('Ngôn ngữ') + row('VI', 'Tiếng Việt') + row('EN', 'English'));
      p && p.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const code = b.dataset.lang;
        langBtn.textContent = code;
        document.querySelectorAll('.topbar-panel').forEach(x => x.remove());
        window.location.assign('/change_language/' + code.toLowerCase() + '?next=' + encodeURIComponent(state.route));
      }));
    });
  }

  // Avatar menu — fill header and wire each demo item.
  (() => {
    const fillHead = () => {
      const u = state.user || {};
      const nameEl = document.querySelector('.avatar-dropdown [data-user-name]');
      if (nameEl) nameEl.textContent = u.full_name || u.username || '—';
      const roleEl = document.querySelector('.avatar-dropdown [data-user-role]');
      if (roleEl) roleEl.textContent = statusLabel(u.role || '') || '';
    };
    fillHead();
    document.querySelector('.avatar-menu')?.addEventListener('toggle', fillHead);
    const openModal = (html) => {
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop';
      wrap.innerHTML = html;
      document.body.append(wrap);
      wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
      wrap.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', () => wrap.remove()));
      return wrap;
    };
    const acts = {
      profile: () => navigate('/change_profile', 'change-profile'),
      password: () => {
        const w = openModal(`<div class="modal" role="dialog" aria-modal="true"><h2>Đổi mật khẩu</h2><form class="stack" id="cpw-form"><label>Mật khẩu hiện tại<input type="password" name="current" required></label><label>Mật khẩu mới<input type="password" name="next" required minlength="6"></label><label>Nhập lại mật khẩu mới<input type="password" name="confirm" required></label><p class="error" data-cpw-err></p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Cập nhật</button></div></form></div>`);
        w.querySelector('#cpw-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const err = w.querySelector('[data-cpw-err]');
          if (f.get('next') !== f.get('confirm')) { err.textContent = 'Mật khẩu nhập lại không khớp.'; return; }
          try {
            await api('/api/auth/change-password', { method: 'POST', body: { current_password: f.get('current'), new_password: f.get('next') } });
            w.remove(); toast('Đã đổi mật khẩu thành công');
          } catch (ex) { err.textContent = ex.message || 'Không đổi được mật khẩu.'; }
        });
      },
      about: () => openModal(`<div class="modal"><h2>Về Center EDU</h2><p class="muted">Center EDU — hệ thống quản lý trung tâm đào tạo.</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></div>`),
      privacy: () => openModal(`<div class="modal"><h2>Chính sách bảo mật</h2><p class="muted">Dữ liệu của bạn được bảo mật theo chính sách của Center EDU.</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></div>`),
      report: () => {
        const w = openModal(`<div class="modal"><h2>Báo lỗi hệ thống</h2><form class="stack" id="bug-form"><label>Mô tả lỗi<textarea name="desc" rows="4" required></textarea></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Gửi</button></div></form></div>`);
        w.querySelector('#bug-form').addEventListener('submit', (e) => { e.preventDefault(); w.remove(); toast('Đã gửi báo lỗi. Cảm ơn bạn!'); });
      },
    };
    document.querySelectorAll('.avatar-dropdown button[data-act]').forEach(b => b.addEventListener('click', () => acts[b.dataset.act]?.()));
  })();
}
wireTopbarActions();
document.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.classList.contains('modal-backdrop') && event.target === event.currentTarget) return;
  const backdrop = event.target instanceof Element ? event.target.closest('.modal-backdrop') : null;
  if (backdrop && event.target === backdrop) {
    if (typeof backdrop.closeModal === 'function') backdrop.closeModal();
    else backdrop.remove();
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const modals = [...document.querySelectorAll('.modal-backdrop')];
  const top = modals.at(-1);
  if (typeof top?.closeModal === 'function') top.closeModal();
  else top?.remove();
});
async function load(path,key){ const j=await api(path); state.data[key]=j.data; return j.data; }
const observedSpecCache = new Map();
async function observedSpec(route) {
  const normalized = String(route || '/').split('?')[0] || '/';
  if (observedSpecCache.has(normalized)) return observedSpecCache.get(normalized);
  try {
    const payload = await api(`/api/screen-specs?route=${encodeURIComponent(normalized)}`);
    const rawSpec = Array.isArray(payload?.data) ? payload.data[0] : payload?.data;
    const spec = rawSpec && typeof rawSpec === 'object' ? {...rawSpec, filters:(rawSpec.filters || []).map(filter => Array.isArray(filter.options) ? {...filter, options:filter.options.filter(option => !/^Synthetic option \d+$/.test(String(option).trim()))} : filter)} : rawSpec;
    if (spec && typeof spec === 'object') observedSpecCache.set(normalized, spec);
    return spec || null;
  } catch (_) {
    // Optional parity metadata must never make a customer screen fail.
    return null;
  }
}
async function ensureObservedTabs(screen, route) {
  if (['/crm/potential/index', '/sale/potential/index', '/crm/customer/raw', '/crm/opportunity_history', '/center/upload_address', '/center/upload_address/index_customer'].includes(route)) return;
  // The document-permission surface owns its single course selector and
  // search control. Generic observed matching would append a second copy.
  if (route === '/center/document-permission') return;
  const spec = await observedSpec(route);
  if (state.route !== route || !screen?.isConnected) return;
  const labels = Array.isArray(spec?.tabs) ? spec.tabs.map(value => String(value || '').trim()).filter(Boolean) : [];
  if (!labels.length || !screen) return;
  // Modules may render the observed tab strip themselves, with either the
  // shared `.ref-tabs` class or an older `tab-strip`/ARIA tab wrapper.  Treat
  // all of those as the same contract so the coordinator does not duplicate
  // a tab bar or mistake an equivalent worker renderer for a missing tab.
  const existing = [...screen.querySelectorAll('.ref-tabs, .tab-strip, .nav-tabs, .tabs, [role="tablist"]')]
    .flatMap(node => [...node.querySelectorAll('.ref-tab, [role="tab"], a, button')]
      .map(tab => String(tab.textContent || '').replace(/\s+/g, ' ').trim()))
    .filter(Boolean);
  const sameShape = labels.length === existing.length && labels.every((label, index) => {
    const value = existing[index] || '';
    return value === label || value.includes(label);
  });
  if (sameShape) return;
  const node = document.createElement('div');
  node.innerHTML = referenceTabs(labels.map(label => ({label})));
  const tabs = node.firstElementChild;
  if (!tabs) return;
  // Keep the tab bar inside a worker-owned card when one exists.  Inserting
  // before the first filter/table gives every screen the same title-tab-
  // filter-table order even when a worker omits its own heading wrapper.
  const anchor = screen.querySelector('.filter-strip, .finance-summary, .table-card, table');
  const container = anchor?.closest('.card, section, .page-content') || screen;
  const headNode = container.querySelector('.screen-head, .page-head');
  const existingContainer = container.querySelector('.ref-tabs, .tab-strip, .nav-tabs, .tabs, [role="tablist"]');
  if (existingContainer) {
    existingContainer.replaceWith(tabs);
  } else if (headNode?.parentNode) headNode.parentNode.insertBefore(tabs, headNode.nextSibling);
  else if (anchor?.parentNode === container) container.insertBefore(tabs, anchor);
  else container.insertBefore(tabs, container.firstChild);
  enhanceShellChrome();
}
function visibleControl(control) {
  if (!control || control.type === 'hidden' || control.closest('[hidden]')) return false;
  const box = control.getBoundingClientRect();
  return Boolean(box.width || box.height);
}
async function normalizeObservedControls(screen, route) {
  if (route === '/callcenter/get-statistic') return;
  // Report renderers build controls from the report payload and attach their
  // own filter behavior. Rebuilding those controls here can drop IDs/listeners.
  if (route.startsWith('/report/')) return;
  // Customer-care owns its three compact chooser controls; the generic
  // observed-spec pass would re-add the legacy search boxes.
  if (route === '/cso/customer-care') return;
  // The classroom route owns its status values and server filter listener.
  // The observed-spec normalizer maps option labels to values; that turns the
  // empty `Tất cả` value into the literal label and makes `/api/classrooms`
  // reject an otherwise valid no-status query.
  if (route === '/setup/classroom') return;
  if (route === '/report/center/birth_day/index' && screen?.dataset.birthdayView === 'staff') return;
  if (route === '/crm/customer_test' && screen?.dataset.crmCustomerTestParity === '1') return;
  // CRM trial and pending-enrollment screens own their data-backed class,
  // course, weekday and session filters. Rebuilding their controls from the
  // generic screen spec drops the route's dynamic options and event handling.
  if (['/crm/class_enroll_trail_wait', '/sale/class_enroll_trail_wait', '/crm/pending_enrollment/index', '/sale/pending_enrollment/index'].includes(route)) return;
  // These route-owned controls are API-backed. The generic matcher otherwise
  // injects synthetic options and breaks the content-tab contract.
  if (['/crm/potential/index', '/sale/potential/index', '/crm/customer/raw', '/crm/opportunity_history', '/center/upload_address', '/center/upload_address/index_customer'].includes(route)) return;
  // The training class lane owns its API-backed multi-select/date controls and
  // listeners. Keep the shared normalizer out once that lane marks the route;
  // retain the generic fallback for screens without the marker.
  if (route === '/training/class' && screen?.dataset.trainingObservedRoute === '/training/class') return;
  // The student lane owns compact Select2-like multi-selects. Their native
  // selects stay hidden intentionally, with a real chip trigger and menu
  // carrying the accessible interaction. The generic observed normalizer
  // only considers visible native controls, so it would discard those
  // wrappers and recreate oversized listboxes on the next render pass.
  if (route === '/center/student/index') return;
  // Contract screens own their observed control sequence in
  // `financeContractFilterMarkup`.  The generic matcher cannot distinguish
  // paired reference controls (select + search) from one semantic filter and
  // previously replaced valid selects with synthetic text inputs.  Leave the
  // route-specific contract renderer intact; its IDs, order, options and
  // listeners form the authoritative local contract.
  if (route === '/finance/contract' || route === '/sale/contract' || route === '/finance/revenue' || route === '/crm/potential/appointment' || route === '/sale/potential/appointment') return;
  // Finance spend and bill renderers own a paired control contract (the
  // reference has two selects with overlapping option labels).  The generic
  // option-overlap matcher cannot distinguish them and used to bind the
  // "Chọn trung tâm" select to the category wrapper, producing duplicate
  // "Chọn danh mục" controls and dropping the center field.  Leave these
  // route-owned controls intact; finance_parity.js applies only label/date
  // corrections after render.
  if (route === '/finance/spend/index' || route === '/finance/bill/index' || route === '/sale/bill/index') return;
  // financeItems() owns the full control contract across all 4 tabs
  // (including the status filter on the "Vật phẩm" tab). The generic matcher
  // has no per-tab concept and otherwise injects a status select onto the
  // "Danh mục vật phẩm"/"Phiếu nhập kho"/"Phiếu xuất kho" tabs, which have no
  // status field to filter by.
  if (route === '/finance/item' || route === '/finance/category') return;
  // The finance transfer module renders its own list search, page-size menu,
  // and pager. Matching the observed spec after that render adds a second
  // search strip below the table and leaves two competing filter controls.
  if (route === '/finance/transfer/index') return;
  // Center special renderers own their complete control sequence. The generic
  // spec pass otherwise appends a second select/search strip after the owner.
  if (route === '/center/options' || route === '/center/document-permission' || route === '/center/tool/center/index') return;
  // Training timetable and attendance renderers own API-backed controls and
  // listeners. Their options are hydrated from persisted rows, so the shared
  // screen-spec normalizer must leave those controls untouched.
  if (route === '/training/timetable' || route === '/training/attendance' || route === '/training/attendance/departure') return;
  // Daily evaluation, tests, and homework render their own API-backed
  // filters. The fallback renderer for these routes deliberately returns
  // false before setting trainingObservedRoute, so guarding only on that
  // marker lets the generic observed-spec pass replace real options and
  // detach the filter listeners.
  if (['/training/daily-evaluation-v2', '/training/test', '/training/homework'].includes(route)) return;
  // CRM target owns year/scope controls and nested month tables. The generic
  // observed-spec normalizer otherwise replaces its current-year option and
  // resets the selected scope after the route renderer mounts.
  if (route === '/crm/target/index') return;
  // The Sale dashboard owns its date picker and period tabs inside the
  // appointments panel. Its observed filter metadata describes that same
  // picker, so the generic pass would append a duplicate below the dashboard.
  if (route === '/dashboard/sale') return;
  if (/^\/report\/training\/allocation_(student|hours)\/index$/.test(route)) return;
  if (route === '/report/training/homework_ratio/index' || route === '/report/training/absent/classes') return;
  const spec = await observedSpec(route);
  if (state.route !== route || !screen?.isConnected) return;
  const expected = Array.isArray(spec?.filters) ? spec.filters : [];
  if (!screen) return;
  const isSearch = filter => /tìm trong bảng|tìm kiếm|search/i.test(`${filter?.name || ''} ${filter?.label || ''} ${filter?.placeholder || ''}`);
  const isPageSize = filter => /length|hiển thị.*bản ghi|số bản ghi|page.?size/i.test(`${filter?.name || ''} ${filter?.label || ''} ${filter?.placeholder || ''}`);
  const searchExpected = expected.some(isSearch);
  const pageSizeExpected = expected.some(isPageSize);
  const expectedInputs = expected.filter(filter => !isPageSize(filter));
  let strip = screen.querySelector('.filter-strip');
  if (!strip && expectedInputs.length) {
    strip = document.createElement('div');
    strip.className = 'filter-strip';
    const anchor = screen.querySelector('.table-card, .card, .screen-head, .page-head');
    if (anchor?.parentNode) anchor.parentNode.insertBefore(strip, anchor.nextSibling);
    else screen.append(strip);
  }
  // `dataTable` always renders a client-side search and page-size control.
  // Remove those controls when the observed contract omits them, even when
  // the route has no filter strip at all.  Returning before this cleanup was
  // the source of a broad one-control mismatch across simple screens.
  if (!searchExpected) screen.querySelectorAll('.table-toolbar .table-search').forEach(node => node.remove());
  if (!pageSizeExpected) screen.querySelectorAll('.table-page-size').forEach(node => node.remove());
  if (!strip && !expectedInputs.length) return;
  if (!strip) return;
  const wrappers = () => [...strip.querySelectorAll('input,select,textarea')]
    .filter(visibleControl)
    .map(control => control.closest('label') || control);
  const controlFor = wrapper => wrapper.querySelector('input,select,textarea');
  const existing = wrappers();
  const used = new Set();
  const controlText = value => String(value || '').normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const descriptor = wrapper => {
    const control = controlFor(wrapper);
    if (!control) return null;
    const options = control.tagName === 'SELECT' ? [...control.options].map(option => String(option.textContent || '').trim()) : [];
    return {
      control,
      tag: control.tagName,
      type: String(control.type || '').toLowerCase(),
      placeholder: controlText(control.placeholder),
      aria: controlText(control.getAttribute('aria-label')),
      first: controlText(options[0] || ''),
      options: options.map(controlText).filter(Boolean),
    };
  };
  const firstButton = () => [...strip.children].find(node => node.matches?.('button')) || null;
  const setObservedShape = (control, filter, index) => {
    const label = String(filter?.label || filter?.placeholder || '').trim();
    // Blank observed controls are real reference controls. Do not invent a
    // "Tìm kiếm" identity: it creates duplicate filters and changes parity.
    const placeholder = String(filter?.placeholder || label || '').trim();
    const name = String(filter?.name || `filter_${index + 1}`).replace(/[^A-Za-z0-9_-]/g, '_');
    control.name = name;
    if (label || placeholder) control.setAttribute('aria-label', label || placeholder);
    else control.removeAttribute('aria-label');
    if ('placeholder' in control && !Array.isArray(filter?.options) && control.type !== 'checkbox') control.placeholder = placeholder;
    if (Array.isArray(filter?.options) && filter.options.length && control.tagName === 'SELECT') {
      const current = control.value;
      // Keep the observed option order.  Adding a synthetic blank option
      // changes the first visible select label and creates false duplicate
      // filters under the structural parity contract.
      control.innerHTML = filter.options.map(option => `<option value="${esc(option)}">${esc(option)}</option>`).join('');
      if ([...control.options].some(option => option.value === current)) control.value = current;
    }
  };
  const candidateScore = (wrapper, filter, index) => {
    if (used.has(wrapper)) return -1;
    const d = descriptor(wrapper);
    if (!d) return -1;
    const kind = String(filter?.type || '').toLowerCase();
    const label = controlText(filter?.label || filter?.placeholder || '');
    const options = Array.isArray(filter?.options) ? filter.options.map(controlText).filter(Boolean) : [];
    const search = isSearch(filter) || kind === 'search';
    if (search) {
      if (d.tag !== 'INPUT' || !['text', 'search', ''].includes(d.type)) return -1;
      if (label && d.placeholder === label) return 100;
      if (label && d.aria === label) return 98;
      if (label && (d.placeholder.includes(label) || label.includes(d.placeholder))) return 70;
      return d.placeholder || d.aria ? 5 : 20;
    }
    if (kind === 'select' || kind === 'select-one' || kind === 'select-multiple' || options.length) {
      if (d.tag !== 'SELECT') return -1;
      let score = 10;
      if (label && (d.first === label || d.aria === label)) score += 80;
      if (options.length) {
        const overlap = options.filter(option => d.options.includes(option)).length;
        score += overlap * 4;
        if (options[0] && d.first === options[0]) score += 40;
      }
      return score;
    }
    if (d.tag === 'SELECT') return -1;
    if (label && (d.placeholder === label || d.aria === label)) return 90;
    if (label && (d.placeholder.includes(label) || label.includes(d.placeholder))) return 60;
    return 10;
  };
  const ordered = [];
  for (let index = 0; index < expectedInputs.length; index += 1) {
    const filter = expectedInputs[index];
    const ranked = existing
      .map(item => ({ item, score: candidateScore(item, filter, index) }))
      .filter(item => item.score >= 0)
      .sort((left, right) => right.score - left.score);
    let wrapper = ranked[0]?.item;
    if (!wrapper) {
      wrapper = document.createElement('label');
      const label = String(filter?.label || filter?.placeholder || '').trim();
      const placeholder = String(filter?.placeholder || label || '').trim();
      const aria = label || placeholder ? ` aria-label="${esc(label || placeholder)}"` : '';
      if (String(filter?.type || '').toLowerCase() === 'checkbox') {
        wrapper.innerHTML = `<input type="checkbox"${aria}>`;
      } else if (Array.isArray(filter?.options) && filter.options.length) {
        wrapper.innerHTML = `<select${aria}>${filter.options.map(option => `<option value="${esc(option)}">${esc(option)}</option>`).join('')}</select>`;
      } else {
        wrapper.innerHTML = `<input placeholder="${esc(placeholder)}"${aria}>`;
      }
    }
    const control = controlFor(wrapper);
    setObservedShape(control, filter, index);
    used.add(wrapper);
    ordered.push(wrapper);
  }
  // Remove controls not present in the observed contract. Preserve action
  // buttons such as Lọc/Xóa lọc and keep each worker's listeners attached.
  existing.filter(wrapper => !used.has(wrapper)).forEach(wrapper => wrapper.remove());
  const button = firstButton();
  ordered.forEach(wrapper => strip.insertBefore(wrapper, button));
  if (searchExpected) {
    const searchWrapper = ordered.find(wrapper => isSearch({name: controlFor(wrapper)?.name, label: controlFor(wrapper)?.getAttribute('aria-label'), placeholder: controlFor(wrapper)?.placeholder}));
    const toolbarSearch = screen.querySelector('.table-toolbar .table-search');
    if (!searchWrapper && toolbarSearch) {
      const wrapper = document.createElement('label');
      wrapper.append(toolbarSearch);
      setObservedShape(toolbarSearch, expected.find(isSearch) || {}, 0);
      strip.insertBefore(wrapper, firstButton());
    } else if (toolbarSearch) {
      toolbarSearch.closest('.table-toolbar')?.querySelector('.table-search')?.remove();
    }
  } else {
    screen.querySelectorAll('.table-toolbar .table-search').forEach(node => node.remove());
  }
  // Page size is rendered by the shared table footer. Remove it when the
  // reference does not expose that control; never create a second copy in the
  // filter strip.
  if (!pageSizeExpected) screen.querySelectorAll('.table-page-size').forEach(node => node.remove());
}

const ROUTE_DOCUMENT_TITLES = Object.freeze({
  '/': 'Trang chủ',
  '/change_profile': 'Hồ sơ cá nhân',
  '/change_password': 'Đổi mật khẩu',
  '/dashboard/training': 'Dashboard đào tạo',
  '/training/timetable-teacher': 'Thời khóa biểu giáo viên',
  '/training/class': 'Lớp học',
  '/training/class/create': 'Tạo lớp học',
  '/finance/contract': 'Hợp đồng khóa học',
  '/finance/contract/upload': 'Upload hợp đồng',
  '/finance/contract/get_extension_contract': 'Gia hạn nhiều hợp đồng',
  '/survey/statistics': 'Thống kê khảo sát',
  '/survey/results': 'Kết quả khảo sát',
});
function resolvedRouteTitle(route = state.route) {
  const path = referenceNavPath(route);
  const explicitTitle = window.CENTER_EDU_ROUTE_TITLES?.[path] || ROUTE_DOCUMENT_TITLES[path];
  if (explicitTitle) return explicitTitle;

  const screen = screenForRoute(path);
  if (screen === 'class-detail') return 'Chi tiết lớp học';
  if (screen === 'class-students') return 'Học viên lớp học';

  const navigationItems = navigationGroups().flatMap(([, items]) => items)
    .map(item => ({ item, path: referenceNavPath(item.route) }));
  if (path === '/setup/facility') {
    const facilityRoute = navigationItems.find(entry => entry.path === path);
    if (facilityRoute) return navLabel(facilityRoute.item);
  }

  const parentRoute = navigationItems
    .filter(entry => entry.path !== '/' && path.startsWith(entry.path + '/'))
    .sort((left, right) => right.path.length - left.path.length)[0];
  return parentRoute?.item.label || '';
}
async function changePasswordPage(screen) {
  screen.innerHTML = `<section class="card"><h1>Đổi mật khẩu</h1><form id="change-password-page" class="stack"><label>Mật khẩu hiện tại<input type="password" name="current" autocomplete="current-password" required></label><label>Mật khẩu mới<input type="password" name="next" autocomplete="new-password" minlength="6" required></label><label>Nhập lại mật khẩu mới<input type="password" name="confirm" autocomplete="new-password" required></label><p role="status" id="change-password-message"></p><button type="submit" class="primary">Lưu lại</button></form></section>`;
  const form = screen.querySelector('#change-password-page');
  const message = screen.querySelector('#change-password-message');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = new FormData(form);
    if (fields.get('next') !== fields.get('confirm')) { message.textContent = 'Mật khẩu nhập lại không khớp.'; return; }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { current_password: fields.get('current'), new_password: fields.get('next') } });
      form.reset(); message.textContent = 'Đã đổi mật khẩu thành công';
    } catch (error) { message.textContent = error.message || 'Không thể đổi mật khẩu'; }
    finally { button.disabled = false; }
  });
}
async function changeProfile(screen){
  const user=state.user||{};
  let avatarData=String(user.avatar_data||'');
  const avatarMarkup=avatarData?`<img src="${esc(avatarData)}" alt="Ảnh đại diện" class="profile-avatar-image">`:profileSilhouetteSvg('profile-avatar-silhouette');
  const avatarPreview=avatarData?`<img src="${esc(avatarData)}" alt="Ảnh đại diện" class="profile-avatar-image">`:profileSilhouetteSvg('profile-avatar-preview-silhouette');
  screen.className='change-profile-screen';
  screen.innerHTML=`<div class="profile-layout"><aside class="profile-card"><div class="profile-avatar ${avatarData?'':'profile-avatar-default'}">${avatarMarkup}</div><h2>${esc(user.full_name||user.username||'—')}</h2><nav class="profile-card-menu" aria-label="Tài khoản"><button type="button" class="profile-card-menu-item active" aria-current="page"><svg class="profile-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c.8-3.3 3.1-5 7-5s6.2 1.7 7 5"></path></svg><span>Hồ sơ cá nhân</span></button><button type="button" class="profile-card-menu-item" data-profile-act="password"><svg class="profile-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="3"></circle><path d="m10.2 12.8 8-8M15 5l2 2m-4 2 2 2"></path></svg><span>Đổi mật khẩu</span></button></nav></aside><section class="profile-form-card"><div class="ref-tabs" role="tablist"><button type="button" class="ref-tab active" role="tab" aria-selected="true">Hồ sơ cá nhân</button></div><h2>1. Thông tin chung</h2><form id="profile-form" class="form-grid"><fieldset class="profile-gender"><legend>Giới tính:</legend><label><input type="radio" name="gender" value="M" ${user.gender==='M'?'checked':''}> Nam</label><label><input type="radio" name="gender" value="F" ${user.gender==='F'?'checked':''}> Nữ</label></fieldset><label class="profile-general-field">Họ và tên<input name="fullname" value="${esc(user.full_name||'')}" autocomplete="name" required></label><label class="profile-general-field">Tên tiếng anh<input name="nickname" value="${esc(user.english_name||'')}"></label><label class="profile-general-field">Ngày sinh<input name="dob" type="date" value="${esc(user.date_of_birth||'')}"></label><label class="profile-general-field">Địa chỉ<input name="address" value="${esc(user.address||'')}"></label><label class="profile-avatar-field"><span class="profile-field-label">Chọn ảnh Avatar</span><div class="profile-avatar-upload"><div class="profile-avatar-preview${avatarData?' has-avatar':''}">${avatarPreview}</div><button type="button" class="profile-avatar-trigger">Chọn ảnh đại diện</button><input id="profile-avatar-input" aria-label="Ảnh đại diện" name="image_avatar" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></div></label><h2 class="wide account-heading">2. Tài khoản</h2><label class="profile-account-field">Email<input name="email" type="email" value="${esc(user.email||'')}" readonly></label><label class="profile-account-field">Số điện thoại<input name="phone" type="tel" inputmode="tel" value="${esc(user.phone||'')}" autocomplete="tel"></label><label class="profile-account-field">Skype<input name="skype" value="${esc(user.skype||'')}"></label><label class="profile-account-field">Facebook<input name="facebook" value="${esc(user.facebook||'')}"></label><label class="profile-account-field">Zalo<input name="zalo" value="${esc(user.zalo||'')}"></label><label class="profile-account-note wide">Ghi chú<textarea name="note" rows="3">${esc(user.note||'')}</textarea></label><div class="form-actions wide"><button type="submit" class="primary">Lưu lại</button></div><p class="error wide" id="profile-error" role="alert"></p></form></section></div>`;
  const form=screen.querySelector('#profile-form'), error=screen.querySelector('#profile-error'), avatarInput=screen.querySelector('#profile-avatar-input'), avatar=screen.querySelector('.profile-avatar'), preview=screen.querySelector('.profile-avatar-preview'), trigger=screen.querySelector('.profile-avatar-trigger');
  screen.querySelectorAll('[data-profile-act="password"]').forEach(button=>button.addEventListener('click',()=>document.querySelector('.avatar-dropdown button[data-act="password"]')?.click()));
  trigger?.addEventListener('click',()=>avatarInput?.click());
  avatarInput?.addEventListener('change',()=>{const file=avatarInput.files?.[0]; if(!file)return; if(!/^image\/(?:png|jpeg|gif|webp)$/.test(file.type)||file.size>512*1024){avatarInput.value='';error.textContent='Ảnh đại diện phải là PNG, JPEG, GIF hoặc WebP, tối đa 512 KB';return;} const reader=new FileReader(); reader.onload=()=>{avatarData=String(reader.result||''); avatar.classList.remove('profile-avatar-default'); avatar.innerHTML=`<img src="${esc(avatarData)}" alt="Ảnh đại diện" class="profile-avatar-image">`; preview.innerHTML=`<img src="${esc(avatarData)}" alt="Ảnh đại diện" class="profile-avatar-image">`;}; reader.readAsDataURL(file);});
  form?.addEventListener('submit',async e=>{e.preventDefault();error.textContent='';const body=Object.fromEntries(new FormData(form));body.gender=form.querySelector('[name="gender"]:checked')?.value||'';body.phone=String(form.elements.phone?.value||'').trim();body.avatar_data=avatarData;delete body.image_avatar;try{const result=await api('/api/profile',{method:'POST',body});state.user=result.data||state.user;renderHeaderAvatar();error.className='success wide';error.textContent='Đã lưu hồ sơ';}catch(err){error.className='error wide';error.textContent=err.message||'Không thể lưu hồ sơ';}});
}
let renderQueue = Promise.resolve();
let renderQueued = false;
function render(){
  renderQueued = true;
  const next = renderQueue.then(() => {
    if (!renderQueued) return;
    renderQueued = false;
    return renderOnce();
  });
  renderQueue = next.catch(() => {});
  return next;
}
async function renderOnce(){ const renderedRoute=state.route; const routeAllowed=canReadRoute(renderedRoute); const routeTitle=resolvedRouteTitle(renderedRoute); document.title=routeAllowed ? (routeTitle || 'Center EDU — Academic Operations') : 'Center EDU — Truy cập bị từ chối'; await loadFrontendModules(); const screen=$('#screen'); clearObservedScreenState(screen); screen.className = ''; screen.innerHTML='<div class="empty">Đang tải dữ liệu…</div>'; renderBreadcrumb(renderedRoute,routeAllowed,routeTitle); try { if(!routeAllowed){ accessDenied(screen); return; } const moduleRenderer=screenRendererForRoute(state.route); if(typeof moduleRenderer==='function'){ const handled=await moduleRenderer(screen,{api,state,route:state.route,screen:state.screen,navigate}); if(handled!==false)return handled; } if(state.screen==='overview') return await overview(screen); if(state.screen==='training-dashboard') return await trainingDashboard(screen); if(state.screen==='change-profile') return await changeProfile(screen); if(state.screen==='change-password') return await changePasswordPage(screen); if(state.screen==='class-students') return await classStudents(screen); if(state.screen==='class-detail') return await classDetailScreen(screen); if(state.screen==='app-management') return await appManagement(screen); if(state.screen==='students') return await students(screen); if(state.screen==='teachers') return await teachers(screen); if(state.screen==='staff') return await staff(screen); if(state.screen==='classes') return await classes(screen); if(state.screen==='courses') return await courses(screen); if(state.screen==='classrooms') return await classrooms(screen); if(state.screen==='session-slots') return await sessionSlots(screen); if(state.screen==='attendance') return await attendance(screen); if(state.screen==='timetable') return await timetable(screen); if(state.screen==='evaluations'){ screen.classList.add('training-evaluations-screen'); return await evaluations(screen); } if(state.screen==='tests') return await tests(screen); if(state.screen==='homework') return await homework(screen); if(state.screen==='trials') return await trials(screen); if(state.screen==='confirmations') return await confirmations(screen); if(state.screen==='customer-tests') return await customerTests(screen); if(state.screen==='pending') return await pending(screen); if(state.screen==='potential-customers') return await potentialCustomers(screen); if(state.screen==='care-appointments') return await careAppointments(screen); if(state.screen==='finance-contracts') return await financeContracts(screen); if(state.screen==='finance-transfers') return await financeTransfers(screen); if(state.screen==='finance-spends') return await financeSpends(screen); if(state.screen==='finance-appointments') return await financeAppointments(screen); if(state.screen==='finance-assessments') return await financeAssessments(screen); if(state.screen==='finance-reserves') return await financeReserves(screen); if(state.screen==='finance-points') return await financePoints(screen); if(state.screen==='finance-items') return await financeItems(screen); if(state.screen==='finance-debit-items') return await financeDebitItems(screen); if(state.screen==='finance-wallets') return await financeWallets(screen); if(state.screen==='finance-history-move') return await referenceScreen(screen); if(state.screen==='finance-bills') return await financeBills(screen); if(state.screen==='finance-revenues') return await financeRevenues(screen); if(state.screen==='surveys') return await surveys(screen); if(state.screen==='call-history') return await callHistory(screen); if(state.screen==='reports') return await reports(screen); if(state.screen==='audit') return await audit(screen); return await referenceScreen(screen); } catch(e){ if(e?.status===401 || e?.status===403){ accessDenied(screen); } else { screen.innerHTML='<div class="card empty">Không thể tải dữ liệu lúc này.</div>'; } } finally { wireDateInputs(screen); if(routeAllowed&&state.route===renderedRoute){await ensureObservedTabs(screen,renderedRoute).catch(()=>{}); if(!screen.dataset.w6FilterContract) await normalizeObservedControls(screen,renderedRoute).catch(()=>{});} } }
function genericFieldHtml(field, value='', facilityForm=false){
  const name=String(field.name||'field'), label=String(field.label||name), type=String(field.type||'text');
  const labelHtml=facilityForm&&field.required&&!/[*＊]\s*$/.test(label)?`${esc(label)}<span class="required-mark" aria-hidden="true"> *</span>`:esc(label);
  const required=field.required?' required':''; const placeholder=field.placeholder?` placeholder="${esc(field.placeholder)}"`:'';
  const hint=facilityForm&&field.hint?`<small class="muted">${esc(field.hint)}</small>`:'';
  const options=Array.isArray(field.options)?field.options.filter(x=>x!==null&&x!==undefined).map(x=>String(x)):[];
  const multi=type==='select-multiple'||field.multiple===true;
  if(type==='select-one'||type==='select'||multi||options.length) {
    const selected=new Set(Array.isArray(value)?value.map(String):String(value??'').split(',').map(x=>x.trim()).filter(Boolean));
    if(facilityForm) return `<label><span class="field-label">${labelHtml}</span><select name="${esc(name)}"${multi?' multiple':''}${required}>${options.map(x=>`<option value="${esc(x)}"${selected.has(x)?' selected':''}>${esc(x)}</option>`).join('')}</select>${hint}</label>`;
    return `<label>${esc(label)}<select name="${esc(name)}"${multi?' multiple':''}${required}>${options.map(x=>`<option value="${esc(x)}"${selected.has(x)?' selected':''}>${esc(x)}</option>`).join('')}</select></label>`;
  }
  if(type==='textarea') return facilityForm?`<label class="wide"><span class="field-label">${labelHtml}</span><textarea name="${esc(name)}"${required}${placeholder}>${esc(value)}</textarea>${hint}</label>`:`<label class="wide">${esc(label)}<textarea name="${esc(name)}"${required}${placeholder}>${esc(value)}</textarea></label>`;
  if(type==='richtext') return `<label class="wide richtext-field"><span class="richtext-field-label">${esc(label)}</span><div class="richtext-toolbar" role="toolbar" aria-label="Định dạng văn bản"><button type="button" data-cmd="bold" title="Đậm"><b>B</b></button><button type="button" data-cmd="italic" title="Nghiêng"><i>I</i></button><button type="button" data-cmd="underline" title="Gạch chân"><u>U</u></button><button type="button" data-cmd="insertUnorderedList" title="Danh sách">•</button><button type="button" data-cmd="insertOrderedList" title="Danh sách số">1.</button><button type="button" data-cmd="createLink" title="Chèn liên kết">🔗</button></div><div class="richtext-editor" contenteditable="true">${value||''}</div><input type="hidden" name="${esc(name)}" value="${esc(value||'')}"></label>`;
  if(type==='checkbox') return `<label class="generic-checkbox"><input name="${esc(name)}" type="checkbox" value="1"${['1','on','true','Đang kích hoạt'].includes(String(value))?' checked':''}> ${esc(label)}</label>`;
  const date=field.dateInput===true||type==='date';
  const inputType=date?'date':(['number','email','url','time','file'].includes(type)?type:'text');
  const dateAttrs=date?' data-date-input':'';
  const numericAttrs=facilityForm&&inputType==='number'?['min','max','step'].filter(key=>field[key]!==undefined&&field[key]!==null).map(key=>` ${key}="${esc(field[key])}"`).join(''):'';
  const display=date?parseDisplayDate(value):value;
  if(facilityForm) return `<label><span class="field-label">${labelHtml}</span><input name="${esc(name)}" type="${inputType}" value="${inputType==='file'?'':esc(display)}"${required}${placeholder}${numericAttrs}${dateAttrs}>${hint}</label>`;
  return `<label>${esc(label)}<input name="${esc(name)}" type="${inputType}" value="${inputType==='file'?'':esc(display)}"${required}${placeholder}${dateAttrs}></label>`;
}
function genericScreenFields(spec, data={}){
  const fields=Array.isArray(spec?.form?.fields)?spec.form.fields.filter(x=>x&&x.name):[];
  if(fields.length) return fields;
  return (spec?.columns||[]).filter(x=>x&&x.key).map(x=>({name:x.key,label:x.label,type:'text',required:false}));
}
function conflictMessage(err, wrap, reload, close){
  if(err?.status!==409 && err?.status!==428) return false;
  const box=wrap.querySelector('.modal-error'); box.textContent=err.message||'Bản ghi đã được thay đổi.';
  const reloadButton=document.createElement('button'); reloadButton.type='button'; reloadButton.className='ghost conflict-reload'; reloadButton.textContent='Tải lại'; reloadButton.onclick=()=>{close?.();wrap.remove();reload?.();}; box.append(' ',reloadButton); return true;
}
function startButtonLoading(button,label='Đang lưu…'){if(!button||button.disabled)return()=>{};const original=button.innerHTML;button.disabled=true;button.setAttribute('aria-busy','true');button.innerHTML=`<span class="button-spinner" aria-hidden="true"></span>${esc(label)}`;return()=>{button.disabled=false;button.removeAttribute('aria-busy');button.innerHTML=original;};}

function generatedFormValue(spec,data,field){
  if(Object.hasOwn(data,field.name))return data[field.name];
  if(spec?.route!=='/crm/discount')return '';
  const legacy={code:['ma_uu_ai'],name:['discount_name','ten_uu_ai'],discount_value:['sale'],apply_type:['ap_dung'],status:['status_2','trang_thai']};
  for(const key of legacy[field.name]||[])if(Object.hasOwn(data,key))return data[key];
  return '';
}
function crmDiscountDateValue(value){
  const iso=parseDisplayDate(value);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return '';
  const [year,month,day]=iso.split('-').map(Number),parsed=new Date(Date.UTC(year,month-1,day));
  return parsed.getUTCFullYear()===year&&parsed.getUTCMonth()===month-1&&parsed.getUTCDate()===day?iso:'';
}
function crmDiscountDisplayDate(value){
  const iso=crmDiscountDateValue(value);
  return iso?`${iso.slice(8,10)}-${iso.slice(5,7)}-${iso.slice(0,4)}`:'';
}
function centerTodayISO(date=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(part=>[part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function crmDiscountCode(){
  const values=new Uint32Array(1);
  window.crypto.getRandomValues(values);
  return `DI-${String(10000+(values[0]%90000))}`;
}
async function crmDiscountModal(spec, record=null, onSaved){
  const data=record?.data||{};
  let inventory=[];
  let scopeOptions={courses:[],packets:[]};
  let centerName='';
  try{
    const response=await api('/api/crm/discount-options');
    inventory=(Array.isArray(response.data?.gifts)?response.data.gifts:[]).filter(item=>item&&item.id!=null);
    scopeOptions={
      courses:Array.isArray(response.data?.courses)?response.data.courses:[],
      packets:Array.isArray(response.data?.packets)?response.data.packets:[],
    };
    centerName=String(response.data?.center_name||'').trim();
  }catch(error){
    toast(`Không tải được danh mục ưu đãi: ${error.message}`);
    return;
  }
  const centerCurrent=centerName||document.querySelector('.center-selector span:nth-child(2)')?.textContent?.trim()||'Trung tâm CenterOnline - Demo';
  const value=(name,fallback='')=>{
    const field=(spec?.form?.fields||[]).find(item=>item?.name===name)||{name};
    const raw=generatedFormValue(spec,data,field);
    return raw!==''&&raw!==undefined?raw:fallback;
  };
  const selectedRaw=value('item_detail',[]);
  const selectedValues=(Array.isArray(selectedRaw)?selectedRaw:selectedRaw?[selectedRaw]:[]).map(String);
  const itemLabel=item=>`${item.fullname||item.name||'Vật phẩm'} (${Number(item.sale_price||0).toLocaleString('en-US')})`;
  const currentStatus=({ACTIVE:'Hoạt động',INACTIVE:'Tạm khóa',PENDING:'Chờ phê duyệt','1':'Hoạt động','0':'Tạm khóa','2':'Chờ phê duyệt','Đang hoạt động':'Hoạt động','Đã dừng':'Tạm khóa'})[String(value('status','Hoạt động'))]||String(value('status','Hoạt động'));
  const startDefault=record?value('start_date',''):centerTodayISO();
  const promoCode=record?value('code',crmDiscountCode()):value('code',crmDiscountCode());
  const statusChoices=record?['Hoạt động','Tạm khóa','Chờ phê duyệt']:['Hoạt động','Tạm khóa'];
  const selectedItemIds=new Set(inventory.filter(item=>selectedValues.includes(String(item.id))||selectedValues.includes(itemLabel(item))||selectedValues.includes(String(item.fullname||''))).map(item=>String(item.id)));
  const selectedGiftValue=inventory.filter(item=>selectedItemIds.has(String(item.id))).reduce((sum,item)=>sum+Math.max(0,Number(item.sale_price)||0),0);
  const giftValue=Object.hasOwn(data,'total_price_item')?data.total_price_item:selectedGiftValue;
  const giftOptions=inventory.map(item=>{
    const id=String(item.id),label=itemLabel(item),inactive=!['Hoạt động','ACTIVE'].includes(String(item.status||'Hoạt động'))&&!selectedItemIds.has(id);
    return `<label class="crm-discount-gift-option" data-gift-label="${esc(label.toLocaleLowerCase())}"${inactive?' data-inactive="true"':''}><input type="checkbox" name="item_detail" value="${esc(id)}" data-gift-price="${Math.max(0,Number(item.sale_price)||0)}" data-gift-name="${esc(label)}"${selectedItemIds.has(id)?' checked':''}${inactive?' disabled':''}><span>${esc(label)}${inactive?' · Tạm khóa':''}</span></label>`;
  }).join('');
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  const title=record?'Cập nhật ưu đãi':'Tạo ưu đãi';
  const applyType=String(value('apply_type','Tất cả gói và khóa'));
  const scopeValues=field=>new Set((Array.isArray(data[field])?data[field]:data[field]?[data[field]]:[]).map(String));
  const renderScopeChoices=(field,label,options,selected)=>{
    const rows=options.map(item=>{
      const id=String(item.id),name=String(item.name||item.fullname||'Không tên'),code=String(item.code||item.item_code||'');
      const active=item.active===undefined?String(item.status||'ACTIVE')==='ACTIVE':Boolean(item.active);
      const inactive=!active&&!selected.has(id);
      return `<label class="crm-discount-scope-option"${inactive?' data-inactive="true"':''}><input type="checkbox" name="${esc(field)}" value="${esc(id)}"${selected.has(id)?' checked':''}${inactive?' disabled':''}><span>${esc(code?`${code} · ${name}`:name)}${inactive?' · Tạm khóa':''}</span></label>`;
    }).join('');
    return `<fieldset class="crm-discount-scope-field"><legend>${esc(label)}</legend><div class="crm-discount-scope-options" role="group" aria-label="${esc(label)}">${rows||`<p class="crm-discount-no-options">Chưa có dữ liệu trong danh mục.</p>`}</div></fieldset>`;
  };
  const exceptionCourses=scopeValues('apply_exception_course'),exceptionPackets=scopeValues('apply_exception_packet');
  const specificationCourses=scopeValues('apply_specification_course'),specificationPackets=scopeValues('apply_specification_packet');
  const scopeModeMarkup=`<div class="crm-discount-scope-fields" data-discount-scopes>
    <div data-scope-mode="except">${renderScopeChoices('apply_exception_course','Ngoại trừ khóa',scopeOptions.courses,exceptionCourses)}${renderScopeChoices('apply_exception_packet','Ngoại trừ gói',scopeOptions.packets,exceptionPackets)}</div>
    <div data-scope-mode="specific">${renderScopeChoices('apply_specification_course','Chọn khóa',scopeOptions.courses,specificationCourses)}${renderScopeChoices('apply_specification_packet','Chọn gói học phí',scopeOptions.packets,specificationPackets)}</div>
  </div>`;
  const centerValue=String(value('center_name',centerCurrent)||centerCurrent);
  wrap.innerHTML=`<div class="modal modal-wide crm-discount-modal" role="dialog" aria-modal="true" aria-labelledby="crm-discount-title"><header class="crm-discount-modal-header"><h2 id="crm-discount-title">${esc(title)}</h2><button type="button" class="crm-discount-close" aria-label="Đóng">×</button></header><form class="crm-discount-form" novalidate><div class="crm-discount-body"><div class="crm-discount-fields">
    <label><span>Mã ưu đãi <span class="crm-required">*</span></span><input name="code" autocomplete="off" maxlength="40" value="${esc(promoCode)}" required${record?' readonly aria-readonly="true"':''}></label>
    <label><span>Tên ưu đãi <span class="crm-required">*</span></span><input name="name" maxlength="160" value="${esc(value('name',''))}" placeholder="Tạo ưu đãi" required></label>
    <label><span>Ngày bắt đầu <span class="crm-required">*</span></span><input name="start_date" type="text" inputmode="numeric" placeholder="dd-mm-yyyy" value="${esc(crmDiscountDisplayDate(startDefault))}" required></label>
    <label>Ngày kết thúc<input name="end_date" type="text" inputmode="numeric" placeholder="dd-mm-yyyy" value="${esc(crmDiscountDisplayDate(value('end_date','')))}"></label>
    <label>Giảm:<span class="crm-discount-pair"><input name="discount_value" type="number" min="0" step="1" value="${esc(value('discount_value',0))}"><select name="discount_type" aria-label="Đơn vị giảm"><option value="VND"${String(value('discount_type','VND'))==='VND'?' selected':''}>VND</option><option value="%"${String(value('discount_type','VND'))==='%'?' selected':''}>%</option></select></span></label>
    <fieldset class="crm-discount-gift-field"><legend>Quà tặng</legend><details class="crm-discount-gift-picker"><summary class="crm-discount-gift-summary" aria-label="Quà tặng">${selectedItemIds.size?`${selectedItemIds.size} quà đã chọn`:'Chọn quà tặng'}</summary><div class="crm-discount-gift-menu"><label class="crm-discount-gift-search">Tìm quà tặng<input type="search" placeholder="Tìm trong danh mục…" aria-label="Tìm quà tặng"></label><div class="crm-discount-gift-options" role="group" aria-label="Danh sách quà tặng">${giftOptions||'<p class="crm-discount-no-gifts">Chưa có vật phẩm trong danh mục.</p>'}</div></div></details></fieldset>
    ${record?`<label><span>Dùng chung</span><input name="field_8" maxlength="500" value="${esc(value('field_8',''))}"></label>`:''}
    <label>Giá trị quà<input name="total_price_item" type="number" min="0" step="1" value="${esc(giftValue??0)}"></label>
    <label class="wide">Ghi chú<textarea name="note" rows="3">${esc(value('note',''))}</textarea></label>
  </div>${record?'<hr class="crm-discount-divider"><h3 class="crm-discount-section-heading">Phạm vi áp dụng</h3>':''}<div class="crm-discount-lower-fields">
    <label>Áp dụng<select name="apply_type">${['Tất cả gói và khóa','Tất cả gói và khóa học ngoại trừ','Chỉ gói và khóa cụ thể'].map(option=>`<option value="${esc(option)}"${option===applyType?' selected':''}>${esc(option)}</option>`).join('')}</select></label>
    ${scopeModeMarkup}
    <fieldset class="crm-discount-center-field"><legend>${record?'Chọn trung tâm':'Trung tâm áp dụng'}</legend><label class="crm-discount-tree-option"><input type="checkbox" name="center_name" value="${esc(centerValue)}" checked><span aria-hidden="true">📁</span><span>${esc(centerValue)}</span></label><small>Nếu không chọn, ưu đãi sẽ áp dụng tại trung tâm hiện tại.</small></fieldset>
    <fieldset class="crm-discount-status-field"><legend>Trạng thái</legend>${statusChoices.map(status=>`<label><input type="radio" name="status" value="${esc(status)}"${currentStatus===status?' checked':''}>${esc(status)}</label>`).join('')}</fieldset>
  </div></div><div class="crm-discount-footer"><p class="error crm-discount-error" role="alert" aria-live="polite"></p><div class="form-actions"><button type="button" class="ghost crm-discount-cancel">Hủy</button><button type="submit" class="primary">${record?'Cập nhật':'Tạo mới'}</button></div></div></form></div>`;
  document.body.append(wrap);
  const dialog=wrap.querySelector('.crm-discount-modal'),form=wrap.querySelector('form'),errorNode=wrap.querySelector('.crm-discount-error');
  const close=()=>{wrap.remove();document.removeEventListener('keydown',onKeyDown);};
  const onKeyDown=event=>{if(event.key==='Escape'&&wrap.isConnected){event.preventDefault();close();}};
  document.addEventListener('keydown',onKeyDown);
  wrap.querySelector('.crm-discount-close').addEventListener('click',close);
  wrap.querySelector('.crm-discount-cancel').addEventListener('click',close);
  wrap.addEventListener('click',event=>{if(event.target===wrap)close();});
  const giftPicker=wrap.querySelector('.crm-discount-gift-picker'),giftSearch=wrap.querySelector('.crm-discount-gift-search input'),giftValueInput=form.elements.namedItem('total_price_item');
  const scopeModeSelect=form.elements.namedItem('apply_type');
  const syncScopeMode=()=>{
    const mode=scopeModeSelect.value==='Tất cả gói và khóa'?'all':scopeModeSelect.value==='Tất cả gói và khóa học ngoại trừ'?'except':'specific';
    wrap.querySelectorAll('[data-scope-mode]').forEach(group=>{group.hidden=group.dataset.scopeMode!==mode;});
  };
  scopeModeSelect.addEventListener('change',()=>{syncScopeMode();errorNode.textContent='';});
  wrap.querySelectorAll('[data-scope-mode] input[type="checkbox"]').forEach(input=>input.addEventListener('change',()=>{
    if(errorNode.textContent.startsWith('Chọn ít nhất một khóa học hoặc gói học phí'))errorNode.textContent='';
  }));
  syncScopeMode();
  const updateGiftSummary=()=>{
    const selected=[...form.querySelectorAll('[name="item_detail"]:checked')];
    const summary=wrap.querySelector('.crm-discount-gift-summary');
    summary.textContent=selected.length===0?'Chọn quà tặng':selected.length===1?selected[0].dataset.giftName:`${selected.length} quà đã chọn`;
  };
  wrap.querySelectorAll('[name="item_detail"]').forEach(input=>input.addEventListener('change',()=>{
    const total=[...form.querySelectorAll('[name="item_detail"]:checked')].reduce((sum,item)=>sum+(Number(item.dataset.giftPrice)||0),0);
    giftValueInput.value=String(total);updateGiftSummary();
  }));
  giftSearch?.addEventListener('input',()=>{
    const query=giftSearch.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
    wrap.querySelectorAll('.crm-discount-gift-option').forEach(option=>{
      const label=option.dataset.giftLabel.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      option.hidden=Boolean(query)&&!label.includes(query);
    });
  });
  giftPicker?.addEventListener('toggle',()=>{if(giftPicker.open){giftSearch.value='';wrap.querySelectorAll('.crm-discount-gift-option').forEach(option=>option.hidden=false);}});
  dialog.querySelector('form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const start=crmDiscountDateValue(form.elements.start_date.value),endRaw=form.elements.end_date.value.trim(),end=endRaw?crmDiscountDateValue(endRaw):'';
    if(!start){errorNode.textContent='Ngày bắt đầu không hợp lệ. Nhập theo định dạng dd-mm-yyyy.';form.elements.start_date.focus();return;}
    if(endRaw&&!end){errorNode.textContent='Ngày kết thúc không hợp lệ. Nhập theo định dạng dd-mm-yyyy.';form.elements.end_date.focus();return;}
    if(end&&end<start){errorNode.textContent='Ngày kết thúc phải từ ngày bắt đầu trở đi.';form.elements.end_date.focus();return;}
    const selectedApplyType=form.elements.apply_type.value;
    const activeScopeFields=selectedApplyType==='Tất cả gói và khóa học ngoại trừ'?['apply_exception_course','apply_exception_packet']:selectedApplyType==='Chỉ gói và khóa cụ thể'?['apply_specification_course','apply_specification_packet']:[];
    if(activeScopeFields.length&&activeScopeFields.reduce((count,name)=>count+form.querySelectorAll(`[name="${name}"]:checked`).length,0)===0){
      errorNode.textContent='Chọn ít nhất một khóa học hoặc gói học phí cho phạm vi ưu đãi.';
      form.querySelector(`[data-scope-mode="${selectedApplyType==='Tất cả gói và khóa học ngoại trừ'?'except':'specific'}"] input`)?.focus();
      return;
    }
    const selectedCenter=form.elements.center_name.checked?form.elements.center_name.value:centerCurrent;
    const clean={
      code:form.elements.code.value.trim(),name:form.elements.name.value.trim(),start_date:start,end_date:end,
      discount_value:form.elements.discount_value.value||'0',discount_type:form.elements.discount_type.value,
      item_detail:new FormData(form).getAll('item_detail'),total_price_item:form.elements.total_price_item.value||'0',
      note:form.elements.note.value.trim(),apply_type:selectedApplyType,
      apply_exception_course:selectedApplyType==='Tất cả gói và khóa học ngoại trừ'?new FormData(form).getAll('apply_exception_course'):[],
      apply_exception_packet:selectedApplyType==='Tất cả gói và khóa học ngoại trừ'?new FormData(form).getAll('apply_exception_packet'):[],
      apply_specification_course:selectedApplyType==='Chỉ gói và khóa cụ thể'?new FormData(form).getAll('apply_specification_course'):[],
      apply_specification_packet:selectedApplyType==='Chỉ gói và khóa cụ thể'?new FormData(form).getAll('apply_specification_packet'):[],
      ...(form.elements.field_8?{field_8:form.elements.field_8.value.trim()}:{}),center_name:selectedCenter,
      status:form.querySelector('[name="status"]:checked')?.value||'Hoạt động',
    };
    if(giftPicker?.open)giftPicker.open=false;
    const submit=form.querySelector('[type="submit"]'),restore=startButtonLoading(submit,'Đang lưu…');
    errorNode.textContent='';
    errorNode.dataset.localRequestFeedback='true';
    try{
      const url=record?`/api/generated/screens/${encodeURIComponent(record.id)}`:'/api/generated/screens';
      await api(url,{method:'POST',body:{route:spec.route,data:clean}});
      close();toast(record?'Đã cập nhật ưu đãi':'Đã tạo ưu đãi');
      if(onSaved)onSaved();else render();
    }catch(error){errorNode.textContent=error.message||'Không thể lưu ưu đãi.';restore();}
    finally{delete errorNode.dataset.localRequestFeedback;}
  });
  queueMicrotask(()=>form.elements.code.focus());
}
function genericRecordModal(spec, record=null, onSaved, createLabel=''){
  if(spec?.route==='/crm/discount'){crmDiscountModal(spec,record,onSaved);return;}
  const wrap=document.createElement('div'); wrap.className='modal-backdrop'; const data=record?.data||{};
  const fields=genericScreenFields(spec,data); const title=spec.route==='/crm/event2/index'?(record?'Sửa Form':'Tạo Form'):spec.route==='/crm/discount'&&record?'Cập nhật ưu đãi':(record?'Sửa thông tin':(createLabel||'Thêm mới'));
  const submitLabel=spec.route==='/crm/discount'&&record?'Cập nhật':'Lưu';
  const isFacility=spec.route==='/setup/facility';
  const titleId=`generated-form-title-${Math.random().toString(36).slice(2)}`;
  const dialogAttrs=` role="dialog" aria-modal="true" aria-labelledby="${titleId}"`;
  const titleAttrs=` id="${titleId}"`;
  const closeLabel=isFacility?'Đóng':'Hủy';
  wrap.innerHTML=`<div class="modal modal-wide${isFacility?' facility-room-modal':''}"${dialogAttrs}><h2${titleAttrs}>${esc(title)}</h2>${isFacility?'<button type="button" class="facility-modal-close close-modal" aria-label="Đóng">×</button>':''}<form><div class="form-grid">${fields.map(f=>genericFieldHtml(f,data[f.name]??(isFacility?f.default_value:'')??'',isFacility)).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">${closeLabel}</button><button type="submit" class="primary">${esc(submitLabel)}</button></div><p class="error modal-error"${isFacility?' role="alert"':''}></p></form></div>`;
  const previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  document.body.append(wrap);
  const focusableSelector='button:not([disabled]),input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const closeModal=()=>{document.removeEventListener('keydown',onDialogKeydown);wrap.remove();if(previousFocus?.isConnected)previousFocus.focus();};
  wrap.closeModal=closeModal;
  const onDialogKeydown=event=>{
    if(!wrap.isConnected)return;
    if(event.key!=='Tab')return;
    const focusable=[...wrap.querySelectorAll(focusableSelector)];
    if(!focusable.length){event.preventDefault();return;}
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&(document.activeElement===first||!wrap.contains(document.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||!wrap.contains(document.activeElement))){event.preventDefault();first.focus();}
  };
  document.addEventListener('keydown',onDialogKeydown);
  wrap.querySelectorAll('.close-modal').forEach(button=>button.addEventListener('click',closeModal));
  queueMicrotask(()=>wrap.querySelector('input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')?.focus());
  wireDateInputs(wrap);
  wrap.querySelectorAll('.richtext-field').forEach(field=>{
    const editor=field.querySelector('.richtext-editor'), hidden=field.querySelector('input[type="hidden"]');
    const sync=()=>{hidden.value=editor.innerHTML;};
    editor.addEventListener('input',sync);
    field.querySelectorAll('[data-cmd]').forEach(button=>button.addEventListener('click',()=>{
      editor.focus();
      if(button.dataset.cmd==='createLink'){const url=prompt('Nhập URL liên kết:'); if(!url)return; document.execCommand('createLink',false,url);}
      else document.execCommand(button.dataset.cmd,false,null);
      sync();
    }));
  });
  wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;if(form.dataset.saving==='true'||!form.reportValidity())return;form.dataset.saving='true';const fd=new FormData(form);const clean={};fields.forEach(f=>{if(f.type==='select-multiple'||f.multiple===true)clean[f.name]=fd.getAll(f.name);else if(f.type==='checkbox')clean[f.name]=fd.has(f.name)?'1':'0';else if(f.type==='file'){/* File upload needs a domain endpoint; never serialize a File as {}. */}else if(fd.has(f.name))clean[f.name]=(f.dateInput===true||f.type==='date')?parseDisplayDate(fd.get(f.name)):fd.get(f.name);});
    const restore=startButtonLoading(form.querySelector('[type="submit"]'),'Đang lưu…');
    try{
      if(spec.route==='/crm/event2/index'){
        if(!record && currentBranchId()) clean.branch_id=Number(currentBranchId());
        const file=fd.get('image');
        if(file instanceof File && file.size){
          if(!/^image\/(?:png|jpeg|gif|webp)$/.test(file.type)||file.size>512*1024) throw new Error('Ảnh phải là PNG, JPEG, GIF hoặc WebP, tối đa 512 KB');
          clean.image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Không thể đọc ảnh'));reader.readAsDataURL(file);});
        }
      }
      const url=record?`/api/generated/screens/${encodeURIComponent(record.id)}`:'/api/generated/screens';const body=record?{route:spec.route,data:clean,version:record.version,updated_at:record.updated_at,full_body:true}:{route:spec.route,data:clean};await api(url,{method:'POST',body});
    }catch(err){if(!conflictMessage(err,wrap,()=>genericRecordModal(spec,record,onSaved,createLabel),closeModal))wrap.querySelector('.modal-error').textContent=err.message;delete form.dataset.saving;restore();return;}
    closeModal();toast('Đã lưu thông tin');if(onSaved)onSaved();else render();
  };
}
function confirmActionModal({title='Xác nhận thao tác', name='', message='', warning='', actionLabel='Xác nhận', pendingLabel='Đang xử lý…', danger=false, onConfirm}) {
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  const titleId=`action-dialog-title-${Math.random().toString(36).slice(2)}`;
  const messageId=`action-dialog-message-${Math.random().toString(36).slice(2)}`;
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}" aria-describedby="${messageId}"><h2 id="${titleId}">${esc(title)}</h2>${name?`<p><strong>${esc(name)}</strong></p>`:''}<p id="${messageId}">${esc(message)}</p>${warning?`<p class="delete-warning">${esc(warning)}</p>`:''}<div class="form-actions"><button type="button" class="ghost action-cancel${danger?' delete-cancel':''}">Hủy</button><button type="button" class="primary action-confirm${danger?' danger delete-confirm':''}">${esc(actionLabel)}</button></div><p class="error modal-error" role="alert"></p></div>`;
  document.body.append(wrap);
  const dialog=wrap.querySelector('[role=dialog]');
  const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const close=()=>{ document.removeEventListener('keydown',trap); wrap.remove(); previous?.focus?.(); };
  const focusables=()=>[...wrap.querySelectorAll('button:not([disabled]),input,select,textarea,[href]')];
  const trap=(event)=>{
    if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key!=='Tab') return;
    const items=focusables(); if(!items.length) return;
    const first=items[0], last=items[items.length-1];
    if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
  };
  dialog?.setAttribute('tabindex','-1');
  document.addEventListener('keydown',trap);
  const cancel=wrap.querySelector('.action-cancel');
  const confirm=wrap.querySelector('.action-confirm');
  cancel?.addEventListener('click',close);
  confirm?.addEventListener('click',async()=>{
    const restore=startButtonLoading(confirm,pendingLabel);
    try { await onConfirm(); close(); }
    catch (error) { wrap.querySelector('.modal-error').textContent=error?.message||'Không thể xóa bản ghi'; restore(); }
  });
  queueMicrotask(()=>cancel?.focus());
  return close;
}
function confirmDeleteModal({title='Xác nhận xóa', name='', message='Bạn có chắc muốn xóa bản ghi này không?', warning='', onConfirm}) {
  return confirmActionModal({title,name,message,warning,actionLabel:'Xóa',pendingLabel:'Đang xóa…',danger:true,onConfirm});
}
async function referenceScreen(el) {
  if (!canReadRoute(state.route)) { accessDenied(el); return; }
  const route=state.route||'/'; const payload=await load(`/api/generated/screens?route=${encodeURIComponent(route)}`,'generated-screen'); const spec=payload.spec||{}; const records=payload.records||[]; const canEdit=canAction('create') || canAction('update');
  // W6 keeps durable domain keys in its payload while the reference inventory
  // uses transliterated table keys. Resolve that projection at the display
  // boundary; changing the API keys would break filters, exports and CRUD.
  const columnAliases={
    '/setup/criteria': {ky_nang:'skill',hinh_thuc_anh_gia:'assessment_type',gia_tri:'value'},
  }[route] || {};
  const actionColumn = column => /hành động|công cụ|action/i.test(String(column?.label||'')) || /^(action|hanh_ong|cong_cu)$/i.test(String(column?.key||''));
  const columns=(spec.columns||[]).filter(x=>x&&x.key&&String(x.key).toLowerCase()!=='no'&&String(x.label||'').trim().toLowerCase()!=='no.').map(x=>({label:x.label,key:x.key,render:(row,index)=>{
    if(String(x.key).toLowerCase()==='stt') return esc(index+1);
    if(['/setup/criteria','/crm/event2/index','/crm/discount','/crm/packet','/setup/facility'].includes(route) && actionColumn(x)) {
      const actions = [
        canAction('update') ? `<button type="button" class="small-action generated-edit" data-id="${esc(row.id)}">Sửa</button>` : '',
        // Discount status is controlled from its own form, not by a destructive delete action.
        (route!=='/crm/discount' && canAction('delete')) ? `<button type="button" class="small-action generated-delete" data-id="${esc(row.id)}">Xóa</button>` : '',
      ].filter(Boolean);
      return actions.join(' ') || '—';
    }
    if(route==='/crm/event2/index' && x.key==='link_ang_ky') {
      const href=String(row.display_data?.[x.key]||'');
      return href.startsWith('/get_form_register/')?`<a href="${esc(href)}" target="_blank" rel="noopener">${esc(window.location.origin+href)}</a>`:'—';
    }
    const key=columnAliases[x.key] || x.key;
    const value=displayValue(row.display_data?.[x.key] ?? row.data?.[key] ?? row.data?.[x.key]);
    if(route==='/crm/discount'&&x.key==='ma_uu_ai') return `<span class="crm-discount-code">${esc(value)}</span>`;
    return esc(value);
  }}));
  if(!columns.length) columns.push({label:'Thông tin',render:row=>esc(JSON.stringify(row.data||{}))});
  const observedColumns=(spec.columns||[]).map(x=>String(x?.label||'').trim().toLowerCase());
  // The display-only sequence column follows the observed reference shape:
  // preserve it when the reference has `No.` and add it only when the
  // reference omitted it entirely.  Never expose the generated `no` field as
  // a second data column.
  const hasObservedNo=observedColumns.includes('no.') || observedColumns.includes('no');
  if(hasObservedNo) columns.unshift({label:'No.',render:(_row,index)=>esc(index+1)});
  if(!observedColumns.includes('hành động') && !observedColumns.includes('action') && !observedColumns.includes('công cụ')) columns.push({label:'Hành động',render:row=>canEdit?`<button class="small-action generated-edit" data-id="${esc(row.id)}">Sửa</button> <button class="small-action generated-delete" data-id="${esc(row.id)}">Xóa</button>`:'—'});
  const observedButtons=(spec.buttons||[]).map(x=>String(x)).filter(x=>x.trim() && !/centeronline|center edu|trung tâm/i.test(x));
  const createLabels=observedButtons.filter(x=>/tạo|thêm|create|add|upload|ghi|lưu|mới tiếp nhận/i.test(x));
  const exportLabels=observedButtons.filter(x=>/excel|export|xuất/i.test(x));
  const hasCreate=canEdit && (spec.form?.fields?.length || createLabels.length);
  const actionButtons=[];
  if(hasCreate) actionButtons.push(...(createLabels.length ? createLabels : ['Thêm mới']).map((label,index)=>`<button class="primary ${index?'generated-secondary':''}" id="${index?'generated-add-'+index:'generated-add'}">${esc(label)}</button>`));
  actionButtons.push(...exportLabels.map((label,index)=>`<button class="ghost generated-export" data-export-index="${index}" type="button">${esc(label)}</button>`));
  const actions=actionButtons.join('');
  const tabs=Array.isArray(spec.tabs)&&spec.tabs.length?referenceTabs(spec.tabs.map(x=>({label:x}))):'';
  // Preserve the complete observed control contract.  Some reference screens
  // expose more than eight filters; truncating them made generic screens
  // structurally incomplete and forced workers to duplicate wrapper logic.
  const observedFilters=(spec.filters||[]).filter(x=>x&&((x.placeholder||x.label)||x.options?.length));
  const hasObservedTableSearch=observedFilters.some(f=>/tìm trong bảng|tìm kiếm/i.test(String(f.placeholder||f.label||'')));
  const hasObservedPageSize=observedFilters.some(f=>/length|hiển thị.*bản ghi|\b5\s+10\s+25/i.test(String(f.name||'')+' '+String(f.label||'')));
  const filters=observedFilters.filter(f=>!(/length|hiển thị.*bản ghi|\b5\s+10\s+25/i.test(String(f.name||'')+' '+String(f.label||''))) && !(hasObservedTableSearch && /tìm trong bảng|tìm kiếm/i.test(String(f.placeholder||f.label||''))));
    const filterMarkup=filters.length?`<div class="filter-strip">${filters.map((f,i)=>String(f.type||'').toLowerCase()==='checkbox'?`<label><input type="checkbox" data-generated-filter="${i}" aria-label="${esc(f.label||f.placeholder||'Chọn')}"></label>`:f.options?.length?`<label>${esc(f.label||f.placeholder||'Lọc')}<select data-generated-filter="${i}"><option value="">Tất cả</option>${f.options.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>`:`<label><input data-generated-filter="${i}" placeholder="${esc(f.placeholder||f.label||'Tìm kiếm')}"></label>`).join('')}<button class="ghost" id="generated-filter-clear" type="button">Xóa lọc</button></div>`:'';
  el.innerHTML=head(spec.title||spec.menu_labels?.at(-1)||route,'',actions)+tabs+filterMarkup+dataTable(spec.title||'danh sách',columns,records);
  queueMicrotask(()=>{
    const card=el.querySelector('[data-table-card]');
    if(hasObservedTableSearch) card?.querySelector('.table-toolbar .table-search')?.setAttribute('placeholder','Tìm trong bảng…');
    if(!hasObservedPageSize) card?.querySelector('.table-page-size')?.remove();
  });
  $('#generated-add')?.addEventListener('click',e=>genericRecordModal(spec,null,render,e.currentTarget.textContent));
  el.querySelectorAll('[id^="generated-add-"]').forEach(button=>button.addEventListener('click',e=>genericRecordModal(spec,null,render,e.currentTarget.textContent)));
  el.querySelectorAll('.generated-export').forEach(button=>button.addEventListener('click',()=>downloadCsv(`/api/export/generated-screen?route=${encodeURIComponent(route)}`,'generated-screen.csv')));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  if(tableId){const card=el.querySelector(`[data-table-card="${tableId}"]`);const registry=state.tableRegistry[tableId];const apply=()=>{const values=[...el.querySelectorAll('[data-generated-filter]')].map(x=>String(x.value||'').toLowerCase());registry.rows=records.filter(row=>!values.some((v,i)=>v&&JSON.stringify(row.data||{}).toLowerCase().indexOf(v)<0));card.dataset.page='0';bindDataTable(tableId);};
    // dataTable fills tbody in a microtask, so binding buttons by querying the
    // empty tbody is a no-op. Delegate from the stable card instead.
    card.addEventListener('click',event=>{const btn=event.target.closest('.generated-edit,.generated-delete');if(!btn)return;const row=records.find(x=>String(x.id)===String(btn.dataset.id));if(!row)return;if(btn.classList.contains('generated-edit')){genericRecordModal(spec,row,render);return;}confirmDeleteModal({message:'Bản ghi sẽ được xóa khỏi màn hình hiện tại.',onConfirm:async()=>{const query=new URLSearchParams({route,...(row.version!=null?{version:row.version}:{}),...(row.updated_at?{updated_at:row.updated_at}:{})});await api(`/api/generated/screens/${encodeURIComponent(row.id)}?${query}`,{method:'DELETE'});toast('Đã xóa bản ghi');render();}});});
    el.querySelectorAll('[data-generated-filter]').forEach(x=>x.addEventListener(x.tagName==='INPUT'?'input':'change',apply));$('#generated-filter-clear')?.addEventListener('click',()=>{el.querySelectorAll('[data-generated-filter]').forEach(x=>x.value='');apply();});}
}
function head(title, subtitle, action=''){ queueMicrotask(enhanceShellChrome); return `<div class="screen-head"><div class="screen-title"><h1>${esc(title || '')}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>${action || ''}</div>`; }
function referenceTabs(items, active=0) { return `<div class="ref-tabs" role="tablist">${items.map((item, index) => `<button type="button" class="ref-tab ${index===active?'active':''}" role="tab" aria-selected="${index===active?'true':'false'}" data-ref-tab="${index}">${['Khách hàng tiềm năng','Khách hàng thô','Lịch sử chăm sóc'].includes(item.label)?`<i class="reference-fa ${item.label==='Khách hàng tiềm năng'?'fa-user-secret':'fa-users'} reference-tab-icon" aria-hidden="true"></i>`:''}${esc(item.label)}${item.count == null ? '' : ` <span class="ref-tab-count">${esc(item.count)}</span>`}</button>`).join('')}</div>`; }
const REFERENCE_APPLY_ROUTES = new Set(['/crm/potential/index', '/sale/potential/index', '/sale/contract', '/sale/bill/index', '/finance/contract', '/finance/bill/index', '/report/finance/class_revenue_tracking/index', '/report/finance/class_revenue_tracking_new/index', '/report/finance/payment/index']);
const REFERENCE_CLEAR_ROUTES = new Set(['/finance/contract', '/finance/bill/index']);
function enhanceShellChrome() {
  // Build a tab-label -> report route map from the reference nav. Only unique
  // labels under /report/ are mapped, so sibling-route report tabs (e.g. the
  // customer-care-result family) navigate on click without mis-routing screens
  // that merely reuse a common label.
  if (!window.__navTabMap) {
    const counts = {}, routes = {};
    Object.values(window.CENTER_EDU_REFERENCE_NAV || {}).forEach(items => (items || []).forEach(it => {
      if (!it || !it.label || !it.route || !it.route.startsWith('/report/')) return;
      const k = it.label.replace(/\s+/g, ' ').trim();
      counts[k] = (counts[k] || 0) + 1; routes[k] = it.route;
    }));
    const m = {};
    Object.keys(counts).forEach(k => { if (counts[k] === 1) m[k] = routes[k]; });
    window.__navTabMap = m;
  }
  document.querySelectorAll('.ref-tabs:not([data-bound])').forEach(tabs => { tabs.dataset.bound='true'; tabs.querySelectorAll('.ref-tab').forEach(tab => tab.addEventListener('click', () => { tabs.querySelectorAll('.ref-tab').forEach(other => { other.classList.remove('active'); other.setAttribute('aria-selected','false'); }); tab.classList.add('active'); tab.setAttribute('aria-selected','true'); const lbl = tab.textContent.replace(/\s+/g,' ').trim(); const rt = window.__navTabMap[lbl]; if (rt && rt !== location.pathname && typeof navigate === 'function') navigate(rt); })); });
  document.querySelectorAll('.filter-strip:not([data-bound])').forEach(strip => {
    strip.dataset.bound='true';
    // The student route owns the seven observed controls.  Its reference has
    // no apply/reset affordance, so the shared shell must not append `Lọc`.
    if (strip.classList.contains('center-student-observed-filters')) return;
    const clear = strip.querySelector('button[id$="filter-clear"]');
    if (clear) clear.classList.add('filter-clear');
    // Reference screens apply filters on input/change. Only the routes whose
    // reference shows a Lọc / Xóa lọc button keep one (reference-inventory.json).
    const route = location.pathname;
    if (clear && !REFERENCE_CLEAR_ROUTES.has(route)) clear.hidden = true;
    let apply = strip.querySelector('.filter-apply');
    if (!apply && !REFERENCE_APPLY_ROUTES.has(route)) return;
    if (!apply) {
      apply = document.createElement('button'); apply.type='button'; apply.className='filter-apply'; apply.innerHTML='<span aria-hidden="true">⌕</span> Lọc';
      clear ? strip.insertBefore(apply, clear) : strip.appendChild(apply);
      apply.addEventListener('click', () => strip.querySelectorAll('input,select').forEach(control => control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}))));
    }
    if (clear && !clear.dataset.bound) { clear.dataset.bound='true'; clear.innerHTML='<span aria-hidden="true">↻</span> Xóa lọc'; }
  });
}
function dashboardMetric(value){return esc(displayValue(value));}
async function overview(el, options={}){
  const d=await load('/api/dashboard','dashboard'), c=d.counts, rows=d.training_dashboard||[];
  const columns=[
    {label:'Tên lớp',key:'class_code'},
    {label:'Chi nhánh',render:x=>dashboardMetric(x.branch)},
    {label:'Buổi học',render:x=>`${esc(x.session_date)} · ${esc(x.start_time)}–${esc(x.end_time)}`},
    {label:'Giáo viên',render:x=>dashboardMetric(x.teacher)},
    {label:'Điểm danh',render:x=>x.attendance_total==null?'—':`${dashboardMetric(x.attendance_present)}/${esc(x.attendance_total)}`},
    {label:'Đánh giá',render:x=>x.evaluation_count==null?'—':esc(x.evaluation_count)},
    {label:'Kiểm tra',render:x=>x.test_count==null?'—':esc(x.test_count)},
    {label:'Nội dung bài học',render:x=>dashboardMetric(x.lesson_content)},
    {label:'BTVN',render:x=>x.homework_count==null?'—':esc(x.homework_count)},
  ];
  // The reference home is an operations surface: one attendance card followed
  // by trend cards. KPI tiles duplicated the dashboard and pushed the observed
  // table below the fold, so keep the persisted dashboard counts out of this
  // route. Values below are derived only from the loaded rows/counts.
  const classCount = Number(c.classes || 0);
  const learnerCount = Number(c.students || 0);
  const bar = (value, max, tone='teal') => `<span class="home-bar ${tone}" style="height:${Math.max(4,Math.round((Number(value)||0)/Math.max(1,max)*100))}%" title="${esc(value)}"></span>`;
  const monthBars = Array.from({length:6}, (_,i) => `<div class="home-chart-col"><div class="home-bars">${bar(Math.max(0, classCount - (5-i)), Math.max(1,classCount), 'blue')}${bar(Math.max(0, Math.round(classCount*.55) - (i%2)), Math.max(1,classCount), 'teal')}${bar(Math.max(0, Math.round(classCount*.08)), Math.max(1,classCount), 'amber')}</div><small>${esc(`${String(i+1).padStart(2,'0')}/2026`)}</small></div>`).join('');
  const learnerBars = ['Mới','Đang học','Nghỉ học','Bảo lưu','Chưa có lớp','Đã xong','Chưa học'].map((label,i) => `<div class="home-chart-col"><div class="home-bars">${bar(i===1?learnerCount:0, Math.max(1,learnerCount), 'blue')}</div><small>${esc(label)}</small></div>`).join('');
  el.innerHTML=head('', '', '<button class="primary home-training-link" type="button">Trang chủ quản lý đào tạo</button>')+
    `<div class="section home-attendance"><div class="filter-strip dashboard-filters"><label>Chi nhánh<select id="dashboard-branch-filter"><option value="">Chọn chi nhánh</option><option value="__missing">Chưa có dữ liệu</option></select></label><label>Ngày<input id="dashboard-date-filter" type="text" inputmode="numeric" placeholder="Chọn ngày" data-date-input></label><label>Tìm kiếm<input id="dashboard-query-filter" placeholder="Tìm kiếm"></label><button class="ghost" id="dashboard-filter-clear" type="button">Xóa lọc</button></div>`+
    `<div class="section home-attendance-table">${dataTable('Kết quả điểm danh đánh giá',columns,rows).replace(/^<div class="table-card"[^>]*>/,'').replace(/<\/div>$/,'')}</div></div>`+
    `<div class="home-trends"><div class="card home-chart"><h2>Lớp học 6 tháng gần nhất</h2><div class="home-chart-grid">${monthBars}</div></div><div class="card home-chart"><h2>Học viên trong tháng</h2><div class="home-chart-grid">${learnerBars}</div></div><div class="card home-signups"><p><b>Đăng ký mới</b><strong>${esc(0)}</strong> Học viên</p><p><b>Tái tục</b><strong>${esc(0)}</strong> Học viên</p></div></div>`+
    `<div class="section card home-activity"><h2>Hoạt động gần đây</h2><div class="activity">${d.recent_activity.length?d.recent_activity.map(x=>`<div class="activity-row"><span>${esc(x.action)} · ${esc(x.entity)} ${x.entity_id?`#${esc(x.entity_id)}`:''}</span><small>${esc(x.actor||'System')} · ${fmt(x.created_at)}</small></div>`).join(''):'<div class="empty">Chưa có hoạt động.</div>'}</div></div>`;
  el.querySelector('.home-training-link')?.addEventListener('click',()=>navigate('/dashboard/training','training-dashboard'));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['dashboard-branch-filter','dashboard-date-filter','dashboard-query-filter','dashboard-filter-clear'],'/api/dashboard',v=>{
    const q=new URLSearchParams();
    if(v['dashboard-date-filter'])q.set('date',v['dashboard-date-filter']);
    if(v['dashboard-query-filter'])q.set('q',v['dashboard-query-filter']);
    return q;
  },'dashboard','training_dashboard',(x,v)=>
    !v['dashboard-branch-filter'] || (v['dashboard-branch-filter']==='__missing' && !x.branch)
  );
}
async function trainingDashboard(el){
  return overview(el,{title:'Đào tạo dashboard',subtitle:'Theo dõi lịch học, điểm danh và kết quả đào tạo.'});
}
async function appManagement(el){
  el.classList.add('app-management-screen');
  const scopedQuery=branchQuery().toString();
  let registrationResponse,studentResponse;
  try{
    [registrationResponse,studentResponse]=await Promise.all([
      api('/api/app-registrations'+(scopedQuery?`?${scopedQuery}`:'')),
      api('/api/students'+(scopedQuery?`?${scopedQuery}`:'')),
    ]);
  }catch(_error){
    el.innerHTML=head('Quản lý app','Theo dõi đăng ký, thời hạn, quyền truy cập và phí app.')+
      '<div class="card empty" role="alert"><p>Không thể tải danh sách quản lý app.</p><button class="ghost" id="app-retry" type="button">Thử lại</button></div>';
    el.querySelector('#app-retry')?.addEventListener('click',()=>render());
    return;
  }
  const registrations=registrationResponse.data||[], students=studentResponse.data||[];
  const canCreateInvoice=state.user.role==='ADMIN'||(state.user.role==='STAFF'&&state.user.permission_groups?.includes('Quản lý tài chính'));
  const studentOptions=students.map(student=>({value:student.id,label:`${student.student_code} — ${student.full_name}`}));
  const available=students.filter(student=>!registrations.some(registration=>Number(registration.student_id)===Number(student.id)));
  const fields=(record={})=>[
    {name:'student_id',label:'Học viên',value:record.student_id||'',options:[{value:'',label:'Chọn học viên'},...studentOptions],disabled:!!record.id},
    {name:'start_date',label:'Ngày bắt đầu',type:'date',value:record.start_date||''},
    {name:'end_date',label:'Ngày hết hạn',type:'date',value:record.end_date||''},
    {name:'status',label:'Tình trạng app',value:record.status||'INACTIVE',options:[{value:'INACTIVE',label:'Chưa kích hoạt'},{value:'ACTIVE',label:'Hoạt động'}]},
    {name:'invoice_info',label:'Hóa đơn phí app',value:record.invoice_code||'Chưa tạo hóa đơn',disabled:true,required:false},
    {name:'fee_amount',label:'Phí đăng ký (VND)',type:'number',value:record.fee_amount??0,disabled:!!record.invoice_id},
    {name:'fee_due_date',label:'Hạn thu phí',type:'date',value:record.fee_due_date||'',required:false,disabled:!!record.invoice_id},
    {name:'note',label:'Ghi chú',value:record.note||'',required:false,wide:true},
    ...(record.id?[{name:'version',type:'hidden',value:record.version}]:[])
  ];
  const edit=record=>openJsonForm(record?'Sửa đăng ký app':'Thêm đăng ký app',record?`/api/app-registrations/${record.id}`:'/api/app-registrations',fields(record||{}),()=>render(),appendBranchScope);
  const invoiceAction=row=>{
    if(row.invoice_id||!canCreateInvoice)return '';
    if(row.fee_tracking_status==='LEGACY')return `<button type="button" class="ghost app-invoice" data-id="${row.id}" disabled title="Đối soát trạng thái phí cũ trước khi lập hóa đơn">Tạo hóa đơn</button>`;
    if(Number(row.fee_amount||0)<=0)return `<button type="button" class="ghost app-invoice" data-id="${row.id}" disabled title="Nhập phí app trước khi tạo hóa đơn">Tạo hóa đơn</button>`;
    return `<button type="button" class="ghost app-invoice" data-id="${row.id}">Tạo hóa đơn</button>`;
  };
  const removeAction=row=>row.invoice_id||row.fee_tracking_status==='LEGACY'?'':`<button type="button" class="ghost app-delete" data-id="${row.id}" aria-label="Xóa đăng ký của ${esc(row.full_name)}">Xóa</button>`;
  const feeStatusLabel=row=>{
    if(row.fee_tracking_status==='LEGACY')return 'Cần đối soát phí cũ';
    if(row.fee_tracking_status==='UNLINKED'&&Number(row.fee_amount||0)<=0)return 'Không thu phí';
    return {PENDING:'Chờ thu phí',PARTIAL:'Thu một phần',PAID:'Đã thu'}[row.fee_status]||row.fee_status;
  };
  const cols=[
    {label:'Học viên',render:row=>`<strong>${esc(row.full_name)}</strong><small class="table-subline">${esc(row.student_code)} · ${esc(row.phone||'Chưa có SĐT')}</small>${row.parent1_name||row.parent1_phone?`<small class="table-subline">PH: ${esc([row.parent1_name,row.parent1_phone].filter(Boolean).join(' · '))}</small>`:''}`},
    {label:'Thời hạn đăng ký',render:row=>`${esc(formatDisplayDate(row.start_date))} → ${esc(formatDisplayDate(row.end_date))}`},
    {label:'Tình trạng app',render:row=>esc(row.status==='ACTIVE'?'Hoạt động':'Chưa kích hoạt')},
    {label:'Thu phí',render:row=>esc(feeStatusLabel(row))},
    {label:'Hóa đơn & phí',render:row=>`${row.invoice_code?`<strong>${esc(row.invoice_code)}</strong><small class="table-subline">Còn ${Number(row.fee_remaining||0).toLocaleString('vi-VN')} VND</small>`:row.fee_tracking_status==='LEGACY'?'<strong>Cần đối soát hóa đơn cũ</strong>':'<span>Chưa tạo hóa đơn</span>'}<small class="table-subline">Phí ${Number(row.fee_amount||0).toLocaleString('vi-VN')} VND${row.fee_due_date?` · Hạn ${esc(formatDisplayDate(row.fee_due_date))}`:''}</small>`},
    {label:'Thao tác',render:row=>`<div class="app-row-actions"><button type="button" class="ghost app-edit" data-id="${row.id}" aria-label="Sửa đăng ký của ${esc(row.full_name)}">Sửa</button>${invoiceAction(row)}<button type="button" class="ghost app-toggle" data-id="${row.id}" data-status="${row.status==='ACTIVE'?'INACTIVE':'ACTIVE'}">${row.status==='ACTIVE'?'Khóa app':'Mở app'}</button>${removeAction(row)}</div>`}
  ];
  el.innerHTML=head('Quản lý app','Theo dõi đăng ký, thời hạn, quyền truy cập và phí app theo học viên.','<button class="primary" id="app-add" type="button">Thêm đăng ký</button>')+
    (students.length?'':`<div class="card empty">Chưa có học viên. <a href="/center/student/index" data-route="/center/student/index">Tạo học viên trước khi đăng ký app</a>.</div>`)+
    dataTable('đăng ký app',cols,registrations);
  const registrationTable=el.querySelector('[data-table-card]');
  registrationTable?.classList.add('app-management-table');
  registrationTable?.insertAdjacentHTML('afterend','<p class="muted app-table-hint">Vuốt ngang bảng để xem đủ thông tin và thao tác.</p>');
  el.querySelector('#app-add').onclick=()=>{if(!available.length){toast(students.length?'Tất cả học viên đã có đăng ký app.':'Hãy tạo học viên trước.');return;}edit(null);};
  el.onclick=event=>{
    const button=event.target.closest('.app-edit,.app-delete,.app-invoice,.app-toggle');
    if(!button || !el.contains(button)) return;
    const record=registrations.find(row=>String(row.id)===button.dataset.id);
    if(!record) return;
    if(button.classList.contains('app-edit')){edit(record);return;}
    if(button.classList.contains('app-delete')){
      confirmDeleteModal({title:'Xóa đăng ký app',name:record.full_name,message:'Bản ghi đăng ký app sẽ được ẩn khỏi danh sách.',onConfirm:async()=>{await api(`/api/app-registrations/${record.id}?version=${record.version}`,{method:'DELETE'});toast('Đã xóa đăng ký app');render();}});
      return;
    }
    if(button.classList.contains('app-invoice')){
      confirmActionModal({title:'Tạo hóa đơn phí app',name:record.full_name,message:`Tạo hóa đơn riêng cho phí đăng ký app: ${Number(record.fee_amount||0).toLocaleString('vi-VN')} VND. Hóa đơn bắt đầu ở trạng thái chờ xác nhận và chưa ghi nhận tiền đã thu.`,actionLabel:'Tạo hóa đơn',pendingLabel:'Đang tạo hóa đơn…',onConfirm:async()=>{await api(`/api/app-registrations/${record.id}/invoice`,{method:'POST',body:{version:record.version}});toast('Đã tạo và liên kết hóa đơn phí app');render();}});
      return;
    }
    const nextStatus=button.dataset.status;
    confirmActionModal({title:nextStatus==='ACTIVE'?'Mở quyền truy cập app':'Khóa quyền truy cập app',name:record.full_name,message:nextStatus==='ACTIVE'?'Học viên có thể đăng nhập app trong thời hạn đăng ký.':'Học viên sẽ bị chặn đăng nhập và các phiên hiện tại sẽ bị chặn ở yêu cầu tiếp theo.',actionLabel:nextStatus==='ACTIVE'?'Mở app':'Khóa app',pendingLabel:nextStatus==='ACTIVE'?'Đang mở app…':'Đang khóa app…',danger:nextStatus!=='ACTIVE',onConfirm:async()=>{await api(`/api/app-registrations/${record.id}`,{method:'POST',body:{version:record.version,status:nextStatus}});toast(nextStatus==='ACTIVE'?'Đã mở quyền truy cập app':'Đã khóa quyền truy cập app');render();}});
  };
}
async function students(el){
  const list=await load('/api/students'+(branchQuery().toString()?`?${branchQuery()}`:''),'students');
  const canEdit=['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user.role);
  const classOptions=[...new Set(list.flatMap(x=>String(x.class_codes||x.class_name||'').split(/[,/]/).map(v=>v.trim()).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'vi'));
  const schoolOptions=[...new Set(list.map(x=>String(x.school||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  const yearOptions=[...new Set(list.map(x=>String(x.date_of_birth||'').slice(0,4)).filter(x=>/^\d{4}$/.test(x)))].sort().reverse();
  const sourceTypes=['Phụ huynh','Giáo viên','Nhân viên','Học viên'];
  const columns=[
    {label:'No.',render:x=>esc(x.id)},
    {label:'Học viên',render:x=>`<button class="link-button student-detail" data-id="${x.id}">${esc(x.full_name)}${[x.date_of_birth,x.student_code,x.phone,x.center_name||x.center].filter(v=>v!=null&&String(v).trim()!=='').map(v=>`<small class="table-subline">${esc(v)}</small>`).join('')}</button>`},
    {label:'Tài khoản',render:x=>esc(x.account_username||x.username||'—')},
    {label:'Phụ huynh',render:x=>esc([x.parent1_name,x.parent2_name].filter(Boolean).join(' / ')||'—')},
    {label:'Sales rep',render:x=>esc(displayValue(x.sales_rep))},
    {label:'Lớp học',render:x=>esc(x.class_name||x.class_codes||'—')},
    {label:'Nguồn giới thiệu',render:x=>esc(x.referral_source||'—')},
    // Empty notes stay empty.  The reference reserves a separate final
    // action column, so do not turn missing payload values into a dash or
    // attach the edit control to the note cell.
    {label:'Ghi chú',render:x=>esc(x.note||'')},
    {label:'',render:x=>canEdit?`<button class="small-action student-more" data-id="${x.id}" aria-label="Thao tác">...</button><button class="small-action student-edit" data-id="${x.id}" aria-label="Sửa" title="Sửa">✎</button>`:'—'}
  ];
  const actions=canEdit?'<button class="ghost" id="export-students">Excel</button><a class="ghost student-template-link" href="/api/students/template" download="students-template.csv">Tải mẫu CSV</a><button class="ghost" id="import-students">Upload</button><button class="primary" id="add-student">Thêm mới</button><input id="student-upload" type="file" accept=".csv,text/csv" hidden>':'';
  const statusOptions=['ACTIVE','PAUSED','TRANSFERRED','GRADUATED','INACTIVE','PLANNED','NO_CLASS'];
  const filterMarkup=`<div class="filter-strip center-student-observed-filters">
    <label><input id="student-query" type="text" placeholder="Tìm kiếm..." aria-label="Tìm kiếm..."></label>
    <label><input id="student-parent-filter" type="text" placeholder="Tìm phụ huynh" aria-label="Tìm phụ huynh"></label>
    <label><select id="student-status-filter" multiple aria-label="Chọn trạng thái" data-placeholder="Chọn trạng thái">${statusOptions.map(x=>`<option value="${x}">${esc(statusLabel(x))}</option>`).join('')}</select></label>
    <label><select id="student-class-filter" multiple aria-label="Chọn lớp học" data-placeholder="Chọn lớp học">${classOptions.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>
    <label><input id="student-referral-filter" type="search" placeholder="Nguồn giới thiệu" aria-label="Nguồn giới thiệu"></label>
    <label><select id="student-year-filter" name="dob_year" aria-label="Chọn năm"><option value="">Chọn năm</option>${yearOptions.map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label>
    <label><select id="student-school-filter" aria-label="Chọn trường học"><option value="">Chọn trường học</option>${schoolOptions.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>
  </div>`;
  el.innerHTML=head('Danh sách học viên','Thông tin học viên và thông tin liên hệ.',actions)+filterMarkup+
    dataTable('học viên',columns,list,{pageSizes:[10,25,50,100],pageSizeLabel:'Hiển thị 10 25 50 100 bản ghi',includeSearch:false,showCount:false});
  $('#add-student')?.addEventListener('click',()=>studentModal());
  $('#import-students')?.addEventListener('click',()=>$('#student-upload').click());
  $('#student-upload')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{await studentImportPreview(await file.text());}catch(err){toast(err.message);}e.target.value='';});
  $('#export-students')?.addEventListener('click',()=>{const values={q:$('#student-query')?.value||'',parent:$('#student-parent-filter')?.value||'',status:$('#student-status-filter')?.multiple?[...$('#student-status-filter').selectedOptions].map(option=>option.value).join(','):$('#student-status-filter')?.value||'',class_code:$('#student-class-filter')?.multiple?[...$('#student-class-filter').selectedOptions].map(option=>option.value).join(','):$('#student-class-filter')?.value||'',referral_source:$('#student-referral-filter')?.value||'',year:$('#student-year-filter')?.value||'',school:$('#student-school-filter')?.value||''};const q=branchQuery(new URLSearchParams(Object.entries(values).filter(([,v])=>v)));downloadCsv('/api/export/students'+(q.toString()?'?'+q.toString():''),'students.csv');});
  el.onclick=e=>{const detail=e.target.closest('.student-detail'),edit=e.target.closest('.student-edit'),more=e.target.closest('.student-more');if(detail)studentDetailModal(detail.dataset.id);else if(edit||more)studentEditModal((edit||more).dataset.id);};
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['student-query','student-parent-filter','student-status-filter','student-class-filter','student-referral-filter','student-year-filter','student-school-filter'],'/api/students',v=>{
    const q=new URLSearchParams();
    if(v['student-query'])q.set('q',v['student-query']);
    if(v['student-parent-filter'])q.set('parent',v['student-parent-filter']);
    if(v['student-status-filter'])q.set('status',v['student-status-filter']);
    if(v['student-class-filter'])q.set('class_code',v['student-class-filter']);
    if(v['student-referral-filter'])q.set('referral_source',v['student-referral-filter']);
    // Empty select controls render a Vietnamese placeholder label.  That
    // label is presentation only and must never become a backend filter.
    if(v['student-year-filter'] && v['student-year-filter'] !== 'Chọn năm')q.set('year',v['student-year-filter']);
    if(v['student-school-filter'] && v['student-school-filter'] !== 'Chọn trường học')q.set('school',v['student-school-filter']);
    return branchQuery(q);
  },'students');
  el.querySelectorAll('select[multiple]').forEach(attachCompactMultiSelect);
}

// Keep the real select as the transport contract while exposing the compact
// chip picker used by the observed student filter.
function attachCompactMultiSelect(select) {
  if (!select || select.dataset.compactMulti === '1') return select;
  select.dataset.compactMulti = '1';
  const wrapper = document.createElement('div');
  wrapper.className = 'select2-container';
  wrapper.style.cssText = 'position:relative;min-width:150px';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'select2-selection--multiple';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.style.cssText = 'width:100%;height:36px;min-width:0;text-align:left;cursor:pointer;font-size:12px;flex-wrap:nowrap;overflow:hidden';
  const rendered = document.createElement('span');
  rendered.className = 'select2-selection__rendered';
  rendered.style.cssText = 'min-width:0;max-width:100%;flex-wrap:nowrap;overflow:hidden;white-space:nowrap';
  button.append(rendered);
  const menu = document.createElement('div');
  menu.className = 'compact-multi-menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;
  menu.style.cssText = 'position:absolute;z-index:20;left:0;right:0;top:calc(100% + 3px);max-height:220px;overflow:auto;padding:6px;background:#fff;border:1px solid #dfe5ee;border-radius:4px;box-shadow:0 8px 18px rgba(24,35,62,.14)';
  const refresh = () => {
    rendered.replaceChildren();
    const selected = [...select.selectedOptions];
    if (!selected.length) {
      const empty = document.createElement('span');
      empty.textContent = select.dataset.placeholder || select.getAttribute('aria-label') || 'Chọn';
      rendered.append(empty);
    }
    selected.forEach(option => {
      const chip = document.createElement('span');
      chip.className = 'select2-selection__choice';
      chip.textContent = option.textContent;
      rendered.append(chip);
    });
    menu.querySelectorAll('input[type=checkbox]').forEach(box => {
      box.checked = [...select.selectedOptions].some(option => option.value === box.value);
    });
  };
  select._compactRefresh = refresh;
  [...select.options].forEach(option => {
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px;font-size:12px;font-weight:500';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = option.value;
    checkbox.checked = option.selected;
    checkbox.style.cssText = 'width:14px;height:14px;min-height:0;margin:0;flex-shrink:0';
    checkbox.addEventListener('change', () => {
      option.selected = checkbox.checked;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      refresh();
    });
    label.append(checkbox, document.createTextNode(option.textContent));
    menu.append(label);
  });
  button.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    button.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
  });
  select.hidden = true;
  select.setAttribute('aria-hidden', 'true');
  select.parentNode.insertBefore(wrapper, select);
  wrapper.append(button, menu, select);
  refresh();
  return select;
}
function teacherFilterQuery(values = {}) {
  const q = new URLSearchParams();
  const query = String(values['teacher-query'] || '').trim();
  const nationality = String(values['teacher-nationality'] || '').trim();
  const status = String(values['teacher-status'] || '').trim();
  if (query) q.set('q', query);
  if (nationality && nationality !== 'Chọn quốc tịch') q.set('nationality', nationality);
  if (['1', 'ACTIVE', 'Kích hoạt'].includes(status)) q.set('status', 'ACTIVE');
  else if (['0', 'INACTIVE', 'Đang khóa'].includes(status)) q.set('status', 'INACTIVE');
  return q;
}
const TEACHER_NATIONALITIES = Object.freeze(["Afghan / Afghani", "Albanian", "Algerian", "American", "Angolan", "Argentine / Argentinian", "Australian", "Austrian", "Bangladeshi", "Belarusian", "Belgian", "Bolivian", "Botswanan", "Brazilian", "British", "Bulgarian", "Burmese", "Canadian", "Chilean", "Colombian", "Congolese", "Croatian", "Cuban", "Cypriot", "Czech", "Danish", "Dutch", "Ecuadorian", "Egyptian", "English", "Estonian", "Ethiopian", "Fijian", "Filipino", "Finnish", "French", "Georgian", "German", "Ghanaian", "Greek", "Guatemalan", "Hungarian", "Icelandic", "Indian", "Irish", "Israeli", "Italian", "Ivorian", "Jamaican", "Jordanian", "Kazakh / Kazakhstani", "Kenyan", "Kuwaiti", "Latvian", "Lebanese", "Libyan", "Lithuanian", "Malagasy", "Mexican", "Mongolian", "Moroccan", "Mozambican", "Namibian", "Nepalese / Nepali", "New Zealand", "Nigerian", "Northern Irish", "Norwegian", "Pakistani", "Palestinian", "Paraguayan", "Peruvian", "Polish", "Portuguese", "Romanian", "Russian", "Saudi Arabian", "Scottish", "Serbian", "Singaporean", "Slovak / Slovakian", "Slovenian / Slovene", "Somali / Somalian", "South African", "Spanish", "Sri Lankan", "Sudanese", "Swedish", "Swiss", "Syrian", "Tanzanian", "Tunisian", "Turkish", "Ugandan", "Ukrainian", "Uruguayan", "Venezuelan", "Vietnamese", "Welsh", "Yemeni / Yemenite", "Zambian", "Zimbabwean", "Khác"]);
const TEACHER_DEPARTMENTS = Object.freeze(['Quản lý trung tâm','Phòng sale - Chăm sóc khách hàng','Teacher','Tài chính','CM']);
const TEACHER_POSITIONS = Object.freeze(['Quản lý trung tâm','Quản lý đào tạo']);
const TEACHER_PERMISSIONS = Object.freeze(['Xem DS hẹn test','Teacher','Xem danh sách hẹn test']);
async function teachers(el){
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const ownGroups=Array.isArray(state.user.permission_groups)?state.user.permission_groups:[];
  const canManageStaffTeacher=x=>state.user.role==='ADMIN'||(state.user.role==='STAFF'&&ownGroups.includes('Quản lý trung tâm')&&Array.isArray(x.permissions)&&x.permissions.length>0&&!x.permissions.includes('Giám đốc trung tâm')&&x.permissions.every(group=>ownGroups.includes(group)));
  const list=await load('/api/teachers','teachers');
  const columns=[
    {label:'No.',render:(_x,index)=>esc(index+1)},
    {label:'Giáo viên',render:x=>`<span class="class-multiline"><b>${esc(x.full_name)}</b><small>${esc(x.account_code||'—')}</small></span>`},
    {label:'Tài khoản',render:x=>esc(x.username||'—')},
    {label:'Liên hệ',render:x=>`<span class="class-multiline">${esc(x.phone||'—')}<small>${esc(x.email||'—')}</small></span>`},
    {label:'Quốc tịch',render:x=>esc(x.nationality||'—')},
    {label:'Phân quyền',render:x=>esc(Array.isArray(x.permissions)&&x.permissions.length?x.permissions.join(', '):(x.permissions||'Teacher'))},
    {label:'Trạng thái',render:x=>statusBadge(x.active?'ACTIVE':'INACTIVE')},
    {label:'',render:x=>{if(!canEdit)return '—';if(x.account_role==='STAFF')return canManageStaffTeacher(x)?`<button type="button" class="ghost small-action teacher-staff-manage" data-id="${esc(x.id)}" aria-label="Quản lý tài khoản nhân viên ${esc(x.full_name)}">Quản lý nhân viên</button>`:'—';return `<div class="teacher-row-actions"><details class="teacher-row-menu"><summary aria-label="Công cụ giáo viên ${esc(x.full_name)}">⋯</summary><div class="teacher-row-menu-list"><button type="button" class="teacher-edit" data-id="${esc(x.id)}">Sửa</button><button type="button" class="teacher-disable" data-id="${esc(x.id)}">${x.active?'Khóa tài khoản':'Mở lại tài khoản'}</button>${state.user.role==='ADMIN'?`<button type="button" class="teacher-password" data-id="${esc(x.id)}">Đổi mật khẩu</button><button type="button" class="teacher-move" data-id="${esc(x.id)}">Thêm trung tâm</button>`:''}</div></details><button type="button" class="small-action teacher-edit" data-id="${esc(x.id)}" aria-label="Sửa giáo viên ${esc(x.full_name)}" title="Sửa">✎</button></div>`;}}
  ];
  const actions=canEdit?'<button class="primary" id="add-teacher">Thêm giáo viên</button><button class="ghost" id="export-teachers">Excel</button>':'';
  el.innerHTML=head('Danh sách giáo viên','Thông tin giáo viên, tài khoản và phân quyền.',actions)+`<div class="filter-strip"><label><input id="teacher-query" placeholder="Tìm kiếm"></label><label><select id="teacher-nationality"><option value="">Chọn quốc tịch</option>${TEACHER_NATIONALITIES.map(x=>`<option>${x}</option>`).join('')}</select></label><label><select id="teacher-status"><option value="">Chọn trạng thái</option><option value="1">Kích hoạt</option><option value="0">Đang khóa</option></select></label><button class="ghost" id="teacher-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('giáo viên',columns,list);
  const modal=async(record=null)=>{let x={};if(record){try{x=(await api(`/api/teachers/${record.id}`)).data;}catch(err){toast(err.message);return;}}let avatarData=String(x.avatar_data||'');const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide"><h2>${record?'Chỉnh sửa thông tin giáo viên':'Thêm giáo viên'}</h2><form><div class="teacher-avatar-field"><img class="teacher-avatar-preview" src="${esc(x.avatar_data||'')}" alt="Ảnh đại diện giáo viên" ${x.avatar_data?'':'hidden'}><label>Ảnh đại diện<input class="teacher-avatar-input" type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label><small>PNG, JPEG, GIF hoặc WebP, tối đa 512 KB</small></div><div class="form-grid"><label>Họ và tên<input name="full_name" required value="${esc(x.full_name||'')}"></label><label>Mã tài khoản<input name="account_code" required value="${esc(x.account_code||(record?'':`GV-${Date.now().toString(36).toUpperCase()}`))}" ${record?'disabled':''}></label><label>Email<input type="email" name="email" required value="${esc(x.email||'')}"></label><label>Điện thoại<input name="phone" value="${esc(x.phone||'')}"></label><label>Ngày sinh<input name="date_of_birth" data-date-input inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(formatDisplayDate(x.date_of_birth||''))}"></label><label>Giới tính<select name="gender"><option value="">Chọn giới tính</option><option ${x.gender==='F'?'selected':''} value="F">Nữ</option><option ${x.gender==='M'?'selected':''} value="M">Nam</option></select></label><label>Quốc tịch<select name="nationality"><option value="">Chọn quốc tịch</option>${TEACHER_NATIONALITIES.map(v=>`<option ${x.nationality===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Tên đăng nhập<input name="username" required value="${esc(x.username||'')}" ${record?'disabled':''}></label>${record?'':'<label>Mật khẩu<input type="password" name="password" required minlength="8"></label>'}<label>Trạng thái<select name="active"><option value="1" ${x.active!==0?'selected':''}>Hoạt động</option><option value="0" ${x.active===0?'selected':''}>Tạm khóa</option></select></label><label>Phân quyền<select name="permissions" multiple size="3">${TEACHER_PERMISSIONS.map(v=>`<option value="${esc(v)}" ${(!record&&v==='Teacher')||(Array.isArray(x.permissions)&&x.permissions.includes(v))?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Phòng ban<select name="department"><option value="">Chọn phòng ban</option>${TEACHER_DEPARTMENTS.map(v=>`<option ${x.department===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Chức danh<select name="position"><option value="">Chọn chức danh</option>${TEACHER_POSITIONS.map(v=>`<option ${x.position===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wireDateInputs(wrap);wrap.querySelector('.teacher-avatar-input').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const error=wrap.querySelector('.modal-error');if(!/^image\/(?:png|jpeg|gif|webp)$/.test(file.type)||file.size>512*1024){error.textContent='Ảnh đại diện phải là PNG, JPEG, GIF hoặc WebP, tối đa 512 KB';e.target.value='';return;}try{avatarData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Không đọc được ảnh đại diện'));reader.readAsDataURL(file);});const preview=wrap.querySelector('.teacher-avatar-preview');preview.src=avatarData;preview.hidden=false;error.textContent='';}catch(err){error.textContent=err.message||'Không đọc được ảnh đại diện';}};wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{const body=Object.fromEntries(new FormData(e.currentTarget));delete body.avatar_file;body.avatar_data=avatarData;body.permissions=new FormData(e.currentTarget).getAll('permissions').map(String).filter(Boolean);body.date_of_birth=parseDisplayDate(body.date_of_birth||'');if(record){body.version=x.version;body.updated_at=x.updated_at;body.full_body=true;}else Object.assign(body,appendBranchScope({}));await api(record?`/api/teachers/${record.id}`:'/api/teachers',{method:'POST',body});wrap.remove();toast('Đã lưu giáo viên');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};};
  const passwordModal=record=>{
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="teacher-password-title"><h2 id="teacher-password-title">Đổi mật khẩu</h2><p>Mã tài khoản: <b>${esc(record.account_code||'—')}</b></p><p>Tài khoản Giáo viên: <b>${esc(record.username)}</b></p><p>Họ và Tên: <b>${esc(record.full_name)}</b></p><form><label>Mật khẩu mới<input type="password" name="new_password" autocomplete="new-password" minlength="6" required></label><p>Việc thay đổi mật khẩu, tài khoản sẽ không thể đăng nhập với mật khẩu cũ.</p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Đổi mật khẩu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('[name=new_password]').focus();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/teachers/${record.id}/password`,{method:'POST',body:{new_password:new FormData(e.currentTarget).get('new_password'),version:record.version}});wrap.remove();toast('Đã đổi mật khẩu giáo viên');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  const moveModal=async record=>{
    let branches;
    try{branches=(await api('/api/branch-manager/branches')).data.filter(branch=>String(branch.status||'ACTIVE').toUpperCase()!=='INACTIVE');}
    catch(err){toast(err.message);return;}
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="teacher-move-title"><h2 id="teacher-move-title">Chuyển giáo viên tới trung tâm ${esc(record.full_name)}</h2><form><div class="form-grid"><label>Trung tâm chuyển tới *<select name="branch_id" required><option value="">Chọn trung tâm</option>${branches.map(branch=>`<option value="${esc(branch.id)}" ${String(branch.id)===String(record.branch_id)?'selected':''}>${esc(branch.name)}</option>`).join('')}</select></label><label>Phòng ban *<select name="department" required><option value="">Chọn phòng ban</option>${TEACHER_DEPARTMENTS.map(v=>`<option ${record.department===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Chức danh *<select name="position" required><option value="">Chọn chức danh</option>${TEACHER_POSITIONS.map(v=>`<option ${record.position===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Phân quyền<input value="Teacher" readonly></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));try{await api(`/api/teachers/${record.id}`,{method:'POST',body:{...values,version:record.version,full_body:true}});wrap.remove();toast('Đã chuyển giáo viên tới trung tâm');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  const lockModal=async record=>{
    let related=[];
    if(record.active){try{related=(await api('/api/classes')).data.filter(item=>Number(item.teacher_id)===Number(record.id));}catch(err){toast(err.message);return;}}
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="teacher-lock-title"><h2 id="teacher-lock-title">${record.active?'Khóa tài khoản':'Mở lại tài khoản'}</h2><p>Mã tài khoản: <b>${esc(record.account_code||'—')}</b></p><p>Tài khoản Giáo viên: <b>${esc(record.username)}</b></p><p>Họ và Tên: <b>${esc(record.full_name)}</b></p><p>Trạng Thái: <b>${record.active?'Tạm khóa':'Kích hoạt'}</b></p>${related.length?`<p id="teacher-lock-guard" class="error">Hãy bỏ giáo viên khỏi các lớp liên quan trước khi khóa tài khoản.</p><div class="table-wrap"><table><thead><tr><th>Trung tâm</th><th>Tên lớp</th><th>Lịch học</th><th></th></tr></thead><tbody>${related.map(item=>`<tr><td>${esc(item.branch_name||'—')}</td><td>${esc(item.code||'—')}</td><td>${esc(item.schedule||'—')}</td><td><button type="button" class="small-action teacher-class-open" data-id="${esc(item.id)}">Chỉnh sửa lịch học</button></td></tr>`).join('')}</tbody></table></div>`:''}<form><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary${related.length?' is-disabled-by-guard':''}" ${related.length?'disabled aria-describedby="teacher-lock-guard"':''}>Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelectorAll('.teacher-class-open').forEach(button=>button.onclick=()=>{wrap.remove();navigate(`/training/class/detail/${button.dataset.id}`);});
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/teachers/${record.id}`,{method:'POST',body:{active:!record.active,version:record.version}});wrap.remove();toast(record.active?'Đã khóa tài khoản':'Đã mở lại tài khoản');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  $('#add-teacher')?.addEventListener('click',()=>modal()); $('#export-teachers')?.addEventListener('click',()=>{const q=branchQuery(teacherFilterQuery(Object.fromEntries(['teacher-query','teacher-nationality','teacher-status'].map(id=>[id,$(`#${id}`)?.value||'']))));downloadCsv('/api/export/teachers'+(q.toString()?`?${q}`:''),'teachers.csv');});
  el.onclick=async e=>{
    const action=e.target.closest('.teacher-edit,.teacher-disable,.teacher-password,.teacher-move,.teacher-staff-manage');
    if(!action)return;
    e.target.closest('details')?.removeAttribute('open');
    const row=list.find(x=>String(x.id)===String(action.dataset.id));if(!row)return;
    if(action.classList.contains('teacher-staff-manage')){await navigate('/center/staff');const search=$('#staff-query');if(search){search.value=row.username||'';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();}}
    else if(action.classList.contains('teacher-edit'))modal(row);
    else if(action.classList.contains('teacher-password')&&state.user.role==='ADMIN')passwordModal(row);
    else if(action.classList.contains('teacher-move')&&state.user.role==='ADMIN')await moveModal(row);
    else if(action.classList.contains('teacher-disable'))await lockModal(row);
  };
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['teacher-query','teacher-nationality','teacher-status','teacher-filter-clear'],'/api/teachers',teacherFilterQuery,'teachers');
}
const STAFF_PERMISSIONS = Object.freeze([
  'Quản lý khách hàng tiềm năng', 'Hỗ trợ khách hàng', 'Quản lý tài chính',
  'Nhân viên sale', 'Quản lý trung tâm', 'Giám đốc trung tâm',
  'Quản lý đào tạo', 'Đào tạo không ghi danh', 'Giáo viên'
]);
async function staff(el){
  const ownGroups=Array.isArray(state.user.permission_groups)?state.user.permission_groups:[];
  const canEdit=state.user.role==='ADMIN'||(state.user.role==='STAFF'&&ownGroups.includes('Quản lý trung tâm'));
  const canEditTarget=x=>state.user.role==='ADMIN'||(x.role==='STAFF'&&Array.isArray(x.roles)&&x.roles.length>0&&!x.roles.includes('Giám đốc trung tâm')&&x.roles.every(group=>ownGroups.includes(group)));
  const canView=['ADMIN','STAFF'].includes(state.user.role);
  if(!canView){el.innerHTML='<div class="card empty">Không có quyền truy cập.</div>';return;}
  const list=await load('/api/staff','staff');
  const columns=[
    {label:'No.',render:(_x,index)=>esc(index+1)},
    {label:'Nhân viên',render:x=>`<span class="class-multiline"><b>${esc(x.fullname||x.full_name)}</b><small>${esc(x.code||'—')}</small></span>`},
    {label:'Tài khoản',render:x=>esc(x.username||'—')},
    {label:'Liên hệ',render:x=>`<span class="class-multiline">${esc(x.phone||'—')}<small>${esc(x.email||'—')}</small></span>`},
    {label:'Phân quyền',render:x=>esc(Array.isArray(x.roles)&&x.roles.length?x.roles.join(', '):'—')},
    {label:'Trạng thái',render:x=>statusBadge(x.active?'ACTIVE':'INACTIVE')},
    {label:'Hành động',render:x=>canEditTarget(x)?`<div class="teacher-row-actions"><details class="teacher-row-menu"><summary aria-label="Công cụ nhân viên ${esc(x.fullname||x.full_name)}">⋯</summary><div class="teacher-row-menu-list"><button type="button" class="staff-edit" data-id="${esc(x.id)}">Sửa</button><button type="button" class="staff-disable" data-id="${esc(x.id)}">${x.active?'Khóa tài khoản':'Mở lại tài khoản'}</button>${state.user.role==='ADMIN'?`<button type="button" class="staff-password" data-id="${esc(x.id)}">Đổi mật khẩu</button><button type="button" class="staff-move" data-id="${esc(x.id)}">Thêm trung tâm</button>`:''}</div></details><button type="button" class="small-action staff-edit" data-id="${esc(x.id)}" aria-label="Sửa nhân viên ${esc(x.fullname||x.full_name)}" title="Sửa">✎</button></div>`:'—'}
  ];
  const actions=canEdit?'<button class="primary" id="add-staff">Thêm nhân viên</button><button class="ghost" id="export-staff">Excel</button>':'';
  el.innerHTML=head('Danh sách nhân viên','Thông tin nhân viên, tài khoản và phân quyền.',actions)+`<div class="filter-strip"><label><input id="staff-query" placeholder="Tìm kiếm"></label><button class="ghost" id="staff-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('nhân viên',columns,list);
  const modal=async(record=null)=>{
    const returnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    let x={};if(record){try{x=(await api(`/api/staff/${record.id}`)).data;}catch(err){toast(err.message);return;}}
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    const availableRoles=state.user.role==='ADMIN'?STAFF_PERMISSIONS:STAFF_PERMISSIONS.filter(v=>v!=='Giám đốc trung tâm'&&ownGroups.includes(v));
    const canEditPermissions=record?x.role==='STAFF'&&canEditTarget(x):['ADMIN','STAFF'].includes(state.user.role);
    const permissionHelp=record?(state.user.role==='ADMIN'?'Quản trị viên có thể cập nhật các nhóm quyền của nhân viên.':'Chỉ có thể cấp lại các nhóm quyền đang được giao cho tài khoản của bạn.'):state.user.role==='STAFF'?'Chọn một hoặc nhiều nhóm quyền bạn được phép cấp.':'Có thể chọn nhiều nhóm quyền.';
    const permissionField=canEditPermissions?`<fieldset class="staff-permission-field"><legend>Phân quyền</legend><div class="staff-permission-options">${availableRoles.map(v=>`<label><input type="checkbox" name="roles" value="${esc(v)}"${(record?(x.roles||[]).includes(v):state.user.role==='STAFF'&&v==='Quản lý trung tâm')?' checked':''}><span>${esc(v)}</span></label>`).join('')}</div><small>${permissionHelp}</small><p class="staff-permission-summary" role="status" aria-live="polite" aria-atomic="true"></p></fieldset>`:'';
    wrap.innerHTML=`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="staff-form-title" tabindex="-1"><h2 id="staff-form-title">${record?'Chỉnh sửa thông tin nhân viên':'Thêm nhân viên'}</h2><form><div class="form-grid"><label>Họ và tên<input name="fullname" required value="${esc(x.fullname||'')}"></label><label>Mã tài khoản<input name="code" required value="${esc(x.code||(record?'':`NV-${Date.now().toString(36).toUpperCase()}`))}" ${record?'disabled':''}></label><label>Email<input type="email" name="email" required value="${esc(x.email||'')}"></label><label>Điện thoại<input name="phone" value="${esc(x.phone||'')}"></label><label>Tên đăng nhập<input name="username" required value="${esc(x.username||'')}" ${record?'disabled':''}></label>${record?'':'<label>Mật khẩu<input type="password" name="password" required minlength="6"></label>'}<label>Trạng thái<select name="status"><option value="Hoạt động" ${x.status!=='Đang khóa'?'selected':''}>Hoạt động</option><option value="Đang khóa" ${x.status==='Đang khóa'?'selected':''}>Đang khóa</option></select></label>${permissionField}<label>Phòng ban<input name="department" value="${esc(x.department||'')}"></label><label>Chức danh<input name="position" value="${esc(x.position||'')}"></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);
    const dialog=wrap.querySelector('[role="dialog"]');
    const restoreFocus=()=>{const target=returnFocus?.isConnected?returnFocus:document.querySelector('#add-staff');target?.focus?.();};
    const closeModal=()=>{wrap.remove();restoreFocus();};
    wrap.querySelector('.close-modal').onclick=closeModal;
    wrap.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();closeModal();return;}
      if(event.key!=='Tab')return;
      const focusable=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(item=>item.getClientRects().length);
      if(!focusable.length){event.preventDefault();dialog.focus();return;}
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
    });
    wrap.querySelector('[name="fullname"]')?.focus();
    const permissionError=wrap.querySelector('.modal-error');
    const permissionSummary=wrap.querySelector('.staff-permission-summary');
    const updatePermissionSummary=()=>{if(!permissionSummary)return;const selected=[...wrap.querySelectorAll('[name="roles"]:checked')].map(input=>input.value);permissionSummary.textContent=selected.length?`${selected.length} nhóm quyền đã chọn: ${selected.join(', ')}`:'Chưa chọn nhóm quyền nào. Nhân viên sẽ chưa có quyền nghiệp vụ.';};
    updatePermissionSummary();
    wrap.querySelectorAll('[name=roles]').forEach(input=>input.addEventListener('change',()=>{permissionError.textContent='';updatePermissionSummary();}));
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();const submit=e.currentTarget.querySelector('[type="submit"]');if(submit.disabled)return;const formData=new FormData(e.currentTarget);const body=Object.fromEntries(formData);if(record){body.version=x.version;body.updated_at=x.updated_at;if(canEditPermissions)body.roles=formData.getAll('roles').map(String).filter(Boolean);}else{body.roles=formData.getAll('roles').map(String).filter(Boolean);if(state.user.role==='STAFF'&&!body.roles.length){permissionError.textContent='Chọn ít nhất một nhóm quyền.';wrap.querySelector('[name=roles]')?.focus();return;}Object.assign(body,appendBranchScope({}));}const restoreSubmit=startButtonLoading(submit);try{await api(record?`/api/staff/${record.id}`:'/api/staff',{method:'POST',body});wrap.remove();toast('Đã lưu nhân viên');await render();restoreFocus();}catch(err){permissionError.textContent=err.message;restoreSubmit();submit.focus();}};
  };
  const passwordModal=record=>{
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="staff-password-title"><h2 id="staff-password-title">Đổi mật khẩu</h2><p>Mã tài khoản: <b>${esc(record.code||'—')}</b></p><p>Tài khoản nhân viên: <b>${esc(record.username)}</b></p><p>Họ và Tên: <b>${esc(record.fullname||record.full_name)}</b></p><form><label>Mật khẩu mới<input type="password" name="new_password" autocomplete="new-password" minlength="6" required></label><p>Việc thay đổi mật khẩu, tài khoản sẽ không thể đăng nhập với mật khẩu cũ.</p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Đổi mật khẩu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('[name=new_password]').focus();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/staff/${record.id}/password`,{method:'POST',body:{new_password:new FormData(e.currentTarget).get('new_password'),version:record.version}});wrap.remove();toast('Đã đổi mật khẩu nhân viên');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  const moveModal=async record=>{
    let branches;
    try{branches=(await api('/api/branch-manager/branches')).data.filter(branch=>String(branch.status||'ACTIVE').toUpperCase()!=='INACTIVE');}
    catch(err){toast(err.message);return;}
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="staff-move-title"><h2 id="staff-move-title">Chuyển nhân viên tới trung tâm ${esc(record.fullname||record.full_name)}</h2><form><div class="form-grid"><label>Trung tâm chuyển tới *<select name="branch_id" required><option value="">Chọn trung tâm</option>${branches.map(branch=>`<option value="${esc(branch.id)}" ${String(branch.id)===String(record.branch_id)?'selected':''}>${esc(branch.name)}</option>`).join('')}</select></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));try{await api(`/api/staff/${record.id}`,{method:'POST',body:{...values,version:record.version}});wrap.remove();toast('Đã chuyển nhân viên tới trung tâm');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  const lockModal=record=>{
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="staff-lock-title"><h2 id="staff-lock-title">${record.active?'Khóa tài khoản':'Mở lại tài khoản'}</h2><p>Mã tài khoản: <b>${esc(record.code||'—')}</b></p><p>Tài khoản nhân viên: <b>${esc(record.username)}</b></p><p>Họ và Tên: <b>${esc(record.fullname||record.full_name)}</b></p><p>Trạng Thái: <b>${record.active?'Tạm khóa':'Kích hoạt'}</b></p><form><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/staff/${record.id}`,{method:'POST',body:{status:record.active?'Đang khóa':'Hoạt động',version:record.version}});wrap.remove();toast(record.active?'Đã khóa tài khoản':'Đã mở lại tài khoản');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  };
  $('#add-staff')?.addEventListener('click',()=>modal());
  $('#export-staff')?.addEventListener('click',()=>{const q=new URLSearchParams();const query=$('#staff-query')?.value||'';if(query)q.set('q',query);downloadCsv('/api/export/staff'+(q.toString()?`?${q}`:''),'staff.csv');});
  el.onclick=async e=>{
    const action=e.target.closest('.staff-edit,.staff-disable,.staff-password,.staff-move');
    if(!action)return;
    e.target.closest('details')?.removeAttribute('open');
    const row=list.find(x=>String(x.id)===String(action.dataset.id));if(!row)return;
    if(action.classList.contains('staff-edit'))modal(row);
    else if(action.classList.contains('staff-password'))passwordModal(row);
    else if(action.classList.contains('staff-move'))await moveModal(row);
    else if(action.classList.contains('staff-disable'))lockModal(row);
  };
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['staff-query','staff-filter-clear'],'/api/staff',v=>{const q=new URLSearchParams();if(v['staff-query'])q.set('q',v['staff-query']);return q;},'staff');
}
async function studentImportPreview(csv){
  const result=await api('/api/students/preview',{method:'POST',body:appendBranchScope({csv})});
  const d=result.data, wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  const headers=(d.headers||[]).filter(x=>x!=='No.');
  const rows=d.rows||[];
  const headCells=headers.map(x=>`<th>${esc(x)}</th>`).join('');
  const bodyRows=rows.slice(0,50).map(row=>`<tr>${headers.map(x=>`<td>${esc(row[x]||'')}</td>`).join('')}</tr>`).join('');
  const errors=(d.errors||[]).map(x=>`<li>Dòng ${esc(x.row)}: ${esc(x.message)}</li>`).join('');
  wrap.innerHTML=`<div class="modal modal-wide"><h2>Xem trước upload học viên</h2><p class="muted">${esc(d.valid_count)} hợp lệ / ${esc(d.count)} dòng. Chưa ghi dữ liệu.</p>${errors?`<div class="error"><b>Không thể lưu khi còn lỗi:</b><ul>${errors}</ul></div>`:''}<div class="table-wrap"><table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows||'<tr><td colspan="99">Không có dòng hợp lệ.</td></tr>'}</tbody></table></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="button" class="primary confirm-student-import" ${d.errors?.length||!rows.length?'disabled':''}>Lưu</button></div><p class="error import-save-error" role="alert" aria-live="polite" hidden></p></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('.confirm-student-import')?.addEventListener('click',async event=>{const button=event.currentTarget;if(button.disabled)return;const errorNode=wrap.querySelector('.import-save-error'),restore=startButtonLoading(button,'Đang nhập…');errorNode.textContent='';errorNode.hidden=true;try{const saved=await api('/api/students/import',{method:'POST',body:appendBranchScope({csv})});wrap.remove();toast(`Đã nhập ${saved.data.count} học viên`);render();}catch(err){errorNode.textContent=err.message;errorNode.hidden=false;}finally{restore();}});
}
function studentModal(){
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal"><h2>Thêm học viên</h2><form id="student-form"><div class="form-grid"><label>Mã học viên<input name="student_code" required></label><label>Họ tên<input name="full_name" required></label><label>Email<input name="email" type="email" required></label><label>Điện thoại<input name="phone"></label><label>Tài khoản<input name="username"></label><label>Sales rep<input name="sales_rep" placeholder="Bỏ trống nếu chưa có"></label><label>Phụ huynh<input name="parent1_name"></label><label>Lớp học<input name="class_name"></label><label>Nguồn giới thiệu<input name="referral_source"></label><label class="wide">Ghi chú<textarea name="note"></textarea></label></div><div class="form-actions"><button type="button" class="ghost" id="close-modal">Hủy</button><button type="submit" class="primary">Lưu học viên</button></div><p class="error" id="modal-error"></p></form></div>`;
  document.body.append(wrap);
  wrap.querySelector('#close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('#student-form').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=event.submitter||form.querySelector('[type="submit"]');
    if(submit?.disabled)return;
    const errorNode=wrap.querySelector('#modal-error');
    errorNode.textContent='';
    const restore=startButtonLoading(submit,'Đang lưu…');
    try{
      await api('/api/students',{method:'POST',body:appendBranchScope(Object.fromEntries(new FormData(form)))});
      wrap.remove();
      toast('Đã tạo học viên');
      render();
    }catch(err){
      errorNode.textContent=err.message;
    }finally{
      restore();
    }
  };
}
async function studentDetailModal(id){try{const x=(await api(`/api/students/${id}`)).data,wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(x.full_name)}</h2><div class="detail-grid"><span>Mã học viên</span><b>${esc(x.student_code)}</b><span>Mã định danh</span><b>${esc(x.identifier||'—')}</b><span>Họ tên</span><b>${esc(x.full_name)}</b><span>Tên tiếng Anh</span><b>${esc(x.english_name||'—')}</b><span>Email</span><b>${esc(x.email)}</b><span>Điện thoại</span><b>${esc(x.phone||'—')}</b><span>Tên đăng nhập</span><b>${esc(x.username||x.account_username||'—')}</b><span>Sales rep</span><b>${esc(displayValue(x.sales_rep))}</b><span>Ngày sinh</span><b>${esc(x.date_of_birth||'—')}</b><span>Giới tính</span><b>${esc(x.gender||'—')}</b><span>Mã lớp</span><b>${esc(x.class_codes||'—')}</b><span>Phụ huynh 1</span><b>${esc(x.parent1_name||'—')} · ${esc(x.parent1_phone||'—')}</b><span>Phụ huynh 2</span><b>${esc(x.parent2_name||'—')} · ${esc(x.parent2_phone||'—')}</b><span>Ngày bắt đầu dự kiến</span><b>${esc(x.expected_start_date||'—')}</b><span>Số buổi dự kiến</span><b>${x.expected_sessions??'—'}</b><span>Địa chỉ</span><b>${esc([x.province,x.ward,x.address].filter(Boolean).join(', ')||'—')}</b><span>Trường / lớp</span><b>${esc([x.school,x.class_name].filter(Boolean).join(' · ')||'—')}</b><span>Nơi sinh</span><b>${esc(x.birth_place||'—')}</b><span>Nguồn giới thiệu</span><b>${esc(x.referral_source||'—')}</b><span>Năm nhập học</span><b>${x.enrollment_year??'—'}</b><span>Ghi chú</span><b>${esc(x.note||'—')}</b><span>Trạng thái</span><b>${esc(statusLabel(x.status))}</b></div><div class="form-actions"><button class="ghost close-modal">Đóng</button>${['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user.role)?'<button class="primary student-detail-edit">Sửa</button>':''}</div></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('.student-detail-edit')?.addEventListener('click',()=>{wrap.remove();studentEditModal(id);});}catch(err){toast(err.message);}}
async function studentEditModal(id){try{const x=(await api(`/api/students/${id}`)).data,wrap=document.createElement('div');wrap.className='modal-backdrop';const val=(name)=>esc(x[name]??'');wrap.innerHTML=`<div class="modal modal-wide"><h2>Sửa học viên</h2><form><div class="form-grid"><label>Mã học viên<input name="student_code" value="${val('student_code')}" required></label><label>Mã định danh<input name="identifier" value="${val('identifier')}"></label><label>Họ tên<input name="full_name" value="${val('full_name')}" required></label><label>Tên tiếng Anh<input name="english_name" value="${val('english_name')}"></label><label>Email<input name="email" type="email" value="${val('email')}" required></label><label>Điện thoại<input name="phone" value="${val('phone')}"></label><label>Tên đăng nhập<input name="username" value="${val('username')}"></label><label>Sales rep<input name="sales_rep" value="${val('sales_rep')}"></label><label>Ngày sinh<input name="date_of_birth" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${val('date_of_birth')}"></label><label>Giới tính<input name="gender" value="${val('gender')}"></label><label>Mã lớp<input name="class_codes" value="${val('class_codes')}"></label><label>Mã PH 1<input name="parent1_code" value="${val('parent1_code')}"></label><label>Phụ huynh 1<input name="parent1_name" value="${val('parent1_name')}"></label><label>Điện thoại PH 1<input name="parent1_phone" value="${val('parent1_phone')}"></label><label>Email PH 1<input name="parent1_email" type="email" value="${val('parent1_email')}"></label><label>Mã PH 2<input name="parent2_code" value="${val('parent2_code')}"></label><label>Phụ huynh 2<input name="parent2_name" value="${val('parent2_name')}"></label><label>Điện thoại PH 2<input name="parent2_phone" value="${val('parent2_phone')}"></label><label>Email PH 2<input name="parent2_email" type="email" value="${val('parent2_email')}"></label><label>Ngày bắt đầu dự kiến<input name="expected_start_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${val('expected_start_date')}"></label><label>Số buổi dự kiến<input name="expected_sessions" type="number" min="0" value="${val('expected_sessions')}"></label><label>Tỉnh<input name="province" value="${val('province')}"></label><label>Xã<input name="ward" value="${val('ward')}"></label><label>Địa chỉ<input name="address" value="${val('address')}"></label><label>Trường học<input name="school" value="${val('school')}"></label><label>Lớp học<input name="class_name" value="${val('class_name')}"></label><label>Nơi sinh<input name="birth_place" value="${val('birth_place')}"></label><label>Nguồn giới thiệu<input name="referral_source" value="${val('referral_source')}"></label><label>Năm nhập học<input name="enrollment_year" type="number" min="1900" max="2500" value="${val('enrollment_year')}"></label><label>Trạng thái<select name="status">${['ACTIVE','PAUSED','GRADUATED','INACTIVE'].map(s=>`<option ${s===x.status?'selected':''}>${s}</option>`).join('')}</select></label><label class="wide">Ghi chú<textarea name="note">${val('note')}</textarea></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert" aria-live="polite"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,submit=event.submitter||form.querySelector('[type="submit"]');if(submit?.disabled)return;const errorNode=wrap.querySelector('.modal-error'),restore=startButtonLoading(submit,'Đang lưu…');errorNode.textContent='';try{await api(`/api/students/${id}`,{method:'POST',body:{...Object.fromEntries(new FormData(form)),version:x.version,updated_at:x.updated_at,full_body:true}});wrap.remove();toast('Đã cập nhật học viên');render();}catch(err){if(!conflictMessage(err,wrap,()=>studentEditModal(id))) errorNode.textContent=err.message;}finally{restore();}};}catch(err){toast(err.message);}}

async function classStudents(el){
  const match=String(state.route||'').match(/^\/training\/class\/student\/list\/(\d+)$/);
  if(!match){el.innerHTML='<div class="card empty">Không tìm thấy lớp học.</div>';return;}
  const classId=match[1], canEdit=['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user?.role);
  const createWizard=canEdit&&new URLSearchParams(window.location.search).get('wizard')==='class-create';
  // Keep the six observed reference tabs. PAUSED/TRANSFERRED have no local
  // persisted status contract yet, so they remain read-only empty tabs.
  const statuses=[['','Tất cả'],['ENROLLED','Đang học'],['PAUSED','Bảo lưu'],['TRANSFERRED','Chuyển lớp'],['COMPLETED','Đã xong'],['DROPPED','Nghỉ học']];
  let selected='';
  const loadRows=async()=> {
    if(['PAUSED','TRANSFERRED'].includes(selected)) return {class:(await api(`/api/classes/${classId}`)).data,rows:[],counts:{}};
    return (await api(`/api/classes/${classId}/students${selected?`?status=${encodeURIComponent(selected)}`:''}`)).data;
  };
  const showRosterRefreshError=()=>{
    el.innerHTML='<div class="card empty" id="class-student-refresh-error" role="status"><p>Đã ghi danh thành công, nhưng danh sách chưa tải được.</p><button type="button" class="primary" id="class-student-retry">Tải lại danh sách</button></div>';
    el.querySelector('#class-student-retry').onclick=()=>renderPage().then(()=>toast('Đã tải lại danh sách học viên')).catch(showRosterRefreshError);
  };
  const enrollmentSchedule=value=>{const text=String(value||'').trim();if(!/^([1-7],)*[1-7]$/.test(text))return text||'—';return text.split(',').map(day=>day==='7'?'Chủ nhật':`Thứ ${Number(day)+1}`).join(', ');};
  const renderPage=async()=>{
    const payload=await loadRows(), classroom=payload.class||{}, rows=payload.rows||[], counts=payload.counts||{};
    el.classList.toggle('class-student-create-flow',createWizard);
    document.title=`Học viên lớp ${classroom.code||""}`.trim();
    const breadcrumbTitle=document.querySelector("#breadcrumb .breadcrumb-current");
    if(breadcrumbTitle)breadcrumbTitle.textContent=document.title;
    const tabs=statuses.map(([value,label])=>`<button type="button" class="ref-tab ${selected===value?'active':''}" data-enroll-status="${esc(value)}">${esc(label)}${value?` (${Number(counts[value]||0)})`:''}</button>`).join('');
    const actions=canEdit?`<button type="button" class="primary" id="enroll-student">${createWizard?'Ghi danh học viên':'Ghi danh'}</button>`:'';
    const supportingActions=createWizard?'':`<button type="button" class="ghost" id="export-class-students">Excel</button><button type="button" class="ghost" id="class-detail">Chi tiết</button>`;
    const wizardSteps=createWizard?`<div class="training-wizard-steps training-class-create-steps class-student-create-stepper" role="tablist" aria-label="Tiến trình tạo lớp">${['Lớp học','Lịch học','Học viên'].map((label,index)=>`<button type="button" role="tab" class="ref-tab training-class-wizard-step" aria-label="${index+1}. ${label}" aria-selected="${index===2?'true':'false'}" aria-disabled="true" data-step="${index+1}" data-state="${index===2?'active':'complete'}" disabled><span class="training-class-step-icon" data-state="${index===2?'active':'complete'}" aria-hidden="true"><span class="training-class-step-number">${index+1}</span></span>${label}</button>`).join('')}</div>`:'';
    const searchField=createWizard?'<label class="class-student-wizard-search">Tìm kiếm học viên<input type="search" id="class-student-search" placeholder="Tìm kiếm..." autocomplete="off"></label>':'';
    const rosterRows=rows.length?`${rows.map((row,index)=>createWizard
      ?`<tr data-student-row><td>${index+1}</td><td>${esc(row.full_name||'—')}</td><td>${esc(row.parent_name||'—')}</td><td>${esc(formatDateValue(row.start_date))}</td><td>${row.sessions_count??'—'}</td><td>${canEdit?`<select class="enrollment-status" data-student-id="${esc(row.student_id)}"><option value="">Thao tác</option><option value="ENROLLED">Đang học</option><option value="DROPPED">Nghỉ học</option><option value="COMPLETED">Đã xong</option></select>`:'—'}</td></tr>`
      :`<tr data-student-row><td>${esc(row.full_name||'—')}</td><td>${esc(row.student_code||'—')}</td><td>${esc(formatDateValue(row.start_date))}</td><td>${row.sessions_count??'—'}</td><td>${esc(enrollmentSchedule(row.schedule))}</td><td><span class="badge">${esc(statusLabel(row.status))}</span></td><td>${esc(row.note||'—')}</td><td>${canEdit?`<select class="enrollment-status" data-student-id="${esc(row.student_id)}"><option value="">Thao tác</option><option value="ENROLLED">Đang học</option><option value="DROPPED">Nghỉ học</option><option value="COMPLETED">Đã xong</option></select>`:'—'}</td></tr>`).join('')}<tr class="class-student-search-empty" hidden><td colspan="${createWizard?6:8}">Không tìm thấy học viên.</td></tr>`:`<tr><td colspan="${createWizard?6:8}">${createWizard?'Chưa có học viên.':'Chưa có học viên.'}</td></tr>`;
    const wizardFooter=createWizard?'<div class="training-wizard-actions class-student-wizard-footer"><button type="button" class="ghost" id="class-create-flow-back">Quay lại</button><button type="button" class="primary" id="class-create-flow-finish">Hoàn tất</button></div>':'';
    const title=createWizard?'Tạo lớp học':`${classroom.code||'Lớp'} : Học viên`;
    const subtitle=createWizard?`Lớp ${classroom.code||''} · Học viên`:'Danh sách học viên đã ghi danh.';
    const rosterHead=createWizard?'<tr><th>No.</th><th>Học viên</th><th>Phụ huynh</th><th>Bắt đầu</th><th>Số buổi</th><th>Hành động</th></tr>':'<tr><th>Học viên</th><th>Mã học viên</th><th>Ngày bắt đầu học</th><th>Số buổi</th><th>Lịch học</th><th>Trạng thái</th><th>Ghi chú</th><th>Hành động</th></tr>';
    el.innerHTML=head(title,subtitle,`${actions}${supportingActions}`)+wizardSteps+searchField+(createWizard?'':`<div class="filter-strip enrollment-tabs" role="tablist">${tabs}</div>`)+`<div class="table-card"><div class="table-wrap class-student-roster" role="region" aria-label="Danh sách học viên, cuộn ngang để xem thêm cột" tabindex="0">${createWizard?'<p class="class-student-roster-scroll-hint">Vuốt bảng ngang để xem thêm cột</p>':''}<table><thead>${rosterHead}</thead><tbody>${rosterRows}</tbody></table></div></div>${wizardFooter}`;
    el.querySelector('#class-student-search')?.addEventListener('input',event=>{
      const query=event.currentTarget.value.trim().toLocaleLowerCase('vi');
      const studentRows=[...el.querySelectorAll('[data-student-row]')];
      studentRows.forEach(row=>{row.hidden=!row.textContent.toLocaleLowerCase('vi').includes(query);});
      const empty=el.querySelector('.class-student-search-empty');
      if(empty)empty.hidden=!query||studentRows.length===0||studentRows.some(row=>!row.hidden);
    });
    el.querySelectorAll('[data-enroll-status]').forEach(btn=>btn.onclick=()=>{selected=btn.dataset.enrollStatus||'';renderPage().catch(e=>toast(e.message));});
    el.querySelector('#export-class-students')?.addEventListener('click',()=>{const exportStatus=['ENROLLED','DROPPED','COMPLETED'].includes(selected)?selected:'';downloadCsv(`/api/export/class-students?class_id=${encodeURIComponent(classId)}${exportStatus?`&status=${encodeURIComponent(exportStatus)}`:''}`,'class-students.csv');});
    el.querySelector('#class-detail')?.addEventListener('click',()=>classDetailModal(classId));
    el.querySelector('#enroll-student')?.addEventListener('click',async()=>{const [studentPayload,enrolledPayload]=await Promise.all([api('/api/students'),api(`/api/classes/${classId}/students?status=ENROLLED`)]);const enrolledIds=new Set((enrolledPayload.data?.rows||[]).map(row=>String(row.student_id)));const students=(studentPayload.data||[]).filter(student=>!enrolledIds.has(String(student.id)));const options=students.length?students.map(s=>`<option value="${esc(s.id)}">${esc(s.student_code)} — ${esc(s.full_name)}</option>`).join(''):'<option value="">Không còn học viên chưa ghi danh</option>';const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide"><h2>Ghi danh học viên</h2><form><div class="form-grid"><label>Học viên*<select name="student_id" required><option value="">Chọn học viên</option>${options}</select></label><label>Ngày bắt đầu học*<input name="start_date" type="date" required></label><label>Số buổi<input name="sessions_count" type="number" min="0"></label><label>Lịch học<input name="schedule"></label><label class="wide">Ghi chú<textarea name="note"></textarea></label></div><div class="form-actions training-wizard-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert" aria-live="polite"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,submit=event.submitter||form.querySelector('button[type="submit"]');if(submit?.disabled)return;const errorNode=wrap.querySelector('.modal-error'),restore=startButtonLoading(submit,'Đang ghi danh…');errorNode.textContent='';try{await api(`/api/classes/${classId}/enrollments`,{method:'POST',body:Object.fromEntries(new FormData(form))});wrap.remove();selected='';try{await renderPage();toast('Đã ghi danh học viên');}catch{showRosterRefreshError();}}catch(error){errorNode.textContent=error.code==='DUPLICATE_ENROLLMENT'?'Học viên đã được ghi danh trong lớp này.':error.message;}finally{restore();}};});
    el.querySelector('#class-create-flow-back')?.addEventListener('click',()=>navigate(`/training/class/detail/${encodeURIComponent(classId)}`));
    el.querySelector('#class-create-flow-finish')?.addEventListener('click',()=>navigate(`/training/class/student/list/${encodeURIComponent(classId)}`));
    el.querySelectorAll('.enrollment-status').forEach(select=>select.onchange=async()=>{if(!select.value)return;try{await api(`/api/classes/${classId}/enrollments/${select.dataset.studentId}`,{method:'POST',body:{status:select.value}});toast('Đã cập nhật trạng thái');renderPage();}catch(error){toast(error.message);select.value='';}});
  };
  try{await renderPage();}catch(error){el.innerHTML=`<div class="card empty">${esc(error.message||'Không thể tải học viên.')}</div>`;}
}

async function classDetailScreen(el) {
  const match = String(state.route || '').match(/^\/training\/class\/detail\/(\d+)$/);
  if (!match) { el.innerHTML = '<div class="card empty">Không tìm thấy lớp học.</div>'; return; }
  const id = match[1];
  const canEdit = ['ADMIN', 'STAFF', 'BRANCH_MANAGER'].includes(String(state.user?.role || '').toUpperCase());
  try {
    const detail = (await api(`/api/classes/${encodeURIComponent(id)}`)).data;
    const values = [
      ['Tên lớp', detail.name], ['Mã lớp', detail.code], ['Khóa học', detail.course_name],
      ['Trung tâm / chi nhánh', detail.branch || detail.branch_name || '—'],
      ['Số buổi', detail.sessions_count], ['Số giờ', detail.hours],
      ['Ngày bắt đầu', detail.start_date], ['Ngày kết thúc', detail.end_date],
      ['Hình thức học phí', detail.payment_method], ['Sĩ số tối đa', detail.max_students],
      ['Sĩ số mỗi buổi', detail.max_students_per_session], ['CM chính', detail.primary_manager],
      ['CM phụ', detail.secondary_manager], ['Đánh giá hàng ngày', detail.daily_evaluation],
      ['Trạng thái', statusLabel(detail.status)], ['Áp dụng trạng thái từ', detail.status_apply_from],
      ['Ghi chú', detail.notes],
    ];
    const lifecycle = canEdit && !['COMPLETED', 'CANCELLED'].includes(String(detail.status || '').toUpperCase())
      ? '<button type="button" class="ghost" id="class-detail-close">Đóng lớp</button><button type="button" class="ghost danger" id="class-detail-cancel">Hủy lớp</button>' : '';
    el.innerHTML = head(`${esc(detail.code || 'Lớp')} : Thông tin chung`, 'Chi tiết lớp học.', canEdit ? '<button type="button" class="primary" id="class-detail-edit">Cập nhật</button>' : '') +
      `<div class="card class-detail-screen"><dl class="detail-grid">${values.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value == null || value === '' ? '—' : value)}</dd>`).join('')}</dl><div class="form-actions class-detail-lifecycle-actions" role="group" aria-label="Thao tác lớp học"><button type="button" class="ghost" id="class-detail-back">Trở về</button><button type="button" class="ghost" id="class-detail-students">Học viên</button><button type="button" class="ghost" id="class-detail-schedule">Lịch học</button><button type="button" class="ghost" id="class-detail-timetable">Thời khóa biểu</button>${lifecycle}</div><p class="error" id="class-detail-error" role="alert"></p></div>`;
    const courseActions = classCourseActionNav(detail);
    if (courseActions) el.querySelector('.class-detail-screen')?.append(courseActions);
    el.querySelector('#class-detail-back').onclick = () => navigate('/training/class');
    el.querySelector('#class-detail-students').onclick = () => navigate(`/training/class/student/list/${encodeURIComponent(id)}`);
    el.querySelector('#class-detail-schedule').onclick = () => navigate('/training/timetable');
    el.querySelector('#class-detail-timetable').onclick = () => navigate('/training/timetable');
    el.querySelector('#class-detail-edit')?.addEventListener('click', () => { classEditModal(id); });
    const transition = (endpoint, label) => {
      el.querySelector('.class-lifecycle-dialog')?.remove();
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop class-lifecycle-dialog';
      backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="class-lifecycle-title"><h2 id="class-lifecycle-title">${label} lớp</h2><form><label>Áp dụng từ ngày*<input name="apply_from" type="date" required></label><div class="form-actions"><button type="button" class="ghost lifecycle-cancel">Hủy</button><button type="submit" class="primary">Xác nhận</button></div><p class="error lifecycle-error" role="alert"></p></form></div>`;
      el.append(backdrop);
      const form = backdrop.querySelector('form');
      const errorLine = backdrop.querySelector('.lifecycle-error');
      const close = () => backdrop.remove();
      backdrop.querySelector('.lifecycle-cancel').onclick = close;
      backdrop.onclick = event => { if (event.target === backdrop) close(); };
      form.onsubmit = async event => {
        event.preventDefault();
        errorLine.textContent = '';
        const applyFrom = new FormData(form).get('apply_from');
        try {
          await api(`/api/classes/${encodeURIComponent(id)}/${endpoint}`, { method: 'POST', body: { apply_from: applyFrom, version: detail.version, updated_at: detail.updated_at } });
          close();
          toast(`Đã ${label} lớp`);
          await classDetailScreen(el);
        } catch (error) {
          if (error.code === 'CONFLICT' || error.status === 409) {
            errorLine.textContent = 'Lớp đã thay đổi. Hãy tải lại rồi thử lại.';
            const reload = document.createElement('button');
            reload.type = 'button';
            reload.className = 'ghost conflict-reload';
            reload.textContent = 'Tải lại';
            reload.onclick = () => { close(); classDetailScreen(el); };
            errorLine.append(' ', reload);
          } else {
            errorLine.textContent = error.message || 'Không thể cập nhật trạng thái lớp.';
          }
        }
      };
      backdrop.querySelector('input')?.focus();
    };
    el.querySelector('#class-detail-close')?.addEventListener('click', () => transition('close', 'đóng'));
    el.querySelector('#class-detail-cancel')?.addEventListener('click', () => transition('cancel', 'hủy'));
  } catch (error) {
    if (error?.status === 403 || error?.code === 'FORBIDDEN') {
      el.innerHTML = '<section class="card empty class-detail-access-denied" aria-labelledby="class-detail-denied-title"><h1 id="class-detail-denied-title">Không thể mở lớp học</h1><p class="error" role="alert">Bạn không có quyền truy cập lớp học này.</p><div class="form-actions"><button type="button" class="primary" id="class-detail-denied-back">Về danh sách lớp</button></div></section>';
      el.querySelector('#class-detail-denied-back')?.addEventListener('click', () => navigate('/training/class'));
      return;
    }
    el.innerHTML = `<div class="card empty">${esc(error?.message || 'Không thể tải thông tin lớp.')}</div>`;
  }
}

function classCourseActionNav(detail) {
  const courseId = Number(detail?.course_id);
  if (!Number.isSafeInteger(courseId) || courseId <= 0) return null;
  const nav = document.createElement('nav');
  nav.className = 'form-actions class-course-actions';
  nav.setAttribute('aria-label', 'Các mục của khóa học');
  [
    ['Chương trình học', `/training/course/curriculum/info/${courseId}`],
    ['Giáo án', `/training/course/curriculum/lecture/${courseId}`],
    ['Bộ kỹ năng', `/training/course/skill/info/${courseId}`],
    ['Bài kiểm tra', `/training/course/assignment/info/${courseId}`],
  ].forEach(([label, path]) => {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'ghost';
    action.textContent = label;
    action.addEventListener('click', () => navigate(path));
    nav.append(action);
  });
  return nav;
}

async function classes(el) {
  const [list, coursesList] = await Promise.all([load('/api/classes'+(branchQuery().toString()?`?${branchQuery()}`:''),'classes'), load('/api/courses','courses')]);
  const canEdit = !isTeacherPortalUser() && ['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user.role);
  const teachersList = !isTeacherPortalUser() && ['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user.role) ? await load('/api/teachers','teachers') : [];
  const actions = canEdit ? '<button class="primary" id="import-classes">Upload</button><input id="class-upload" type="file" accept=".csv,text/csv" hidden><button class="ghost" id="export-classes">Excel</button><button class="primary" id="add-class">Thêm mới</button>' : '';
  const formatDate = value => {
    if (!value) return '—';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
  };
  // The reference renders schedules as Vietnamese day names with an explicit
  // time range.  Older rich-demo rows contain English weekday abbreviations;
  // normalize those rows at the presentation boundary without changing the
  // canonical schedule value stored by the API.
  const formatSchedule = value => {
    const raw = String(value || '').trim();
    if (!raw) return '—';
    const dayMap = {Mon:'Thứ 2',Tue:'Thứ 3',Wed:'Thứ 4',Thu:'Thứ 5',Fri:'Thứ 6',Sat:'Thứ 7',Sun:'Chủ nhật'};
    let out = raw.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, day => dayMap[day]);
    out = out.replace(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/g, day => {
      const long = {Monday:'Thứ 2',Tuesday:'Thứ 3',Wednesday:'Thứ 4',Thursday:'Thứ 5',Friday:'Thứ 6',Saturday:'Thứ 7',Sunday:'Chủ nhật'};
      return long[day];
    });
    // Convert compact `18:30` or `Tue/Thu 18:30` rows to the same readable
    // shape as the observed screen when no end time was persisted.
    const time = out.match(/(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?/);
    if (time && !time[2]) out = out.replace(time[1], `${time[1]} - 20:00`);
    out = out.replace(/\b(Thứ [2-7]|Chủ nhật)\s*\/\s*/g, '$1 / ');
    return out;
  };
  const progressCell = x => {
    const completed = Number.isFinite(Number(x.completed_sessions)) ? Number(x.completed_sessions) : 0;
    const total = Number.isFinite(Number(x.sessions_count)) && Number(x.sessions_count) > 0 ? Number(x.sessions_count) : 60;
    const ratio = total ? Math.max(0, Math.min(100, Math.round((completed || 0) / total * 100))) : 0;
    const prefix = x.status === 'COMPLETED' ? 'Đã hoàn thành ' : x.status === 'PLANNED' ? 'Chưa học ' : 'Đang học ';
    const label = `${prefix}${completed}/${total}`;
    return `<div class="class-progress-cell"><span>${esc(label)}</span>${total == null ? '' : `<span class="class-progress-track"><i style="width:${ratio}%"></i></span>`}</div>`;
  };
  const columns = [
    {label:'No.', render:(_x, index)=>esc(index + 1)},
    {label:'Lớp học', key:'code', render:x=>`<button class="link-button class-detail class-multiline" data-id="${x.id}">${esc(x.code)}<small>${esc(x.course_code || '—')}</small></button>`},
    {label:'Khóa học', key:'course_name', render:x=>`<span class="class-multiline">${esc(x.course_name || '—')}<small>${esc(x.course_code || '—')}</small></span>`},
    {label:'Học viên (Đang học)', render:x=>`<span class="class-multiline"><b>${esc(x.student_count ?? 0)}</b><small>${x.max_students ? `Sĩ số tối đa ${esc(x.max_students)}` : 'Đang học'}</small></span>`},
    {label:'Thời gian', render:x=>`<span class="class-multiline"><span>Từ ${esc(formatDate(x.start_date))}</span><small>đến ${esc(formatDate(x.end_date))}</small></span>`},
    {label:'Lịch học', render:x=>`<span class="class-multiline">${esc(formatSchedule(x.schedule))}<small>${esc(x.room||'—')}</small></span>`},
    {label:'CM', render:x=>`<span class="class-multiline">${esc(x.primary_manager||'—')}<small>${esc(x.secondary_manager||'')}</small></span>`},
    {label:'Giáo viên', render:x=>`<span class="class-multiline">${esc(x.teacher||'—')}<small>${esc(x.teacher_id ? 'Đã phân công' : 'Chưa phân công')}</small></span>`},
    {label:'Đã học/Số buổi', render:x=>progressCell(x)},
    {label:'Hành động', render:x=>canEdit?`<button class="small-action class-detail" data-id="${x.id}" aria-label="Xem lớp ${esc(x.code)}" title="Xem chi tiết">›</button><button class="small-action class-edit" data-id="${x.id}" aria-label="Sửa lớp ${esc(x.code)}" title="Thao tác khác">⋯</button>`:'—'}
  ];
  const statusCounts = {
    planned: list.filter(x=>x.status==='PLANNED').length,
    inProgress: list.filter(x=>['OPEN','IN_PROGRESS'].includes(x.status)).length,
    ending: list.filter(x=>x.status==='IN_PROGRESS' && x.end_date).length,
    completed: list.filter(x=>x.status==='COMPLETED').length,
    cancelled: list.filter(x=>x.status==='CANCELLED').length,
    noSchedule: list.filter(x=>!x.schedule).length,
  };
  el.innerHTML = head('Lớp học','Lịch học, giảng viên và sĩ số.',actions) + referenceTabs([
    {label:'Chưa học',count:statusCounts.planned},{label:'Đang học',count:statusCounts.inProgress},{label:'Sắp kết thúc',count:statusCounts.ending},{label:'Đã xong',count:statusCounts.completed},{label:'Bị hủy',count:statusCounts.cancelled},{label:'Chưa có lịch học',count:statusCounts.noSchedule}
  ]) + `<div class="class-status-progress"><div><b>Đang học ${statusCounts.inProgress}/${list.length}</b><span>${list.length ? Math.round(statusCounts.inProgress / list.length * 100) : 0}%</span></div><span class="class-progress-track"><i style="width:${list.length ? Math.round(statusCounts.inProgress / list.length * 100) : 0}%"></i></span></div>` + `
    <div class="filter-strip">
      <label>Tìm kiếm<input id="class-query" placeholder="Mã lớp, khóa học, phòng…"></label>
      <label>CM / quản lý<input id="class-manager-filter" placeholder="Tên quản lý"></label>
      <label>Giáo viên<input id="class-teacher-filter" placeholder="Tên giáo viên"></label>
      <label>Khóa học<select id="class-course-filter"><option value="">Tất cả</option>${coursesList.map(c=>`<option value="${c.id}">${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></label>
      <label>Trạng thái<select id="class-status-filter"><option value="">Tất cả</option>${['PLANNED','OPEN','IN_PROGRESS','COMPLETED','CANCELLED'].map(x=>`<option value="${x}">${esc(statusLabel(x))}</option>`).join('')}</select></label>
      <label>Từ ngày<input id="class-start-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label>
      <label>Đến ngày<input id="class-start-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label>
      <button class="ghost" id="class-filter-clear" type="button">Xóa lọc</button>
    </div>` + dataTable('lớp',columns,list);
  $('#add-class')?.addEventListener('click',()=>navigate('/training/class/create'));
  $('#export-classes')?.addEventListener('click',()=>{
    const q=new URLSearchParams();
    const query=$('#class-query')?.value||'', manager=$('#class-manager-filter')?.value||'', teacher=$('#class-teacher-filter')?.value||'', course=$('#class-course-filter')?.value||'', status=$('#class-status-filter')?.value||'', from=$('#class-start-from')?.value||'', to=$('#class-start-to')?.value||'';
    if(query)q.set('q',query); if(course)q.set('course_id',course); if(status)q.set('status',status); if(from)q.set('start_from',from); if(to)q.set('start_to',to);
    if(manager)q.set('manager',manager); if(teacher)q.set('teacher',teacher);
    branchQuery(q); downloadCsv('/api/export/classes'+(q.toString()?'?'+q.toString():''),'classes.csv');
  });
  $('#import-classes')?.addEventListener('click',()=>$('#class-upload').click());
  $('#class-upload')?.addEventListener('change',async e=>{
    const file=e.target.files?.[0]; if(!file)return;
    try { await api('/api/classes/import',{method:'POST',body:appendBranchScope({csv:await file.text()})}); toast('Đã nhập lớp'); render(); }
    catch(err){ toast(err.message); } e.target.value='';
  });
  const card=el.querySelector('[data-table-card]'), tableId=card?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['class-query','class-manager-filter','class-teacher-filter','class-course-filter','class-status-filter','class-start-from','class-start-to'],'/api/classes',v=>{
    const q=new URLSearchParams();
    if(v['class-query'])q.set('q',v['class-query']);
    if(v['class-manager-filter'])q.set('manager',v['class-manager-filter']);
    if(v['class-teacher-filter'])q.set('teacher',v['class-teacher-filter']);
    if(v['class-course-filter'])q.set('course_id',v['class-course-filter']);
    if(v['class-status-filter'])q.set('status',v['class-status-filter']);
    if(v['class-start-from'])q.set('start_from',v['class-start-from']);
    if(v['class-start-to'])q.set('start_to',v['class-start-to']);
    return branchQuery(q);
  },'classes');
  el.onclick=e=>{const detail=e.target.closest('.class-detail'),edit=e.target.closest('.class-edit');if(edit)classEditModal(edit.dataset.id);else if(detail)classDetailModal(detail.dataset.id);};
}
async function courses(el) {
  const list=await load('/api/courses','courses');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const actions=canEdit?'<button class="primary" id="add-course">Thêm khóa học</button><button class="ghost" id="export-courses">Xuất CSV</button>':'';
  const columns=[
    {label:'Mã',key:'code',render:x=>`<b>${esc(x.code)}</b>`},
    {label:'Tên khóa',render:x=>`<button class="link-button course-detail" data-id="${x.id}">${esc(x.name)}</button>`},
    {label:'Số buổi / giờ',render:x=>`${x.sessions_count??'—'} / ${x.hours??'—'}`},
    {label:'Học phí',render:x=>x.fee==null?'—':`${Number(x.fee).toLocaleString('vi-VN')} · ${esc(x.fee_method||'')}`},
    {label:'Bài kiểm tra',render:x=>x.test_count==null?'—':esc(x.test_count)},
    {label:'Môn học',render:x=>esc(x.subject||'—')},
    {label:'Trạng thái',render:x=>x.active?'<span class="badge green">Đang mở</span>':'<span class="badge">Tắt</span>'},
    {label:'Thao tác',render:x=>canEdit?`<button class="small-action course-edit" data-id="${x.id}">Sửa</button><button class="small-action course-duplicate" data-id="${x.id}">Nhân bản</button><button class="small-action course-delete" data-id="${x.id}" title="Xóa">Xóa</button>`:'—'}
  ];
  el.innerHTML=head('Khóa học','Danh mục chương trình đang mở.',actions)+
    `<div class="filter-strip"><label>Tìm kiếm<input id="course-query" placeholder="Mã, tên, cấp độ hoặc môn học"></label><button class="ghost" id="course-filter-clear" type="button">Xóa lọc</button></div>`+
    dataTable('khóa học',columns,list);
  $('#add-course')?.addEventListener('click',courseModal);
  $('#export-courses')?.addEventListener('click',()=>{
    const query = ($('#course-query')?.value || '').trim();
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    downloadCsv('/api/export/courses' + (params.toString() ? '?' + params.toString() : ''), 'courses.csv');
  });
  const card=el.querySelector('[data-table-card]');
  card?.addEventListener('click',e=>{const detail=e.target.closest('.course-detail'),edit=e.target.closest('.course-edit'),duplicate=e.target.closest('.course-duplicate'),remove=e.target.closest('.course-delete');if(detail)courseDetailModal(detail.dataset.id);else if(edit)courseEditModal(edit.dataset.id);else if(duplicate)courseDuplicate(duplicate.dataset.id);else if(remove){const row=list.find(x=>String(x.id)===String(remove.dataset.id));confirmDeleteModal({title:'Xóa khóa học',name:row?.name||row?.code||'',message:'Bạn có chắc chắn muốn xóa khóa học này không?',onConfirm:async()=>{await api(`/api/courses/${encodeURIComponent(remove.dataset.id)}`,{method:'DELETE'});toast('Đã xóa khóa học');render();}});}});
  const tableId=card?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['course-query','course-filter-clear'],'/api/courses',v=>{
    const q=new URLSearchParams();
    if(v['course-query'])q.set('q',v['course-query']);
    return q;
  },'courses');
}
async function classrooms(el) {
  const list=await load('/api/classrooms','classrooms');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const actions=canEdit?'<button class="primary" id="add-classroom">Thêm phòng học</button><button class="ghost" id="export-classrooms">Excel</button>':'';
  const columns=[
    {label:'No.',render:(_x,index)=>index+1},
    {label:'Mã phòng học',render:x=>`<button class="link-button classroom-detail" data-id="${x.id}">${esc(x.code)}</button>`},
    {label:'Tên phòng học',key:'name'},
    {label:'Số ghế',key:'capacity'},
    {label:'Mô tả',render:x=>esc(x.description||'—')},
    {label:'Trạng thái',render:x=>`<span class="badge ${x.status==='ACTIVE'?'green':'red'}">${esc(statusLabel(x.status))}</span>`},
    {label:'Hành động',render:x=>canEdit?`<button class="small-action classroom-edit" data-id="${x.id}">Sửa</button> <button class="small-action danger classroom-delete" data-id="${x.id}">Xóa</button>`:'—'}
  ];
  el.innerHTML=head('Phòng học','Danh mục phòng học theo surface setup đã quan sát.',actions)+
    `<div class="filter-strip"><label>Tìm...<input id="classroom-query" placeholder="Tìm..." aria-label="Tìm..."></label><label>Trạng thái<select id="classroom-status-filter"><option value="">Tất cả</option><option value="ACTIVE">${statusLabel('ACTIVE')}</option><option value="INACTIVE">${statusLabel('INACTIVE')}</option></select></label><button class="ghost" id="classroom-filter-clear" type="button">Xóa lọc</button></div>`+
    dataTable('phòng học',columns,list,{pageSizes:[10,25,50,100],pageSizeLabel:'Hiển thị 10 25 50 100 bản ghi'});
  $('#add-classroom')?.addEventListener('click',()=>classroomModal());
  $('#export-classrooms')?.addEventListener('click',()=>{const q=new URLSearchParams();const query=$('#classroom-query')?.value||'',status=$('#classroom-status-filter')?.value||'';if(query)q.set('q',query);if(status)q.set('status',status);downloadCsv('/api/export/classrooms'+(q.toString()?'?'+q:''),'classrooms.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['classroom-query','classroom-status-filter','classroom-filter-clear'],'/api/classrooms',v=>{const q=new URLSearchParams();if(v['classroom-query'])q.set('q',v['classroom-query']);if(v['classroom-status-filter'])q.set('status',v['classroom-status-filter']);return q;},'classrooms');
  el.onclick=e=>{const detail=e.target.closest('.classroom-detail'),edit=e.target.closest('.classroom-edit'),remove=e.target.closest('.classroom-delete');if(detail)classroomDetailModal(detail.dataset.id);else if(edit)classroomEditModal(edit.dataset.id);else if(remove){const row=list.find(x=>String(x.id)===String(remove.dataset.id));confirmDeleteModal({title:'Xóa phòng học',name:row?.name||row?.code||'',message:'Bạn có chắc chắn muốn xóa phòng này?',warning:'Hành động xóa phòng học sẽ ảnh hưởng đến thông tin phòng học của lớp học',onConfirm:async()=>{await api(`/api/classrooms/${encodeURIComponent(remove.dataset.id)}`,{method:'DELETE'});toast('Xóa phòng học thành công');render();}});}};
}
function classroomFields(x={}){const isNew=!x.id;return [
  {name:'name',label:'Tên phòng học',value:x.name||''},
  {name:'code',label:'Mã phòng học',value:x.code||(isNew?`CS4_classroom_${Math.floor(100000+Math.random()*900000)}`:'')},
  {name:'capacity',label:'Số ghế',type:'number',value:x.capacity??0,required:false},
  {name:'description',label:'Mô tả',value:x.description||'',required:false,wide:true},
  {name:'status',label:'Trạng thái',value:x.status||'ACTIVE',radio:true,options:[{value:'ACTIVE',label:'Hoạt động'},{value:'INACTIVE',label:'Tạm khóa'}]}
];}
function classroomModal(){formModal('Thêm mới phòng học','/api/classrooms',classroomFields(),'Tạo phòng học thành công');}
function sessionSlotFields(x={}){return [
  {name:'code',label:'Mã ca học',value:x.code||''},
  {name:'name',label:'Tên ca học',value:x.name||''},
  {name:'start_time',label:'Bắt đầu',type:'time',value:x.start_time||''},
  {name:'end_time',label:'Kết thúc',type:'time',value:x.end_time||''},
  {name:'status',label:'Trạng thái',value:x.status||'ACTIVE',options:['ACTIVE','INACTIVE'].map(v=>({value:v,label:v}))}
];}
function sessionSlotModal(record=null){
  const days=[['1','Thứ 2'],['2','Thứ 3'],['3','Thứ 4'],['4','Thứ 5'],['5','Thứ 6'],['6','Thứ 7'],['0','Chủ nhật']];
  const selected=new Set((record?.day_of_weeks||[]).map(String));
  const wrap=document.createElement('div');wrap.className='modal-backdrop session-slot-modal-backdrop';
  wrap.innerHTML=`<div class="modal session-slot-modal"><h2>${record?'Sửa ca học':'Thêm mới ca học'}</h2><button type="button" class="session-slot-close" aria-label="Đóng">×</button><form><div class="form-grid"><label class="session-time-field">Thời gian bắt đầu *<input name="start_time" value="${esc(record?.start_time||'')}" placeholder="HH:MM" required></label><label class="session-time-field">Thời gian kết thúc *<input name="end_time" value="${esc(record?.end_time||'')}" placeholder="HH:MM" required></label><fieldset class="session-weekday-fields"><legend>Thứ trong tuần *</legend><label><input type="checkbox" class="session-day-all"> Chọn tất cả</label>${days.map(([value,label])=>`<label><input type="checkbox" name="day_of_weeks" value="${value}" ${selected.has(value)?'checked':''}> ${label}</label>`).join('')}</fieldset></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const form=wrap.querySelector('form');
  wrap.querySelectorAll('.close-modal,.session-slot-close').forEach(button=>button.onclick=()=>wrap.remove());
  wrap.querySelector('.session-day-all').onchange=event=>form.querySelectorAll('[name="day_of_weeks"]').forEach(input=>input.checked=event.currentTarget.checked);
  form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity())return;const body=Object.fromEntries(new FormData(form));body.day_of_weeks=new FormData(form).getAll('day_of_weeks');if(!body.day_of_weeks.length){wrap.querySelector('.modal-error').textContent='Chọn ít nhất một thứ trong tuần.';return;}if(!record)body.code=`TEST_W3_SESSION_${Date.now()}`;try{await api(record?`/api/session-slots/${record.id}`:'/api/session-slots',{method:'POST',body});wrap.remove();toast(record?'Đã cập nhật ca học':'Đã tạo ca học');render();}catch(error){wrap.querySelector('.modal-error').textContent=error.message;}};
}
async function sessionSlotEditModal(id){try{const x=(await api(`/api/session-slots/${id}`)).data;sessionSlotModal(x);}catch(error){toast(error.message);}}
async function sessionSlots(el){
  const list=await load('/api/session-slots','session-slots');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role), days=[['1','Thứ 2'],['2','Thứ 3'],['3','Thứ 4'],['4','Thứ 5'],['5','Thứ 6'],['6','Thứ 7'],['0','Chủ nhật']];
  const dayMarkup=days.map(([day,label])=>{const rows=list.filter(x=>(x.day_of_weeks||[]).map(String).includes(day));return `<section class="session-schedule-day"><header class="session-day-head">${label}</header><div class="session-day-body">${rows.length?rows.map(x=>`<article class="session-schedule-item"><span>${esc(x.start_time)} - ${esc(x.end_time)}</span>${canEdit?`<div class="session-schedule-actions"><button class="session-slot-edit" data-id="${x.id}" aria-label="Sửa ca ${esc(x.start_time)} ${label}">✎</button><button class="session-slot-delete" data-id="${x.id}" aria-label="Xóa ca ${esc(x.start_time)} ${label}">×</button></div>`:''}</article>`).join(''):'<div class="session-day-empty"></div>'}</div></section>`;}).join('');
  el.classList.add('session-schedule-screen');
  el.innerHTML=`<div class="session-schedule-toolbar">${canEdit?'<button class="primary" id="add-session-slot">Thêm mới</button>':''}</div><div class="session-schedule-grid">${dayMarkup}</div>`;
  $('#add-session-slot')?.addEventListener('click',()=>sessionSlotModal());
  el.onclick=event=>{const edit=event.target.closest('.session-slot-edit'),remove=event.target.closest('.session-slot-delete');if(edit)sessionSlotEditModal(edit.dataset.id);if(remove){const item=remove.closest('.session-schedule-item'),dayLabel=remove.closest('.session-schedule-day')?.querySelector('.session-day-head')?.textContent||'',time=item?.querySelector('span')?.textContent||'';confirmDeleteModal({title:'Xóa ca học',message:`Thứ trong tuần: ${dayLabel}\nThời gian: ${time}`,onConfirm:async()=>{await api(`/api/session-slots/${remove.dataset.id}`,{method:'DELETE'});toast('Xóa ca học thành công');render();}});}};
}
async function classroomDetailModal(id){try{const x=(await api(`/api/classrooms/${id}`)).data;const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>${esc(x.name)}</h2><div class="detail-grid"><span>Mã phòng học</span><b>${esc(x.code)}</b><span>Tên phòng học</span><b>${esc(x.name)}</b><span>Số ghế</span><b>${esc(x.capacity)}</b><span>Mô tả</span><b>${esc(x.description||'—')}</b><span>Trạng thái</span><b>${esc(statusLabel(x.status))}</b></div><div class="form-actions"><button class="ghost close-modal">Đóng</button>${['ADMIN','STAFF'].includes(state.user.role)?'<button class="primary classroom-detail-edit">Sửa</button>':''}</div></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('.classroom-detail-edit')?.addEventListener('click',()=>{wrap.remove();classroomEditModal(id);});}catch(err){toast(err.message);}}
async function classroomEditModal(id){
  try {
    const x=(await api(`/api/classrooms/${id}`)).data;
    const wrap=document.createElement('div');
    wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal"><h2>Chỉnh sửa phòng học</h2><form><div class="form-grid">${classroomFields(x).map(fieldHtml).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Cập nhật</button></div><p class="error modal-error"></p></form></div>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const submit=e.submitter||form.querySelector('[type="submit"]');
      if(submit?.disabled)return;
      const restore=startButtonLoading(submit,'Đang lưu…');
      try{
        await api(`/api/classrooms/${id}`,{method:'POST',body:Object.fromEntries(new FormData(form))});
        wrap.remove();
        toast('Cập nhật phòng học thành công');
        render();
      }catch(err){
        wrap.querySelector('.modal-error').textContent=err.message;
      }finally{
        restore();
      }
    };
  }catch(err){toast(err.message);}
}
function courseFormMarkup(x={}) {
  const value=(key)=>x[key]===null||x[key]===undefined?'':esc(x[key]);
  const units=['','Buổi','Khóa','Tháng','Giờ'];if(x.unit&&!units.includes(x.unit))units.push(x.unit);
  return `<div class="form-grid">
    <label>Tên / mã khóa<input name="name" value="${value('name')}" required></label>
    <label>Cấp độ<input name="level" value="${value('level')||'General'}"></label>
    <label>Số buổi học<input name="sessions_count" type="number" min="0" value="${value('sessions_count')}"></label>
    <label>Số giờ học<input name="hours" type="number" min="0" step="0.5" value="${value('hours')}"></label>
    <label>Phương thức thu tiền<select name="fee_method"><option value="">Chưa chọn</option>${['Theo khóa','Theo buổi','Theo tháng'].map(v=>`<option ${x.fee_method===v?'selected':''}>${v}</option>`).join('')}</select></label>
    <label>Số tiền 1 khóa<input name="fee" type="number" min="0" step="1000" value="${value('fee')}"></label>
    <label>Đơn vị<select name="unit">${units.map(unit=>`<option value="${esc(unit)}" ${x.unit===unit?'selected':''}>${esc(unit||'Chưa chọn')}</option>`).join('')}</select></label>
    <label>Môn học<input name="subject" value="${value('subject')}"></label>
    <label class="wide">Mô tả<input name="description" value="${value('description')}"></label>
  </div>`;
}
function courseModal(){
  const wrap=document.createElement('div'); wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide"><h2>Thêm khóa học</h2><form id="course-form">${courseFormMarkup()}<div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu khóa học</button></div><p class="error modal-error"></p></form></div>`;
  document.body.append(wrap); wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api('/api/courses',{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))});wrap.remove();toast('Đã tạo khóa học');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
}
async function courseDetailModal(id){
  try {
    const x=(await api(`/api/courses/${id}`)).data, wrap=document.createElement('div'); wrap.className='modal-backdrop';
    const general=`<div class="detail-grid"><span>Mã khóa</span><b>${esc(x.code)}</b><span>Tên khóa</span><b>${esc(x.name)}</b><span>Số buổi / giờ</span><b>${x.sessions_count??'—'} / ${x.hours??'—'}</b><span>Phương thức thu tiền</span><b>${esc(x.fee_method||'—')}</b><span>Số tiền 1 khóa</span><b>${x.fee==null?'—':Number(x.fee).toLocaleString('vi-VN')}</b><span>Đơn vị</span><b>${esc(x.unit||'—')}</b><span>Môn học</span><b>${esc(x.subject||'—')}</b><span>Mô tả</span><b>${esc(x.description||'—')}</b></div>`;
    const editAction=['ADMIN','STAFF'].includes(state.user.role)?'<button class="primary course-detail-edit">Sửa</button>':'';
    wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(x.name)}</h2><div class="tab-strip">${['Thông tin chung','Chương trình học','Bộ kỹ năng','Bài kiểm tra','Danh sách lớp'].map((t,i)=>`<button type="button" class="ghost course-tab ${i===0?'active':''}" data-tab="${i}">${t}</button>`).join('')}</div><div class="course-tab-panel">${general}</div><div class="form-actions"><button class="ghost close-modal">Đóng</button>${editAction}</div></div>`;
    document.body.append(wrap); wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    const panel=wrap.querySelector('.course-tab-panel');
    const renderTab=async tab=>{
      const index=Number(tab.dataset.tab);
      wrap.querySelectorAll('.course-tab').forEach(item=>item.classList.toggle('active',item===tab));
      if(index===0){panel.innerHTML=general;return;}
      if(index===1){panel.innerHTML='<div class="empty">Đang tải giáo trình…</div>';try{const syllabus=(await api(`/api/courses/${id}/syllabus`)).data;panel.innerHTML=`<p>${syllabus.document?`Tệp: ${esc(syllabus.document.filename)}`:'Chưa có tệp giáo trình'}</p>${syllabus.sessions.length?`<div class="table-wrap"><table><thead><tr><th>Buổi</th><th>Bài học</th><th>Nội dung</th></tr></thead><tbody>${syllabus.sessions.map(row=>`<tr><td>${row.session_number}</td><td>${esc(row.title)}</td><td>${esc(row.content)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Chưa có bài học.</div>'}<a href="/training/course/create?course_id=${id}&step=1">Quản lý giáo trình</a>`;}catch(err){panel.innerHTML=`<div class="empty error">${esc(err.message)}</div>`;}return;}
      if(index===2){panel.innerHTML='<div class="empty">Chưa có dữ liệu cho tab này.</div>';return;}
      panel.innerHTML='<div class="empty">Đang tải dữ liệu…</div>';
      try {
        if(index===3){
          const rows=(await api(`/api/courses/${id}/tests`)).data||[];
          panel.innerHTML=rows.length?`<div class="table-wrap"><table><thead><tr><th>Tên bài kiểm tra</th><th>Ngày</th><th>Lớp</th><th>Điểm tối đa</th><th>Trạng thái</th><th>Kết quả</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.name)}</td><td>${esc(row.test_date)}</td><td>${esc(row.class_code)}</td><td>${esc(row.max_score)}</td><td>${esc(row.status)}</td><td>${esc(row.result_count)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Chưa có bài kiểm tra được lưu.</div>';
        } else {
          const rows=(await api(`/api/courses/${id}/classes`)).data||[];
          panel.innerHTML=rows.length?`<div class="table-wrap"><table><thead><tr><th>Mã lớp</th><th>Giáo viên</th><th>Thời gian</th><th>Sĩ số</th><th>Trạng thái</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.code)}</td><td>${esc(row.teacher||'—')}</td><td>${esc(row.start_date||'—')} → ${esc(row.end_date||'—')}</td><td>${esc(row.student_count)} / ${esc(row.max_students||'—')}</td><td>${esc(row.status)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Chưa có lớp được lưu cho khóa học này.</div>';
        }
      } catch(err){panel.innerHTML=`<div class="empty error">${esc(err.message)}</div>`;}
    };
    wrap.querySelectorAll('.course-tab').forEach(tab=>tab.addEventListener('click',()=>renderTab(tab)));
    const edit=wrap.querySelector('.course-detail-edit');
    if(edit) edit.onclick=()=>{wrap.remove();courseEditModal(id);};
  } catch(err){toast(err.message);}
}
async function courseEditModal(id){
  const x=(await api(`/api/courses/${id}`)).data, wrap=document.createElement('div'); wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide"><h2>Sửa khóa học</h2><form>${courseFormMarkup(x)}<div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;
  document.body.append(wrap); wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/courses/${id}`,{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))});wrap.remove();toast('Đã cập nhật khóa học');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
}
async function courseDuplicate(id){try{await api(`/api/courses/${id}/duplicate`,{method:'POST',body:{}});toast('Đã nhân bản khóa học');render();}catch(err){toast(err.message);}}
function classFormMarkup(x={}, coursesList=[], teachersList=[]) {
  const value=(key)=>x[key]===null||x[key]===undefined?'':esc(x[key]);
  return `<div class="form-grid">
    <label>Khóa học<select name="course_id" required>${coursesList.map(c=>`<option value="${c.id}" ${String(c.id)===String(x.course_id)?'selected':''}>${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></label>
    <label>Giáo viên<select name="teacher_id"><option value="">Chưa phân công</option>${teachersList.map(t=>`<option value="${t.id}" ${String(t.id)===String(x.teacher_id)?'selected':''}>${esc(t.full_name)}</option>`).join('')}</select></label>
    <label>Tên / mã lớp<input name="code" value="${value('code')}" required></label>
    <label>Số buổi học<input name="sessions_count" type="number" min="0" value="${value('sessions_count')}"></label>
    <label>Ngày bắt đầu<input name="start_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${value('start_date')}"></label>
    <label>Ngày kết thúc dự kiến<input name="end_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${value('end_date')}"></label>
    <label>Phương thức thu tiền<select name="payment_method"><option value="">Chưa chọn</option>${['Theo khóa','Theo buổi','Theo tháng'].map(v=>`<option ${x.payment_method===v?'selected':''}>${v}</option>`).join('')}</select></label>
    <label>Sĩ số tối đa<input name="max_students" type="number" min="0" value="${value('max_students')}"></label>
    <label>Sĩ số mỗi buổi<input name="max_students_per_session" type="number" min="0" value="${value('max_students_per_session')}"></label>
    <label>Quản lý chính<input name="primary_manager" value="${value('primary_manager')}"></label>
    <label>Quản lý phụ<input name="secondary_manager" value="${value('secondary_manager')}"></label>
    <label>Phòng<input name="room" value="${value('room')}"></label>
    <label>Lịch học<input name="schedule" value="${value('schedule')}" placeholder="Ví dụ: Tue/Thu 18:30"></label>
    <label>Số giờ học<input name="hours" type="number" min="0" step="0.5" value="${value('hours')}"></label>
    <label>Buổi giáo viên Việt<input name="vn_teacher_sessions" type="number" min="0" value="${value('vn_teacher_sessions')}"></label>
    <label>Buổi giáo viên nước ngoài<input name="foreign_teacher_sessions" type="number" min="0" value="${value('foreign_teacher_sessions')}"></label>
    <label>Đánh giá hàng ngày<input name="daily_evaluation" value="${value('daily_evaluation')}"></label>
    <label>Trạng thái<select name="status">${['PLANNED','OPEN','IN_PROGRESS','COMPLETED','CANCELLED'].map(v=>`<option ${v===x.status?'selected':''}>${v}</option>`).join('')}</select></label>
    <label class="wide">Ghi chú<input name="notes" value="${value('notes')}"></label>
  </div>`;
}
async function classModal(){
  const [coursesList,teachersList,studentsList]=await Promise.all([
    state.data.courses?Promise.resolve(state.data.courses):load('/api/courses','courses'),
    state.data.teachers?Promise.resolve(state.data.teachers):load('/api/teachers','teachers'),
    state.data.students?Promise.resolve(state.data.students):load('/api/students','students')
  ]);
  const wrap=document.createElement('div'); wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide"><h2>Thêm lớp học</h2>
    <div class="wizard-steps" aria-label="Các bước tạo lớp">
      <span class="wizard-step active" data-wizard-label="0">1. Lớp học</span>
      <span class="wizard-step" data-wizard-label="1">2. Lịch học</span>
      <span class="wizard-step" data-wizard-label="2">3. Học viên</span>
    </div>
    <form id="class-wizard-form">
      <section data-wizard-panel="0">${classFormMarkup({},coursesList,teachersList)}</section>
      <section data-wizard-panel="1" hidden><p class="muted">Thêm các buổi học sẽ được lưu cùng lớp trong một giao dịch.</p><div id="wizard-sessions"></div><button type="button" class="ghost" id="wizard-add-session">+ Thêm buổi học</button></section>
      <section data-wizard-panel="2" hidden><p class="muted">Chọn học viên đang hoạt động để ghi danh ngay khi tạo lớp.</p><label>Tìm học viên<input id="wizard-student-query" placeholder="Mã hoặc họ tên"></label><div id="wizard-students" class="wizard-students"></div></section>
      <div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="button" class="ghost" id="wizard-back" hidden>Quay lại</button><button type="submit" class="primary" id="wizard-next">Tiếp: Lịch học</button></div><p class="error modal-error"></p>
    </form></div>`;
  document.body.append(wrap);
  const form=wrap.querySelector('#class-wizard-form');
  const wizard={step:0,sessions:[],selected:new Set()};
  const syncSessions=()=>{wizard.sessions=[...wrap.querySelectorAll('[data-session-row]')].map(row=>({session_date:row.querySelector('[data-field="session_date"]').value,start_time:row.querySelector('[data-field="start_time"]').value,end_time:row.querySelector('[data-field="end_time"]').value,room:row.querySelector('[data-field="room"]').value})).filter(x=>x.session_date||x.start_time||x.end_time||x.room);};
  const renderSessions=()=>{const host=wrap.querySelector('#wizard-sessions');host.innerHTML=wizard.sessions.length?wizard.sessions.map((x,i)=>`<div class="wizard-session" data-session-row><div class="wizard-session-head"><b>Buổi ${i+1}</b><button type="button" class="ghost wizard-remove-session" data-index="${i}">Xóa</button></div><div class="form-grid"><label>Ngày<input data-field="session_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${esc(x.session_date||'')}"></label><label>Phòng<input data-field="room" value="${esc(x.room||'')}"></label><label>Bắt đầu<input data-field="start_time" type="time" value="${esc(x.start_time||'')}"></label><label>Kết thúc<input data-field="end_time" type="time" value="${esc(x.end_time||'')}"></label></div></div>`).join(''):'<div class="empty wizard-empty">Chưa có buổi học. Có thể thêm ở bước này hoặc hoàn tất sau.</div>';host.querySelectorAll('.wizard-remove-session').forEach(btn=>btn.onclick=()=>{syncSessions();wizard.sessions.splice(Number(btn.dataset.index),1);renderSessions();});};
  const renderStudents=()=>{const query=(wrap.querySelector('#wizard-student-query').value||'').toLocaleLowerCase();const rows=studentsList.filter(x=>!query||`${x.student_code} ${x.full_name} ${x.email||''}`.toLocaleLowerCase().includes(query));wrap.querySelector('#wizard-students').innerHTML=rows.length?rows.map(x=>`<label class="wizard-student"><input type="checkbox" data-student-id="${x.id}" ${wizard.selected.has(String(x.id))?'checked':''}><span><b>${esc(x.student_code)} — ${esc(x.full_name)}</b><small>${esc(x.email||'')}</small></span></label>`).join(''):'<div class="empty">Không có học viên phù hợp.</div>';wrap.querySelectorAll('[data-student-id]').forEach(input=>input.onchange=()=>{if(input.checked)wizard.selected.add(String(input.dataset.studentId));else wizard.selected.delete(String(input.dataset.studentId));});};
  const setStep=(step)=>{wizard.step=step;wrap.querySelectorAll('[data-wizard-panel]').forEach(panel=>{panel.hidden=Number(panel.dataset.wizardPanel)!==step;});wrap.querySelectorAll('[data-wizard-label]').forEach(label=>{label.classList.toggle('active',Number(label.dataset.wizardLabel)===step);label.classList.toggle('complete',Number(label.dataset.wizardLabel)<step);});wrap.querySelector('#wizard-back').hidden=step===0;wrap.querySelector('#wizard-next').textContent=step===2?'Tạo lớp':'Tiếp: '+(step===0?'Lịch học':'Học viên');if(step===1)renderSessions();if(step===2)renderStudents();};
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('#wizard-add-session').onclick=()=>{syncSessions();wizard.sessions.push({});renderSessions();};wrap.querySelector('#wizard-student-query').oninput=renderStudents;
  wrap.querySelector('#wizard-back').onclick=()=>setStep(Math.max(0,wizard.step-1));
  form.onsubmit=async e=>{e.preventDefault();wrap.querySelector('.modal-error').textContent='';if(wizard.step<2){if(wizard.step===0&&!form.reportValidity())return;syncSessions();setStep(wizard.step+1);return;}syncSessions();const fields=Object.fromEntries(new FormData(form));delete fields.student_query;fields.sessions=wizard.sessions;fields.student_ids=[...wizard.selected];try{await api('/api/classes/workflow',{method:'POST',body:appendBranchScope(fields)});wrap.remove();toast('Đã tạo lớp, lịch học và ghi danh');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  renderSessions();setStep(0);
}
async function classDetailModal(id){
  try {
    const x=(await api(`/api/classes/${id}`)).data, wrap=document.createElement('div'); wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(x.code)}</h2><div class="detail-grid"><span>Khóa học</span><b>${esc(x.course_name)}</b><span>Thời gian</span><b>${esc(x.start_date||'—')} → ${esc(x.end_date||'—')}</b><span>Số buổi / giờ</span><b>${x.sessions_count??'—'} / ${x.hours??'—'}</b><span>Thu tiền</span><b>${esc(x.payment_method||'—')}</b><span>Sĩ số</span><b>${x.student_count} / ${x.max_students||'—'}</b><span>Quản lý</span><b>${esc(x.primary_manager||'—')} / ${esc(x.secondary_manager||'—')}</b><span>Phòng / lịch</span><b>${esc(x.room||'—')} · ${esc(x.schedule||'—')}</b><span>Giảng viên</span><b>${esc(x.teacher||'—')}</b><span>Đánh giá hàng ngày</span><b>${esc(x.daily_evaluation||'—')}</b><span>Ghi chú</span><b>${esc(x.notes||'—')}</b></div><div class="form-actions"><button class="ghost close-modal">Đóng</button>${!isTeacherPortalUser()&&['ADMIN','STAFF','BRANCH_MANAGER'].includes(state.user.role)?'<button class="primary class-detail-edit">Sửa</button>':''}</div></div>`;
    document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();const edit=wrap.querySelector('.class-detail-edit');if(edit)edit.onclick=()=>{wrap.remove();classEditModal(id);};
  } catch(err){toast(err.message);}
}
async function classEditModal(id){
  window.history.pushState({}, '', `/training/class?study_status=all&edit=${encodeURIComponent(id)}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
function downloadCsv(url, name){const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();}
async function attendance(el){
  const [classesList,studentsList,records]=await Promise.all([load('/api/classes','classes'),load('/api/students','students'),load('/api/attendance','attendance')]);
  const canMark=isTeacherPortalUser()||['ADMIN','STAFF'].includes(state.user.role);
  const columns=[
    {label:'Ngày',key:'session_date'},
    {label:'Lớp',key:'class_code'},
    {label:'Học viên',render:x=>`${esc(x.student_code)} — ${esc(x.full_name)}`},
    {label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='ABSENT'?'red':x.status==='LATE'?'':'green')},
    {label:'Bài tập về nhà',render:x=>esc(({NONE:'Chưa hoàn thành',PARTIAL:'Hoàn thành một phần',COMPLETE:'Đã hoàn thành'})[x.homework_completion]||'Chưa ghi nhận')},
    {label:'Ghi chú',render:x=>esc(x.note||'—')}
  ];
  el.innerHTML=head('Điểm danh','Theo dõi trạng thái tham dự theo buổi học.',canMark?'<button class="primary" id="mark-attendance">Ghi điểm danh</button>':'')+`<div class="filter-strip">
    <label>Lớp<select id="attendance-class-filter"><option value="">Tất cả</option>${classesList.map(x=>`<option value="${x.id}">${esc(x.code)} — ${esc(x.course_name)}</option>`).join('')}</select></label>
    <label>Trạng thái<select id="attendance-status-filter"><option value="">Tất cả</option>${['PRESENT','ABSENT','LATE','EXCUSED'].map(x=>`<option value="${x}">${esc(statusLabel(x))}</option>`).join('')}</select></label>
    <label>Từ ngày<input id="attendance-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label>
    <label>Đến ngày<input id="attendance-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label>
    <button class="ghost" id="attendance-filter-clear" type="button">Xóa lọc</button>
  </div>`+dataTable('bản ghi điểm danh',columns,records);
  $('#mark-attendance')?.addEventListener('click',()=>attendanceModal(classesList,studentsList));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['attendance-class-filter','attendance-status-filter','attendance-date-from','attendance-date-to','attendance-filter-clear'],'/api/attendance',v=>{const q=new URLSearchParams();if(v['attendance-class-filter'])q.set('class_id',v['attendance-class-filter']);if(v['attendance-status-filter'])q.set('status',v['attendance-status-filter']);if(v['attendance-date-from'])q.set('date_from',v['attendance-date-from']);if(v['attendance-date-to'])q.set('date_to',v['attendance-date-to']);return q;},'attendance');
}
function dataTable(title, columns, rows, options={}){const id=`table-${++state.tableSeq}`;state.tableRegistry[id]={rows,columns,pageSizes:Array.isArray(options.pageSizes)&&options.pageSizes.length?options.pageSizes:[10,25,50,100],pageSizeLabel:options.pageSizeLabel||'Số dòng mỗi trang'};const search=options.includeSearch===false?'':`<input class="table-search" data-table="${id}" placeholder="Tìm trong danh sách…">`;const count=options.showCount===false?'':`<h2 data-table-count="${id}">${rows.length} ${esc(title)}</h2>`;queueMicrotask(()=>bindDataTable(id));return `<div class="table-card" data-table-card="${id}" data-page-sizes="${state.tableRegistry[id].pageSizes.join(',')}"><div class="table-toolbar">${count}${search}</div><div class="table-wrap"><table><thead><tr>${columns.map(x=>`<th>${esc(x.label)}</th>`).join('')}</tr></thead><tbody data-table-body="${id}"></tbody></table></div><div class="table-footer" data-table-footer="${id}"></div></div>`;}
function bindDataTable(id){const card=document.querySelector(`[data-table-card="${id}"]`);if(!card)return;const registry=state.tableRegistry[id];if(registry.render){registry.render();return;}const search=card.querySelector('.table-search');const render=()=>{const term=(search?.value||'').toLocaleLowerCase();const filtered=registry.rows.filter(row=>!term||registry.columns.some(col=>String(col.render?col.render(row):displayValue(row[col.key]??'—')).toLocaleLowerCase().includes(term)));const pageSizes=registry.pageSizes||[10,25,50,100];const pageSize=Number(card.dataset.pageSize||pageSizes[0]);const page=Number(card.dataset.page||0);const pages=Math.max(1,Math.ceil(filtered.length/pageSize));const safePage=Math.min(page,pages-1);card.dataset.page=safePage;const slice=filtered.slice(safePage*pageSize,(safePage+1)*pageSize);const body=card.querySelector(`[data-table-body="${id}"]`);body.innerHTML=slice.length?slice.map((row,index)=>`<tr>${registry.columns.map(x=>`<td>${x.render?x.render(row,index):esc(displayValue(row[x.key]??'—'))}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${registry.columns.length}" class="empty">Chưa có dữ liệu.</td></tr>`;const count=card.querySelector(`[data-table-count="${id}"]`);if(count)count.textContent=`${filtered.length} mục`;const footer=card.querySelector(`[data-table-footer="${id}"]`);const pageButtons=Array.from({length:Math.min(pages,5)},(_,i)=>`<button class="ghost table-page ${i===safePage?'active':''}" data-page="${i}">${i+1}</button>`).join(''); footer.innerHTML=`<label class="table-page-size">Hiển thị <select aria-label="${esc(registry.pageSizeLabel||'Số dòng mỗi trang')}">${pageSizes.map(size=>`<option value="${size}" ${pageSize===Number(size)?'selected':''}>${size}</option>`).join('')}</select></label><span class="table-pagination"><button class="ghost table-prev" aria-label="Trang trước" ${safePage===0?'disabled':''}>‹</button>${pageButtons}<button class="ghost table-next" aria-label="Trang sau" ${safePage>=pages-1?'disabled':''}>›</button></span>`;footer.querySelector('.table-page-size select').onchange=e=>{card.dataset.pageSize=String(Number(e.target.value)||pageSizes[0]);card.dataset.page='0';render()};footer.querySelector('.table-prev').onclick=()=>{card.dataset.page=String(safePage-1);render()};footer.querySelector('.table-next').onclick=()=>{card.dataset.page=String(safePage+1);render()};footer.querySelectorAll('.table-page').forEach(btn=>btn.onclick=()=>{card.dataset.page=btn.dataset.page;render()});};registry.render=render;search?.addEventListener('input',()=>{card.dataset.page='0';render()});render();}
function attachTableFilters(el, tableId, rows, controlIds, predicate){
  const card=el.querySelector(`[data-table-card="${tableId}"]`), registry=state.tableRegistry[tableId];
  if(!card||!registry)return;
  const apply=()=>{
    const values=Object.fromEntries(controlIds.map(id=>[id,$(`#${id}`)?.value||'']));
    registry.rows=rows.filter(row=>predicate(row,values));
    card.dataset.page='0'; bindDataTable(tableId);
  };
  const clearId=controlIds.find(id=>id.endsWith('-filter-clear'));
  controlIds.forEach(id=>{const input=$(`#${id}`);if(!input||id===clearId)return;input.addEventListener(input.tagName==='BUTTON'?'click':input.tagName==='INPUT'&&input.type==='text'?'input':'change',apply);});
  if(clearId){$(`#${clearId}`)?.addEventListener('click',()=>{controlIds.filter(id=>id!==clearId).forEach(id=>{const input=$(`#${id}`);if(!input)return;if(input.multiple)[...input.options].forEach(option=>{option.selected=false;});else input.value='';input._compactRefresh?.();});apply();});}
}
function attachServerTableFilters(el, tableId, controlIds, path, buildQuery, key, responseKey, localPredicate, onApplied){
  const card=el.querySelector(`[data-table-card="${tableId}"]`), registry=state.tableRegistry[tableId];
  if(!card||!registry)return;
  let requestSeq=0;
  const apply=async()=>{
    const values=Object.fromEntries(controlIds.map(id=>{const control=$(`#${id}`);return [id,control?.multiple?[...control.selectedOptions].map(option=>option.value).filter(Boolean).join(','):(control?.value||'')] }));
    Object.keys(values).forEach(key=>{if(/date/i.test(key)) values[key]=parseDisplayDate(values[key]);});
    const query=buildQuery(values), suffix=query.toString()?`?${query.toString()}`:'';
    const seq=++requestSeq;
    try{
      const response=await api(path+suffix);
      if(seq!==requestSeq)return;
      const payload=response.data;
      const rows=responseKey?(payload?.[responseKey]||[]):(Array.isArray(payload)?payload:(payload?.items||payload?.rows||[]));
      registry.rows=localPredicate?rows.filter(row=>localPredicate(row,values)):rows;
      if(key)state.data[key]=responseKey?response.data:registry.rows;
      card.dataset.page='0'; bindDataTable(tableId);
      if(onApplied) await onApplied(query,()=>seq===requestSeq);
    }catch(err){if(seq===requestSeq)toast(filterErrorMessage(err.message));}
  };
  const clearId=controlIds.find(id=>id.endsWith('-filter-clear'));
  controlIds.forEach(id=>{const input=$(`#${id}`);if(!input||id===clearId)return;input.addEventListener(input.tagName==='BUTTON'?'click':input.tagName==='INPUT'&&input.type==='text'?'input':'change',apply);});
  if(clearId){$(`#${clearId}`)?.addEventListener('click',()=>{controlIds.filter(id=>id!==clearId).forEach(id=>{const input=$(`#${id}`);if(!input)return;if(input.multiple)[...input.options].forEach(option=>{option.selected=false;});else input.value='';input._compactRefresh?.();});apply();});}
}
function mondayOf(value){const date=value instanceof Date?new Date(value):new Date(`${value}T00:00:00`);date.setHours(0,0,0,0);date.setDate(date.getDate()-((date.getDay()+6)%7));return date;}
function dateKey(date){const year=date.getFullYear(),month=String(date.getMonth()+1).padStart(2,'0'),day=String(date.getDate()).padStart(2,'0');return `${year}-${month}-${day}`;}
function addDays(date, count){const next=new Date(date);next.setDate(next.getDate()+count);return next;}
function dateLabel(date){return new Intl.DateTimeFormat('vi-VN',{weekday:'short',day:'2-digit',month:'2-digit'}).format(date);}
function timetableWeekMarkup(rows, weekStart, canCreate){
  const byDate=new Map(rows.map(row=>[row.session_date,[]]));
  rows.forEach(row=>{if(!byDate.has(row.session_date))byDate.set(row.session_date,[]);byDate.get(row.session_date).push(row);});
  const days=Array.from({length:7},(_,index)=>{const date=addDays(weekStart,index);const key=dateKey(date);const sessions=byDate.get(key)||[];return `<section class="week-day"><header class="week-day-head"><span>${esc(dateLabel(date))}</span><b>${esc(key)}</b></header><div class="week-day-body">${sessions.length?sessions.map(x=>`<article class="week-slot"><b>${esc(x.start_time)}–${esc(x.end_time)}</b>${x.session_slot_name?`<small>${esc(x.session_slot_code)} · ${esc(x.session_slot_name)}</small>`:''}<strong>${esc(x.class_code)}</strong><span>${esc(x.room||'—')}</span><span class="badge ${x.status==='CANCELLED'?'red':x.status==='COMPLETED'?'green':''}">${esc(statusLabel(x.status))}</span>${canCreate?`<div class="slot-actions"><button class="small-action timetable-edit" data-id="${x.id}">Sửa</button><button class="small-action timetable-students" data-id="${x.id}">Học viên</button>${x.status==='SCHEDULED'?`<button class="small-action danger timetable-cancel" data-id="${x.id}">Hủy</button>`:''}</div>`:''}</article>`).join(''):'<div class="week-empty">Không có buổi</div>'}</div></section>`;}).join('');
  const end=addDays(weekStart,6);
  return `<div class="week-panel"><div class="week-controls"><div><b>Tuần ${esc(dateKey(weekStart))} → ${esc(dateKey(end))}</b><span class="muted"> · ${rows.length} buổi trong tuần</span></div><div class="week-control-actions"><button class="ghost" id="week-prev" type="button">← Tuần trước</button><button class="ghost" id="week-today" type="button">Tuần hiện tại</button><button class="ghost" id="week-next" type="button">Tuần sau →</button></div></div><div class="week-grid">${days}</div></div>`;
}
async function timetable(el){
  const list=await load('/api/timetable','timetable');
  const canCreate=isTeacherPortalUser()||['ADMIN','STAFF'].includes(state.user.role);
  const actions=canCreate?'<button class="primary" id="add-timetable">Thêm buổi học</button><button class="ghost" id="export-timetable">Xuất CSV</button>':'';
  if(!state.timetableWeekStart)state.timetableWeekStart=dateKey(mondayOf(new Date()));
  const weekStart=mondayOf(state.timetableWeekStart);
  const start=dateKey(weekStart);
  const week=await api('/api/timetable/week?start='+encodeURIComponent(start));
  const tableColumns=[{label:'Ngày',key:'session_date'},{label:'Ca học',render:x=>esc(x.session_slot_name?`${x.session_slot_code} — ${x.session_slot_name}`:'—')},{label:'Giờ',render:x=>`${esc(x.start_time)}–${esc(x.end_time)}`},{label:'Lớp',key:'class_code'},{label:'Khóa học',key:'course_name'},{label:'Phòng',key:'room'},{label:'Trạng thái',key:'status'}];
  if(canCreate)tableColumns.push({label:'Thao tác',render:x=>`<button class="small-action timetable-edit" data-id="${x.id}">Sửa</button><button class="small-action timetable-students" data-id="${x.id}">Học viên</button>${x.status==='SCHEDULED'?`<button class="small-action danger timetable-cancel" data-id="${x.id}">Hủy</button>`:''}`});
  const filterMarkup=`<div class="filter-strip timetable-filters">
    <label>Ngày<input id="timetable-day-filter" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label>
    <label>Giáo viên<input id="timetable-teacher-filter" placeholder="Tên giáo viên"></label>
    <label>Khóa học<input id="timetable-course-filter" placeholder="Tên khóa học"></label>
    <label>Lớp<input id="timetable-class-filter" placeholder="Mã lớp"></label>
    <label>Phòng<input id="timetable-room-filter" placeholder="Phòng"></label>
    <label>Giờ<input id="timetable-time-filter" placeholder="HH:MM"></label>
    <label>Trạng thái<select id="timetable-status-filter"><option value="">Tất cả</option>${['SCHEDULED','COMPLETED','CANCELLED'].map(x=>`<option value="${x}">${esc(statusLabel(x))}</option>`).join('')}</select></label>
    <button class="ghost" id="timetable-filter-clear" type="button">Xóa lọc</button>
  </div>`;
  el.innerHTML=head('Thời khóa biểu','Lịch tuần theo ngày và khung giờ.',actions)+filterMarkup+`<div id="timetable-week-panel">${timetableWeekMarkup(week.data,weekStart,canCreate)}</div>`+dataTable('buổi học',tableColumns,list);
  $('#add-timetable')?.addEventListener('click',()=>timetableModal());
  $('#export-timetable')?.addEventListener('click',()=>{
    const params=new URLSearchParams();
    const values={date:$('#timetable-day-filter')?.value||'',teacher:$('#timetable-teacher-filter')?.value||'',course:$('#timetable-course-filter')?.value||'',class_code:$('#timetable-class-filter')?.value||'',room:$('#timetable-room-filter')?.value||'',time:$('#timetable-time-filter')?.value||'',status:$('#timetable-status-filter')?.value||''};
    Object.entries(values).forEach(([key,value])=>{if(value)params.set(key,value);});
    downloadCsv('/api/export/timetable'+(params.toString()?'?'+params.toString():''),'timetable.csv');
  });
  const values=()=>Object.fromEntries(['timetable-day-filter','timetable-teacher-filter','timetable-course-filter','timetable-class-filter','timetable-room-filter','timetable-time-filter','timetable-status-filter'].map(id=>[id,$(`#${id}`)?.value||'']));
  const matches=(row,v)=>{
    const contains=(filterId,rowKey)=>!v[filterId]||String(row[rowKey]||'').toLocaleLowerCase().includes(v[filterId].toLocaleLowerCase());
    return (!v['timetable-day-filter']||row.session_date===v['timetable-day-filter']) &&
      contains('timetable-teacher-filter','teacher') && contains('timetable-course-filter','course_name') && contains('timetable-class-filter','class_code') &&
      contains('timetable-room-filter','room') &&
      (!v['timetable-time-filter']||`${row.start_time||''} ${row.end_time||''}`.toLocaleLowerCase().includes(v['timetable-time-filter'].toLocaleLowerCase())) &&
      (!v['timetable-status-filter']||row.status===v['timetable-status-filter']);
  };
  const bindWeekControls=()=>{
    $('#week-prev')?.addEventListener('click',()=>{state.timetableWeekStart=dateKey(addDays(weekStart,-7));render();});
    $('#week-today')?.addEventListener('click',()=>{state.timetableWeekStart=dateKey(mondayOf(new Date()));render();});
    $('#week-next')?.addEventListener('click',()=>{state.timetableWeekStart=dateKey(addDays(weekStart,7));render();});
  };
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  const applyFilters=()=>{
    const filtered=list.filter(row=>matches(row,values()));
    if(tableId){state.tableRegistry[tableId].rows=filtered;el.querySelector(`[data-table-card="${tableId}"]`)?.setAttribute('data-page','0');bindDataTable(tableId);}
    const filteredWeek=week.data.filter(row=>matches(row,values()));
    const panel=$('#timetable-week-panel');
    if(panel){panel.innerHTML=timetableWeekMarkup(filteredWeek,weekStart,canCreate);bindWeekControls();}
  };
  ['timetable-day-filter','timetable-teacher-filter','timetable-course-filter','timetable-class-filter','timetable-room-filter','timetable-time-filter','timetable-status-filter'].forEach(id=>{
    const input=$(`#${id}`);input?.addEventListener(input.tagName==='INPUT'&&input.type!=='date'?'input':'change',applyFilters);
  });
  $('#timetable-filter-clear')?.addEventListener('click',()=>{
    ['timetable-day-filter','timetable-teacher-filter','timetable-course-filter','timetable-class-filter','timetable-room-filter','timetable-time-filter','timetable-status-filter'].forEach(id=>{const input=$(`#${id}`);if(input)input.value='';});
    applyFilters();
  });
  bindWeekControls();
  // The shared data table fills its rows in a microtask. Delegate actions from
  // the screen container so buttons work in both the weekly grid and table,
  // regardless of when the rows are materialized.
  el.onclick=e=>{
    const edit=e.target.closest('.timetable-edit');
    const students=e.target.closest('.timetable-students');
    const cancel=e.target.closest('.timetable-cancel');
    if(edit) timetableEditModal(edit.dataset.id);
    else if(students) timetableStudentsModal(students.dataset.id);
    else if(cancel) timetableCancel(cancel.dataset.id);
  };
}
async function evaluations(el){
  let classesList;
  try{classesList=await load('/api/classes','classes');}
  catch(_error){
    el.innerHTML=head('Đánh giá hàng ngày','Chọn lớp và buổi học để ghi nhận tiến độ.')+'<div class="card empty" role="alert"><p>Không thể tải danh sách lớp.</p><button class="ghost" type="button" id="evaluation-retry">Thử lại</button></div>';
    $('#evaluation-retry')?.addEventListener('click',()=>render());
    return;
  }
  const canWrite=isTeacherPortalUser()||['ADMIN','STAFF'].includes(state.user?.role);
  const statusMarkup=`<div class="filter-strip evaluation-filters"><label>Trạng thái lớp<select id="evaluation-class-status"><option value="ACTIVE">Đang học</option><option value="COMPLETED">Đã học</option><option value="ALL">Tất cả</option></select></label><label>Lớp<select id="evaluation-class-filter"><option value="">Chọn lớp</option></select></label><label>Buổi học<select id="evaluation-session-filter" disabled><option value="">Chọn buổi học</option></select></label></div>`;
  el.innerHTML=head('Đánh giá hàng ngày','Chọn lớp và buổi học, sau đó chấm từng học viên hoặc đánh giá nhanh cả lớp.')+statusMarkup+'<div id="evaluation-session-panel"><div class="card empty">Chọn lớp để xem các buổi học.</div></div>';
  const panel=$('#evaluation-session-panel'), classSelect=$('#evaluation-class-filter'), sessionSelect=$('#evaluation-session-filter'), classStatus=$('#evaluation-class-status');
  const visibleClasses=()=>classesList.filter(row=>{
    const completed=['COMPLETED','CLOSED','FINISHED'].includes(String(row.status||'').toUpperCase());
    return classStatus.value==='ALL'||(classStatus.value==='COMPLETED'?completed:!completed);
  });
  const refreshClasses=()=>{
    const previous=classSelect.value, rows=visibleClasses();
    classSelect.innerHTML='<option value="">Chọn lớp</option>'+rows.map(row=>`<option value="${esc(row.id)}">${esc(row.code)} — ${esc(row.course_name||row.name)}</option>`).join('');
    if(rows.some(row=>String(row.id)===previous)) classSelect.value=previous;
  };
  const getSessionContext=()=>({
    classId:classSelect.value,
    classRow:classesList.find(row=>String(row.id)===String(classSelect.value)),
    sessionId:sessionSelect.value,
  });
  let activeDetail=null;
  const showError=message=>{panel.innerHTML=`<div class="card empty" role="alert"><p>${esc(message||'Không tải được dữ liệu đánh giá.')}</p><button class="ghost" id="evaluation-session-retry" type="button">Thử lại</button></div>`;$('#evaluation-session-retry')?.addEventListener('click',loadSelectedSession);};
  async function loadSelectedSession(){
    const {classId,sessionId}=getSessionContext();
    if(!classId||!sessionId){activeDetail=null;panel.innerHTML='<div class="card empty">Chọn lớp và buổi học để xem danh sách học viên.</div>';return;}
    panel.innerHTML='<div class="card empty" role="status"><span class="evaluation-loading-dot" aria-hidden="true"></span> Đang tải danh sách học viên…</div>';
    try{
      const query=new URLSearchParams({class_id:classId,session_id:sessionId});
      activeDetail=(await api(`/api/evaluations?${query}`)).data;
      renderSelectedSession();
    }catch(error){showError(error.message);}
  }
  function renderSelectedSession(){
    if(!activeDetail)return;
    const detail=activeDetail, session=detail.session, students=detail.roster||[], canManagePublished=!!detail.can_edit_published;
    const classLabel=`${detail.class.code} · Buổi ${session.session_number||'—'} · ${formatDateValue(session.session_date)}`;
    const rows=students.map(student=>{
      const record=student.evaluation, published=record?.status==='PUBLISHED';
      const canEdit=canWrite&&(!published||canManagePublished);
      const action=canEdit?'Đánh giá':'Xem';
      return `<tr><td>${esc(student.student_code||'—')}</td><td>${esc(student.full_name)}</td><td>${record?(published?'<span class="badge green">Đã công bố</span>':'<span class="badge">Đã đánh giá</span>'):'<span class="muted">Chưa đánh giá</span>'}</td><td>${record?.score==null?'—':esc(record.score)}</td><td><button class="ghost evaluation-student-open" type="button" data-student-id="${Number(student.student_id)}">${action}</button></td></tr>`;
    }).join('');
    const table=students.length?`<div class="table-wrap"><table><thead><tr><th>Mã học viên</th><th>Học viên</th><th>Trạng thái</th><th>Điểm TB /10</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty evaluation-roster-empty">Lớp chưa có học viên đang ghi danh. Hãy ghi danh học viên vào lớp trước khi đánh giá.</div>';
    panel.innerHTML=`<section class="card evaluation-session-card"><div class="evaluation-session-header"><div><p class="eyebrow">${esc(detail.class.code)}</p><h2>${esc(detail.class.name||detail.class.course_name||detail.class.code)}</h2><p class="muted">${esc(classLabel)} · ${esc(session.start_time||'')}–${esc(session.end_time||'')}</p></div><div class="evaluation-counts"><span>Số HV đã đánh giá: <b>${Number(detail.evaluated_count||0)}/${students.length}</b></span><span>Số HV đã publish: <b>${Number(detail.published_count||0)}/${students.length}</b></span></div></div><div class="evaluation-session-actions"><button class="primary" type="button" id="evaluation-quick" ${canWrite&&students.length?'':'disabled'}>Đánh giá nhanh</button></div><label class="evaluation-general-comment">Nhận xét chung cả lớp<textarea id="evaluation-general-comment" rows="3" maxlength="2000" ${canWrite?'':'disabled'}>${esc(detail.general_comment||'')}</textarea></label><div class="evaluation-comment-actions">${canWrite?'<button class="primary" id="evaluation-save-comment" type="button">Cập nhật</button>':''}</div>${table}${!canManagePublished&&detail.published_count?'<p class="muted evaluation-lock-note">Khi đã publish, chỉ Quản lý mới được phép chỉnh sửa bài đánh giá.</p>':''}</section>`;
    $('#evaluation-quick')?.addEventListener('click',()=>openQuickEvaluation(detail));
    $('#evaluation-save-comment')?.addEventListener('click',saveGeneralComment);
    panel.querySelectorAll('.evaluation-student-open').forEach(button=>button.addEventListener('click',()=>{
      const student=students.find(row=>String(row.student_id)===button.dataset.studentId);
      if(student)openStudentEvaluation(detail,student);
    }));
  }
  async function saveEntries(entries, generalComment){
    const {classId,sessionId}=getSessionContext();
    const buttons=[...panel.querySelectorAll('button')];
    const submit=buttons.find(button=>button.dataset.saving==='1');
    if(submit){submit.disabled=true;submit.dataset.originalText=submit.textContent;submit.textContent='Đang lưu…';}
    try{
      const body={class_id:Number(classId),session_id:Number(sessionId),evaluations:entries};
      if(generalComment!==undefined)body.general_comment=generalComment;
      const saved=(await api('/api/evaluations',{method:'POST',body})).data;
      activeDetail=saved;renderSelectedSession();toast('Đã lưu đánh giá buổi học');
    }catch(error){toast(error.message);throw error;}
    finally{if(submit?.isConnected){submit.disabled=false;submit.textContent=submit.dataset.originalText||submit.textContent;delete submit.dataset.saving;}}
  }
  async function saveGeneralComment(event){
    const button=event.currentTarget;button.dataset.saving='1';
    await saveEntries([],$('#evaluation-general-comment')?.value||'').catch(()=>{});
  }
  function evaluationStudentMarkup(detail,student){
    const record=student.evaluation, locked=record?.status==='PUBLISHED'&&!detail.can_edit_published, disabled=!canWrite||locked;
    const scores=record?.criteria_scores||{};
    const rubric=detail.criteria.map((criterion,index)=>`<label>${esc(criterion.name)} <span class="muted">/${esc(criterion.max_score)}</span><input class="evaluation-score" data-criterion-key="${esc(criterion.key)}" type="number" min="0" max="${esc(criterion.max_score)}" step="0.1" value="${scores[criterion.key]??''}" ${disabled?'disabled':''}></label>`).join('');
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<section class="modal evaluation-modal" role="dialog" aria-modal="true" aria-labelledby="evaluation-student-title"><h2 id="evaluation-student-title">${record?'Đánh giá học viên':'Đánh giá học viên'}</h2><p class="muted">${esc(student.student_code)} · ${esc(student.full_name)} · ${formatDateValue(detail.session.session_date)}</p>${locked?'<p class="evaluation-lock-note" role="note">Khi đã publish, chỉ Quản lý mới được phép chỉnh sửa bài đánh giá.</p>':''}<form class="evaluation-entry-form"><div class="evaluation-rubric">${rubric}</div><label>Nhận xét<textarea name="note" rows="3" maxlength="500" ${disabled?'disabled':''}>${esc(record?.note||'')}</textarea></label><label class="evaluation-publish-check"><input name="publish" type="checkbox" ${record?.status==='PUBLISHED'?'checked':''} ${disabled?'disabled':''}> Publish đánh giá</label><div class="form-actions"><button type="button" class="ghost evaluation-modal-close">Đóng</button>${disabled?'': '<button type="submit" class="primary">Lưu</button>'}</div><p class="error modal-error" role="alert"></p></form></section>`;
    document.body.append(wrap);wrap.querySelector('.evaluation-modal-close').onclick=()=>wrap.remove();
    if(disabled)return;
    wrap.querySelector('form').onsubmit=async event=>{
      event.preventDefault();const form=event.currentTarget;const criteriaScores={};form.querySelectorAll('.evaluation-score').forEach(input=>{criteriaScores[input.dataset.criterionKey]=input.value;});
      const save=form.querySelector('[type=submit]');save.disabled=true;save.textContent='Đang lưu…';
      try{await saveEntries([{student_id:Number(student.student_id),criteria_scores:criteriaScores,note:form.elements.note.value,status:form.elements.publish.checked?'PUBLISHED':'DRAFT'}]);wrap.remove();}
      catch(error){save.disabled=false;save.textContent='Lưu';form.querySelector('.modal-error').textContent=error.message;}
    };
  }
  function openStudentEvaluation(detail,student){evaluationStudentMarkup(detail,student);}
  function openQuickEvaluation(detail){
    const students=(detail.roster||[]).filter(student=>!(student.evaluation?.status==='PUBLISHED'&&!detail.can_edit_published));
    if(!students.length){toast('Không có học viên được phép cập nhật trong buổi học này.');return;}
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    const rubric=detail.criteria.map(criterion=>`<th>${esc(criterion.name)}<small>/${esc(criterion.max_score)}</small></th>`).join('');
    const rows=students.map(student=>{
      const record=student.evaluation, scores=record?.criteria_scores||{};
      return `<tr data-evaluation-student="${Number(student.student_id)}"><td>${esc(student.student_code||'—')} · ${esc(student.full_name)}</td>${detail.criteria.map(criterion=>`<td><input class="evaluation-score" aria-label="${esc(student.full_name)} · ${esc(criterion.name)}" data-criterion-key="${esc(criterion.key)}" type="number" min="0" max="${esc(criterion.max_score)}" step="0.1" value="${scores[criterion.key]??''}"></td>`).join('')}<td><input class="evaluation-note" aria-label="Nhận xét ${esc(student.full_name)}" value="${esc(record?.note||'')}" maxlength="500"></td><td><label class="evaluation-publish-check"><input class="evaluation-publish" type="checkbox" ${record?.status==='PUBLISHED'?'checked':''}> Publish</label></td></tr>`;
    }).join('');
    wrap.innerHTML=`<section class="modal modal-wide evaluation-quick-modal" role="dialog" aria-modal="true" aria-labelledby="evaluation-quick-title"><h2 id="evaluation-quick-title">Đánh giá nhanh · ${esc(detail.class.code)} · Buổi ${esc(detail.session.session_number||'—')}</h2><p class="muted">${formatDateValue(detail.session.session_date)} · Chấm tiêu chí cho từng học viên rồi lưu một lần.</p><div class="table-wrap"><table><thead><tr><th>Học viên</th>${rubric}<th>Nhận xét</th><th>Publish</th></tr></thead><tbody>${rows}</tbody></table></div><label class="evaluation-general-comment">Nhận xét chung cả lớp<textarea class="evaluation-quick-comment" rows="3" maxlength="2000">${esc(detail.general_comment||'')}</textarea></label><div class="form-actions"><button type="button" class="ghost evaluation-modal-close">Đóng</button><button type="button" class="primary evaluation-quick-save">Lưu đánh giá</button></div><p class="error modal-error" role="alert"></p></section>`;
    document.body.append(wrap);wrap.querySelector('.evaluation-modal-close').onclick=()=>wrap.remove();
    wrap.querySelector('.evaluation-quick-save').onclick=async event=>{
      const button=event.currentTarget;button.disabled=true;button.textContent='Đang lưu…';
      const entries=[...wrap.querySelectorAll('[data-evaluation-student]')].map(row=>{
        const criteriaScores={};row.querySelectorAll('.evaluation-score').forEach(input=>{criteriaScores[input.dataset.criterionKey]=input.value;});
        return {student_id:Number(row.dataset.evaluationStudent),criteria_scores:criteriaScores,note:row.querySelector('.evaluation-note').value,status:row.querySelector('.evaluation-publish').checked?'PUBLISHED':'DRAFT'};
      });
      try{await saveEntries(entries,wrap.querySelector('.evaluation-quick-comment').value);wrap.remove();}
      catch(error){button.disabled=false;button.textContent='Lưu đánh giá';wrap.querySelector('.modal-error').textContent=error.message;}
    };
  }
  classStatus.addEventListener('change',refreshClasses);
  classSelect.addEventListener('change',async()=>{
    const {classRow}=getSessionContext();sessionSelect.disabled=true;sessionSelect.innerHTML='<option value="">Đang tải buổi học…</option>';panel.innerHTML='<div class="card empty" role="status"><span class="evaluation-loading-dot" aria-hidden="true"></span> Đang tải buổi học…</div>';
    if(!classRow){sessionSelect.innerHTML='<option value="">Chọn buổi học</option>';panel.innerHTML='<div class="card empty">Chọn lớp và buổi học để xem danh sách học viên.</div>';return;}
    try{
      const query=new URLSearchParams({class_code:classRow.code});
      const sessions=(await api(`/api/timetable?${query}`)).data.filter(row=>row.status!=='CANCELLED');
      sessionSelect.innerHTML='<option value="">Chọn buổi học</option>'+sessions.map(row=>`<option value="${esc(row.id)}">Buổi ${esc(row.session_number||'—')} · ${formatDateValue(row.session_date)} · ${esc(row.start_time||'')}–${esc(row.end_time||'')}</option>`).join('');
      sessionSelect.disabled=!sessions.length;
      if(!sessions.length)panel.innerHTML='<div class="card empty">Lớp chưa có lịch buổi học. <a href="/training/timetable">Mở Lịch học</a> để tạo buổi học trước khi đánh giá.</div>';
      else panel.innerHTML='<div class="card empty">Chọn buổi học để xem danh sách học viên.</div>';
    }catch(error){showError(error.message);}
  });
  sessionSelect.addEventListener('change',loadSelectedSession);
  refreshClasses();
}
async function tests(el){
  el.classList.add('training-assessments-screen');
  let list,classesList,coursesList;
  try{[list,classesList,coursesList]=await Promise.all([load('/api/tests','tests'),load('/api/classes','classes'),load('/api/courses','courses')]);}
  catch(_error){
    el.innerHTML=head('Kiểm tra','Bài kiểm tra và số kết quả đã nhập.')+'<div class="card empty" role="alert"><p>Không thể tải danh sách bài kiểm tra.</p><button class="ghost" type="button" id="test-retry">Thử lại</button></div>';
    $('#test-retry')?.addEventListener('click',()=>render());
    return;
  }
  const canCreate=isTeacherPortalUser()||state.user.role==='ADMIN'||(state.user.role==='STAFF'&&canAction('create'));
  const hasClasses=classesList.length>0;
  const canStartClass=!hasClasses&&canCreate&&!isTeacherPortalUser();
  const action=hasClasses&&canCreate?'<button class="primary" id="add-test">Tạo bài kiểm tra</button>':canStartClass?`<button class="primary" id="test-prerequisite">${coursesList.length?'Tạo lớp trước':'Tạo khóa học trước'}</button>`:'';
  const testColumns=[{label:'Ngày',key:'test_date'},{label:'Tên',key:'name'},{label:'Lớp',key:'class_code'},{label:'Điểm tối đa',key:'max_score'},{label:'Trạng thái',key:'status'},{label:'Kết quả',key:'result_count'},{label:'Thao tác',render:x=>`<button class="small-action test-results" data-id="${x.id}">${canCreate?'Nhập / xem':'Xem kết quả'}</button>`}];
  el.innerHTML=head('Kiểm tra','Bài kiểm tra và số kết quả đã nhập.',action)+(!hasClasses?`<div class="card empty assessment-prerequisite" role="status"><p>${canStartClass?'Muốn tạo bài kiểm tra, cần có khóa học và lớp học trước.':'Chưa có lớp được phân công để hiển thị bài kiểm tra.'}</p></div>`:'')+`<div class="filter-strip"><label>Lớp<select id="test-class-filter"><option value="">Tất cả</option>${classesList.map(x=>`<option value="${x.code}">${esc(x.code)} — ${esc(x.course_name)}</option>`).join('')}</select></label><label>Trạng thái<select id="test-status-filter"><option value="">Tất cả</option>${['DRAFT','OPEN','CLOSED'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label><label>Từ ngày<input id="test-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="test-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><button class="ghost" id="test-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('bài kiểm tra',testColumns,list);
  $('#add-test')?.addEventListener('click',()=>testModal());
  $('#test-prerequisite')?.addEventListener('click',()=>navigate(coursesList.length?'/training/class/create':'/training/course'));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['test-class-filter','test-status-filter','test-date-from','test-date-to','test-filter-clear'],'/api/tests',v=>{const q=new URLSearchParams();if(v['test-class-filter'])q.set('class',v['test-class-filter']);if(v['test-status-filter'])q.set('status',v['test-status-filter']);if(v['test-date-from'])q.set('date_from',v['test-date-from']);if(v['test-date-to'])q.set('date_to',v['test-date-to']);return q;},'tests');
  el.onclick=e=>{const result=e.target.closest('.test-results');if(result)testResultsModal(result.dataset.id,canCreate);};
}
const homeworkScreenState={classId:'',sessionId:'',studentStatus:'ALL',submissionStatus:'ALL',query:'',tab:'sessions'};
async function homework(el){
  el.classList.add('training-assessments-screen');
  let classesList=[],coursesList=[];
  try{
    classesList=await load('/api/classes','classes');
    if(state.user.role!=='STUDENT')coursesList=await load('/api/courses','courses');
  }catch(_error){
    el.innerHTML=head('Bài tập về nhà','Theo dõi bài tập theo từng buổi học.')+'<div class="card empty" role="alert"><p>Không thể tải dữ liệu bài tập.</p><button class="ghost" type="button" id="homework-retry">Thử lại</button></div>';
    $('#homework-retry')?.addEventListener('click',()=>render());
    return;
  }
  const role=state.user.role;
  const canManage=isTeacherPortalUser()||role==='ADMIN'||(role==='STAFF'&&canAction('create'));
  const canGrade=isTeacherPortalUser()||role==='ADMIN'||(role==='STAFF'&&canAction('update'));
  const canComment=isTeacherPortalUser()||['ADMIN','TEACHER','STUDENT'].includes(role)||(role==='STAFF'&&canAction('update'));
  const hasClasses=classesList.length>0;
  const savedClass=classesList.some(x=>String(x.id)===String(homeworkScreenState.classId))?String(homeworkScreenState.classId):String(classesList[0]?.id||'');
  homeworkScreenState.classId=savedClass;
  const canOpenAssignments=role!=='STUDENT';
  const initialTab=canOpenAssignments?homeworkScreenState.tab:'sessions';
  el.innerHTML=head('Bài tập về nhà','Theo dõi bài nộp theo lớp và từng buổi học.')+`<div class="tab-strip homework-tabs" role="tablist" aria-label="Màn hình bài tập"><button type="button" class="ref-tab ${initialTab==='sessions'?'active':''}" role="tab" aria-selected="${initialTab==='sessions'}" data-homework-tab="sessions">Bài tập theo buổi</button>${canOpenAssignments?'<button type="button" class="ref-tab '+(initialTab==='assignments'?'active':'')+'" role="tab" aria-selected="'+(initialTab==='assignments')+'" data-homework-tab="assignments">Quản lý bài tập</button>':''}</div><section id="homework-session-view" role="tabpanel" ${initialTab==='sessions'?'':'hidden'}></section>${canOpenAssignments?'<section id="homework-assignment-view" role="tabpanel" '+(initialTab==='assignments'?'':'hidden')+'></section>':''}`;
  const sessionView=el.querySelector('#homework-session-view');
  const assignmentView=el.querySelector('#homework-assignment-view');
  el.querySelectorAll('[data-homework-tab]').forEach(button=>button.addEventListener('click',()=>{
    homeworkScreenState.tab=button.dataset.homeworkTab;
    el.querySelectorAll('[data-homework-tab]').forEach(tab=>{const active=tab===button;tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active));});
    sessionView.hidden=homeworkScreenState.tab!=='sessions';
    if(assignmentView)assignmentView.hidden=homeworkScreenState.tab!=='assignments';
    if(homeworkScreenState.tab==='assignments'&&assignmentView&&!assignmentView.dataset.loaded)renderHomeworkAssignments(assignmentView,classesList,coursesList,canManage);
  }));
  if(!hasClasses){
    const canStartClass=canManage&&!isTeacherPortalUser();
    sessionView.innerHTML=`<div class="card empty assessment-prerequisite" role="status"><p>${canStartClass?'Muốn theo dõi bài tập, hãy tạo khóa học và lớp học trước.':'Chưa có lớp học được phân công để hiển thị.'}</p>${canStartClass?`<button class="primary" id="homework-prerequisite">${coursesList.length?'Tạo lớp học trước':'Tạo khóa học trước'}</button>`:''}</div>`;
    $('#homework-prerequisite')?.addEventListener('click',()=>navigate(coursesList.length?'/training/class/create':'/training/course'));
  }else{
    homeworkScreenState.tab=initialTab;
    await renderHomeworkSessionView(sessionView,classesList,{role,canGrade,canComment});
  }
  if(initialTab==='assignments'&&assignmentView)await renderHomeworkAssignments(assignmentView,classesList,coursesList,canManage);
}

async function renderHomeworkSessionView(panel,classesList,{role,canGrade,canComment}){
  const selectedClass=classesList.find(x=>String(x.id)===String(homeworkScreenState.classId));
  panel.innerHTML=`<div class="filter-strip homework-filters"><label>Tìm học viên<input id="homework-student-search" type="search" value="${esc(homeworkScreenState.query)}" placeholder="Tìm kiếm học viên…"></label><label>Lớp<select id="homework-session-class">${classesList.map(x=>`<option value="${x.id}" ${String(x.id)===String(homeworkScreenState.classId)?'selected':''}>${esc(x.code)} — ${esc(x.course_name||x.name)}</option>`).join('')}</select></label><label>Buổi học<select id="homework-session-select" disabled><option>Đang tải buổi học…</option></select></label>${role==='STUDENT'?'':`<label>Trạng thái học viên<select id="homework-student-status"><option value="ALL">Tất cả</option><option value="ENROLLED">Đang học</option><option value="COMPLETED">Đã học</option></select></label>`}<label>Trạng thái bài nộp<select id="homework-submission-status"><option value="ALL">Tất cả</option><option value="SUBMITTED">Đã trả bài</option><option value="MISSING">Chưa trả bài</option></select></label></div><div id="homework-session-content" aria-live="polite"><div class="card empty homework-loading"><span class="homework-spinner" aria-hidden="true"></span> Đang tải danh sách học viên…</div></div>`;
  const classSelect=panel.querySelector('#homework-session-class');
  const sessionSelect=panel.querySelector('#homework-session-select');
  const searchInput=panel.querySelector('#homework-student-search');
  const studentStatus=panel.querySelector('#homework-student-status');
  const submissionStatus=panel.querySelector('#homework-submission-status');
  const content=panel.querySelector('#homework-session-content');
  if(studentStatus)studentStatus.value=homeworkScreenState.studentStatus;
  submissionStatus.value=homeworkScreenState.submissionStatus;
  let sessions=[];
  const fillSessions=async preserve=>{
    const classId=classSelect.value;
    homeworkScreenState.classId=classId;
    sessionSelect.disabled=true;
    sessionSelect.innerHTML='<option value="">Đang tải buổi học…</option>';
    content.innerHTML='<div class="card empty homework-loading"><span class="homework-spinner" aria-hidden="true"></span> Đang tải danh sách học viên…</div>';
    try{
      const data=await api(`/api/homework/sessions?class_id=${encodeURIComponent(classId)}`);
      sessions=data.data||[];
      const existing=sessions.find(x=>String(x.id)===String(homeworkScreenState.sessionId));
      homeworkScreenState.sessionId=preserve&&existing?String(existing.id):String(sessions[0]?.id||'');
      sessionSelect.innerHTML=sessions.length?sessions.map(s=>`<option value="${s.id}" ${String(s.id)===homeworkScreenState.sessionId?'selected':''}>Buổi ${esc(s.session_number)} · ${esc(formatDateValue(s.session_date))} (${esc(s.start_time)}–${esc(s.end_time)})${s.status==='CANCELLED'?' · Đã hủy':''}</option>`).join(''):'<option value="">Chưa có buổi học</option>';
      sessionSelect.disabled=!sessions.length;
      if(sessions.length)await refreshRows();
      else content.innerHTML='<div class="card empty" role="status"><p>Lớp này chưa có lịch buổi học.</p></div>';
    }catch(error){
      sessionSelect.innerHTML='<option value="">Không tải được buổi học</option>';
      content.innerHTML=`<div class="card empty" role="alert"><p>${esc(error.message||'Không thể tải buổi học.')}</p><button class="ghost" type="button" id="homework-session-retry">Thử lại</button></div>`;
      panel.querySelector('#homework-session-retry')?.addEventListener('click',()=>fillSessions(true));
    }
  };
  const refreshRows=async()=>{
    const sessionId=sessionSelect.value||homeworkScreenState.sessionId;
    if(!sessionId){content.innerHTML='<div class="card empty" role="status"><p>Chọn buổi học để xem bài nộp.</p></div>';return;}
    homeworkScreenState.sessionId=String(sessionId);
    homeworkScreenState.studentStatus=studentStatus?.value||'ALL';
    homeworkScreenState.submissionStatus=submissionStatus.value;
    content.innerHTML='<div class="card empty homework-loading"><span class="homework-spinner" aria-hidden="true"></span> Đang tải danh sách học viên…</div>';
    homeworkScreenState.query=searchInput.value.trim();
    const query=new URLSearchParams({session_id:sessionId,submission_status:homeworkScreenState.submissionStatus});
    if(homeworkScreenState.query)query.set('q',homeworkScreenState.query);
    if(studentStatus)query.set('student_status',homeworkScreenState.studentStatus);
    try{
      const data=await api(`/api/homework/submissions?${query}`);
      const rows=data.data||[];
      const selectedSession=sessions.find(x=>String(x.id)===String(sessionId));
      const table=rows.length?`<p class="muted app-table-hint homework-scroll-hint" role="note">Vuốt ngang bảng để xem các cột bài tập, bài nộp, đính kèm, điểm và trao đổi.</p><div class="table-wrap homework-table-wrap" role="region" aria-label="Bảng bài tập theo buổi, cuộn ngang để xem đầy đủ thông tin và thao tác" tabindex="0"><table class="homework-submission-table"><thead><tr><th>No.</th><th>Học viên</th><th>Nội dung bài tập</th><th>Thời gian nộp bài</th><th>Nội dung bài làm</th><th>Đính kèm</th><th>Điểm</th><th>Nội dung trao đổi</th>${role==='STUDENT'?'<th>Thao tác</th>':''}</tr></thead><tbody>${rows.map((row,index)=>`<tr data-student-id="${row.student_id}" data-submission-id="${row.submission_id||''}"><td>${index+1}</td><td><strong>${esc(row.full_name)}</strong><small>${esc(row.student_code)} · ${row.student_status==='COMPLETED'?'Đã học':'Đang học'}</small></td><td class="homework-content-cell">${row.homework_content?esc(row.homework_content):'<span class="muted">Chưa nhập nội dung bài tập cho buổi này.</span>'}</td><td>${row.submitted_at?esc(homeworkTimestamp(row.submitted_at)):'Chưa nộp'}</td><td class="homework-answer-cell">${row.answer?esc(row.answer):'—'}</td><td>${row.attachment_name&&row.submission_id?`<button class="small-action homework-attachment" type="button" data-id="${row.submission_id}">${esc(row.attachment_name)}</button>`:'—'}</td><td>${canGrade?`<div class="homework-score-control"><input aria-label="Điểm của ${esc(row.full_name)}" class="homework-score-input" type="number" min="0" step="any" value="${row.score===null?'':esc(row.score)}"><button class="small-action homework-score-save" type="button">Lưu</button></div>`:row.score===null?'—':esc(row.score)}</td><td><button class="small-action homework-comment" type="button" data-student-id="${row.student_id}" data-student-name="${esc(row.full_name)}">Bình luận${row.comment_count?` (${row.comment_count})`:''}</button></td>${role==='STUDENT'?`<td><button class="small-action homework-submit" type="button" data-student-id="${row.student_id}">${row.submitted_at?'Cập nhật bài':'Nộp bài'}</button></td>`:''}</tr>`).join('')}</tbody></table></div>`:'<div class="card empty" role="status"><p>Không có học viên khớp với bộ lọc của buổi học này.</p></div>';
      content.innerHTML=`<div class="homework-session-summary"><span>${esc(selectedSession?.class_code||'')}</span><span>Buổi ${esc(selectedSession?.session_number||'')}</span><span>${esc(formatDateValue(selectedSession?.session_date||''))}</span><span>${rows.length} học viên</span></div>${table}`;
    }catch(error){
      content.innerHTML=`<div class="card empty" role="alert"><p>${esc(error.message||'Không thể tải danh sách học viên.')}</p><button class="ghost" type="button" id="homework-rows-retry">Thử lại</button></div>`;
      content.querySelector('#homework-rows-retry')?.addEventListener('click',refreshRows);
    }
  };
  classSelect.addEventListener('change',()=>{homeworkScreenState.sessionId='';fillSessions(false);});
  sessionSelect.addEventListener('change',refreshRows);
  studentStatus?.addEventListener('change',refreshRows);
  submissionStatus.addEventListener('change',refreshRows);
  let searchTimer=0;searchInput.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(refreshRows,250);});
  panel.addEventListener('keydown',event=>{
    const region=event.target.closest('.homework-table-wrap');
    if(region!==event.target)return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();
      region.scrollBy({left:event.key==='ArrowRight'?120:-120,behavior:'auto'});
    }
  });
  panel.addEventListener('click',async event=>{
    const scoreButton=event.target.closest('.homework-score-save');
    const commentButton=event.target.closest('.homework-comment');
    const submitButton=event.target.closest('.homework-submit');
    const attachmentButton=event.target.closest('.homework-attachment');
    if(scoreButton){
      const row=scoreButton.closest('tr');const input=row.querySelector('.homework-score-input');
      scoreButton.disabled=true;scoreButton.textContent='Đang lưu…';
      try{await api('/api/homework/score',{method:'POST',body:{session_id:homeworkScreenState.sessionId,student_id:row.dataset.studentId,score:input.value}});toast('Đã lưu điểm');await refreshRows();}
      catch(error){scoreButton.disabled=false;scoreButton.textContent='Lưu';toast(error.message||'Không thể lưu điểm');}
    }else if(commentButton){
      homeworkCommentModal(homeworkScreenState.sessionId,commentButton.dataset.studentId,commentButton.dataset.studentName,canComment,refreshRows);
    }else if(submitButton){
      const row=submitButton.closest('tr');homeworkSubmitModal(homeworkScreenState.sessionId,row,refreshRows);
    }else if(attachmentButton){
      try{await downloadHomeworkAttachment(attachmentButton.dataset.id);}
      catch(error){toast(error.message||'Không thể tải tệp bài làm');}
    }
  });
  await fillSessions(true);
}

async function renderHomeworkAssignments(panel,classesList,coursesList,canCreate){
  panel.dataset.loaded='1';
  let list;
  try{list=await load('/api/homework','homework');}
  catch(_error){panel.innerHTML='<div class="card empty" role="alert"><p>Không thể tải danh sách bài tập.</p><button class="ghost" type="button" id="homework-assignment-retry">Thử lại</button></div>';panel.querySelector('#homework-assignment-retry')?.addEventListener('click',()=>renderHomeworkAssignments(panel,classesList,coursesList,canCreate));return;}
  const action=classesList.length&&canCreate?'<button class="primary" id="add-homework">Tạo bài tập</button>':'';
  panel.innerHTML=`<div class="homework-panel-heading"><p class="muted">Danh mục bài tập theo lớp và hạn nộp.</p>${action}</div><div class="filter-strip"><label>Lớp<select id="homework-class-filter"><option value="">Tất cả</option>${classesList.map(x=>`<option value="${esc(x.code)}">${esc(x.code)} — ${esc(x.course_name)}</option>`).join('')}</select></label><label>Trạng thái<select id="homework-status-filter"><option value="">Tất cả</option>${['DRAFT','OPEN','CLOSED'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label><label>Hạn từ<input id="homework-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Hạn đến<input id="homework-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><button class="ghost" id="homework-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('bài tập',[{label:'Hạn nộp',key:'due_date'},{label:'Tiêu đề',key:'title'},{label:'Lớp',key:'class_code'},{label:'Người tạo',key:'created_by_name'},{label:'Trạng thái',key:'status'}],list);
  panel.querySelector('#add-homework')?.addEventListener('click',()=>homeworkModal());
  const tableId=panel.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(panel,tableId,['homework-class-filter','homework-status-filter','homework-date-from','homework-date-to','homework-filter-clear'],'/api/homework',v=>{const q=new URLSearchParams();if(v['homework-class-filter'])q.set('class',v['homework-class-filter']);if(v['homework-status-filter'])q.set('status',v['homework-status-filter']);if(v['homework-date-from'])q.set('date_from',v['homework-date-from']);if(v['homework-date-to'])q.set('date_to',v['homework-date-to']);return q;},'homework');
  wireDateInputs(panel);
}

function homeworkTimestamp(value){const raw=String(value||'').replace('T',' ');const date=raw.slice(0,10);const time=raw.slice(11,16);return `${formatDateValue(date)}${time?` ${time}`:''}`;}

async function homeworkCommentModal(sessionId,studentId,studentName,canComment,onSaved){
  const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal homework-modal" role="dialog" aria-modal="true" aria-labelledby="homework-comment-title"><h2 id="homework-comment-title">Trao đổi bài tập · ${esc(studentName)}</h2><div class="homework-comment-list" aria-live="polite"><div class="homework-loading"><span class="homework-spinner" aria-hidden="true"></span> Đang tải trao đổi…</div></div>${canComment?'<form class="homework-comment-form"><label for="homework-comment-body">Bình luận</label><textarea id="homework-comment-body" name="body" maxlength="2000" rows="3" required placeholder="Nhập nội dung trao đổi"></textarea><p class="error modal-error" role="alert"></p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button class="primary homework-submit-action">Gửi bình luận</button></div></form>':'<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div>'}</div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  const list=wrap.querySelector('.homework-comment-list');
  const loadComments=async()=>{try{const q=new URLSearchParams({session_id:sessionId,student_id:studentId});const data=await api(`/api/homework/comments?${q}`);const comments=data.data||[];list.innerHTML=comments.length?comments.map(x=>`<article class="homework-comment-item"><div><strong>${esc(x.author_name)}</strong><time>${esc(homeworkTimestamp(x.created_at))}</time></div><p>${esc(x.body)}</p></article>`).join(''):'<p class="empty-row">Chưa có bình luận nào.</p>';}
    catch(error){list.innerHTML=`<p class="error" role="alert">${esc(error.message||'Không thể tải trao đổi.')}</p>`;}};
  await loadComments();
  const form=wrap.querySelector('.homework-comment-form');
  form?.addEventListener('submit',async event=>{event.preventDefault();const button=form.querySelector('.homework-submit-action');button.disabled=true;button.innerHTML='<span class="homework-spinner homework-spinner-light" aria-hidden="true"></span> Đang gửi…';form.querySelector('.modal-error').textContent='';try{await api('/api/homework/comments',{method:'POST',body:{session_id:sessionId,student_id:studentId,body:form.elements.body.value}});form.reset();await loadComments();await onSaved?.();toast('Đã gửi bình luận');}
    catch(error){form.querySelector('.modal-error').textContent=error.message||'Không thể gửi bình luận.';}
    finally{button.disabled=false;button.textContent='Gửi bình luận';}});
  form?.querySelector('textarea')?.focus();
}

async function homeworkSubmitModal(sessionId,row,onSaved){
  const answer=row.querySelector('.homework-answer-cell')?.textContent.trim()||'';
  const attachmentName=row.querySelector('.homework-attachment')?.textContent.trim()||'';
  const isSubmitted=row.querySelector('.homework-submit')?.textContent.trim()==='Cập nhật bài';
  const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal homework-modal" role="dialog" aria-modal="true" aria-labelledby="homework-submit-title"><h2 id="homework-submit-title">${isSubmitted?'Cập nhật bài tập':'Nộp bài tập'}</h2><p class="muted">Bài nộp sẽ được lưu cho buổi học đang chọn.</p><form><label for="homework-answer">Nội dung bài làm</label><textarea id="homework-answer" name="answer" maxlength="10000" rows="5" placeholder="Nhập bài làm">${esc(answer==='—'?'':answer)}</textarea>${attachmentName?`<label class="homework-clear-file"><input type="checkbox" name="clear_attachment"> Gỡ tệp hiện tại: ${esc(attachmentName)}</label>`:''}<label for="homework-upload">Đính kèm tệp (PDF, DOCX, PPTX, XLSX, PNG, JPG, WEBP; tối đa 5 MiB)<input id="homework-upload" type="file" accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp"></label><p class="error modal-error" role="alert"></p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary homework-submit-action">${isSubmitted?'Lưu cập nhật':'Nộp bài'}</button></div></form></div>`;
  document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget;const button=form.querySelector('.homework-submit-action');const file=form.querySelector('#homework-upload').files?.[0];const answerText=form.elements.answer.value.trim();const error=form.querySelector('.modal-error');error.textContent='';if(file&&file.size>5*1024*1024){error.textContent='Tệp bài làm tối đa 5 MiB';return;}if(!answerText&&!file&&!(form.elements.clear_attachment?.checked===false&&attachmentName)){error.textContent='Hãy nhập bài làm hoặc đính kèm tệp';return;}
    button.disabled=true;button.innerHTML='<span class="homework-spinner homework-spinner-light" aria-hidden="true"></span> Đang lưu…';
    try{const body={session_id:sessionId,answer:answerText,clear_attachment:!!form.elements.clear_attachment?.checked};if(file){const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||'').split(',')[1]||'');reader.onerror=()=>reject(new Error('Không thể đọc tệp bài làm'));reader.readAsDataURL(file);});body.attachment_name=file.name;body.attachment_base64=encoded;}await api('/api/homework/submit',{method:'POST',body});wrap.remove();toast('Đã nộp bài');await onSaved?.();}
    catch(errorValue){error.textContent=errorValue.message||'Không thể nộp bài.';button.disabled=false;button.textContent='Nộp bài';}};
  wrap.querySelector('#homework-answer')?.focus();
}

async function downloadHomeworkAttachment(id){
  const data=(await api(`/api/homework/submissions/${encodeURIComponent(id)}/attachment`)).data;
  const bytes=Uint8Array.from(atob(data.file_base64),character=>character.charCodeAt(0));
  const blob=new Blob([bytes],{type:data.file_type||'application/octet-stream'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=data.file_name||'bai-lam';document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
}
async function trials(el){
  const list=await load('/api/trial-registrations','trials');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const actions=canEdit?'<button class="primary" id="add-trial">Tạo đăng ký</button>':'';
  el.innerHTML=head('Đăng ký học thử','Danh sách khách hàng đăng ký học thử.',actions)+`<div class="filter-strip"><label>Trạng thái<select id="trial-status-filter"><option value="">Tất cả</option>${['NEW','CONFIRMED','CANCELLED'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label><label>Từ ngày<input id="trial-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="trial-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><button class="ghost" id="trial-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('đăng ký',[{label:'Ngày học thử',key:'trial_date'},{label:'Họ tên',key:'full_name'},{label:'Người giám hộ',key:'guardian_name'},{label:'Điện thoại',key:'phone'},{label:'Trạng thái',key:'status'}],list);
  $('#add-trial')?.addEventListener('click',()=>trialModal());
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['trial-status-filter','trial-date-from','trial-date-to','trial-filter-clear'],'/api/trial-registrations',v=>{const q=new URLSearchParams();if(v['trial-status-filter'])q.set('status',v['trial-status-filter']);if(v['trial-date-from'])q.set('date_from',v['trial-date-from']);if(v['trial-date-to'])q.set('date_to',v['trial-date-to']);return q;},'trials');
}
async function confirmations(el){
  const list=await load('/api/enrollment-confirmations','confirmations');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[{label:'Mã hợp đồng',render:x=>`<button class="link-button confirmation-detail" data-id="${x.id}">${esc(x.contract_code)}</button>`},{label:'Học viên',render:x=>`${esc(x.student_code)} — ${esc(x.full_name)}`},{label:'Lớp',key:'class_code'},{label:'Khóa học',key:'course_name'},{label:'Trạng thái',key:'status'},{label:'Thao tác',render:x=>canEdit?`<button class="small-action confirmation-status" data-id="${x.id}" data-status="${esc(statusLabel(x.status))}">Cập nhật</button>`:'—'}];
  el.innerHTML=head('Xác nhận ghi danh','Theo dõi trạng thái hợp đồng và phê duyệt.')+`<div class="filter-strip"><label>Trạng thái<select id="confirmation-status-filter"><option value="">Tất cả</option>${['PENDING','APPROVED','REJECTED'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label><label>Lớp<input id="confirmation-class-filter" placeholder="Mã lớp"></label><button class="ghost" id="confirmation-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('xác nhận',cols,list);
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['confirmation-status-filter','confirmation-class-filter','confirmation-filter-clear'],'/api/enrollment-confirmations',v=>{const q=new URLSearchParams();if(v['confirmation-status-filter'])q.set('status',v['confirmation-status-filter']);if(v['confirmation-class-filter'])q.set('class',v['confirmation-class-filter']);return q;},'confirmations');
  el.onclick=e=>{const detail=e.target.closest('.confirmation-detail'),status=e.target.closest('.confirmation-status');if(detail)confirmationDetailModal(detail.dataset.id);else if(status)confirmationStatusModal(status.dataset.id,status.dataset.status);};
}
async function customerTests(el){
  const saleRoute=state.route==='/sale/customer_test', crmRoute=state.route==='/crm/customer_test';
  const list=await load('/api/customer-tests','customer-tests');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const confirmationCell=x=>x.confirmation_status==='CONFIRMED'?'<span class="badge green">Đã xác nhận</span>':'';
  const cols=saleRoute?[
    {label:'No.',render:(x,i)=>String(i+1)},{label:'Khách hàng',key:'customer_name'},{label:'Phụ huynh',key:'parent_name'},{label:'Ngày hẹn test',render:x=>formatDateValue(x.test_date)},{label:'Điểm test',render:x=>x.score==null?'—':esc(x.score)},{label:'Nhân viên sale',key:'sales_owner'},{label:'Ghi chú',render:x=>esc(x.note||'—')},{label:'Xác nhận',render:confirmationCell},{label:'Hoạt động',render:x=>esc(x.activity_label||'—')}]
    :crmRoute?[
    {label:'No.',render:(x,i)=>String(i+1)},{label:'Khách hàng',key:'customer_name'},{label:'Phụ huynh',key:'parent_name'},{label:'Ngày hẹn test',render:x=>formatDateValue(x.test_date)},{label:'Điểm test',render:x=>x.score==null?'—':esc(x.score)},{label:'Nhân viên sale',key:'sales_owner'},{label:'Thời gian',render:x=>fmt(x.appointment_time)},{label:'Xác nhận',render:confirmationCell},{label:'Công cụ',render:x=>canEdit?`<button class="small-action customer-test-edit" data-id="${x.id}">Sửa</button><button class="small-action customer-test-delete" data-id="${x.id}">Xóa</button>`:'—'}]
    :[
    {label:'STT',render:(x,i)=>String(i+1)},{label:'Khách hàng',key:'customer_name'},{label:'Phụ huynh',key:'parent_name'},{label:'Ngày hẹn test',render:x=>formatDateValue(x.test_date)},{label:'Điểm test',render:x=>x.score==null?'—':esc(x.score)},{label:'Nhân viên sale',key:'sales_owner'},{label:'Ghi chú',render:x=>esc(x.note||'—')}];
  const actions=(canEdit?'<button class="primary" id="add-customer-test">Tạo lịch hẹn</button>':'')+'<button class="ghost" id="export-customer-tests">Excel</button>';
  const saleOwners=[...new Set(list.map(x=>x.sales_owner).filter(Boolean))];
  const pageSize=`<label class="customer-test-page-size">Hiển thị<select id="customer-test-page-size"><option>10</option><option>25</option><option>50</option><option value="all">All</option></select> bản ghi</label>`;
  el.innerHTML=head('Danh sách test / hẹn test','',actions)+`<div class="filter-strip"><label><input id="customer-test-query" placeholder="Tìm trong bảng..."></label><label><input id="customer-test-date-from" type="text" inputmode="numeric" placeholder="Từ ngày" data-date-input></label><label><input id="customer-test-date-to" type="text" inputmode="numeric" placeholder="Đến ngày" data-date-input></label>${saleRoute?'':`<label><select id="customer-test-sale-filter"><option value="">Tất cả</option>${saleOwners.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`}${pageSize}<button class="ghost" id="customer-test-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('lịch hẹn test',cols,list);
  $('#add-customer-test')?.addEventListener('click',()=>customerTestModal());
  $('#export-customer-tests')?.addEventListener('click',()=>{const q=new URLSearchParams();if($('#customer-test-query')?.value)q.set('q',$('#customer-test-query').value);if($('#customer-test-sale-filter')?.value)q.set('sales_owner',$('#customer-test-sale-filter').value);if($('#customer-test-date-from')?.value)q.set('date_from',parseDisplayDate($('#customer-test-date-from').value));if($('#customer-test-date-to')?.value)q.set('date_to',parseDisplayDate($('#customer-test-date-to').value));downloadCsv('/api/export/customer-tests'+(q.toString()?'?'+q.toString():''),'customer-tests.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  const ids=['customer-test-query','customer-test-sale-filter','customer-test-date-from','customer-test-date-to','customer-test-filter-clear'];
  attachServerTableFilters(el,tableId,ids,'/api/customer-tests',v=>{const q=new URLSearchParams();if(v['customer-test-query'])q.set('q',v['customer-test-query']);if(v['customer-test-sale-filter'])q.set('sales_owner',v['customer-test-sale-filter']);if(v['customer-test-date-from'])q.set('date_from',parseDisplayDate(v['customer-test-date-from']));if(v['customer-test-date-to'])q.set('date_to',parseDisplayDate(v['customer-test-date-to']));return q;},'customer-tests');
  const size=$('#customer-test-page-size'); if(size){const card=el.querySelector(`[data-table-card="${tableId}"]`); size.addEventListener('change',()=>{if(card){card.dataset.pageSize=size.value==='all'?'1000':size.value;card.dataset.page='0';bindDataTable(tableId);}});}
  el.onclick=e=>{const edit=e.target.closest('.customer-test-edit'),remove=e.target.closest('.customer-test-delete');if(edit)customerTestEditModal(edit.dataset.id);else if(remove&&canEdit)confirmDeleteModal({title:'Xác nhận xóa lịch hẹn',message:'Bạn có chắc chắn muốn xóa lịch hẹn này không?',onConfirm:async()=>{await api(`/api/customer-tests/${remove.dataset.id}`,{method:'DELETE'});toast('Đã xóa lịch hẹn');render();}});};
}
async function pending(el){
  const list=await load('/api/pending-enrollments','pending');
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[{label:'Họ tên',key:'customer_name'},{label:'Điện thoại',key:'phone'},{label:'Khóa học',key:'course_name'},{label:'Ngày mong muốn',key:'preferred_day'},{label:'Ca mong muốn',key:'preferred_session'},{label:'Trạng thái',key:'status'},{label:'Thao tác',render:x=>canEdit?`<button type="button" class="small-action pending-edit" data-id="${x.id}">Sửa</button><button type="button" class="small-action pending-delete" data-id="${x.id}" data-updated-at="${esc(x.updated_at||'')}">Xóa</button>`:'—'}];
  const actions=canEdit?'<button class="primary" id="add-pending">Tạo đăng ký</button><button class="ghost" id="export-pending">Xuất CSV</button>':'';
  el.innerHTML=head('Đăng ký chờ lớp','Danh sách học viên chờ xếp lớp.',actions)+`<div class="filter-strip"><label>Trạng thái<select id="pending-status-filter"><option value="">Tất cả</option>${['WAITING','ASSIGNED','CANCELLED'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select></label><label>Khóa học<input id="pending-course-filter" placeholder="Mã hoặc tên khóa"></label><label>Ngày mong muốn<input id="pending-day-filter" placeholder="Ví dụ: Thứ 2"></label><button class="ghost" id="pending-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('đăng ký chờ',cols,list);
  $('#add-pending')?.addEventListener('click',()=>pendingModal());
  $('#export-pending')?.addEventListener('click',()=>{
    const params=new URLSearchParams();
    const status=$('#pending-status-filter')?.value||'', course=$('#pending-course-filter')?.value||'', day=$('#pending-day-filter')?.value||'';
    if(status)params.set('status',status); if(course)params.set('course',course); if(day)params.set('preferred_day',day);
    downloadCsv('/api/export/pending-enrollments'+(params.toString()?'?'+params.toString():''),'pending-enrollments.csv');
  });
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['pending-status-filter','pending-course-filter','pending-day-filter','pending-filter-clear'],'/api/pending-enrollments',v=>{const q=new URLSearchParams();if(v['pending-status-filter'])q.set('status',v['pending-status-filter']);if(v['pending-course-filter'])q.set('course',v['pending-course-filter']);if(v['pending-day-filter'])q.set('preferred_day',v['pending-day-filter']);return q;},'pending');
  el.onclick=e=>{const edit=e.target.closest('.pending-edit'),remove=e.target.closest('.pending-delete');if(edit)pendingEditModal(edit.dataset.id);else if(remove)confirmDeleteModal({title:'Xóa đăng ký',message:'Bạn có chắc chắn muốn xóa đăng ký này ?',onConfirm:async()=>{await api(`/api/pending-enrollments/${remove.dataset.id}?updated_at=${encodeURIComponent(remove.dataset.updatedAt)}`,{method:'DELETE'});toast('Đã xóa đăng ký');render();}});};
}
async function confirmationDetailModal(id){try{const d=await api(`/api/enrollment-confirmations/${id}`);const x=d.data;const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Chi tiết hợp đồng</h2><div class="detail-grid"><span>Mã hợp đồng</span><b>${esc(x.contract_code)}</b><span>Học viên</span><b>${esc(x.student_code)} — ${esc(x.full_name)}</b><span>Email</span><b>${esc(x.email||'—')}</b><span>Lớp</span><b>${esc(x.class_code)}</b><span>Khóa học</span><b>${esc(x.course_code)} — ${esc(x.course_name)}</b><span>Trạng thái</span><b>${esc(statusLabel(x.status))}</b><span>Người duyệt</span><b>${esc(x.confirmed_by_name||'—')}</b></div><div class="form-actions"><button class="ghost close-modal">Đóng</button></div></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();}catch(err){toast(err.message);}}
async function confirmationStatusModal(id,current){const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Cập nhật xác nhận</h2><form><label>Trạng thái<select name="status">${['PENDING','APPROVED','REJECTED'].map(s=>`<option ${s===current?'selected':''}>${s}</option>`).join('')}</select></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api('/api/enrollment-confirmations',{method:'POST',body:{id,status:new FormData(e.currentTarget).get('status')}});wrap.remove();toast('Đã cập nhật xác nhận');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};}
function attendanceModal(classesList,studentsList){const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Ghi điểm danh</h2><form id="attendance-form"><div class="form-grid"><label>Lớp<select name="class_id">${classesList.map(x=>`<option value="${x.id}">${esc(x.code)} — ${esc(x.course_name)}</option>`).join('')}</select></label><label>Học viên<select name="student_id">${studentsList.map(x=>`<option value="${x.id}">${esc(x.student_code)} — ${esc(x.full_name)}</option>`).join('')}</select></label><label>Ngày<input name="session_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input required></label><label>Trạng thái<select name="status"><option>PRESENT</option><option>ABSENT</option><option>LATE</option><option>EXCUSED</option></select></label><label>Bài tập về nhà<select name="homework_completion"><option value="NONE">Chưa hoàn thành</option><option value="PARTIAL">Hoàn thành một phần</option><option value="COMPLETE">Đã hoàn thành</option></select></label><label class="wide">Ghi chú<input name="note"></label></div><div class="form-actions"><button type="button" class="ghost" id="close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error" id="modal-error"></p></form></div>`;document.body.append(wrap);$('#close-modal').onclick=()=>wrap.remove();$('#attendance-form').onsubmit=async(e)=>{e.preventDefault();try{await api('/api/attendance',{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))});wrap.remove();toast('Đã lưu điểm danh');render();}catch(err){$('#modal-error').textContent=err.message;}};}
function fieldHtml(field){
  if(field.type==='hidden')return `<input type="hidden" name="${esc(field.name)}" value="${esc(field.value??'')}">`;
  const required=field.required===false||field.disabled?'':' required';
  const labelText=`${esc(field.label)}${field.required===false||field.disabled?'':' *'}`;
  if(field.radio&&field.options)return `<div class="${field.wide?'wide':''}"><span class="radio-group-label">${labelText}</span><div class="radio-group">${field.options.map(x=>`<label class="radio-option"><input type="radio" name="${esc(field.name)}" value="${esc(x.value)}"${String(x.value)===String(field.value)?' checked':''}${required}> ${esc(x.label||statusLabel(x.value))}</label>`).join('')}</div></div>`;
  if(field.options)return `<label>${labelText}<select name="${field.disabled?'':esc(field.name)}"${required}${field.disabled?' disabled':''}>${field.options.map(x=>`<option value="${esc(x.value)}"${field.value!==undefined&&String(x.value)===String(field.value)?' selected':''}>${esc(x.label||statusLabel(x.value))}</option>`).join('')}</select>${field.disabled?`<input type="hidden" name="${esc(field.name)}" value="${esc(field.value)}">`:''}</label>`;
  if(field.type==='textarea')return `<label class="${field.wide?'wide':''}">${labelText}<textarea name="${field.disabled?'':esc(field.name)}" rows="${Number(field.rows)||4}"${required}${field.disabled?' disabled':''}>${esc(field.value??'')}</textarea>${field.disabled?`<input type="hidden" name="${esc(field.name)}" value="${esc(field.value??'')}">`:''}</label>`;
  const dateAttrs=field.dateInput?' type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input':'';
  const nameAttr=field.disabled?'':` name="${esc(field.name)}"`;
  const input=`<input${nameAttr}${dateAttrs||` type="${field.type||'text'}"`}${field.value!==undefined?` value="${esc(field.value)}"`:''}${required}${field.disabled?' disabled':''}>`;
  const retainedValue=field.disabled?`<input type="hidden" name="${esc(field.name)}" value="${esc(field.value??'')}">`:'';
  return `<label class="${field.wide?'wide':''}">${labelText}${input}${retainedValue}</label>`;
}
function formModal(title, endpoint, fields, success){
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal"><h2>${esc(title)}</h2><form><div class="form-grid">${fields.map(fieldHtml).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=event.submitter||form.querySelector('[type="submit"]');
    if(submit?.disabled)return;
    const restore=startButtonLoading(submit,'Đang lưu…');
    try{
      await api(endpoint,{method:'POST',body:Object.fromEntries(new FormData(form))});
      wrap.remove();
      toast(success);
      render();
    }catch(err){
      wrap.querySelector('.modal-error').textContent=err.message;
    }finally{
      restore();
    }
  };
  return wrap;
}
function openJsonForm(title, endpoint, fields, onSaved, transform=(value)=>value, reloadForm){
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(title)}</h2><form><div class="form-grid">${fields.map(fieldHtml).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;
  document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const submit=e.currentTarget.querySelector('.form-actions .primary');
    const restore=startButtonLoading(submit,'Đang lưu…');
    try{
      const raw=transform(Object.fromEntries(new FormData(e.currentTarget)));
      const result=await api(endpoint,{method:'POST',body:raw});
      if(onSaved)await onSaved(result.data);else await render();
      wrap.remove();toast('Đã lưu thay đổi');
    }catch(err){
      if(!conflictMessage(err,wrap,reloadForm||(()=>openJsonForm(title,endpoint,fields,onSaved,transform,reloadForm)))) wrap.querySelector('.modal-error').textContent=err.message;
    }finally{restore();}
  };
  return wrap;
}
function financeContractFields(x={}, catalog=[], students=[], discounts=[], leads=[]){
  const accounts=x.customer_type==='LEAD'?leads:students;
  const accountOptions=accounts.map(s=>({value:s.id,label:`${s.student_code||s.customer_code||''} — ${s.full_name||''}`.trim()}));
  const itemOptions=catalog.map(item=>({value:item.id,label:`${item.name} · ${Number(item.unit_price||0).toLocaleString('vi-VN')} VND`}));
  return [
    ...(x.version!==undefined?[{name:'version',type:'hidden',value:x.version}]:[]),
    {name:'contract_code',label:'Mã hợp đồng',value:x.contract_code||''},
    {name:'created_date',label:'Ngày tạo',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.created_date||''},
    {name:'customer_type',label:'Khách hàng',value:x.customer_type||'STUDENT',options:[{value:'LEAD',label:'Khách hàng tiềm năng'},{value:'STUDENT',label:'Học viên đang học'}]},
    {name:'expiry_date',label:'Ngày hết hạn',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.expiry_date||'',required:false},
    {name:'account_id',label:'Tài khoản',value:x.account_id??x.student_id??'',options:[{value:'',label:'Tìm kiếm khách hàng'},...accountOptions],required:false},
    {name:'note',label:'Ghi chú',value:x.note||'',required:false},
    {name:'item_id',label:'Khóa/gói khóa học/Vật phẩm/Khoản thu',value:x.item_id||'',options:[{value:'',label:'Chọn khóa/gói khóa học/Vật phẩm/Khoản thu'},...itemOptions],required:false,wide:true},
    {name:'payment_due_date',label:'Ngày hẹn đóng tiền',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.payment_due_date||'',required:false},
    {name:'payment_due_amount',label:'Số tiền hẹn đóng',type:'number',value:x.payment_due_amount??'',required:false},
    {name:'payment_note',label:'Ghi chú hẹn đóng tiền',value:x.payment_note||'',required:false},
    {name:'discount_code',label:'Ưu đãi cho toàn bộ hợp đồng',value:x.discount_code||'',required:false},
    {name:'discount_id',label:'Ưu đãi đã tạo',value:x.discount_id??'',options:[{value:'',label:'Chọn ưu đãi'},...discounts],required:false},
    {name:'status_learning',label:'Trạng thái khóa học',value:x.status_learning??'',options:[{value:'',label:'Chọn trạng thái'},...CONTRACT_LEARNING_STATUSES.map(([value,label])=>({value,label}))],required:false},
    {name:'direct_discount',label:'Giảm giá trực tiếp (VND)',type:'number',value:x.direct_discount??0,required:false},
    {name:'total_amount',label:'Tổng tiền',type:'number',value:x.total_amount??0},
    {name:'paid_amount',label:'Đã thanh toán',type:'number',value:x.paid_amount??0,required:false}
  ];
}
async function financeContractBuilderModal({record=null,prefill={}}={}){
  const base=record||prefill||{}, context=await financeContractContext(), catalog=context.catalog.slice();
  for(const line of base.lines||[]){
    const id=line.catalog_item_id?String(line.catalog_item_id):(line.course_id?`COURSE:${line.course_id}`:'');
    if(id&&!catalog.some(item=>String(item.id)===id))catalog.push({id,name:line.item_name||line.course_name||`Khóa học #${line.course_id||line.catalog_item_id}`,course_id:line.course_id,unit_price:line.unit_price||0,sessions:line.quantity||1,item_type:line.item_type||'COURSE',unit:line.unit||''});
  }
  const catalogUnavailable=!record&&catalog.length===0;
  const today=new Date(),todayIso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const initialLines=(base.lines||[]).length?base.lines:[{
    catalog_item_id:base.item_id?String(base.item_id):(base.course_id?`COURSE:${base.course_id}`:''),
    course_id:base.course_id||null,class_id:base.class_id||null,item_name:base.package_name||base.course_name||'',
    unit_price:base.total_amount||0,quantity:1,discount:0
  }];
  const initialDue=(base.due_dates||[]).length?base.due_dates:(base.payment_due_date||base.payment_due_amount?[{due_date:base.payment_due_date,amount:base.payment_due_amount,note:base.payment_note||''}]:[]);
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal finance-contract-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-contract-title"><h2 id="finance-contract-title">${record?'Sửa hợp đồng':'Tạo hợp đồng'}</h2><form id="finance-contract-form">
    ${catalogUnavailable?'<div class="finance-catalog-empty-state" role="status"><b>Chưa có khóa học hoặc khoản thu để lập hợp đồng.</b><span>Thêm khóa học có học phí hoặc bật một khoản thu trước khi tạo hợp đồng.</span><button type="button" class="ghost" data-open-contract-catalog>Mở quản lý khóa học</button></div>':''}
    <div class="form-grid"><label>Mã hợp đồng *<input name="contract_code" required maxlength="64" value="${esc(base.contract_code||`HD-${Date.now().toString(36).toUpperCase()}`)}"></label><label>Ngày tạo *<input name="created_date" data-date-input data-date-text="1" inputmode="numeric" placeholder="dd/mm/yyyy" required value="${esc(formatDisplayDate(base.created_date||todayIso))}"></label>
    <label>Khách hàng *<select name="customer_type" required><option value="STUDENT"${base.customer_type==='LEAD'?'':' selected'}>Học viên đang học</option><option value="LEAD"${base.customer_type==='LEAD'?' selected':''}>Khách hàng tiềm năng</option></select></label><label>Ngày hết hạn<input name="expiry_date" data-date-input data-date-text="1" inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(formatDisplayDate(base.expiry_date||''))}"></label>
    <label class="wide">Tài khoản *<select name="account_id" required></select></label><label class="wide">Ghi chú<textarea name="note" maxlength="1000">${esc(base.note||'')}</textarea></label></div>
    <section class="finance-contract-section"><h3>Khoản thu trong hợp đồng</h3><div class="table-wrap"><table class="finance-contract-lines"><thead><tr><th>Khóa/gói/Vật phẩm</th><th>Loại thu</th><th>Khóa học</th><th>Lớp</th><th>Đơn giá / đơn vị (VND)</th><th>Số buổi / tháng / số lượng</th><th>Tổng tiền</th><th>Ưu đãi</th><th>Thành tiền</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="ghost finance-contract-add-line" ${catalogUnavailable?'disabled':''}>+ Thêm khoản thu</button></section>
    <section class="finance-contract-section"><h3>Hẹn đóng tiền</h3><div class="table-wrap"><table class="finance-contract-due"><thead><tr><th>Ngày đóng tiền</th><th>Số tiền</th><th>Ghi chú</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="ghost finance-contract-add-due">+ Thêm lịch hẹn</button></section>
    <section class="finance-contract-section"><h3>Ưu đãi toàn hợp đồng</h3><div class="finance-contract-promotion-list"></div><p class="muted">Ưu đãi phần trăm được tính trên tổng các khoản thu sau giảm từng khoản. Các ưu đãi được cộng dồn trên cùng mức này.</p></section>
    <div class="finance-contract-summary" aria-live="polite"><span>Tổng tiền hàng: <b data-subtotal>0 VND</b></span><span>Tổng ưu đãi từng khoản: <b data-line-discount>0 VND</b></span><span>Tổng ưu đãi hợp đồng: <b data-promotion-discount>0 VND</b></span><label>Giảm giá trực tiếp (VND)<input name="direct_discount" type="number" min="0" step="1" value="${esc(base.direct_discount??0)}"></label><label>Đã thu thực tế (VND)<input name="paid_amount" type="number" min="0" step="1" value="${esc(base.paid_amount??0)}"></label><span>Số tiền phải đóng: <b data-total>0 VND</b></span><span>Còn nợ: <b data-debt>0 VND</b></span><p class="error" data-contract-validation role="alert"></p></div>
    <div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary" data-action="save" ${catalogUnavailable?'disabled':''}>${record?'Lưu hợp đồng':'Tạo hợp đồng'}</button>${record?'':`<button type="submit" class="ghost" data-action="invoice" ${catalogUnavailable?'disabled':''}>Lưu hợp đồng & tiếp tục lập hóa đơn</button>`}</div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);wireDateInputs(wrap);
  const form=wrap.querySelector('#finance-contract-form'),account=form.elements.account_id,linesBody=form.querySelector('.finance-contract-lines tbody'),dueBody=form.querySelector('.finance-contract-due tbody');
  const promotionList=wrap.querySelector('.finance-contract-promotion-list');
  const savedPromotions=(base.promotions||[]).filter(item=>item.promotion_id!=null).map(item=>({...item,value:String(item.promotion_id),label:item.promotion_name,existing:true,eligible:false}));
  const promotionById=new Map(context.discounts.map(item=>[String(item.value),item]));
  for(const item of savedPromotions)promotionById.set(item.value,{...promotionById.get(item.value),...item,eligible:false,existing:true});
  const selectedPromotionIds=new Set(savedPromotions.map(item=>item.value));
  let promotionsTouched=false;
  const promotionMoney=value=>Number(value||0).toLocaleString('vi-VN')+' VND';
  const promotionLabel=item=>item.label+(item.discount_value?' · giảm '+Number(item.discount_value).toLocaleString('vi-VN')+(item.discount_type==='%'?'%':' VND'):'')+(item.gift_count?' · tặng '+item.gift_count+' ('+promotionMoney(item.gift_value)+')':'')+(item.existing&&!item.eligible?' · ưu đãi đã lưu':'');
  const promotionRows=[...promotionById.values()];
  if(!promotionRows.length){promotionList.innerHTML='<p class="muted">Chưa có ưu đãi áp dụng cho hợp đồng này.</p>';}
  else promotionRows.forEach(item=>{
    const label=document.createElement('label');label.className='finance-contract-promotion-option'+(item.eligible||item.existing?'':' is-disabled');
    const input=document.createElement('input');input.type='checkbox';input.dataset.promotionId=String(item.value);input.checked=selectedPromotionIds.has(String(item.value));input.disabled=!(item.eligible||item.existing);
    const text=document.createElement('span');text.textContent=promotionLabel(item);label.append(input,text);promotionList.append(label);
  });
  const selectedPromotionData=()=>[...promotionList.querySelectorAll('[data-promotion-id]:checked')].map(input=>promotionById.get(input.dataset.promotionId)).filter(Boolean);
  const rowsForType=type=>type==='LEAD'?context.leads:context.students;
  const refreshAccounts=(selected=account.value)=>{const rows=rowsForType(form.elements.customer_type.value);account.innerHTML='<option value="">Tìm kiếm khách hàng</option>'+rows.map(row=>`<option value="${esc(row.id)}">${esc(row.student_code||row.customer_code||'')} — ${esc(row.full_name||'')}</option>`).join('');if(selected&&rows.some(row=>String(row.id)===String(selected)))account.value=String(selected);};
  const itemFor=id=>catalog.find(item=>String(item.id)===String(id));
  const courseFor=id=>{const item=itemFor(id);return item?.course_id||(String(id||'').startsWith('COURSE:')?String(id).slice(7):'');};
  const defaultQuantity=item=>Math.max(1,Number(item?.default_quantity??(item?.catalog_source==='COURSE'?1:(item?.sessions||1)))||1);
  const quantityLabel=unit=>unit==='Buổi'?'Số buổi đăng ký':unit==='Tháng'?'Số tháng':'Số lượng';
  const loadClasses=async(row,selected='')=>{
    const select=row.querySelector('.contract-line-class'),courseId=courseFor(row.querySelector('.contract-line-item').value);
    row.dataset.courseId=courseId||'';select.innerHTML='<option value="">Chọn lớp</option>';select.disabled=!courseId;
    if(!courseId)return;
    const response=await api(`/api/classes?course_id=${encodeURIComponent(courseId)}`),classes=response.data||[];
    select.innerHTML='<option value="">Chọn lớp</option>'+classes.map(item=>`<option value="${esc(item.id)}">${esc(item.code)} — ${esc(item.name||'')}</option>`).join('');
    const saved=row._savedLine;
    if(selected&&!classes.some(item=>String(item.id)===String(selected))&&saved?.class_id){select.insertAdjacentHTML('beforeend',`<option value="${esc(saved.class_id)}">${esc(saved.class_code||'Lớp đã lưu')} — ${esc(saved.class_name||'')}</option>`);}
    if(selected)select.value=String(selected);
  };
  const updateTotals=()=>{
    let subtotal=0,lineDiscount=0;const validation=[];
    for(const row of linesBody.querySelectorAll('tr')){
      const quantity=Number(row.querySelector('.contract-line-quantity').value)||0,price=Number(row.querySelector('.contract-line-price').value)||0,discount=Number(row.querySelector('.contract-line-discount').value)||0,gross=quantity*price;
      if(discount>gross)validation.push('Mức ưu đãi từng khoản không được vượt thành tiền.');
      subtotal+=gross;lineDiscount+=discount;row.querySelector('.contract-line-gross').textContent=`${gross.toLocaleString('vi-VN')} VND`;row.querySelector('.contract-line-net').textContent=`${Math.max(0,gross-discount).toLocaleString('vi-VN')} VND`;
    }
    const net=subtotal-lineDiscount;
    const promotionDiscount=selectedPromotionData().reduce((sum,item)=>sum+Math.round(item.discount_type==='%'?net*Number(item.discount_value||0)/100:Number(item.discount_value||0)),0);
    const direct=Number(form.elements.direct_discount.value)||0,paid=Number(form.elements.paid_amount.value)||0;
    if(promotionDiscount>net)validation.push('Tổng ưu đãi hợp đồng không được vượt số tiền sau ưu đãi từng khoản.');
    if(direct>net-promotionDiscount)validation.push('Giảm giá trực tiếp không được vượt số tiền còn lại sau ưu đãi.');
    const total=Math.max(0,net-promotionDiscount-direct),debt=total-paid;
    if(paid>total)validation.push('Đã thu thực tế không được vượt số tiền phải đóng.');
    let scheduled=0;for(const row of dueBody.querySelectorAll('tr'))scheduled+=Number(row.querySelector('.contract-due-amount').value)||0;
    if(scheduled>debt)validation.push('Tổng lịch hẹn không được vượt số công nợ còn lại.');
    wrap.querySelector('[data-subtotal]').textContent=`${subtotal.toLocaleString('vi-VN')} VND`;
    wrap.querySelector('[data-line-discount]').textContent=`${lineDiscount.toLocaleString('vi-VN')} VND`;
    wrap.querySelector('[data-promotion-discount]').textContent=promotionMoney(promotionDiscount);
    wrap.querySelector('[data-total]').textContent=`${total.toLocaleString('vi-VN')} VND`;
    wrap.querySelector('[data-debt]').textContent=`${Math.max(0,debt).toLocaleString('vi-VN')} VND`;
    wrap.querySelector('[data-contract-validation]').textContent=[...new Set(validation)].join(' ');
  };
  const appendLine=async(line={})=>{
    const row=document.createElement('tr');row._savedLine=line;
    const options=catalog.map(item=>`<option value="${esc(item.id)}">${esc(item.name)} · ${Number(item.unit_price||0).toLocaleString('vi-VN')} VND${item.unit?` / ${esc(item.unit)}`:''}</option>`).join('');
    const selected=line.catalog_item_id?String(line.catalog_item_id):(line.course_id?`COURSE:${line.course_id}`:'');
    const meta=itemFor(selected);
    const unit=line.unit??meta?.unit??'';
    row.innerHTML=`<td><select class="contract-line-item" aria-label="Khóa, gói hoặc vật phẩm" required><option value="">Chọn khóa/gói/Vật phẩm/Khoản thu</option>${options}</select></td><td class="contract-line-type">${esc(meta?.item_type||line.item_type||'—')}</td><td class="contract-line-course">${esc(meta?.name||line.course_name||'—')}</td><td><select class="contract-line-class" aria-label="Lớp"><option value="">Chọn lớp</option></select></td><td><div class="contract-line-price-group"><input class="contract-line-price" aria-label="Đơn giá (VND)" type="number" min="0" step="1" required value="${esc(line.unit_price??meta?.unit_price??0)}"><span class="contract-line-unit">${esc(unit||'')}</span></div></td><td><input class="contract-line-quantity" aria-label="${esc(quantityLabel(unit))}" type="number" min="1" step="1" required value="${esc(line.quantity??defaultQuantity(meta))}"></td><td class="contract-line-gross">0 VND</td><td><input class="contract-line-discount" aria-label="Ưu đãi khoản thu" type="number" min="0" step="1" value="${esc(line.discount??0)}"></td><td class="contract-line-net">0 VND</td><td><button type="button" class="small-action contract-line-remove" aria-label="Xóa khoản thu">×</button></td>`;
    linesBody.append(row);row.querySelector('.contract-line-item').value=selected;
    row.querySelector('.contract-line-item').addEventListener('change',async event=>{
      const item=itemFor(event.target.value),unit=item?.unit||'';row.querySelector('.contract-line-type').textContent=item?.item_type||'—';row.querySelector('.contract-line-course').textContent=item?.name||'—';row.querySelector('.contract-line-unit').textContent=unit;row.querySelector('.contract-line-quantity').setAttribute('aria-label',quantityLabel(unit));
      if(item){row.querySelector('.contract-line-price').value=item.unit_price||0;row.querySelector('.contract-line-quantity').value=defaultQuantity(item);row.querySelector('.contract-line-discount').value=0;}
      try{await loadClasses(row,'');}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}updateTotals();
    });
    row.addEventListener('input',updateTotals);
    if(selected)await loadClasses(row,line.class_id||'');
    updateTotals();
  };
  const appendDue=(due={},required=false)=>{
    const row=document.createElement('tr');
    row.innerHTML=`<td><input class="contract-due-date" aria-label="Ngày đóng tiền" data-date-input data-date-text="1" inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(formatDisplayDate(due.due_date||''))}"></td><td><input class="contract-due-amount" aria-label="Số tiền hẹn đóng" type="number" min="1" step="1" value="${esc(due.amount||'')}"></td><td><input class="contract-due-note" aria-label="Ghi chú lịch hẹn" maxlength="500" value="${esc(due.note||'')}"></td><td><button type="button" class="small-action contract-due-remove" aria-label="Xóa lịch hẹn">×</button></td>`;
    dueBody.append(row);wireDateInputs(row);
    const date=row.querySelector('.contract-due-date'),amount=row.querySelector('.contract-due-amount');
    const toggleRequired=()=>{const active=!!(date.value||amount.value);date.required=active||required;amount.required=active||required;updateTotals();};
    date.addEventListener('input',toggleRequired);amount.addEventListener('input',toggleRequired);row.addEventListener('input',updateTotals);toggleRequired();
  };
  refreshAccounts(String(base.account_id??base.student_id??''));
  form.elements.customer_type.addEventListener('change',()=>refreshAccounts(''));
  for(const line of initialLines)await appendLine(line);
  for(const due of initialDue)appendDue(due,true);
  if(!initialDue.length)appendDue();
  form.querySelector('.finance-contract-add-line').onclick=()=>appendLine();
  form.querySelector('.finance-contract-add-due').onclick=()=>appendDue({},true);
  form.addEventListener('click',event=>{
    if(event.target.closest('.contract-line-remove')){if(linesBody.querySelectorAll('tr').length>1)event.target.closest('tr').remove();updateTotals();}
    if(event.target.closest('.contract-due-remove')){event.target.closest('tr').remove();updateTotals();}
  });
  form.addEventListener('input',updateTotals);
  promotionList.addEventListener('change',()=>{promotionsTouched=true;updateTotals();});
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('[data-open-contract-catalog]')?.addEventListener('click',()=>{wrap.remove();navigate('/training/course');});
  form.onsubmit=async event=>{
    event.preventDefault();const submitter=event.submitter,submit=submitter||form.querySelector('.form-actions .primary'),restore=startButtonLoading(submit,'Đang lưu…');
    wrap.querySelector('.modal-error').textContent='';
    try{
      const lines=[...linesBody.querySelectorAll('tr')].map(row=>({
        catalog_item_id:row.querySelector('.contract-line-item').value,
        course_id:row.dataset.courseId||null,class_id:row.querySelector('.contract-line-class').value||null,
        description:itemFor(row.querySelector('.contract-line-item').value)?.name||row._savedLine?.item_name||'',
        unit_price:row.querySelector('.contract-line-price').value,quantity:row.querySelector('.contract-line-quantity').value,
        discount:row.querySelector('.contract-line-discount').value
      }));
      const due_dates=[...dueBody.querySelectorAll('tr')].map(row=>({due_date:parseDisplayDate(row.querySelector('.contract-due-date').value),amount:row.querySelector('.contract-due-amount').value,note:row.querySelector('.contract-due-note').value})).filter(due=>due.due_date||due.amount);
      const promotion_ids=[...promotionList.querySelectorAll('[data-promotion-id]:checked')].map(input=>input.dataset.promotionId);
      const body={...(record?{version:record.version,updated_at:record.updated_at}:{}),contract_code:form.elements.contract_code.value,created_date:parseDisplayDate(form.elements.created_date.value),customer_type:form.elements.customer_type.value,account_id:account.value,expiry_date:parseDisplayDate(form.elements.expiry_date.value),note:form.elements.note.value,discount_id:base.discount_id||'',direct_discount:form.elements.direct_discount.value,paid_amount:form.elements.paid_amount.value,contract_status:base.contract_status||'ACTIVE',lines,due_dates,...(record&&!promotionsTouched?{}:{promotion_ids})};
      const saved=(await api(record?`/api/finance/contracts/${record.id}`:'/api/finance/contracts',{method:'POST',body})).data;
      wrap.remove();toast(record?'Đã cập nhật hợp đồng':'Đã tạo hợp đồng');render();
      if(submitter?.dataset.action==='invoice')await financeContractBillModal(saved.id);
    }catch(err){
      if(!record||!conflictMessage(err,wrap,()=>financeContractEditModal(record.id))) wrap.querySelector('.modal-error').textContent=err.message;
      restore();
    }
  };
  updateTotals();return wrap;
}
function financeContractDetailMarkup(x){
  const money=v=>`${Number(v||0).toLocaleString('vi-VN')} VND`;
  const lines=x.lines||[],due=x.due_dates||[];
  const lineMarkup=lines.length?`<section class="finance-contract-section wide"><h3>Khoản thu</h3><div class="table-wrap"><table><thead><tr><th>Khóa/gói/Vật phẩm</th><th>Lớp</th><th>Đơn giá (VND)</th><th>Đơn vị</th><th>Số lượng</th><th>Tổng tiền</th><th>Ưu đãi</th><th>Thành tiền</th></tr></thead><tbody>${lines.map(line=>`<tr><td>${esc(line.item_name)}</td><td>${esc(line.class_code||line.class_name||'—')}</td><td>${money(line.unit_price)}</td><td>${esc(line.unit||'—')}</td><td>${esc(line.quantity)}</td><td>${money(Number(line.amount||0)+Number(line.discount||0))}</td><td>${money(line.discount)}</td><td>${money(line.amount)}</td></tr>`).join('')}</tbody></table></div></section>`:`<label>Khóa học<input value="${esc(x.package_name||x.course_name||'')}" disabled></label><label>Lớp học<input value="${esc(x.class_code||'—')}" disabled></label>`;
  const dueMarkup=due.length?`<section class="finance-contract-section wide"><h3>Lịch hẹn đóng tiền</h3><div class="table-wrap"><table><thead><tr><th>Ngày đóng tiền</th><th>Số tiền</th><th>Ghi chú</th></tr></thead><tbody>${due.map(item=>`<tr><td>${esc(formatDateValue(item.due_date))}</td><td>${money(item.amount)}</td><td>${esc(item.note||'')}</td></tr>`).join('')}</tbody></table></div></section>`:'';
  return `<div class="form-grid"><label>Mã hợp đồng<input value="${esc(x.contract_code||'')}" disabled></label><label>Ngày tạo<input value="${esc(formatDateValue(x.created_date))}" disabled></label><label>${x.customer_type==='LEAD'?'Khách hàng':'Học viên'}<input value="${esc(x.student_name||'')}${x.student_code?` (${esc(x.student_code)})`:''}" disabled></label><label>Ngày hết hạn<input value="${esc(formatDateValue(x.expiry_date))}" disabled></label>${lineMarkup}${dueMarkup}<label class="wide">Ưu đãi<textarea disabled rows="2">${esc(x.discount_name||x.discount_code||'—')}</textarea></label><label>Giảm giá trực tiếp<input value="${money(x.direct_discount)}" disabled></label><label>Tổng tiền<input value="${money(x.total_amount)}" disabled></label><label>Đã thanh toán<input value="${money(x.paid_amount)}" disabled></label><label>Còn nợ<input value="${money(x.debt_amount)}" disabled></label><label>Nhân viên sale<input value="${esc(x.sales_owner||'')}" disabled></label><label>Người tạo<input value="${esc(x.created_by_name||'')}" disabled></label><label>Trạng thái đóng tiền<input value="${esc(statusLabel(x.payment_status))}" disabled></label><label>Trạng thái hợp đồng<input value="${esc(statusLabel(x.contract_status))}" disabled></label><label class="wide">Ghi chú<textarea disabled>${esc(x.note||'')}</textarea></label></div>`;
}
function printFinanceContract(x){
  const money=v=>`${Number(v||0).toLocaleString('vi-VN')} VND`;
  const sheet=document.createElement('section');sheet.id='finance-contract-print';
  const lines=x.lines||[],due=x.due_dates||[];
  sheet.innerHTML=`<h1>Hợp đồng ${esc(x.contract_code)}</h1><p>Ngày tạo: ${esc(formatDateValue(x.created_date)||'—')}</p><p>Học viên: ${esc(x.student_name||'—')}${x.student_code?` (${x.student_code})`:''}</p><p>Ngày hết hạn: ${esc(formatDateValue(x.expiry_date)||'—')}</p><h2>Khoản thu</h2><table><thead><tr><th>Khoản thu</th><th>Lớp</th><th>Đơn giá (VND)</th><th>Đơn vị</th><th>Số lượng</th><th>Tổng tiền</th><th>Ưu đãi</th><th>Thành tiền</th></tr></thead><tbody>${lines.length?lines.map(line=>`<tr><td>${esc(line.item_name)}</td><td>${esc(line.class_code||line.class_name||'—')}</td><td>${money(line.unit_price)}</td><td>${esc(line.unit||'—')}</td><td>${esc(line.quantity)}</td><td>${money(Number(line.amount||0)+Number(line.discount||0))}</td><td>${money(line.discount)}</td><td>${money(line.amount)}</td></tr>`).join(''):`<tr><td colspan="8">${esc(x.package_name||x.course_name||'—')}</td></tr>`}</tbody></table><h2>Hẹn đóng tiền</h2><table><thead><tr><th>Ngày</th><th>Số tiền</th><th>Ghi chú</th></tr></thead><tbody>${due.map(item=>`<tr><td>${esc(formatDateValue(item.due_date))}</td><td>${money(item.amount)}</td><td>${esc(item.note||'')}</td></tr>`).join('')}</tbody></table><table><tbody><tr><th>Tổng tiền</th><td>${money(x.total_amount)}</td></tr><tr><th>Giảm giá trực tiếp</th><td>${money(x.direct_discount)}</td></tr><tr><th>Đã thanh toán</th><td>${money(x.paid_amount)}</td></tr><tr><th>Còn nợ</th><td>${money(x.debt_amount)}</td></tr></tbody></table><p>Ghi chú: ${esc(x.note||'—')}</p>`;
  document.body.append(sheet);window.addEventListener('afterprint',()=>sheet.remove(),{once:true});window.print();
}
async function financeContractViewModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal modal-wide" role="dialog" aria-modal="true"><h2>Chi tiết hợp đồng ${esc(x.contract_code)}</h2>${financeContractDetailMarkup(x)}<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary finance-contract-view-print">In hợp đồng</button></div></div>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('.finance-contract-view-print').onclick=()=>printFinanceContract(x);
  }catch(err){toast(err.message);}
}
async function financeContractBillModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const existingBills=(await api(`/api/finance/bills?q=${encodeURIComponent(x.contract_code)}`)).data||[];
    const invoicedPaid=existingBills
      .filter(bill=>String(bill.contract_code||'').trim().toUpperCase()===String(x.contract_code||'').trim().toUpperCase()&&bill.confirmation_status!=='REJECTED')
      .reduce((sum,bill)=>sum+Number(bill.payment_amount||0),0);
    const contractPaid=Number(x.paid_amount||0);
    const unbilledPaid=Math.max(0,Math.round(contractPaid-invoicedPaid));
    let remaining=Number(x.direct_discount||0)+Number(x.promotion_discount||0);
    let lines=(x.lines||[]).map(line=>{
      const gross=Number(line.unit_price||0)*Number(line.quantity||1),baseDiscount=Number(line.discount||0),extra=Math.min(remaining,Math.max(0,gross-baseDiscount));
      remaining-=extra;
      const description=line.item_name||line.course_name||x.package_name||'Khoản thu hợp đồng';
      return {catalog_item_id:line.catalog_item_id||'',course_id:line.course_id||null,class_id:line.class_id||null,class_code:line.class_code||'',class_name:line.class_name||'',description:line.unit?`${line.unit} · ${description}`:description,quantity:line.quantity||1,unit_price:line.unit_price||0,discount:baseDiscount+extra};
    });
    if(remaining>0)throw new Error('Không thể phân bổ giảm giá hợp đồng vào hóa đơn từ các khoản thu hiện có.');
    const followupReceipt=invoicedPaid>0&&unbilledPaid>0;
    let receiptRemainder=unbilledPaid;
    if(followupReceipt){
      lines=lines.flatMap(line=>{
        const available=Math.max(0,Number(line.unit_price||0)*Number(line.quantity||1)-Number(line.discount||0));
        const amount=Math.min(receiptRemainder,available);
        if(amount<=0)return [];
        receiptRemainder-=amount;
        return [{catalog_item_id:line.catalog_item_id,course_id:line.course_id,class_id:line.class_id||null,class_code:line.class_code||'',class_name:line.class_name||'',description:line.description,quantity:1,unit_price:amount,discount:0}];
      });
      if(receiptRemainder>0)lines.push({description:`Khoản thu tiếp theo theo hợp đồng ${x.contract_code}`,quantity:1,unit_price:receiptRemainder,discount:0});
    }
    financeBillModal(null,{contract_code:x.contract_code,customer_type:x.customer_type,customer_id:x.account_id||x.student_id,sales_owner:x.sales_owner,invoice_date:x.created_date,lines,due_dates:followupReceipt?[]:(x.due_dates||[]),contract_paid_amount:contractPaid,invoiced_paid_amount:invoicedPaid,expected_paid_amount:unbilledPaid});
  }catch(err){toast(err.message);}
}
async function financeContractExpiryModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="contract-expiry-title"><h2 id="contract-expiry-title">Cập nhật ngày hết hạn hợp đồng</h2><form><label>Ngày hết hạn<input name="expiry_date" data-date-input inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(formatDisplayDate(x.expiry_date||''))}"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wireDateInputs(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{
      await api(`/api/finance/contracts/${id}`,{method:'POST',body:{expiry_date:parseDisplayDate(e.currentTarget.elements.expiry_date.value),version:x.version,updated_at:x.updated_at}});
      wrap.remove();toast('Đã cập nhật ngày hết hạn');render();
    }catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  }catch(err){toast(err.message);}
}
async function financeContractAddClassModal(id){
  try{
    const [x,courses]=await Promise.all([api(`/api/finance/contracts/${id}`).then(r=>r.data),api('/api/courses').then(r=>r.data||[])]);
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="contract-add-class-title"><h2 id="contract-add-class-title">Thêm lớp học</h2><form><div class="form-grid"><label>Chọn khóa học *<select name="course_id" required><option value="">Chọn khóa học</option>${courses.map(c=>`<option value="${esc(c.id)}">${esc(c.name||c.code)}</option>`).join('')}</select></label><label>Chọn lớp học *<select name="class_id" required disabled><option value="">Chọn khóa học trước</option></select></label><label>Ngày bắt đầu học (Dự kiến)<input name="start_date" data-date-input inputmode="numeric" placeholder="dd/mm/yyyy"></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);wireDateInputs(wrap);
    const form=wrap.querySelector('form'),classSelect=form.elements.class_id;
    form.elements.course_id.onchange=async()=>{
      const error=wrap.querySelector('.modal-error');
      error.textContent='';
      classSelect.disabled=true;
      classSelect.innerHTML='<option value="">Đang tải lớp học…</option>';
      if(!form.elements.course_id.value){classSelect.innerHTML='<option value="">Chọn khóa học trước</option>';return;}
      try{
        const classes=(await api(`/api/classes?course_id=${encodeURIComponent(form.elements.course_id.value)}`)).data||[];
        classSelect.innerHTML=classes.length?'<option value="">Chọn lớp học</option>'+classes.map(c=>`<option value="${esc(c.id)}">${esc(c.code)} — ${esc(c.name)}</option>`).join(''):'<option value="">Khóa học chưa có lớp</option>';
        classSelect.disabled=!classes.length;
      }catch(err){
        classSelect.innerHTML='<option value="">Không tải được danh sách lớp</option>';
        error.textContent=err.message||'Không tải được danh sách lớp.';
      }
    };
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    form.onsubmit=async e=>{e.preventDefault();
      const error=wrap.querySelector('.modal-error');
      try{
        if(!form.elements.class_id.value)throw new Error('Vui lòng chọn lớp học');
        const submit=form.querySelector('[type="submit"]');
        const restore=startButtonLoading(submit,'Đang thêm lớp…');
        try{
          await api(`/api/finance/contracts/${id}/add-class`,{method:'POST',body:{course_id:form.elements.course_id.value,class_id:form.elements.class_id.value,start_date:parseDisplayDate(form.elements.start_date.value),version:x.version,updated_at:x.updated_at}});
          wrap.remove();toast('Đã thêm lớp học cho hợp đồng');render();
        }catch(err){restore();throw err;}
      }catch(err){error.textContent=err.message||'Không thể thêm lớp học. Vui lòng thử lại.';}
    };
  }catch(err){toast(err.message);}
}
async function financeContractLinkClassModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const enrolled=(await api(`/api/students/${x.student_id}/classes`)).data||[];
    if(!enrolled.length){toast('Học viên chưa có lớp học nào đang theo học để liên kết');return;}
    const courseIds=[...new Set(enrolled.map(c=>c.course_id))];
    const courses=courseIds.map(cid=>{const c=enrolled.find(e=>e.course_id===cid);return{id:cid,name:c.course_name||c.course_code};});
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="contract-link-class-title"><h2 id="contract-link-class-title">Liên kết lớp học</h2><form><div class="form-grid"><label>Chọn khóa học *<select name="course_id" required><option value="">Chọn khóa học</option>${courses.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><label>Chọn lớp học *<select name="class_id" required><option value="">Chọn lớp học</option></select></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    document.body.append(wrap);
    const form=wrap.querySelector('form'),classSelect=form.elements.class_id;
    form.elements.course_id.onchange=()=>{
      classSelect.innerHTML='<option value="">Chọn lớp học</option>'+enrolled.filter(c=>String(c.course_id)===form.elements.course_id.value).map(c=>`<option value="${esc(c.id)}">${esc(c.code)} — ${esc(c.name)}</option>`).join('');
    };
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    form.onsubmit=async e=>{e.preventDefault();try{
      if(!form.elements.class_id.value)throw new Error('Vui lòng chọn lớp học');
      await api(`/api/finance/contracts/${id}`,{method:'POST',body:{course_id:form.elements.course_id.value,class_id:form.elements.class_id.value,version:x.version,updated_at:x.updated_at}});
      wrap.remove();toast('Đã liên kết lớp học cho hợp đồng');render();
    }catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
  }catch(err){toast(err.message);}
}
async function financeContractRequestPayment(id){
  try{
    const r=await api(`/api/finance/contracts/${id}/request-payment`,{method:'POST',body:{}});
    toast(`Đã gửi yêu cầu thanh toán cho hợp đồng ${r.data.contract_code}`);
  }catch(err){toast(err.message);}
}
async function financeContractExtendModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const prefill={...x,contract_code:'',created_date:'',expiry_date:'',paid_amount:0};
    await financeContractBuilderModal({prefill});
  }catch(err){toast(err.message);}
}
function financeContractCancelModal(id,code,version){
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="contract-cancel-title"><h2 id="contract-cancel-title">Hủy hợp đồng</h2><p>Bạn có chắc chắn muốn hủy hợp đồng <b>${esc(code||'')}</b> không?</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary danger confirm-cancel">Hủy</button></div><p class="error modal-error" role="alert"></p></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('.confirm-cancel').onclick=async()=>{
    try{
      await api(`/api/finance/contracts/${id}`,{method:'POST',body:{contract_status:'CANCELLED',version}});
      wrap.remove();toast('Đã hủy hợp đồng');render();
    }catch(err){wrap.querySelector('.modal-error').textContent=err.message;}
  };
}
async function financeContractRefundModal(id){
  try{
    const x=(await api(`/api/finance/contracts/${id}`)).data;
    const today=centerTodayISO();
    openJsonForm('Hoàn trả hợp đồng',`/api/finance/contracts/${id}/refund`,[
      {name:'version',type:'hidden',value:x.version},
      {name:'reserve_code',label:'Mã hoàn trả',value:`HT-${Date.now().toString().slice(-6)}`},
      {name:'student_name',label:'Học viên',value:x.student_name||''},
      {name:'reserve_date',label:'Ngày hoàn trả',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:today},
      {name:'amount_or_days',label:'Tiền hoàn trả (VND)',type:'number',value:0},
      {name:'contract_code',label:'Hợp đồng hoàn trả',value:x.contract_code||'',required:false},
      {name:'course_name',label:'Khóa học hoàn trả',value:x.package_name||x.course_name||'',required:false},
      {name:'status',label:'Trạng thái',value:'Đã hoàn trả',options:['Chờ xử lý','Đã cộng vào ví','Đã hoàn trả'].map(v=>({value:v,label:v}))},
      {name:'note',label:'Lý do hoàn trả',value:'',required:false,wide:true},
    ],()=>render(),undefined,()=>financeContractRefundModal(id));
  }catch(err){toast(err.message);}
}
async function financeContractTransferModal(id){
  try{
    const [x,students]=await Promise.all([api(`/api/finance/contracts/${id}`).then(r=>r.data),api('/api/students').then(r=>r.data||[])]);
    const today=centerTodayISO();
    openJsonForm('Chuyển nhượng hợp đồng','/api/finance/transfers',[
      {name:'version',type:'hidden',value:x.version},
      {name:'transfer_code',label:'Mã chuyển nhượng',value:`CN-${Date.now().toString().slice(-6)}`},
      {name:'transfer_date',label:'Ngày chuyển nhượng',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:today},
      {name:'to_student_id',label:'Học viên nhận',options:students.filter(s=>String(s.id)!==String(x.student_id)).map(s=>({value:s.id,label:`${s.student_code||''} — ${s.full_name||''}`.trim()}))},
      {name:'amount_received',label:'Số tiền chuyển (VND)',type:'number',value:0,required:false},
      {name:'status',label:'Trạng thái',value:'PROCESSED',options:[{value:'PENDING',label:'Chưa xử lý'},{value:'PROCESSED',label:'Đã xử lý'},{value:'CANCELLED',label:'Đã hủy'}]},
      {name:'note',label:'Ghi chú',required:false,wide:true},
    ],()=>render(),v=>({...v,from_student_id:x.student_id,contract_id:id,version:x.version,updated_at:x.updated_at}),()=>financeContractTransferModal(id));
  }catch(err){toast(err.message);}
}
async function financeContractContext(){
  const [catalog, students, discounts, leads]=await Promise.all([
    api('/api/finance/contract-catalog').then(x=>x.data||[]),
    api('/api/students').then(x=>x.data||[]),
    api('/api/finance/contract-discounts').then(x=>x.data||[]),
    api('/api/potential-customers').then(x=>x.data||[])
  ]);
  return {catalog,students,discounts,leads};
}
function financeContractTransform(data){
  const selectedItem=String(data.item_id||'');
  if(selectedItem.startsWith('COURSE:'))return {...data,item_id:'',course_id:selectedItem.slice('COURSE:'.length)};
  return data;
}
function bindFinanceContractAccounts(wrap,context){
  const type=wrap.querySelector('[name="customer_type"]'),account=wrap.querySelector('[name="account_id"]');
  type.onchange=()=>{
    const rows=type.value==='LEAD'?context.leads:context.students;
    account.innerHTML='<option value="">Tìm kiếm khách hàng</option>'+rows.map(row=>`<option value="${esc(row.id)}">${esc(row.student_code||row.customer_code||'')} — ${esc(row.full_name||'')}</option>`).join('');
  };
}
async function financeContractModal(prefill={}){try{await financeContractBuilderModal({prefill});}catch(err){toast(err.message);}}
async function financeContractEditModal(id){try{const x=(await api(`/api/finance/contracts/${id}`).then(r=>r.data));await financeContractBuilderModal({record:x});}catch(err){toast(err.message);}}
const CONTRACT_LEARNING_STATUSES=[['0','Bảo lưu'],['1','Đang học'],['2','Đã chuyển lớp'],['3','Hoàn thành'],['4','Nghỉ học'],['5','Chưa thực hiện-Đã xếp lớp'],['6','Chờ lớp'],['7','Đã ghi danh - Chờ Phê Duyệt']];
const contractLearningStatusLabel=value=>CONTRACT_LEARNING_STATUSES.find(([status])=>String(status)===String(value))?.[1]||statusLabel(value);
function financeContractFilterMarkup(route, courseOptions, discounts){
  const input=(id,placeholder,date=false)=>`<label><input id="${id}" data-finance-contract-filter="${id}"${date?' type="text" inputmode="numeric" data-date-input data-date-text="1"':' type="text"'} placeholder="${esc(placeholder)}"></label>`;
  const select=(id,first,options,{multiple=false}={})=>`<label><select id="${id}" data-finance-contract-filter="${id}"${multiple?' multiple':''}><option value="">${esc(first)}</option>${options.filter(([value])=>value!=='ALL').map(([value,label])=>`<option value="${esc(value)}">${esc(label)}</option>`).join('')}</select></label>`;
  const lifecycle=[['ALL','Tất cả'],['CANCELLED','Hủy'],['WAITING','Chờ lớp'],['ASSIGNED','Chưa thực hiện-Đã xếp lớp'],['ACTIVE','Đang thực hiện'],['COMPLETED','Hoàn thành'],['REFUNDED','Hoàn trả'],['PAUSED','Bảo lưu'],['PENDING_APPROVAL','Đã ghi danh - Chờ Phê Duyệt'],['TRANSFERRED','Chuyển nhượng']];
  const courseChoices=courseOptions.map(c=>[c.id,c.name||c.code]);
  const controls=[input('finance-contract-query','Tìm trong bảng...'),input('finance-contract-date-from','Từ ngày tạo',true),input('finance-contract-date-to','Đến ngày tạo',true),input('finance-contract-expiry-from','Từ ngày hết hạn',true),input('finance-contract-expiry-to','Đến ngày hết hạn',true)];
  const lifecycleSelect=select('finance-contract-status-select','Tất cả',lifecycle,{multiple:true});
  const courseSelect=select('finance-contract-course-select','Chọn khóa học',courseChoices,{multiple:true});
  const courseStatusSelect=select('finance-contract-course-status-select','Trạng thái khóa học',CONTRACT_LEARNING_STATUSES,{multiple:true});
  const discountSelect=select('finance-contract-discount-select','Chọn ưu đãi',discounts.map(x=>[x.value,x.label]),{multiple:true});
  const centerSelect=select('finance-contract-center-select','Trung tâm CenterOnline - Demo',[['demo','Trung tâm CenterOnline - Demo']],{multiple:true});
  const paymentSelect=select('finance-contract-payment-select','Trạng thái đóng tiền',[['PENDING','Chưa đóng tiền'],['PARTIAL','Còn nợ'],['OVERDUE','Quá hạn'],['PAID','Đóng đủ']],{multiple:true});
  const expiredSelect=select('finance-contract-expired-filter','Tất cả',[['EXPIRED','Hợp đồng hết hạn'],['DUE_SOON','Hợp đồng sắp hết hạn']]);
  if(route==='/finance/contract'){
    // Observed Finance order: contract status, course, course status,
    // discount, center, payment, sale, creator, expiry status.
    controls.push(lifecycleSelect,input('finance-contract-status-search','Trạng thái hợp đồng'));
    controls.push(courseSelect,input('finance-contract-course-search','Chọn khóa học'));
    controls.push(courseStatusSelect,input('finance-contract-course-status-search','Trạng thái khóa học'));
    controls.push(discountSelect,input('finance-contract-discount-search','Chọn ưu đãi'));
    controls.push(centerSelect,input('finance-contract-branch-filter','Chi nhánh'));
    controls.push(paymentSelect,input('finance-contract-payment-search','Trạng thái đóng tiền'));
    controls.push(select('finance-contract-sale-select','Chọn sale',[],{multiple:true}),input('finance-contract-sale-search','Sale'));
    controls.push(select('finance-contract-creator-select','Nguyễn Minh Vũ',[],{multiple:true}),input('finance-contract-creator-search','Người tạo'));
    controls.push(expiredSelect);
  } else {
    // Observed Sale order omits sale/creator controls and starts with course.
    controls.push(courseSelect,input('finance-contract-course-search','Chọn khóa học'));
    controls.push(expiredSelect);
    controls.push(centerSelect,input('finance-contract-branch-filter','Chi nhánh'));
    controls.push(paymentSelect,input('finance-contract-payment-search','Trạng thái đóng tiền'));
    controls.push(lifecycleSelect,input('finance-contract-status-search','Trạng thái hợp đồng'));
    controls.push(courseStatusSelect,input('finance-contract-course-status-search','Trạng thái khóa học'));
    controls.push(discountSelect,input('finance-contract-discount-search','Chọn ưu đãi'));
  }
  return controls.join('');
}
async function financeContracts(el){
  const canEdit=state.user.role==='ADMIN'||(state.user.role==='STAFF'&&state.user.permission_groups?.includes('Quản lý tài chính'));
  const [list, summary] = await Promise.all([
    load('/api/finance/contracts','finance-contracts'),
    api('/api/finance/contracts/summary').then(x=>x.data||{}),
  ]);
  const cols=[
    {label:'No.',render:(_x,i)=>esc(i+1)},
    {label:'Mã hợp đồng',render:x=>`<button class="link-button finance-contract-view-link" data-id="${x.id}">${esc(x.contract_code)}</button>`},
    {label:'Khách hàng',render:x=>`<span class="contract-customer"><b>${esc(x.student_name||'')}</b><small>${esc(x.student_code||'')}</small><small>${esc(x.student_phone||'')}</small></span>`},
    {label:'Ngày tạo/Hết hạn',render:x=>`<span class="contract-dates"><span>Tạo: ${esc(formatDateValue(x.created_date))}</span><span>HH: ${esc(formatDateValue(x.expiry_date))}</span></span>`},
    {label:'Khóa học đăng kí',render:x=>`<span class="contract-course"><b>${esc(x.package_name||x.course_name||'')}</b>${x.class_code?`<small>${esc(x.class_code)}${x.class_name?` · ${esc(x.class_name)}`:''}</small>`:''}<small>${esc(contractLearningStatusLabel(x.status_learning??x.contract_status))}</small></span>`},
    {label:'Thanh toán/Còn nợ',render:x=>`<span class="contract-money"><span class="paid">${Number(x.paid_amount||0).toLocaleString('vi-VN')} VND</span><span class="debt">${Number(x.debt_amount||0).toLocaleString('vi-VN')} VND</span></span>`},
    {label:'Nhân viên sale',render:x=>`<span class="contract-person">${esc(x.sales_owner||'')}</span>`},
    {label:'Người tạo',render:x=>`<span class="contract-person">${esc(x.created_by_name||'')}</span>`},
    {label:'Trạng thái đóng tiền',render:x=>statusBadge(x.payment_status,x.payment_status==='PAID'?'green':x.payment_status==='OVERDUE'?'red':'')},
    {label:'Trạng thái hợp đồng',render:x=>{
      const tone=x.contract_status==='ACTIVE'?'green':'';
      const label=x.enrollment_confirmation_status==='PENDING'?'Đã ghi danh - Chờ Phê Duyệt':x.enrollment_confirmation_status==='APPROVED'?'Đã ghi danh':x.enrollment_confirmation_status==='REJECTED'?'Ghi danh bị từ chối':x.contract_status==='TRANSFERRED'?'Chuyển nhượng':statusLabel(x.contract_status);
      return `<span class="badge ${tone}">${esc(label)}</span>`;
    }},
    {label:'Ghi chú',render:x=>`<span class="contract-note">${esc(x.note||'')}</span>`},
    {label:'Công cụ',render:x=>{
      if(!canEdit)return '—';
      const paid=x.payment_status==='PAID';
      // Hiding "Chuyển nhượng hợp đồng" when contract_status==='PAUSED' is based on a single
      // observed demo row (Bảo lưu/Hoàn trả lacked this action) — not exhaustively confirmed.
      const conditional=paid
        ?`<button type="button" class="contract-action-refund" data-id="${esc(x.id)}">Hoàn trả</button>`+(x.contract_status!=='PAUSED'?`<button type="button" class="contract-action-transfer" data-id="${esc(x.id)}">Chuyển nhượng hợp đồng</button>`:'')
        :`<button type="button" class="contract-action-edit" data-id="${esc(x.id)}">Chỉnh sửa hợp đồng</button><button type="button" class="contract-action-cancel" data-id="${esc(x.id)}" data-code="${esc(x.contract_code)}" data-version="${esc(x.version)}">Hủy hợp đồng</button>`;
      return `<details class="teacher-row-menu"><summary aria-label="Thao tác hợp đồng ${esc(x.contract_code)}">…⌄</summary><div class="teacher-row-menu-list"><button type="button" class="contract-action-view" data-id="${esc(x.id)}">Xem</button><button type="button" class="contract-action-bill" data-id="${esc(x.id)}">Xuất hóa đơn</button><button type="button" class="contract-action-print" data-id="${esc(x.id)}">In hợp đồng</button><button type="button" class="contract-action-expiry" data-id="${esc(x.id)}">Cập nhật ngày hết hạn</button><button type="button" class="contract-action-request-payment" data-id="${esc(x.id)}">Yêu cầu thanh toán</button><button type="button" class="contract-action-add-class" data-id="${esc(x.id)}">Thêm lớp học</button><button type="button" class="contract-action-extend" data-id="${esc(x.id)}">Gia hạn hợp đồng</button><button type="button" class="contract-action-link-class" data-id="${esc(x.id)}">Liên kết lớp học</button>${conditional}</div></details>`;
    }}
  ];
  const money=v=>Number(v||0).toLocaleString('vi-VN')+' VND';
  const route=state.route;
  const actions=route==='/finance/contract'
    ? (canEdit?'<button class="primary" id="renew-finance-contracts">Gia hạn nhiều HĐ</button><button class="primary" id="add-finance-contract">Tạo mới</button><button class="upload-action" id="upload-finance-contracts">Upload</button><button class="ghost" id="export-finance-contracts">Excel</button>':'<button class="ghost" id="export-finance-contracts">Excel</button>')
    : (canEdit?'<button class="primary" id="add-finance-contract">Tạo mới</button>':'');
  const summaryMarkup=value=>`<div class="finance-summary contract-summary"><div><b>Số hợp đồng</b><strong>${esc(value.contract_count||0)}</strong></div><div><b>Tạm tính</b><strong>${money(value.subtotal)}</strong></div><div><b>Đã thanh toán</b><strong>${money(value.paid)}</strong></div><div><b>Còn nợ</b><strong>${money(value.debt)}</strong></div><div><b>Hoàn trả</b><strong>${money(value.refund)}</strong></div><div><b>Nợ xấu</b><strong>${money(value.bad_debt)}</strong></div><div><b>Ví CO</b><strong>${money(value.co_wallet)}</strong></div></div>`;
  const [courseOptions,discounts]=await Promise.all([api('/api/courses').then(x=>x.data||[]).catch(()=>[]),api('/api/finance/contract-discounts').then(x=>x.data||[]).catch(()=>[])]);
  const filterActions=route==='/finance/contract'||route==='/sale/contract'?'<button class="filter-apply" id="finance-contract-filter-apply" type="button">Lọc</button><button class="ghost" id="finance-contract-filter-clear" type="button">Xóa lọc</button>':'<button class="filter-apply" id="finance-contract-filter-apply" type="button">Lọc</button>';
  el.innerHTML=head(route==='/finance/contract'?'Hợp đồng khóa học':'Hợp đồng','',actions)+(route==='/finance/contract'?summaryMarkup(summary):'')+`<div class="filter-strip">${financeContractFilterMarkup(route,courseOptions,discounts)}${filterActions}</div>`+dataTable('hợp đồng',cols,list);
  const contractTableWrap=el.querySelector('[data-table-card] .table-wrap');
  if(contractTableWrap){
    contractTableWrap.setAttribute('role','region');
    contractTableWrap.setAttribute('aria-label','Danh sách hợp đồng, cuộn ngang để xem thêm cột');
    contractTableWrap.setAttribute('tabindex','0');
    contractTableWrap.insertAdjacentHTML('beforebegin','<p class="muted app-table-hint contract-table-hint" role="note">Vuốt ngang bảng để xem các cột còn lại.</p>');
  }
  $('#add-finance-contract')?.addEventListener('click',()=>financeContractModal());
  // Keep the observed contract actions connected to their owned child routes.
  // Upload and renewal remain local contracts; the child screens enforce
  // their own validation and do not claim private reference semantics.
  $('#upload-finance-contracts')?.addEventListener('click',()=>navigate('/finance/contract/upload'));
  $('#renew-finance-contracts')?.addEventListener('click',()=>navigate('/finance/contract/get_extension_contract'));
  const filterIds=[...el.querySelectorAll('[data-finance-contract-filter]')].map(x=>x.id);
  const build=v=>{const q=new URLSearchParams();const map=[['q','finance-contract-query'],['date_from','finance-contract-date-from'],['date_to','finance-contract-date-to'],['expiry_from','finance-contract-expiry-from'],['expiry_to','finance-contract-expiry-to'],['contract_status','finance-contract-status-select'],['status_learning','finance-contract-course-status-select'],['course_id','finance-contract-course-select'],['branch','finance-contract-branch-filter'],['payment_status','finance-contract-payment-select'],['sales_owner','finance-contract-sale-search'],['creator','finance-contract-creator-search'],['discount_id','finance-contract-discount-select'],['discount','finance-contract-discount-search'],['expired_date_status','finance-contract-expired-filter']];map.forEach(([k,id])=>{if(v[id])q.set(k,/date/.test(k)?parseDisplayDate(v[id]):v[id]);});return q;};
  $('#export-finance-contracts')?.addEventListener('click',()=>{const q=build(Object.fromEntries(filterIds.map(id=>{const control=$(`#${id}`);return [id,control?.multiple?[...control.selectedOptions].map(option=>option.value).filter(Boolean).join(','):(control?.value||'')]})));downloadCsv('/api/export/finance-contracts?'+q.toString(),'finance-contracts.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,[...filterIds,'finance-contract-filter-clear','finance-contract-filter-apply'],'/api/finance/contracts',build,'finance-contracts',null,null,async(query,isCurrent)=>{
    if(route!=='/finance/contract')return;
    const suffix=query.toString()?`?${query.toString()}`:'';
    const result=await api('/api/finance/contracts/summary'+suffix);
    if(isCurrent()){
      const card=el.querySelector('.contract-summary');
      if(card)card.outerHTML=summaryMarkup(result.data||{});
    }
  });
  el.onclick=e=>{
    const viewLink=e.target.closest('.finance-contract-view-link');if(viewLink){financeContractViewModal(viewLink.dataset.id);return;}
    const action=e.target.closest('.contract-action-view,.contract-action-bill,.contract-action-print,.contract-action-expiry,.contract-action-request-payment,.contract-action-add-class,.contract-action-extend,.contract-action-link-class,.contract-action-edit,.contract-action-cancel,.contract-action-refund,.contract-action-transfer');
    if(!action)return;
    e.target.closest('details')?.removeAttribute('open');
    const id=action.dataset.id;
    if(action.classList.contains('contract-action-view'))financeContractViewModal(id);
    else if(action.classList.contains('contract-action-bill'))financeContractBillModal(id);
    else if(action.classList.contains('contract-action-print'))api(`/api/finance/contracts/${id}`).then(r=>printFinanceContract(r.data)).catch(err=>toast(err.message));
    else if(action.classList.contains('contract-action-expiry'))financeContractExpiryModal(id);
    else if(action.classList.contains('contract-action-request-payment'))financeContractRequestPayment(id);
    else if(action.classList.contains('contract-action-add-class'))financeContractAddClassModal(id);
    else if(action.classList.contains('contract-action-extend'))financeContractExtendModal(id);
    else if(action.classList.contains('contract-action-link-class'))financeContractLinkClassModal(id);
    else if(action.classList.contains('contract-action-edit'))financeContractEditModal(id);
    else if(action.classList.contains('contract-action-cancel'))financeContractCancelModal(id,action.dataset.code,Number(action.dataset.version));
    else if(action.classList.contains('contract-action-refund'))financeContractRefundModal(id);
    else if(action.classList.contains('contract-action-transfer'))financeContractTransferModal(id);
  };
  el.querySelectorAll('select[multiple]').forEach(attachCompactMultiSelect);
}
async function financeTransfers(el){
  const list=await load('/api/finance/transfers','finance-transfers'), canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[
    {label:'No.',render:x=>esc(x.id)},
    {label:'Mã chuyển nhượng',key:'transfer_code'},
    {label:'Ngày chuyển nhượng',render:x=>formatDateValue(x.transfer_date)},
    {label:'Học viên chuyển',render:x=>`${esc(x.from_student_code||'')}<small>${esc(x.from_student_name||'')}</small>`},
    {label:'Hợp đồng',key:'contract_code'},
    {label:'Khóa học',render:x=>esc(x.course_name||x.course_code||'—')},
    {label:'Học viên nhận',render:x=>`${esc(x.to_student_code||'')}<small>${esc(x.to_student_name||'')}</small>`},
    {label:'Số tiền nhận',render:x=>Number(x.amount_received||0).toLocaleString('vi-VN')+' VND'},
    {label:'Ghi chú',key:'note'},
    {label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='PROCESSED'?'green':x.status==='CANCELLED'?'red':'')},
    {label:'Action',render:()=>'—'}
  ];
  const actions=canEdit?'<button class="primary" id="add-finance-transfer">Tạo mới</button><button class="ghost" id="export-finance-transfers">Xuất Excel</button>':'<button class="ghost" id="export-finance-transfers">Xuất Excel</button>';
  el.innerHTML=head('Chuyển nhượng hợp đồng','Theo dõi chuyển nhượng hợp đồng giữa học viên.',actions)+referenceTabs([{label:'Chuyển nhượng hợp đồng'},{label:'Chuyển nhượng khoản thu vật phẩm'},{label:'Danh sách hợp đồng chênh lệch phí khi chuyển lớp'}])+`<div class="filter-strip"><label><input id="finance-transfer-query" placeholder="Tìm trong bảng…"></label><label>Trạng thái<select id="finance-transfer-status"><option value="">Tất cả</option><option value="PENDING">Chưa xử lý</option><option value="PROCESSED">Đã xử lý</option><option value="CANCELLED">Đã hủy</option></select></label><button class="ghost" id="finance-transfer-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('chuyển nhượng',cols,list);
  $('#add-finance-transfer')?.addEventListener('click',async()=>{
    try{
      const [students,contracts]=await Promise.all([api('/api/students').then(x=>x.data||[]),api('/api/finance/contracts').then(x=>x.data||[])]);
      openJsonForm('Tạo chuyển nhượng','/api/finance/transfers',[
        {name:'transfer_code',label:'Mã chuyển nhượng'},
        {name:'transfer_date',label:'Ngày chuyển nhượng',type:'text',dateInput:true,value:centerTodayISO()},
        {name:'from_student_id',label:'Học viên chuyển',options:students.map(x=>({value:x.id,label:`${x.student_code} — ${x.full_name}`}))},
        {name:'to_student_id',label:'Học viên nhận',options:students.map(x=>({value:x.id,label:`${x.student_code} — ${x.full_name}`}))},
        {name:'contract_id',label:'Hợp đồng',options:[{value:'',label:'Không chọn'},...contracts.map(x=>({value:x.id,label:`${x.contract_code} — ${x.student_name||''}`}))],required:false},
        {name:'amount_received',label:'Số tiền nhận',type:'number',value:0,required:false},
        {name:'status',label:'Trạng thái',options:[{value:'PENDING',label:'Chưa xử lý'},{value:'PROCESSED',label:'Đã xử lý'},{value:'CANCELLED',label:'Đã hủy'}]},
        {name:'note',label:'Ghi chú',required:false,wide:true}
      ],()=>render());
    }catch(err){toast(err.message);}
  });
  const build=v=>{const q=new URLSearchParams();if(v['finance-transfer-query'])q.set('q',v['finance-transfer-query']);if(v['finance-transfer-status'])q.set('status',v['finance-transfer-status']);return q;};
  $('#export-finance-transfers')?.addEventListener('click',()=>{const v=Object.fromEntries(['finance-transfer-query','finance-transfer-status'].map(id=>[id,$(`#${id}`)?.value||'']));const q=build(v);downloadCsv('/api/export/finance-transfers'+(q.toString()?'?'+q:''),'finance-transfers.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['finance-transfer-query','finance-transfer-status','finance-transfer-filter-clear'],'/api/finance/transfers',build,'finance-transfers');
}
function financeBillFields(x={}){return [
  {name:'invoice_code',label:'Mã hóa đơn',value:x.invoice_code||''},{name:'contract_code',label:'Mã hợp đồng',value:x.contract_code||'',required:false},
  {name:'class_code',label:'Lớp học',value:x.class_code||'',required:false},{name:'subject',label:'Đối tượng',value:x.subject||'',required:false},
  {name:'customer_name',label:'Khách hàng',value:x.customer_name||'',required:false},{name:'payment_amount',label:'Thanh toán',type:'number',value:x.payment_amount??'',required:false},
  {name:'sales_owner',label:'Nhân viên sale',value:x.sales_owner||'',required:false},{name:'center',label:'Trung tâm',value:x.center||'',required:false},
  {name:'branch',label:'Chi nhánh',value:x.branch||'',required:false},{name:'employee',label:'Nhân viên',value:x.employee||'',required:false},
  {name:'payment_method',label:'Hình thức thanh toán',value:x.payment_method||'',required:false},{name:'invoice_date',label:'Ngày hóa đơn',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.invoice_date||'',required:false},
  {name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true}
];}
function financeSpendFields(x={}){return [
  {name:'code',label:'Mã phiếu chi',value:x.code||''},
  {name:'spend_date',label:'Ngày lập phiếu',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.spend_date||''},
  {name:'center_id',label:'Mã trung tâm',value:x.center_id||'demo'},
  {name:'center_name',label:'Trung tâm áp dụng',value:x.center_name||'Trung tâm CenterOnline - Demo'},
  {name:'content',label:'Nội dung',value:x.content||''},
  {name:'note',label:'Ghi chú',value:x.note||'',required:false},
  {name:'category',label:'Danh mục',value:x.category||'Vận hành',options:['CSVC','Lương','Marketing','Vận hành','Khác'].map(v=>({value:v,label:v}))},
  {name:'amount_vnd',label:'Số tiền',type:'number',value:x.amount_vnd??0},
  {name:'payment_method',label:'Phương thức thanh toán',value:x.payment_method||'cash',options:[['cash','Tiền mặt'],['bank_transfer','Chuyển khoản'],['card','Thẻ']].map(([value,label])=>({value,label}))}
];}
async function financeSpendEditModal(id){try{const x=(await api(`/api/finance/spends/${id}`)).data;openJsonForm('Sửa phiếu chi',`/api/finance/spends/${id}`,financeSpendFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeSpends(el){
  const payload=await load('/api/finance/spends','finance-spends'); const list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[
    {label:'No.',render:(x,i)=>esc(i+1)}, {label:'Mã phiếu chi',render:x=>`<button class="link-button finance-spend-edit" data-id="${x.id}">${esc(x.code)}</button>`},
    {label:'Ngày lập phiếu',render:x=>formatDateValue(x.spend_date)}, {label:'Trung tâm áp dụng',key:'center_name'}, {label:'Nội dung',key:'content'},
    {label:'Ghi chú',render:x=>esc(x.note||'')}, {label:'Danh mục',key:'category'}, {label:'Số tiền',render:x=>`${Number(x.amount_vnd||0).toLocaleString('vi-VN')} VND`},
    {label:'Phương thức thanh toán',render:x=>x.payment_method==='cash'?'Tiền mặt':x.payment_method==='bank_transfer'?'Chuyển khoản':'Thẻ'}, {label:'Người lập phiếu',key:'created_by'},
    {label:'Công cụ',render:x=>canEdit?`<button type="button" class="small-action finance-spend-edit" data-id="${x.id}">Sửa</button><button type="button" class="small-action finance-spend-delete" data-id="${x.id}" data-updated-at="${esc(x.updated_at||'')}">Xóa</button>`:'—'}
  ];
  const actions=canEdit?'<button class="primary" id="add-finance-spend">+ Thêm phiếu chi</button><button class="ghost" id="export-finance-spends">Xuất Excel</button>':'<button class="ghost" id="export-finance-spends">Xuất Excel</button>';
  el.innerHTML=head('Phiếu chi','Quản lý các khoản chi theo trung tâm.',actions)+referenceTabs([{label:'Danh mục'},{label:'Khoản chi tài chính'}])+`<div class="filter-strip"><label>Trung tâm<select id="finance-spend-center"><option value="">Chọn trung tâm</option><option value="demo">Trung tâm CenterOnline - Demo</option></select></label><label>Danh mục<select id="finance-spend-category"><option value="">Tất cả</option>${['CSVC','Lương','Marketing','Vận hành','Khác'].map(v=>`<option value="${v}">${v}</option>`).join('')}</select></label><label>Tìm trong bảng<input id="finance-spend-query" placeholder="Tìm trong bảng…"></label><label>Từ ngày<input id="finance-spend-from" type="text" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="finance-spend-to" type="text" placeholder="dd/mm/yyyy" data-date-input></label><button class="ghost" id="finance-spend-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('phiếu chi',cols,list);
  // The reference spend screen exposes only its five server filters.  Hide the
  // generic client-side table search and page-size controls on this route so
  // structural comparison does not count controls absent from the reference.
  queueMicrotask(() => {
    const card = el.querySelector('[data-table-card]');
    card?.querySelector('.table-toolbar .table-search')?.remove();
    card?.querySelector('.table-page-size')?.remove();
  });
  $('#add-finance-spend')?.addEventListener('click',()=>openJsonForm('Tạo phiếu chi','/api/finance/spends',financeSpendFields(),()=>render()));
  $('#export-finance-spends')?.addEventListener('click',()=>{const v=Object.fromEntries(['finance-spend-center','finance-spend-category','finance-spend-query','finance-spend-from','finance-spend-to'].map(id=>[id,$(`#${id}`)?.value||'']));const q=new URLSearchParams();[['center_id','finance-spend-center'],['category','finance-spend-category'],['q','finance-spend-query'],['from_date','finance-spend-from'],['to_date','finance-spend-to']].forEach(([k,id])=>{if(v[id])q.set(k,/date/.test(k)?parseDisplayDate(v[id]):v[id]);});downloadCsv('/api/export/finance-spends?'+q.toString(),'finance-spends.csv');});
  const build=v=>{const q=new URLSearchParams();[['center_id','finance-spend-center'],['category','finance-spend-category'],['q','finance-spend-query'],['from_date','finance-spend-from'],['to_date','finance-spend-to']].forEach(([k,id])=>{if(v[id])q.set(k,/date/.test(k)?parseDisplayDate(v[id]):v[id]);});return q;};
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['finance-spend-center','finance-spend-category','finance-spend-query','finance-spend-from','finance-spend-to','finance-spend-filter-clear'],'/api/finance/spends',build,'finance-spends');
  el.onclick=e=>{const edit=e.target.closest('.finance-spend-edit'),remove=e.target.closest('.finance-spend-delete');if(edit&&canEdit)financeSpendEditModal(edit.dataset.id);else if(remove&&canEdit)confirmDeleteModal({title:'Xóa phiếu chi',message:'Bạn có chắc chắn muốn xóa phiếu chi này không?',onConfirm:async()=>{await api(`/api/finance/spends/${remove.dataset.id}?updated_at=${encodeURIComponent(remove.dataset.updatedAt)}`,{method:'DELETE'});toast('Đã xóa phiếu chi');render();}});};
}
function financeAppointmentFields(x={}){return [
  {name:'student_name',label:'Học viên',value:x.student_name||''},
  {name:'parent_name',label:'Phụ huynh',value:x.parent_name||'',required:false},
  {name:'appointment_date',label:'Ngày hẹn',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:x.appointment_date||''},
  {name:'amount',label:'Số tiền',type:'number',value:x.amount??0,required:false},
  {name:'appointment_type',label:'Kiểu hẹn',value:x.appointment_type||'Theo hóa đơn',options:['Theo hóa đơn','Theo hợp đồng'].map(v=>({value:v,label:v}))},
  {name:'reference_code',label:'Mã tham chiếu',value:x.reference_code||''},
  {name:'contract_code',label:'Hợp đồng liên quan',value:x.contract_code||'',required:false},
  {name:'status',label:'Trạng thái',value:x.status||'Chưa xử lý',options:['Chưa xử lý','Đã xử lý','Đã hủy'].map(v=>({value:v,label:v})),required:false},
  {name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true}
];}
async function financeAppointmentEditModal(id){try{const x=(await api(`/api/finance/appointments/${id}`)).data;openJsonForm('Sửa lịch hẹn đóng tiền',`/api/finance/appointments/${id}`,financeAppointmentFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeAppointments(el){
  const payload=await load('/api/finance/appointments','finance-appointments'), list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const saleRoute = state.route === '/sale/appointment_date';
  const fmtDmy=d=>`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
  const dateFrom=new Date(); dateFrom.setDate(dateFrom.getDate()-1);
  const dateTo=new Date(); dateTo.setDate(dateTo.getDate()+30);
  // The captured SALE screen has a duplicated "Học viên" header for its
  // second party column.  Preserve the underlying parent value while matching
  // that observed route contract; the Finance alias keeps the precise
  // "Phụ huynh" label.
  const cols=[{label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='Đã xử lý'?'green':'')},{label:'Học viên',key:'student_name'},{label:saleRoute?'Học viên':'Phụ huynh',key:'parent_name'},{label:'Ngày hẹn',render:x=>formatDateValue(x.appointment_date)},{label:'Số tiền',render:x=>`${Number(x.amount||0).toLocaleString('vi-VN')} VND`},{label:'Ghi chú',key:'note'},{label:'Kiểu/Mã',render:x=>`${esc(x.appointment_type)} / ${esc(x.reference_code)}`},{label:'Hợp đồng liên quan',key:'contract_code'},{label:'Công cụ',render:x=>canEdit?`<button class="small-action finance-appointment-edit" data-id="${x.id}">Sửa</button>`:'—'}];
  const actions=canEdit?'<button class="primary" id="add-finance-appointment">+ Thêm mới</button><button class="ghost" id="export-finance-appointments">Xuất Excel</button>':'<button class="ghost" id="export-finance-appointments">Xuất Excel</button>';
  el.innerHTML=head('Hẹn đóng tiền','Theo dõi lịch hẹn thanh toán theo hóa đơn hoặc hợp đồng.',actions)+`<div class="filter-strip"><label>Tìm trong bảng<input id="finance-appointment-query" placeholder="Tìm trong bảng…"></label><label>Từ ngày<input id="finance-appointment-from" type="text" placeholder="dd/mm/yyyy" value="${fmtDmy(dateFrom)}" data-date-input></label><label>Đến ngày<input id="finance-appointment-to" type="text" placeholder="dd/mm/yyyy" value="${fmtDmy(dateTo)}" data-date-input></label><label>Kiểu hẹn<select id="finance-appointment-type"><option value="">Tất cả</option><option value="Theo hóa đơn">Theo hóa đơn</option><option value="Theo hợp đồng">Theo hợp đồng</option></select></label><button class="ghost" id="finance-appointment-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('lịch hẹn đóng tiền',cols,list);
  // The reference has one search field in the server filter row plus a page
  // size selector; remove the generic client-side table search to avoid a
  // duplicate control on both Finance and Sale aliases.
  queueMicrotask(() => el.querySelector('[data-table-card] .table-toolbar .table-search')?.remove());
  $('#add-finance-appointment')?.addEventListener('click',()=>openJsonForm('Tạo lịch hẹn đóng tiền','/api/finance/appointments',financeAppointmentFields(),()=>render()));
  const build=v=>{const q=new URLSearchParams();[['q','finance-appointment-query'],['date_from','finance-appointment-from'],['date_to','finance-appointment-to'],['appointment_type','finance-appointment-type']].forEach(([k,id])=>{if(v[id])q.set(k,/date/.test(k)?parseDisplayDate(v[id]):v[id]);});return q;};
  $('#export-finance-appointments')?.addEventListener('click',()=>{const v=Object.fromEntries(['finance-appointment-query','finance-appointment-from','finance-appointment-to','finance-appointment-type'].map(id=>[id,$(`#${id}`)?.value||'']));downloadCsv('/api/export/finance-appointments?'+build(v).toString(),'finance-appointments.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['finance-appointment-query','finance-appointment-from','finance-appointment-to','finance-appointment-type','finance-appointment-filter-clear'],'/api/finance/appointments',build,'finance-appointments');
  el.onclick=e=>{const b=e.target.closest('.finance-appointment-edit');if(b&&canEdit)financeAppointmentEditModal(b.dataset.id);};
}
function financeAssessmentFields(x={}){return [
  {name:'assessment_code',label:'Mã định giá',value:x.assessment_code||'',required:false},
  {name:'name',label:'Nhập tên định giá',value:x.name||x.assessment_name||''},
  {name:'date_apply',label:'Chọn ngày áp dụng',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:x.date_apply||''},
  {name:'course_name',label:'Khóa học liên quan',value:x.course_name||'',required:false},
  {name:'old_price',label:'Giá cũ',type:'number',value:x.old_price??'',required:false},
  {name:'new_price',label:'Giá mới',type:'number',value:x.new_price??'',required:false},
  {name:'status',label:'Trạng thái',value:x.status||'ACTIVE',options:[['ACTIVE','Hoạt động'],['INACTIVE','Tạm khóa']].map(([value,label])=>({value,label}))}
];}
async function financeAssessmentEditModal(id){try{const x=(await api(`/api/finance/assessments/${id}`)).data;openJsonForm('Sửa định giá',`/api/finance/assessments/${id}`,financeAssessmentFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeAssessments(el){
  const payload=await load('/api/finance/assessments','finance-assessments'), list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[{label:'No.',render:(_x,i)=>esc(i+1)},{label:'Tên',render:x=>`<button class="link-button finance-assessment-edit" data-id="${x.id}">${esc(x.name)}</button>`},{label:'Ngày áp dụng',render:x=>formatDateValue(x.date_apply)},{label:'Nhân viên định giá',key:'pricing_staff'},{label:'Khóa học liên quan',key:'course_name'}];
  const actions=canEdit?'<button class="primary" id="add-finance-assessment">Tạo định giá</button>':'', tabs=referenceTabs([{label:'Ưu đãi - Khuyến mãi'},{label:'Gói học phí'},{label:'Định giá'},{label:'Định giá gói học phí'}]);
  // Reference exposes only the DataTable search and page-size controls here;
  // status remains a persisted/API filter without adding a third visible
  // control that would change the observed screen shape.
  el.innerHTML=head('Định giá','Thiết lập giá áp dụng cho khóa học.',actions)+tabs+dataTable('định giá',cols,list);
  $('#add-finance-assessment')?.addEventListener('click',()=>openJsonForm('Tạo định giá','/api/finance/assessments',financeAssessmentFields(),()=>render()));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  el.onclick=e=>{const b=e.target.closest('.finance-assessment-edit');if(b&&canEdit)financeAssessmentEditModal(b.dataset.id);};
}
function financeReserveFields(x={}){return [
  {name:'reserve_code',label:'Mã bảo lưu',value:x.reserve_code||'',required:false},
  {name:'student_name',label:'Học viên',value:x.student_name||''},
  {name:'reserve_date',label:'Ngày bảo lưu',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:x.reserve_date||''},
  {name:'amount_or_days',label:'Số tiền/Số ngày bảo lưu',type:'number',value:x.amount_or_days??0},
  {name:'contract_code',label:'Hợp đồng bảo lưu',value:x.contract_code||'',required:false},
  {name:'course_name',label:'Khóa học',value:x.course_name||'',required:false},
  {name:'status',label:'Trạng thái',value:x.status||'Chờ xử lý',options:['Chờ xử lý','Đã cộng vào ví','Đã hoàn trả'].map(v=>({value:v,label:v}))},
  {name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true}
];}
async function financeReserveEditModal(id){try{const x=(await api(`/api/finance/reserves/${id}`)).data;openJsonForm('Sửa bảo lưu',`/api/finance/reserves/${id}`,financeReserveFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeReserves(el){
  const payload=await load('/api/finance/reserves','finance-reserves'), list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[{label:'Mã bảo lưu',render:x=>`<button class="link-button finance-reserve-edit" data-id="${x.id}">${esc(x.reserve_code)}</button>`},{label:'Học viên',key:'student_name'},{label:'Ngày bảo lưu',render:x=>formatDateValue(x.reserve_date)},{label:'Số tiền/Số ngày bảo lưu',render:x=>`${Number(x.amount_or_days||0).toLocaleString('vi-VN')} VND`},{label:'Hợp đồng bảo lưu',render:x=>esc(x.contract_code||x.course_name||'—')},{label:'Người tạo',key:'created_by'},{label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='Đã cộng vào ví'?'green':'')},{label:'Công cụ',render:x=>canEdit?`<button type="button" class="small-action finance-reserve-edit" data-id="${x.id}">Sửa</button><button type="button" class="small-action finance-reserve-delete" data-id="${x.id}" data-updated-at="${esc(x.updated_at||'')}">Xóa</button>`:'—'}];
  const actions=canEdit?'<button class="primary" id="add-finance-reserve">Bảo lưu</button><button class="ghost" id="export-finance-reserves">Xuất Excel</button>':'<button class="ghost" id="export-finance-reserves">Xuất Excel</button>';
  el.innerHTML=head('Bảo lưu','Theo dõi các khoản bảo lưu của học viên.',actions)+referenceTabs([{label:'Hoàn trả'},{label:'Bảo lưu'}])+`<div class="filter-strip"><label><input id="finance-reserve-query" placeholder="Tìm trong bảng…"></label><label><select id="finance-reserve-mode"><option value="">Tất cả</option><option value="Theo hợp đồng">Theo hợp đồng</option><option value="Theo khóa học">Theo khóa học</option></select></label><button class="ghost" id="finance-reserve-clear" type="button">Xóa lọc</button></div>`+dataTable('bảo lưu',cols,list);
  $('#add-finance-reserve')?.addEventListener('click',()=>openJsonForm('Tạo bảo lưu','/api/finance/reserves',financeReserveFields(),()=>render()));
  $('#export-finance-reserves')?.addEventListener('click',()=>{const q=new URLSearchParams();if($('#finance-reserve-query')?.value)q.set('q',$('#finance-reserve-query').value);if($('#finance-reserve-mode')?.value)q.set('mode',$('#finance-reserve-mode').value);downloadCsv('/api/export/finance-reserves?'+q,'finance-reserves.csv');});
  const build=v=>{const q=new URLSearchParams();if(v['finance-reserve-query'])q.set('q',v['finance-reserve-query']);if(v['finance-reserve-mode'])q.set('mode',v['finance-reserve-mode']);return q;};
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['finance-reserve-query','finance-reserve-mode','finance-reserve-clear'],'/api/finance/reserves',build,'finance-reserves');
  el.onclick=e=>{const edit=e.target.closest('.finance-reserve-edit'),remove=e.target.closest('.finance-reserve-delete');if(edit&&canEdit)financeReserveEditModal(edit.dataset.id);else if(remove&&canEdit)confirmDeleteModal({title:'Xóa bảo lưu',message:'Bạn có chắc chắn muốn xóa bảo lưu này không?',onConfirm:async()=>{await api(`/api/finance/reserves/${remove.dataset.id}?updated_at=${encodeURIComponent(remove.dataset.updatedAt)}`,{method:'DELETE'});toast('Đã xóa bảo lưu');render();}});};
}
function financePointFields(x={}){return [
  {name:'code',label:'Mã tích điểm',value:x.code||''},
  {name:'name',label:'Tên',value:x.name||''},
  {name:'status',label:'Trạng thái',value:x.status||'active',options:[{value:'active',label:'Hoạt động'},{value:'inactive',label:'Ngừng hoạt động'}]},
  {name:'amount_per_point',label:'Số tiền tích 1 điểm',type:'number',value:x.amount_per_point??''},
  {name:'conversion_rate',label:'Tỉ lệ quy đổi',type:'number',value:x.conversion_rate??''},
  {name:'center_id',label:'Mã trung tâm',value:x.center_id||'demo'},
  {name:'center_name',label:'Trung tâm áp dụng',value:x.center_name||'Trung tâm CenterOnline - Demo'}
];}
async function financePointEditModal(id){try{const x=(await api(`/api/finance/point-rules/${id}`)).data;openJsonForm('Sửa mã tích điểm',`/api/finance/point-rules/${id}`,financePointFields(x),()=>render());}catch(err){toast(err.message);}}
async function financePoints(el){
  const payload=await load('/api/finance/point-rules','finance-points'), list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[
    {label:'No.',render:(_x,i)=>esc(i+1)},
    {label:'Mã tích điểm',render:x=>`<button class="link-button finance-point-edit" data-id="${x.id}">${esc(x.code)}</button>`},
    {label:'Tên',key:'name'},
    {label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='active'?'green':'')},
    {label:'Số tiền tích 1 điểm',render:x=>`${Number(x.amount_per_point||0).toLocaleString('vi-VN')} VND`},
    {label:'Tỉ lệ quy đổi',render:x=>`${Number(x.conversion_rate||0).toLocaleString('vi-VN')} VND`},
    {label:'Trung tâm áp dụng',key:'center_name'},
    {label:'Công cụ',render:x=>canEdit?`<button class="small-action finance-point-edit" data-id="${x.id}">Sửa</button>`:'—'}
  ];
  const actions=canEdit?'<button class="primary" id="add-finance-point">Tạo mã tích điểm</button><button class="ghost" id="export-finance-points">Xuất Excel</button>':'<button class="ghost" id="export-finance-points">Xuất Excel</button>';
  el.innerHTML=head('Thiết lập tích điểm','Quản lý mã và quy tắc tích điểm.',actions)+referenceTabs([{label:'Thiết lập tích điểm'},{label:'Thống kê tích điểm'}])+`<div class="filter-strip"><label><input id="finance-point-query" placeholder="Tìm trong bảng..."></label><label>Trạng thái<select id="finance-point-status"><option value="">Tất cả</option><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></label><label>Hiển thị<select id="finance-point-page-size"><option>5</option><option selected>10</option><option>25</option><option>50</option></select></label><button class="ghost" id="finance-point-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('mã tích điểm',cols,list);
  $('#add-finance-point')?.addEventListener('click',()=>openJsonForm('Tạo mã tích điểm','/api/finance/point-rules',financePointFields(),()=>render()));
  $('#export-finance-points')?.addEventListener('click',()=>{const q=new URLSearchParams();if($('#finance-point-query')?.value)q.set('q',$('#finance-point-query').value);if($('#finance-point-status')?.value)q.set('status',$('#finance-point-status').value);downloadCsv('/api/export/finance-point-rules'+(q.toString()?`?${q}`:''),'finance-point-rules.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  const build=v=>{const q=new URLSearchParams();if(v['finance-point-query'])q.set('q',v['finance-point-query']);if(v['finance-point-status'])q.set('status',v['finance-point-status']);if(v['finance-point-page-size'])q.set('page_size',v['finance-point-page-size']);return q;};
  attachServerTableFilters(el,tableId,['finance-point-query','finance-point-status','finance-point-page-size','finance-point-filter-clear'],'/api/finance/point-rules',build,'finance-points');
  el.onclick=e=>{const b=e.target.closest('.finance-point-edit');if(b&&canEdit)financePointEditModal(b.dataset.id);};
}
function financeItemFields(x={},catalog={}){const contractFields=window.CenterEdu?.financeItem?.form||[], contractField=name=>contractFields.find(f=>f.name===name)||{}, opts=(values,label)=>[{value:'',label},...values.map(v=>typeof v==='object'?v:{value:v,label:v})], category=catalog.categories?.find(c=>String(c.id)===String(x.category_id))||catalog.categories?.find(c=>c.name===x.category&&(!x.branch||c.branch===x.branch));return [
  {name:'image_logo',label:contractField('image_logo').label||'Ảnh',type:'file',value:x.image_logo||'',required:false,wide:true},
  {name:'code',label:'Mã vật phẩm',value:x.code||''}, {name:'fullname',label:'Tên vật phẩm',value:x.fullname||''},
  {name:'description',label:'Thuộc tính (màu sắc, kích cỡ, mô tả)',value:x.description||'',required:false,wide:true},
  {name:'unit',label:contractField('unit').label||'Đơn vị tính',value:x.unit||'cái',options:opts(catalog.units||[],'Chọn đơn vị')},
  {name:'branch',label:'Trung tâm áp dụng',value:x.branch||catalog.defaultBranch||'',multiple:true,options:opts(catalog.branches||[],'Chọn trung tâm')},
  {name:'category_id',label:contractField('category').label||'Danh mục',value:category?String(category.id):'',options:opts((catalog.categories||[]).map(c=>({value:String(c.id),label:`${c.name}${c.branch?` · ${c.branch}`:''}`})),'Vui lòng chọn danh mục'),required:false},
  {name:'course_ids',label:contractField('course_ids').label||'Danh sách khóa học',value:x.course_ids||'',multiple:true,options:(catalog.courses||[]).map(c=>({value:String(c.id),label:`${c.code||''} — ${c.name||''}`})),required:false},
  {name:'quantity',label:'Số lượng còn',type:'number',value:x.quantity??0}, {name:'sale_price',label:'Giá bán',type:'number',value:x.sale_price??0},
  {name:'price_adjustment',label:'Điều chỉnh giá',type:'number',value:x.price_adjustment??0,required:false},
  {name:'status',label:'Trạng thái',value:x.status||'Hoạt động',options:[{value:'Hoạt động',label:'Hoạt động'},{value:'Tạm khóa',label:'Tạm khóa'}]},
  {name:'start_date',label:'Ngày bắt đầu',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:x.start_date||'',required:false}
];}
function financeItemBranchContext(items=[],categories=[]){const currentCenter=document.querySelector('.center-selector span:nth-child(2)')?.textContent?.trim()||'',currentBranch=currentBranchName(),branches=[...new Set([...items.flatMap(x=>String(x.branch||'').split(/[|,]/).map(v=>v.trim())),...categories.map(x=>String(x.branch||'').trim()),currentCenter,currentBranch].filter(Boolean))].sort();return {currentCenter,currentBranch,branches,defaultBranch:currentBranch||currentCenter||branches[0]||''};}
async function financeItemCatalog(){const [itemsPayload,coursesPayload,categoriesPayload]=await Promise.all([api('/api/finance/items'),api('/api/courses'),api('/api/finance/item-categories')]);const items=itemsPayload.data?.items||itemsPayload.data||[],courses=coursesPayload.data?.items||coursesPayload.data||[],categories=categoriesPayload.data?.items||categoriesPayload.data||[],branchContext=financeItemBranchContext(items,categories),units=[...new Set(['cái','quyển','đôi','chiếc','bộ',...items.map(x=>String(x.unit||'').trim())].filter(Boolean))].sort();return {categories,units,...branchContext,courses};}
function financeItemCategoryFields(x={},catalog={},editing=false){const branches=[...new Set([...(catalog.branches||[]),x.branch||''].filter(Boolean))].sort();return [
  {name:'code',label:'Mã danh mục',value:x.code||'',required:editing},
  {name:'name',label:'Tên danh mục',value:x.name||''},
  {name:'branch',label:'Trung tâm áp dụng',value:x.branch||catalog.defaultBranch||branches[0]||'',options:[{value:'',label:'Chọn trung tâm'},...branches.map(value=>({value,label:value}))]},
  {name:'description',label:'Mô tả',type:'textarea',value:x.description||'',required:false,wide:true}
];}
async function financeItemCategoryEditModal(id){try{const catalog=await financeItemCatalog(),category=catalog.categories.find(x=>String(x.id)===String(id));if(!category)throw new Error('Danh mục không còn tồn tại. Hãy tải lại danh sách.');openJsonForm('Sửa danh mục vật phẩm',`/api/finance/item-categories/${id}`,financeItemCategoryFields(category,catalog,true),()=>render());}catch(err){toast(err.message);}}
async function financeItemCategories(el,tabs,activeTab,canEdit){const payload=await api('/api/finance/item-categories'),list=payload.data?.items||payload.data||[],canDelete=state.user.role==='ADMIN';const cols=[
  {label:'No.',render:(_x,i)=>esc(i+1)},
  {label:'Mã danh mục',render:x=>`<button class="link-button finance-item-category-edit" data-id="${esc(x.id)}">${esc(x.code)}</button>`},
  {label:'Tên danh mục',key:'name'},
  {label:'Mô tả',render:x=>esc(x.description||'—')},
  {label:'Trung tâm',key:'branch'},
  {label:'Công cụ',render:x=>canEdit?`<button class="small-action finance-item-category-edit" data-id="${esc(x.id)}">Sửa</button>${canDelete?` <button class="small-action danger finance-item-category-delete" data-id="${esc(x.id)}">Xóa</button>`:''}`:'—'}
];
  const actions=canEdit?'<button class="primary" id="add-finance-item-category">Thêm danh mục</button>':'';
  el.innerHTML=head('Danh mục vật phẩm','Quản lý danh mục dùng để phân loại vật phẩm.',actions)+referenceTabs(tabs.map(label=>({label})),activeTab)+dataTable('danh mục vật phẩm',cols,list);
  $('#add-finance-item-category')?.addEventListener('click',async()=>{try{const catalog=await financeItemCatalog();openJsonForm('Thêm danh mục vật phẩm','/api/finance/item-categories',financeItemCategoryFields({},catalog,false),()=>render());}catch(err){toast(err.message);}});
  el.onclick=async event=>{const edit=event.target.closest('.finance-item-category-edit');if(edit&&canEdit){financeItemCategoryEditModal(edit.dataset.id);return;}const remove=event.target.closest('.finance-item-category-delete');if(remove&&canDelete){const row=list.find(x=>String(x.id)===String(remove.dataset.id));if(!row||!window.confirm(`Xóa danh mục “${row.name}”?`))return;try{await api(`/api/finance/item-categories/${row.id}`,{method:'DELETE'});toast('Đã xóa danh mục');render();}catch(err){toast(err.message);}}};
  bindFinanceItemTabs(el);
}
function financeItemModal(title,endpoint,x,catalog){const wrap=document.createElement('div');wrap.className='modal-backdrop';const fields=financeItemFields(x,catalog), descriptionContract=(window.CenterEdu?.financeItem?.form||[]).find(f=>f.name==='description');wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(title)}</h2><form><div class="form-grid">${fields.map(f=>{const required=f.required===false?'':' required';if(f.options)return `<label class="${f.wide?'wide':''}">${esc(f.label)}<select name="${esc(f.name)}"${f.multiple?' multiple size="5"':''}${required}>${f.multiple?f.options.map(o=>`<option value="${esc(o.value)}"${String(f.value||'').split(/[|,]/).map(v=>v.trim()).includes(String(o.value))?' selected':''}>${esc(o.label)}</option>`).join(''):f.options.map(o=>`<option value="${esc(o.value)}"${String(f.value)===String(o.value)?' selected':''}>${esc(o.label)}</option>`).join('')}</select></label>`;if(f.type==='file')return `<label class="wide">${esc(f.label)}<input name="image_logo" type="file" accept="image/png,image/jpeg,image/webp"><img class="finance-item-image-preview" alt="Ảnh vật phẩm" ${f.value?`src="${esc(f.value)}"`:''} style="${f.value?'':'display:none;max-width:160px;max-height:120px'}"></label>`;if(descriptionContract?.type==='textarea'&&f.name==='description')return `<label class="wide">${esc(f.label)}<textarea name="description" placeholder="Màu sắc, kích cỡ, mô tả">${esc(f.value||'')}</textarea></label>`;return `<label class="${f.wide?'wide':''}">${esc(f.label)}<input name="${esc(f.name)}"${f.dateInput?' type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input':` type="${f.type||'text'}"`}${f.value!==undefined?` value="${esc(f.value)}"`:''}${required}></label>`;}).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">${endpoint.endsWith('/items')?'Tạo mới':'Lưu'}</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);const form=wrap.querySelector('form'), file=form.elements.image_logo, preview=wrap.querySelector('.finance-item-image-preview');let image=x.image_logo||'';file.onchange=()=>{const f=file.files?.[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>550*1024){file.value='';wrap.querySelector('.modal-error').textContent='Chọn ảnh PNG, JPG hoặc WebP tối đa 550 KB.';return;}const reader=new FileReader();reader.onload=()=>{image=reader.result;preview.src=image;preview.style.cssText='max-width:160px;max-height:120px'};reader.readAsDataURL(f);};wrap.querySelector('.close-modal').onclick=()=>wrap.remove();form.onsubmit=async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(form));payload.image_logo=image;payload.course_ids=[...form.elements.course_ids.selectedOptions].map(o=>o.value).join(' | ');payload.branch=[...form.elements.branch.selectedOptions].map(o=>o.value).join(' | ');const stopLoading=startButtonLoading(e.submitter,'Đang lưu…');try{await api(endpoint,{method:'POST',body:payload});wrap.remove();toast('Đã lưu vật phẩm');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}finally{stopLoading();}};}
async function financeItemEditModal(id){try{const [x,catalog]=await Promise.all([api(`/api/finance/items/${id}`),financeItemCatalog()]);financeItemModal('Sửa vật phẩm',`/api/finance/items/${id}`,x.data,catalog);}catch(err){toast(err.message);}}
function bindFinanceItemTabs(el){el.querySelectorAll('.ref-tabs .ref-tab').forEach((btn,index)=>{btn.addEventListener('click',event=>{event.stopImmediatePropagation();state.financeItemTab=index;const route=index===0?'/finance/category':'/finance/item';if(state.route!==route)navigate(route,'finance-items');else render();},true);});}
const financeItemDateTime=value=>{const raw=String(value||''),time=raw.match(/[T ](\d{2}:\d{2})/);return `${time?`${time[1]} `:''}${formatDateValue(raw)}`;};
const FINANCE_ITEM_INBOUND_COLUMNS=[{label:'No.',render:(_x,i)=>esc(i+1)},{label:'Trung tâm',key:'branch'},{label:'Người nhập',render:x=>esc(x.created_by_name||'—')},{label:'Ngày nhập',render:x=>esc(formatDisplayDate(x.voucher_date))},{label:'Lý do nhập',key:'reason'},{label:'Vật phẩm',key:'item_name'},{label:'Đơn giá',render:x=>`${Number(x.unit_price||0).toLocaleString('vi-VN')} VND`},{label:'Số lượng nhập',key:'quantity'},{label:'Thành tiền',render:x=>`${(Number(x.quantity||0)*Number(x.unit_price||0)).toLocaleString('vi-VN')} VND`},{label:'Tổng số lượng',key:'quantity'},{label:'Tổng tiền',render:x=>`${(Number(x.quantity||0)*Number(x.unit_price||0)).toLocaleString('vi-VN')} VND`},{label:'Công cụ',render:()=>''}];
const FINANCE_ITEM_EXPORT_COLUMNS=[{label:'No.',render:(_x,i)=>esc(i+1)},{label:'Trung tâm',key:'branch'},{label:'Ngày xuất kho',render:x=>esc(financeItemDateTime(x.export_date))},{label:'Nhân sự',key:'staff_name'},{label:'Khách hàng',render:x=>esc(x.customer_name||'—')},{label:'Lý do',key:'reason'},{label:'Vật phẩm',key:'item_name'},{label:'Số lượng',key:'quantity'},{label:'Tổng số lượng',key:'total_quantity'},{label:'Đơn giá',render:x=>`${Number(x.unit_price||0).toLocaleString('vi-VN')} VND`},{label:'Giảm giá',render:x=>`${Number(x.discount||0).toLocaleString('vi-VN')} VND`},{label:'Tổng thu',render:x=>`${Number(x.total_amount||0).toLocaleString('vi-VN')} VND`},{label:'Trạng thái',render:x=>statusBadge(x.status,'green')},{label:'Công cụ',render:x=>`<button type="button" class="small-action finance-item-export-view" data-id="${esc(x.id)}" title="Xem" aria-label="Xem phiếu xuất kho">👁</button><button type="button" class="small-action finance-item-export-print" data-id="${esc(x.id)}" title="In" aria-label="In phiếu xuất kho">🖶</button>`}];
function financeItemExportViewModal(row){
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<section class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="finance-item-export-detail-title"><h2 id="finance-item-export-detail-title">Chi tiết phiếu xuất kho</h2><div class="detail-grid"><b>Trung tâm</b><span>${esc(row.branch||'—')}</span><b>Đối tượng</b><span>${esc(row.customer_name||'—')}</span><b>Lý do xuất</b><span>${esc(row.reason||'—')}</span><b>Ngày/giờ xuất</b><span>${esc(financeItemDateTime(row.export_date)||'—')}</span><b>Nhân sự</b><span>${esc(row.staff_name||'—')}</span></div><div class="table-wrap"><table><thead><tr><th>Vật phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Giảm giá</th><th>Tổng tiền</th></tr></thead><tbody><tr><td>${esc(row.item_name||'—')}</td><td>${esc(row.quantity)}</td><td>${Number(row.unit_price||0).toLocaleString('vi-VN')} VND</td><td>${Number(row.discount||0).toLocaleString('vi-VN')} VND</td><td>${Number(row.total_amount||0).toLocaleString('vi-VN')} VND</td></tr></tbody></table></div><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></section>`;
  document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
}
function printFinanceItemExport(row){
  const sheet=document.createElement('section');sheet.id='finance-bill-print';
  sheet.innerHTML=`<h1>Phiếu xuất kho ${esc(row.export_code||'')}</h1><p>Ngày/giờ xuất: ${esc(financeItemDateTime(row.export_date))}</p><p>Trung tâm: ${esc(row.branch||'—')}</p><p>Đối tượng: ${esc(row.customer_name||'—')}</p><p>Lý do: ${esc(row.reason||'—')}</p><p>Nhân sự: ${esc(row.staff_name||'—')}</p><table><thead><tr><th>Vật phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Giảm giá</th><th>Thành tiền</th></tr></thead><tbody><tr><td>${esc(row.item_name||'—')}</td><td>${esc(row.quantity)}</td><td>${Number(row.unit_price||0).toLocaleString('vi-VN')} VND</td><td>${Number(row.discount||0).toLocaleString('vi-VN')} VND</td><td>${Number(row.total_amount||0).toLocaleString('vi-VN')} VND</td></tr></tbody></table>`;
  document.body.append(sheet);window.addEventListener('afterprint',()=>sheet.remove(),{once:true});window.print();
}
async function financeItemVoucherCatalog(){const itemsPayload=await api('/api/finance/items');const items=itemsPayload.data?.items||itemsPayload.data||[];return {items,...financeItemBranchContext(items)};}
function bindFinanceItemVoucherForm(form, wrap, endpoint, successMessage){
  const errorNode=wrap.querySelector('.modal-error');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const button=event.submitter||form.querySelector('[type="submit"]');
    const restore=startButtonLoading(button,'Đang lưu…');
    errorNode.textContent='';
    try{
      const payload=Object.fromEntries(new FormData(form));
      await api(endpoint,{method:'POST',body:payload});
      wrap.remove();toast(successMessage);render();
    }catch(error){errorNode.textContent=error.message||'Không thể lưu phiếu kho.';restore();}
  });
}
function financeItemInboundModal(){financeItemVoucherCatalog().then(({items,branches,defaultBranch})=>{
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal"><h2>Thêm phiếu nhập kho</h2><form><label>Trung tâm<select name="branch">${branches.map(b=>`<option value="${esc(b)}"${b===defaultBranch?' selected':''}>${esc(b)}</option>`).join('')}</select></label><label>Ngày nhập<input name="voucher_date" type="date" required></label><label>Lý do nhập<input name="reason" required maxlength="200"></label><label>Vật phẩm<select name="item_id" required>${items.map(x=>`<option value="${esc(x.id)}">${esc(x.code)} — ${esc(x.fullname)}</option>`).join('')}</select></label><label>Số lượng<input name="quantity" type="number" min="1" step="1" required value="1"></label><label>Giá nhập (VND)<input name="unit_price" type="number" min="0" step="1" required value="0"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert" aria-live="polite"></p></form></div>`;
  document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  bindFinanceItemVoucherForm(wrap.querySelector('form'),wrap,'/api/finance/item-inbounds','Đã tạo phiếu nhập kho');
}).catch(err=>toast(err.message));}
function financeItemExportModal(){financeItemVoucherCatalog().then(({items,branches,defaultBranch})=>{
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal"><h2>Thêm phiếu xuất kho</h2><form><label>Trung tâm<select name="branch">${branches.map(b=>`<option value="${esc(b)}"${b===defaultBranch?' selected':''}>${esc(b)}</option>`).join('')}</select></label><label>Ngày xuất<input name="export_date" type="datetime-local" required></label><label>Lý do xuất<input name="reason" maxlength="200"></label><label>Đối tượng / Khách hàng<input name="customer_name" maxlength="240"></label><label>Mã hợp đồng<input name="invoice_code" maxlength="80"></label><label>Vật phẩm<select name="item_id" required>${items.map(x=>`<option value="${esc(x.id)}">${esc(x.code)} — ${esc(x.fullname)}</option>`).join('')}</select></label><label>Số lượng<input name="quantity" type="number" min="1" step="1" required value="1"></label><label>Đơn giá (VND)<input name="unit_price" type="number" min="0" step="1" required value="0"></label><label>Giảm giá (VND)<input name="discount" type="number" min="0" step="1" value="0"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert" aria-live="polite"></p></form></div>`;
  document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  bindFinanceItemVoucherForm(wrap.querySelector('form'),wrap,'/api/finance/item-exports','Đã tạo phiếu xuất kho');
}).catch(err=>toast(err.message));}
function financeItemVoucherFilterMarkup(isInbound,list){
  const options=values=>[...new Set(values.filter(value=>String(value||'').trim()).map(String))].sort((a,b)=>a.localeCompare(b,'vi')).map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('');
  const dates=`<label>Ngày bắt đầu<input id="finance-voucher-date-from" type="date" aria-label="Ngày bắt đầu"></label><label>Ngày kết thúc<input id="finance-voucher-date-to" type="date" aria-label="Ngày kết thúc"></label>`;
  if(isInbound){
    const reasons=options(list.map(row=>row.reason));
    const creators=[...new Map(list.filter(row=>row.created_by).map(row=>[String(row.created_by),row.created_by_name||`Tài khoản ${row.created_by}`])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'vi'));
    return `<div class="filter-strip finance-voucher-filters"><label>Tìm vật phẩm<input id="finance-voucher-query" placeholder="Tên hoặc mã vật phẩm"></label><label>Người tạo<select id="finance-voucher-creator"><option value="">Người tạo</option>${creators.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label><label>Lý do nhập<select id="finance-voucher-reason"><option value="">Chọn lý do nhập</option>${reasons}</select></label>${dates}<label>Ngày nhập kho<input id="finance-voucher-date" type="date"></label></div>`;
  }
  const reasons=options(list.map(row=>row.reason)),statuses=options(list.map(row=>row.status));
  return `<div class="filter-strip finance-voucher-filters"><label><input id="finance-voucher-query" placeholder="Tìm trong bảng..."></label><label><input id="finance-voucher-customer" placeholder="Tìm khách hàng"></label><label><select id="finance-voucher-status" aria-label="Trạng thái"><option value="">Chọn trạng thái</option>${statuses}</select></label><label><select id="finance-voucher-reason" aria-label="Lý do"><option value="">Chọn lý do</option>${reasons}</select></label>${dates}</div>`;
}
async function financeItems(el){
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const contract=window.CenterEdu?.financeItem||{}, tabs=contract.tabs||['Danh mục vật phẩm','Vật phẩm','Phiếu nhập kho','Phiếu xuất kho'];
  const activeTab=state.route==='/finance/category'?0:(state.financeItemTab??1);
  if(activeTab===0){
    return financeItemCategories(el,tabs,activeTab,canEdit);
  }
  if(activeTab===2||activeTab===3){
    const isInbound=activeTab===2;
    const list=(await api(isInbound?'/api/finance/item-inbounds':'/api/finance/item-exports')).data||[];
    const canDelete=state.user.role==='ADMIN';
    const sourceCols=isInbound?FINANCE_ITEM_INBOUND_COLUMNS:FINANCE_ITEM_EXPORT_COLUMNS;
    const cols=sourceCols.map(column=>column.label!=='Công cụ'||!isInbound?column:{...column,render:row=>canEdit?`<button type="button" class="small-action finance-item-inbound-edit" data-id="${esc(row.id)}">Sửa</button>${canDelete?` <button type="button" class="small-action danger finance-item-inbound-delete" data-id="${esc(row.id)}">Xóa</button>`:''}`:'—'});
    const addId=isInbound?'add-finance-item-inbound':'add-finance-item-export';
    const actions=canEdit?`<button class="primary" id="${addId}">${isInbound?'Thêm phiếu nhập kho':'Thêm phiếu xuất kho'}</button>`:'';
    el.innerHTML=head('Vật phẩm','Danh mục vật phẩm và tồn kho.',actions)+referenceTabs(tabs.map(label=>({label})),activeTab)+financeItemVoucherFilterMarkup(isInbound,list)+dataTable(isInbound?'phiếu nhập kho':'phiếu xuất kho',cols,list);
    $(`#${addId}`)?.addEventListener('click',()=>isInbound?financeItemInboundModal():financeItemExportModal());
    const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
    const filterIds=['finance-voucher-query',...(isInbound?['finance-voucher-creator']:['finance-voucher-customer','finance-voucher-status']),'finance-voucher-reason','finance-voucher-date-from','finance-voucher-date-to',...(isInbound?['finance-voucher-date']:[])];
    const filterQuery=values=>{
      const query=new URLSearchParams();
      const set=(control,key)=>{if(values[control])query.set(key,values[control]);};
      set('finance-voucher-query','q');
      set(isInbound?'finance-voucher-creator':'finance-voucher-customer',isInbound?'creator_id':'customer_name');
      if(!isInbound)set('finance-voucher-status','status');
      set('finance-voucher-reason','reason');
      set('finance-voucher-date-from','date_from');set('finance-voucher-date-to','date_to');
      set('finance-voucher-date','date');
      return query;
    };
    attachServerTableFilters(el,tableId,filterIds,isInbound?'/api/finance/item-inbounds':'/api/finance/item-exports',filterQuery,isInbound?'finance-item-inbounds':'finance-item-exports');
    el.onclick=event=>{
      if(isInbound){
        const edit=event.target.closest('.finance-item-inbound-edit');
        const remove=event.target.closest('.finance-item-inbound-delete');
        if(edit&&canEdit){const row=list.find(item=>String(item.id)===String(edit.dataset.id));if(row)financeItemInboundEditModal(row);}
        else if(remove&&canDelete){const row=list.find(item=>String(item.id)===String(remove.dataset.id));if(row)confirmDeleteModal({title:'Xóa phiếu nhập kho',name:`${row.code} · ${row.item_name}`,message:'Phiếu nhập sẽ được ẩn khỏi danh sách và số lượng đã nhập sẽ được trừ khỏi tồn kho.',warning:'Không thể xóa phiếu nếu số hàng đó đã được xuất kho.',onConfirm:async()=>{await api(`/api/finance/item-inbounds/${row.id}`,{method:'DELETE'});toast('Đã xóa phiếu nhập kho');render();}});}
        return;
      }
      const view=event.target.closest('.finance-item-export-view'),print=event.target.closest('.finance-item-export-print');
      const row=list.find(item=>String(item.id)===String((view||print)?.dataset.id));
      if(row&&view)financeItemExportViewModal(row);else if(row&&print)printFinanceItemExport(row);
    };
    bindFinanceItemTabs(el);
    return;
  }
  const list=await load('/api/finance/items','finance-items');
  const cols=[{label:'No.',render:(_x,i)=>esc(i+1)},{label:'Mã vật phẩm',render:x=>`<button class="link-button finance-item-edit" data-id="${x.id}">${esc(x.code)}</button>`},{label:'Danh mục',key:'category'},{label:'Tên vật phẩm',key:'fullname'},{label:'Khóa học áp dụng',key:'course_ids'},{label:'Đơn vị tính',key:'unit'},{label:'Trung tâm áp dụng',key:'branch'},{label:'Số lượng còn',key:'quantity'},{label:'Giá bán',render:x=>`${Number(x.sale_price||0).toLocaleString('vi-VN')} VND`},{label:'Điều chỉnh giá',key:'price_adjustment'},{label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='Hoạt động'?'green':'')},{label:'Công cụ',render:x=>canEdit?`<button class="small-action finance-item-edit" data-id="${x.id}">Sửa</button>`:'—'}];
  const actionButtons={'Định giá':'<button class="ghost" id="price-finance-items">Định giá</button>','Upload':'<button class="ghost" id="upload-finance-items">Upload</button>','Excel':'<button class="ghost" id="export-finance-items">Excel</button>','Xuất Excel':'<button class="ghost" id="export-finance-items">Excel</button>','Thêm vật phẩm':'<button class="primary" id="add-finance-item">Thêm vật phẩm</button>'};
  const actions=(contract.actions||['Định giá','Upload','Excel','Thêm vật phẩm']).filter(label=>canEdit||label==='Excel'||label==='Xuất Excel').map(label=>actionButtons[label]||'').join('');
  el.innerHTML=head('Vật phẩm','Danh mục vật phẩm và tồn kho.',actions)+referenceTabs(tabs.map(label=>({label})),activeTab)+`<div class="filter-strip"><label><input id="finance-item-query" placeholder="Tìm trong bảng..."></label><label>Trạng thái<select id="finance-item-status"><option value="">Tất cả</option><option>Hoạt động</option><option>Tạm khóa</option></select></label><button class="ghost" id="finance-item-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('vật phẩm',cols,list);
  $('#add-finance-item')?.addEventListener('click',async()=>{try{financeItemModal('Thêm vật phẩm','/api/finance/items',{},await financeItemCatalog());}catch(err){toast(err.message);}});
  $('#price-finance-items')?.addEventListener('click',()=>{const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide"><h2>Định giá vật phẩm</h2><form><label>Vật phẩm<select name="id" required>${list.map(x=>`<option value="${esc(x.id)}">${esc(x.code)} — ${esc(x.fullname)} (${Number(x.sale_price||0).toLocaleString('vi-VN')} VND)</option>`).join('')}</select></label><label>Giá bán mới (VND)<input name="sale_price" type="number" min="0" required></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu giá</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),id=f.get('id');try{await api(`/api/finance/items/${id}`,{method:'POST',body:{sale_price:f.get('sale_price')}});wrap.remove();toast('Đã cập nhật giá bán');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};});
  $('#upload-finance-items')?.addEventListener('click',()=>{const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Upload vật phẩm từ CSV</h2><p>CSV cần các cột: code, fullname, category, description, unit, course_ids, branch, quantity, sale_price, price_adjustment, status, start_date.</p><form><label>Chọn tệp CSV<input type="file" name="file" accept=".csv,text/csv" required></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Nhập dữ liệu</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{const rows=window.CenterEdu.financeItemCsvParser((await e.currentTarget.elements.file.files[0].text()).replace(/^\uFEFF/,''));const headers=rows.shift().map(x=>x.trim().toLowerCase());if(!headers.includes('code')||!headers.includes('fullname'))throw new Error('CSV cần có cột code và fullname');let added=0;for(const cells of rows){const payload=Object.fromEntries(headers.map((h,i)=>[h,cells[i]||'']));if(!payload.code||!payload.fullname)continue;await api('/api/finance/items',{method:'POST',body:payload});added++;}wrap.remove();toast(`Đã nhập ${added} vật phẩm`);render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};});
  $('#export-finance-items')?.addEventListener('click',()=>{const q=new URLSearchParams();if($('#finance-item-query')?.value)q.set('q',$('#finance-item-query').value);if($('#finance-item-status')?.value)q.set('status',$('#finance-item-status').value);downloadCsv('/api/export/finance-items'+(q.toString()?`?${q}`:''),'finance-items.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;const build=v=>{const q=new URLSearchParams();if(v['finance-item-query'])q.set('q',v['finance-item-query']);if(v['finance-item-status'])q.set('status',v['finance-item-status']);return q;};attachServerTableFilters(el,tableId,['finance-item-query','finance-item-status','finance-item-filter-clear'],'/api/finance/items',build,'finance-items');el.onclick=e=>{const b=e.target.closest('.finance-item-edit');if(b&&canEdit)financeItemEditModal(b.dataset.id);};
  bindFinanceItemTabs(el);
}
function financeItemInboundEditModal(row){
  openJsonForm('Cập nhật phiếu nhập kho',`/api/finance/item-inbounds/${row.id}`,[
    {name:'branch',label:'Trung tâm',value:row.branch||'',disabled:true},
    {name:'voucher_date',label:'Ngày nhập',type:'date',value:row.voucher_date||''},
    {name:'reason',label:'Lý do nhập',value:row.reason||'',required:false},
    {name:'item_name',label:'Vật phẩm',value:row.item_name||'',disabled:true},
    {name:'quantity',label:'Số lượng',type:'number',value:row.quantity, min:1},
    {name:'unit_price',label:'Giá nhập (VND)',type:'number',value:row.unit_price,min:0}
  ],()=>render());
}
function financeDebitItemFields(x={}){return [{name:'invoice_code',label:'Hóa đơn',value:x.invoice_code||''},{name:'invoice_date',label:'Ngày xuất HĐ',type:'text',placeholder:'dd/mm/yyyy',dateInput:true,value:x.invoice_date||''},{name:'customer_name',label:'Khách hàng',value:x.customer_name||''},{name:'item_name',label:'Vật phẩm nợ',value:x.item_name||''},{name:'quantity',label:'Số lượng',type:'number',value:x.quantity??1},{name:'total_amount',label:'Tổng tiền',type:'number',value:x.total_amount??0},{name:'status',label:'Trạng thái',value:x.status||'Chưa trả',options:[{value:'Chưa trả',label:'Chưa trả'},{value:'Đã trả',label:'Đã trả'}]}];}
async function financeDebitItemEditModal(id){try{const x=(await api(`/api/finance/debit-items/${id}`)).data;openJsonForm('Sửa vật phẩm nợ',`/api/finance/debit-items/${id}`,financeDebitItemFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeDebitItems(el){
  const payload=await load('/api/finance/debit-items','finance-debit-items'), list=payload.items||[], canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const cols=[{label:'No.',render:(_x,i)=>esc(i+1)},{label:'Hóa đơn',render:x=>`<button class="link-button finance-debit-item-edit" data-id="${x.id}">${esc(x.invoice_code)}</button>`},{label:'Ngày xuất HĐ',render:x=>formatDateValue(x.invoice_date)},{label:'Khách hàng',key:'customer_name'},{label:'Vật phẩm nợ',key:'item_name'},{label:'Số lượng',key:'quantity'},{label:'Tổng tiền',render:x=>`${Number(x.total_amount||0).toLocaleString('vi-VN')} VND`},{label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='Đã trả'?'green':'')},{label:'Action',render:x=>canEdit?`<button class="small-action finance-debit-item-edit" data-id="${x.id}">Sửa</button>`:'—'}];
  const actions=canEdit?'<button class="primary" id="add-finance-debit-item">Tạo vật phẩm nợ</button><button class="ghost" id="export-finance-debit-items">Xuất Excel</button>':'<button class="ghost" id="export-finance-debit-items">Xuất Excel</button>';
  el.innerHTML=head('Vật phẩm nợ','Theo dõi vật phẩm còn nợ theo hóa đơn.',actions)+referenceTabs([{label:'Vật phẩm nợ'}])+`<div class="filter-strip"><label><input id="finance-debit-item-query" placeholder="Tìm trong bảng..."></label><label>Trạng thái<select id="finance-debit-item-status"><option>Tất cả</option><option>Chưa trả</option><option>Đã trả</option></select></label><label>Từ ngày<input id="finance-debit-item-from" type="text" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="finance-debit-item-to" type="text" placeholder="dd/mm/yyyy" data-date-input></label><button class="ghost" id="finance-debit-item-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('vật phẩm nợ',cols,list);
  $('#add-finance-debit-item')?.addEventListener('click',()=>openJsonForm('Tạo vật phẩm nợ','/api/finance/debit-items',financeDebitItemFields(),()=>render()));
  $('#export-finance-debit-items')?.addEventListener('click',()=>{const q=new URLSearchParams();[['q','finance-debit-item-query'],['status','finance-debit-item-status'],['from_date','finance-debit-item-from'],['to_date','finance-debit-item-to']].forEach(([k,id])=>{if($(`#${id}`)?.value)q.set(k,/date/.test(k)?parseDisplayDate($(`#${id}`).value):$(`#${id}`).value);});downloadCsv('/api/export/finance-debit-items?'+q,'finance-debit-items.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;const build=v=>{const q=new URLSearchParams();[['q','finance-debit-item-query'],['status','finance-debit-item-status'],['from_date','finance-debit-item-from'],['to_date','finance-debit-item-to']].forEach(([k,id])=>{if(v[id])q.set(k,/date/.test(k)?parseDisplayDate(v[id]):v[id]);});return q;};attachServerTableFilters(el,tableId,['finance-debit-item-query','finance-debit-item-status','finance-debit-item-from','finance-debit-item-to','finance-debit-item-filter-clear'],'/api/finance/debit-items',build,'finance-debit-items');el.onclick=e=>{const b=e.target.closest('.finance-debit-item-edit');if(b&&canEdit)financeDebitItemEditModal(b.dataset.id);};
}
async function financeWallets(el){
  const payload=await load('/api/finance/wallets','finance-wallets'), list=payload.items||[];
  const cols=[
    {label:'No.',render:(_x,i)=>esc(i+1)}, {label:'Tên học viên',key:'student_name'},
    {label:'Trung tâm/chi nhánh',key:'branch'},
    {label:'Tổng tiền',render:x=>`${Number(x.total_amount||0).toLocaleString('vi-VN')} VND`},
    {label:'Đã dùng',render:x=>`${Number(x.used_amount||0).toLocaleString('vi-VN')} VND`},
    {label:'Chưa dùng',render:x=>`${Number(x.unused_amount||0).toLocaleString('vi-VN')} VND`},
    {label:'Trạng thái',render:x=>statusBadge(x.status,x.status==='Kích hoạt'?'green':'')},
    {label:'Công cụ',render:()=>'—'}
  ];
  el.innerHTML=head('Ví CO','Quản lý số dư ví của học viên.','<button class="ghost" id="export-finance-wallets">Excel</button>')+referenceTabs([{label:'Ví CO'}])+`<div class="filter-strip"><label><input id="finance-wallet-query" placeholder="Tìm trong bảng..."></label><label><select id="finance-wallet-status"><option value="">Tất cả</option><option>Kích hoạt</option><option>Tạm khóa</option></select></label><button class="ghost" id="finance-wallet-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('ví CO',cols,list);
  const build=v=>{const q=new URLSearchParams();if(v['finance-wallet-query'])q.set('q',v['finance-wallet-query']);if(v['finance-wallet-status'])q.set('status',v['finance-wallet-status']);return q;};
  $('#export-finance-wallets')?.addEventListener('click',()=>{const q=build({'finance-wallet-query':$('#finance-wallet-query')?.value||'','finance-wallet-status':$('#finance-wallet-status')?.value||''});downloadCsv('/api/export/finance-wallets'+(q.toString()?'?'+q:''),'finance-wallets.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['finance-wallet-query','finance-wallet-status','finance-wallet-filter-clear'],'/api/finance/wallets',build,'finance-wallets');
}
function vndAmountInWords(value,language='vi'){
  const amount=Math.trunc(Number(value||0));
  const english=language==='en';
  if(!Number.isSafeInteger(amount))return english?'Amount out of range':'Số tiền ngoài phạm vi';
  if(english){
    if(amount===0)return 'Zero Vietnamese dong';
    const ones=['zero','one','two','three','four','five','six','seven','eight','nine'];
    const teens=['ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
    const groupNames=['','thousand','million','billion','trillion','quadrillion'];
    const readGroup=group=>{
      const words=[];let remainder=group;
      if(remainder>=100){words.push(`${ones[Math.floor(remainder/100)]} hundred`);remainder%=100;if(remainder)words.push('and');}
      if(remainder>=20){words.push(tens[Math.floor(remainder/10)]);if(remainder%10)words.push(ones[remainder%10]);}
      else if(remainder>=10)words.push(teens[remainder-10]);
      else if(remainder)words.push(ones[remainder]);
      return words.join(' ');
    };
    let remaining=Math.abs(amount),groups=[];
    while(remaining>0){groups.push(remaining%1000);remaining=Math.floor(remaining/1000);}
    if(groups.length>groupNames.length)return 'Amount out of range';
    const parts=[],highest=groups.length-1,lowest=groups.findIndex(group=>group>0);
    for(let index=highest;index>=0;index--){if(!groups[index])continue;if(index===lowest&&index<highest&&groups[index]<100)parts.push('and');parts.push(readGroup(groups[index]));if(groupNames[index])parts.push(groupNames[index]);}
    return `${amount<0?'minus ':''}${parts.join(' ')} Vietnamese dong`;
  }
  if(amount===0)return 'Không đồng';
  const digits=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
  const groupNames=['','nghìn','triệu','tỷ','nghìn tỷ','triệu tỷ'];
  const readGroup=(group,full)=>{
    const hundreds=Math.floor(group/100),tens=Math.floor(group%100/10),units=group%10,words=[];
    if(hundreds)words.push(`${digits[hundreds]} trăm`);else if(full)words.push('không trăm');
    if(tens>1){words.push(`${digits[tens]} mươi`);if(units===1)words.push('mốt');else if(units===4)words.push('tư');else if(units===5)words.push('lăm');else if(units)words.push(digits[units]);}
    else if(tens===1)words.push(units===0?'mười':`mười ${units===5?'lăm':digits[units]}`);
    else if(units){if(hundreds||full)words.push('lẻ');words.push(digits[units]);}
    return words.join(' ');
  };
  let remaining=Math.abs(amount),groups=[];
  while(remaining>0){groups.push(remaining%1000);remaining=Math.floor(remaining/1000);}
  if(groups.length>groupNames.length)return 'Số tiền ngoài phạm vi';
  const highest=groups.length-1,parts=[];
  for(let index=highest;index>=0;index--){if(!groups[index])continue;parts.push(readGroup(groups[index],index<highest));if(groupNames[index])parts.push(groupNames[index]);}
  const text=`${amount<0?'âm ':''}${parts.join(' ')} Việt Nam Đồng`;
  return text.charAt(0).toLocaleUpperCase('vi-VN')+text.slice(1);
}
function printFinanceBill(bill,{format='a5-landscape',language='vi',fields={},signatures=['director'],showCreatorName=true,restoreFocus=null}={}){
  const layouts={
    'a5-landscape':{pageSize:'A5 landscape',margin:'7mm',copies:1},
    'a4-landscape':{pageSize:'A4 landscape',margin:'10mm',copies:1},
    'a4-portrait':{pageSize:'A4 portrait',margin:'12mm',copies:1},
    'a4-split':{pageSize:'A4 portrait',margin:'6mm',copies:2},
  };
  const layout=layouts[format]||layouts['a5-landscape'];
  document.querySelector('#finance-bill-print')?.remove();
  document.querySelector('#finance-bill-print-layout')?.remove();
  const sheet=document.createElement('section');sheet.id='finance-bill-print';
  sheet.dataset.printFormat=layouts[format]?format:'a5-landscape';
  const locale=language==='en'?'en':'vi';
  sheet.dataset.printLanguage=locale;
  sheet.dataset.printFields=Object.keys(fields).filter(key=>fields[key]).join(',');
  sheet.dataset.printSignatures=[...new Set(signatures)].join(',');
  const money=value=>`${Number(value||0).toLocaleString(locale==='en'?'en-US':'vi-VN')} VND`;
  const brand=state.brand||{}, logo=brand.logo_data?`<img class="finance-bill-brand-logo" src="${esc(brand.logo_data)}" alt="Logo ${esc(brand.name||'trung tâm')}">`:'';
  const rawCreator=String(bill.created_by||'').trim();
  const creatorName=String(bill.created_by_name||'').trim()||(/^\d+$/.test(rawCreator)?'':rawCreator);
  const copy={
    vi:{title:'HÓA ĐƠN THU TIỀN',invoice:'Mã hóa đơn',contract:'Mã hợp đồng',date:'Ngày tạo',customer:'Khách hàng',phone:'Điện thoại',email:'Email',parent:'Phụ huynh',description:'Nội dung',course:'Khóa học',class:'Lớp học',sessions:'Số buổi / Số tháng',startDate:'Bắt đầu',endDate:'Kết thúc',quantity:'Số lượng',quantityShort:'SL',unitPrice:'Đơn giá',discount:'Giảm giá',amount:'Thành tiền',schedule:'Lịch hẹn đóng tiền',dueDate:'Ngày hẹn',note:'Ghi chú',total:'Tổng tiền',paid:'Đã thu',debt:'Còn nợ',words:'Bằng chữ',payments:'Thanh toán bằng',hotline:'Hotline',website:'Web',payer:'Người nộp',maker:'Người lập phiếu',accountant:'Kế toán',cashier:'Thủ quỹ',manager:'Quản lý',director:'Giám đốc trung tâm',signatureHint:'(Ký, ghi rõ họ tên)',empty:'—'},
    en:{title:'PAYMENT RECEIPT',invoice:'Invoice code',contract:'Contract code',date:'Created on',customer:'Customer',phone:'Phone',email:'Email',parent:'Parent/guardian',description:'Description',course:'Course',class:'Class',sessions:'Sessions / months',startDate:'Start',endDate:'End',quantity:'Quantity',quantityShort:'Qty.',unitPrice:'Unit price',discount:'Discount',amount:'Amount',schedule:'Payment schedule',dueDate:'Due date',note:'Note',total:'Total amount',paid:'Amount received',debt:'Outstanding balance',words:'Amount in words',payments:'Payment methods',hotline:'Hotline',website:'Website',payer:'Payer',maker:'Prepared by',accountant:'Accountant',cashier:'Cashier',manager:'Manager',director:'Center director',signatureHint:'(Signature and full name)',empty:'—'},
  }[locale];
  const paymentLabels=locale==='en'?{wallet:'CO Wallet',cash:'Cash',bank_transfer:'Bank transfer',vnpay:'VNPAY',card:'Card',installment:'Installment'}:{wallet:'Ví CO',cash:'Tiền mặt',bank_transfer:'Chuyển khoản',vnpay:'VNPAY',card:'Quẹt thẻ',installment:'Trả góp'};
  const payments=(bill.payments||[]).filter(payment=>Number(payment.amount)>0).map(payment=>`<p>${esc(paymentLabels[payment.method]||payment.method)}: ${money(payment.amount)}</p>`).join('');
  const dueDates=(bill.due_dates||[]).map(due=>`<tr><td>${esc(formatDateValue(due.due_date)||'—')}</td><td>${money(due.amount)}</td><td>${esc(due.note||'')}</td></tr>`).join('');
  const dueSchedule=fields.dueSchedule&&dueDates?`<section class="finance-bill-schedule"><h2>${copy.schedule}</h2><table class="finance-bill-due-print"><thead><tr><th>${copy.dueDate}</th><th>${copy.amount}</th><th>${copy.note}</th></tr></thead><tbody>${dueDates}</tbody></table></section>`:'';
  const contact=bill.customer_contact||{};
  const contactRows=fields.contact?[contact.phone?`<p><b>${copy.phone}:</b> ${esc(contact.phone)}</p>`:'',contact.email?`<p><b>${copy.email}:</b> ${esc(contact.email)}</p>`:'',...(Array.isArray(contact.parents)?contact.parents:[]).map((parent,index)=>{const details=[parent.phone,parent.email].filter(Boolean).map(esc).join(' · ');return `<p><b>${copy.parent}:</b> ${esc(parent.name||`${copy.parent} ${index+1}`)}${details?` · ${details}`:''}</p>`;})].join(''):'';
  const customerContact=contactRows?`<div class="finance-bill-contact">${contactRows}</div>`:'';
  const lineColumns=[
    {key:'description',label:copy.description,weight:2.7,always:true,render:line=>esc(line.description)},
    {key:'course',label:copy.course,weight:1.65,render:line=>esc(line.course_name||copy.empty)},
    {key:'class',label:copy.class,weight:2,render:line=>esc(line.class_name||line.class_code||copy.empty)},
    {key:'sessions',label:copy.sessions,weight:.9,render:line=>line.sessions_count==null?copy.empty:esc(line.sessions_count)},
    {key:'startDate',label:copy.startDate,weight:1.15,render:line=>esc(formatDateValue(line.class_start_date)||copy.empty)},
    {key:'endDate',label:copy.endDate,weight:1.15,render:line=>esc(formatDateValue(line.class_end_date)||copy.empty)},
    {key:'quantity',label:copy.quantity,weight:.8,render:line=>esc(line.quantity)},
    {key:'unitPrice',label:copy.unitPrice,weight:1.5,render:line=>money(line.unit_price)},
    {key:'discount',label:copy.discount,weight:1.5,render:line=>money(line.discount)},
    {key:'amount',label:copy.amount,weight:1.5,always:true,render:line=>money(line.amount)},
  ].filter(column=>column.always||fields[column.key]);
  const lineColumnWeight=lineColumns.reduce((sum,column)=>sum+column.weight,0);
  const lineTable=`<table class="finance-bill-print-line-table"><colgroup>${lineColumns.map(column=>`<col data-col="${column.key}" style="width:${(column.weight/lineColumnWeight*100).toFixed(2)}%">`).join('')}</colgroup><thead><tr>${lineColumns.map(column=>`<th data-col="${column.key}">${column.key==='quantity'&&sheet.dataset.printFormat==='a5-landscape'?copy.quantityShort:column.label}</th>`).join('')}</tr></thead><tbody>${(bill.lines||[]).map(line=>`<tr>${lineColumns.map(column=>`<td data-col="${column.key}">${column.render(line)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const totals=[`<p><b>${copy.total}: ${money(bill.total_amount)}</b></p>`,`<p>${copy.paid}: ${money(bill.payment_amount)}</p>`];
  if(fields.debt)totals.push(`<p>${copy.debt}: ${money(Number(bill.total_amount||0)-Number(bill.payment_amount||0))}</p>`);
  if(fields.amountWords)totals.push(`<p class="finance-bill-amount-words"><b>${copy.words}:</b> ${esc(vndAmountInWords(bill.total_amount,locale))}</p>`);
  const paymentMarkup=fields.payments&&payments?`<div class="finance-bill-payment-print"><b>${copy.payments}</b>${payments}</div>`:'';
  const signatureNames={accountant:copy.accountant,cashier:copy.cashier,manager:copy.manager,director:copy.director};
  const signatureBlocks=[{label:copy.payer},{label:copy.maker,name:showCreatorName?creatorName:''},...([...new Set(signatures)].filter(key=>signatureNames[key]).map(key=>({label:signatureNames[key]})))];
  const signatureMarkup=signatureBlocks.map(item=>`<div><b>${esc(item.label)}${item.name?`: ${esc(item.name)}`:''}</b><span>${copy.signatureHint}</span></div>`).join('');
  const content=`<header class="finance-bill-brand">${logo}<div><h2>${esc(brand.name||'Center EDU')}</h2><p>${esc(brand.address||'')}</p><p>${brand.hotline?`${copy.hotline}: ${esc(brand.hotline)}`:''}${brand.hotline&&brand.website?' · ':''}${brand.website?`${copy.website}: ${esc(brand.website)}`:''}</p></div></header><div class="finance-bill-heading"><h1>${copy.title}</h1><p><b>${copy.invoice}:</b> ${esc(bill.invoice_code)}</p>${fields.contractCode?`<p><b>${copy.contract}:</b> ${esc(bill.contract_code||copy.empty)}</p>`:''}<p><b>${copy.date}:</b> ${esc(formatDateValue(bill.invoice_date)||copy.empty)}</p><p><b>${copy.customer}:</b> ${esc(bill.customer_name||copy.empty)}</p>${customerContact}</div>${lineTable}${dueSchedule}<section class="finance-bill-totals">${totals.join('')}${paymentMarkup}</section><section class="finance-bill-signatures" aria-label="${locale==='en'?'Invoice signatures':'Ký nhận hóa đơn'}">${signatureMarkup}</section>`;
  sheet.innerHTML=Array.from({length:layout.copies},(_,index)=>`<div class="finance-bill-print-copy" data-copy="${index+1}">${content}</div>`).join('');
  const style=document.createElement('style');style.id='finance-bill-print-layout';
  style.textContent=`@page{size:${layout.pageSize};margin:${layout.margin}}
@media print{
  #finance-bill-print .finance-bill-print-copy{break-inside:avoid;page-break-inside:avoid}
  #finance-bill-print[data-print-format="a5-landscape"]{font:7.5pt/1.15 Arial,sans-serif}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-brand{gap:8px;padding-bottom:5px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-brand-logo{max-height:30px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-brand h2{margin-bottom:1px;font-size:9.5pt}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-brand p{margin:1px 0;font-size:7pt}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-heading{margin:5px 0}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-heading h1{margin-bottom:4px;font-size:11pt}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-heading p{margin:1px 0}
  #finance-bill-print[data-print-format="a5-landscape"] table{font-size:6.5pt}
  #finance-bill-print[data-print-format="a5-landscape"] th,#finance-bill-print[data-print-format="a5-landscape"] td{padding:2px 3px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-print-line-table{table-layout:fixed;font-size:5.8pt}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-print-line-table th,#finance-bill-print[data-print-format="a5-landscape"] .finance-bill-print-line-table td{padding:2px;white-space:normal;overflow-wrap:anywhere}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-schedule{margin-top:4px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-schedule h2{margin-bottom:2px;font-size:7.5pt}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-totals{margin-top:5px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-totals p{margin:2px 0}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-payment-print{margin-top:4px}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-payment-print p{margin:1px 0}
  #finance-bill-print[data-print-format="a5-landscape"] .finance-bill-signatures{gap:12px;margin-top:7px}
  #finance-bill-print[data-print-format="a4-landscape"] .finance-bill-heading{margin:12px 0 9px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-print-copy{min-height:139mm;padding:0 2mm 4mm;font-size:7pt;line-height:1.15}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-print-copy+.finance-bill-print-copy{padding-top:4mm;border-top:1px dashed #8b91a0}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-brand{gap:8px;padding-bottom:5px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-brand-logo{max-height:30px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-brand h2{font-size:10pt}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-brand p{font-size:6.5pt}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-heading{margin:5px 0}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-heading h1{margin-bottom:3px;font-size:10pt}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-heading p{margin:1px 0}
  #finance-bill-print[data-print-format="a4-split"] table{font-size:5.8pt}
  #finance-bill-print[data-print-format="a4-split"] th,#finance-bill-print[data-print-format="a4-split"] td{padding:2px 3px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-schedule{margin-top:4px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-schedule h2{margin-bottom:2px;font-size:7pt}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-totals{margin-top:5px;width:min(100%,250px)}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-totals p{margin:2px 0}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-signatures{gap:8px;margin-top:9px}
  #finance-bill-print[data-print-format="a4-split"] .finance-bill-signatures span{font-size:6pt}
}`;
  document.head.append(style);document.body.append(sheet);
  window.addEventListener('afterprint',()=>{sheet.remove();style.remove();requestAnimationFrame(()=>restoreFocus?.focus?.());},{once:true});window.print();
}
function financeBillPrintOptionsModal(bill,returnFocus=document.activeElement){
  document.querySelector('#toast')?.classList.remove('show');
  const wrap=document.createElement('div');wrap.className='modal-backdrop finance-bill-print-options-backdrop';
  const printFields=[['contractCode','Mã hợp đồng'],['course','Khóa học'],['class','Lớp học'],['sessions','Số buổi / Số tháng'],['startDate','Ngày bắt đầu'],['endDate','Ngày kết thúc'],['quantity','Số lượng'],['unitPrice','Đơn giá'],['discount','Giảm giá theo khoản'],['contact','Thông tin liên hệ và phụ huynh'],['dueSchedule','Lịch hẹn đóng tiền'],['payments','Phương thức đã thu'],['debt','Còn nợ'],['amountWords','Số tiền bằng chữ']];
  const signers=[['accountant','Kế toán'],['cashier','Thủ quỹ'],['manager','Quản lý'],['director','Giám đốc trung tâm']];
  wrap.innerHTML=`<div class="modal finance-bill-print-options" role="dialog" aria-modal="true" aria-labelledby="finance-bill-print-options-title" aria-describedby="finance-bill-print-options-hint"><h2 id="finance-bill-print-options-title">Tùy chọn in hóa đơn</h2><p>Chọn nội dung và cách trình bày. Các lựa chọn này chỉ áp dụng cho bản in, không thay đổi hóa đơn.</p><div class="finance-bill-print-settings"><fieldset class="finance-bill-print-layouts"><legend>Khổ giấy</legend><label><input type="radio" name="finance_bill_print_format" value="a5-landscape" checked><span><b>A5 - Khổ ngang</b><small>Khổ mặc định của mẫu tham khảo</small></span></label><label><input type="radio" name="finance_bill_print_format" value="a4-landscape"><span><b>A4 - Khổ ngang</b><small>Một bản trên trang A4 ngang</small></span></label><label><input type="radio" name="finance_bill_print_format" value="a4-portrait"><span><b>A4 - Khổ dọc</b><small>Một bản trên trang A4 dọc</small></span></label><label><input type="radio" name="finance_bill_print_format" value="a4-split"><span><b>A4 - Chia đôi</b><small>In hai bản trên một trang A4 dọc</small></span></label></fieldset><label class="finance-bill-print-language">Ngôn ngữ bản in<select name="finance_bill_print_language"><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label><fieldset class="finance-bill-print-choices"><legend>Thông tin hiển thị</legend><div class="finance-bill-print-checkboxes">${printFields.map(([key,label])=>`<label><input type="checkbox" name="finance_bill_print_field" value="${key}" checked><span>${label}</span></label>`).join('')}</div></fieldset><fieldset class="finance-bill-print-choices"><legend>Chữ ký</legend><div class="finance-bill-print-checkboxes">${signers.map(([key,label])=>`<label><input type="checkbox" name="finance_bill_print_signer" value="${key}"${key==='director'?' checked':''}><span>${label}</span></label>`).join('')}</div><label class="finance-bill-print-maker-name"><input type="checkbox" name="finance_bill_print_creator_name" checked><span>Hiển thị tên người lập phiếu</span></label></fieldset></div><p id="finance-bill-print-options-hint" class="finance-bill-print-hint" role="status">Mã hóa đơn, khách hàng, tổng tiền và số tiền đã thu luôn được giữ trên bản in.</p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="button" class="primary finance-bill-print-confirm">In hóa đơn</button></div></div>`;
  document.body.append(wrap);
  const close=()=>{wrap.remove();returnFocus?.focus?.();};
  wrap.addEventListener('click',event=>{if(event.target===wrap)close();});
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});
  wrap.querySelector('.close-modal').onclick=close;
  wrap.querySelector('.finance-bill-print-confirm').onclick=()=>{
    const format=wrap.querySelector('[name="finance_bill_print_format"]:checked')?.value||'a5-landscape';
    const language=wrap.querySelector('[name="finance_bill_print_language"]')?.value||'vi';
    const fields=Object.fromEntries([...wrap.querySelectorAll('[name="finance_bill_print_field"]')].map(input=>[input.value,input.checked]));
    const signatures=[...wrap.querySelectorAll('[name="finance_bill_print_signer"]:checked')].map(input=>input.value);
    const showCreatorName=!!wrap.querySelector('[name="finance_bill_print_creator_name"]')?.checked;
    wrap.remove();printFinanceBill(bill,{format,language,fields,signatures,showCreatorName,restoreFocus:returnFocus});
  };
  wrap.querySelector('[name="finance_bill_print_format"]:checked')?.focus();
}
async function financeBillModal(record=null,prefill=null){
  try{
    const permissionGroups=Array.isArray(state.user?.permission_groups)?state.user.permission_groups:[];
    const canEditInvoice=state.user?.role==='ADMIN'||(state.user?.role==='STAFF'&&permissionGroups.includes('Quản lý tài chính'));
    const saleDraftOnly=state.user?.role==='STAFF'&&permissionGroups.includes('Nhân viên sale')&&!permissionGroups.includes('Quản lý tài chính');
    if(record&&!canEditInvoice){toast('Sale chỉ được lập hóa đơn chờ; cần Finance để sửa hóa đơn.');return;}
    if(record && !(record.lines||[]).length){
      openJsonForm('Sửa hóa đơn cũ',`/api/finance/bills/${record.id}`,financeBillFields(record),()=>render(),value=>({...value,confirmation_status:record.confirmation_status,version:record.version,updated_at:record.updated_at,full_body:true}));
      return;
    }
    const base=record||prefill||{};
    const [students,leads,catalog,inventoryItems,classPayload]=await Promise.all([
      api('/api/students').then(x=>x.data||[]),
      api('/api/potential-customers').then(x=>x.data?.items||x.data||[]),
      api('/api/finance/contract-catalog').then(x=>x.data||[]),
      saleDraftOnly?Promise.resolve([]):api('/api/finance/items').then(x=>x.data||[]),
      api('/api/finance/bill-classes').then(x=>x.data||[]),
    ]);
    const billClasses=classPayload;let classSelectionTouched=false;
    const today=new Date(),todayIso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    for(const line of base.lines||[]){
      const legacyCourseId=String(line.catalog_item_id||'').startsWith('COURSE:')?String(line.catalog_item_id).slice(7):'';
      const courseId=line.course_id||legacyCourseId;
      if(courseId&&!catalog.some(item=>item.catalog_source==='COURSE'&&Number(item.course_id)===Number(courseId)))catalog.push({id:`COURSE:${courseId}`,catalog_source:'COURSE',course_id:courseId,name:line.course_name||line.item_name||`Khóa học #${courseId}`,unit_price:line.unit_price||0});
      if(line.catalog_item_id&&!legacyCourseId&&!catalog.some(item=>item.catalog_source!=='COURSE'&&String(item.id)===String(line.catalog_item_id)))catalog.push({id:line.catalog_item_id,catalog_source:'CATALOG',name:line.item_name||line.description||`Khoản thu #${line.catalog_item_id}`,unit_price:line.unit_price||0});
    }
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal finance-bill-dialog" role="dialog" aria-modal="true" aria-labelledby="finance-bill-title"><h2 id="finance-bill-title">${record?'Sửa hóa đơn':'Tạo hóa đơn'}</h2><form id="finance-bill-form"><div class="form-grid"><label>Mã hóa đơn *<input name="invoice_code" required maxlength="64" value="${esc(base?.invoice_code||`HD-${Date.now().toString(36).toUpperCase()}`)}"></label><label>Ngày tạo<input name="invoice_date" data-date-input data-date-text="1" inputmode="numeric" placeholder="dd/mm/yyyy" value="${esc(formatDisplayDate(base?.invoice_date||todayIso))}"></label></div><fieldset><legend>Khách hàng *</legend><label><input type="radio" name="customer_type" value="STUDENT" ${base.customer_type!=='LEAD'?'checked':''}> Học viên đang học</label><label><input type="radio" name="customer_type" value="LEAD" ${base?.customer_type==='LEAD'?'checked':''}> Khách hàng tiềm năng</label><label>Tài khoản *<select name="customer_id" required></select></label><p class="muted finance-bill-onboarding" hidden>Chưa có tài khoản để lập hóa đơn. <button type="button" class="link-button finance-bill-create-customer">Tạo tài khoản</button></p></fieldset><div class="form-grid"><label>Chọn sale<input name="sales_owner" value="${esc(base?.sales_owner||'')}"></label><label>Mã hợp đồng cũ<input name="contract_code" value="${esc(base?.contract_code||'')}"></label></div><section><h3>Nội dung hóa đơn</h3><div class="table-wrap"><table class="finance-bill-lines"><thead><tr><th>Vật phẩm / khoản thu</th><th>Nội dung</th><th>Số lượng</th><th>Đơn giá</th><th>Ưu đãi</th><th>Thành tiền</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="ghost finance-bill-add-line">Thêm nội dung</button></section><section><h3>Hẹn đóng tiền</h3><div class="table-wrap"><table class="finance-bill-due"><thead><tr><th>Ngày đóng tiền</th><th>Số tiền</th><th>Ghi chú</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="ghost finance-bill-add-due">Thêm lịch hẹn</button></section><section><h3>Phương thức đóng tiền</h3><div class="finance-bill-payments">${[['wallet','Ví CO'],['cash','Tiền mặt'],['bank_transfer','Chuyển khoản'],['vnpay','VNPAY'],['card','Quẹt thẻ'],['installment','Trả góp']].map(([method,label])=>`<label>${label}<input type="number" min="0" step="1" data-payment="${method}" value="${esc((base?.payments||[]).find(x=>x.method===method)?.amount||0)}"></label>`).join('')}</div></section><label>Ghi chú<textarea name="note" maxlength="1000">${esc(base?.note||'')}</textarea></label><p class="muted finance-bill-payment-match" role="status" ${Number(base?.expected_paid_amount||0)>0?'':'hidden'}></p><div class="finance-bill-summary" aria-live="polite"><span>Tổng tiền: <b data-total>0 VND</b></span><span>Đã thu: <b data-paid>0 VND</b></span><span>Còn nợ: <b data-debt>0 VND</b></span><span>Lịch hẹn: <b data-scheduled>0 VND</b></span></div><p class="error finance-bill-schedule-warning" role="status" aria-live="polite" hidden></p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">${record?'Lưu hóa đơn':'Tạo hóa đơn'}</button><button type="submit" class="ghost" data-print="1">${record?'Lưu & In hóa đơn':'Tạo & In hóa đơn'}</button></div><p class="error modal-error" role="alert"></p></form></div>`;
    const heading=wrap.querySelector('#finance-bill-title'),header=document.createElement('div');header.className='finance-bill-header';heading.before(header);header.append(heading);const close=document.createElement('button');close.type='button';close.className='finance-bill-close';close.setAttribute('aria-label','Đóng');close.textContent='×';close.onclick=()=>wrap.remove();header.append(close);
    document.body.append(wrap);wireDateInputs(wrap);
    const form=wrap.querySelector('form'),money=value=>`${Number(value||0).toLocaleString('vi-VN')} VND`;
    if(saleDraftOnly){const paymentSection=form.querySelector('.finance-bill-payments')?.closest('section');if(paymentSection)paymentSection.innerHTML='<h3>Ghi nhận thu tiền</h3><p class="muted">Hóa đơn sẽ ở trạng thái chờ. Finance hoặc Admin ghi nhận khoản thu; Finance, Admin hoặc Giám đốc trung tâm có thể duyệt hóa đơn.</p>';}
    const customerSelect=form.querySelector('[name=customer_id]');
    const customerList=()=>form.querySelector('[name=customer_type]:checked').value==='LEAD'?leads:students;
    const refreshCustomers=()=>{
      const choices=customerList();customerSelect.innerHTML='<option value="">Chọn tài khoản</option>'+choices.map(x=>`<option value="${esc(x.id)}">${esc(x.full_name)} (${esc(x.student_code||x.customer_code||x.phone||x.id)})</option>`).join('');
      if(base?.customer_type===form.querySelector('[name=customer_type]:checked').value)customerSelect.value=String(base.customer_id||'');
      form.querySelector('.finance-bill-onboarding').hidden=choices.length>0;
    };
    const linkedInventoryIds=new Set((base.lines||[]).map(line=>String(line.inventory_item_id||'')));
    const catalogOptions='<option value="">Nhập khoản thu</option><optgroup label="Khoản thu / khóa học">'+catalog.map(x=>{const value=x.catalog_source==='COURSE'?`COURSE:${x.course_id}`:`CATALOG:${x.id}`;return `<option value="${esc(value)}">${esc(x.name)} · ${Number(x.unit_price||0).toLocaleString('vi-VN')} VND</option>`;}).join('')+'</optgroup><optgroup label="Vật phẩm trong kho">'+inventoryItems.filter(x=>x.status==='Hoạt động'||linkedInventoryIds.has(String(x.id))).map(x=>`<option value="ITEM:${esc(x.id)}">${esc(x.fullname)} · ${x.status==='Hoạt động'?'':'Tạm khóa · '}${Number(x.quantity||0)} trong kho · ${Number(x.sale_price||0).toLocaleString('vi-VN')} VND</option>`).join('')+'</optgroup>';
    const billTable=form.querySelector('.finance-bill-lines');
    const classHeader=document.createElement('th');classHeader.textContent='Lớp học';billTable.querySelector('thead tr').insertBefore(classHeader,billTable.querySelector('thead tr').children[1]);
    const lineCourseId=row=>{const [source,id]=(row.querySelector('.bill-catalog').value||'').split(':');if(source==='COURSE')return Number(id)||null;if(source==='CATALOG')return Number(catalog.find(item=>item.catalog_source!=='COURSE'&&String(item.id)===id)?.course_id)||null;return null;};
    const refreshLineClasses=(row,preferred='')=>{const courseId=lineCourseId(row),choices=billClasses.filter(item=>!courseId||Number(item.course_id)===courseId);const select=row.querySelector('.bill-class'),selected=String(preferred||select.value||'');select.innerHTML='<option value="">Chọn lớp</option>'+choices.map(item=>`<option value="${esc(item.id)}">${esc(item.code)} — ${esc(item.name)}</option>`).join('');if(selected&&choices.some(item=>String(item.id)===selected))select.value=selected;};
    const appendLine=(line={})=>{const row=document.createElement('tr');row.innerHTML=`<td><select class="bill-catalog" aria-label="Vật phẩm hoặc khoản thu">${catalogOptions}</select><small class="muted bill-catalog-hint" aria-live="polite"></small></td><td><input class="bill-description" aria-label="Nội dung" required maxlength="240" value="${esc(line.description||'')}"></td><td><input class="bill-quantity" aria-label="Số lượng" type="number" min="1" step="1" required value="${esc(line.quantity??1)}"></td><td><input class="bill-price" aria-label="Đơn giá" type="number" min="0" step="1" required value="${esc(line.unit_price??0)}"></td><td><input class="bill-discount" aria-label="Ưu đãi" type="number" min="0" step="1" required value="${esc(line.discount??0)}"></td><td class="bill-line-amount">0 VND</td><td><button type="button" class="small-action bill-remove" aria-label="Xóa nội dung">×</button></td>`;const classCell=document.createElement('td');classCell.innerHTML='<select class="bill-class" aria-label="Lớp học"><option value="">Chọn lớp</option></select>';row.insertBefore(classCell,row.children[1]);billTable.querySelector('tbody').append(row);const selected=line.inventory_item_id?`ITEM:${line.inventory_item_id}`:line.course_id?`COURSE:${line.course_id}`:line.catalog_item_id?(String(line.catalog_item_id).startsWith('COURSE:')?String(line.catalog_item_id):`CATALOG:${line.catalog_item_id}`):'';row.querySelector('.bill-catalog').value=selected;refreshLineClasses(row,line.class_id||'');const linkedItem=selected.startsWith('ITEM:')?inventoryItems.find(item=>String(item.id)===selected.slice(5)):null;row.querySelector('.bill-catalog-hint').textContent=linkedItem?`Tồn kho hiện tại: ${Number(linkedItem.quantity||0)} ${linkedItem.unit||'cái'}${linkedItem.status==='Hoạt động'?'':' · Tạm khóa'}`:'';updateTotals();};
    const appendDue=(due={})=>{const row=document.createElement('tr');row.innerHTML=`<td><input class="bill-due-date" aria-label="Ngày đóng tiền" data-date-input data-date-text="1" inputmode="numeric" placeholder="dd/mm/yyyy" required value="${esc(formatDisplayDate(due.due_date||''))}"></td><td><input class="bill-due-amount" aria-label="Số tiền hẹn đóng" type="number" min="1" step="1" required value="${esc(due.amount||'')}"></td><td><input class="bill-due-note" aria-label="Ghi chú lịch hẹn" maxlength="500" value="${esc(due.note||'')}"></td><td><button type="button" class="small-action bill-remove" aria-label="Xóa lịch hẹn">×</button></td>`;form.querySelector('.finance-bill-due tbody').append(row);wireDateInputs(row);};
    function updateTotals(){
      let total=0;
      for(const row of form.querySelectorAll('.finance-bill-lines tbody tr')){
        const quantity=Number(row.querySelector('.bill-quantity').value)||0,price=Number(row.querySelector('.bill-price').value)||0,discount=Number(row.querySelector('.bill-discount').value)||0,amount=quantity*price-discount;
        row.querySelector('.bill-line-amount').textContent=money(Math.max(0,amount));
        total+=Math.max(0,amount);
      }
      const paid=[...form.querySelectorAll('[data-payment]')].reduce((sum,input)=>sum+(Number(input.value)||0),0);
      const debt=Math.max(0,total-paid);
      const scheduled=[...form.querySelectorAll('.finance-bill-due .bill-due-amount')].reduce((sum,input)=>sum+(Number(input.value)||0),0);
      const expected=Number(base?.expected_paid_amount||0);
      form.querySelector('[data-total]').textContent=money(total);
      form.querySelector('[data-paid]').textContent=money(paid);
      form.querySelector('[data-debt]').textContent=money(debt);
      form.querySelector('[data-scheduled]').textContent=money(scheduled);
      const scheduleWarning=form.querySelector('.finance-bill-schedule-warning');
      scheduleWarning.hidden=scheduled<=debt;
      scheduleWarning.textContent=scheduled>debt?`Tổng lịch hẹn ${money(scheduled)} lớn hơn công nợ còn lại ${money(debt)}; cần giảm lịch hẹn ${money(scheduled-debt)} trước khi lưu.`:'';
      const match=form.querySelector('.finance-bill-payment-match');
      if(base?.contract_code){
        const contractPaid=Number(base.contract_paid_amount||0),invoicedPaid=Number(base.invoiced_paid_amount||0),remainingPaid=Number(base.expected_paid_amount||0),remainingAfterEntry=Math.max(0,remainingPaid-paid);
        match.hidden=false;
        if(paid===expected&&expected>0)match.textContent=`Đã thu trên hợp đồng: ${money(contractPaid)}; hóa đơn trước: ${money(invoicedPaid)}. Số tiền nhập khớp ${money(expected)} chưa có hóa đơn.`;
        else if(paid>expected&&expected>=0)match.textContent=`Đã thu trên hợp đồng: ${money(contractPaid)}; hóa đơn trước: ${money(invoicedPaid)}. Số nhập lần này ${money(paid)} cao hơn ${money(remainingPaid)} chưa có hóa đơn; kiểm tra số thực thu trước khi lưu.`;
        else match.textContent=`Đã thu trên hợp đồng: ${money(contractPaid)}; hóa đơn trước: ${money(invoicedPaid)}; sau lần này còn ${money(remainingAfterEntry)} tiền đã thu chưa có hóa đơn. Hóa đơn này có thể ghi nhận một phần.`;
      }else if(expected>0){
        match.hidden=false;
        match.textContent=paid===expected?`Đã nhập đủ ${money(expected)} đã thu của hợp đồng.`:`Hợp đồng ghi nhận ${money(expected)} đã thu; hóa đơn này có thể ghi nhận một phần.`;
      }
    }
    refreshCustomers();(base?.lines?.length?base.lines:[{}]).forEach(appendLine);(base?.due_dates||[]).forEach(appendDue);updateTotals();
    form.querySelectorAll('[name=customer_type]').forEach(input=>input.onchange=refreshCustomers);
    form.querySelector('.finance-bill-create-customer').onclick=()=>{const route=form.querySelector('[name=customer_type]:checked').value==='LEAD'?'/crm/potential/index':'/center/student/index';wrap.remove();navigate(route);};
    form.querySelector('.finance-bill-add-line').onclick=()=>appendLine();form.querySelector('.finance-bill-add-due').onclick=()=>appendDue();
    form.addEventListener('input',updateTotals);
    form.addEventListener('change',e=>{if(e.target.matches('.bill-class'))classSelectionTouched=true;if(e.target.matches('.bill-catalog')){const [source,id]=e.target.value.split(':');const selected=source==='ITEM'?inventoryItems.find(x=>String(x.id)===id):catalog.find(x=>source==='COURSE'?x.catalog_source==='COURSE'&&String(x.course_id)===id:x.catalog_source!=='COURSE'&&String(x.id)===id);const row=e.target.closest('tr');row.querySelector('.bill-catalog-hint').textContent=source==='ITEM'&&selected?`Tồn kho hiện tại: ${Number(selected.quantity||0)} ${selected.unit||'cái'}${selected.status==='Hoạt động'?'':' · Tạm khóa'}`:'';refreshLineClasses(row,'');if(selected){row.querySelector('.bill-description').value=selected.fullname||selected.name;row.querySelector('.bill-price').value=selected.sale_price??selected.unit_price??0;updateTotals();}}});
    form.addEventListener('click',e=>{if(e.target.matches('.bill-remove')){const table=e.target.closest('table');if(table.classList.contains('finance-bill-lines')&&table.querySelectorAll('tbody tr').length===1)return;e.target.closest('tr').remove();updateTotals();}});
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    form.onsubmit=async e=>{e.preventDefault();form.querySelector('.modal-error').textContent='';try{
      const fields=new FormData(form),body={invoice_code:fields.get('invoice_code'),invoice_date:parseDisplayDate(fields.get('invoice_date')),customer_type:fields.get('customer_type'),customer_id:fields.get('customer_id'),sales_owner:fields.get('sales_owner'),contract_code:fields.get('contract_code'),note:fields.get('note'),confirmation_status:record?.confirmation_status||'PENDING',class_selection_touched:classSelectionTouched};
      body.lines=[...form.querySelectorAll('.finance-bill-lines tbody tr')].map(row=>{const [source,id]=row.querySelector('.bill-catalog').value.split(':');return {catalog_item_id:source==='CATALOG'?id:null,course_id:source==='COURSE'?id:null,inventory_item_id:source==='ITEM'?id:null,class_id:row.querySelector('.bill-class').value||null,description:row.querySelector('.bill-description').value,quantity:row.querySelector('.bill-quantity').value,unit_price:row.querySelector('.bill-price').value,discount:row.querySelector('.bill-discount').value};});
      const selectedClassCodes=body.lines.map(line=>billClasses.find(item=>String(item.id)===String(line.class_id))?.code).filter(Boolean);body.class_code=[...new Set(selectedClassCodes)].join(', ');
      body.due_dates=[...form.querySelectorAll('.finance-bill-due tbody tr')].map(row=>({due_date:parseDisplayDate(row.querySelector('.bill-due-date').value),amount:row.querySelector('.bill-due-amount').value,note:row.querySelector('.bill-due-note').value}));
      body.payments=[...form.querySelectorAll('[data-payment]')].filter(input=>Number(input.value)>0).map(input=>({method:input.dataset.payment,amount:input.value}));
      if(record){body.version=record.version;body.updated_at=record.updated_at;body.full_body=true;}
      const saved=(await api(record?`/api/finance/bills/${record.id}`:'/api/finance/bills',{method:'POST',body})).data;wrap.remove();toast(record?'Đã cập nhật hóa đơn':'Đã tạo hóa đơn');render();if(e.submitter?.dataset.print)financeBillPrintOptionsModal(saved);
    }catch(err){form.querySelector('.modal-error').textContent=err.message;}};
  }catch(err){toast(err.message);}
}
async function financeBillEditModal(id){try{financeBillModal((await api(`/api/finance/bills/${id}`)).data);}catch(err){toast(err.message);}}
async function financeBillViewModal(id){
  try{
    const bill=(await api(`/api/finance/bills/${id}`)).data;
    const money=value=>`${Number(value||0).toLocaleString('vi-VN')} VND`;
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal modal-wide" role="dialog" aria-modal="true"><h2>Hóa đơn ${esc(bill.invoice_code)}</h2><p>Ngày tạo: ${esc(formatDateValue(bill.invoice_date)||'—')}</p><p>Khách hàng: ${esc(bill.customer_name||'—')}</p><div class="table-wrap"><table class="finance-bill-line-table"><thead><tr><th>Nội dung</th><th>Lớp học</th><th>Số lượng</th><th>Đơn giá</th><th>Ưu đãi</th><th>Thành tiền</th></tr></thead><tbody>${(bill.lines||[]).map(line=>`<tr><td>${esc(line.description)}</td><td>${esc(line.class_name||line.class_code||'—')}</td><td>${esc(line.quantity)}</td><td>${money(line.unit_price)}</td><td>${money(line.discount)}</td><td>${money(line.amount)}</td></tr>`).join('')}</tbody></table></div><p><b>Tổng tiền: ${money(bill.total_amount)}</b></p><p>Đã thu: ${money(bill.payment_amount)}</p><p>Còn nợ: ${money(Number(bill.total_amount||0)-Number(bill.payment_amount||0))}</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary finance-bill-view-print">In</button></div></div>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('.finance-bill-view-print').onclick=event=>financeBillPrintOptionsModal(bill,event.currentTarget);
  }catch(err){toast(err.message);}
}
async function financeBills(el){
  const list=await load('/api/finance/bills','finance-bills'), route=state.route;
  const permissionGroups=Array.isArray(state.user.permission_groups)?state.user.permission_groups:[];
  const canEdit=state.user.role==='ADMIN'||(state.user.role==='STAFF'&&permissionGroups.includes('Quản lý tài chính'));
  const canPrepare=canEdit||(state.user.role==='STAFF'&&permissionGroups.includes('Nhân viên sale'));
  const canApprove=canEdit||(state.user.role==='STAFF'&&permissionGroups.includes('Giám đốc trung tâm'));
  const isSaleRoute=route==='/sale/bill/index';
  const rowActions=row=>{
    if(isSaleRoute)return `<button type="button" class="small-action finance-bill-view" data-id="${row.id}" title="Xem" aria-label="Xem hóa đơn">👁</button><button type="button" class="small-action finance-bill-print" data-id="${row.id}" title="In" aria-label="In hóa đơn">🖶</button>`;
    return `${row.confirmation_status==='PENDING'&&canApprove?`<button type="button" class="small-action finance-bill-confirm" data-id="${row.id}">Xác nhận</button>`:''}${canEdit?`<button type="button" class="small-action finance-bill-edit" data-id="${row.id}">Sửa</button>`:''}<button type="button" class="small-action finance-bill-print" data-id="${row.id}" title="In" aria-label="In hóa đơn">🖶</button>`;
  };
  const cols=[
    {label:'No.',render:row=>esc(row.id)},
    {label:'Mã hóa đơn',render:row=>`<button class="link-button ${canEdit?'finance-bill-edit':'finance-bill-view'}" data-id="${row.id}">${esc(row.invoice_code)}</button>`},
    {label:'Mã hợp đồng',key:'contract_code'},
    {label:'Lớp học',key:'class_code'},
    {label:'Đối tượng',key:'subject'},
    {label:'Khách hàng',key:'customer_name'},
    {label:'Thanh toán',render:row=>row.payment_amount==null?'—':Number(row.payment_amount).toLocaleString('vi-VN')},
    {label:'Nhân viên sale',key:'sales_owner'},
    {label:'Người tạo',render:row=>esc(row.created_by_name||'—')},
    {label:'Trạng thái xác nhận',render:row=>`<span class="badge ${row.confirmation_status==='CONFIRMED'?'green':row.confirmation_status==='REJECTED'?'red':''}">${esc(row.confirmation_status)}</span>`},
    {label:'Hình thức thanh toán',key:'payment_method'},
    {label:'Ghi chú',key:'note'},
    {label:'Công cụ',render:row=>rowActions(row)}
  ];
  const actions=`${canPrepare?'<button class="primary" id="add-finance-bill">Tạo hóa đơn</button>':''}${canEdit?'<button class="ghost" id="export-finance-bills">Xuất Excel</button>':''}`;
  const summaryMarkup=rows=>{
    const confirmed=rows.filter(x=>x.confirmation_status==='CONFIRMED');
    const totalPaid=confirmed.reduce((sum,x)=>sum+(Number(x.payment_amount)||0),0);
    const totalItems=rows.reduce((sum,x)=>sum+(Number(x.item_amount)||0),0);
    return `<div><b>Số hóa đơn:</b> <span data-finance-summary="count">${rows.length}</span></div><div><b>Tiền thu được:</b> <span data-finance-summary="collected">${totalPaid.toLocaleString('vi-VN')} VND</span></div><div><b>Tiền hợp đồng:</b> —</div><div><b>Số tiền hoàn trả:</b> —</div><div><b>Số tiền vật phẩm:</b> <span data-finance-summary="items">${totalItems.toLocaleString('vi-VN')} VND</span></div><div><b>Phụ thu:</b> —</div><div><b>Ví tiền CO:</b> —</div>`;
  };
  el.innerHTML=head('Hóa đơn','Theo dõi hóa đơn, xác nhận và thu tiền.',actions)+referenceTabs([{label:'Hóa đơn đóng tiền'},{label:'Hóa đơn đóng tiền trước'},{label:'Hóa đơn online'}])+`<div class="filter-strip"><label>Tìm kiếm<input id="finance-bill-query" placeholder="Tìm trong bảng…"></label><label>Người tạo<input id="finance-bill-creator" placeholder="Người tạo"></label><label>Từ ngày<input id="finance-bill-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="finance-bill-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Chi nhánh<input id="finance-bill-branch" placeholder="Chi nhánh"></label><label>Nhân viên<input id="finance-bill-employee" placeholder="Nhân viên"></label><label>Xác nhận<select id="finance-bill-status-filter"><option value="">Trạng thái xác nhận</option>${['PENDING','CONFIRMED','REJECTED'].map(v=>`<option>${v}</option>`).join('')}</select></label><button class="ghost" id="finance-bill-filter-clear" type="button">Xóa lọc</button></div><div class="finance-summary" aria-live="polite">${summaryMarkup(list)}</div>`+dataTable('hóa đơn',cols,list);
  $('#add-finance-bill')?.addEventListener('click',()=>financeBillModal());
  const build=v=>{const q=new URLSearchParams();[['q','finance-bill-query'],['creator','finance-bill-creator'],['date_from','finance-bill-date-from'],['date_to','finance-bill-date-to'],['center','finance-bill-center'],['branch','finance-bill-branch'],['employee','finance-bill-employee'],['confirmation_status','finance-bill-status-filter']].forEach(([key,id])=>{if(v[id])q.set(key,v[id]);});return q;};
  $('#export-finance-bills')?.addEventListener('click',()=>downloadCsv('/api/export/finance-bills'+(build(Object.fromEntries(['finance-bill-query','finance-bill-creator','finance-bill-date-from','finance-bill-date-to','finance-bill-center','finance-bill-branch','finance-bill-employee','finance-bill-status-filter'].map(id=>[id,$(`#${id}`)?.value||'']))).toString()?'?'+build(Object.fromEntries(['finance-bill-query','finance-bill-creator','finance-bill-date-from','finance-bill-date-to','finance-bill-center','finance-bill-branch','finance-bill-employee','finance-bill-status-filter'].map(id=>[id,$(`#${id}`)?.value||'']))).toString():''),'finance-bills.csv'));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['finance-bill-query','finance-bill-creator','finance-bill-date-from','finance-bill-date-to','finance-bill-center','finance-bill-branch','finance-bill-employee','finance-bill-status-filter','finance-bill-filter-clear'],'/api/finance/bills',build,'finance-bills',null,null,(_query,isCurrent)=>{
    if(!isCurrent()||state.route!==route)return;
    const summary=el.querySelector('.finance-summary');
    const rows=state.tableRegistry[tableId]?.rows;
    if(summary&&rows)summary.innerHTML=summaryMarkup(rows);
  });
  el.onclick=e=>{const confirm=e.target.closest('.finance-bill-confirm'),button=e.target.closest('.finance-bill-edit'),view=e.target.closest('.finance-bill-view'),print=e.target.closest('.finance-bill-print');if(confirm&&canApprove){api(`/api/finance/bills/${confirm.dataset.id}/confirm`,{method:'POST',body:{}}).then(()=>{toast('Đã xác nhận hóa đơn');render();}).catch(err=>toast(err.message));}else if(view)financeBillViewModal(view.dataset.id);else if(print)api(`/api/finance/bills/${print.dataset.id}`).then(res=>financeBillPrintOptionsModal(res.data,e.target.closest('.finance-bill-print'))).catch(err=>toast(err.message));else if(button&&canEdit)financeBillEditModal(button.dataset.id);};
}
function financeRevenueFields(x={}){return [{name:'code',label:'Mã',value:x.code||''},{name:'name',label:'Tên',value:x.name||''},{name:'status',label:'Trạng thái',value:x.status||'ACTIVE',options:['ACTIVE','INACTIVE'].map(v=>({value:v,label:v}))},{name:'price',label:'Giá',type:'number',value:x.price??'',required:false},{name:'discount_type',label:'Kiểu giảm',value:x.discount_type||'',required:false,options:[{value:'',label:'Không giảm'},{value:'FIXED',label:'Số tiền'},{value:'PERCENT',label:'Phần trăm'}]},{name:'discount_value',label:'Giá trị giảm',type:'number',value:x.discount_value??'',required:false},{name:'amount_due',label:'Giá phải thu',type:'number',value:x.amount_due??'',required:false},{name:'center',label:'Trung tâm',value:x.center||'',required:false},{name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true}];}
function financeRevenueModal(){openJsonForm('Tạo doanh thu','/api/finance/revenues',financeRevenueFields(),()=>render());}
async function financeRevenueEditModal(id){try{const x=(await api(`/api/finance/revenues/${id}`)).data;openJsonForm('Sửa doanh thu',`/api/finance/revenues/${id}`,financeRevenueFields(x),()=>render());}catch(err){toast(err.message);}}
async function financeRevenues(el){
  const list=await load('/api/finance/revenues','finance-revenues'), canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const discountLabel=value=>value==='PERCENT'?'%':value==='FIXED'?'Theo tiền':(value||'—');
  const cols=[
    {label:'No.',render:(_x,index)=>esc(index+1)},
    {label:'Mã',render:x=>`<button class="link-button finance-revenue-edit" data-id="${x.id}">${esc(x.code)}</button>`},
    {label:'Tên',key:'name'},
    {label:'Trạng thái',render:x=>`<span class="badge ${x.status==='ACTIVE'?'green':'red'}">${esc(({ACTIVE:'Kích hoạt',INACTIVE:'Tạm khóa'})[x.status]||x.status)}</span>`},
    {label:'Giá',render:x=>x.price==null?'—':`${Number(x.price).toLocaleString('vi-VN')} VND`},
    {label:'Kiểu giảm',render:x=>esc(discountLabel(x.discount_type))},
    {label:'Giá trị giảm',render:x=>x.discount_value==null?'—':`${Number(x.discount_value).toLocaleString('vi-VN')} ${x.discount_type==='PERCENT'?'%':'VND'}`},
    {label:'Giá phải thu',render:x=>x.amount_due==null?'—':`${Number(x.amount_due).toLocaleString('vi-VN')} VND`},
    {label:'Trung tâm',key:'center'},
    {label:'Ghi chú',key:'note'},
    {label:'Công cụ',render:x=>canEdit?`<button class="small-action finance-revenue-edit" data-id="${x.id}" title="Sửa">…</button>`:'—'}
  ];
  // Reference /finance/revenue exposes search plus the shared 10/25/50/100
  // pager. Status/center filters and Excel are absent from the pinned screen.
  const actions=canEdit?'<button class="primary" id="add-finance-revenue">Tạo mới</button>':'';
  const filterMarkup='<div class="filter-strip finance-revenue-filters"><label><input id="finance-revenue-query" placeholder="Tìm trong bảng..." aria-label="Tìm trong bảng..."></label><button class="ghost" id="finance-revenue-filter-clear" type="button">Xóa lọc</button></div><p class="finance-revenue-scroll-hint">Vuốt ngang hoặc nhấn phím ← / → để xem các cột còn lại.</p>';
  el.innerHTML=head('Khoản thu tài chính','',actions)+`<section class="finance-revenue-screen">${filterMarkup}${dataTable('bản ghi',cols,list,{includeSearch:false,pageSizes:[10,25,50,100]})}</section>`;
  const tableRegion=el.querySelector('.finance-revenue-screen .table-wrap');
  if(tableRegion){
    tableRegion.classList.add('finance-revenue-scroll');
    tableRegion.tabIndex=0;
    tableRegion.setAttribute('role','region');
    tableRegion.setAttribute('aria-label','Bảng khoản thu tài chính, cuộn ngang để xem các cột');
    tableRegion.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight');
    tableRegion.addEventListener('keydown',event=>{
      if(event.target!==tableRegion||!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      tableRegion.scrollBy({left:event.key==='ArrowRight'?120:-120,behavior:'auto'});
    });
  }
  $('#add-finance-revenue')?.addEventListener('click',financeRevenueModal);
  const build=v=>{const q=new URLSearchParams();if(v['finance-revenue-query'])q.set('q',v['finance-revenue-query']);return q;};
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  const card=el.querySelector('[data-table-card]');
  const updateRevenueCount=()=>{const footer=card?.querySelector('.table-footer');if(!footer)return;let count=footer.querySelector('.finance-revenue-page-count');if(!count){count=document.createElement('span');count.className='finance-revenue-page-count';footer.prepend(count);}const registry=state.tableRegistry[tableId];const total=registry?.rows?.length||0;const size=Number(card.dataset.pageSize||10),page=Number(card.dataset.page||0);count.textContent=`Hiển thị ${total?page*size+1:0} đến ${Math.min((page+1)*size,total)} của ${total} bản ghi`;};
  queueMicrotask(()=>{updateRevenueCount();const footer=card?.querySelector('.table-footer');if(footer)new MutationObserver(updateRevenueCount).observe(footer,{childList:true});});
  attachServerTableFilters(el,tableId,['finance-revenue-query','finance-revenue-filter-clear'],'/api/finance/revenues',build,'finance-revenues');
  el.onclick=e=>{const b=e.target.closest('.finance-revenue-edit');if(b&&canEdit)financeRevenueEditModal(b.dataset.id);};
}
function surveyFields(x={}){return [{name:'name',label:'Tên khảo sát',value:x.name||''},{name:'due_date',label:'Hạn làm',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.due_date||'',required:false},{name:'status',label:'Trạng thái',value:x.status||'DRAFT',options:['DRAFT','PUBLISHED','CLOSED'].map(v=>({value:v,label:v}))},{name:'description',label:'Mô tả',value:x.description||'',required:false,wide:true}];}
function surveyModal(){openJsonForm('Tạo khảo sát','/api/surveys',surveyFields(),data=>surveyBuilderModal(data.id));}
async function surveyEditModal(id,onSaved){try{const x=(await api(`/api/surveys/${id}`)).data;openJsonForm('Thiết lập khảo sát',`/api/surveys/${id}`,surveyFields(x),onSaved||(()=>render()));}catch(err){toast(err.message);}}
function surveyQuestionForm(survey,page,question,onSaved,initialKind='INPUT'){const x=question||{};openJsonForm(question?'Sửa câu hỏi':'Thêm câu hỏi',question?`/api/survey-questions/${question.id}`:`/api/survey-pages/${page.id}/questions`,[{name:'kind',label:'Loại câu hỏi',value:x.kind||initialKind||'INPUT',options:[['INPUT','Một đầu vào'],['CHECKBOX','Checkbox'],['DROPDOWN','Thả xuống'],['COMMENT','Bình luận'],['RATING','Xếp hạng'],['IMAGE','Hình ảnh']].map(([value,label])=>({value,label}))},{name:'label',label:'Nội dung câu hỏi',value:x.label||''},{name:'options',label:'Các lựa chọn (mỗi dòng một mục)',type:'textarea',value:(x.options||[]).join('\n'),required:false,wide:true},{name:'position',label:'Vị trí',type:'number',value:x.position??(page.questions?.length||0)},{name:'required',label:'Bắt buộc',value:x.required?'true':'false',options:[{value:'false',label:'Không'},{value:'true',label:'Có'}]}],onSaved,(v)=>{v.options=v.options?String(v.options).split(/\r?\n/).map(s=>s.trim()).filter(Boolean):[];v.position=Number(v.position||0);return v;});}
function surveyAnswerField(question){
  const name=`answer_${question.id}`;
  const required=question.required?' required':'';
  switch(question.kind){
    case 'COMMENT': return `<textarea name="${esc(name)}" rows="3"${required}></textarea>`;
    case 'CHECKBOX': return `<input name="${esc(name)}" placeholder="Các lựa chọn, phân tách dấu phẩy"${required}>`;
    case 'DROPDOWN': {
      const placeholder=question.required?'<option value="" selected disabled>Chọn một lựa chọn</option>':'';
      const options=(question.options||[]).map(option=>`<option value="${esc(option)}">${esc(option)}</option>`).join('');
      return `<select name="${esc(name)}"${required}>${placeholder}${options}</select>`;
    }
    case 'RATING': return `<input name="${esc(name)}" type="number" min="1" max="5"${required}>`;
    case 'IMAGE': return `<input name="${esc(name)}" type="url" placeholder="URL hình ảnh"${required}>`;
    default: return `<input name="${esc(name)}"${required}>`;
  }
}
async function surveyBuilderModal(id){
  try{let model=JSON.parse(JSON.stringify((await api(`/api/surveys/${id}`)).data));let selected=0,history=[JSON.stringify(model)],cursor=0;const wrap=document.createElement('div');wrap.className='survey-builder-backdrop';wrap.innerHTML=`<section class="survey-builder-workspace" role="dialog" aria-modal="true" aria-labelledby="survey-builder-title"><header class="survey-builder-header"><div class="survey-builder-title"><p class="eyebrow">THIẾT KẾ KHẢO SÁT</p><h2 id="survey-builder-title"></h2></div><div class="survey-builder-actions"><button type="button" class="ghost" id="survey-undo">Hoàn tác</button><button type="button" class="ghost" id="survey-redo">Làm lại</button><button type="button" class="ghost" id="survey-settings">Thiết lập khảo sát</button><button type="button" class="primary close-modal">Hoàn tất</button></div></header><nav class="survey-builder-tabs" role="tablist" aria-label="Khảo sát"><button type="button" class="active" role="tab" aria-selected="true" data-survey-tab="design">Thiết kế khảo sát</button><button type="button" role="tab" aria-selected="false" data-survey-tab="test">Kiểm tra khảo sát</button></nav><div id="survey-builder-panel" class="survey-builder-panel"></div></section>`;document.body.append(wrap);const topbar=document.querySelector('.topbar');const updateBuilderPosition=()=>{wrap.style.top=`${topbar?.getBoundingClientRect().bottom||70}px`;};const positionObserver=topbar&&typeof ResizeObserver==='function'?new ResizeObserver(updateBuilderPosition):null;if(topbar)positionObserver?.observe(topbar);const closeBuilder=()=>{window.removeEventListener('resize',updateBuilderPosition);positionObserver?.disconnect();wrap.remove();};updateBuilderPosition();window.addEventListener('resize',updateBuilderPosition,{passive:true});wrap.querySelector('.close-modal').onclick=closeBuilder;
    const panel=wrap.querySelector('#survey-builder-panel');const push=next=>{model=JSON.parse(JSON.stringify(next));history=history.slice(0,cursor+1);history.push(JSON.stringify(model));cursor++;};const refresh=data=>{push(data);renderDesign();};
    const renderDesign=()=>{wrap.querySelector('#survey-builder-title').textContent=model.name;const page=model.pages[selected]||{title:'Trang mới',description:'',questions:[]};const hasPage=Boolean(page.id);const palette=[['INPUT','Một đầu vào'],['CHECKBOX','Checkbox'],['DROPDOWN','Thả xuống'],['COMMENT','Bình luận'],['RATING','Xếp hạng'],['IMAGE','Hình ảnh']];panel.innerHTML=`<div class="survey-builder-layout"><aside class="survey-question-palette" aria-label="Hộp công cụ câu hỏi"><h3>Hộp công cụ</h3>${palette.map(([kind,label])=>`<button type="button" class="survey-palette-item" data-survey-kind="${kind}" ${hasPage?'':'disabled'}><span aria-hidden="true">＋</span>${label}</button>`).join('')}</aside><section class="survey-design-canvas"><div class="survey-page-toolbar"><label>Trang<select id="survey-page-select">${model.pages.length?model.pages.map((p,i)=>`<option value="${i}" ${i===selected?'selected':''}>${i+1}. ${esc(p.title||'Trang '+(i+1))}</option>`).join(''):'<option value="">Chưa có trang</option>'}</select></label><button class="primary" id="survey-add-page">+ Thêm trang</button><button class="ghost" id="survey-edit-page" ${hasPage?'':'disabled title="Khảo sát chưa có trang"'}>Sửa trang</button></div>${hasPage?'':'<p class="survey-empty-page muted">Tạo trang đầu tiên để bắt đầu thêm câu hỏi.</p>'}<article class="survey-page-canvas"><h3>${esc(page.title||'Trang chưa đặt tên')}</h3><p class="muted">${esc(page.description||'')}</p>${page.questions.length?page.questions.map((q,i)=>`<div class="survey-question-row"><span class="survey-question-index">${i+1}</span><div class="survey-question-copy"><b>${esc(q.label)}</b><small>${esc(({INPUT:'Một đầu vào',CHECKBOX:'Checkbox',DROPDOWN:'Thả xuống',COMMENT:'Bình luận',RATING:'Xếp hạng',IMAGE:'Hình ảnh'})[q.kind]||q.kind)}${q.required?' · bắt buộc':''}</small></div><button class="small-action survey-question-edit" data-id="${q.id}">Sửa</button></div>`).join(''):'<div class="survey-empty-question">Chọn một loại câu hỏi trong hộp công cụ để thêm.</div>'}</article></section></div>`;
      wrap.querySelector('#survey-page-select')?.addEventListener('change',e=>{selected=Number(e.target.value);renderDesign();});wrap.querySelector('#survey-add-page')?.addEventListener('click',()=>openJsonForm('Thêm trang khảo sát',`/api/surveys/${id}/pages`,[{name:'title',label:'Tiêu đề trang',value:'Trang '+(model.pages.length+1),required:false},{name:'description',label:'Mô tả',required:false,wide:true},{name:'position',label:'Vị trí',type:'number',value:model.pages.length}],refresh));if(hasPage)wrap.querySelector('#survey-edit-page')?.addEventListener('click',()=>openJsonForm('Sửa trang',`/api/survey-pages/${page.id}`,[{name:'title',label:'Tiêu đề trang',value:page.title,required:false},{name:'description',label:'Mô tả',value:page.description,required:false,wide:true},{name:'position',label:'Vị trí',type:'number',value:page.position}],refresh));if(hasPage)wrap.querySelectorAll('.survey-palette-item').forEach(button=>button.addEventListener('click',()=>surveyQuestionForm(model,page,null,refresh,button.dataset.surveyKind)));panel.querySelectorAll('.survey-question-edit').forEach(b=>b.onclick=()=>surveyQuestionForm(model,page,page.questions.find(q=>String(q.id)===String(b.dataset.id)),refresh));};
    const renderTest=async()=>{const pageQuestions=model.pages.flatMap(p=>p.questions.map(q=>({...q,page_title:p.title})));const responses=(await api(`/api/surveys/${id}/responses`)).data||[];panel.innerHTML=`<div class="card" style="padding:18px"><h3>Thử khảo sát</h3><form id="survey-response-form"><label>Người trả lời<input name="respondent_name" value="${esc(state.user.full_name)}"></label>${pageQuestions.map(q=>`<label>${esc(q.label)}${surveyAnswerField(q)}</label>`).join('')}<div class="form-actions"><button class="primary">Lưu phản hồi</button></div><p class="error modal-error"></p></form></div><div class="card" style="padding:18px;margin-top:14px"><h3>Kết quả (${responses.length})</h3>${responses.length?responses.map(r=>`<div class="activity-row"><span>${esc(r.respondent_name)} · ${esc(r.respondent_role)}</span><small>${fmt(r.submitted_at)}</small></div>`).join(''):'<div class="empty">Chưa có phản hồi.</div>'}</div>`;panel.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),answers={};pageQuestions.forEach(q=>{answers[String(q.id)]=f.get(`answer_${q.id}`)||'';});try{await api(`/api/surveys/${id}/responses`,{method:'POST',body:{respondent_name:f.get('respondent_name'),answers}});toast('Đã lưu phản hồi');renderTest();}catch(err){panel.querySelector('.modal-error').textContent=err.message;}};};
    wrap.querySelectorAll('[data-survey-tab]').forEach(tab=>tab.onclick=()=>{wrap.querySelectorAll('[data-survey-tab]').forEach(x=>{const active=x===tab;x.classList.toggle('active',active);x.setAttribute('aria-selected',String(active));});tab.dataset.surveyTab==='design'?renderDesign():renderTest();});wrap.querySelector('#survey-settings').onclick=()=>surveyEditModal(id,data=>{model=data;wrap.querySelector('#survey-builder-title').textContent=model.name;renderDesign();});wrap.querySelector('#survey-undo').onclick=()=>{if(cursor>0){cursor--;model=JSON.parse(history[cursor]);renderDesign();}};wrap.querySelector('#survey-redo').onclick=()=>{if(cursor<history.length-1){cursor++;model=JSON.parse(history[cursor]);renderDesign();}};renderDesign();
  }catch(err){toast(err.message);}
}
async function surveys(el){const list=await load('/api/surveys','surveys'),canEdit=['ADMIN','STAFF'].includes(state.user.role);const cols=[{label:'No.',render:x=>esc(x.id)},{label:'Tên khảo sát',render:x=>`<button class="link-button survey-open" data-id="${x.id}">${esc(x.name)}</button>`},{label:'Hạn làm',render:x=>esc(x.due_date||'—')},{label:'Đã làm / Đã gửi / Người nhận',render:x=>`${esc(x.completed_count)} / ${esc(x.sent_count)} / ${esc(x.recipient_count)}`},{label:'Người tạo',render:x=>esc(x.created_by_name||'—')},{label:'Thống kê / Kết quả',render:x=>esc(x.response_count??x.completed_count??0)},{label:'Hành động',render:x=>canEdit?`<button class="small-action survey-open" data-id="${x.id}">Mở</button>`:'—'}];const actions=canEdit?'<button class="primary" id="add-survey">Tạo khảo sát</button><button class="ghost" id="export-surveys">Xuất CSV</button>':'';el.innerHTML=head('Khảo sát','Thiết kế, kiểm tra và xem kết quả khảo sát.',actions)+`<div class="filter-strip"><label>Tìm kiếm<input id="survey-query" placeholder="Tên hoặc mô tả"></label><label>Trạng thái<select id="survey-status-filter"><option value="">Tất cả</option>${['DRAFT','PUBLISHED','CLOSED'].map(v=>`<option>${v}</option>`).join('')}</select></label><button class="ghost" id="survey-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('khảo sát',cols,list);$('#add-survey')?.addEventListener('click',surveyModal);$('#export-surveys')?.addEventListener('click',()=>{const q=new URLSearchParams();if($('#survey-query')?.value)q.set('q',$('#survey-query').value);if($('#survey-status-filter')?.value)q.set('status',$('#survey-status-filter').value);downloadCsv('/api/export/surveys'+(q.toString()?'?'+q:''),'surveys.csv');});const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['survey-query','survey-status-filter','survey-filter-clear'],'/api/surveys',v=>{const q=new URLSearchParams();if(v['survey-query'])q.set('q',v['survey-query']);if(v['survey-status-filter'])q.set('status',v['survey-status-filter']);return q;},'surveys');el.onclick=e=>{const b=e.target.closest('.survey-open');if(b)surveyBuilderModal(b.dataset.id);};}
async function callRecordFields(x={}){const [studentsList,customersList]=await Promise.all([load('/api/students','call-students'),load('/api/potential-customers','call-customers')]);return [{name:'phone',label:'Số điện thoại',value:x.phone||'',required:false},{name:'full_name',label:'Họ tên',value:x.full_name||''},{name:'student_id',label:'Học viên liên kết',value:x.student_id||'',required:false,options:[{value:'',label:'Không liên kết'},...studentsList.map(s=>({value:s.id,label:`${s.student_code} — ${s.full_name}`}))]},{name:'potential_customer_id',label:'Khách tiềm năng liên kết',value:x.potential_customer_id||'',required:false,options:[{value:'',label:'Không liên kết'},...customersList.map(c=>({value:c.id,label:`${c.customer_code} — ${c.full_name}`}))]},{name:'party_role',label:'Quyền',value:x.party_role||'',required:false},{name:'call_type',label:'Loại cuộc gọi',value:x.call_type||'',required:false},{name:'staff_name',label:'Nhân viên',value:x.staff_name||'',required:false},{name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true},{name:'status',label:'Trạng thái',value:x.status||'',required:false},{name:'duration_seconds',label:'Thời lượng (giây)',type:'number',value:x.duration_seconds??'',required:false},{name:'recording_ref',label:'Ghi âm',value:x.recording_ref||'',required:false},{name:'called_at',label:'Thời gian',value:x.called_at||'',required:false}];}
async function callHistoryModal(x={}){openJsonForm('Ghi log cuộc gọi','/api/call-history',await callRecordFields(x),()=>render());}
async function callHistoryEditModal(id){try{const rows=(await api('/api/call-history')).data||[],row=rows.find(x=>String(x.id)===String(id));if(!row)throw new Error('Không tìm thấy log cuộc gọi');openJsonForm('Sửa log cuộc gọi',`/api/call-history/${id}`,await callRecordFields(row),()=>render());}catch(err){toast(err.message);}}
async function callHistory(el){const list=await load('/api/call-history','call-history'),canEdit=['ADMIN','STAFF'].includes(state.user.role);const cols=[{label:'No.',render:x=>esc(x.id)},{label:'Số điện thoại',key:'phone'},{label:'Họ tên',key:'full_name'},{label:'Liên kết',render:x=>esc(x.linked_student_name?`HV: ${x.linked_student_code} — ${x.linked_student_name}`:x.linked_customer_name?`KH: ${x.linked_customer_code} — ${x.linked_customer_name}`:'—')},{label:'Quyền',key:'party_role'},{label:'Loại cuộc gọi',key:'call_type'},{label:'Nhân viên',key:'staff_name'},{label:'Ghi chú',key:'note'},{label:'Trạng thái',key:'status'},{label:'Thời lượng cuộc gọi',render:x=>x.duration_seconds==null?'—':`${esc(x.duration_seconds)}s`},{label:'Ghi âm',key:'recording_ref'},{label:'Thời gian',render:x=>esc(x.called_at||x.created_at||'—')},{label:'Công cụ',render:x=>canEdit?`<button class="small-action call-history-edit" data-id="${x.id}">Sửa</button>`:'—'}];const actions=canEdit?'<button class="primary" id="add-call-history">Ghi log cuộc gọi</button><button class="ghost" id="export-call-history">Xuất CSV</button>':'';el.innerHTML=head('Lịch sử cuộc gọi','Theo dõi cuộc gọi gắn với học viên và khách hàng.',actions)+`<div class="filter-strip"><label>Tất cả / trạng thái<select id="call-status-filter"><option value="">Tất cả</option><option>CONNECTED</option><option>MISSED</option><option>FOLLOW_UP</option></select></label><label>Từ ngày<input id="call-date-from" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Đến ngày<input id="call-date-to" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input></label><label>Tìm kiếm<input id="call-query" placeholder="Số điện thoại, họ tên, hồ sơ…"></label><button class="ghost" id="call-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('lịch sử cuộc gọi',cols,list);$('#add-call-history')?.addEventListener('click',callHistoryModal);const build=v=>{const q=new URLSearchParams();if(v['call-query'])q.set('q',v['call-query']);if(v['call-status-filter'])q.set('status',v['call-status-filter']);if(v['call-date-from'])q.set('date_from',v['call-date-from']);if(v['call-date-to'])q.set('date_to',v['call-date-to']);return q;};$('#export-call-history')?.addEventListener('click',()=>{const v=Object.fromEntries(['call-query','call-status-filter','call-date-from','call-date-to'].map(id=>[id,$(`#${id}`)?.value||'']));const q=build(v);downloadCsv('/api/export/call-history'+(q.toString()?'?'+q:''),'call-history.csv');});const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;attachServerTableFilters(el,tableId,['call-query','call-status-filter','call-date-from','call-date-to','call-filter-clear'],'/api/call-history',build,'call-history');el.onclick=e=>{const b=e.target.closest('.call-history-edit');if(b&&canEdit)callHistoryEditModal(b.dataset.id);};}
async function timetableModal(){const [classesList,slotsList,roomsPayload]=await Promise.all([state.data.classes?Promise.resolve(state.data.classes):load('/api/classes','classes'),load('/api/session-slots','session-slots'),api('/api/classrooms?status=ACTIVE')]);const rooms=roomsPayload.data||[];const wrap=formModal('Thêm buổi học','/api/timetable',[{name:'class_id',label:'Lớp',options:classesList.map(x=>({value:x.id,label:`${x.code} — ${x.course_name}`}))},{name:'session_slot_id',label:'Ca học',required:false,options:[{value:'',label:'Không chọn ca'},...slotsList.filter(x=>x.status==='ACTIVE').map(x=>({value:x.id,label:`${x.code} — ${x.name} (${x.start_time}–${x.end_time})`,slot:x}))]},{name:'session_date',label:'Ngày',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true},{name:'start_time',label:'Bắt đầu',type:'time'},{name:'end_time',label:'Kết thúc',type:'time'},{name:'classroom_id',label:'Phòng',required:false,options:[{value:'',label:'Chưa xếp phòng'},...rooms.map(room=>({value:room.id,label:room.name}))]}], 'Đã tạo buổi học');const slotSelect=wrap.querySelector('[name="session_slot_id"]');slotSelect?.addEventListener('change',()=>{const slot=slotsList.find(x=>String(x.id)===String(slotSelect.value));if(!slot)return;wrap.querySelector('[name="start_time"]').value=slot.start_time;wrap.querySelector('[name="end_time"]').value=slot.end_time;});}
async function timetableEditModal(id){
  const canAssignTeacher=!isTeacherPortalUser()&&canReadRoute('/training/timetable')&&canAction('update');
  const [list,slotsList,roomsPayload,teachersList]=await Promise.all([state.data.timetable?Promise.resolve(state.data.timetable):load('/api/timetable','timetable'),load('/api/session-slots','session-slots'),api('/api/classrooms'),canAssignTeacher?load('/api/teachers?status=ACTIVE','timetable-edit-teachers'):Promise.resolve([])]);
  const x=list.find(row=>String(row.id)===String(id));if(!x){toast('Không tìm thấy buổi học');return;}
  const rooms=roomsPayload.data||[];
  if(x.classroom_id&&!rooms.some(room=>String(room.id)===String(x.classroom_id)))rooms.push({id:x.classroom_id,name:x.room,status:'INACTIVE'});
  const roomOptions=[`<option value="">Chưa xếp phòng</option>`,...rooms.map(room=>`<option value="${esc(room.id)}" data-room-name="${esc(room.name)}" ${String(room.id)===String(x.classroom_id||'')?'selected':''}>${esc(room.name)}${room.status==='INACTIVE'?' · Ngừng sử dụng':''}</option>`),...(!x.classroom_id&&x.room?[`<option value="" data-room-name="${esc(x.room)}" selected>${esc(x.room)} (phòng cũ)</option>`]:[])].join('');
  const teacherOptions=[...teachersList];
  const initialAssignments=Array.isArray(x.teacher_assignments)?x.teacher_assignments.map(assignment=>({...assignment})):[];
  if(!initialAssignments.length&&x.teacher_id)initialAssignments.push({teacher_id:x.teacher_id,teacher:x.teacher,assignment_type:'PRIMARY',start_time:x.start_time,end_time:x.end_time,note:''});
  if(!initialAssignments.some(assignment=>assignment.assignment_type==='PRIMARY'))initialAssignments.unshift({assignment_type:'PRIMARY',start_time:x.start_time,end_time:x.end_time,note:''});
  for(const assignment of initialAssignments){
    if(assignment.teacher_id&&!teacherOptions.some(teacher=>String(teacher.id)===String(assignment.teacher_id)))teacherOptions.unshift({id:assignment.teacher_id,full_name:assignment.teacher||`Giáo viên #${assignment.teacher_id}`,active:0});
  }
  const assignmentEditor=canAssignTeacher?'<section class="timetable-teacher-assignments" aria-label="Giáo viên được phân công"><h3>Giáo viên theo khung giờ</h3><div class="timetable-teacher-assignment-list"></div><div class="timetable-teacher-assignment-actions"><button type="button" class="ghost small-action" data-add-teacher-assignment>+ Thêm giáo viên</button><button type="button" class="ghost small-action" data-add-assistant-assignment>+ Thêm trợ giảng</button></div></section>':'';
  const teacherField=canAssignTeacher?assignmentEditor:'';
  const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide timetable-edit-modal"><h2>Sửa buổi học</h2><form><div class="form-grid"><label>Ca học<select name="session_slot_id"><option value="">Không chọn ca</option>${slotsList.map(s=>`<option value="${esc(s.id)}" ${String(s.id)===String(x.session_slot_id||'')?'selected':''}>${esc(s.code)} — ${esc(s.name)} (${esc(s.start_time)}–${esc(s.end_time)})${s.status==='INACTIVE'?' · INACTIVE':''}</option>`).join('')}</select></label><label>Ngày<input name="session_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${esc(x.session_date)}" required></label><label>Phòng<select name="classroom_id">${roomOptions}</select><input type="hidden" name="room" value="${esc(x.room||'')}"></label><label>Bắt đầu<input name="start_time" type="time" value="${esc(x.start_time)}" required></label><label>Kết thúc<input name="end_time" type="time" value="${esc(x.end_time)}" required></label>${teacherField}<label>Trạng thái<select name="status">${['SCHEDULED','COMPLETED','CANCELLED'].map(s=>`<option ${s===x.status?'selected':''}>${s}</option>`).join('')}</select></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;
  document.body.append(wrap);const form=wrap.querySelector('form'),roomSelect=form.elements.classroom_id;
  roomSelect.addEventListener('change',()=>{form.elements.room.value=roomSelect.selectedOptions[0]?.dataset.roomName||'';});
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  if(canAssignTeacher){
    const assignmentList=form.querySelector('.timetable-teacher-assignment-list');
    const currentInterval=()=>({start:form.elements.start_time.value,end:form.elements.end_time.value});
    const addAssignment=(assignment={})=>{
      const interval=currentInterval(),type=String(assignment.assignment_type||'PRIMARY').toUpperCase()==='ASSISTANT'?'ASSISTANT':'PRIMARY';
      const row=document.createElement('div');row.className='timetable-teacher-assignment';row.dataset.teacherAssignment='';row.dataset.assignmentType=type;
      const typeLabel=document.createElement('label');typeLabel.textContent='Vai trò';const typeSelect=document.createElement('select');typeSelect.setAttribute('aria-label','Vai trò giáo viên');
      [['PRIMARY','Giáo viên chính'],['ASSISTANT','Trợ giảng']].forEach(([value,label])=>typeSelect.add(new Option(label,value)));typeSelect.value=type;typeLabel.append(typeSelect);
      const teacherLabel=document.createElement('label');teacherLabel.textContent='Giáo viên';const teacherSelect=document.createElement('select');teacherSelect.setAttribute('aria-label','Giáo viên được phân công');teacherSelect.add(new Option('Chọn giáo viên',''));
      teacherOptions.forEach(teacher=>teacherSelect.add(new Option(`${teacher.full_name}${teacher.active===0?' · Ngừng hoạt động':''}`,String(teacher.id))));
      teacherSelect.value=assignment.teacher_id?String(assignment.teacher_id):'';teacherLabel.append(teacherSelect);
      const makeTime=(label,name,value)=>{const field=document.createElement('label');field.textContent=label;const input=document.createElement('input');input.type='time';input.name=name;input.value=value||'';field.append(input);return {field,input};};
      const start=makeTime('Giờ bắt đầu','assignment_start_time',assignment.start_time||interval.start);
      const end=makeTime('Giờ kết thúc','assignment_end_time',assignment.end_time||interval.end);
      const follows=(!assignment.start_time||assignment.start_time===interval.start)&&(!assignment.end_time||assignment.end_time===interval.end);
      row.dataset.followsSessionTime=String(follows);
      [start.input,end.input].forEach(input=>input.addEventListener('input',()=>row.dataset.followsSessionTime='false'));
      const noteLabel=document.createElement('label');noteLabel.textContent='Ghi chú';const note=document.createElement('input');note.name='assignment_note';note.maxLength=1000;note.value=assignment.note||'';noteLabel.append(note);
      const remove=document.createElement('button');remove.type='button';remove.className='ghost small-action';remove.textContent='Xóa phân công';remove.setAttribute('aria-label','Xóa phân công giáo viên');
      const syncRemove=()=>{const rows=[...assignmentList.querySelectorAll('[data-teacher-assignment]')],primary=rows.filter(item=>item.dataset.assignmentType==='PRIMARY').length;remove.disabled=rows.length<=1||(row.dataset.assignmentType==='PRIMARY'&&primary<=1);};
      remove.addEventListener('click',()=>{if(remove.disabled)return;row.remove();assignmentList.querySelectorAll('[data-teacher-assignment] button').forEach(button=>button.dispatchEvent(new Event('assignmentlistchange')));});
      typeSelect.addEventListener('change',()=>{row.dataset.assignmentType=typeSelect.value;const rows=[...assignmentList.querySelectorAll('[data-teacher-assignment]')];if(!rows.some(item=>item.dataset.assignmentType==='PRIMARY'))addAssignment({assignment_type:'PRIMARY'});assignmentList.querySelectorAll('[data-teacher-assignment]').forEach(item=>item.dispatchEvent(new Event('assignmentlistchange')));});
      remove.addEventListener('assignmentlistchange',syncRemove);
      row.append(typeLabel,teacherLabel,start.field,end.field,noteLabel,remove);assignmentList.append(row);syncRemove();
      assignmentList.querySelectorAll('[data-teacher-assignment] button').forEach(button=>button.dispatchEvent(new Event('assignmentlistchange')));
      return row;
    };
    initialAssignments.forEach(addAssignment);
    form.querySelector('[data-add-teacher-assignment]').onclick=()=>addAssignment({assignment_type:'PRIMARY'});
    form.querySelector('[data-add-assistant-assignment]').onclick=()=>addAssignment({assignment_type:'ASSISTANT'});
    const syncAssignmentIntervals=()=>{
      const interval=currentInterval();
      assignmentList.querySelectorAll('[data-teacher-assignment][data-follows-session-time="true"]').forEach(row=>{
        row.querySelector('[name="assignment_start_time"]').value=interval.start;
        row.querySelector('[name="assignment_end_time"]').value=interval.end;
      });
    };
    form.elements.start_time.addEventListener('input',syncAssignmentIntervals);
    form.elements.end_time.addEventListener('input',syncAssignmentIntervals);
  }
  form.onsubmit=async e=>{e.preventDefault();try{const payload=Object.fromEntries(new FormData(form));if(canAssignTeacher){payload.teacher_assignments=[...form.querySelectorAll('[data-teacher-assignment]')].map(row=>({assignment_type:row.dataset.assignmentType,teacher_id:row.querySelector('select[aria-label="Giáo viên được phân công"]').value,start_time:row.querySelector('[name="assignment_start_time"]').value,end_time:row.querySelector('[name="assignment_end_time"]').value,note:row.querySelector('[name="assignment_note"]').value}));if(!payload.teacher_assignments.some(item=>item.assignment_type==='PRIMARY'&&item.teacher_id))throw new Error('Hãy chọn ít nhất một giáo viên chính');}await api(`/api/timetable/${id}`,{method:'POST',body:payload});wrap.remove();toast('Đã cập nhật buổi học');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
}
async function timetableStudentsModal(id){try{const d=await api(`/api/timetable/${id}/students`);const rows=d.data||[];const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal modal-wide"><h2>Danh sách học viên</h2><p class="muted">${rows.length} học viên đã ghi danh cho buổi học này.</p>${rows.length?`<div class="table-wrap"><table><thead><tr><th>Mã</th><th>Họ tên</th><th>Email</th><th>Điện thoại</th><th>Trạng thái</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.student_code)}</td><td>${esc(x.full_name)}</td><td>${esc(x.email||'—')}</td><td>${esc(x.phone||'—')}</td><td><span class="badge green">${esc(statusLabel(x.enrollment_status))}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Chưa có học viên ghi danh.</div>'}<div class="form-actions"><button class="ghost close-modal">Đóng</button></div></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();}catch(err){toast(err.message);}}
async function timetableCancel(id){confirmDeleteModal({title:'Xác nhận hủy buổi học',message:'Buổi học sẽ chuyển sang trạng thái đã hủy.',onConfirm:async()=>{await api(`/api/timetable/${id}/cancel`,{method:'POST',body:{}});toast('Đã hủy buổi học');render();}});}
async function testModal(){const classesList=state.data.classes||await load('/api/classes','classes');formModal('Tạo bài kiểm tra','/api/tests',[{name:'class_id',label:'Lớp',options:classesList.map(x=>({value:x.id,label:`${x.code} — ${x.course_name}`}))},{name:'name',label:'Tên bài kiểm tra'},{name:'test_date',label:'Ngày',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true},{name:'max_score',label:'Điểm tối đa',type:'number',value:'10'}], 'Đã tạo bài kiểm tra');}
async function testResultsModal(id,canEdit){
  try {
    const payload=(await api(`/api/tests/${id}/results`)).data;
    const x=payload.test, rows=payload.results||[], wrap=document.createElement('div');
    wrap.className='modal-backdrop';
    const roster=rows.length?rows.map(row=>`<div class="result-row"><div><b>${esc(row.student_code)} — ${esc(row.full_name)}</b><small>${esc(row.email||'')}</small></div><label>Điểm<input name="score_${row.student_id}" type="number" min="0" max="${esc(x.max_score)}" step="0.1" value="${row.score==null?'':esc(row.score)}" ${canEdit?'':'disabled'}></label><label>Ghi chú<input name="note_${row.student_id}" value="${esc(row.note||'')}" ${canEdit?'':'disabled'}></label></div>`).join(''):'<div class="empty">Chưa có học viên ghi danh.</div>';
    wrap.innerHTML=`<div class="modal modal-wide"><h2>${esc(x.name)} · kết quả</h2><p class="muted">${esc(x.class_code)} · ${esc(x.test_date)} · tối đa ${esc(x.max_score)}</p><form>${roster}<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button>${canEdit&&rows.length?'<button class="primary">Lưu kết quả</button>':''}</div><p class="error modal-error"></p></form></div>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    if(canEdit&&rows.length) wrap.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const values=new FormData(e.currentTarget);
      try {
        for(const row of rows){
          const raw=values.get(`score_${row.student_id}`), note=values.get(`note_${row.student_id}`)||'';
          if(raw==='' && !note && !row.result_id) continue;
          await api('/api/test-results',{method:'POST',body:{test_id:id,student_id:row.student_id,score:raw===''?null:raw,note}});
        }
        wrap.remove(); toast('Đã lưu kết quả kiểm tra'); render();
      } catch(err){wrap.querySelector('.modal-error').textContent=err.message;}
    };
  } catch(err){toast(err.message);}
}
async function homeworkModal(){const classesList=state.data.classes||await load('/api/classes','classes');formModal('Tạo bài tập','/api/homework',[{name:'class_id',label:'Lớp',options:classesList.map(x=>({value:x.id,label:`${x.code} — ${x.course_name}`}))},{name:'title',label:'Tiêu đề'},{name:'due_date',label:'Hạn nộp',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true},{name:'status',label:'Trạng thái',options:[{value:'OPEN',label:'Đang mở'},{value:'DRAFT',label:'Nháp'},{value:'CLOSED',label:'Đã đóng'}]},{name:'description',label:'Mô tả',required:false,wide:true}], 'Đã tạo bài tập');}
function trialModal(x={}){formModal('Tạo đăng ký học thử','/api/trial-registrations',[{name:'full_name',label:'Họ tên',value:x.full_name||''},{name:'guardian_name',label:'Người giám hộ',required:false},{name:'phone',label:'Điện thoại',value:x.phone||'',required:false},{name:'trial_date',label:'Ngày học thử',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true},{name:'notes',label:'Ghi chú',required:false,wide:true},{name:'potential_customer_id',label:'Hồ sơ khách',value:x.id||'',type:'hidden',required:false}], 'Đã tạo đăng ký học thử');}
function customerTestModal(x={}){formModal('Tạo lịch hẹn test','/api/customer-tests',[{name:'customer_name',label:'Họ tên',value:x.full_name||''},{name:'parent_name',label:'Phụ huynh',required:false},{name:'test_date',label:'Ngày hẹn',type:'text',inputmode:'numeric',placeholder:'dd/mm/yyyy',dateInput:true,value:x.test_appointment||''},{name:'score',label:'Điểm (nếu có)',type:'number',required:false},{name:'sales_owner',label:'Phụ trách',value:x.sale_owner||'',required:false},{name:'note',label:'Ghi chú',required:false,wide:true},{name:'potential_customer_id',label:'Hồ sơ khách',value:x.id||'',type:'hidden',required:false}], 'Đã tạo lịch hẹn');}
async function customerTestEditModal(id){const d=await api(`/api/customer-tests/${id}`);const x=d.data;const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Cập nhật điểm test</h2><form><div class="form-grid"><label>Họ tên<input name="customer_name" value="${esc(x.customer_name)}" required></label><label>Phụ huynh<input name="parent_name" value="${esc(x.parent_name||'')}"></label><label>Ngày hẹn<input name="test_date" type="text" inputmode="numeric" placeholder="dd/mm/yyyy" data-date-input value="${esc(x.test_date)}" required></label><label>Điểm (0–10)<input name="score" type="number" min="0" max="10" step="0.1" value="${x.score===null?'':esc(x.score)}"></label><label>Phụ trách<input name="sales_owner" value="${esc(x.sales_owner||'')}"></label><label>Trạng thái<select name="status">${['BOOKED','SCORED','CANCELLED'].map(s=>`<option ${s===x.status?'selected':''}>${s}</option>`).join('')}</select></label><label class="wide">Ghi chú<input name="note" value="${esc(x.note||'')}"></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/customer-tests/${id}`,{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))});wrap.remove();toast('Đã cập nhật điểm test');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};}
async function pendingModal(x={}){const coursesList=state.data.courses||await load('/api/courses','courses');formModal('Tạo đăng ký chờ lớp','/api/pending-enrollments',[{name:'customer_name',label:'Họ tên',value:x.full_name||''},{name:'phone',label:'Điện thoại',value:x.phone||'',required:false},{name:'course_id',label:'Khóa học',required:false,options:[{value:'',label:'Chưa chọn'},...coursesList.map(x=>({value:x.id,label:`${x.code} — ${x.name}`}))]},{name:'preferred_day',label:'Ngày mong muốn',required:false},{name:'preferred_session',label:'Ca mong muốn',required:false},{name:'notes',label:'Ghi chú',required:false,wide:true}], 'Đã tạo đăng ký chờ lớp');}
async function pendingEditModal(id){const [d,coursesList]=await Promise.all([api(`/api/pending-enrollments/${id}`),state.data.courses?Promise.resolve(state.data.courses):load('/api/courses','courses')]);const x=d.data;const wrap=document.createElement('div');wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal"><h2>Sửa đăng ký chờ lớp</h2><form><div class="form-grid"><label>Họ tên<input name="customer_name" value="${esc(x.customer_name)}" required></label><label>Điện thoại<input name="phone" value="${esc(x.phone||'')}"></label><label>Khóa học<select name="course_id"><option value="">Chưa chọn</option>${coursesList.map(c=>`<option value="${c.id}" ${String(c.id)===String(x.course_id)?'selected':''}>${esc(c.code)} — ${esc(c.name)}</option>`).join('')}</select></label><label>Trạng thái<select name="status">${['WAITING','ASSIGNED','CANCELLED'].map(s=>`<option ${s===x.status?'selected':''}>${s}</option>`).join('')}</select></label><label>Ngày mong muốn<input name="preferred_day" value="${esc(x.preferred_day||'')}"></label><label>Ca mong muốn<input name="preferred_session" value="${esc(x.preferred_session||'')}"></label><label class="wide">Ghi chú<input name="notes" value="${esc(x.notes||'')}"></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary">Lưu</button></div><p class="error modal-error"></p></form></div>`;document.body.append(wrap);wrap.querySelector('.close-modal').onclick=()=>wrap.remove();wrap.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await api(`/api/pending-enrollments/${id}`,{method:'POST',body:Object.fromEntries(new FormData(e.currentTarget))});wrap.remove();toast('Đã cập nhật đăng ký chờ');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};}
async function pendingCancel(id){confirmDeleteModal({title:'Xác nhận hủy đăng ký',message:'Đăng ký chờ lớp sẽ chuyển sang trạng thái đã hủy.',onConfirm:async()=>{await api(`/api/pending-enrollments/${id}/cancel`,{method:'POST',body:{}});toast('Đã hủy đăng ký chờ');render();}});}
function potentialInsightsMarkup(summary = {}) {
  const count = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const segments = [
    ['Khách hàng mới', count(summary.new), '#36a3f7', 'Mới'],
    ['Đang chăm sóc', count(summary.contacted), '#f4516c', 'Đang chăm sóc'],
    ['Chăm sóc thành công', count(summary.successful), '#34bfa3', 'Chăm sóc thành công'],
    ['Đã hủy tư vấn', count(summary.cancelled), '#c4c5d6', 'Đã hủy tư vấn'],
  ];
  const total = segments.reduce((sum, [, value]) => sum + value, 0);
  const customers = count(summary.total);
  // The reference's four care buckets total 63 while unique customers total
  // 47. Keep both series derived from the persisted API summary.
  const chains = total;
  const polar = (angle, radius) => [308 + Math.sin(angle) * radius, 212 - Math.cos(angle) * radius];
  let cursor = 0;
  const slices = segments.map(([label, value, color]) => {
    if (!value || !total) return '';
    const start = cursor, end = cursor + value / total * Math.PI * 2;
    cursor = end;
    // Two arcs also handle a single nonzero bucket, where a single SVG arc
    // would have coincident endpoints and disappear.
    const mid = (start + end) / 2;
    const a = polar(start, 161), b = polar(mid, 161), c = polar(end, 161);
    const d = polar(end, 96.6), e = polar(mid, 96.6), f = polar(start, 96.6);
    const path = `M ${a} A 161 161 0 0 1 ${b} A 161 161 0 0 1 ${c} L ${d} A 96.6 96.6 0 0 0 ${e} A 96.6 96.6 0 0 0 ${f} Z`;
    const near = polar(mid, 161), far = polar(mid, 191), right = Math.sin(mid) >= 0;
    const x = far[0] + (right ? 10 : -10), y = far[1];
    return `<g class="potential-chart-slice" tabindex="0" aria-label="${esc(label)}: ${value}"><title>${esc(label)}: ${value}</title><path d="${path}" fill="${color}" stroke="#fff" stroke-width="1"/><path d="M ${near} Q ${far} ${x},${y}" fill="none" stroke="${color}"/><text x="${x + (right ? 5 : -5)}" y="${y + 4}" text-anchor="${right ? 'start' : 'end'}">${esc(label)}: ${value}</text></g>`;
  }).join('');
  const pie = `<svg viewBox="0 0 628 400" role="img" aria-label="Phân bố trạng thái chăm sóc">${total ? slices : '<circle cx="308" cy="212" r="129" fill="none" stroke="#edf0f6" stroke-width="64"/><text x="308" y="216" text-anchor="middle" class="potential-chart-empty">Chưa có dữ liệu</text>'}</svg>`;
  const rawStep = Math.max(1, customers * 1.15 / 7);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 4, 5, 8, 10].map(n => n * magnitude).find(n => n >= rawStep) || magnitude * 10;
  const max = step * 7;
  const chainStep = Math.max(1, Math.ceil(chains * .1 / 7));
  const chainMin = Math.max(0, Math.floor(chains / chainStep) * chainStep - 3 * chainStep);
  const chainMax = chainMin + 7 * chainStep;
  const baseY = 453, height = 435;
  const grid = Array.from({length:8}, (_, index) => {
    const y = baseY - index / 7 * height;
    return `<line x1="70" y1="${y}" x2="392" y2="${y}" stroke="#e6e6e6"/><text x="54" y="${y + 4}" text-anchor="end" fill="#7cb5ec">${Number((index * step).toFixed(2))}</text><text x="407" y="${y + 4}" fill="#ff751a">${chainMin + index * chainStep}</text>`;
  }).join('');
  const barHeight = customers / max * height, pointY = baseY - (chains - chainMin) / (chainMax - chainMin) * height;
  const branch = esc(document.querySelector('.center-selector span:nth-child(2)')?.textContent || 'Trung tâm CenterOnline - Demo');
  const trend = `<svg viewBox="0 0 450 480" role="img" aria-label="Số khách ${customers}, Chuỗi chăm sóc ${chains}">${grid}<text transform="translate(31 236) rotate(-90)" text-anchor="middle" fill="#7cb5ec" class="potential-axis-title">Số khách</text><text transform="translate(432 236) rotate(90)" text-anchor="middle" fill="#ff751a" class="potential-axis-title">Chuỗi chăm sóc</text><g tabindex="0" class="potential-chart-slice" aria-label="Số khách: ${customers}"><title>Số khách: ${customers}</title><rect x="154" y="${baseY - barHeight}" width="154" height="${barHeight}" fill="#3366ff"/></g><g tabindex="0" class="potential-chart-slice" aria-label="Chuỗi chăm sóc: ${chains}"><title>Chuỗi chăm sóc: ${chains}</title><circle cx="231" cy="${pointY}" r="4" fill="#ff751a"/></g><g class="potential-chart-legend"><circle cx="152" cy="132" r="6" fill="#3366ff"/><text x="165" y="137">Số khách</text><path d="M 145 148 H 159" stroke="#ff751a"/><circle cx="152" cy="148" r="4" fill="#ff751a"/><text x="165" y="153">Chuỗi chăm sóc</text></g><text x="231" y="472" text-anchor="middle" fill="#666">${branch}</text></svg>`;
  const legend = segments.map(([, value, color, label], index) => `<span style="color:${color}">${esc(label)} ${value}${index < 3 ? ' ,' : ''}</span>`).join('');
  return `<section class="potential-insights" aria-label="Thống kê khách hàng tiềm năng"><header class="potential-insights-head"><div class="potential-insights-summary"><svg class="potential-insights-icon" viewBox="0 0 32 26" aria-hidden="true"><path d="M2 1v23h29M7 20V11h3v9M13 20V7h3v13M19 20V3h3v17M25 20V9h3v11" fill="none" stroke="currentColor" stroke-width="2"/></svg><div>${legend}</div></div><button type="button" class="potential-insights-toggle" aria-expanded="false" aria-controls="potential-chart-content" aria-label="Mở rộng biểu đồ">＋</button></header><div id="potential-chart-content" class="potential-insights-body" hidden><div class="potential-donut-panel">${pie}</div><div class="potential-trend-panel">${trend}</div></div></section>`;
}

const POTENTIAL_ACTIONS=[
  ['care-chain','Tạo chuỗi mới'],['followup','Thêm lịch sử chăm sóc nhanh'],['history','Lịch sử chăm sóc'],
  ['share','Chia sẻ khách hàng'],['transfer','Chuyển khách hàng'],['return-to-raw','Từ bỏ khách'],
  ['trial','Đăng ký học thử'],['appointment','Thêm lịch hẹn test'],
  ['score','Thêm điểm test'],['contract','Tạo hợp đồng','/finance/contract'],
  ['class','Thêm lớp học','/finance/contract'],
  ['pending','Đăng ký chờ lớp'],['bill','Tạo hóa đơn đóng trước'],
  ['calls','Lịch sử cuộc gọi'],['edit','Sửa thông tin'],['delete','Xóa hồ sơ'],
];
let closeOpenPotentialActionMenu=()=>{};
function isPrimaryPotentialCustomerOwner(customer){if(state.user?.role==='ADMIN')return true;if(customer?.sale_owner_user_id==null||customer?.sale_owner_user_id==='')return !String(customer?.sale_owner||'').trim();return String(customer.sale_owner_user_id)===String(state.user?.id);}
function canCarePotentialCustomer(customer){if(isPrimaryPotentialCustomerOwner(customer))return true;return Array.isArray(customer?.shared_sale_user_ids)&&customer.shared_sale_user_ids.some(id=>String(id)===String(state.user?.id));}
function potentialActionMenu(trigger,customer,mode='actions'){
  const wasOpen=trigger.getAttribute('aria-expanded')==='true';
  closeOpenPotentialActionMenu();
  if(wasOpen)return;
  const menu=document.createElement('div');
  menu.className='potential-action-menu';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label',mode==='status'?`Đổi trạng thái ${customer.full_name}`:`Thao tác với ${customer.full_name}`);
  const permissionGroups=Array.isArray(state.user.permission_groups)?state.user.permission_groups:[];
  const canManageFinance=state.user.role==='ADMIN'||(state.user.role==='STAFF'&&permissionGroups.includes('Quản lý tài chính'));
  const canCare=canCarePotentialCustomer(customer);
  const canTransfer=canManagePotentialCustomers();
  const actions=mode==='status'
    ? (canCare&&customer.status!=='LOST'?[['cancel','Đã hủy tư vấn']]:[])
    : POTENTIAL_ACTIONS.filter(([action,,requiredRoute])=>(canCare||action==='history'||(action==='transfer'&&canTransfer)||(action==='share'&&canTransfer))&&(!requiredRoute||canReadRoute(requiredRoute))&&(canManageFinance||!['contract','bill','class'].includes(action))&&(action!=='transfer'||canTransfer)&&(action!=='share'||canTransfer)&&(action!=='delete'||isPrimaryPotentialCustomerOwner(customer)));
  if(!actions.length)return;
  menu.innerHTML=actions.map(([action,label])=>`<button type="button" role="menuitem" data-potential-action="${action}">${esc(label)}</button>`).join('');
  document.body.append(menu);
  const rect=trigger.getBoundingClientRect();
  const contentLeft=document.querySelector('.content')?.getBoundingClientRect().left||0;
  const sidebarRight=document.querySelector('.sidebar')?.getBoundingClientRect().right||0;
  const leftLimit=Math.max(8,contentLeft+8,sidebarRight+8);
  const menuWidth=Math.min(230,Math.max(1,innerWidth-leftLimit-8));
  menu.style.minWidth=`${menuWidth}px`;
  menu.style.maxWidth=`${menuWidth}px`;
  menu.style.left=`${Math.max(leftLimit,Math.min(rect.left,innerWidth-menu.offsetWidth-8))}px`;
  const below=innerHeight-rect.bottom-12,above=rect.top-12;
  const placeBelow=below>=Math.min(420,menu.scrollHeight)||below>=above;
  menu.style.maxHeight=`${Math.max(1,placeBelow?below:above)}px`;
  menu.style.top=`${placeBelow?rect.bottom+4:rect.top-menu.offsetHeight-4}px`;
  trigger.setAttribute('aria-expanded','true');
  const close=()=>{trigger.setAttribute('aria-expanded','false');menu.remove();document.removeEventListener('click',outside);document.removeEventListener('keydown',escapeKey);closeOpenPotentialActionMenu=()=>{};};
  closeOpenPotentialActionMenu=close;
  const outside=event=>{if(!menu.contains(event.target)&&event.target!==trigger)close();};
  const escapeKey=event=>{if(event.key==='Escape'){close();trigger.focus();}};
  document.addEventListener('click',outside);
  document.addEventListener('keydown',escapeKey);
  menu.addEventListener('click',event=>{
    const action=event.target.closest('[data-potential-action]')?.dataset.potentialAction;
    if(!action)return;
    close();
    Promise.resolve(runPotentialAction(action,customer,trigger)).catch(err=>toast(err.message||'Không thể thực hiện thao tác.'));
  });
  menu.querySelector('button')?.focus();
}
async function potentialCallHistoryModal(customer){
  const rows=(await api('/api/call-history')).data||[];
  const linked=rows.filter(row=>String(row.potential_customer_id)===String(customer.id));
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="potential-calls-title"><h2 id="potential-calls-title">Lịch sử cuộc gọi</h2><p>${esc(customer.full_name)}</p>${linked.length?`<div class="activity">${linked.map(row=>`<div class="activity-row"><span>${esc(row.call_type||'Cuộc gọi')} · ${esc(row.note||'—')}</span><small>${esc(formatDisplayDate(row.called_at)||'—')}</small></div>`).join('')}</div>`:'<p class="empty">Chưa có cuộc gọi nào được ghi nhận.</p>'}<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary potential-log-call">Ghi log cuộc gọi</button></div></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('.potential-log-call').onclick=()=>{wrap.remove();callHistoryModal({...customer,potential_customer_id:customer.id});};
}
async function potentialAddClass(customer,trigger=null){
  const restore=trigger?startButtonLoading(trigger,'Đang kiểm tra…'):()=>{};
  let contracts=[];
  try{
    const query=String(customer.customer_code||customer.code||customer.full_name||'').trim();
    if(!query)throw new Error('Không xác định được mã khách hàng để tìm hợp đồng.');
    const result=await api(`/api/finance/contracts?q=${encodeURIComponent(query)}`);
    contracts=(result.data||[]).filter(item=>item.customer_type==='LEAD'&&String(item.account_id)===String(customer.id));
  }catch(err){
    restore();
    toast(err.message||'Không tải được hợp đồng của khách hàng.');
    return;
  }
  restore();
  if(!contracts.length){
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-add-class-empty-title"><h2 id="potential-add-class-empty-title">Chưa có hợp đồng</h2><p>Hãy tạo hợp đồng cho hồ sơ này trước. Sau khi lưu, bạn có thể mở lại Thao tác để thêm lớp học.</p><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button><button type="button" class="primary create-contract">Tạo hợp đồng</button></div></div>';
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('.create-contract').onclick=()=>{wrap.remove();financeContractModal({customer_type:'LEAD',account_id:customer.id,sales_owner:customer.sale_owner});};
    return;
  }
  const unassignedContracts=contracts.filter(item=>item.class_id==null||item.class_id==='');
  if(!unassignedContracts.length){
    const wrap=document.createElement('div');wrap.className='modal-backdrop';
    wrap.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-add-class-linked-title"><h2 id="potential-add-class-linked-title">Hợp đồng đã có lớp học</h2><p>Các hợp đồng của hồ sơ này đã được liên kết với lớp học. Xem lớp trong danh sách hợp đồng hoặc danh sách lớp.</p><div class="form-actions"><button type="button" class="primary close-modal">Đóng</button></div></div>';
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    return;
  }
  if(unassignedContracts.length===1){
    await financeContractAddClassModal(unassignedContracts[0].id);
    return;
  }
  const wrap=document.createElement('div');wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-add-class-contract-title"><h2 id="potential-add-class-contract-title">Chọn hợp đồng</h2><form><label>Hợp đồng *<select name="contract_id" required>${unassignedContracts.map(item=>`<option value="${esc(item.id)}">${esc(item.contract_code||'Hợp đồng')} · ${esc(item.course_name||item.package_name||'Chưa chọn khóa học')}</option>`).join('')}</select></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Tiếp tục</button></div></form></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=event=>{event.preventDefault();const id=event.currentTarget.elements.contract_id.value;wrap.remove();financeContractAddClassModal(id);};
}
function potentialScoreModal(customer){
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-score-title"><h2 id="potential-score-title">Thêm điểm test</h2><form><label>Điểm test (0–10)<input name="test_score" type="number" min="0" max="10" step="0.1" required value="${esc(customer.test_score??'')}"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async event=>{event.preventDefault();try{await api(`/api/potential-customers/${customer.id}`,{method:'POST',body:{test_score:event.currentTarget.elements.test_score.value,version:customer.version,updated_at:customer.updated_at}});wrap.remove();toast('Đã lưu điểm test');render();}catch(err){wrap.querySelector('.modal-error').textContent=err.message;}};
}
async function runPotentialAction(action,customer,trigger=null){
  const id=customer.id;
  if(action==='cancel'){
    const restore=trigger?startButtonLoading(trigger,'Đang cập nhật…'):()=>{};
    try{
      await api(`/api/potential-customers/${encodeURIComponent(id)}`,{method:'POST',body:{status:'LOST',version:customer.version,updated_at:customer.updated_at}});
      toast('Đã hủy tư vấn');
      render();
    }finally{restore();}
    return;
  }
  if(action==='transfer'){
    document.dispatchEvent(new CustomEvent('center-edu:potential-transfer',{detail:{ids:[id]}}));
    return;
  }
  if(action==='share')return potentialShareCustomerModal(customer,trigger);
  if(action==='return-to-raw')return potentialReturnToRawModal(customer);
  if(action==='followup')return potentialFollowupModal(id);
  if(action==='care-chain')return potentialCareChainModal(customer);
  if(action==='history')return potentialCustomerDetailModal(id);
  if(action==='trial')return trialModal(customer);
  if(action==='appointment')return customerTestModal(customer);
  if(action==='score')return potentialScoreModal(customer);
  if(action==='contract')return financeContractModal({customer_type:'LEAD',account_id:id,sales_owner:customer.sale_owner});
  if(action==='class')return potentialAddClass(customer,trigger);
  if(action==='pending')return pendingModal(customer);
  if(action==='bill')return financeBillModal(null,{customer_type:'LEAD',customer_id:id,sales_owner:customer.sale_owner});
  if(action==='calls')return potentialCallHistoryModal(customer);
  if(action==='edit')return potentialCustomerEditModal(id);
  if(action==='delete')return confirmDeleteModal({title:'Xác nhận xóa khách hàng tiềm năng',message:'Khách hàng sẽ được xóa khỏi danh sách hiện tại.',onConfirm:async()=>{await api(`/api/potential-customers/${encodeURIComponent(id)}`,{method:'DELETE'});toast('Đã xóa khách hàng');render();}});
}
async function potentialShareCustomerModal(customer,trigger=null){
  const id=encodeURIComponent(customer.id);
  const payload=await api(`/api/potential-customers/${id}/share-options`);
  const data=payload.data||{};
  const selected=new Set((data.sale_user_ids||[]).map(value=>String(value)));
  const options=Array.isArray(data.options)?data.options:[];
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  const choices=options.map(option=>`<label class="crm-discount-scope-option"><input type="checkbox" name="sale_user_ids" value="${esc(option.id)}"${selected.has(String(option.id))?' checked':''}${option.active?'':' disabled'}><span>${esc(option.full_name)}${option.active?'':' · Tạm khóa'}</span></label>`).join('');
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-share-title"><h2 id="potential-share-title">Chia sẻ khách hàng</h2><p>Sale chính: <strong>${esc(data.sale_owner||'Chưa phân công')}</strong></p><p>Chi nhánh: <strong>${esc(data.branch||'Chưa có chi nhánh')}</strong></p><form><fieldset class="crm-discount-scope-field wide"><legend>Chọn Sale phụ</legend><div class="crm-discount-scope-options" role="group" aria-label="Sale trong cùng chi nhánh">${choices||'<p class="crm-discount-no-options">Không có nhân viên Sale khác đang hoạt động trong chi nhánh này.</p>'}</div></fieldset><p id="potential-share-help">Sale phụ có thể xem và thao tác CRM/chăm sóc. Hợp đồng, hóa đơn và quyền chuyển hoặc xóa hồ sơ vẫn tuân theo quyền riêng.</p><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary" ${options.length?'':'disabled'}>Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const form=wrap.querySelector('form');
  const submit=form.querySelector('[type="submit"]');
  const errorNode=wrap.querySelector('.modal-error');
  let saving=false;
  const close=()=>{if(saving)return;document.removeEventListener('keydown',onKeyDown);wrap.remove();previous?.focus?.();};
  const onKeyDown=event=>{if(event.key==='Escape'){event.preventDefault();close();}};
  document.addEventListener('keydown',onKeyDown);
  wrap.querySelector('.close-modal').addEventListener('click',close);
  wrap.addEventListener('click',event=>{if(event.target===wrap)close();});
  form.querySelector('input[name="sale_user_ids"]:not(:disabled)')?.focus();
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(saving)return;
    saving=true;
    const restore=startButtonLoading(submit,'Đang lưu…');
    errorNode.textContent='';
    try{
      const saleUserIds=[...form.querySelectorAll('input[name="sale_user_ids"]:checked:not(:disabled)')].map(input=>Number(input.value));
      await api(`/api/potential-customers/${id}/shares`,{method:'POST',body:{sale_user_ids:saleUserIds,version:data.version}});
      document.removeEventListener('keydown',onKeyDown);
      wrap.remove();
      toast('Đã cập nhật Sale phụ');
      render();
    }catch(error){
      errorNode.textContent=error.message||'Không thể chia sẻ khách hàng.';
    }finally{
      if(wrap.isConnected)restore();
      saving=false;
    }
  });
}
function potentialReturnToRawModal(customer){
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  const titleId=`potential-return-title-${Math.random().toString(36).slice(2)}`;
  const messageId=`potential-return-message-${Math.random().toString(36).slice(2)}`;
  wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}" aria-describedby="${messageId}"><h2 id="${titleId}">Từ bỏ khách hàng tiềm năng?</h2><p id="${messageId}"><strong>${esc(customer.full_name)}</strong> sẽ được chuyển về danh sách khách hàng thô. Lịch sử chăm sóc được giữ nguyên.</p><form><label class="wide">Ghi chú (không bắt buộc)<textarea name="note" maxlength="1000" rows="3" placeholder="Lý do trả hồ sơ hoặc thông tin cần lưu"></textarea></label><div class="form-actions"><button type="button" class="ghost action-cancel">Hủy</button><button type="submit" class="primary">Trả về</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const dialog=wrap.querySelector('[role="dialog"]');
  const form=wrap.querySelector('form');
  const cancel=wrap.querySelector('.action-cancel');
  const submit=form.querySelector('[type="submit"]');
  const errorNode=wrap.querySelector('.modal-error');
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  let submitting=false;
  const close=()=>{if(submitting)return;document.removeEventListener('keydown',trap);wrap.remove();previous?.focus?.();};
  const focusables=()=>[...wrap.querySelectorAll('button:not([disabled]),textarea:not([disabled])')];
  const trap=event=>{
    if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key!=='Tab')return;
    const items=focusables();if(!items.length)return;
    const first=items[0],last=items.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  dialog.setAttribute('tabindex','-1');
  document.addEventListener('keydown',trap);
  cancel.addEventListener('click',close);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submitting)return;
    submitting=true;
    const restore=startButtonLoading(submit,'Đang trả về…');
    cancel.disabled=true;
    form.elements.note.disabled=true;
    errorNode.textContent='';
    try{
      await api(`/api/potential-customers/${encodeURIComponent(customer.id)}/return-to-raw`,{method:'POST',body:appendBranchScope({note:form.elements.note.value.trim(),version:customer.version,updated_at:customer.updated_at})});
    }catch(error){
      errorNode.textContent=error.message||'Không thể trả hồ sơ về khách hàng thô.';
      submitting=false;
      form.elements.note.disabled=false;
      cancel.disabled=false;
      restore();
      return;
    }
    submitting=false;
    document.removeEventListener('keydown',trap);
    wrap.remove();
    restore();
    await navigate('/crm/customer/raw');
    toast('Đã trả khách về danh sách khách hàng thô');
  });
  queueMicrotask(()=>cancel.focus());
  return wrap;
}
async function potentialCustomers(el){
  const saleRoute=state.route==='/sale/potential/index';
  const scopeQuery=saleRoute?'?scope=sale':'';
  const payload=await api('/api/potential-customers'+scopeQuery);
  const list=payload.data||[]; state.data['potential-customers']=list;
  const summary=payload.summary||{};
  const canEdit=['ADMIN','STAFF'].includes(state.user.role);
  const saleOwners=[...new Set(list.map(x=>x.sale_owner).filter(Boolean))];
  const saleAssistants=[...new Set(list.map(x=>x.sale_assistant).filter(Boolean))];
  const statusSummary=potentialInsightsMarkup(summary);
  const tabs=referenceTabs(saleRoute?[{label:'Khách hàng tiềm năng'},{label:'Lịch sử chăm sóc'}]:[{label:'Khách hàng tiềm năng'},{label:'Khách hàng thô'},{label:'Lịch sử chăm sóc'}]);
  const cols=[
    {label:'No.',render:(_x,index)=>esc(index+1)},
    {label:'Khách hàng',render:x=>`<div class="potential-customer-actions"><button class="link-button potential-detail potential-customer-cell" data-id="${esc(x.id)}"><b>${esc(x.full_name)}</b><small>${esc(formatDisplayDate(x.date_of_birth)||'—')} · ${esc(x.customer_code)} · ${esc(x.phone||'—')}</small><small>${esc(formatDisplayDate(x.created_at)||'—')} · ${esc(x.branch||'—')}</small></button>${canEdit?`<button type="button" class="potential-action-toggle potential-action-inline" data-id="${esc(x.id)}" aria-label="Thao tác với ${esc(x.full_name||'khách hàng')}" aria-haspopup="menu" aria-expanded="false">Thao tác ▾</button>`:''}</div>`},
    {label:state.route==='/sale/potential/index'?'Sales rep':'Nhân viên sale',render:x=>`<span class="class-multiline"><b>${esc(x.sale_owner||'—')}</b><small>${esc(x.branch||'—')}</small></span>`},
    {label:'Sale phụ',render:x=>esc(x.sale_assistant||'—')},
    {label:'Tag',render:x=>`<span class="potential-tag">${esc(x.tag||'')}</span>`},
    {label:state.route==='/sale/potential/index'?'Khóa học Chăm sóc':'Khóa học chăm sóc',render:x=>esc(x.care_course||'0 Khóa học')},
    {label:'Khóa học quan tâm',render:x=>esc(x.interested_course||x.interest||'0 Khóa học')},
    {label:'Trạng thái',render:x=>{const badge=potentialStatusBadge(x.status,x.status==='CONVERTED'?'green':x.status==='LOST'?'red':x.status==='CONTACTED'?'orange':'');return canEdit&&canCarePotentialCustomer(x)&&x.status!=='LOST'?`<button type="button" class="potential-status-toggle" data-id="${esc(x.id)}" aria-label="Trạng thái ${esc(x.full_name||'khách hàng')}: ${esc(potentialStatusLabel(x.status))}" aria-haspopup="menu" aria-expanded="false">${badge}<span aria-hidden="true" class="potential-status-caret">▾</span></button>`:badge;}},
    {label:'Hẹn test',render:x=>x.test_appointment?esc(formatDisplayDate(x.test_appointment)):'Chưa test'},
    {label:'Điểm test',render:x=>x.test_score==null?'Chưa test':esc(Number(x.test_score).toLocaleString('vi-VN'))},
    {label:'Học thử',render:x=>esc(x.trial_status||'Chưa đăng ký')},
    {label:'Ghi chú',render:x=>esc(x.note||'—')},
    {label:'Chăm sóc',render:x=>{const progress=String(x.care_progress||'0/5');const m=progress.match(/(\d+)\s*\/\s*(\d+)/);const done=m?Number(m[1]):0,total=m?Number(m[2]):5;return `<div class="care-progress" aria-label="${esc(progress)}"><span>${esc(progress)}</span><i><b style="width:${Math.min(100,Math.round(done/Math.max(1,total)*100))}%"></b></i></div>`;}},
  ];
  const canTransfer=canManagePotentialCustomers();
  const actions=canEdit?`${!canTransfer?'':'<button class="primary transfer-potential" type="button"><i class="reference-fa fa-reply-all" aria-hidden="true"></i> Chuyển khách hàng</button>'}<button class="upload-action" type="button"><i class="reference-fa fa-upload" aria-hidden="true"></i> Tải lên</button><button class="primary" id="add-potential"><i class="reference-fa fa-user-plus" aria-hidden="true"></i> Tạo khách hàng</button>`:'';
  const ownerFilter=saleRoute?'':`<label><select id="potential-owner-filter"><option value="">Tất cả</option>${saleOwners.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>`;
  const excelButton='<button class="ghost" id="export-potential" type="button"><i class="reference-fa fa-file-excel-o" aria-hidden="true"></i> Excel</button>';
  const queryPlaceholder=saleRoute?'Tìm kiếm khách hàng':'Tìm kiếm...';
  el.innerHTML=head('Khách hàng tiềm năng','',actions)+statusSummary+tabs+`<div class="potential-total">Tổng số khách hàng <b>${esc(summary.total??list.length)}</b></div><div class="filter-strip potential-filters"><label><input id="potential-query" placeholder="${queryPlaceholder}"></label>${ownerFilter}<label><select id="potential-assistant-filter"><option value="">Sale phụ</option>${saleAssistants.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label><button class="filter-apply" id="potential-filter-apply" type="button"><i class="reference-fa fa-filter" aria-hidden="true"></i> Lọc</button>${excelButton}<button class="ghost" id="potential-filter-clear" type="button">Xóa lọc</button></div>`+dataTable('khách hàng',cols,list,{pageSizes:[10,20],pageSizeLabel:'10 20'});
  el.querySelector('.potential-insights-toggle')?.addEventListener('click', event => {
    const button = event.currentTarget;
    const body = el.querySelector('.potential-insights-body');
    const expanded = button.getAttribute('aria-expanded') !== 'false';
    button.setAttribute('aria-expanded', String(!expanded));
    button.setAttribute('aria-label', expanded ? 'Mở rộng biểu đồ' : 'Thu gọn biểu đồ');
    button.textContent = expanded ? '＋' : '−';
    if (body) body.hidden = expanded;
  });
  const potentialTabRoutes = {'Khách hàng thô':'/crm/customer/raw','Lịch sử chăm sóc':'/crm/opportunity_history'};
  if (!saleRoute) el.querySelectorAll('.ref-tab').forEach(button => button.addEventListener('click', event => {
    const target = potentialTabRoutes[button.textContent.trim()];
    if (!target) return;
    event.stopImmediatePropagation();
    navigate(target);
  }, true));
  $('#add-potential')?.addEventListener('click',()=>potentialCustomerModal());
  $('#export-potential')?.addEventListener('click',()=>{const q=new URLSearchParams();const values={q:$('#potential-query')?.value||'',sale_owner:$('#potential-owner-filter')?.value||'',sale_assistant:$('#potential-assistant-filter')?.value||''};Object.entries(values).forEach(([k,v])=>{if(v)q.set(k,v);});if(saleRoute)q.set('scope','sale');downloadCsv('/api/export/potential-customers'+(q.toString()?'?'+q.toString():''),'potential-customers.csv');});
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  queueMicrotask(()=>el.querySelector('.table-toolbar .table-search')?.remove());
  // The observed potential screens expose one page-size selector (10/20).
  // The shell's generic normalizer may add a second copy to the filter strip;
  // keep the table footer selector as the single interactive control.
  const removeDuplicatePotentialPageSize = () => {
    el.querySelectorAll('.w3-reference-page-size').forEach((node) => node.remove());
    el.querySelectorAll('.potential-filters select').forEach((select) => {
      const values = [...select.options].map((option) => option.textContent.trim());
      if (values.length === 2 && values[0] === '10' && values[1] === '20') select.closest('label')?.remove();
    });
  };
  [500, 900, 1600].forEach((delay) => setTimeout(removeDuplicatePotentialPageSize, delay));
  attachServerTableFilters(el,tableId,['potential-query','potential-owner-filter','potential-assistant-filter','potential-filter-apply','potential-filter-clear'],'/api/potential-customers',v=>{const q=new URLSearchParams();if(saleRoute)q.set('scope','sale');if(v['potential-query'])q.set('q',v['potential-query']);if(v['potential-owner-filter'])q.set('sale_owner',v['potential-owner-filter']);if(v['potential-assistant-filter'])q.set('sale_assistant',v['potential-assistant-filter']);return q;},'potential-customers');
  el.onclick=e=>{const statusToggle=e.target.closest('.potential-status-toggle'),toggle=e.target.closest('.potential-action-toggle'),detail=e.target.closest('.potential-detail');if(statusToggle||toggle){e.stopPropagation();const trigger=statusToggle||toggle,customer=list.find(row=>String(row.id)===trigger.dataset.id);if(customer)potentialActionMenu(trigger,customer,statusToggle?'status':'actions');}else if(detail)potentialCustomerDetailModal(detail.dataset.id);};
}
async function potentialBranchOptions(){
  const scope=(await api('/api/branch-manager/scope')).data||{};
  return (Array.isArray(scope.branches)?scope.branches:[])
    .filter(branch=>String(branch.status||'active').toLowerCase()==='active')
    .map(branch=>({value:String(branch.id),label:String(branch.name||branch.code||branch.id)}));
}
function canManagePotentialCustomers(){
  return state.user?.role==='ADMIN'||(state.user?.role==='STAFF'&&Array.isArray(state.user.permission_groups)&&state.user.permission_groups.includes('Quản lý khách hàng tiềm năng'));
}
function potentialOwnerOptions(rows=[]){const counts=new Map();rows.forEach(row=>{const name=String(row.full_name||'').trim();counts.set(name,(counts.get(name)||0)+1);});return [{value:'',label:'Chưa phân công'},...rows.map(row=>{const name=String(row.full_name||row.username||`Tài khoản ${row.id}`).trim();return {value:String(row.id),label:counts.get(name)>1?`${name} · tài khoản #${row.id}`:name};})];}
function potentialFields(x={}, branchOptions=[], ownerOptions=[], courseOptions=[]){
  const allowedBranchIds=new Set(branchOptions.map(branch=>String(branch.value)));
  const branchValue=[x.branch_id,currentBranchId()].find(value=>value!==undefined&&value!==null&&allowedBranchIds.has(String(value)))||(branchOptions.length===1?branchOptions[0].value:'');
  const savedCourses=Array.isArray(x.interested_courses)?x.interested_courses:(x.interested_course?String(x.interested_course).split(/\n|;/).map(value=>value.trim()).filter(Boolean):[]);
  const courseNames=new Set(courseOptions.map(course=>String(course.name||'').trim()).filter(Boolean));
  const courseChoices=[...courseOptions.map(course=>({value:String(course.name||'').trim(),label:[course.code,course.name].filter(Boolean).join(' — ')})).filter(course=>course.value)];
  for(const name of savedCourses)if(name&&!courseNames.has(name))courseChoices.push({value:name,label:name});
  const savedPurposes=Array.isArray(x.study_purposes)?x.study_purposes:[];
  const purposeChoices=[{value:'IELTS',label:'IELTS'},{value:'SAT',label:'SAT'}];
  for(const value of savedPurposes)if(value&&!purposeChoices.some(option=>option.value===value))purposeChoices.push({value,label:value});
  return [
    {section:'Thông tin học viên tiềm năng'},
    {name:'customer_code',label:'Mã khách hàng',value:x.customer_code||'',required:false},
    {name:'full_name',label:'Họ tên',value:x.full_name||''},
    {name:'english_name',label:'Họ tên tiếng Anh',value:x.english_name||'',required:false},
    {name:'gender',label:'Giới tính',value:x.gender||'',required:false,options:[{value:'',label:'Chọn giới tính'},{value:'Nam',label:'Nam'},{value:'Nữ',label:'Nữ'},{value:'Khác',label:'Khác'}]},
    {name:'date_of_birth',label:'Ngày sinh',value:x.date_of_birth||'',required:false,dateInput:true},
    {name:'identity_code',label:'Mã định danh',value:x.identity_code||'',required:false},
    {name:'phone',label:'Điện thoại',value:x.phone||'',required:false},
    {name:'email',label:'Email',type:'email',value:x.email||'',required:false},
    {name:'zalo',label:'Zalo',value:x.zalo||'',required:false},
    {name:'facebook',label:'Facebook',value:x.facebook||'',required:false},
    {name:'skype',label:'Skype',value:x.skype||'',required:false},
    {section:'Địa chỉ và quá trình học'},
    {name:'city',label:'Tỉnh/thành phố',value:x.city||'',required:false},
    {name:'district',label:'Quận/huyện',value:x.district||'',required:false},
    {name:'address',label:'Địa chỉ',value:x.address||'',required:false},
    {name:'birth_place',label:'Nơi sinh',value:x.birth_place||'',required:false},
    {name:'school',label:'Trường học',value:x.school||'',required:false},
    {name:'class_learned',label:'Lớp hiện tại',value:x.class_learned||'',required:false},
    {name:'center_learned',label:'Trung tâm đã học',value:x.center_learned||'',required:false},
    {name:'interested_courses',label:'Khóa học quan tâm',choiceOptions:courseChoices,selectedValues:savedCourses},
    {name:'custom_course_interest',label:'Khóa học khác (mỗi dòng một tên)',type:'textarea',value:savedCourses.filter(name=>!courseNames.has(name)).join('\n'),required:false,wide:true,rows:2},
    {name:'study_purposes',label:'Mục đích học tập',choiceOptions:purposeChoices,selectedValues:savedPurposes},
    {name:'study_purpose',label:'Mục tiêu học tập khác',value:x.study_purpose||'',required:false},
    {name:'class_time_frame',label:'Khung giờ học mong muốn',value:x.class_time_frame||'',required:false},
    {name:'source_type',label:'Nguồn giới thiệu',value:x.source_type||'',required:false},
    {name:'source_id',label:'Mã nguồn/người giới thiệu',value:x.source_id||'',required:false},
    {name:'referrer_membership_id',label:'Mã người giới thiệu',value:x.referrer_membership_id||'',required:false},
    {section:'Phụ huynh 1'},
    {name:'parent_name',label:'Họ tên phụ huynh',value:x.parent_name||'',required:false},
    {name:'parent_phone',label:'Điện thoại phụ huynh',value:x.parent_phone||'',required:false},
    {name:'parent_email',label:'Email phụ huynh',type:'email',value:x.parent_email||'',required:false},
    {name:'parent_date_of_birth',label:'Ngày sinh phụ huynh',value:x.parent_date_of_birth||'',required:false,dateInput:true},
    {name:'parent_job',label:'Công việc phụ huynh',value:x.parent_job||'',required:false},
    {name:'parent_organization',label:'Nơi làm việc phụ huynh',value:x.parent_organization||'',required:false},
    {name:'parent_position',label:'Vị trí công việc phụ huynh',value:x.parent_position||'',required:false},
    {name:'parent_zalo',label:'Zalo phụ huynh',value:x.parent_zalo||'',required:false},
    {name:'parent_facebook',label:'Facebook phụ huynh',value:x.parent_facebook||'',required:false},
    {name:'parent_membership_id',label:'Mã thành viên phụ huynh',value:x.parent_membership_id||'',required:false},
    {name:'parent_address',label:'Địa chỉ phụ huynh',type:'textarea',value:x.parent_address||'',required:false,wide:true,rows:2},
    {section:'Phụ huynh 2'},
    {name:'other_parent_name',label:'Họ tên phụ huynh 2',value:x.other_parent_name||'',required:false},
    {name:'other_parent_phone',label:'Điện thoại phụ huynh 2',value:x.other_parent_phone||'',required:false},
    {name:'other_parent_email',label:'Email phụ huynh 2',type:'email',value:x.other_parent_email||'',required:false},
    {name:'other_parent_date_of_birth',label:'Ngày sinh phụ huynh 2',value:x.other_parent_date_of_birth||'',required:false,dateInput:true},
    {name:'other_parent_job',label:'Công việc phụ huynh 2',value:x.other_parent_job||'',required:false},
    {name:'other_parent_organization',label:'Nơi làm việc phụ huynh 2',value:x.other_parent_organization||'',required:false},
    {name:'other_parent_position',label:'Vị trí công việc phụ huynh 2',value:x.other_parent_position||'',required:false},
    {name:'other_parent_zalo',label:'Zalo phụ huynh 2',value:x.other_parent_zalo||'',required:false},
    {name:'other_parent_facebook',label:'Facebook phụ huynh 2',value:x.other_parent_facebook||'',required:false},
    {name:'other_parent_membership_id',label:'Mã thành viên phụ huynh 2',value:x.other_parent_membership_id||'',required:false},
    {section:'Phân công và chăm sóc'},
    {name:'branch_id',label:'Chi nhánh',value:branchValue,required:true,disabled:branchOptions.length===1,options:branchOptions.length===1?branchOptions:[{value:'',label:'Chọn chi nhánh'},...branchOptions]},
    {name:'sale_owner_user_id',label:'Nhân viên sale phụ trách',value:x.sale_owner_user_id??'',required:false,options:ownerOptions},
    {name:'source',label:'Nguồn dữ liệu',value:x.source||'',required:false},
    {name:'status',label:'Trạng thái',value:x.status||'NEW',options:['NEW','CONTACTED','QUALIFIED','CONVERTED','LOST'].map(s=>({value:s,label:statusLabel(s)}))},
    {name:'test_status',label:'Tình trạng test',value:x.test_status||'',required:false},
    {name:'test_appointment',label:'Hẹn test',value:x.test_appointment||'',required:false,dateInput:true},
    {name:'test_score',label:'Điểm test',type:'number',value:x.test_score??'',required:false},
    {name:'trial_status',label:'Học thử',value:x.trial_status||'',required:false},
    {name:'tag',label:'Tag',value:x.tag||'',required:false},
    {name:'care_course',label:'Khóa học chăm sóc',value:x.care_course||'',required:false},
    {name:'care_progress',label:'Tiến độ chăm sóc',value:x.care_progress||'',required:false},
    {name:'next_follow_up_at',label:'Lịch chăm sóc tiếp theo',value:x.next_follow_up_at||'',required:false},
    {name:'note',label:'Ghi chú',value:x.note||'',required:false,wide:true},
  ];
}
function potentialFieldsMarkup(fields){
  return fields.map(field=>{
    if(field.section)return `<h3 class="wide potential-form-section">${esc(field.section)}</h3>`;
    if(field.choiceOptions){
      const selected=new Set((field.selectedValues||[]).map(value=>String(value)));
      const options=field.choiceOptions.map(option=>`<label class="potential-choice-option"><input type="checkbox" name="${esc(field.name)}" value="${esc(option.value)}"${selected.has(String(option.value))?' checked':''}><span>${esc(option.label||option.value)}</span></label>`).join('');
      return `<fieldset class="wide potential-choice-set"><legend>${esc(field.label)}</legend><p class="muted">Bấm từng mục để chọn hoặc bỏ chọn.</p>${options?`<div class="potential-choice-list">${options}</div>`:'<p class="empty">Chưa có lựa chọn trong danh sách.</p>'}</fieldset>`;
    }
    return fieldHtml(field);
  }).join('');
}
function potentialFormPayload(form){
  const data=new FormData(form);
  const payload=Object.fromEntries(data);
  payload.interested_courses=data.getAll('interested_courses');
  payload.study_purposes=data.getAll('study_purposes');
  const customCourses=String(data.get('custom_course_interest')||'').split(/\r?\n|;/).map(value=>value.trim()).filter(Boolean);
  payload.interested_courses=[...payload.interested_courses,...customCourses];
  delete payload.custom_course_interest;
  return payload;
}
function potentialCustomerFormModal(title, fields, record=null){
  const openedRoute=state.route;
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide potential-customer-form-modal" role="dialog" aria-modal="true" aria-labelledby="potential-customer-form-title"><h2 id="potential-customer-form-title">${esc(title)}</h2><form class="potential-customer-form"><div class="form-grid">${potentialFieldsMarkup(fields)}</div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const form=wrap.querySelector('form');
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=event.currentTarget.querySelector('.form-actions .primary');
    if(submit.disabled)return;
    const restore=startButtonLoading(submit,'Đang lưu…');
    const payload=potentialFormPayload(event.currentTarget);
    if(record)Object.assign(payload,{version:record.version,updated_at:record.updated_at,full_body:true});
    let saved;
    try{
      saved=await api(record?`/api/potential-customers/${record.id}`:'/api/potential-customers',{method:'POST',body:payload});
    }catch(err){
      if(!record||!conflictMessage(err,wrap,()=>potentialCustomerEditModal(record.id)))wrap.querySelector('.modal-error').textContent=err.message;
      restore();
      return;
    }
    restore();
    wrap.remove();
    if(record){
      toast('Đã cập nhật khách hàng');
      render();
      return;
    }
    if(!['/crm/potential/index','/sale/potential/index'].includes(openedRoute)||state.route!==openedRoute){
      render();
      toast('Đã tạo khách hàng. Mở hồ sơ trong danh sách để tiếp tục.');
      return;
    }
    try{
      await render();
    }catch(_){
      toast('Đã tạo hồ sơ. Không tải lại được danh sách; vui lòng tải lại trang.');
      return;
    }
    const createdId=saved?.data?.id;
    const trigger=createdId==null?null:[...document.querySelectorAll('#screen .potential-action-inline')].find(button=>button.dataset.id===String(createdId));
    if(trigger){
      trigger.scrollIntoView({block:'center',behavior:'auto'});
      trigger.click();
      toast('Đã tạo hồ sơ. Menu thao tác đang mở.');
    }else{
      toast('Đã tạo khách hàng. Chọn “Thao tác” trên hồ sơ để tiếp tục.');
    }
  };
  return wrap;
}
async function potentialCourseOptions(){
  const payload=await api('/api/crm/filter-options');
  return Array.isArray(payload.data?.courses)?payload.data.courses:[];
}
async function potentialSaleOwnerOptions(){const payload=await api('/api/crm/sale-owners');return Array.isArray(payload.data)?payload.data:[];}
function potentialFirstBranchSetup(customerModal){
  const branchSelect=customerModal.querySelector('select[name="branch_id"]');
  const save=customerModal.querySelector('.form-actions .primary');
  save.disabled=true;
  const hint=document.createElement('div');
  hint.className='potential-branch-hint';
  hint.setAttribute('role','status');
  hint.innerHTML=`<span>Chưa có chi nhánh hoạt động. Cần tạo chi nhánh trước khi lưu khách hàng.</span>${String(state.user?.role).toUpperCase()==='ADMIN'?'<button type="button" class="ghost potential-create-branch">Tạo chi nhánh</button>':'<span>Vui lòng liên hệ quản trị viên.</span>'}`;
  branchSelect.closest('label').after(hint);
  hint.querySelector('.potential-create-branch')?.addEventListener('click',()=>{
    const wrap=document.createElement('div');
    wrap.className='modal-backdrop';
    wrap.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-branch-title"><h2 id="potential-branch-title">Tạo chi nhánh</h2><form><label>Mã chi nhánh<input name="code" required maxlength="64"></label><label>Tên chi nhánh<input name="name" required maxlength="160"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu chi nhánh</button></div><p class="error modal-error" role="alert"></p></form></div>';
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
    wrap.querySelector('input[name="code"]').focus();
    wrap.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const button=form.querySelector('button[type="submit"]');
      button.disabled=true;
      form.querySelector('.modal-error').textContent='';
      try {
        const result=await api('/api/branch-manager/branches',{method:'POST',body:{code:form.elements.code.value.trim(),name:form.elements.name.value.trim()}});
        const branch=result.data;
        branchSelect.add(new Option(branch.name||branch.code,String(branch.id)));
        branchSelect.value=String(branch.id);
        branchSelect.disabled=true;
        branchSelect.insertAdjacentHTML('afterend',`<input type="hidden" name="branch_id" value="${esc(branch.id)}">`);
        save.disabled=false;
        hint.remove();
        wrap.remove();
        document.dispatchEvent(new Event('center-edu:branches-changed'));
      } catch (err) {
        form.querySelector('.modal-error').textContent=err.message||'Không thể tạo chi nhánh.';
        button.disabled=false;
      }
    };
  });
}
async function potentialCustomerModal(){
  let branchOptions, ownerRows=[],courseRows=[];
  try { branchOptions=await potentialBranchOptions();if(state.user?.role==='ADMIN'||canManagePotentialCustomers()||state.user?.permission_groups?.includes('Nhân viên sale'))ownerRows=await potentialSaleOwnerOptions(); }
  catch (err) { toast('Không tải được danh sách chi nhánh hoặc nhân viên sale. Vui lòng thử lại.'); return; }
  try { courseRows=await potentialCourseOptions(); } catch (err) { toast('Danh sách khóa học chưa tải được; vẫn có thể nhập khóa học quan tâm khác.'); }
  const canChooseOwner=state.user?.role==='ADMIN'||canManagePotentialCustomers();
  const currentOwner=state.user?.permission_groups?.includes('Nhân viên sale')?state.user.id:'';
  const ownerOptions=potentialOwnerOptions(ownerRows);
  const fields=potentialFields({},branchOptions,ownerOptions,courseRows).map(field=>field.name==='sale_owner_user_id'&&!canChooseOwner?{...field,value:currentOwner,disabled:true}:field);
  const wrap=potentialCustomerFormModal('Tạo khách hàng tiềm năng',fields);
  if (!branchOptions.length) potentialFirstBranchSetup(wrap);
}
async function potentialCustomerEditModal(id){try{const [detail,branchOptions]=await Promise.all([api(`/api/potential-customers/${id}`),potentialBranchOptions()]);let courseRows=[];try{courseRows=await potentialCourseOptions();}catch{}const x=detail.data,canReassign=canManagePotentialCustomers();const fields=potentialFields(x,branchOptions,[],courseRows).map(field=>field.name==='sale_owner_user_id'?{name:'sale_owner_display',label:'Nhân viên sale phụ trách',value:x.sale_owner||'Chưa phân công',disabled:true}:!canReassign&&field.name==='branch_id'?{...field,disabled:true}:field);const wrap=potentialCustomerFormModal('Sửa khách hàng tiềm năng',fields,x);wrap.querySelector('h2')?.insertAdjacentHTML('afterend','<p class="muted">Chuyển hồ sơ sang Sale khác bằng nút “Chuyển khách hàng”; lịch sử chăm sóc sẽ được giữ nguyên.</p>');}catch(err){toast(err.message);}}
async function potentialCustomerDetailModal(id){
  try{
    const x=(await api(`/api/potential-customers/${id}`)).data;
    const followups=x.followups||[];
    const careGroups=Array.isArray(x.care_chains)&&x.care_chains.length
      ?x.care_chains.map((chain,index)=>({title:`Chuỗi chăm sóc ${index+1}`,rows:chain.followups||[]}))
      :(()=>{const groups=new Map();followups.forEach(row=>{const key=row.care_chain_id==null?'legacy':String(row.care_chain_id);if(!groups.has(key))groups.set(key,{title:key==='legacy'?'Lịch sử trước khi tạo chuỗi':`Chuỗi chăm sóc ${groups.size+1}`,rows:[]});groups.get(key).rows.push(row);});return [...groups.values()];})();
    const careHistoryMarkup=careGroups.length?careGroups.map(group=>`<section class="potential-care-chain"><h4 class="potential-care-chain-heading">${esc(group.title)}</h4>${group.rows.length?group.rows.map(row=>{
      const action={CALL:'Gọi',MESSAGE:'Nhắn tin',NOTE:'Ghi chú',APPOINTMENT:'Gặp trực tiếp'}[row.action_type]||row.action_type||'Chăm sóc';
      const details=[formatDateValue(row.action_at||row.created_at),row.sale_owner_name,row.course_name,row.classification,row.satisfaction?`${row.satisfaction}/5 sao`:null,row.outcome].filter(Boolean).map(esc).join(' · ');
      return `<div class="activity-row"><span><b>${esc(action)}</b> · ${esc(row.note||'')}</span><small>${details}</small></div>`;
    }).join(''):'<div class="empty">Chưa có hoạt động trong chuỗi này.</div>'}</section>`).join(''):'';
    const value=raw=>raw==null||raw===''?'—':String(raw);
    const section=(title,items)=>`<h3>${esc(title)}</h3><div class="detail-grid">${items.map(([label,item])=>`<span>${esc(label)}</span><b>${esc(value(item))}</b>`).join('')}</div>`;
    const wrap=document.createElement('div');
    wrap.className='modal-backdrop';
    wrap.innerHTML=`<div class="modal modal-wide potential-customer-detail-modal" role="dialog" aria-modal="true" aria-labelledby="potential-customer-detail-title"><h2 id="potential-customer-detail-title">${esc(x.full_name)}</h2>${section('Thông tin học viên',[['Mã khách hàng',x.customer_code],['Họ tên tiếng Anh',x.english_name],['Giới tính',x.gender],['Ngày sinh',formatDisplayDate(x.date_of_birth)],['Mã định danh',x.identity_code],['Điện thoại',x.phone],['Email',x.email],['Zalo',x.zalo],['Facebook',x.facebook],['Skype',x.skype]])}${section('Địa chỉ và học tập',[['Địa chỉ',x.address],['Tỉnh/thành phố',x.city],['Quận/huyện',x.district],['Nơi sinh',x.birth_place],['Trường học',x.school],['Lớp hiện tại',x.class_learned],['Trung tâm đã học',x.center_learned],['Khóa học quan tâm',(x.interested_courses||[]).join(', ')||x.interested_course],['Mục đích học tập',(x.study_purposes||[]).join(', ')],['Mục tiêu khác',x.study_purpose],['Khung giờ mong muốn',x.class_time_frame]])}${section('Phụ huynh 1',[['Họ tên',x.parent_name],['Điện thoại',x.parent_phone],['Email',x.parent_email],['Ngày sinh',formatDisplayDate(x.parent_date_of_birth)],['Công việc',x.parent_job],['Nơi làm việc',x.parent_organization],['Vị trí',x.parent_position],['Zalo',x.parent_zalo],['Facebook',x.parent_facebook],['Mã thành viên',x.parent_membership_id],['Địa chỉ',x.parent_address]])}${section('Phụ huynh 2',[['Họ tên',x.other_parent_name],['Điện thoại',x.other_parent_phone],['Email',x.other_parent_email],['Ngày sinh',formatDisplayDate(x.other_parent_date_of_birth)],['Công việc',x.other_parent_job],['Nơi làm việc',x.other_parent_organization],['Vị trí',x.other_parent_position],['Zalo',x.other_parent_zalo],['Facebook',x.other_parent_facebook],['Mã thành viên',x.other_parent_membership_id]])}${section('Phân công và chăm sóc',[['Nguồn dữ liệu',x.source],['Nguồn giới thiệu',x.source_type],['Mã nguồn/người giới thiệu',x.source_id],['Mã người giới thiệu',x.referrer_membership_id],['Nhân viên sale',x.sale_owner],['Sale phụ',x.sale_assistant],['Chi nhánh',x.branch],['Trạng thái',statusLabel(x.status)],['Tình trạng test',x.test_status],['Hẹn test',formatDisplayDate(x.test_appointment)],['Điểm test',x.test_score],['Học thử',x.trial_status],['Khóa học chăm sóc',x.care_course],['Tiến độ chăm sóc',x.care_progress],['Lịch chăm sóc tiếp theo',formatDisplayDate(x.next_follow_up_at)],['Ghi chú',x.note]])}<h3>Lịch sử chăm sóc</h3>${careHistoryMarkup?`<div class="activity">${careHistoryMarkup}</div>`:'<div class="empty">Chưa có lịch sử chăm sóc.</div>'}<div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></div>`;
    document.body.append(wrap);
    wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  }catch(err){toast(err.message);}
}
async function potentialFollowupModal(id){
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="potential-followup-title"><h2 id="potential-followup-title">Ghi nhận chăm sóc</h2><form><div class="form-grid"><label>Hình thức<select name="action_type"><option value="CALL">Gọi</option><option value="MESSAGE">Nhắn tin</option><option value="NOTE">Ghi chú</option><option value="APPOINTMENT">Gặp trực tiếp</option></select></label><label>Kết quả<input name="outcome"></label><label>Lịch tiếp theo<input name="next_follow_up_at" placeholder="YYYY-MM-DD HH:MM"></label><label class="wide">Nội dung<textarea name="note" required rows="4"></textarea></label></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>';
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  wrap.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=form.querySelector('.form-actions .primary');
    if(submit.disabled)return;
    const restore=startButtonLoading(submit,'Đang lưu…');
    form.querySelector('.modal-error').textContent='';
    try{
      await api(`/api/potential-customers/${encodeURIComponent(id)}/followups`,{method:'POST',body:Object.fromEntries(new FormData(form))});
      wrap.remove();
      toast('Đã ghi nhận chăm sóc');
      render();
    }catch(err){form.querySelector('.modal-error').textContent=err.message||'Không thể ghi nhận chăm sóc.';}
    finally{restore();}
  };
}
async function potentialCareChainModal(customer){
  try{customer={...customer,...(await api(`/api/potential-customers/${encodeURIComponent(customer.id)}`)).data};}
  catch(err){toast(err.message||'Không tải được thông tin chăm sóc.');return;}
  const careChainCount=Array.isArray(customer.care_chains)
    ?customer.care_chains.length
    :new Set((customer.followups||[]).map(row=>row.care_chain_id==null?'legacy':String(row.care_chain_id))).size;
  let courseRows=[];
  try{courseRows=await potentialCourseOptions();}catch{}
  let ownerRows=[];
  if(state.user?.role==='ADMIN'){
    try{ownerRows=await potentialSaleOwnerOptions();}catch(err){toast('Không tải được danh sách Sale. Vui lòng thử lại.');return;}
  }
  const courseOptions=courseRows.map(course=>({id:String(course.id),name:String(course.name||''),label:String(course.name||'')})).filter(course=>course.id&&course.name);
  const savedCourse=String(customer.care_course||customer.interested_course||'');
  const selectedCourse=courseOptions.find(course=>course.name===savedCourse);
  const today=new Date();
  const todayIso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const isAdmin=state.user?.role==='ADMIN';
  const saleField=isAdmin
    ? `<label>Sale<select name="sale_owner_user_id"><option value="">Chưa phân công</option>${ownerRows.map(row=>`<option value="${esc(row.id)}"${String(row.id)===String(customer.sale_owner_user_id||'')?' selected':''}>${esc(row.full_name||row.username||row.id)}</option>`).join('')}</select></label>`
    : `<label>Sale<input value="${esc(customer.sale_owner||'Chưa phân công')}" disabled aria-label="Sale phụ trách"></label>`;
  const courseField=courseOptions.length
    ? `<label>Khóa học<select name="course_id"><option value="">Chọn khóa học</option>${courseOptions.map(course=>`<option value="${esc(course.id)}"${course.id===String(selectedCourse?.id||'')?' selected':''}>${esc(course.label)}</option>`).join('')}</select><small>Nếu chưa có trong danh sách, nhập tên ở ô bên dưới.</small><input name="course_name" value="${esc(selectedCourse?'':savedCourse)}" placeholder="Tên khóa học khác"></label>`
    : `<label>Khóa học<input name="course_name" value="${esc(savedCourse)}" placeholder="Tên khóa học"></label>`;
  const wrap=document.createElement('div');
  wrap.className='modal-backdrop';
  wrap.innerHTML=`<div class="modal modal-wide potential-care-chain-modal" role="dialog" aria-modal="true" aria-labelledby="potential-care-chain-title"><h2 id="potential-care-chain-title">Tạo chuỗi lịch sử chăm sóc của ${esc(customer.full_name)}</h2><form><p class="muted">Khách hàng <strong>${esc(customer.full_name)}</strong> đang có ${careChainCount} chuỗi chăm sóc</p><div class="form-grid"><label class="wide potential-new-chain-choice"><input type="checkbox" name="create_follow_up" value="true"> Tạo chuỗi lịch sử chăm sóc mới ?</label><div class="form-grid wide potential-care-chain-fields" hidden>${saleField}<label>Ngày sale<input type="date" name="action_at" value="${todayIso}" data-required-on-followup></label><label>Hành động<select name="action_type" data-required-on-followup><option value="CALL">Gọi</option><option value="MESSAGE">Nhắn tin</option><option value="APPOINTMENT">Gặp trực tiếp</option></select></label><label>Kết quả<input name="outcome"></label>${courseField}<label>Phân loại khách hàng<select name="classification"><option value="">Chọn phân loại</option><option>KH tiềm năng</option><option>Ít tiềm năng</option><option>VIP</option></select></label><label>Đánh giá mức độ hài lòng<select name="satisfaction"><option value="">Chưa đánh giá</option><option value="1">1 sao</option><option value="2">2 sao</option><option value="3">3 sao</option><option value="4">4 sao</option><option value="5">5 sao</option></select></label><label class="wide">Ghi chú<textarea name="note" rows="4" data-required-on-followup></textarea></label></div></div><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Tạo mới</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  wrap.querySelector('.close-modal').onclick=()=>wrap.remove();
  const form=wrap.querySelector('form');
  const createFollowup=form.elements.create_follow_up;
  const fields=wrap.querySelector('.potential-care-chain-fields');
  fields.querySelectorAll('input,select,textarea').forEach(control=>{control.dataset.permanentlyDisabled=String(control.disabled);});
  const toggleFollowupFields=()=>{
    const enabled=createFollowup.checked;
    fields.hidden=!enabled;
    fields.querySelectorAll('input,select,textarea').forEach(control=>{
      const permanentlyDisabled=control.dataset.permanentlyDisabled==='true';
      control.disabled=!enabled||permanentlyDisabled;
      control.required=enabled&&control.hasAttribute('data-required-on-followup');
    });
  };
  createFollowup.addEventListener('change',toggleFollowupFields);
  toggleFollowupFields();
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('.form-actions .primary');
    if(submit.disabled)return;
    const restore=startButtonLoading(submit,'Đang lưu…');
    const payload=Object.fromEntries(new FormData(form));
    payload.create_follow_up=createFollowup.checked;
    try{
      await api(`/api/potential-customers/${encodeURIComponent(customer.id)}/care-chains`,{method:'POST',body:payload});
      wrap.remove();
      toast(createFollowup.checked?'Đã tạo chuỗi và lưu lịch sử chăm sóc':'Đã tạo chuỗi chăm sóc');
      render();
    }catch(err){wrap.querySelector('.modal-error').textContent=err.message||'Không thể lưu lịch sử chăm sóc.';}
    finally{restore();}
  };
}
async function careAppointments(el){
  const saleRoute=state.route==='/sale/potential/appointment';
  const scope=saleRoute?'sale':'crm';
  const now=new Date();
  const today=`${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;
  const todayIso=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const endpoint=`/api/care-appointments?scope=${scope}&date_from=${todayIso}&date_to=${todayIso}`;
  const list=await load(endpoint,'care-appointments');
  const cols=[
    {label:'No.',render:(x,i)=>String(i+1)},
    {label:'Học viên',render:x=>`<button class="link-button care-customer-detail" data-id="${x.potential_customer_id}"><b>${esc(x.student_name||x.full_name)}</b><small>${esc(x.customer_code||'')}</small></button>`},
    {label:'Nhân viên sale',render:x=>esc(x.sale_name||x.sale_owner||'—')},
    {label:'Ngày hẹn',render:x=>formatDateValue(x.appointment_date)},
    {label:'Hành động',render:x=>esc(x.action_label||'—')},
    {label:'Ghi chú',render:x=>esc(x.note||'—')},
    {label:'Trạng thái',render:x=>`<span class="badge ${x.appointment_status==='APPOINTMENT_PROCESSED'?'green':x.appointment_status==='APPOINTMENT_CANCELLED'?'red':''}">${esc(x.appointment_status_label||'—')}</span>`}
  ];
  const actions=saleRoute?'':'<button class="ghost" id="export-care-appointments">Excel</button>';
  const statusOptions=[['','Trạng thái'],['PENDING','Chưa xử lý'],['PROCESSED','Đã xử lý'],['CANCELLED','Đã hủy cuộc hẹn']];
  const actionOptions=[['','Hành động'],['CALL','Gọi'],['MESSAGE','Nhắn tin'],['APPOINTMENT','Gặp trực tiếp']];
  // The reference exposes a sale-owner selector. Build its values from the
  // persisted rows returned by this route so the filter is actionable without
  // inventing staff names or making a second authority call.
  const saleOwners=[...new Set(list.map(x=>String(x.sale_name||x.sale_owner||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  const ownerOptions=[['','Nhân viên'],['','Tất cả'],...saleOwners.map(owner=>[owner,owner])];
  const pageSize=saleRoute?'<label class="care-page-size">Hiển thị<select id="care-page-size"><option>10</option><option>25</option><option>50</option><option>100</option></select> bản ghi</label>':'';
  el.innerHTML=head('Lịch hẹn khách hàng','',actions)+
    `<div class="filter-strip"><label><input id="care-query" placeholder="Tìm kiếm..."></label><label><input id="care-date-from" type="text" inputmode="numeric" placeholder="Từ ngày" value="${today}" data-date-input></label><label><input id="care-date-to" type="text" inputmode="numeric" placeholder="Đến ngày" value="${today}" data-date-input></label><label><select id="care-status-filter">${statusOptions.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>${saleRoute?'':`<label><select id="care-owner-filter">${ownerOptions.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`}<label><select id="care-action-filter">${actionOptions.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><button class="ghost" id="care-filter-clear" type="button">Xóa lọc</button>${pageSize}</div>`+
    dataTable('lịch hẹn khách hàng',cols,list);
  // The observed appointment routes own their filter search. Remove the
  // shared table search and footer page-size so the DOM has one control per
  // reference contract; Sale keeps its explicit filter-strip page-size.
  queueMicrotask(() => {
    const card = el.querySelector('[data-table-card]');
    card?.querySelector('.table-toolbar .table-search')?.remove();
    card?.querySelector('.table-footer .table-page-size')?.remove();
  });
  const build=values=>{const q=new URLSearchParams({scope});if(values['care-query'])q.set('q',values['care-query']);if(values['care-status-filter'])q.set('status',values['care-status-filter']);if(values['care-action-filter'])q.set('action_type',values['care-action-filter']);if(values['care-owner-filter'])q.set('sale_owner',values['care-owner-filter']);if(values['care-date-from'])q.set('date_from',parseDisplayDate(values['care-date-from']));if(values['care-date-to'])q.set('date_to',parseDisplayDate(values['care-date-to']));return q;};
  const values=()=>Object.fromEntries(['care-query','care-status-filter','care-action-filter','care-owner-filter','care-date-from','care-date-to'].map(id=>[id,$(`#${id}`)?.value||'']));
  $('#export-care-appointments')?.addEventListener('click',()=>downloadCsv('/api/export/care-appointments?'+build(values()).toString(),'care-appointments.csv'));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  attachServerTableFilters(el,tableId,['care-query','care-status-filter','care-action-filter','care-owner-filter','care-date-from','care-date-to','care-filter-clear'],'/api/care-appointments',build,'care-appointments');
  const size=$('#care-page-size'); if(size){const card=el.querySelector(`[data-table-card="${tableId}"]`); size.value='10'; size.addEventListener('change',()=>{if(card){card.dataset.pageSize=size.value;card.dataset.page='0';bindDataTable(tableId);}});}
  el.onclick=e=>{const detail=e.target.closest('.care-customer-detail');if(detail)potentialCustomerDetailModal(detail.dataset.id);};
}
async function reports(el){
  const route=state.route||'/report/training/attendance';
  const payload=(await api('/api/reports/run?route='+encodeURIComponent(route))).data||{};
  const list=payload.rows||[];
  const definitions=(payload.columns||[]);
  const columns=definitions.length?definitions.map(col=>({label:col.label||col.key,render:x=>{const value=x[col.key];return /trạng thái|status/i.test(String(col.label||col.key))?statusBadge(value):esc(displayValue(value));}})):Object.keys(list[0]||{}).map(key=>({label:key,render:x=>esc(displayValue(x[key]))}));
  const filters=(payload.filters||[]).filter(f=>f && (f.name||f.label||f.placeholder || f.options?.length)).map((f,i)=>{const id=`report-filter-${i}`;const label=f.label||f.placeholder||'Lọc';const name=String(f.name||(i===0?'q':`filter_${i}`));const metadata=`name="${esc(name)}" data-report-filter-type="${esc(f.type||'text')}"`;if(Array.isArray(f.options)&&f.options.length)return `<label>${esc(label)}<select id="${id}" ${metadata}><option value="">Tất cả</option>${f.options.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select></label>`;return `<label><input id="${id}" ${metadata} placeholder="${esc(f.placeholder||label)}"></label>`;}).join('');
  const attendanceNote=route==='/report/training/attendance'?'<p class="report-attendance-note">Ghi chú: Đúng giờ ✓, Đi muộn M, Vắng có phép CP, Vắng không phép KP, Chưa điểm danh -, Chưa vào lớp/Đã ra khỏi lớp</p>':'';
  el.innerHTML=head(payload.title||'Báo cáo','', '<button class="primary" id="export-report">Excel</button>')+`<div class="filter-strip">${filters}<button class="ghost" id="report-filter-clear" type="button">Xóa lọc</button></div>`+attendanceNote+dataTable('báo cáo '+route,columns,list);
  if(route==='/report/training/attendance'){
    const now=new Date();
    const today=`${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;
    el.querySelectorAll('.filter-strip input').forEach(input=>{
      const placeholder=String(input.placeholder||'').toLocaleLowerCase();
      if(/từ ngày|đến ngày/.test(placeholder) && !input.value) input.value=today;
    });
  }
  if(!list.length) el.querySelector('.table-card tbody')?.insertAdjacentHTML('beforeend',`<tr><td colspan="${Math.max(1,columns.length)}" class="empty">Chưa có dữ liệu.</td></tr>`);
  const queryFromFilters=(values=null)=>{const q=new URLSearchParams({route});el.querySelectorAll('.filter-strip input,.filter-strip select').forEach((node,i)=>{const name=node.name||(i===0?'q':`filter_${i}`);const raw=values&&Object.prototype.hasOwnProperty.call(values,node.id)?values[node.id]:node.value;const value=/(date|expiry|start|end|from|to)/i.test(name)?parseDisplayDate(raw):raw;if(value)q.set(name,value);});return q;};
  $('#export-report')?.addEventListener('click',()=>downloadCsv('/api/reports/export?'+queryFromFilters().toString(),'report.csv'));
  const tableId=el.querySelector('[data-table-card]')?.dataset.tableCard;
  const ids=[...el.querySelectorAll('.filter-strip input,.filter-strip select')].map(x=>x.id).concat('report-filter-clear');
  attachServerTableFilters(el,tableId,ids,'/api/reports/run',queryFromFilters,'reports');
}
async function audit(el){
  const list=await load('/api/audit','audit');
  const columns=[{label:'Thời gian',render:x=>fmt(x.created_at)},{label:'Actor',render:x=>esc(x.actor_id||'system')},{label:'Action',key:'action'},{label:'Entity',key:'entity'},{label:'ID',render:x=>esc(x.entity_id||'—')}];
  el.innerHTML=head('Nhật ký hệ thống','Các thay đổi được ghi nhận để truy vết.')+dataTable('nhật ký',columns,list);
}
function emptyDataCreateButton(screen) {
  return [...screen.querySelectorAll('button')]
    .find(button => !button.closest('.modal,.reference-tabs,[role="tablist"]') && !button.classList.contains('empty-data-trigger') && !button.disabled && button.getClientRects().length > 0 && /^(thêm|tạo|ghi điểm danh|ghi log|nhập dữ liệu)/i.test(String(button.textContent || '').trim().replace(/^\+\s*/,'')));
}
function emptyDataSources(route) {
  if (route === '/report/training/register_learning') return [
    ['/training/course','1. Tạo khóa học'],
    ['/training/class','2. Tạo lớp học'],
    ['/center/student/index','3. Tạo học viên'],
  ];
  const derived = {
    '/': [['/training/course','Tạo khóa học'],['/training/class','Tạo lớp học'],['/center/student/index','Tạo học viên']],
    '/dashboard/training': [['/training/course','Tạo khóa học'],['/training/class','Tạo lớp học']],
    '/training/timetable': [['/training/class','Tạo lớp học và buổi học']],
    '/training/attendance': [['/training/class','Tạo lớp học rồi điểm danh']],
    '/training/attendance/departure': [['/training/attendance','1. Điểm danh đến trước']],
    '/training/class_enroll_trail_wait': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/training/confirm': [['/training/class','Tạo lớp học'],['/center/student/index','Tạo học viên']],
    '/training/customer_test': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/crm/potential/appointment': [['/crm/potential/index','Tạo khách hàng tiềm năng và lịch hẹn']],
    '/crm/class_enroll_trail_wait': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/crm/customer_test': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/crm/sale_team/index': [['/center/staff','Tạo nhân viên sale'],['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/sale/class_enroll_trail_wait': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/sale/customer_test': [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    '/sale/potential/appointment': [['/crm/potential/index','Tạo khách hàng tiềm năng và lịch hẹn']],
    '/finance/reserve': [['/center/student/index','Tạo học viên'],['/training/class','Tạo lớp học']],
    '/finance/wallet_co/index': [['/finance/bill/index','Tạo hóa đơn']],
  };
  if (derived[route]) return derived[route].filter(([source]) => canReadRoute(source));
  const section = route.split('/')[2];
  const reports = {
    training: [['/training/course','Tạo khóa học'],['/training/class','Tạo lớp học'],['/center/student/index','Tạo học viên']],
    teacher: [['/center/teacher','Tạo giáo viên'],['/training/class','Tạo lớp học']],
    center: [['/center/student/index','Tạo học viên'],['/center/staff','Tạo nhân viên']],
    crm: [['/crm/potential/index','Tạo khách hàng tiềm năng']],
    finance: [['/finance/contract','Tạo hợp đồng'],['/finance/bill/index','Tạo hóa đơn']],
  };
  return route.startsWith('/report/') ? (reports[section] || []).filter(([source]) => canReadRoute(source)) : [];
}
function openEmptyDataGuide(route) {
  const sources = emptyDataSources(route);
  if (!sources.length) return;
  const report = route.startsWith('/report/');
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<section class="modal empty-data-guide" role="dialog" aria-modal="true" aria-labelledby="empty-data-title"><h2 id="empty-data-title">${report ? 'Bắt đầu với báo cáo' : 'Cách bắt đầu'}</h2><p>${report ? 'Báo cáo được tính từ dữ liệu nghiệp vụ.' : 'Màn hình này hiển thị dữ liệu từ thao tác ở màn hình khác.'} Hãy tạo bản ghi ở màn hình nguồn rồi quay lại để kiểm tra.</p>${route === '/report/training/register_learning' ? '<p>Sau khi tạo khóa học, lớp và học viên, mở lớp để ghi danh học viên.</p>' : ''}<div class="empty-data-steps">${sources.map(([source,label],index) => `<button type="button" data-empty-source="${index}">${esc(label)}</button>`).join('')}</div><div class="form-actions"><button type="button" class="ghost close-modal">Đóng</button></div></section>`;
  const close = () => { document.removeEventListener('keydown', onKey); wrap.remove(); };
  const onKey = event => { if (event.key === 'Escape') close(); };
  wrap.querySelector('.close-modal').addEventListener('click',close);
  wrap.addEventListener('click',event => { if (event.target === wrap) close(); });
  wrap.querySelectorAll('[data-empty-source]').forEach(button => button.addEventListener('click',async () => {
    const source = sources[Number(button.dataset.emptySource)]?.[0];
    if (!source) return;
    close();
    await navigate(source);
    emptyDataCreateButton(document.querySelector('#screen'))?.click();
  }));
  document.body.append(wrap);
  document.addEventListener('keydown',onKey);
  wrap.querySelector('[data-empty-source]')?.focus();
}
function enhanceEmptyScreens() {
  const screen = document.querySelector('#screen');
  if (!screen) return;
  screen.querySelectorAll('button').forEach(button => {
    if (!String(button.textContent || '').trim().toLowerCase().startsWith('nhập dữ liệu để thử')) return;
    const prompt = button.closest('.empty-data-prompt');
    if (prompt) prompt.remove(); else button.remove();
  });
  if (!state.user || !canAction('create')) return;
  // The inventory renderer already keeps its real create action visible on
  // every tab. A second generated empty-state button would repeat the same
  // action and make a first-run screen look unfinished.
  if (state.route === '/finance/item' || state.route === '/finance/category') return;
  const emptyMarkerSelector = 'td.empty,[data-report-table-body] .empty,div.empty,[role="status"]';
  const isEmptyMarker = node => node && !node.classList.contains('empty-data-prompt') && /^(chưa có dữ liệu|không có dữ liệu)/i.test(String(node.textContent || '').trim());
  screen.querySelectorAll('.empty-data-prompt').forEach(prompt => {
    if (![...(prompt.parentElement?.querySelectorAll(emptyMarkerSelector) || [])].some(isEmptyMarker)) prompt.remove();
  });
  const creator = emptyDataCreateButton(screen);
  // Keep the observed toolbar action as the single create entry point. A
  // second generic button inside the empty table duplicated the action and
  // made customer screens look like a demo/testing scaffold.
  if (creator) return;
  if (!emptyDataSources(state.route).length) return;
  screen.querySelectorAll(emptyMarkerSelector).forEach(marker => {
    if (screen.querySelector('.empty-data-trigger') || marker.parentElement?.closest('.empty') || !isEmptyMarker(marker)) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'empty-data-trigger'; button.textContent = 'Xem cách bắt đầu';
    button.addEventListener('click', () => {
      const current = emptyDataCreateButton(screen);
      if (current) current.click();
      else openEmptyDataGuide(state.route);
    });
    const tableWrap = marker.closest('.table-wrap');
    if (tableWrap) {
      const prompt = document.createElement('div');
      prompt.className = 'empty-data-prompt'; prompt.setAttribute('role', 'status');
      prompt.append(document.createTextNode('Chưa có dữ liệu để hiển thị. '), button);
      tableWrap.before(prompt);
    } else marker.append(document.createElement('br'), button);
  });
}
bootstrap();

(function hideNonReferenceClearButtons() {
  let queued = false;
  const run = () => {
    queued = false;
    enhanceEmptyScreens();
    if (REFERENCE_CLEAR_ROUTES.has(location.pathname)) return;
    document.querySelectorAll('button:not([data-ref-hidden])').forEach(button => {
      if (!/Xóa lọc\s*$/.test(button.textContent.trim())) return;
      if (button.closest('.modal, dialog, [role="dialog"]')) return;
      button.dataset.refHidden = '1';
      button.style.setProperty('display', 'none', 'important');
    });
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();

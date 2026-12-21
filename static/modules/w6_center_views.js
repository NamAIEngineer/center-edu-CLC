/* Route-owned Center layouts whose reference is not a generic table. */
import { esc } from './w6_screen_utils.js';

async function generatedRecords(centerEdu, route) {
  try {
    const payload = await centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`);
    return Array.isArray(payload?.data?.records) ? payload.data.records : [];
  } catch { return []; }
}

async function courseOptions(centerEdu) {
  try {
    const payload = await centerEdu.api('/api/courses');
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const names = rows.map(row => String(row?.name || row?.course_name || row?.title || '').trim()).filter(Boolean);
    return [...new Set(names)];
  } catch { return []; }
}

function centerOptionsMarkup(records) {
  const rows = records.map((record, index) => {
    const d = record?.data || {};
    return `<tr data-record-id="${esc(record.id)}"><td>${index + 1}</td><td><strong>${esc(d.name || '')}</strong></td><td>${esc(d.center || '')}</td><td>${esc(d.effective_date || '')}</td><td><button type="button" class="small-action w6-center-options-edit" data-record-id="${esc(record.id)}" aria-label="Sửa">♢</button><button type="button" class="small-action w6-center-options-delete" data-record-id="${esc(record.id)}" aria-label="Xóa">♧</button></td></tr>`;
  }).join('');
  return `<section class="w6-center-options"><div class="w6-center-options-groups"><h2>⚙ Nhóm trường</h2><select class="w6-center-options-center" aria-label="Trung tâm"><option>Trung tâm CenterOnline - Demo</option></select><p class="active">Trường học</p><p>Nguồn dữ liệu</p><p>Phân loại hành động</p><p>Phân loại khách hàng</p><p>Kết quả</p><p>Đánh giá mức độ hài lòng</p><p>Đơn vị</p><p>Mục đích</p><p>Lý do xuất vật phẩm</p><p>Lý do nhập vật phẩm</p><p>Cấu hình trường thông tin bắt buộc</p><p>Cấu hình lịch sử chăm sóc</p></div><div class="w6-center-options-values"><header><h2>⚙ Giá trị tùy chọn</h2><button type="button" class="primary" data-w6-action="create">＋ Thêm mới</button></header><div class="table-wrap"><table><thead><tr><th>No.</th><th>Tên giá trị</th><th>Trung tâm áp dụng</th><th>Thời gian</th><th>Công cụ</th></tr></thead><tbody>${rows || '<tr class="empty-row"><td colspan="5">Không tìm thấy dữ liệu</td></tr>'}</tbody></table></div></div></section>`;
}

function centerOptionsModal(centerEdu, route, screen, record = null) {
  const data = record?.data || {};
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="w6-center-options-dialog-title"><h2 id="w6-center-options-dialog-title">${record ? 'Sửa giá trị tùy chọn' : 'Thêm giá trị tùy chọn'}</h2><form class="w6-center-options-form"><div class="form-grid"><label>Nhập tên giá trị<input name="name" required value="${esc(data.name || '')}"></label><label>Trung tâm áp dụng<select name="center" required><option value="Trung tâm CenterOnline - Demo"${data.center === 'Trung tâm CenterOnline - Demo' || !data.center ? ' selected' : ''}>Trung tâm CenterOnline - Demo</option></select></label><label>Thời gian<input name="effective_date" type="date" value="${esc(data.effective_date || '')}"></label></div><div class="form-actions"><button type="button" class="ghost w6-center-options-cancel">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error w6-center-options-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('.w6-center-options-cancel')?.addEventListener('click', close);
  wrap.addEventListener('click', event => { if (event.target === wrap) close(); });
  wrap.querySelector('form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = { name: form.elements.name.value.trim(), center: form.elements.center.value, effective_date: form.elements.effective_date.value };
    const error = wrap.querySelector('.w6-center-options-error');
    error.textContent = '';
    try {
      const endpoint = record ? `/api/generated/screens/${encodeURIComponent(record.id)}` : '/api/generated/screens';
      const payload = record ? { route, data: body } : { route, data: body };
      await centerEdu.api(endpoint, { method: 'POST', body: payload });
      close();
      await renderCenterSpecial(centerEdu, route, screen);
    } catch (err) {
      error.textContent = err?.message || 'Không thể lưu giá trị tùy chọn.';
    }
  });
  wrap.querySelector('input[name="name"]')?.focus();
}

function centerOptionsDeleteModal(centerEdu, route, screen, record) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="w6-center-options-delete-title"><h2 id="w6-center-options-delete-title">Xóa giá trị tùy chọn?</h2><p>Bản ghi “${esc(record?.data?.name || '')}” sẽ được ẩn khỏi màn hình hiện tại.</p><div class="form-actions"><button type="button" class="ghost w6-center-options-cancel">Hủy</button><button type="button" class="primary danger w6-center-options-confirm-delete">Xóa</button></div><p class="error w6-center-options-error" role="alert"></p></div>`;
  document.body.append(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('.w6-center-options-cancel')?.addEventListener('click', close);
  wrap.addEventListener('click', event => { if (event.target === wrap) close(); });
  wrap.querySelector('.w6-center-options-confirm-delete')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    const error = wrap.querySelector('.w6-center-options-error');
    button.disabled = true;
    error.textContent = '';
    try {
      const query = new URLSearchParams({ route,
        ...(record.version != null ? { version: record.version } : {}),
        ...(record.updated_at ? { updated_at: record.updated_at } : {}),
      });
      await centerEdu.api(`/api/generated/screens/${encodeURIComponent(record.id)}?${query}`, { method: 'DELETE' });
      close();
      await renderCenterSpecial(centerEdu, route, screen);
    } catch (err) {
      button.disabled = false;
      error.textContent = err?.message || 'Không thể xóa giá trị tùy chọn.';
    }
  });
  wrap.querySelector('.w6-center-options-cancel')?.focus();
}

function bindCenterOptionsActions(centerEdu, route, screen, records) {
  screen.querySelector('[data-w6-action="create"]')?.addEventListener('click', () => centerOptionsModal(centerEdu, route, screen));
  screen.querySelectorAll('.w6-center-options-edit').forEach(button => button.addEventListener('click', () => {
    const record = records.find(item => String(item.id) === String(button.dataset.recordId));
    if (record) centerOptionsModal(centerEdu, route, screen, record);
  }));
  screen.querySelectorAll('.w6-center-options-delete').forEach(button => button.addEventListener('click', () => {
    const record = records.find(item => String(item.id) === String(button.dataset.recordId));
    if (record) centerOptionsDeleteModal(centerEdu, route, screen, record);
  }));
}

function centerBrandMarkup(brand = {}) {
  const logo = brand.logo_data || '';
  return `<section class="w6-center-brand" aria-labelledby="w6-center-brand-title"><header><div><h2 id="w6-center-brand-title">Thông tin trung tâm</h2><p class="muted">Dùng trên trang đăng nhập và hóa đơn in ra.</p></div></header><form class="w6-center-brand-form"><div class="form-grid"><label>Tên trung tâm *<input name="name" maxlength="160" required value="${esc(brand.name || '')}"></label><label>Hotline *<input name="hotline" maxlength="40" required value="${esc(brand.hotline || '')}"></label><label class="wide">Địa chỉ *<input name="address" maxlength="240" required value="${esc(brand.address || '')}"></label><label class="wide">Website *<input name="website" type="text" inputmode="url" maxlength="200" required value="${esc(brand.website || '')}" placeholder="www.example.edu.vn"></label><fieldset class="wide w6-brand-logo-field"><legend>Logo trung tâm</legend><div class="w6-brand-logo-row"><div class="w6-brand-logo-preview" data-brand-logo-preview>${logo ? `<img src="${esc(logo)}" alt="Logo ${esc(brand.name || 'trung tâm')}">` : '<span>Chưa chọn logo</span>'}</div><div><label>Chọn ảnh PNG, JPG hoặc WebP<input name="logo_file" type="file" accept="image/png,image/jpeg,image/webp"></label><button type="button" class="ghost w6-brand-logo-clear" ${logo ? '' : 'disabled'}>Gỡ logo</button><small class="muted">Dung lượng tối đa 512 KB.</small></div></div></fieldset></div><div class="form-actions"><span class="w6-center-brand-status" role="status" aria-live="polite"></span><button type="submit" class="primary">Lưu thông tin</button></div><p class="error w6-center-brand-error" role="alert"></p></form></section>`;
}

function centerManagerMarkup(branches = [], brand = {}) {
  const rows = (branches || []).map(branch => `<tr data-branch-id="${esc(branch.id)}"><td>${esc(branch.code)}</td><td><input class="w6-branch-name" value="${esc(branch.name)}" aria-label="Tên chi nhánh ${esc(branch.code)}"></td><td><span class="w6-branch-status">${branch.status === 'active' ? 'Hoạt động' : 'Đã khóa'}</span></td><td><button type="button" class="small-action w6-branch-save" data-branch-id="${esc(branch.id)}">Lưu</button><button type="button" class="small-action w6-branch-toggle" data-branch-id="${esc(branch.id)}">${branch.status === 'active' ? 'Khóa' : 'Mở khóa'}</button><button type="button" class="small-action danger w6-branch-delete" data-branch-id="${esc(branch.id)}">Xóa</button></td></tr>`).join('');
  return `<section class="w6-center-manager"><header class="w6-center-manager-head"><div><h1>⚙ Cơ cấu tổ chức trung tâm</h1><p class="muted">Thông tin thương hiệu và chi nhánh.</p></div><button type="button" class="primary" data-w6-branch-create>＋ Thêm chi nhánh</button></header>${centerBrandMarkup(brand)}<section class="w6-center-branches"><h2>Chi nhánh</h2><div class="table-wrap"><table><thead><tr><th>Mã</th><th>Tên chi nhánh</th><th>Trạng thái</th><th>Hành động</th></tr></thead><tbody>${rows || '<tr class="empty-row"><td colspan="4">Chưa có chi nhánh. Tạo chi nhánh đầu tiên.</td></tr>'}</tbody></table></div><p class="error w6-branch-error" role="alert"></p></section></section>`;
}

function centerBranchModal(centerEdu, route, screen, record = null) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="branch-modal-title"><h2 id="branch-modal-title">${record ? 'Sửa chi nhánh' : 'Thêm chi nhánh'}</h2><form><label>Mã chi nhánh<input name="code" required maxlength="64" value="${esc(record?.code || '')}" ${record ? 'readonly' : ''}></label><label>Tên chi nhánh<input name="name" required maxlength="160" value="${esc(record?.name || '')}"></label><div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="error modal-error" role="alert"></p></form></div>`;
  document.body.append(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('.close-modal').onclick = close;
  wrap.addEventListener('click', event => { if (event.target === wrap) close(); });
  wrap.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget, error = wrap.querySelector('.modal-error');
    error.textContent = '';
    try {
      const body = { code: form.elements.code.value.trim(), name: form.elements.name.value.trim() };
      await centerEdu.api(record ? `/api/branch-manager/branches/${encodeURIComponent(record.id)}` : '/api/branch-manager/branches', { method: 'POST', body });
      close();
      await renderCenterSpecial(centerEdu, route, screen);
    } catch (err) { error.textContent = err?.message || 'Không thể lưu chi nhánh.'; }
  };
  wrap.querySelector('input[name="name"]')?.focus();
}

async function renderCenterManager(centerEdu, route, screen) {
  let branches = [], brand = {};
  try { [branches, brand] = await Promise.all([centerEdu.api('/api/branch-manager/branches').then(result => result.data || []), centerEdu.api('/api/brand').then(result => result.data || {})]); }
  catch (err) { screen.innerHTML = `<section class="w6-center-manager"><h1>⚙ Cơ cấu tổ chức trung tâm</h1><p class="error" role="alert">${esc(err?.message || 'Bạn không có quyền quản lý chi nhánh.')}</p></section>`; return; }
  screen.innerHTML = centerManagerMarkup(branches, brand);
  document.dispatchEvent(new Event('center-edu:branches-changed'));
  const brandForm = screen.querySelector('.w6-center-brand-form');
  let logoData = brand.logo_data || '';
  const logoPreview = screen.querySelector('[data-brand-logo-preview]');
  const logoClear = screen.querySelector('.w6-brand-logo-clear');
  brandForm?.elements.logo_file?.addEventListener('change', () => {
    const file = brandForm.elements.logo_file.files?.[0];
    if (!file) return;
    const error = screen.querySelector('.w6-center-brand-error');
    error.textContent = '';
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 512 * 1024) {
      brandForm.elements.logo_file.value = '';
      error.textContent = 'Chọn ảnh PNG, JPG hoặc WebP không quá 512 KB.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      logoData = String(reader.result || '');
      logoPreview.innerHTML = `<img src="${esc(logoData)}" alt="Logo ${esc(brandForm.elements.name.value || 'trung tâm')}">`;
      logoClear.disabled = false;
    };
    reader.onerror = () => { error.textContent = 'Không đọc được tệp logo.'; };
    reader.readAsDataURL(file);
  });
  logoClear?.addEventListener('click', () => {
    logoData = '';
    if (brandForm?.elements.logo_file) brandForm.elements.logo_file.value = '';
    logoPreview.innerHTML = '<span>Chưa chọn logo</span>';
    logoClear.disabled = true;
  });
  brandForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, button = event.submitter || event.currentTarget.querySelector('button[type="submit"]'), status = screen.querySelector('.w6-center-brand-status'), error = screen.querySelector('.w6-center-brand-error');
    error.textContent = ''; status.textContent = '';
    button.disabled = true; button.textContent = 'Đang lưu…';
    try {
      const saved = (await centerEdu.api('/api/brand', { method: 'POST', body: {
        name: form.elements.name.value.trim(), address: form.elements.address.value.trim(),
        hotline: form.elements.hotline.value.trim(), website: form.elements.website.value.trim(), logo_data: logoData,
      } })).data;
      logoData = saved.logo_data || '';
      form.elements.website.value = saved.website || '';
      centerEdu.setBrand?.(saved);
      status.textContent = 'Đã lưu thông tin trung tâm.';
      logoClear.disabled = !logoData;
    } catch (err) {
      error.textContent = err?.message || 'Không thể lưu thông tin trung tâm.';
    } finally {
      button.disabled = false; button.textContent = 'Lưu thông tin';
    }
  });
  screen.querySelector('[data-w6-branch-create]')?.addEventListener('click', () => centerBranchModal(centerEdu, route, screen));
  const error = screen.querySelector('.w6-branch-error');
  screen.querySelectorAll('.w6-branch-save').forEach(button => button.addEventListener('click', async () => {
    const row = button.closest('tr'), id = button.dataset.branchId;
    try { await centerEdu.api(`/api/branch-manager/branches/${encodeURIComponent(id)}`, { method: 'POST', body: { name: row.querySelector('.w6-branch-name').value.trim() } }); await renderCenterManager(centerEdu, route, screen); }
    catch (err) { error.textContent = err?.message || 'Không thể cập nhật chi nhánh.'; }
  }));
  screen.querySelectorAll('.w6-branch-toggle').forEach(button => button.addEventListener('click', async () => {
    const branch = branches.find(item => String(item.id) === String(button.dataset.branchId));
    try { await centerEdu.api(`/api/branch-manager/branches/${encodeURIComponent(branch.id)}`, { method: 'POST', body: { status: branch.status === 'active' ? 'inactive' : 'active' } }); await renderCenterManager(centerEdu, route, screen); }
    catch (err) { error.textContent = err?.message || 'Không thể đổi trạng thái chi nhánh.'; }
  }));
  screen.querySelectorAll('.w6-branch-delete').forEach(button => button.addEventListener('click', async () => {
    const branch = branches.find(item => String(item.id) === String(button.dataset.branchId));
    if (!branch || !window.confirm(`Xóa chi nhánh ${branch.name}?`)) return;
    try { await centerEdu.api(`/api/branch-manager/branches/${encodeURIComponent(branch.id)}`, { method: 'DELETE' }); await renderCenterManager(centerEdu, route, screen); }
    catch (err) { error.textContent = err?.message || 'Không thể xóa chi nhánh.'; }
  }));
}

function centerDocumentPermissionMarkup(courses) {
  const options = (courses || []).map(course => `<option value="${esc(course)}">${esc(course)}</option>`).join('');
  return `<section class="w6-document-permission"><header><h1>Phân quyền tài liệu</h1></header><div class="w6-document-controls"><select aria-label="Chọn khóa học"><option value="">Chọn khóa học</option>${options}</select><input placeholder="Tìm kiếm ..." aria-label="Tìm kiếm ..."><button type="button" class="primary">Cập nhật</button></div></section>`;
}

function installCenterSpecialStyles() {
  if (document.querySelector('#w6-center-special-styles')) return;
  const style = document.createElement('style'); style.id = 'w6-center-special-styles'; style.textContent = `
    #screen:has(.w6-center-options) + .filter-strip,#screen:has(.w6-document-permission) + .filter-strip,#screen:has(.w6-center-manager) + .filter-strip{display:none}.w6-center-options-values header{display:flex;align-items:center;justify-content:space-between}.w6-center-options-values header h2{padding:0;border:0}.w6-center-options-values table{width:100%;border-collapse:collapse}.w6-center-options-values th,.w6-center-options-values td{padding:12px 10px;border:1px solid #edf0f6}.w6-center-options-values th{text-align:left}
    .w6-center-manager{width:100%}.w6-center-manager-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}.w6-center-manager-head h1{margin:0}.w6-center-manager table{width:100%;border-collapse:collapse}.w6-center-manager th,.w6-center-manager td{padding:10px;border:1px solid #edf0f6;text-align:left}.w6-center-manager td input{height:32px;border:1px solid #dfe5ee;border-radius:3px;padding:4px 8px}.w6-center-manager td button{margin-right:6px}.w6-center-brand,.w6-center-branches{padding:20px;margin:0 0 18px;background:#fff;border:1px solid #e7ebf3;border-radius:12px}.w6-center-brand>header{margin-bottom:16px}.w6-center-brand h2,.w6-center-branches h2{margin:0 0 5px;font-size:17px}.w6-center-brand header p{margin:0}.w6-center-brand-form .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.w6-center-brand-form label{display:grid;gap:6px}.w6-center-brand-form label.wide,.w6-center-brand-form .wide{grid-column:1/-1}.w6-center-brand-form input:not([type=file]){min-width:0;width:100%}.w6-center-brand-form input[type=file]{font-size:12px}.w6-brand-logo-field{min-width:0;margin:0;padding:12px;border:1px solid #e4e9f1;border-radius:8px}.w6-brand-logo-row{display:flex;align-items:center;gap:16px}.w6-brand-logo-row>div:last-child{display:grid;gap:8px}.w6-brand-logo-preview{width:96px;height:96px;display:grid;place-items:center;overflow:hidden;border:1px dashed #c9d2e1;border-radius:9px;background:#fafbfd;color:#737e92;font-size:12px}.w6-brand-logo-preview img{max-width:100%;max-height:100%;object-fit:contain}.w6-center-brand-form .form-actions{align-items:center}.w6-center-brand-status{margin-right:auto;color:#16714b;font-size:13px}.w6-center-brand-error{margin-top:8px}.w6-center-branches h2{margin-bottom:14px}
    .w6-document-permission header h1{margin:0;font-size:18px;font-weight:500}.w6-document-controls{display:grid;grid-template-columns:1fr 1fr auto;gap:30px;padding:24px}.w6-document-controls input,.w6-document-controls select{height:36px;border:1px solid #e1e5ed;border-radius:3px;padding:0 12px}.w6-document-controls button{height:36px}
    @media(max-width:800px){.w6-center-options{grid-template-columns:1fr}.w6-document-controls{grid-template-columns:1fr}.w6-center-brand{padding:16px}.w6-center-brand-form .form-grid{grid-template-columns:1fr}.w6-center-brand-form label.wide,.w6-center-brand-form .wide{grid-column:auto}.w6-brand-logo-row{align-items:flex-start;flex-direction:column}.w6-center-manager-head{align-items:flex-start;flex-direction:column}}
  `; document.head.append(style);
}

export async function renderCenterSpecial(centerEdu, route, screen) {
  installCenterSpecialStyles();
  const records = await generatedRecords(centerEdu, route);
  if (route === '/center/options') screen.innerHTML = centerOptionsMarkup(records);
  else if (route === '/center/manager/index') { await renderCenterManager(centerEdu, route, screen); return true; }
  else if (route === '/center/document-permission') screen.innerHTML = centerDocumentPermissionMarkup(await courseOptions(centerEdu));
  if (route === '/center/options') bindCenterOptionsActions(centerEdu, route, screen, records);
  // The shared shell appends legacy spec filters beside #screen after route render.
  // These three reference layouts own their controls, so remove that adjacent duplicate.
  const legacyFilters = screen.nextElementSibling;
  if (legacyFilters?.classList.contains('filter-strip')) legacyFilters.remove();
  return true;
}

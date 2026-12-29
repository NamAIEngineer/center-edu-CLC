/* Persisted bulk reassignment for the CRM and Sale potential-customer screens. */
import { setActionPending } from './action_feedback.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function transferErrorMessage(error) {
  if (error?.status === 403) return 'Bạn không có quyền chuyển khách hàng.';
  if (error?.status === 404) return 'Một số hồ sơ không còn khả dụng. Danh sách chưa được thay đổi; hãy tải lại và chọn lại.';
  if (error?.status === 409) return 'Chi nhánh không còn hoạt động hoặc không thuộc phạm vi của bạn.';
  if (error?.status === 400) return 'Thông tin chuyển chưa hợp lệ. Kiểm tra hồ sơ, nhân viên sale và chi nhánh rồi thử lại.';
  return 'Không thể kết nối để chuyển khách hàng. Kiểm tra mạng và thử lại.';
}

async function transferModal(centerEdu, initialIds = []) {
  const [customerPayload, staffPayload, scopePayload] = await Promise.all([
    centerEdu.api('/api/potential-customers'),
    centerEdu.api('/api/crm/sale-owners'),
    centerEdu.api('/api/branch-manager/scope'),
  ]);
  const data = customerPayload.data || [];
  const staff = Array.isArray(staffPayload.data) ? staffPayload.data : [];
  const ownerCounts = new Map();
  staff.forEach(row => ownerCounts.set(String(row.full_name || ''), (ownerCounts.get(String(row.full_name || '')) || 0) + 1));
  const branches = (scopePayload.data?.branches || [])
    .filter(branch => String(branch.status || 'active').toLowerCase() === 'active')
    .map(branch => ({ id: String(branch.id), name: String(branch.name || branch.code || branch.id) }));
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal modal-wide potential-transfer-modal" role="dialog" aria-modal="true" aria-labelledby="potential-transfer-title">
    <h2 id="potential-transfer-title">Chuyển khách hàng</h2>
    <p class="muted">Chọn hồ sơ, nhân viên sale phụ trách và chi nhánh cần chuyển đến.</p>
    <form>
      <div class="potential-transfer-fields">
        <div class="potential-transfer-lists">
          <label>Danh sách khách hàng (${data.length})<input type="search" placeholder="Tìm theo tên hoặc mã khách hàng" data-transfer-search><select multiple size="10" aria-label="Danh sách khách hàng" data-transfer-source>${data.map(row => `<option value="${esc(row.id)}">${esc(row.full_name)} (${esc(row.customer_code)})</option>`).join('')}</select></label>
          <div class="potential-transfer-list-actions"><button type="button" class="ghost" data-transfer-add>Thêm ›</button><button type="button" class="ghost" data-transfer-remove>‹ Bỏ</button></div>
          <label>Hồ sơ sẽ chuyển <span data-transfer-count>0 / 900</span><select multiple size="10" aria-label="Hồ sơ sẽ chuyển" data-transfer-selected></select></label>
        </div>
        <div class="form-grid">
          <label>Chi nhánh<select name="branch_id"><option value="">Giữ nguyên chi nhánh</option>${branches.map(branch => `<option value="${esc(branch.id)}">${esc(branch.name)}</option>`).join('')}</select></label>
          <label>Nhân viên sale phụ trách<select name="sale_owner_user_id" required><option value="">Chọn nhân viên sale</option>${staff.map(row => { const name = String(row.full_name || row.username || `Tài khoản ${row.id}`); const label = ownerCounts.get(name) > 1 ? `${name} · tài khoản #${row.id}` : name; return `<option value="${esc(row.id)}">${esc(label)}</option>`; }).join('')}</select></label>
        </div>
      </div>
      <div class="potential-transfer-footer">
        <div class="form-actions"><button type="button" class="ghost close-modal">Hủy</button><button class="primary" data-transfer-save disabled>Lưu thay đổi</button></div>
        <p class="error modal-error" role="alert" aria-live="polite"></p>
      </div>
    </form>
  </div>`;
  document.body.append(wrap);
  const form = wrap.querySelector('form');
  const source = wrap.querySelector('[data-transfer-source]');
  const selected = wrap.querySelector('[data-transfer-selected]');
  const save = wrap.querySelector('[data-transfer-save]');
  const error = wrap.querySelector('.modal-error');
  const updateCount = () => {
    wrap.querySelector('[data-transfer-count]').textContent = `${selected.options.length} / 900`;
    save.disabled = selected.options.length === 0;
  };
  const requestedIds = new Set((Array.isArray(initialIds) ? initialIds : []).map(id => String(id)).filter(Boolean));
  [...source.options].forEach(option => {
    if (!requestedIds.has(String(option.value))) return;
    option.selected = false;
    selected.append(option);
    requestedIds.delete(String(option.value));
  });
  updateCount();
  if (requestedIds.size) error.textContent = 'Một số hồ sơ không còn khả dụng. Hãy tải lại danh sách rồi thử lại.';
  wrap.querySelector('[data-transfer-search]').addEventListener('input', event => {
    const needle = event.target.value.toLocaleLowerCase('vi');
    [...source.options].forEach(option => { option.hidden = !option.text.toLocaleLowerCase('vi').includes(needle); });
  });
  wrap.querySelector('[data-transfer-add]').addEventListener('click', () => {
    const options = [...source.selectedOptions].filter(option => !option.hidden);
    if (selected.options.length + options.length > 900) { error.textContent = 'Chỉ chọn tối đa 900 khách hàng.'; return; }
    options.forEach(option => { option.selected = false; selected.append(option); });
    error.textContent = '';
    updateCount();
  });
  wrap.querySelector('[data-transfer-remove]').addEventListener('click', () => {
    [...selected.selectedOptions].forEach(option => { option.selected = false; source.append(option); });
    updateCount();
  });
  const close = () => wrap.remove();
  wrap.querySelector('.close-modal').addEventListener('click', close);
  let saving = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(form);
    const owner = Number(values.get('sale_owner_user_id'));
    const ids = [...selected.options].map(option => Number(option.value));
    if (!owner || !ids.length) return;
    const payload = { ids, sale_owner_user_id: owner };
    const branchId = String(values.get('branch_id') || '').trim();
    if (branchId) payload.branch_id = Number(branchId);
    saving = true;
    error.textContent = '';
    const restore = setActionPending(form, save, 'Đang chuyển…');
    try {
      const result = await centerEdu.api('/api/potential-customers/bulk-transfer', { method: 'POST', body: payload });
      close();
      centerEdu.toast?.(`Đã chuyển ${result.data?.count ?? ids.length} khách hàng.`);
      window.history.replaceState({}, '', location.pathname + location.search);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch (failure) {
      updateCount();
      error.textContent = transferErrorMessage(failure);
    } finally {
      restore();
      saving = false;
    }
  });
  wrap.querySelector('[data-transfer-search]').focus();
}

export function register(centerEdu = globalThis.CenterEdu) {
  if (!centerEdu || document.documentElement.dataset.crmPotentialActionsBound) return;
  document.documentElement.dataset.crmPotentialActionsBound = 'true';
  let openingTransfer = false;
  const openTransfer = async (ids = [], trigger = null) => {
    if (openingTransfer) return;
    openingTransfer = true;
    const button = trigger || document.querySelector('.transfer-potential');
    const stopLoading = button ? setActionPending(button, button, 'Đang tải…') : () => {};
    try { await transferModal(centerEdu, ids); }
    catch (failure) { centerEdu.toast?.(transferErrorMessage(failure)); }
    finally { stopLoading(); openingTransfer = false; }
  };
  document.addEventListener('center-edu:potential-transfer', event => {
    if (!['/crm/potential/index', '/sale/potential/index'].includes(location.pathname)) return;
    void openTransfer(event.detail?.ids || []);
  });
  document.addEventListener('click', async event => {
    if (!['/crm/potential/index', '/sale/potential/index'].includes(location.pathname)) return;
    const button = event.target.closest('.transfer-potential');
    if (!button) return;
    event.preventDefault();
    void openTransfer([], button);
  });
  const style = document.createElement('style');
  style.textContent = '.potential-transfer-modal{display:flex;flex-direction:column;width:min(1050px,94vw);max-height:min(90vh,900px);overflow:hidden}.potential-transfer-modal form{display:flex;flex:1 1 auto;flex-direction:column;min-height:0}.potential-transfer-fields{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain}.potential-transfer-footer{flex:0 0 auto;padding-top:12px;margin-top:12px;border-top:1px solid #e8ebf2;background:#fff}.potential-transfer-footer .form-actions{margin-top:0}.potential-transfer-footer .modal-error:empty{display:none}.potential-transfer-lists{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:20px;margin-bottom:24px}.potential-transfer-lists select{width:100%;min-width:0;border:1px solid #ebedf2;border-radius:3px;padding:6px;background:white;color:#575962}.potential-transfer-lists input{height:35px;border-radius:4px}.potential-transfer-list-actions{display:flex;flex-direction:column;justify-content:center;gap:10px}.potential-transfer-lists label{min-width:0;font-weight:400}.potential-transfer-modal .form-grid select,.potential-transfer-modal .form-grid input{height:38px;border-radius:4px}.potential-transfer-modal .form-grid label{font-weight:400}@media(max-width:650px){.potential-transfer-modal{width:min(94vw,520px);padding:18px;max-height:92vh}.potential-transfer-lists{grid-template-columns:minmax(0,1fr);gap:10px}.potential-transfer-list-actions{flex-direction:row}.potential-transfer-lists select{height:140px}.potential-transfer-modal .form-actions{flex-wrap:wrap}}@media(prefers-reduced-motion:reduce){.potential-transfer-modal .button-spinner{animation:none}}';
  document.head.append(style);
}

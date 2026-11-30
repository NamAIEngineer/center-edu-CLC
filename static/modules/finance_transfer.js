import { bindFinanceRouteTabs } from './finance_tab_views.js';
/* Customer-facing transfer screen for /finance/transfer/index.
 * Owns the observed shape: one search, three tabs, ten columns, one export.
 */
export const financeTransfer = {
  route: '/finance/transfer/index',
  tabs: ['Chuyển nhượng hợp đồng', 'Chuyển nhượng khoản thu vật phẩm', 'Danh sách hợp đồng chênh lệch phí khi chuyển lớp'],
  columns: ['No.', 'Mã chuyển nhượng', 'Ngày chuyển nhượng', 'Học viên chuyển', 'Hợp đồng', 'Khóa học', 'Học viên nhận', 'Số tiền nhận', 'Ghi chú', 'Action'],
  filters: ['q'],
  actions: ['Xuất Excel'],
  permissions: { read: ['ADMIN', 'STAFF'], write: ['ADMIN', 'STAFF'] },
  statusLabels: Object.freeze({ PENDING: 'Chưa xử lý', PROCESSED: 'Đã xử lý', CANCELLED: 'Đã hủy' }),
};

export const transferFields = [
  { name: 'transfer_code', label: 'Mã chuyển nhượng', required: true },
  { name: 'transfer_date', label: 'Ngày chuyển nhượng', type: 'date-text', required: true },
  { name: 'from_student_id', label: 'Học viên chuyển', required: true },
  { name: 'to_student_id', label: 'Học viên nhận', required: true },
  { name: 'contract_id', label: 'Hợp đồng' }, { name: 'course_id', label: 'Khóa học' },
  { name: 'amount_received', label: 'Số tiền nhận', type: 'number' },
  { name: 'status', label: 'Trạng thái', options: Object.entries(financeTransfer.statusLabels) },
  { name: 'note', label: 'Ghi chú' },
];

export const transferQuery = (filters = {}) => {
  const p = new URLSearchParams(); const value = String(filters.q ?? '').trim();
  if (value) p.set('q', value); return p;
};
export const loadTransfers = (apiFetch, filters = {}) => apiFetch(`/api/finance/transfers?${transferQuery(filters)}`);
export const exportTransfers = (apiFetch, filters = {}) => apiFetch(`/api/export/finance-transfers?${transferQuery(filters)}`);
export const transferStatusLabel = value => financeTransfer.statusLabels[String(value || '').toUpperCase()] || '';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const displayDate = value => { const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : escapeHtml(value || ''); };
const money = value => `${Number(value || 0).toLocaleString('vi-VN')} VND`;
const studentCell = (row, prefix) => {
  const lines = [row[`${prefix}_student_name`], row[`${prefix}_student_code`], row[`${prefix}_student_phone`]].filter(Boolean);
  return lines.map((line, index) => index === 0 ? `<b>${escapeHtml(line)}</b>` : `<small>${escapeHtml(line)}</small>`).join('');
};
const tableRow = (row, index) => {
  const view = row.view || row.tab || row.transfer_type || row.type || '';
  const action = `<button type="button" class="small-action finance-transfer-view" data-id="${escapeHtml(row.id)}" title="Xem">👁</button><button type="button" class="small-action finance-transfer-print" data-id="${escapeHtml(row.id)}" title="In">🖶</button>`;
  return `<tr${view ? ` data-view="${escapeHtml(view)}"` : ''}><td>${index + 1}</td><td>${escapeHtml(row.transfer_code || '')}</td><td>${displayDate(row.transfer_date)}</td><td class="finance-transfer-person">${studentCell(row, 'from')}</td><td>${escapeHtml(row.contract_code || '')}</td><td>${escapeHtml(row.course_name || row.course_code || '')}</td><td class="finance-transfer-person">${studentCell(row, 'to')}</td><td><b>${money(row.amount_received)}</b></td><td>${escapeHtml(row.note || '')}</td><td>${action}</td></tr>`;
};

function transferViewModal(row) {
  const wrap = document.createElement('div'); wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h2>Chuyển nhượng ${escapeHtml(row.transfer_code || '')}</h2><p>Ngày chuyển nhượng: ${displayDate(row.transfer_date) || '—'}</p><p>Hợp đồng: ${escapeHtml(row.contract_code || '—')}</p><p>Khóa học: ${escapeHtml(row.course_name || row.course_code || '—')}</p><p>Học viên chuyển: ${escapeHtml(row.from_student_name || '—')} (${escapeHtml(row.from_student_code || '—')})</p><p>Học viên nhận: ${escapeHtml(row.to_student_name || '—')} (${escapeHtml(row.to_student_code || '—')})</p><p>Số tiền nhận: ${money(row.amount_received)}</p><p>Ghi chú: ${escapeHtml(row.note || '—')}</p><p>Trạng thái: ${escapeHtml(transferStatusLabel(row.status) || row.status || '—')}</p><div class="form-actions"><button type="button" class="ghost finance-transfer-view-close">Đóng</button><button type="button" class="primary finance-transfer-view-print">In</button></div></div>`;
  document.body.append(wrap);
  wrap.querySelector('.finance-transfer-view-close').onclick = () => wrap.remove();
  wrap.querySelector('.finance-transfer-view-print').onclick = () => printTransfer(row);
}

function printTransfer(row) {
  const sheet = document.createElement('section'); sheet.id = 'finance-bill-print';
  sheet.innerHTML = `<h1>Chuyển nhượng hợp đồng ${escapeHtml(row.transfer_code || '')}</h1><p>Ngày chuyển nhượng: ${displayDate(row.transfer_date) || '—'}</p><p>Hợp đồng: ${escapeHtml(row.contract_code || '—')}</p><p>Khóa học: ${escapeHtml(row.course_name || row.course_code || '—')}</p><p>Học viên chuyển: ${escapeHtml(row.from_student_name || '—')} (${escapeHtml(row.from_student_code || '—')})</p><p>Học viên nhận: ${escapeHtml(row.to_student_name || '—')} (${escapeHtml(row.to_student_code || '—')})</p><p>Số tiền nhận: ${money(row.amount_received)}</p><p>Ghi chú: ${escapeHtml(row.note || '—')}</p><p>Trạng thái: ${escapeHtml(transferStatusLabel(row.status) || row.status || '—')}</p>`;
  document.body.append(sheet);
  window.addEventListener('afterprint', () => sheet.remove(), { once: true });
  window.print();
}

async function renderFinanceTransfers(screen, context = {}) {
  const response = await context.api('/api/finance/transfers');
  const itemView = new URLSearchParams(location.search).get('view') === 'item';
  let rows = (Array.isArray(response?.data) ? response.data : []).filter(row => (row.transfer_kind || 'contract') === (itemView ? 'item' : 'contract'));
  const columns = itemView ? financeTransfer.columns.map((label,index)=>index===4?'Phiếu thu vật phẩm':index===5?'Vật phẩm':label) : financeTransfer.columns;
  const renderRow = (row,index) => tableRow(itemView ? {...row,contract_code:row.item_receipt_code,course_name:row.item_name} : row,index);
  const tabs = financeTransfer.tabs.map((label, index) => `<button type="button" class="ref-tab${index === 0 ? ' active' : ''}" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}">${escapeHtml(label)}</button>`).join('');
  const headers = columns.map(label => `<th>${escapeHtml(label)}</th>`).join('');
  const pageRows = rows.slice(0, 5);
  screen.innerHTML = `<section class="card finance-transfer-screen"><div class="ref-tabs" role="tablist">${tabs}</div><div class="finance-transfer-toolbar"><div class="filter-strip"><label><input class="finance-transfer-query" placeholder="Tìm trong bảng..." aria-label="Tìm trong bảng..."></label></div><button class="primary" type="button" data-finance-transfer-export>Xuất Excel</button></div><div class="table-wrap"><table><thead><tr>${headers}</tr></thead><tbody>${pageRows.map(renderRow).join('')}</tbody></table></div><div class="finance-transfer-footer">Hiển thị ${pageRows.length ? 1 : 0} đến ${pageRows.length} của ${rows.length} bản ghi</div></section>`;
  const input = screen.querySelector('.finance-transfer-query');
  input?.addEventListener('input', async () => { const query = String(input.value || '').trim(); const next = await context.api(`/api/finance/transfers${query ? `?q=${encodeURIComponent(query)}` : ''}`); rows = (Array.isArray(next?.data) ? next.data : []).filter(row=>(row.transfer_kind || 'contract')===(itemView?'item':'contract')); const body = screen.querySelector('tbody'); if (body) body.innerHTML = rows.slice(0,5).map(renderRow).join(''); });
  screen.querySelector('[data-finance-transfer-export]')?.addEventListener('click', () => { const query = String(input?.value || '').trim(); const link = document.createElement('a'); link.href = `/api/export/finance-transfers${query ? `?q=${encodeURIComponent(query)}` : ''}`; link.download = 'finance-transfers.csv'; document.body.append(link); link.click(); link.remove(); });
  screen.querySelector('tbody')?.addEventListener('click', e => {
    const view = e.target.closest('.finance-transfer-view'), print = e.target.closest('.finance-transfer-print');
    const id = view?.dataset.id || print?.dataset.id;
    if (!id) return;
    const row = rows.find(r => String(r.id) === String(id));
    if (!row) return;
    if (view) transferViewModal(row); else if (print) printTransfer(row);
  });
  // Bind after the selected persisted transfer projection has rendered.
  bindFinanceTabState(screen);
  return true;
}

function bindFinanceTabState(screen) { bindFinanceRouteTabs(screen, 'transfer'); }

export function register(global) {
  const host = global || {}; host.financeTransfer = financeTransfer;
  if (typeof host.registerScreen === 'function') host.registerScreen(financeTransfer.route, renderFinanceTransfers);
  return financeTransfer;
}

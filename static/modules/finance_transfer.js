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
  const name = row[`${prefix}_student_name`];
  const details = [
    row[`${prefix}_student_code`],
    displayDate(row[`${prefix}_student_date_of_birth`]),
    row[`${prefix}_student_phone`],
    row[`${prefix}_student_email`],
  ].filter(Boolean);
  return `${name ? `<b>${escapeHtml(name)}</b>` : ''}${details.map(line => `<small>${escapeHtml(line)}</small>`).join('')}`;
};
const tableRow = (row, index, itemView = false) => {
  const action = `<button type="button" class="finance-transfer-print" data-id="${escapeHtml(row.id)}" aria-label="In phiếu chuyển nhượng" title="In phiếu chuyển nhượng"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/><path d="M18 11h.01"/></svg></button>`;
  const courseOrItem = itemView
    ? [row.item_name, row.item_receipt_code].filter(Boolean).map(escapeHtml).join(' · ')
    : escapeHtml(row.course_name || row.course_code || '');
  return `<tr><td>${index + 1}</td><td>${escapeHtml(row.transfer_code || '')}</td><td>${displayDate(row.transfer_date)}</td><td class="finance-transfer-person">${studentCell(row, 'from')}</td><td>${escapeHtml(row.contract_code || '')}</td><td>${courseOrItem}</td><td class="finance-transfer-person">${studentCell(row, 'to')}</td><td><b>${money(row.amount_received)}</b></td><td>${escapeHtml(row.note || '')}</td><td>${action}</td></tr>`;
};

function printTransfer(row) {
  const popup = window.open('about:blank', '_blank');
  if (!popup) { globalThis.CenterEdu?.toast?.('Trình duyệt đang chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.'); return; }
  const isItem = (row.transfer_kind || 'contract') === 'item';
  const title = isItem ? 'PHIẾU CHUYỂN NHƯỢNG KHOẢN THU VẬT PHẨM' : 'PHIẾU CHUYỂN NHƯỢNG';
  const centerName = document.querySelector('.center-selector span:nth-child(2)')?.textContent?.trim() || 'Center EDU';
  const logoElement = document.querySelector('.brand-mark img');
  let logoUrl = '';
  if (logoElement?.complete && logoElement.naturalWidth > 0) {
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 230 / logoElement.naturalWidth);
      canvas.width = Math.max(1, Math.round(logoElement.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(logoElement.naturalHeight * scale));
      canvas.getContext('2d')?.drawImage(logoElement, 0, 0, canvas.width, canvas.height);
      logoUrl = canvas.toDataURL('image/png');
    } catch { /* use the original image URL when the browser blocks canvas access */ }
  }
  try {
    if (!logoUrl) {
      const candidate = new URL(logoElement?.currentSrc || logoElement?.getAttribute('src') || '', location.href);
      if (candidate.protocol === 'http:' || candidate.protocol === 'https:') logoUrl = candidate.href;
    }
  } catch { /* the receipt falls back to the center name when no logo is configured */ }
  const brandMarkup = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="" data-center-logo><span class="brand-fallback" hidden>${escapeHtml(centerName)}</span>`
    : `<span>${escapeHtml(centerName)}</span>`;
  const lineCode = isItem ? row.item_receipt_code : row.contract_code;
  const lineName = isItem ? row.item_name : (row.course_name || row.course_code);
  const studentDetails = prefix => [
    row[`${prefix}_student_code`] ? `Mã học viên: ${row[`${prefix}_student_code`]}` : '',
    row[`${prefix}_student_date_of_birth`] ? `Ngày sinh: ${displayDate(row[`${prefix}_student_date_of_birth`])}` : '',
    row[`${prefix}_student_phone`] ? `Điện thoại: ${row[`${prefix}_student_phone`]}` : '',
    row[`${prefix}_student_email`] ? `Email: ${row[`${prefix}_student_email`]}` : '',
  ].filter(Boolean).map(value => `<div>${escapeHtml(value)}</div>`).join('');
  const copy = () => `<article class="receipt-copy"><header><div class="brand">${brandMarkup}</div><div class="receipt-title"><strong>${escapeHtml(centerName)}</strong><b>${title}</b><small>Mã chuyển nhượng: ${escapeHtml(row.transfer_code || '—')}<br>Ngày chuyển nhượng: ${displayDate(row.transfer_date) || '—'}</small></div></header><section class="party"><b>Học viên chuyển phí: ${escapeHtml(row.from_student_name || '—')}</b>${studentDetails('from')}</section><div class="unit">Đơn vị tính: VND</div><table><thead><tr><th>${isItem ? 'Mã phiếu thu' : 'Mã hợp đồng'}</th><th>${isItem ? 'Vật phẩm' : 'Khóa học'}</th><th>Số tiền chuyển</th></tr></thead><tbody><tr><td>${escapeHtml(lineCode || '—')}</td><td>${escapeHtml(lineName || '—')}</td><td>${Number(row.amount_received || 0).toLocaleString('vi-VN')}</td></tr></tbody></table><section class="party receiver"><b>Học viên nhận phí: ${escapeHtml(row.to_student_name || '—')}</b>${studentDetails('to')}</section><div class="unit">Đơn vị tính: VND</div><table><thead><tr><th>${isItem ? 'Mã phiếu thu' : 'Mã hợp đồng'}</th><th>${isItem ? 'Vật phẩm' : 'Khóa học'}</th><th>Số tiền chuyển</th></tr></thead><tbody><tr><td>${escapeHtml(lineCode || '—')}</td><td>${escapeHtml(lineName || '—')}</td><td>${Number(row.amount_received || 0).toLocaleString('vi-VN')}</td></tr></tbody></table><footer><div><b>Học viên chuyển phí</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>Học viên nhận phí</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>Người lập phiếu</b><small>(Ký, ghi rõ họ tên)</small><strong>${escapeHtml(row.created_by_name || '')}</strong></div></footer></article>`;
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phiếu chuyển nhượng</title><style>
    *{box-sizing:border-box}body{margin:0;background:#ccc;color:#20242c;font:12px Arial,sans-serif}.print-controls{position:fixed;top:20px;left:24px;z-index:2;width:150px;padding:12px;background:#fff;border-radius:6px;box-shadow:0 2px 14px #777}.print-controls label{display:block;margin:0 0 9px}.print-controls button{width:100%;margin-top:8px;padding:10px;border:0;border-radius:4px;background:#17a2b8;color:#fff;font-weight:700;cursor:pointer}.receipts{padding:20px 20px 20px 200px}.receipt-copy{width:210mm;min-height:277mm;margin:0 auto 18px;padding:12mm 14mm;background:white;box-shadow:0 0 8px #999}.receipt-copy header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:10px;border-bottom:1px solid #bbb}.brand{display:flex;align-items:flex-start;max-width:130px;min-height:40px;padding:8px 5px;color:#1265a5;font-weight:800}.brand img{display:block;max-width:115px;max-height:40px;object-fit:contain}.brand-fallback{max-width:115px;font-size:11px}.receipt-title{text-align:right}.receipt-title strong,.receipt-title b,.receipt-title small{display:block}.receipt-title strong{font-size:14px;text-transform:uppercase}.receipt-title b{margin-top:8px;font-size:17px}.receipt-title small{margin-top:8px;line-height:1.5}.party{margin-top:14px;line-height:1.5}.party> b{display:block;margin-bottom:3px}.receiver{margin-top:32px}.unit{text-align:right;margin:8px 0 3px}table{width:100%;border-collapse:collapse}th,td{padding:7px;border:1px solid #cdd2d8;text-align:left}footer{display:grid;grid-template-columns:repeat(3,1fr);gap:15px;margin:48px 0 0;text-align:center}footer b,footer small,footer strong{display:block}footer strong{margin-top:58px}.receipt-copy[data-copy="2"]{margin-top:0}@media print{body{background:#fff}.print-controls{display:none}.receipts{padding:0}.receipt-copy{margin:0 auto;box-shadow:none;break-inside:avoid}}@media(max-width:800px){.print-controls{position:static;width:auto;margin:12px}.receipts{padding:8px}.receipt-copy{width:100%;min-height:0;padding:18px;overflow:auto}}
  </style><style id="page-format">@page{size:A4 portrait;margin:10mm}</style></head><body><aside class="print-controls" aria-label="Tùy chọn in"><label><input type="radio" name="layout" value="a5-landscape"> A5 - Khổ ngang</label><label><input type="radio" name="layout" value="a4-landscape"> A4 - Khổ ngang</label><label><input type="radio" name="layout" value="a4-portrait" checked> A4 - Khổ dọc</label><label><input type="radio" name="layout" value="a4-split"> A4 - split</label><button type="button" id="print-transfer">▣ In</button></aside><main class="receipts" id="receipts">${copy()}</main></body></html>`;
  const doc = popup.document;
  doc.open(); doc.write(html); doc.close();
  const printAssetsReady = Promise.all([...doc.querySelectorAll('[data-center-logo]')].map(image => new Promise(resolve => {
    const fallback = image.nextElementSibling;
    const showFallback = () => { image.hidden = true; if (fallback) fallback.hidden = false; };
    const finish = () => { clearTimeout(timeout); if (!image.naturalWidth) showFallback(); resolve(); };
    const timeout = setTimeout(finish, 3000);
    if (image.complete) finish();
    else {
      image.addEventListener('load', finish, { once: true });
      image.addEventListener('error', finish, { once: true });
    }
  })));
  const receipts = doc.querySelector('#receipts');
  const setLayout = value => {
    const format = {
      'a5-landscape': ['A5', 'landscape'],
      'a4-landscape': ['A4', 'landscape'],
      'a4-portrait': ['A4', 'portrait'],
      'a4-split': ['A4', 'portrait'],
    }[value] || ['A4', 'portrait'];
    doc.querySelector('#page-format').textContent = `@page{size:${format[0]} ${format[1]};margin:10mm}`;
    const split = value === 'a4-split';
    receipts.innerHTML = split ? `${copy().replace('<article class="receipt-copy">', '<article class="receipt-copy" data-copy="1">')}${copy().replace('<article class="receipt-copy">', '<article class="receipt-copy" data-copy="2">')}` : copy();
    receipts.classList.toggle('split', split);
    doc.querySelectorAll('.receipt-copy').forEach(node => { if (split) node.style.cssText = 'width:180mm;min-height:132mm;padding:6mm 8mm;font-size:10px'; else node.style.cssText = ''; });
  };
  doc.querySelectorAll('input[name="layout"]').forEach(input => input.addEventListener('change', () => setLayout(input.value)));
  doc.querySelector('#print-transfer')?.addEventListener('click', async () => {
    await printAssetsReady;
    popup.print();
  });
}

async function renderFinanceTransfers(screen, context = {}) {
  const response = await context.api('/api/finance/transfers');
  const itemView = new URLSearchParams(location.search).get('view') === 'item';
  let rows = (Array.isArray(response?.data) ? response.data : []).filter(row => (row.transfer_kind || 'contract') === (itemView ? 'item' : 'contract'));
  const columns = itemView ? financeTransfer.columns.map((label,index)=>index===4?'Hợp đồng':index===5?'Vật phẩm/ Khoản thu':label) : financeTransfer.columns;
  let page = 1, pageSize = 5;
  let filteredRows = rows;
  const renderRows = () => {
    const start = (page - 1) * pageSize;
    screen.querySelector('tbody').innerHTML = filteredRows.slice(start, start + pageSize).map((row,index) => tableRow(row,start+index,itemView)).join('') || `<tr><td class="finance-transfer-empty" colspan="${columns.length}">Không tìm thấy dữ liệu</td></tr>`;
    const end = Math.min(start + pageSize, filteredRows.length);
    screen.querySelector('.finance-transfer-count').textContent = `Hiển thị ${filteredRows.length ? start + 1 : 0} đến ${end} của ${filteredRows.length} bản ghi`;
    const pages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    screen.querySelector('.finance-transfer-pages').innerHTML = Array.from({length: pages}, (_,index) => `<button type="button" class="${page === index + 1 ? 'active' : ''}" data-page="${index + 1}" aria-label="Trang ${index + 1}"${page === index + 1 ? ' aria-current="page"' : ''}>${index + 1}</button>`).join('');
    screen.querySelector('.finance-transfer-prev').disabled = page <= 1;
    screen.querySelector('.finance-transfer-next').disabled = page >= pages;
  };
  const tabs = financeTransfer.tabs.map((label, index) => `<button type="button" class="ref-tab${index === 0 ? ' active' : ''}" role="tab" aria-selected="${index === 0 ? 'true' : 'false'}">${escapeHtml(label)}</button>`).join('');
  const headers = columns.map(label => `<th>${escapeHtml(label)}</th>`).join('');
  screen.innerHTML = `<section class="card finance-transfer-screen"><div class="ref-tabs" role="tablist">${tabs}</div><div class="finance-transfer-toolbar"><label class="finance-transfer-search"><input class="finance-transfer-query" placeholder="Tìm trong bảng..." aria-label="Tìm trong bảng..."></label><button class="primary" type="button" data-finance-transfer-export><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v4h16v-4"/></svg>Xuất Excel</button></div><p class="finance-transfer-scroll-hint">Vuốt ngang hoặc nhấn phím ← / → để xem các cột còn lại.</p><div class="table-wrap" role="region" aria-label="Bảng chuyển nhượng, cuộn ngang để xem các cột" tabindex="0"><table><thead><tr>${headers}</tr></thead><tbody></tbody></table></div><div class="finance-transfer-footer"><span class="finance-transfer-count"></span><nav class="finance-transfer-pagination" aria-label="Phân trang"><button type="button" class="finance-transfer-prev" aria-label="Trang trước">‹</button><span class="finance-transfer-pages"></span><button type="button" class="finance-transfer-next" aria-label="Trang sau">›</button></nav></div></section>`;
  const tableRegion = screen.querySelector('.finance-transfer-screen .table-wrap');
  tableRegion?.addEventListener('keydown', event => {
    if (event.target !== tableRegion || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = Math.max(48, Math.round(tableRegion.clientWidth * 0.12));
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    tableRegion.scrollLeft = Math.max(0, Math.min(tableRegion.scrollWidth - tableRegion.clientWidth, tableRegion.scrollLeft + direction * step));
  });
  if (itemView) screen.querySelector('[data-finance-transfer-export]')?.remove();
  const input = screen.querySelector('.finance-transfer-query');
  input?.addEventListener('input', async () => { const query = String(input.value || '').trim(); const next = await context.api(`/api/finance/transfers${query ? `?q=${encodeURIComponent(query)}` : ''}`); rows = (Array.isArray(next?.data) ? next.data : []).filter(row=>(row.transfer_kind || 'contract')===(itemView?'item':'contract')); filteredRows = rows; page = 1; renderRows(); });
  screen.querySelector('.finance-transfer-prev')?.addEventListener('click', () => { if (page > 1) { page--; renderRows(); } });
  screen.querySelector('.finance-transfer-next')?.addEventListener('click', () => { if (page < Math.ceil(filteredRows.length / pageSize)) { page++; renderRows(); } });
  screen.querySelector('.finance-transfer-pages')?.addEventListener('click', event => { const button = event.target.closest('[data-page]'); if (button) { page = Number(button.dataset.page) || 1; renderRows(); } });
  screen.querySelector('[data-finance-transfer-export]')?.addEventListener('click', () => { const query = String(input?.value || '').trim(); const link = document.createElement('a'); link.href = `/api/export/finance-transfers${query ? `?q=${encodeURIComponent(query)}` : ''}`; link.download = 'finance-transfers.csv'; document.body.append(link); link.click(); link.remove(); });
  screen.querySelector('tbody')?.addEventListener('click', event => {
    const print = event.target.closest('.finance-transfer-print');
    const id = print?.dataset.id;
    if (!id) return;
    const row = rows.find(r => String(r.id) === String(id));
    if (!row) return;
    printTransfer(row);
  });
  renderRows();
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

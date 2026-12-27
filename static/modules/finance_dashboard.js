/* Persisted finance dashboard projection for finance and CRM home screens. */
export const financeDashboard = {
  route: '/dashboard/finance',
  crmRoute: '/dashboard/crm',
  headings: ['Hợp đồng - Hóa đơn phát sinh hôm nay', 'Hợp đồng', 'Tiền hợp đồng', 'Hóa đơn', 'Quản lý kho ( vật phẩm )', 'Thu - Nợ', 'Các chương trình ưu đãi đang chạy'],
  metrics: ['today_contract_count', 'today_contract_amount_vnd', 'today_bill_count', 'monthly_chart', 'active_promotions'],
  metricLabels: { today_contract_count: 'Hợp đồng', today_contract_amount_vnd: 'Tiền hợp đồng', today_bill_count: 'Hóa đơn' },
  permissions: { read: ['ADMIN', 'STAFF'], write: [] },
};

export const loadFinanceDashboard = (apiFetch, query = {}) => {
  const params = new URLSearchParams(query);
  return apiFetch(`/api/dashboard/finance${params.toString() ? `?${params}` : ''}`);
};

export const formatFinanceMetric = value => `${Number(value || 0).toLocaleString('vi-VN')} VND`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const amount = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const SERIES = [
  { key: 'estimated_revenue_vnd', name: 'Doanh thu tạm tính', color: '#00c5dc' },
  { key: 'collected_vnd', name: 'Thực thu', color: '#36a3f7' },
  { key: 'debt_vnd', name: 'Nợ', color: '#34bfa3' },
  { key: 'target_vnd', name: 'Chỉ tiêu', color: '#f4516c', type: 'spline' },
];

function hasFinanceAccess(state) {
  if (String(state?.user?.role || '').toUpperCase() === 'ADMIN') return true;
  const routes = state?.policy?.allowed_routes;
  const matches = pattern => pattern === '*' || (String(pattern || '').endsWith('*')
    ? financeDashboard.route.startsWith(String(pattern).slice(0, -1))
    : pattern === financeDashboard.route);
  return Array.isArray(routes) && routes.some(matches);
}

function chart(months) {
  const rows = Array.isArray(months) ? months : [];
  if (!rows.length || !rows.some(row => SERIES.some(series => amount(row?.[series.key]) !== 0))) {
    return '<div class="finance-dashboard-chart finance-dashboard-chart-empty" role="img" aria-label="Chưa có dữ liệu theo tháng">Chưa có dữ liệu theo tháng.</div>';
  }
  const max = Math.max(1, ...rows.flatMap(row => SERIES.map(series => Math.max(0, amount(row?.[series.key])))));
  const plot = { left: 160, right: 806, top: 22, bottom: 204 };
  const groupWidth = (plot.right - plot.left) / rows.length;
  const barWidth = Math.min(22, groupWidth / 7);
  const barSeries = SERIES.filter(series => series.type !== 'spline');
  const groups = rows.map((row, monthIndex) => {
    const center = plot.left + groupWidth * (monthIndex + 0.5);
    const values = barSeries.map((series, seriesIndex) => {
      const value = Math.max(0, amount(row?.[series.key]));
      const height = value === 0 ? 0 : Math.max(1, value / max * (plot.bottom - plot.top - 16));
      const x = center + (seriesIndex - 1) * (barWidth + 7) - barWidth / 2;
      const y = plot.bottom - height;
      return height ? `<rect data-chart-series="${series.key}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height.toFixed(1)}" rx="2" fill="${series.color}"><title>${escapeHtml(series.name)} ${escapeHtml(formatFinanceMetric(value))}</title></rect>` : '';
    }).join('');
    const month = String(row?.month || '');
    const label = month.length >= 7 ? `${month.slice(5, 7)}-${month.slice(0, 4)}` : month;
    return `${values}<text data-month="${escapeHtml(month)}" x="${center.toFixed(1)}" y="229" text-anchor="middle">${escapeHtml(label)}</text>`;
  }).join('');
  const yFor = value => plot.bottom - Math.max(0, value) / max * (plot.bottom - plot.top - 16);
  const target = SERIES.find(series => series.type === 'spline');
  const points = rows.map((row, index) => ({
    x: plot.left + groupWidth * (index + 0.5),
    y: yFor(amount(row?.[target.key])),
    value: amount(row?.[target.key]),
  }));
  const targetPath = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const ticks = [0, 0.5, 1].map(fraction => {
    const value = Math.round(max * fraction);
    const y = yFor(value);
    return `<line x1="${plot.left}" y1="${y.toFixed(1)}" x2="${plot.right}" y2="${y.toFixed(1)}" stroke="#edf0f5"/><text x="${plot.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${escapeHtml(formatFinanceMetric(value))}</text>`;
  }).join('');
  const targetMarkup = `<g data-chart-series="${target.key}"><path d="${targetPath}" fill="none" stroke="${target.color}" stroke-width="3"/>${points.map(point => `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4" fill="${target.color}"><title>${escapeHtml(target.name)} ${escapeHtml(formatFinanceMetric(point.value))}</title></circle>`).join('')}</g>`;
  return `<svg class="finance-dashboard-chart" viewBox="0 0 830 248" role="img" aria-label="Biểu đồ doanh thu tạm tính, thực thu, nợ và chỉ tiêu trong ${rows.length} tháng">${ticks}${groups}${targetMarkup}</svg>`;
}

function styleText() {
  return `#screen:has(.finance-dashboard-screen){padding:0!important;background:transparent!important;border:0!important;box-shadow:none!important}.content:has(.finance-dashboard-screen)>.breadcrumb{display:none!important}.finance-dashboard-screen{display:block}.finance-dashboard-screen .finance-dashboard-grid{display:grid!important;grid-template-columns:repeat(12,minmax(0,1fr));gap:28px}.finance-dashboard-screen .finance-dashboard-grid>.card{background:#fff;border:1px solid #e6e8ef;border-radius:2px;min-height:330px;overflow:hidden}.finance-dashboard-screen .finance-dashboard-contract{grid-column:span 4}.finance-dashboard-screen .finance-dashboard-inventory{grid-column:span 8;min-height:330px!important}.finance-dashboard-screen .finance-dashboard-cash,.finance-dashboard-screen .finance-dashboard-promotions{grid-column:span 6}.finance-dashboard-screen .finance-dashboard-promotions{min-height:330px!important}.finance-dashboard-screen .finance-dashboard-grid h2{font-size:18px;font-weight:500;padding:22px;margin:0;border-bottom:1px solid #e6e8ef}.finance-dashboard-screen .finance-dashboard-metric{display:flex;justify-content:space-between;padding:15px 28px;border-bottom:1px dashed #e1e4eb}.finance-dashboard-screen .finance-dashboard-metric strong{font-size:22px;color:#68707f}.finance-dashboard-screen .finance-dashboard-contract .finance-dashboard-metric{margin:0 25px}.finance-dashboard-screen .finance-dashboard-promotion{padding:16px 28px;border-bottom:1px dashed #e1e4eb;color:#5362ed}.finance-dashboard-screen .finance-dashboard-chart{display:block;width:calc(100% - 24px);height:auto;margin:18px 12px 6px}.finance-dashboard-screen .finance-dashboard-chart text{font-size:10px;fill:#68707f}.finance-dashboard-screen .finance-dashboard-chart-empty{min-height:170px;display:grid;place-items:center;color:#727989}.finance-dashboard-screen .finance-dashboard-legend{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px 14px;padding:0 16px 12px;font-size:13px;line-height:1.4}.finance-dashboard-screen .finance-dashboard-legend span{white-space:nowrap}.finance-dashboard-screen .finance-dashboard-legend button{border:0;background:transparent;color:#5362ed;padding:5px 2px;cursor:pointer}.finance-dashboard-screen .finance-dashboard-legend button:before{content:'';display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;background:var(--series-color)}.finance-dashboard-screen .finance-dashboard-legend button[aria-pressed="false"]{opacity:.45;text-decoration:line-through}.finance-dashboard-screen .finance-dashboard-home{display:block!important;height:35px!important;background:#2bbf9a!important;color:#fff!important;border:0!important;border-radius:3px!important;padding:8px 15px!important;margin:0 0 10px!important;font-size:14px!important}.finance-dashboard-screen .finance-dashboard-promo-summary{display:flex;justify-content:space-between;gap:12px;padding:17px 28px 8px;color:#596273}.finance-dashboard-screen .finance-dashboard-promo-summary strong{color:#283146}.finance-dashboard-screen .finance-dashboard-promo-summary .expiring{color:#e99a00}.finance-dashboard-screen .finance-dashboard-empty{padding:12px 28px;color:#727989}.finance-dashboard-screen .finance-dashboard-state{padding:24px;background:#fff;border:1px solid #e6e8ef;color:#596273}.finance-dashboard-screen .finance-dashboard-state[role="alert"]{color:#a33}.finance-dashboard-screen .finance-dashboard-state button{margin-left:12px}@media(max-width:800px){.finance-dashboard-screen .finance-dashboard-chart text{font-size:18px}.finance-dashboard-screen .finance-dashboard-grid{grid-template-columns:1fr!important;gap:16px}.finance-dashboard-screen .finance-dashboard-grid>.card{grid-column:1/-1;min-height:0}.finance-dashboard-screen .finance-dashboard-inventory,.finance-dashboard-screen .finance-dashboard-promotions{min-height:0!important}.finance-dashboard-screen .finance-dashboard-promo-summary{padding-left:18px;padding-right:18px;font-size:13px}.finance-dashboard-screen .finance-dashboard-metric{padding:14px 18px}.finance-dashboard-screen .finance-dashboard-contract .finance-dashboard-metric{margin:0 12px}}`;
}

function allowedPromotions(data) {
  const values = Array.isArray(data?.active_promotions) ? data.active_promotions : [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const expiring = values.filter(item => {
    if (!item.end_date) return false;
    const end = new Date(`${item.end_date}T00:00:00`);
    const days = (end - today) / 86_400_000;
    return Number.isFinite(days) && days >= 0 && days <= 30;
  }).length;
  const list = values.map(item => `<div class="finance-dashboard-promotion">${escapeHtml(item.name)}${item.end_date ? `<small> · Hết hạn ${escapeHtml(item.end_date)}</small>` : ''}</div>`).join('') || '<p class="finance-dashboard-empty">Chưa có ưu đãi đang chạy.</p>';
  return `<div class="finance-dashboard-promo-summary"><span>Tổng: <strong>${values.length}</strong></span><span class="expiring">Sắp hết hạn (30 ngày): <strong>${expiring}</strong></span></div>${list}`;
}

async function renderFinanceDashboard(screen, context = {}) {
  screen.replaceChildren();
  const style = document.createElement('style'); style.textContent = styleText(); screen.append(style);
  const section = document.createElement('section'); section.className = 'finance-dashboard-screen'; screen.append(section);
  const showState = (message, alert = false, retry = false, loading = false) => {
    section.setAttribute('aria-busy', String(loading));
    const spinner = loading ? '<span class="button-spinner" aria-hidden="true"></span>' : '';
    section.innerHTML = `<div class="finance-dashboard-state" role="${alert ? 'alert' : 'status'}">${spinner}${escapeHtml(message)}${retry ? ' <button class="primary" type="button" data-retry>Thử tải lại</button>' : ''}</div>`;
    if (retry) section.querySelector('[data-retry]')?.addEventListener('click', () => renderFinanceDashboard(screen, context));
  };
  showState('Đang tải dữ liệu…', false, false, true);
  if (!hasFinanceAccess(context.state)) {
    showState('Cần quyền Quản lý tài chính để xem các số liệu trên bảng điều khiển.');
    return true;
  }

  let data;
  try {
    const response = await context.api('/api/dashboard/finance');
    data = response?.data;
    if (!data || typeof data !== 'object') throw new Error('Dữ liệu bảng điều khiển không hợp lệ.');
  } catch (error) {
    const rawMessage = String(error?.message || '');
    const message = /failed to fetch|networkerror|load failed/i.test(rawMessage)
      ? 'Không kết nối được máy chủ. Kiểm tra kết nối rồi thử tải lại.'
      : (rawMessage || 'Không tải được dữ liệu tài chính. Hãy thử lại.');
    showState(message, true, true);
    return true;
  }

  const metric = (label, value, money = false) => `<div class="finance-dashboard-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(money ? formatFinanceMetric(value) : Number(value || 0).toLocaleString('vi-VN'))}</strong></div>`;
  section.setAttribute('aria-busy', 'false');
  section.innerHTML = `<div class="finance-dashboard-grid"><article class="card finance-dashboard-contract"><h2>${escapeHtml(financeDashboard.headings[0])}</h2>${metric(financeDashboard.headings[1], data.today_contract_count)}${metric(financeDashboard.headings[2], data.today_contract_amount_vnd, true)}${metric(financeDashboard.headings[3], data.today_bill_count)}</article><article class="card finance-dashboard-inventory"><h2>${escapeHtml(financeDashboard.headings[4])}</h2><button type="button" class="finance-dashboard-home" data-nav="/finance/item">Mở quản lý vật phẩm</button></article><article class="card finance-dashboard-cash"><h2>${escapeHtml(financeDashboard.headings[5])}</h2><div class="finance-dashboard-legend" role="group" aria-label="Chọn dòng dữ liệu biểu đồ">${SERIES.map(series => `<span><button type="button" data-series="${series.key}" aria-pressed="true" style="--series-color:${series.color}">${series.name}</button></span>`).join('')}</div>${chart(data.monthly_chart)}</article><article class="card finance-dashboard-promotions"><h2>${escapeHtml(financeDashboard.headings[6])}</h2>${allowedPromotions(data)}</article></div>`;
  const inventoryLink = section.querySelector('.finance-dashboard-inventory [data-nav]');
  inventoryLink?.addEventListener('click', () => context.navigate?.(inventoryLink.dataset.nav));
  const seriesButtons = [...section.querySelectorAll('[data-series]')];
  seriesButtons.forEach(button => button.addEventListener('click', () => {
    const active = button.getAttribute('aria-pressed') === 'true';
    button.setAttribute('aria-pressed', active ? 'false' : 'true');
    section.querySelectorAll(`[data-chart-series="${button.dataset.series}"]`).forEach(bar => { bar.style.display = active ? 'none' : ''; });
  }));
  return true;
}

export function register(global) {
  const host = global || {};
  host.financeDashboard = financeDashboard;
  host.renderFinanceDashboard = renderFinanceDashboard;
  if (typeof host.registerScreen === 'function') {
    host.registerScreen(financeDashboard.route, (screen, context) => renderFinanceDashboard(screen, context));
    host.registerScreen(financeDashboard.crmRoute, (screen, context) => renderFinanceDashboard(screen, context));
  }
  return financeDashboard;
}

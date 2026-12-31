/* W6 reference-shape overrides. Loaded after lane metadata modules so the
 * bounded renderer owns only the routes whose observed table/form chrome
 * differs from the generic generated screen. Persistence stays on the shared
 * generated-screen API; this file only controls presentation and actions. */
import { renderW6Screen } from './w6_screen_utils.js';
import { renderCenterSpecial } from './w6_center_views.js';
import { bindW6Tabs } from './w6_tabs.js';
import { bindAddressImport } from './w6_address_import.js';
import { mountCallStatistics } from './call_statistic.js';

// Dynamic selects below are populated from persisted staff/class records.
// Keep these empty so a failed lookup cannot offer plausible-looking samples.
const STAFF = [];
const CLASSES = [];

function staffNamesFromResults(staffResult, recordsResult) {
  const people = staffResult.status === 'fulfilled' && Array.isArray(staffResult.value?.data) ? staffResult.value.data : [];
  const records = recordsResult.status === 'fulfilled' ? recordsResult.value?.data?.records || [] : [];
  return [...new Set([
    ...people.map(row => row.full_name || row.username),
    ...records.map(row => row?.data?.staff_name),
  ].map(value => String(value || '').trim()).filter(Boolean))];
}

function withStaffOptions(config, names) {
  return {
    ...config,
    fields: (config.fields || []).map(field => field.name === 'staff_name'
      ? { ...field, options: [{ value: '', label: 'Chọn nhân viên' }, ...names] }
      : field),
    filters: (config.filters || []).map(filter => {
      if (filter.column !== 'staff_name' || !Array.isArray(filter.options)) return filter;
      return { ...filter, options: [filter.options[0] || 'All', ...names] };
    }),
  };
}

// Student list filters use sentinel labels from the reference selects. Keep
// those values out of API predicates and paginate only real persisted rows.
export function studentFilterValues(filters = {}) {
  const ignored = new Set(['', 'tất cả', 'tất cả các lớp', 'chọn trạng thái', 'chọn lớp học', 'chọn nguồn', 'chọn khóa học', 'all']);
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => {
    const normalized = String(value ?? '').trim().toLocaleLowerCase('vi');
    return !ignored.has(normalized);
  }));
}

function alignCallStatisticAndSupport(route, screen, records, centerEdu) {
  if (!screen || !['/callcenter/get-statistic', '/cso/support'].includes(route)) return;
  if (!document.querySelector('#w6-statistic-support-layout')) {
    const style = document.createElement('style'); style.id = 'w6-statistic-support-layout';
    style.textContent = `
      .w6-statistic-screen .screen-head,.w6-support-screen .screen-head{display:none!important}
      .w6-statistic-screen>.ref-tabs{margin:0 24px;border-bottom:1px solid #edf0f6}
      .w6-statistic-screen .w6-filter-strip,.w6-support-screen .w6-filter-strip{display:flex;align-items:center;gap:14px;padding:18px 24px}
      .w6-statistic-screen .w6-filter-strip label,.w6-support-screen .w6-filter-strip label{display:flex;align-items:center;gap:10px;min-width:0;font-size:13px;color:#25272c}
      .w6-statistic-screen .w6-filter-strip input{min-width:210px}
      .w6-statistic-screen .w6-filter-strip .w6-actions,.w6-support-screen .w6-filter-strip .w6-actions{margin-left:auto;display:flex;gap:8px}
      .w6-statistic-screen .w6-actions .w6-action[data-call-export]{background:#2fbda5;color:#fff;border:0}
      .w6-support-screen .w6-screen{position:relative;padding-top:0}
      .w6-support-screen .ref-tabs{display:flex;justify-content:flex-end;border:0;margin:0;padding-right:24px}
      .w6-support-screen .ref-tabs .ref-tab{padding:18px 12px}
      .w6-support-screen .w6-status-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px;padding:12px 24px}
      .w6-support-screen .w6-status-summary>div{font-size:13px;font-weight:600}
      .w6-support-screen .w6-status-summary i{display:block;height:4px;margin-top:8px;background:#e7eaf0;border-radius:4px}
      .w6-support-screen .w6-status-summary i b{display:block;height:100%;background:#38b5ee;border-radius:4px}
      .w6-support-screen .w6-status-summary>div:nth-child(2) i b{background:#eaa21a}
      .w6-support-screen .w6-status-summary>div:nth-child(3) i b{background:#42baa1}
      .w6-support-screen .w6-status-summary>div:nth-child(4) i b{background:#9aa4b7}
      .w6-support-screen .w6-table-card td:nth-child(8){white-space:nowrap}
      .w6-support-screen .w6-table-card td:nth-child(8) .w6-status-chip{display:inline-block;padding:4px 10px;border-radius:20px;color:#fff;background:#37a6eb;font-size:11px}
      .w6-support-screen .w6-table-footer{display:flex;justify-content:space-between;padding:12px 24px;color:#333;font-size:13px}
      .w6-support-screen .w6-table-footer button{border:0;border-radius:50%;background:#6659e8;color:#fff;width:28px;height:28px}
    `;
    document.head.append(style);
  }
  screen.classList.toggle('w6-statistic-screen', route === '/callcenter/get-statistic');
  if (route === '/callcenter/get-statistic') { screen.classList.remove('w6-support-screen'); mountCallStatistics(screen, records, centerEdu); return; }
  screen.classList.toggle('w6-support-screen', route === '/cso/support');
  const head = screen.querySelector('.screen-head');
  const title = screen.querySelector('.screen-title');
  let actions = screen.querySelector('.w6-actions');
  const filters = screen.querySelector('.w6-filter-strip');
  const tabs = screen.querySelector('.ref-tabs');
  if (head && actions) { head.after(actions); title?.remove(); head.remove(); }
  const content = screen.querySelector('.w6-screen') || screen;
  if (tabs) content.insertBefore(tabs, content.firstChild);
  const statusValues = (records || []).map(record => String(record?.data?.status || '').trim());
  const statuses = ['Mới tiếp nhận', 'Đang xử lý', 'Đã xử lý', 'Đã đóng'];
  let summary = screen.querySelector('.w6-status-summary');
  if (!summary) { summary = document.createElement('div'); summary.className = 'w6-status-summary'; content.insertBefore(summary, tabs?.nextSibling || content.firstChild); }
  summary.innerHTML = statuses.map(label => {
    const count = statusValues.filter(value => value === label).length;
    const percent = statusValues.length ? Math.round(count * 100 / statusValues.length) : 0;
    return `<div>${label} ${count}/${statusValues.length}<i><b style="width:${percent}%"></b></i></div>`;
  }).join('');
  const receivedAction = [...(actions?.querySelectorAll('.w6-action') || [])].find(button => button.textContent.trim() === 'Mới tiếp nhận');
  receivedAction?.remove();
  if (actions && filters) filters.append(actions);
  if (!actions && filters) {
    actions = document.createElement('div'); actions.className = 'w6-actions';
    actions.innerHTML = '<button type="button" class="ghost w6-action" data-w6-action="export">Excel</button><button type="button" class="primary w6-action" data-w6-action="create">＋ Tạo</button>';
    actions.querySelector('[data-w6-action="export"]').addEventListener('click', () => window.location.assign(`/api/export/generated-screen?route=${encodeURIComponent(route)}`));
    actions.querySelector('[data-w6-action="create"]').addEventListener('click', () => document.querySelector('[data-w6-action="create"]')?.click());
    filters.append(actions);
  }
  screen.querySelectorAll('.w6-table-card tbody tr[data-record-id]').forEach(row => {
    const cell = row.querySelector('td:nth-child(8)');
    if (cell) cell.innerHTML = `<span class="w6-status-chip">${esc(cell.textContent.trim())}</span>`;
  });
  const table = screen.querySelector('.w6-table-card');
  if (table && !table.querySelector('.w6-table-footer')) {
    const count = statusValues.length;
    table.insertAdjacentHTML('beforeend', `<div class="w6-table-footer"><span>Hiển thị ${count ? 1 : 0} đến ${count} của ${count} bản ghi</span><span><button type="button" aria-label="Trang 1">1</button></span></div>`);
  }
  const restoreSupportControls = () => {
    if (window.location.pathname !== route || !screen.isConnected) return;
    const tableCard = screen.querySelector('.w6-table-card');
    if (!tableCard?.parentElement) return;
    screen.querySelectorAll('.training-observed-filters,.w6-filter-strip').forEach(node => node.remove());
    const strip = document.createElement('div'); strip.className = 'filter-strip w6-filter-strip';
    strip.innerHTML = '<label><select aria-label="Tất cả trạng thái"><option>Tất cả trạng thái</option><option>Mới tiếp nhận</option><option>Đang xử lý</option><option>Đã xử lý</option><option>Đã đóng</option></select></label><label><select aria-label="Tất cả loại"><option>Tất cả loại</option><option>Phản hồi/Hỗ trợ</option><option>Khiếu nại</option></select></label><label><input type="text" name="from_date" placeholder="Từ ngày" aria-label="Từ ngày"></label><label><input type="text" name="to_date" placeholder="Đến ngày" aria-label="Đến ngày"></label><label><input type="text" name="q" placeholder="Tìm..." aria-label="Tìm..."></label><div class="w6-actions"><button type="button" class="ghost w6-action" data-w6-action="export">Excel</button><button type="button" class="primary w6-action" data-w6-action="create">＋ Tạo</button></div>';
    strip.querySelector('[data-w6-action="export"]').addEventListener('click', () => window.location.assign(`/api/export/generated-screen?route=${encodeURIComponent(route)}`));
    strip.querySelector('[data-w6-action="create"]').addEventListener('click', () => {
      const form = document.createElement('section'); form.className = 'card w6-form-card';
      form.innerHTML = '<h2>Tạo yêu cầu hỗ trợ</h2><form><label>Người gửi<input name="sender"></label><label>Nội dung<textarea name="content" required></textarea></label><label>Loại<select name="type"><option>Phản hồi/Hỗ trợ</option><option>Khiếu nại</option></select></label><label>Hạn xử lý<input name="deadline" placeholder="dd/mm/yyyy"></label><div><button type="button" class="ghost w6-form-cancel">Hủy</button><button type="submit" class="primary">Lưu</button></div><p class="w6-form-error"></p></form>';
      form.querySelector('.w6-form-cancel').onclick = () => form.remove();
      form.querySelector('form').onsubmit = async event => {
        event.preventDefault();
        try {
          const runtime = centerEdu || window.CenterEdu;
          const data = Object.fromEntries(new FormData(event.currentTarget));
          // Scope is the persisted discriminator used by the two support tabs.
          // The reference create form does not expose it as a user field; own
          // the active tab's value here so the new row appears in that view.
          data.scope = screen.querySelector('.ref-tab.active')?.textContent.trim() === 'Hỗ trợ nội bộ' ? 'internal' : 'external';
          await runtime.api('/api/generated/screens', { method: 'POST', body: { route, data } });
          // Same-route navigation is a no-op in the shell. Re-render from the
          // persisted API response so the newly-created support request is
          // visible immediately and remains source-backed.
          if (runtime && CONFIGS[route]) {
            await renderW6Screen(runtime, route, CONFIGS[route], screen);
            const refreshed = await runtime.api(`/api/generated/screens?route=${encodeURIComponent(route)}`).then(payload => payload?.data?.records || []).catch(() => []);
            alignCallStatisticAndSupport(route, screen, refreshed, runtime);
            delete screen.dataset.w6TabsBound;
            bindW6Tabs(route, screen, refreshed);
          } else {
            await runtime.navigate?.(route);
          }
        } catch (error) {
          form.querySelector('.w6-form-error').textContent = error.message || 'Không thể lưu';
        }
      };
      screen.append(form);
    });
    tableCard.parentElement.insertBefore(strip, tableCard);
  };
  setTimeout(restoreSupportControls, 650); setTimeout(restoreSupportControls, 1100);
}

export function paginateStudentRows(rows = [], page = 1, pageSize = 10) {
  const source = Array.isArray(rows) ? rows : [];
  const size = String(pageSize).toLowerCase() === 'all' ? source.length || 1 : Math.max(1, Number(pageSize) || 10);
  const current = Math.max(1, Number(page) || 1);
  return { rows: source.slice((current - 1) * size, current * size), page: current, pageSize: size, total: source.length, pages: Math.max(1, Math.ceil(source.length / size)) };
}

const CONFIGS = {
  '/center/parent/index': {
    title: 'Danh sách phụ huynh',
    columns: [['no','No.'],['fullname','Phụ huynh'],['username','Tài khoản'],['student_name','Học viên'],['phone','Liên hệ'],['center','Trung tâm'],['source','Nguồn giới thiệu'],['status','Trạng thái'],['action','Hành động']].map(([key,label])=>({key,label})),
    filters: [{name:'q', placeholder:'Tìm kiếm...', kind:'text'}, {name:'status', options:['Tất cả trạng thái','Hoạt động','Đang khóa']}, {name:'source_type', options:['Tất cả nguồn','Phụ huynh','Giáo viên','Nhân viên','Học viên']}, {name:'source', placeholder:'Nguồn giới thiệu', kind:'search'}, {name:'student_count', options:['Tất cả','Phụ huynh có 1 học viên','Phụ huynh có nhiều học viên']}, {name:'student_table_length', label:'Hiển thị 10 25 50 100 bản ghi', options:['10','25','50','100']}],
    buttons: ['Excel','Thêm mới'], fields: [],
  },
  '/center/staff': {
    title: 'Danh sách nhân viên',
    columns: [['no','No.'],['fullname','Nhân viên'],['username','Tài khoản'],['phone','Liên hệ'],['roles','Phân quyền'],['status','Trạng thái'],['action','Hành động']].map(([key,label])=>({key,label})),
    filters: [{name:'q', placeholder:'Tìm kiếm...', kind:'text'}, {name:'staff_table_length', label:'Hiển thị 10 25 50 100 bản ghi', options:['10','25','50','100']}],
    buttons: ['Excel','Thêm nhân viên'], fields: [],
  },
  '/center/holiday/index': {
    title: 'Lịch nghỉ',
    columns: [['no','No.'],['name','Tên lịch nghỉ'],['start_date','Từ ngày'],['end_date','Đến hết ngày'],['description','Mô tả'],['notice','Thông báo'],['status','Trạng thái'],['action','Hành động']].map(([key,label])=>key === 'action' ? ({key,label,action:'edit-delete'}) : ({key,label})),
    filters: [{name:'q', placeholder:'Tìm...', kind:'text'}, {name:'holiday_table_length', label:'Hiển thị 10 25 50 100 bản ghi', options:['10','25','50','100']}],
    buttons: ['Cập nhật TKB','Thêm mới'], fields: [],
  },
  '/center/options': {
    title: 'Cấu hình giá trị',
    columns: [['no','No.'],['name','Tên giá trị'],['center','Trung tâm áp dụng'],['effective_date','Thời gian'],['action','Công cụ']].map(([key,label])=>({key,label})),
    filters: [{name:'center_id', options:['Trung tâm CenterOnline - Demo']}],
    buttons: ['Thêm mới'], fields: [{name:'name',label:'Tên giá trị',required:true},{name:'center',label:'Trung tâm áp dụng',required:true},{name:'effective_date',label:'Thời gian',type:'date'}],
  },
  '/survey/create_survey': {
    title: 'Tạo khảo sát', columns: [], filters: [], tabs: [], buttons: [], fields: [],
  },
  '/cso/support': {
    title: 'Hỗ trợ',
    columns: [
      ['no', 'No.'], ['deadline', 'Thời gian'], ['type', 'Loại'], ['content', 'Nội dung'],
      ['sender', 'Người gửi'], ['class_name', 'Lớp của học viên'], ['staff_name', 'Nhân viên'], ['status', 'Trạng thái'],
    ].map(([key, label]) => ({ key, label })).concat([{
      key: 'action', label: '', action: 'menu',
      items: [{ action: 'update_info', label: 'Cập nhật thông tin' }, { action: 'status_history', label: 'Lịch sử trạng thái' }],
    }]),
    filters: [
      { options: ['Tất cả trạng thái', 'Mới tiếp nhận', 'Đang xử lý', 'Đã xử lý', 'Đã đóng'] },
      { options: ['Tất cả loại', 'Phản hồi/Hỗ trợ', 'Khiếu nại'] },
      { placeholder: 'Từ ngày' }, { placeholder: 'Đến ngày' }, { placeholder: 'Tìm...' },
    ],
    tabs: ['Tiếp nhận từ người dùng', 'Hỗ trợ nội bộ'], buttons: ['Excel', 'Tạo', 'Mới tiếp nhận'],
    fields: [
      { name: 'sender', label: 'Học viên / Phụ huynh' }, { name: 'student_name', label: 'Học viên' },
      { name: 'content', label: 'Nội dung', type: 'textarea', required: true },
      { name: 'staff_name', label: 'Nhân viên', options: STAFF },
      { name: 'type', label: 'Loại', options: ['Phản hồi/Hỗ trợ', 'Khiếu nại'] },
      { name: 'deadline', label: 'Hạn xử lý', type: 'date' },
      { name: 'status', label: 'Trạng thái', options: ['Mới tiếp nhận', 'Đang xử lý', 'Đã xử lý', 'Đã đóng'] },
      { name: 'note', label: 'Ghi chú', type: 'textarea' },
    ],
  },
  '/cso/customer-care': {
    title: 'Chăm sóc khách hàng',
    careActionColumns: true,
    columns: [
      ['no', 'No.'], ['student_name', 'Học viên'], ['class_name', 'Lớp'], ['staff_name', 'Nhân viên'],
      ['care_round', 'Lần chăm sóc'], ['content', 'Nội dung'], ['status', 'Trạng thái'],
    ].map(([key, label]) => ({ key, label })).concat([{
      key: 'action', label: '', action: 'menu', icons: ['edit', 'delete'],
      items: [
        { action: 'comment', label: 'Bình luận/Trao đổi' },
        { action: 'care_history', label: 'Lịch sử chăm sóc' },
        { action: 'status_history', label: 'Lịch sử trạng thái' },
      ],
    }]),
    filters: [
      { name: 'status', options: ['Tất cả', 'Chưa xử lý', 'Đang xử lý', 'Đã xong', 'Quá hạn'] }, { name: 'date_from', placeholder: 'Từ ngày' },
      { name: 'date_to', placeholder: 'Đến ngày' }, { name: 'q', placeholder: 'Tìm...' },
      { name: 'class_name', options: ['Chọn lớp học', ...CLASSES] }, { name: 'staff_name', options: ['Chọn nhân viên', ...STAFF] },
      { name: 'care_round', options: ['Chọn số lần chăm sóc', 'Lần 01', 'Lần 02', 'Lần 03', 'Lần 04', 'Lần 05', 'Lần 06', 'Lần 07', 'Lần 08', 'Lần 09', 'Lần 10'] },
      // The reference exposes one compact chooser per domain.  Keep the
      // native multiple select as the transport control; its renderer hides
      // it and exposes one summary/menu.  The *_search fields remain accepted
      // by the API for saved links, but are not duplicate visible controls.
      { name: 'action', options: ['Gọi điện', 'Nhắn tin', 'Khảo sát'], multiple: true, type: 'select-multiple', compact_input: true, placeholder: 'Chọn hành động' },
      { name: 'result', options: ['Đồng ý', 'Từ chối'], multiple: true, type: 'select-multiple', compact_input: true, placeholder: 'Chọn kết quả' },
      { name: 'purpose', options: ['Khảo sát', 'Bán thêm', 'Xử lý góp ý/khiếu nại'], multiple: true, type: 'select-multiple', compact_input: true, placeholder: 'Chọn mục đích' },
      { name: 'page_size', label: 'Hiển thị 5 10 25 50 bản ghi', options: ['5', '10', '25', '50'] },
    ],
    tabs: [], buttons: ['Excel', 'Tạo mới', 'Chưa xử lý', 'Đã xong'],
    fields: [
      { name: 'student_name', label: 'Học viên', required: true }, { name: 'class_name', label: 'Lớp', options: CLASSES },
      { name: 'staff_name', label: 'Nhân viên', options: STAFF }, { name: 'care_round', label: 'Lần chăm sóc', options: ['Lần 01', 'Lần 02', 'Lần 03', 'Lần 04'] },
      { name: 'content', label: 'Nội dung', type: 'textarea' }, { name: 'action', label: 'Hành động', options: ['Gọi điện', 'Nhắn tin', 'Khảo sát'] },
      { name: 'purpose', label: 'Mục đích', options: ['Khảo sát', 'Bán thêm', 'Xử lý góp ý/khiếu nại'] }, { name: 'result', label: 'Kết quả', options: ['Đồng ý', 'Từ chối'] },
      { name: 'care_date', label: 'Ngày chăm sóc', type: 'date' }, { name: 'status', label: 'Trạng thái', options: ['Chưa xử lý', 'Đang xử lý', 'Đã xong', 'Quá hạn'] },
    ],
  },
  '/callcenter/extension': {
    // The live reference now exposes the extension directory as a list. Keep
    // the generated-screen persistence contract; do not fall back to the old
    // error/form-only projection captured in the first inventory snapshot.
    title: 'Danh sách số máy lẻ',
    columns: [
      ['no', 'No.'], ['extension', 'Số máy nhánh'], ['staff_name', 'Nhân viên'],
      ['status', 'Trạng thái'], ['action', 'Hành động'],
    ].map(([key, label]) => key === 'action' ? { key, label, action: 'edit', actionLabel: 'Sửa số máy' } : { key, label }),
    filters: [], tabs: [], buttons: ['Thêm mới', 'Excel'],
    fields: [{ name: 'extension', label: 'Số máy nhánh', required: true }, { name: 'staff_name', label: 'Nhân viên', options: STAFF }, { name: 'status', label: 'Trạng thái', options: ['Đang hoạt động', 'Đã khóa'] }],
  },
  '/callcenter/staff': {
    title: 'Danh sách nhân viên trực',
    columns: [
      ['staff_name', 'Nhân viên'], ['caller', 'Người gọi'], ['permission', 'Quyền'],
      ['created_by', 'Người tạo'], ['phone_password', 'Password phone'], ['domain', 'domain'],
      ['phone', 'Phone'], ['staff_code', 'Mã nhân viên'], ['phone_id', 'PhoneID'],
      ['branch_address', 'Địa chỉ nhánh'], ['extension', 'Nhánh'],
    ].map(([key, label]) => ({ key, label })),
    filterLayout: 'columns', emptyText: 'Không tìm thấy dữ liệu!',
    filters: [{ column: 'staff_name', name: 'staff_name', kind: 'text', placeholder: 'Nhân viên' }],
    tabs: [], buttons: ['Thêm số máy'], fields: [{ name: 'staff_name', label: 'Nhân viên', required: true, options: STAFF }, { name: 'extension', label: 'Số máy nhánh', required: true }, { name: 'active', label: 'Đang trực', type: 'checkbox' }, { name: 'note', label: 'Ghi chú', type: 'textarea' }],
  },
  '/callcenter/get-statistic': {
    title: 'Thống kê cuộc gọi vào',
    columns: [['no', 'No.'], ['staff_name', 'Nhân viên nghe'], ['sale_group', 'Nhóm sale'], ['center', 'Trung tâm'], ['total_calls', 'Tổng cuộc gọi'], ['answered_calls', 'Cuộc gọi thành công'], ['missed_calls', 'cuộc gọi nhỡ'], ['failed_calls', 'Thất bại']].map(([key, label]) => ({ key, label })),
    // Reference has no clear button; the export action sits at the end of the
    // date row. The renderer consumes this flag without changing shared shell
    // files.
    noClear: true,
    filters: [{ placeholder: 'Từ ngày' }, { placeholder: 'Đến ngày' }], tabs: ['Thống kê cuộc gọi vào', 'Thống kê cuộc gọi ra'], buttons: ['Xuất exel'],
    fields: [{ name: 'from_date', label: 'Từ ngày', type: 'date', required: true }, { name: 'to_date', label: 'Đến ngày', type: 'date', required: true }, { name: 'total_calls', label: 'Tổng số cuộc gọi', type: 'number' }, { name: 'answered_calls', label: 'Cuộc gọi đã nghe', type: 'number' }, { name: 'missed_calls', label: 'Cuộc gọi nhỡ', type: 'number' }],
  },
  '/callcenter/history': {
    title: 'Lịch sử cuộc gọi', columns: [['no', 'No.'], ['phone', 'Số điện thoại'], ['name', 'Họ tên'], ['permission', 'Quyền'], ['call_type', 'Loại cuộc gọi'], ['staff_name', 'Nhân viên'], ['note', 'Ghi chú'], ['status', 'Trạng thái'], ['duration', 'Thời lượng cuộc gọi'], ['recording', 'Ghi âm'], ['called_at', 'Thời gian']].map(([key, label]) => ({ key, label })),
    noClear: true,
    filterLayout: 'columns',
    emptyText: 'Không tìm thấy dữ liệu!',
    resultCount: true,
    mobileScrollable: true,
    filters: [
      { column: 'phone', kind: 'text' },
      { column: 'name', kind: 'text' },
      { column: 'permission', options: ['Tất cả', 'Học viên', 'Phụ huynh', 'Giáo viên', 'Nhân viên', 'Tiềm năng'] },
      { column: 'call_type', kind: 'checkbox', label: 'Cuộc gọi vào' },
      { column: 'call_type', kind: 'checkbox', label: 'Cuộc gọi ra' },
      { column: 'staff_name', options: ['All', ...STAFF] },
      { column: 'status', options: ['Thất bại', 'Gọi nhỡ', 'Thành công'], multiple: true },
      { column: 'called_at', caption: 'Từ ngày:', placeholder: 'Từ ngày', kind: 'date-text' },
      { column: 'called_at', caption: 'Đến ngày:', placeholder: 'Đến ngày', kind: 'date-text' },
    ],
    tabs: [], buttons: [], fields: [{ name: 'called_at', label: 'Thời gian', type: 'date', required: true }, { name: 'caller', label: 'Người gọi', required: true }, { name: 'party', label: 'Đối tượng', options: ['Học viên', 'Phụ huynh', 'Giáo viên', 'Nhân viên', 'Tiềm năng'] }, { name: 'staff_name', label: 'Nhân viên', options: STAFF }, { name: 'result', label: 'Kết quả', options: ['Thất bại', 'Gọi nhỡ', 'Thành công'] }, { name: 'duration', label: 'Thời lượng', type: 'number' }, { name: 'note', label: 'Ghi chú', type: 'textarea' }],
  },
  '/center/student/index': {
    title: 'Danh sách học viên', columns: [['no', 'No.'], ['student_name', 'Học viên'], ['username', 'Tài khoản'], ['parent_name', 'Phụ huynh'], ['sale_name', 'Sales rep'], ['class_name', 'Lớp học'], ['source', 'Nguồn giới thiệu'], ['note', 'Ghi chú'], ['action', '']].map(([key, label]) => ({ key, label })),
    filters: [{ placeholder: 'Tìm kiếm...' }, { placeholder: 'Tìm phụ huynh' }, { options: ['Đang học', 'Bảo lưu', 'Chuyển lớp', 'Đã xong', 'Nghỉ học', 'Chưa học', 'Chưa có lớp'] }, { kind: 'search', placeholder: 'Chọn trạng thái' }, { options: ['Lớp Đàn Thầy Thái', ...CLASSES] }, { kind: 'search', placeholder: 'Chọn lớp học' }, { options: ['Phụ huynh', 'Giáo viên', 'Nhân viên', 'Học viên'] }, { kind: 'search', placeholder: 'Nguồn giới thiệu' }, { options: ['Chọn năm', '2026', '2025', '2024'] }, { options: ['Chọn trường học', 'THCS Nguyễn Du', 'THPT Hai Bà Trưng'] }, { label: 'Hiển thị 10 25 50 100 bản ghi', options: ['10', '25', '50', '100'] }],
    tabs: [], buttons: ['Excel', 'Upload', 'Thêm mới'], fields: [{ name: 'fullname', label: 'Họ và tên', required: true }, { name: 'code', label: 'Mã tài khoản', required: true }, { name: 'username', label: 'Tên đăng nhập', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'class_name', label: 'Lớp học' }, { name: 'status', label: 'Trạng thái', options: ['Đang học', 'Bảo lưu', 'Đã xong', 'Nghỉ học'] }],
  },
  '/center/teacher': {
    title: 'Danh sách giáo viên', columns: [['no', 'No.'], ['fullname', 'Giáo viên'], ['username', 'Tài khoản'], ['phone', 'Liên hệ'], ['nationality', 'Quốc tịch'], ['role', 'Phân quyền'], ['status', 'Trạng thái'], ['action', '']].map(([key, label]) => ({ key, label })),
    filters: [{ placeholder: 'Tìm kiếm' }, { options: ['Chọn quốc tịch', 'Việt Nam', 'Hoa Kỳ', 'Anh', 'Úc'] }, { options: ['Chọn trạng thái', 'Kích hoạt', 'Đang khóa'] }, { label: 'Hiển thị 10 25 50 100 bản ghi', options: ['10', '25', '50', '100'] }], tabs: [], buttons: ['Excel', 'Thêm giáo viên'], fields: [{ name: 'fullname', label: 'Họ và tên', required: true }, { name: 'username', label: 'Tên đăng nhập', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'nationality', label: 'Quốc tịch', options: ['Việt Nam', 'Hoa Kỳ', 'Anh', 'Úc'] }, { name: 'role', label: 'Phân quyền', options: ['Giáo viên', 'Giáo viên chủ nhiệm'] }, { name: 'status', label: 'Trạng thái', options: ['Kích hoạt', 'Đang khóa'] }],
  },
  '/setup/classroom': {
    title: 'Phòng học', columns: [['no', 'No.'], ['code', 'Mã phòng học'], ['name', 'Tên phòng học'], ['capacity', 'Số ghế'], ['description', 'Mô tả'], ['status', 'Trạng thái'], ['action', 'Hành động']].map(([key, label]) => ({ key, label })), filters: [{ placeholder: 'Tìm...' }, { options: ['Tất cả', 'Đã khóa', 'Hoạt động'] }, { label: 'Hiển thị 10 25 50 100 bản ghi', options: ['10', '25', '50', '100'] }], tabs: ['Phòng học', 'Ca học'], buttons: ['Thêm mới'], fields: [{ name: 'code', label: 'Mã phòng học', required: true }, { name: 'name', label: 'Tên phòng học', required: true }, { name: 'capacity', label: 'Số ghế', type: 'number' }, { name: 'description', label: 'Mô tả', type: 'textarea' }, { name: 'status', label: 'Trạng thái', options: ['Hoạt động', 'Đã khóa'] }],
  },
  '/setup/criteria': {
    title: 'Thiết lập tiêu chí test',
    columns: [['stt', 'STT'], ['skill', 'Kỹ năng'], ['assessment_type', 'Hình thức đánh giá'], ['value', 'Giá trị'], ['action', 'Hành động']].map(([key, label]) => ({ key, label })),
    filters: [], tabs: [], buttons: ['＋ Tạo tiêu chí'],
    fields: [
      { name: 'skill', label: 'Kỹ năng', required: true },
      { name: 'assessment_type', label: 'Hình thức đánh giá', options: ['Bằng số', 'Bằng phần trăm', 'Bằng ký tự', 'Bằng văn bản'] },
      { name: 'value', label: 'Giá trị' },
      { name: 'note', label: 'Ghi chú', type: 'textarea' },
    ],
  },
  '/setup/daily-evaluation': { title: 'Thiết lập đánh giá hàng ngày', columns: [], filters: [], tabs: [], buttons: ['Tạo'], fields: [{ name: 'name', label: 'Tên tiêu chí', required: true }, { name: 'description', label: 'Mô tả', type: 'textarea' }, { name: 'status', label: 'Trạng thái', options: ['Hoạt động', 'Đã khóa'] }] },
  '/center/manager/index': { title: 'Cơ cấu tổ chức trung tâm', columns: [], filters: [], tabs: [], buttons: [], fields: [{ name: 'fullname', label: 'Họ và tên', required: true }, { name: 'center', label: 'Trung tâm', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'email', label: 'Email' }, { name: 'status', label: 'Trạng thái', options: ['Đang hoạt động', 'Đang nghỉ'] }] },
  '/center/tool/center/index': { title: 'Tool', columns: [], filters: [{ placeholder: 'Nhập đường link của lớp' }, { placeholder: '2020/04/01 10:05:00' }, { placeholder: '2020/04/01 10:05:00', kind: 'date-text' }], tabs: [], buttons: ['Nhấn vào đây để khôi phục buổi hủy', 'Nhấn vào đây để đổi ngày bắt đầu'], fields: [{ name: 'class_url', label: 'Nhập đường link của lớp', required: true }, { name: 'cancelled_session_date', label: 'Ngày buổi hủy', type: 'date' }, { name: 'new_start_date', label: 'Ngày bắt đầu mới', type: 'date' }, { name: 'action', label: 'Thao tác', options: ['Khôi phục buổi hủy', 'Đổi ngày bắt đầu'] }] },
  '/center/document-permission': { title: 'Phân quyền tài liệu', columns: [], filters: [{ options: ['Chọn khóa học', 'IELTS Foundation', 'Tiếng anh cơ bản'] }, { placeholder: 'Tìm kiếm ...' }], tabs: [], buttons: ['Cập nhật'], fields: [{ name: 'course', label: 'Khóa học', required: true }, { name: 'document', label: 'Tài liệu', required: true }, { name: 'role', label: 'Vai trò', options: ['Giáo viên', 'Nhân viên'] }, { name: 'enabled', label: 'Được phép', options: ['Có', 'Không'] }] },
  '/tenant/config_excel': { title: 'Cấu hình xuất excel báo cáo', columns: [['no', 'No.'], ['report_name', 'Báo cáo'], ['enabled', 'Tắt/bật excel báo cáo']].map(([key, label]) => ({ key, label })), filters: [], tabs: ['Cấu hình xuất excel báo cáo'], buttons: [], fields: [] },
  '/center/upload_address': { title: 'Tool chinh sửa địa chỉ', noClear: true, columns: [['no', 'No.'], ['branch', 'Chi nhánh'], ['student_code', 'Mã học viên'], ['student_name', 'Học viên'], ['identity_code', 'Mã định danh'], ['english_name', 'Tên tiếng anh'], ['gender', 'Giới tính'], ['dob', 'Ngày sinh'], ['username', 'Tài khoản'], ['phone', 'SĐT'], ['email', 'Email'], ['old_province', 'Tỉnh cũ'], ['old_district', 'Huyện cũ'], ['old_ward', 'Xã phường'], ['new_province', 'Tỉnh mới'], ['new_ward', 'Phường xã mới']].map(([key, label]) => ({ key, label })), filters: [{ name: 'file', kind: 'file' }], pageSizes: ['5', '10', '25', '50'], tabs: ['Công cụ chỉnh sửa địa chỉ học sinh', 'Công cụ chỉnh sửa địa chỉ khách hàng tiềm năng'], buttons: ['Lưu'], fields: [{ name: 'branch', label: 'Chi nhánh', required: true }, { name: 'student_code', label: 'Mã học viên', required: true }, { name: 'student_name', label: 'Học viên', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'email', label: 'Email' }, { name: 'old_province', label: 'Tỉnh cũ' }, { name: 'new_province', label: 'Tỉnh mới' }] },
  '/center/upload_address/index_customer': { title: 'Tool chinh sửa địa chỉ', noClear: true, columns: [['no','No.'],['branch','Chi nhánh'],['customer_name','Họ tên khách hàng'],['customer_dob','Ngày sinh khách hàng'],['customer_gender','Giới tính khách hàng'],['customer_code','Mã khách hàng'],['identity_code','Mã định danh'],['phone','SĐT'],['email','Email'],['old_province','Tỉnh cũ'],['old_district','Huyện cũ'],['old_ward','Xã phường'],['new_province','Tỉnh mới'],['new_ward','Phường xã mới']].map(([key, label]) => ({ key, label })), filters: [{ name: 'file', kind: 'file' }], pageSizes: ['5', '10', '25', '50'], tabs: ['Công cụ chỉnh sửa địa chỉ học sinh', 'Công cụ chỉnh sửa địa chỉ khách hàng tiềm năng'], buttons: ['Lưu'], fields: [{ name: 'branch', label: 'Chi nhánh', required: true }, { name: 'customer_name', label: 'Họ tên khách hàng', required: true }, { name: 'customer_dob', label: 'Ngày sinh khách hàng', type: 'date' }, { name: 'customer_gender', label: 'Giới tính khách hàng' }, { name: 'customer_code', label: 'Mã khách hàng', required: true }, { name: 'identity_code', label: 'Mã định danh' }, { name: 'phone', label: 'Số điện thoại' }, { name: 'email', label: 'Email' }, { name: 'old_province', label: 'Tỉnh cũ' }, { name: 'old_district', label: 'Huyện cũ' }, { name: 'old_ward', label: 'Xã phường' }, { name: 'new_province', label: 'Tỉnh mới' }, { name: 'new_ward', label: 'Phường xã mới' }] },
};

export function register(centerEdu = globalThis.CenterEdu) {
  if (!centerEdu) return { routes: Object.keys(CONFIGS) };
  for (const [route, config] of Object.entries(CONFIGS)) {
    // Dedicated domain screens own their data and actions. Keep lane metadata,
    // but do not replace those renderers with generated-screen projections.
    // In particular the survey create projection has no fields and is blank.
    if (route === '/setup/classroom' || route === '/center/teacher' || route === '/center/staff' || route === '/survey/create_survey') continue;
    centerEdu.registerScreen?.(route, async (screen) => {
      if (route === '/center/options' || route === '/center/manager/index' || route === '/center/document-permission') return renderCenterSpecial(centerEdu, route, screen);
      // These forms persist through the route-owned domain contract. Keep
      // required fields/types aligned with that authority rather than the
      // abbreviated visual list configuration (which can omit all fields).
      let routeConfig = config;
      if (['/callcenter/extension', '/callcenter/staff', '/callcenter/history'].includes(route)) {
        const [staffResult, recordsResult] = await Promise.allSettled([
          centerEdu.api('/api/staff-options'), centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`),
        ]);
        routeConfig = withStaffOptions(config, staffNamesFromResults(staffResult, recordsResult));
      }
      if (route === '/cso/customer-care') {
        const [classResult, staffResult, recordsResult] = await Promise.allSettled([
          centerEdu.api('/api/classes'), centerEdu.api('/api/staff-options'),
          centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`),
        ]);
        const names = (result, pick) => result.status === 'fulfilled' && Array.isArray(result.value?.data)
          ? [...new Set(result.value.data.map(pick).map(value => String(value || '').trim()).filter(Boolean))]
          : [];
        const records = recordsResult.status === 'fulfilled' ? recordsResult.value?.data?.records || [] : [];
        const legacyNames = key => records.map(row => String(row?.data?.[key] || '').trim()).filter(Boolean);
        const classes = [...new Set([...names(classResult, row => row.name || row.code), ...legacyNames('class_name')])];
        const staff = [...new Set([...names(staffResult, row => row.full_name || row.username), ...legacyNames('staff_name')])];
        routeConfig = {
          ...config,
          fields: config.fields.map(field => field.name === 'class_name' ? { ...field, options: [{ value: '', label: 'Chọn lớp học' }, ...classes] }
            : field.name === 'staff_name' ? { ...field, options: [{ value: '', label: 'Chọn nhân viên' }, ...staff] } : field),
          filters: config.filters.map(filter => filter.name === 'class_name' ? { ...filter, options: ['Chọn lớp học', ...classes] }
            : filter.name === 'staff_name' ? { ...filter, options: ['Chọn nhân viên', ...staff] } : filter),
        };
      }
      if (route === '/setup/criteria' || route === '/center/holiday/index') {
        const payload = await centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`);
        const fields = payload?.data?.spec?.form?.fields;
        if (!Array.isArray(fields) || !fields.length) throw new Error('Không tải được cấu hình biểu mẫu.');
        routeConfig = { ...config, fields };
      }
      const handled = await renderW6Screen(centerEdu, route, routeConfig, screen);
      if (handled !== false && ['/callcenter/get-statistic', '/cso/support'].includes(route)) {
        const records = await centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`).then(payload => payload?.data?.records || []).catch(() => []);
        alignCallStatisticAndSupport(route, screen, records, centerEdu);
        if (route !== '/callcenter/get-statistic') bindW6Tabs(route, screen, records);
      }
      if (handled !== false && ['/center/upload_address', '/center/upload_address/index_customer'].includes(route)) {
        const records = await centerEdu.api(`/api/generated/screens?route=${encodeURIComponent(route)}`).then(payload => payload?.data?.records || []).catch(() => []);
        bindAddressImport(route, screen, records);
      }
      return handled;
    });
  }
  // Students already have a coordinator-owned renderer backed by the real
  // `/api/students` entity.  Do not replace that persistent list with the
  // generic generated-screen fixture (which only contains one shell row).
  // Returning false lets app.js run its CRUD/filter/upload/export surface.
  centerEdu.registerScreen?.('/center/student/index', async () => false);
  return { routes: Object.keys(CONFIGS), status: 'PERSISTENT_LOCAL_CONTRACT' };
}

export { CONFIGS as W6_OVERRIDE_CONFIGS };

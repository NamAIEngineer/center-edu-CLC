import { setActionPending } from './action_feedback.js';

const RAW = '/crm/customer/raw';
const HISTORY = '/crm/opportunity_history';
const RAW_FIELDS = [
  ['customer_code','Mã khách hàng'], ['full_name','Họ và tên'], ['gender','Giới tính','select',['Nam','Nữ','Khác']],
  ['date_of_birth','Ngày sinh','date'], ['identity_code','CMND/CCCD'], ['phone','Điện thoại','tel'], ['email','Email','email'],
  ['zalo','Zalo'], ['facebook','Facebook'], ['skype','Skype'], ['city','Tỉnh/Thành phố'], ['district','Quận/Huyện'],
  ['address','Địa chỉ','textarea'], ['birth_place','Nơi sinh'], ['sale_owner','Nhân viên sale'], ['source_group','Nhóm nguồn'],
  ['source','Nguồn dữ liệu'], ['status','Trạng thái'], ['abandoned_at','Ngày từ bỏ','date'],
  ['performed_by','Người thực hiện'], ['conversion_note','Ghi chú chuyển đổi'], ['note','Ghi chú','textarea'],
  ['last_care','Chăm sóc gần nhất'],
];
const HISTORY_COLUMNS = ['Tên khách hàng','Ngày chăm sóc','Lần chăm sóc','Trung tâm','Mã khách hàng','Ngày sinh khách hàng','Số điện thoại khách hàng','Email khách hàng','Nguồn khách hàng','Sale chính','Sale phụ','Hành động','Trạng thái chăm sóc','Kết quả','Đánh giá mức độ hài lòng','Phân loại khách hàng','Khóa học quan tâm','Khóa học đang chăm sóc','Ghi chú','Hành động tiếp theo','Ngày hẹn','Ghi chú hẹn'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const val = (row, key) => esc(row?.[key] ?? '');
const dateText = value => { const text=String(value??'').trim();if(!text)return '';const iso=text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/);if(iso)return esc(`${iso[4]?`${iso[4]} `:''}${iso[3]}/${iso[2]}/${iso[1]}`);return esc(text); };
const cellText = (value, key) => ['care_date','date_of_birth','appointment_date','abandoned_at'].includes(key) ? dateText(value) : esc(value ?? '');
const api = (host, path, options) => host.api(path, options);
const tabs = active => `<nav class="ref-tabs crm-customer-tabs" role="tablist">${[['Khách hàng tiềm năng','/crm/potential/index'],['Khách hàng thô',RAW],['Lịch sử chăm sóc',HISTORY]].map(([label,url])=>`<button class="ref-tab ${active===url?'active':''}" role="tab" aria-selected="${active===url}" type="button" data-view-route="${url}">${label}</button>`).join('')}</nav>`;
const shell = (active, title, inner) => `<section class="crm-customer-view"><header class="crm-customer-heading"><h1>${title}</h1></header>${tabs(active)}${inner}</section>`;
function addStyle() {
  if (document.querySelector('#crm-customer-view-style')) return;
  const style=document.createElement('style'); style.id='crm-customer-view-style';
  style.textContent=`.crm-raw-summary{display:flex;align-items:center;gap:5px;min-height:54px;margin:0 0 14px;padding:0 24px;background:#fff;border:1px solid #edf0f6;border-radius:4px;color:#46516a;font-size:13px}.crm-raw-summary:before{content:"▥";margin-right:8px;color:#252a31;font-size:22px}.crm-raw-summary span:nth-child(1){color:#36a3f7}.crm-raw-summary span:nth-child(2){color:#f4516c}.crm-raw-summary span:nth-child(3){color:#555}.crm-customer-view{background:#fff;border:1px solid #edf0f6;border-radius:4px;padding:0 22px 20px;min-width:0}.crm-customer-heading{display:none}.crm-customer-tabs{margin:0 -1px 16px;min-height:58px;border-bottom:1px solid #edf0f6}.crm-customer-tabs .ref-tab{height:58px}.crm-customer-actions,.crm-customer-filters,.crm-history-filters{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0}.crm-customer-actions{justify-content:flex-end}.crm-customer-view button,.crm-customer-view input,.crm-customer-view select,.crm-customer-view textarea{font:inherit}.crm-customer-filters input,.crm-customer-filters select,.crm-history-filters input,.crm-history-filters select,.crm-raw-form input,.crm-raw-form textarea,.crm-history-form input,.crm-history-form select,.crm-history-form textarea{min-height:36px;border:1px solid #e1e5ef;border-radius:3px;padding:7px 10px;max-width:100%;color:#59677e;background:#fff}.crm-customer-filters input{min-width:220px}.crm-customer-actions button,.crm-customer-view .crm-action{border:0;border-radius:3px;padding:9px 13px;background:#6869dc;color:white;cursor:pointer}.crm-customer-view .crm-action.ghost{background:#f4f6fa;color:#53627c;border:1px solid #e1e5ef}.crm-customer-view .crm-action.danger{background:#d66676}.crm-customer-table-wrap{overflow:auto;border:1px solid #edf0f6}.crm-customer-table{width:100%;border-collapse:collapse;min-width:1120px;font-size:13px}.crm-history-table{min-width:2000px}.crm-customer-table th,.crm-customer-table td{border:1px solid #edf0f6;padding:10px 9px;text-align:left;vertical-align:top;white-space:normal;max-width:220px}.crm-customer-table th{background:#fafbfd;font-weight:600}.crm-row-actions{display:flex;gap:5px;white-space:nowrap}.crm-row-actions button{padding:5px 8px!important}.crm-customer-pager{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 0;color:#66748a;font-size:12px}.crm-customer-pager select{padding:5px;border:1px solid #e1e5ef;border-radius:3px}.crm-customer-modal-backdrop{position:fixed;inset:0;background:#15243b66;display:grid;place-items:center;z-index:1000;padding:18px}.crm-customer-modal{width:min(680px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:5px;padding:22px;box-shadow:0 12px 50px #17284238}.crm-customer-modal h2{margin:0 0 18px}.crm-raw-form,.crm-history-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.crm-raw-form label,.crm-history-form label{display:grid;gap:5px;color:#59677e;font-size:13px}.crm-raw-form label.wide,.crm-history-form label.wide{grid-column:1/-1}.crm-form-buttons{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;margin-top:8px}.crm-customer-error{color:#c23f51;min-height:18px}.crm-history-filters select{min-width:160px}.crm-transfer-summary{padding:12px;background:#f4f8fc;color:#168fcd;border:1px solid #e4eef8;border-radius:4px}.crm-transfer-choice{display:grid;grid-template-columns:140px minmax(0,1fr);align-items:center;gap:14px;margin:18px 0}.crm-transfer-choice select{min-height:36px;border:1px solid #e1e5ef;border-radius:3px;padding:7px;background:#fff}.crm-history-filters select{min-width:180px}@media(max-width:700px){.crm-raw-summary{padding:0 12px;flex-wrap:wrap}.crm-customer-view{padding:0 12px 14px}.crm-customer-filters input{min-width:min(220px,100%)}.crm-customer-actions{justify-content:flex-start}.crm-raw-form,.crm-history-form{grid-template-columns:minmax(0,1fr)}.crm-raw-form label.wide,.crm-history-form label.wide{grid-column:auto}.crm-customer-tabs{gap:12px;overflow:auto}.crm-customer-tabs .ref-tab{white-space:nowrap}.crm-transfer-choice{grid-template-columns:minmax(0,1fr)}}`;
  style.textContent += '.crm-customer-view .crm-action.is-loading:disabled,.crm-customer-modal .crm-action.is-loading:disabled{background-color:#6869dc;color:#fff;opacity:1;cursor:wait}';
  document.head.append(style);
}
function downloadCsv(filename, headers, rows) {
  const quote = value => `"${String(value ?? '').replaceAll('"','""')}"`;
  const csv='\ufeff'+[headers,...rows].map(row=>row.map(quote).join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function transferRawModal(rows, host, refresh) {
  const staffPayload=await api(host,'/api/generated/screens?route=%2Fcenter%2Fstaff').catch(()=>null);
  const staff=(staffPayload?.data?.records||[]).map(row=>row.data?.fullname||row.data?.full_name||row.data?.name).filter(Boolean);
  const owners=[...new Set([...staff,...rows.map(row=>String(row.sale_owner||'').trim())].filter(Boolean))];
  const wrap=modal('Chuyển khách hàng',`<form class="crm-raw-transfer"><p>Bạn đang thao tác với ${rows.length} khách hàng thô</p><label>Chuyển đến<select name="destination" data-transfer-destination required><option value="">Chọn nơi chuyển đến</option><option value="center">Trung tâm</option><option value="sale">Nhân viên sale</option></select></label><div class="crm-raw-transfer-lists"><label>Danh sách khách hàng (${rows.length})<input type="search" placeholder="Tìm kiếm..." data-transfer-search><select multiple size="10" aria-label="Danh sách khách hàng" data-transfer-source>${rows.map(row=>`<option value="${esc(row.id)}">${esc(row.full_name)}${row.customer_code?` (${esc(row.customer_code)})`:''}</option>`).join('')}</select></label><div><button type="button" class="crm-action ghost" data-transfer-add>Thêm ›</button><button type="button" class="crm-action ghost" data-transfer-remove>‹ Bỏ</button></div><label>Khách hàng được chọn <span data-transfer-count>0</span><select multiple size="10" aria-label="Khách hàng được chọn" data-transfer-selected></select></label></div><label data-transfer-sale hidden>Nhân viên sale<select name="sale_owner"><option value="">Chọn nhân viên sale</option>${owners.map(item=>`<option>${esc(item)}</option>`).join('')}</select></label><p class="crm-customer-error" role="alert"></p><div class="crm-form-buttons"><button type="button" class="crm-action ghost" data-close>Hủy</button><button class="crm-action" type="submit" disabled data-transfer-save>Lưu</button></div></form>`);
  const source=wrap.querySelector('[data-transfer-source]'),selected=wrap.querySelector('[data-transfer-selected]'),save=wrap.querySelector('[data-transfer-save]'),error=wrap.querySelector('.crm-customer-error'),destination=wrap.querySelector('[data-transfer-destination]');
  const update=()=>{wrap.querySelector('[data-transfer-count]').textContent=`${selected.options.length} / 900`;save.disabled=!selected.options.length||!destination.value};
  destination.addEventListener('change',()=>{wrap.querySelector('[data-transfer-sale]').hidden=destination.value!=='sale';update()});
  wrap.querySelector('[data-transfer-search]').addEventListener('input',event=>{const term=event.target.value.toLocaleLowerCase('vi');[...source.options].forEach(option=>option.hidden=!option.text.toLocaleLowerCase('vi').includes(term))});
  wrap.querySelector('[data-transfer-add]').onclick=()=>{[...source.selectedOptions].filter(option=>!option.hidden).forEach(option=>{option.selected=false;selected.append(option)});update()};
  wrap.querySelector('[data-transfer-remove]').onclick=()=>{[...selected.selectedOptions].forEach(option=>{option.selected=false;source.append(option)});update()};
  const transferForm = wrap.querySelector('form');
  let transferPending = false;
  transferForm.addEventListener('submit',async event=>{event.preventDefault();if(transferPending)return;const formData=new FormData(transferForm),destinationType=String(formData.get('destination')||''),owner=String(formData.get('sale_owner')||'').trim();if(destinationType==='center'){error.textContent='Chuyển đến Trung tâm chưa có trường lưu trong nguồn dữ liệu rebuild.';return}if(destinationType!=='sale'||!owner||!selected.options.length)return;transferPending=true;error.textContent='';const restore=setActionPending(transferForm,save,'Đang chuyển…');let completed=0;try{for(const option of [...selected.options]){await api(host,`/api/generated/screens/${encodeURIComponent(option.value)}`,{method:'POST',body:{route:RAW,data:{sale_owner:owner}}});completed++}wrap.remove();await refresh()}catch(failure){error.textContent=`${completed?`Đã chuyển ${completed} khách hàng. `:''}${failure.message}`;update()}finally{restore();transferPending=false}});
  update();
}
export function parseCsv(text) {
  const source=String(text).replace(/^\uFEFF/,'');const records=[];let row=[],field='',quoted=false,closedQuote=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){if(ch==='"'&&source[i+1]==='"'){field+='"';i++}else if(ch==='"'){quoted=false;closedQuote=true}else field+=ch;continue}
    if(closedQuote&&ch!==','&&ch!=='\r'&&ch!=='\n'&&ch!==' '&&ch!=='\t')throw new Error('CSV có ký tự sau dấu ngoặc kép đóng.');
    if(ch==='"'){if(field.trim())throw new Error('CSV có dấu ngoặc kép sai vị trí.');quoted=true;closedQuote=false}
    else if(ch===','){row.push(field);field='';closedQuote=false}
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(field);if(row.some(value=>value.trim()))records.push(row);row=[];field='';closedQuote=false}
    else {field+=ch;if(ch!==' '&&ch!=='\t')closedQuote=false}
  }
  if(quoted)throw new Error('CSV còn dấu ngoặc kép chưa đóng.');
  row.push(field);if(row.some(value=>value.trim()))records.push(row);
  return records;
}
export function rawCsvRows(text) {
  const records=parseCsv(text);if(records.length<2)throw new Error('CSV cần có tiêu đề và ít nhất một dòng dữ liệu.');
  const header=records[0].map(value=>value.trim());const known=new Map(RAW_FIELDS.flatMap(([key,label])=>[[label,key],[key,key]]));
  const ignored=new Set(['No.','Hành động']);const seen=new Set();let selectionColumn=false;
  const columns=header.map(label=>{if(seen.has(label))throw new Error(`Tiêu đề CSV bị lặp: ${label||'(trống)'}`);seen.add(label);if(label===''){if(selectionColumn)throw new Error('CSV có nhiều cột chọn trống.');selectionColumn=true;return null}if(ignored.has(label))return null;if(!known.has(label))throw new Error(`Tiêu đề CSV không được hỗ trợ: ${label}`);return known.get(label)});
  if(!columns.includes('full_name'))throw new Error('CSV thiếu cột Họ và tên.');
  return records.slice(1).map((values,index)=>{if(values.length!==header.length)throw new Error(`Dòng ${index+2} có ${values.length} cột, cần ${header.length}.`);const data={};columns.forEach((key,column)=>{if(key)data[key]=values[column].trim()});if(!data.full_name)throw new Error(`Dòng ${index+2} thiếu Họ và tên.`);if(data.abandoned_at&&Number.isNaN(Date.parse(data.abandoned_at))&&!/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(data.abandoned_at))throw new Error(`Dòng ${index+2} có Ngày từ bỏ không hợp lệ.`);return data});
}
const rawIdentity = row => JSON.stringify(RAW_FIELDS.map(([key])=>String(row?.[key]??'').trim()));
const rawExportColumns = ['No.', ...RAW_FIELDS.map(([, label]) => label)];
const rawExportRow = (row, index) => [index + 1, ...RAW_FIELDS.map(([key]) => row?.[key] ?? '')];
const rawDeletePath = (route, row) => {
  const query = new URLSearchParams({ route });
  if (row?.version != null) query.set('version', String(row.version));
  if (row?.updated_at) query.set('updated_at', String(row.updated_at));
  return `/api/generated/screens/${encodeURIComponent(row.id)}?${query}`;
};
function routeTabs(screen, host) { screen.querySelectorAll('[data-view-route]').forEach(button=>button.addEventListener('click',()=>{history.pushState({},'',button.dataset.viewRoute);window.dispatchEvent(new PopStateEvent('popstate'));})); }
function modal(title, content) { const wrap=document.createElement('div');wrap.className='crm-customer-modal-backdrop';wrap.innerHTML=`<section class="crm-customer-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${content}</section>`;document.body.append(wrap);wrap.addEventListener('click',e=>{if(e.target===wrap)wrap.remove()});wrap.querySelector('[data-close]')?.addEventListener('click',()=>wrap.remove());wrap.addEventListener('keydown',e=>{if(e.key==='Escape')wrap.remove()});return wrap; }
async function renderRaw(screen, host) {
  addStyle(); let rows=[]; let page=1; let pageSize=10; let query='';let selectedRows=new Set();let deletePending=false;let importPending=false;let rawCodeDefault='';
  const refresh=async()=>{const response=await api(host,`/api/generated/screens?route=${encodeURIComponent(RAW)}`);rows=(response.data?.records||[]).map(record=>{const data=record.data||{};return {id:record.id,...data,updated_at:record.updated_at??data.updated_at,version:record.version??data.version};});const fields=response.data?.spec?.form?.fields||[];rawCodeDefault=String(fields.find(field=>field.name==='customer_code')?.default_value||'');draw()};
  const draw=(restoreQueryFocus=false)=>{
    const filtered=rows.filter(row=>!query||Object.values(row).some(value=>String(value??'').toLocaleLowerCase().includes(query.toLocaleLowerCase())));
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,pages);const visible=filtered.slice((page-1)*pageSize,page*pageSize);
    const summary={new:rows.filter(x=>/^(Mới thêm|NEW)$/i.test(x.status||'')).length,rejected:rows.filter(x=>/^(Bị trả lại|REJECTED)$/i.test(x.status||'')).length,uninterested:rows.filter(x=>/^(Không có nhu cầu|NO_NEED)$/i.test(x.status||'')).length};
    const cols=['No.','','Họ và tên','Điện thoại','Email','Ngày sinh','Nhân viên sale','nhóm nguồn','Nguồn dữ liệu','Trạng thái','Ngày từ bỏ','Người thực hiện','Ghi chú chuyển đổi','Ghi chú','Chăm sóc gần nhất','Hành động'];
    const table=`<div class="crm-customer-table-wrap"><table class="crm-customer-table"><thead><tr><th>No.</th><th><input type="checkbox" aria-label="Chọn tất cả trang" data-select-page></th>${cols.slice(2).map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${visible.length?visible.map((row,i)=>`<tr data-id="${row.id}"><td>${(page-1)*pageSize+i+1}</td><td><input type="checkbox" aria-label="Chọn ${val(row,'full_name')}" data-select-row="${row.id}" ${selectedRows.has(String(row.id))?'checked':''}></td><td>${val(row,'full_name')}</td><td>${val(row,'phone')}</td><td>${val(row,'email')}</td><td>${dateText(row.date_of_birth)}</td><td>${val(row,'sale_owner')}</td><td>${val(row,'source_group')}</td><td>${val(row,'source')}</td><td>${val(row,'status')}</td><td>${dateText(row.abandoned_at)}</td><td>${val(row,'performed_by')}</td><td>${val(row,'conversion_note')}</td><td>${val(row,'note')}</td><td>${val(row,'last_care')}</td><td><span class="crm-row-actions"><button class="crm-action ghost" data-edit="${row.id}">Sửa</button><button class="crm-action danger" data-delete="${row.id}">Xóa</button></span></td></tr>`).join(''):`<tr><td colspan="16" class="empty">Không tìm thấy dữ liệu!</td></tr>`}</tbody></table></div>`;
    screen.innerHTML=`<section class="crm-raw-summary"><span>Mới thêm: <b>${summary.new}</b></span><span>Bị trả lại: <b>${summary.rejected}</b></span><span>Không có nhu cầu: <b>${summary.uninterested}</b></span></section>`+shell(RAW,'Khách hàng thô',`<div class="crm-customer-actions"><button type="button" class="crm-action" data-transfer>Chuyển khách hàng</button><button type="button" class="crm-action ghost" data-filter>Lọc</button><button type="button" class="crm-action ghost" data-delete-selected>Xóa</button><button type="button" class="crm-action ghost" data-upload>Upload</button><button type="button" class="crm-action ghost" data-export>Tải xuống</button><button type="button" class="crm-action" data-create>Tạo khách hàng</button><input hidden type="file" accept=".csv,text/csv" data-file></div><div class="crm-customer-filters"><input aria-label="Tìm kiếm..." placeholder="Tìm kiếm..." value="${esc(query)}"><select aria-label="Số bản ghi">${[5,10,25,50,100,200].map(n=>`<option ${n===pageSize?'selected':''}>${n}</option>`).join('')}</select></div>${table}<footer class="crm-customer-pager">Hiển thị ${filtered.length?(page-1)*pageSize+1:0} đến ${Math.min(page*pageSize,filtered.length)} của ${filtered.length} bản ghi <button class="crm-action ghost" data-page="-1" ${page<=1?'disabled':''}>‹</button><span>${page}</span><button class="crm-action ghost" data-page="1" ${page>=pages?'disabled':''}>›</button></footer>`);
    routeTabs(screen,host);screen.querySelector('.crm-customer-filters input').addEventListener('input',e=>{query=e.target.value});screen.querySelector('[data-filter]').addEventListener('click',()=>{page=1;draw()});screen.querySelector('[data-transfer]').addEventListener('click',async()=>{try{await transferRawModal(rows,host,refresh)}catch(err){alert(err.message)}});screen.querySelector('.crm-customer-filters select').addEventListener('change',e=>{pageSize=Number(e.target.value);page=1;draw()});screen.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{page+=Number(b.dataset.page);draw()}));screen.querySelector('[data-create]').addEventListener('click',()=>rawForm(null));screen.querySelector('[data-select-page]').addEventListener('change',e=>{visible.forEach(row=>e.target.checked?selectedRows.add(String(row.id)):selectedRows.delete(String(row.id)));draw()});screen.querySelectorAll('[data-select-row]').forEach(box=>box.addEventListener('change',()=>{box.checked?selectedRows.add(box.dataset.selectRow):selectedRows.delete(box.dataset.selectRow)}));screen.querySelector('[data-delete-selected]').addEventListener('click',async event=>{if(deletePending||!selectedRows.size)return;if(!window.confirm(`Xóa ${selectedRows.size} khách hàng đã chọn?`))return;deletePending=true;const restore=setActionPending(screen.querySelector('.crm-customer-view'),event.currentTarget,'Đang xóa…');try{for(const id of selectedRows){const row=rows.find(item=>String(item.id)===String(id));if(row)await api(host,rawDeletePath(RAW,row),{method:'DELETE'});}selectedRows.clear();await refresh()}catch(e){alert(e.message)}finally{restore();deletePending=false}});screen.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>rawForm(rows.find(row=>String(row.id)===b.dataset.edit))));screen.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',async event=>{if(deletePending)return;if(!window.confirm('Xóa khách hàng thô này?'))return;const row=rows.find(item=>String(item.id)===String(event.currentTarget.dataset.delete));if(!row)return;deletePending=true;const restore=setActionPending(screen.querySelector('.crm-customer-view'),event.currentTarget,'Đang xóa…');try{await api(host,rawDeletePath(RAW,row),{method:'DELETE'});await refresh()}catch(e){alert(e.message)}finally{restore();deletePending=false}}));screen.querySelector('[data-export]').addEventListener('click',()=>downloadCsv('khach-hang-tho.csv',rawExportColumns,filtered.map(rawExportRow)));screen.querySelector('[data-upload]').addEventListener('click',()=>screen.querySelector('[data-file]').click());screen.querySelector('[data-file]').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file||importPending)return;importPending=true;let completed=0;const restore=setActionPending(screen.querySelector('.crm-customer-view'),screen.querySelector('[data-upload]'),'Đang nhập…');try{const text=await file.text();const dataRows=rawCsvRows(text);const hash=[...text].reduce((value,char)=>Math.imul(value^char.charCodeAt(0),16777619)>>>0,2166136261).toString(16);const current=(await api(host,`/api/generated/screens?route=${encodeURIComponent(RAW)}`)).data?.records||[];const existing=new Map(current.filter(row=>row.data?.import_key).map(row=>[row.data.import_key,row.data]));for(let index=0;index<dataRows.length;index++){const data=dataRows[index];data.import_key=`csv-${hash}-${index+1}`;if(existing.has(data.import_key)){if(rawIdentity(existing.get(data.import_key))!==rawIdentity(data))throw new Error(`Dòng ${index+1} trùng mã nhập nhưng dữ liệu khác; không ghi đè.`);continue}const payload={route:RAW,data};await api(host,'/api/generated/screens',{method:'POST',body:host.helpers?.appendBranchScope?.(payload)||payload});completed++}await refresh();alert(`Đã nhập ${completed} dòng${dataRows.length>completed?`; bỏ qua ${dataRows.length-completed} dòng đã nhập trước đó`:''}.`)}catch(err){await refresh();alert(`Nhập CSV dừng sau ${completed} dòng đã lưu. ${err.message} Mã nhập theo tệp giúp bỏ qua các dòng này khi chọn lại đúng tệp.`)}finally{restore();importPending=false;e.target.value=''}});
  };
  const rawForm = row => {
    const fields = RAW_FIELDS.map(([key, label, kind, options = []]) => {
      const wide = ['address', 'note'].includes(key) ? ' class="wide"' : '';
      const required = key === 'full_name' ? ' required' : '';
      const value = row ? val(row, key) : key === 'customer_code' ? esc(rawCodeDefault) : '';
      let control;
      if (kind === 'select') {
        control = `<select name="${key}"${required}><option value="">Chọn ${esc(label.toLocaleLowerCase())}</option>${options.map(option => `<option value="${esc(option)}" ${String(row?.[key] ?? '') === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
      } else if (kind === 'textarea') {
        control = `<textarea name="${key}" rows="3"${required}>${value}</textarea>`;
      } else {
        control = `<input name="${key}" type="${['date', 'email', 'tel'].includes(kind) ? kind : 'text'}" value="${value}"${required}>`;
      }
      return `<label${wide}>${esc(label)}${control}</label>`;
    }).join('');
    const wrap = modal(row ? 'Sửa khách hàng thô' : 'Tạo khách hàng thô', `<form class="crm-raw-form">${fields}<p class="crm-customer-error wide" role="alert"></p><div class="crm-form-buttons"><button type="button" class="crm-action ghost" data-close>Hủy</button><button class="crm-action" type="submit">Lưu</button></div></form>`);
    const form = wrap.querySelector('form');
    const button = form.querySelector('[type=submit]');
    const error = wrap.querySelector('.crm-customer-error');
    let saving = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving) return;
      saving = true;
      error.textContent = '';
      const data = Object.fromEntries(new FormData(form));
      const restore = setActionPending(form, button);
      try {
        const url = row ? `/api/generated/screens/${row.id}` : '/api/generated/screens';
        const autoCustomerCode = !row && (!rawCodeDefault || String(data.customer_code || '').trim().toUpperCase() === rawCodeDefault.trim().toUpperCase());
        const payload = { route: RAW, data, ...(autoCustomerCode ? {auto_customer_code: true} : {}) };
        await api(host, url, { method: 'POST', body: row ? payload : (host.helpers?.appendBranchScope?.(payload) || payload) });
        wrap.remove();
        await refresh();
      } catch (reason) {
        if (wrap.isConnected) error.textContent = reason.message;
      } finally {
        restore();
        saving = false;
      }
    });
    return wrap;
  };
  screen.innerHTML='<div class="empty">Đang tải dữ liệu…</div>';await refresh();return true;
}
async function renderHistory(screen, host) {
  addStyle(); let all=[];let customers=[];let page=1;let pageSize=10;let query='';let draftQuery='';let saleOwner='';let draftSaleOwner='';
  const load=async()=>{const historyData=await api(host,`/api/generated/screens?route=${encodeURIComponent(HISTORY)}`);all=(historyData.data?.records||[]).map(record=>({id:record.id,...record.data}));draw()};
  const draw=(restoreQueryFocus=false)=>{const filtered=all.filter(row=>(!query||Object.values(row).some(value=>String(value??'').toLocaleLowerCase().includes(query.toLocaleLowerCase())))&&(!saleOwner||row.sale_owner===saleOwner));const pages=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(page,pages);const visible=filtered.slice((page-1)*pageSize,page*pageSize);const cols=['No.',...HISTORY_COLUMNS,'Hành động'];const keys=['care_number','customer_name','care_date','care_number','center','customer_code','date_of_birth','phone','email','customer_source','sale_owner','sale_assistant','action_type','care_status','outcome','satisfaction','customer_type','interested_course','care_course','note','next_action','appointment_date','appointment_note'];
    const table=`<div class="crm-customer-table-wrap"><table class="crm-customer-table crm-history-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${visible.length?visible.map((row,i)=>`<tr>${keys.map((key,j)=>`<td>${j===0?(page-1)*pageSize+i+1:cellText(row[key],key)}</td>`).join('')}<td>—</td></tr>`).join(''):`<tr><td colspan="24" class="empty">Không tìm thấy dữ liệu!</td></tr>`}</tbody></table></div>`;
    const names=[...new Set(all.map(x=>x.sale_owner).filter(Boolean))];
    screen.innerHTML=shell(HISTORY,'Lịch sử chăm sóc',`<div class="crm-customer-actions"><button class="crm-action ghost" data-export>Excel</button><button class="crm-action" data-create-history>Tạo lịch sử chăm sóc</button><button class="crm-action ghost" data-upload-history>Upload</button></div><div class="crm-history-filters"><input type="search" placeholder="Tạo lịch sử chăm sóc" value="${esc(draftQuery)}"><select aria-label="Nhân viên sale"><option value="">Tất cả</option>${names.map(n=>`<option ${n===draftSaleOwner?'selected':''}>${esc(n)}</option>`).join('')}</select><button class="crm-action ghost" data-filter>Lọc</button><select aria-label="Số bản ghi">${[10,25,50,100].map(n=>`<option ${n===pageSize?'selected':''}>${n}</option>`).join('')}</select></div>${table}<footer class="crm-customer-pager">Hiển thị ${filtered.length?(page-1)*pageSize+1:0} đến ${Math.min(page*pageSize,filtered.length)} của ${filtered.length} bản ghi <button class="crm-action ghost" data-page="-1" ${page<=1?'disabled':''}>‹</button><span>${page}</span><button class="crm-action ghost" data-page="1" ${page>=pages?'disabled':''}>›</button></footer>`);
    routeTabs(screen,host);const sels=screen.querySelectorAll('.crm-history-filters select');sels[0].addEventListener('change',e=>{draftSaleOwner=e.target.value});sels[1].addEventListener('change',e=>{pageSize=Number(e.target.value);page=1;draw()});screen.querySelector('.crm-history-filters input').addEventListener('input',e=>{draftQuery=e.target.value});screen.querySelector('[data-filter]').addEventListener('click',()=>{query=draftQuery;saleOwner=draftSaleOwner;page=1;draw()});screen.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{page+=Number(b.dataset.page);draw()}));screen.querySelector('[data-export]').addEventListener('click',()=>downloadCsv('lich-su-cham-soc.csv',cols,filtered.map(row=>[row.care_number,...keys.slice(1).map(k=>row[k]||''),''])));screen.querySelector('[data-create-history]').addEventListener('click',()=>historyForm());screen.querySelector('[data-upload-history]').addEventListener('click',()=>{history.pushState({},'','/crm/upload_follow_up');window.dispatchEvent(new PopStateEvent('popstate'))});
  };
const historyForm = async () => {
  try { customers = (await api(host, '/api/potential-customers')).data || []; }
  catch (reason) { alert(reason.message); return; }
  const wrap = modal('Tạo lịch sử chăm sóc', `<form class="crm-history-form"><label class="wide">Khách hàng<select name="id" required><option value="">Chọn khách hàng</option>${customers.map(customer => `<option value="${esc(customer.id)}">${esc(customer.full_name)} — ${esc(customer.customer_code)}</option>`).join('')}</select></label><label>Hình thức<select name="action_type"><option value="CALL">Gọi</option><option value="MESSAGE">Nhắn tin</option><option value="APPOINTMENT">Gặp trực tiếp</option><option value="NOTE">Ghi chú</option></select></label><label>Kết quả<input name="outcome"></label><label class="wide">Nội dung<textarea name="note" rows="4" required></textarea></label><label class="wide">Ngày hẹn tiếp theo<input name="next_follow_up_at" type="datetime-local"></label><p class="crm-customer-error wide" role="alert"></p><div class="crm-form-buttons"><button type="button" class="crm-action ghost" data-close>Hủy</button><button class="crm-action" type="submit">Lưu</button></div></form>`);
  const form = wrap.querySelector('form');
  const button = form.querySelector('[type=submit]');
  const error = wrap.querySelector('.crm-customer-error');
  let saving = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    error.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    const id = data.id;
    delete data.id;
    if (data.next_follow_up_at) data.next_follow_up_at = data.next_follow_up_at.replace('T', ' ');
    const restore = setActionPending(form, button);
    try {
      await api(host, `/api/potential-customers/${encodeURIComponent(id)}/followups`, { method: 'POST', body: data });
      wrap.remove();
      await load();
    } catch (reason) {
      if (wrap.isConnected) error.textContent = reason.message;
    } finally {
      restore();
      saving = false;
    }
  });
};
  screen.innerHTML='<div class="empty">Đang tải dữ liệu…</div>';await load();return true;
}
export function registerCustomerViews(host) { if(!host?.registerScreen)return false;host.registerScreen(RAW,(screen)=>renderRaw(screen,host));host.registerScreen(HISTORY,(screen)=>renderHistory(screen,host));return true; }
export function register(host) { return registerCustomerViews(host); }

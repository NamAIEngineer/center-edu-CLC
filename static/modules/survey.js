/* W6 survey route contract.  app.js owns the shell and HTTP session; this
 * adapter keeps observed labels, form normalization and table semantics local
 * to the survey module until the coordinator wires the registry import. */
export const SURVEY_CONTRACT = Object.freeze({
  route: "/survey",
  createRoute: "/survey/create_survey",
  statisticsRoute: "/survey/statistics",
  resultsRoute: "/survey/results",
  columns: [
    "No.", "Tên khảo sát", "Hạn làm",
    "Đã làm / Đã gửi / Người nhận", "Người tạo",
    "Thống kê / Kết quả", "Hành động",
  ],
  filters: [
    { name: "q", label: "Tìm kiếm...", type: "search" },
    { name: "page_size", label: "Hiển thị bản ghi", type: "select", options: [5, 10, 25, 50] },
  ],
  form: [
    { name: "name", label: "Tên khảo sát", type: "text", required: true },
    { name: "due_date", label: "Hạn làm", type: "text", placeholder: "dd/mm/yyyy" },
    { name: "status", label: "Trạng thái", type: "select", options: ["Bản nháp", "Đã phát hành", "Đã đóng"] },
    { name: "description", label: "Mô tả", type: "textarea" },
  ],
  actions: ["read", "create", "update", "archive", "respond", "export"],
});

const STATUS_TO_API = Object.freeze({ "Bản nháp": "DRAFT", "Đã phát hành": "PUBLISHED", "Đã đóng": "CLOSED" });
const STATUS_FROM_API = Object.freeze(Object.fromEntries(Object.entries(STATUS_TO_API).map(([label, value]) => [value, label])));

export function surveyQuery(filters = {}) {
  const params = new URLSearchParams();
  if (String(filters.q ?? "").trim()) params.set("q", String(filters.q).trim());
  const status = STATUS_TO_API[filters.status] || filters.status;
  if (status) params.set("status", status);
  if (filters.page_size) params.set("page_size", String(filters.page_size));
  return params.toString();
}

export function normalizeSurveyForm(values = {}) {
  const output = { ...values };
  const date = String(output.due_date ?? "").trim();
  const match = date.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (match) output.due_date = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  if (output.status) output.status = STATUS_TO_API[output.status] || output.status;
  return output;
}

export function displaySurveyStatus(status) {
  return STATUS_FROM_API[String(status ?? "").toUpperCase()] || String(status ?? "");
}

export function displaySurveyDate(value) {
  const match = String(value ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value ?? "");
}

export function validateSurveyForm(values = {}) {
  const errors = {};
  if (!String(values.name ?? "").trim()) errors.name = "Tên khảo sát là bắt buộc";
  const normalized = normalizeSurveyForm(values);
  if (normalized.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(normalized.due_date)) errors.due_date = "Hạn làm phải theo định dạng dd/mm/yyyy";
  return errors;
}

export function renderSurveyRows(tbody, rows = [], { canEdit = false } = {}) {
  tbody.replaceChildren();
  for (const [index, row] of rows.entries()) {
    const tr = document.createElement("tr");
    const values = [
      index + 1,
      row.name || "",
      displaySurveyDate(row.due_date),
      `${row.completed_count ?? row.response_count ?? 0} / ${row.sent_count ?? 0} / ${row.recipient_count ?? 0}`,
      row.created_by_name || "",
    ];
    for (const value of values) {
      const td = document.createElement("td");
      td.textContent = String(value ?? "");
      tr.append(td);
    }
    const surveyId = String(row.id ?? "");
    const analytics = document.createElement("td");
    if (canEdit && surveyId) {
      for (const [className, label] of [["survey-view-statistics", "Thống kê"], ["survey-view-results", "Kết quả"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `small-action ${className}`;
        button.dataset.surveyId = surveyId;
        button.textContent = label;
        analytics.append(button);
      }
    } else {
      analytics.textContent = String(row.response_count ?? row.completed_count ?? 0);
    }
    tr.append(analytics);
    const action = document.createElement("td");
    if (canEdit && surveyId) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "small-action survey-open";
      button.dataset.surveyId = surveyId;
      button.textContent = "Mở";
      action.append(button);
    }
    tr.append(action);
    tbody.append(tr);
  }
}

export function exportSurveyUrl(filters = {}) {
  const query = surveyQuery(filters);
  return `/api/export/surveys${query ? `?${query}` : ""}`;
}

function surveyEsc(centerEdu) {
  return centerEdu.helpers?.esc || (value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
}

function surveyCanRead(ctx) {
  return ['ADMIN', 'STAFF'].includes(String(ctx?.state?.user?.role || '').toUpperCase());
}

function navigateSurvey(route) {
  window.history.pushState({}, '', route);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function showSurveyLoadError(screen, esc, error, retry) {
  screen.innerHTML = `<div class="card empty" role="alert">${esc(error?.message || 'Không thể tải dữ liệu khảo sát.')} <button class="ghost" type="button" data-survey-retry>Thử lại</button></div>`;
  screen.querySelector('[data-survey-retry]')?.addEventListener('click', retry);
}

function surveyAnswerLabel(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'object' && !Array.isArray(value)) return JSON.stringify(value) || String(value);
  return String(value);
}

function surveyAnswerCounts(questionId, responses) {
  const counts = new Map();
  let answeredResponses = 0;
  for (const response of responses) {
    const raw = response.answers?.[questionId];
    const values = (Array.isArray(raw) ? raw : [raw])
      .map(surveyAnswerLabel)
      .map(value => value.trim())
      .filter(Boolean);
    const uniqueValues = new Set(values);
    if (uniqueValues.size) answeredResponses += 1;
    for (const value of uniqueValues) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return {
    answeredResponses,
    counts: [...counts.entries()].sort((left, right) => left[0].localeCompare(right[0], 'vi')),
  };
}

function surveyQuestions(model) {
  return (model.pages || []).flatMap(page => (page.questions || []).map(question => ({
    id: String(question.id),
    label: question.label || '',
  })));
}

function surveyResultButton(row, { statistics = false } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `small-action ${statistics ? 'survey-view-statistics' : 'survey-view-results'}`;
  button.dataset.surveyId = String(row.id ?? '');
  button.textContent = statistics ? 'Thống kê' : 'Kết quả';
  return button;
}

function renderSurveyListButton(screen, selector, route) {
  screen.querySelector(selector)?.addEventListener('click', () => navigateSurvey(route));
}

function bindSurveyRowActions(screen, centerEdu, go = navigateSurvey) {
  screen.onclick = event => {
    const button = event.target.closest('button[data-survey-id]');
    if (!button || !screen.contains(button)) return;
    const id = button.dataset.surveyId;
    if (button.classList.contains('survey-view-statistics')) {
      go(`${SURVEY_CONTRACT.statisticsRoute}?survey_id=${encodeURIComponent(id)}`);
    } else if (button.classList.contains('survey-view-results')) {
      go(`${SURVEY_CONTRACT.resultsRoute}?survey_id=${encodeURIComponent(id)}`);
    } else if (button.classList.contains('survey-open')) {
      centerEdu.surveyBuilderModal?.(id);
    }
  };
}

async function renderSurveyStatistics(screen, ctx, centerEdu) {
  if (!screen || !ctx || typeof ctx.api !== 'function') return false;
  screen.classList.add('survey-statistics-screen');
  const esc = surveyEsc(centerEdu);
  if (!surveyCanRead(ctx)) {
    screen.innerHTML = '<div class="card empty" role="alert">Bạn không có quyền xem thống kê khảo sát.</div>';
    return true;
  }
  const surveyId = new URLSearchParams(window.location.search).get('survey_id');
  const render = async () => {
    try {
      if (!surveyId) {
        const rows = (await ctx.api('/api/surveys')).data || [];
        screen.innerHTML = `<div class="screen-head"><div class="screen-title"><h1>Thống kê khảo sát</h1><p>Chọn khảo sát để xem số phản hồi theo từng câu trả lời.</p></div><div class="page-actions"><button class="ghost" type="button" data-survey-list>Danh sách khảo sát</button></div></div>
          <div class="card table-card"><div class="table-wrap"><table><thead><tr><th>Tên khảo sát</th><th>Trạng thái</th><th>Hạn làm</th><th>Phản hồi đã lưu</th><th></th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td>${esc(row.name || '')}</td><td>${esc(displaySurveyStatus(row.status) || '—')}</td><td>${esc(displaySurveyDate(row.due_date) || '—')}</td><td>${Number(row.response_count || 0)}</td><td><button class="small-action survey-view-statistics" type="button" data-survey-id="${Number(row.id)}">Thống kê</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">Chưa có khảo sát.</td></tr>'}</tbody></table></div></div>`;
        renderSurveyListButton(screen, '[data-survey-list]', SURVEY_CONTRACT.route);
        bindSurveyRowActions(screen, centerEdu);
        return;
      }
      const [surveyResponse, responseList] = await Promise.all([
        ctx.api(`/api/surveys/${encodeURIComponent(surveyId)}`),
        ctx.api(`/api/surveys/${encodeURIComponent(surveyId)}/responses`),
      ]);
      const model = surveyResponse?.data || {};
      const responses = Array.isArray(responseList?.data) ? responseList.data : [];
      const questions = surveyQuestions(model).map(question => ({ ...question, ...surveyAnswerCounts(question.id, responses) }));
      screen.innerHTML = `<div class="screen-head"><div class="screen-title"><h1>Thống kê khảo sát</h1><p>${esc(model.name || '')}</p></div><div class="page-actions"><button class="ghost" type="button" data-survey-list>Danh sách khảo sát</button><button class="ghost" type="button" data-survey-results>Đi tới kết quả</button></div></div>
        <div class="cards survey-statistics-cards"><article class="card metric"><span class="metric-label">Phản hồi</span><strong class="metric-value" data-stat-responses>${responses.length}</strong></article><article class="card metric"><span class="metric-label">Trạng thái</span><strong class="metric-value">${esc(displaySurveyStatus(model.status) || '—')}</strong></article></div>
        ${questions.length ? questions.map(question => `<section class="section card survey-question-statistics"><h2>${esc(question.label)}</h2><p>${question.answeredResponses} / ${responses.length} người đã trả lời</p>${question.counts.length ? `<div class="table-wrap"><table><thead><tr><th>Câu trả lời</th><th>Số người</th><th>Tỷ lệ</th></tr></thead><tbody>${question.counts.map(([answer, count]) => `<tr><td>${esc(answer)}</td><td>${count}</td><td>${responses.length ? Math.round(count * 100 / responses.length) : 0}%</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty" role="status">Chưa có câu trả lời.</div>'}</section>`).join('') : '<div class="card empty" role="status">Khảo sát chưa có câu hỏi.</div>'}
        ${responses.length ? '' : '<div class="card empty" role="status">Chưa có phản hồi để thống kê.</div>'}`;
      renderSurveyListButton(screen, '[data-survey-list]', SURVEY_CONTRACT.route);
      renderSurveyListButton(screen, '[data-survey-results]', `${SURVEY_CONTRACT.resultsRoute}?survey_id=${encodeURIComponent(surveyId)}`);
    } catch (error) {
      showSurveyLoadError(screen, esc, error, render);
    }
  };
  await render();
  return true;
}

async function renderSurveyResults(screen, ctx, centerEdu) {
  if (!screen || !ctx || typeof ctx.api !== 'function') return false;
  screen.classList.add('survey-results-screen');
  const esc = surveyEsc(centerEdu);
  if (!surveyCanRead(ctx)) {
    screen.innerHTML = '<div class="card empty" role="alert">Bạn không có quyền xem kết quả khảo sát.</div>';
    return true;
  }
  const surveyId = new URLSearchParams(window.location.search).get('survey_id');
  if (!surveyId) {
    const renderList = async () => {
      try {
        const rows = (await ctx.api('/api/surveys')).data || [];
        screen.innerHTML = `<div class="screen-head"><div class="screen-title"><h1>Kết quả khảo sát</h1><p>Chọn khảo sát để xem các phản hồi đã lưu.</p></div><div class="page-actions"><button class="ghost" type="button" data-survey-list>Danh sách khảo sát</button></div></div>
          <div class="card table-card"><div class="table-wrap"><table><thead><tr><th>Tên khảo sát</th><th>Trạng thái</th><th>Phản hồi</th><th></th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td>${esc(row.name || '')}</td><td>${esc(displaySurveyStatus(row.status) || '—')}</td><td>${Number(row.response_count || 0)}</td><td><button class="small-action survey-view-results" type="button" data-survey-id="${Number(row.id)}">Xem kết quả</button></td></tr>`).join('') : '<tr><td colspan="4" class="empty">Chưa có khảo sát.</td></tr>'}</tbody></table></div></div>`;
        renderSurveyListButton(screen, '[data-survey-list]', SURVEY_CONTRACT.route);
        bindSurveyRowActions(screen, centerEdu);
      } catch (error) {
        showSurveyLoadError(screen, esc, error, renderList);
      }
    };
    await renderList();
    return true;
  }
  const renderDetail = async () => {
    try {
      const [surveyResponse, responseList] = await Promise.all([
        ctx.api(`/api/surveys/${encodeURIComponent(surveyId)}`),
        ctx.api(`/api/surveys/${encodeURIComponent(surveyId)}/responses`),
      ]);
      const model = surveyResponse?.data || {};
      const questions = surveyQuestions(model);
      const rows = Array.isArray(responseList?.data) ? responseList.data : [];
      const answerText = value => {
        const values = (Array.isArray(value) ? value : [value]).map(surveyAnswerLabel).filter(Boolean);
        return values.length ? values.join(', ') : '—';
      };
      screen.innerHTML = `<div class="screen-head"><div class="screen-title"><h1>Kết quả khảo sát</h1><p>${esc(model.name || '')}</p></div><div class="page-actions"><button class="ghost" type="button" data-survey-results-list>Danh sách kết quả</button><button class="ghost" type="button" data-survey-builder>Thiết kế khảo sát</button></div></div>
        <div class="survey-results-summary"><span>Phản hồi: <b>${rows.length}</b></span><span>Hạn làm: <b>${esc(displaySurveyDate(model.due_date) || '—')}</b></span><span>Trạng thái: <b>${esc(displaySurveyStatus(model.status) || '—')}</b></span></div>
        ${rows.length ? `<div class="card table-card"><div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Người trả lời</th><th>Vai trò</th>${questions.map(question => `<th>${esc(question.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr><td>${esc(displaySurveyDate(String(row.submitted_at || '').slice(0, 10)) || '—')}</td><td>${esc(row.respondent_name || '—')}</td><td>${esc(row.respondent_role || '—')}</td>${questions.map(question => `<td>${esc(answerText(row.answers?.[question.id]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>` : '<div class="card empty" role="status">Chưa có phản hồi cho khảo sát này.</div>'}`;
      screen.querySelector('[data-survey-results-list]')?.addEventListener('click', () => navigateSurvey(SURVEY_CONTRACT.resultsRoute));
      screen.querySelector('[data-survey-builder]')?.addEventListener('click', () => centerEdu.surveyBuilderModal?.(surveyId));
    } catch (error) {
      showSurveyLoadError(screen, esc, error, renderDetail);
    }
  };
  await renderDetail();
  return true;
}

export function register(centerEdu = globalThis.CenterEdu) {
  const routes = [SURVEY_CONTRACT.route, SURVEY_CONTRACT.createRoute, SURVEY_CONTRACT.statisticsRoute, SURVEY_CONTRACT.resultsRoute];
  if (!centerEdu) return { routes };
  centerEdu.w6LaneMetadata = {
    ...(centerEdu.w6LaneMetadata || {}),
    survey: { routes, status: "PERSISTENT_LOCAL_CONTRACT" },
  };
  centerEdu.registerScreen?.(SURVEY_CONTRACT.route, async (screen, ctx) => {
    // Registration is exercised independently of the browser shell. Defer
    // rendering until the coordinator supplies its authenticated API context.
    if (!screen || !ctx || typeof ctx.api !== 'function') return false;
    screen.classList.add('survey-list-screen');
    const canEdit = ['ADMIN', 'STAFF'].includes(String(ctx.state?.user?.role || '').toUpperCase());
    const esc = centerEdu.helpers?.esc || (value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
    const date = value => { const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
    const cells = row => [row.id, row.name || '', date(row.due_date), `${row.completed_count ?? row.response_count ?? 0} / ${row.sent_count ?? 0} / ${row.recipient_count ?? 0}`, row.created_by_name || ''];
    screen.innerHTML = `<div class="screen-head"><div class="screen-title"><h1>Danh sách khảo sát</h1></div><div class="page-actions">${canEdit ? '<button class="primary" id="survey-create" type="button">Tạo khảo sát</button>' : ''}</div></div><div class="ref-tabs" role="tablist"><button class="ref-tab active" role="tab" aria-selected="true">Danh sách khảo sát</button></div><div class="filter-strip"><label><input name="q" type="search" placeholder="Tìm kiếm..." aria-label="Tìm kiếm..."></label><button class="ghost" id="survey-filter-clear" type="button">Xóa lọc</button></div><label class="table-page-size"><span>Hiển thị</span><select name="page_size" aria-label="Hiển thị 5 10 25 50 bản ghi"><option>5</option><option>10</option><option>25</option><option>50</option></select><span>bản ghi</span></label><div class="card table-card"><div class="table-wrap"><table><thead><tr>${SURVEY_CONTRACT.columns.map(label => `<th>${esc(label)}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>`;
    // Keep references before the shared normalizer can rename controls (for
    // example, q -> tim_kiem). Selector lookups after normalization would
    // detach query, listeners, export and clear from the actual controls.
    const qControl = screen.querySelector('input[name="q"]');
    const pageSizeControl = screen.querySelector('select[name="page_size"]');
    const body = screen.querySelector('tbody');
    let refreshVersion = 0;
    const query = () => {
      const p = new URLSearchParams();
      const q = String(qControl?.value || '').trim();
      const pageSize = String(pageSizeControl?.value || '');
      if (q) p.set('q', q);
      if (pageSize) p.set('page_size', pageSize);
      return p;
    };
    const refresh = async () => {
      const version = ++refreshVersion;
      const p = query();
      const response = await ctx.api(`/api/surveys${p.toString() ? `?${p}` : ''}`);
      if (version !== refreshVersion) return;
      const rows = (Array.isArray(response?.data) ? response.data : []).slice(0, Number(pageSizeControl?.value || 5));
      body.replaceChildren();
      if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = SURVEY_CONTRACT.columns.length; td.className = 'empty'; td.textContent = 'Không có dữ liệu.'; tr.append(td); body.append(tr); return; }
      rows.forEach((row) => {
        const tr = document.createElement('tr');
        cells(row).forEach((value) => { const td = document.createElement('td'); td.textContent = String(value ?? ''); tr.append(td); });
        const analytics = document.createElement('td');
        const actions = document.createElement('div');
        actions.className = 'survey-row-actions';
        if (canEdit) actions.append(surveyResultButton(row, { statistics: true }), surveyResultButton(row));
        else actions.textContent = String(row.response_count ?? row.completed_count ?? 0);
        analytics.append(actions);
        tr.append(analytics);
        const action = document.createElement('td');
        if (canEdit) { const button = document.createElement('button'); button.type = 'button'; button.className = 'small-action survey-open'; button.dataset.surveyId = row.id; button.textContent = 'Mở'; action.append(button); }
        else action.textContent = '—';
        tr.append(action);
        body.append(tr);
      });
    };
    const go = route => { window.history.pushState({}, '', route); window.dispatchEvent(new PopStateEvent('popstate')); };
    screen.querySelector('#survey-create')?.addEventListener('click', () => go(SURVEY_CONTRACT.createRoute));
    screen.querySelector('#survey-filter-clear')?.addEventListener('click', () => { if (qControl) qControl.value = ''; refresh(); });
    qControl?.addEventListener('input', refresh);
    pageSizeControl?.addEventListener('change', refresh);
    bindSurveyRowActions(screen, centerEdu, go);
    await refresh();
    return true;
  });
  centerEdu.registerScreen?.(SURVEY_CONTRACT.statisticsRoute, (screen, ctx) => renderSurveyStatistics(screen, ctx, centerEdu));
  centerEdu.registerScreen?.(SURVEY_CONTRACT.resultsRoute, (screen, ctx) => renderSurveyResults(screen, ctx, centerEdu));
  centerEdu.registerScreen?.(SURVEY_CONTRACT.createRoute, async (screen, ctx) => {
    if (!screen || !ctx || typeof ctx.api !== 'function') return false;
    const go = route => { window.history.pushState({}, '', route); window.dispatchEvent(new PopStateEvent('popstate')); };
    if (!['ADMIN', 'STAFF'].includes(String(ctx.state?.user?.role || '').toUpperCase())) {
      screen.innerHTML = '<div class="card empty">Bạn không có quyền tạo khảo sát.</div>';
      return true;
    }
    screen.innerHTML = `<section class="card" style="max-width:760px;padding:24px"><div class="page-head"><h1>Tạo khảo sát</h1></div><form class="form-grid" id="survey-create-form"><label>Tên khảo sát *<input name="name" maxlength="240" required autofocus></label><label>Hạn làm<input name="due_date" type="date"></label><label>Trạng thái<select name="status"><option value="DRAFT">Bản nháp</option><option value="PUBLISHED">Đã phát hành</option><option value="CLOSED">Đã đóng</option></select></label><label class="wide">Mô tả<textarea name="description" maxlength="2000" rows="4"></textarea></label><p class="error wide" role="alert"></p><div class="form-actions wide"><button type="button" class="ghost" data-survey-cancel>Hủy</button><button type="submit" class="primary">Lưu khảo sát</button></div></form></section>`;
    screen.querySelector('[data-survey-cancel]')?.addEventListener('click', () => go(SURVEY_CONTRACT.route));
    const form = screen.querySelector('#survey-create-form');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const errors = validateSurveyForm(values);
      const message = form.querySelector('[role="alert"]');
      if (Object.keys(errors).length) { message.textContent = Object.values(errors)[0]; form.elements[Object.keys(errors)[0]]?.focus(); return; }
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      submit.textContent = 'Đang lưu…';
      message.textContent = '';
      try {
        const created = await ctx.api('/api/surveys', { method: 'POST', body: normalizeSurveyForm(values) });
        const surveyId = created?.data?.id;
        if (!surveyId) throw new Error('Đã tạo khảo sát nhưng không nhận được mã để mở trình thiết kế.');
        go(SURVEY_CONTRACT.route);
        if (typeof centerEdu.surveyBuilderModal === 'function') await centerEdu.surveyBuilderModal(surveyId);
      } catch (error) {
        message.textContent = error?.message || 'Không thể lưu khảo sát.';
        submit.disabled = false;
        submit.textContent = 'Lưu khảo sát';
      }
    });
    return true;
  });
  return { routes, status: "PERSISTENT_LOCAL_CONTRACT" };
}


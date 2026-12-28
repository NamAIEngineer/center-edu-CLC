import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-survey-create-'));
const password = 'survey-disposable-test';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(), env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.url().startsWith(base) && response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.goto(`${base}/survey/create_survey`);
  const form = page.locator('#survey-create-form');
  await form.waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-create.png'), fullPage: true });
  }
  await form.locator('[name=name]').fill('Khảo sát QA');
  await form.locator('[name=due_date]').fill('2026-12-31');
  await form.getByRole('button', { name: 'Lưu khảo sát' }).click();
  await page.waitForURL(`${base}/survey`);
  const row = page.locator('#screen tr').filter({ hasText: 'Khảo sát QA' });
  await row.waitFor();
  const openButton = row.locator('button.survey-open').last();
  const surveyId = await openButton.getAttribute('data-survey-id');
  assert.ok(surveyId, 'the created survey row should expose its API id');
  await page.locator('.survey-builder-backdrop').waitFor();
  await page.locator('#survey-builder-title').getByText('Khảo sát QA').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  const builder = page.locator('.survey-builder-backdrop');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-builder.png'), fullPage: true });
  }

  const pageSelect = builder.locator('#survey-page-select');
  assert.equal(await pageSelect.locator('option').count(), 1, 'a new survey should open with its first page');
  assert.equal((await pageSelect.locator('option').first().textContent()).trim(), '1. Trang 1');
  assert.equal(await builder.locator('[data-survey-kind="DROPDOWN"]').isEnabled(), true, 'new surveys should allow adding a question immediately');
  const initialSurvey = await page.evaluate(async id => {
    const response = await fetch(`/api/surveys/${id}`);
    return { status: response.status, body: await response.json() };
  }, surveyId);
  assert.equal(initialSurvey.status, 200, JSON.stringify(initialSurvey.body));
  assert.equal(initialSurvey.body.data.pages.length, 1);
  assert.equal(initialSurvey.body.data.pages[0].title, 'Trang 1');
  await builder.locator('[data-survey-kind="DROPDOWN"]').click();
  const questionDialog = page.locator('.modal-backdrop').filter({ hasText: 'Thêm câu hỏi' });
  await questionDialog.getByRole('heading', { name: 'Thêm câu hỏi' }).waitFor();
  assert.equal(await questionDialog.locator('[name=kind]').inputValue(), 'DROPDOWN', 'the toolbox choice should preselect its question type');
  await questionDialog.locator('[name=kind]').selectOption('DROPDOWN');
  await questionDialog.locator('[name=label]').fill('Bạn thích học ca nào?');
  assert.equal(await questionDialog.locator('[name=options]').evaluate(el => el.tagName), 'TEXTAREA');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.waitForFunction(() => {
      const modal = document.querySelector('.modal-backdrop .modal');
      return modal && Number(getComputedStyle(modal).opacity) >= 0.99;
    });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-question-form.png'), fullPage: true });
  }
  await questionDialog.locator('[name=options]').fill('Sáng\nChiều');
  await questionDialog.locator('[name=required]').selectOption('true');
  const questionFormValues = await questionDialog.locator('form').evaluate(form => Object.fromEntries(new FormData(form)));
  assert.equal(questionFormValues.kind, 'DROPDOWN', `question form kind was ${JSON.stringify(questionFormValues.kind)}`);
  await questionDialog.locator('.form-actions .primary').click();
  const questionSaved = await questionDialog.waitFor({ state: 'detached', timeout: 5000 }).then(() => true).catch(() => false);
  if (!questionSaved) {
    const error = await questionDialog.locator('.modal-error').textContent().catch(() => 'error dialog unavailable');
    throw new Error(`question save failed: ${error} (${errors.join(', ')})`);
  }
  await builder.getByText('Bạn thích học ca nào?').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-question-created.png'), fullPage: true });
  }

  await builder.locator('#survey-add-page').click();
  const pageDialog = page.locator('.modal-backdrop').filter({ hasText: 'Thêm trang khảo sát' });
  await pageDialog.getByRole('heading', { name: 'Thêm trang khảo sát' }).waitFor();
  await pageDialog.locator('[name=title]').fill('Thông tin bổ sung');
  await pageDialog.locator('[name=description]').fill('Trang bổ sung dùng thử khảo sát.');
  await pageDialog.locator('.form-actions .primary').click();
  await pageDialog.waitFor({ state: 'detached' });
  await pageSelect.selectOption({ label: '2. Thông tin bổ sung' });
  await builder.getByRole('heading', { name: 'Thông tin bổ sung' }).waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-page-created.png'), fullPage: true });
  }
  await pageSelect.selectOption({ label: '1. Trang 1' });
  await builder.locator('#survey-edit-page').click();
  const editPageDialog = page.locator('.modal-backdrop').filter({ has: page.getByRole('heading', { name: 'Sửa trang', exact: true }) });
  await editPageDialog.getByRole('heading', { name: 'Sửa trang' }).waitFor();
  await editPageDialog.locator('[name=title]').fill('Thông tin học viên');
  await editPageDialog.locator('[name=description]').fill('Thông tin dùng thử khảo sát.');
  await editPageDialog.locator('.form-actions .primary').click();
  await editPageDialog.waitFor({ state: 'detached' });
  await builder.getByRole('heading', { name: 'Thông tin học viên' }).waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'));

  await builder.locator('.survey-question-edit').click();
  const editQuestion = page.locator('.modal-backdrop').filter({ hasText: 'Sửa câu hỏi' });
  await editQuestion.getByRole('heading', { name: 'Sửa câu hỏi' }).waitFor();
  await editQuestion.locator('[name=label]').fill('Bạn thích học buổi nào?');
  await editQuestion.locator('.form-actions .primary').click();
  await editQuestion.waitFor({ state: 'detached' });
  await builder.getByText('Bạn thích học buổi nào?').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });

  await builder.locator('[data-survey-tab=test]').click();
  const responseForm = builder.locator('#survey-response-form');
  await responseForm.waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await responseForm.locator('[name=respondent_name]').fill('Người trả lời QA');
  const requiredAnswer = responseForm.locator('select[name^="answer_"]');
  assert.deepEqual(await requiredAnswer.locator('option').evaluateAll(options => options.map(option => option.textContent)), ['Chọn một lựa chọn', 'Sáng', 'Chiều']);
  assert.equal(await requiredAnswer.getAttribute('required'), '');
  assert.equal(await requiredAnswer.inputValue(), '');
  await responseForm.locator('button.primary').click();
  assert.equal(await requiredAnswer.evaluate(select => select.checkValidity()), false);
  assert.equal(errors.length, 0, 'the browser should block an unanswered required dropdown before sending a response');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-required-answer-validation.png'), fullPage: true });
  }
  await responseForm.locator('select[name^="answer_"]').selectOption({ label: 'Chiều' });
  await responseForm.locator('button.primary').click();
  await builder.getByText('Kết quả (1)').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-response-saved.png'), fullPage: true });
  }

  assert.equal(await page.locator('#toast').evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'status toasts should not block the next editor action');
  await builder.locator('.close-modal').click();
  await page.goto(`${base}/survey`);
  const reloadedRow = page.locator('#screen tr').filter({ hasText: 'Khảo sát QA' });
  await reloadedRow.waitFor();
  assert.ok(surveyId, 'the created survey row should expose its API id');
  const surveyDetail = await page.evaluate(async id => {
    const response = await fetch(`/api/surveys/${id}`);
    return { status: response.status, body: await response.json() };
  }, surveyId);
  assert.equal(surveyDetail.status, 200, JSON.stringify(surveyDetail.body));
  const persisted = surveyDetail.body.data;
  assert.ok(persisted, JSON.stringify(surveyDetail.body));
  assert.equal(persisted.pages[0].title, 'Thông tin học viên');
  assert.equal(persisted.pages[0].questions[0].label, 'Bạn thích học buổi nào?');
  assert.deepEqual(persisted.pages[0].questions[0].options, ['Sáng', 'Chiều']);
  assert.equal(Boolean(persisted.pages[0].questions[0].required), true);
  assert.equal(persisted.pages[1].title, 'Thông tin bổ sung');
  const responses = await page.evaluate(async id => (await (await fetch(`/api/surveys/${id}/responses`)).json()).data, surveyId);
  assert.equal(responses.length, 1);
  assert.equal(Object.values(responses[0].answers)[0], 'Chiều');
  await reloadedRow.getByRole('button', { name: 'Mở' }).click();
  const reloadedBuilder = page.locator('.survey-builder-backdrop');
  await reloadedBuilder.getByText('Khảo sát QA').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await reloadedBuilder.locator('#survey-page-select').selectOption({ label: '1. Thông tin học viên' });
  await reloadedBuilder.getByText('Bạn thích học buổi nào?').waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-reload-persisted.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await reloadedBuilder.locator('.survey-question-palette').waitFor();
  await page.waitForFunction(() => { const builder = document.querySelector('.survey-builder-backdrop'); const topbar = document.querySelector('.topbar'); return Boolean(builder && topbar && Math.abs(builder.getBoundingClientRect().top - topbar.getBoundingClientRect().bottom) <= 1); });
  const mobileBounds = await reloadedBuilder.evaluate(el => { const { x, y, right, width } = el.getBoundingClientRect(); return { x, y, right, width, viewport: window.innerWidth, topbarBottom: document.querySelector('.topbar').getBoundingClientRect().bottom }; });
  assert.ok(mobileBounds.x >= 0 && mobileBounds.right <= mobileBounds.viewport && mobileBounds.y >= mobileBounds.topbarBottom - 1, `survey builder should fit below the mobile header: ${JSON.stringify(mobileBounds)}`);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-builder-mobile.png'), fullPage: true });
  }
  await reloadedBuilder.locator('.close-modal').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/survey`);
  await reloadedRow.waitFor();
  assert.equal(await page.locator('#survey-statistics').count(), 0, 'statistics should be opened from the survey row, like the reference');
  assert.equal(await page.locator('#survey-results').count(), 0, 'results should be opened from the survey row, like the reference');
  const rowStatistics = reloadedRow.locator('.survey-view-statistics');
  const rowResults = reloadedRow.locator('.survey-view-results');
  assert.equal(await rowStatistics.count(), 1);
  assert.equal(await rowResults.count(), 1);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-list-actions.png'), fullPage: true });
  }
  await rowStatistics.click();
  await page.waitForURL(`${base}/survey/statistics?survey_id=${surveyId}`);
  await page.getByRole('heading', { name: 'Thống kê khảo sát' }).waitFor().catch(async error => {
    throw new Error(`statistics route failed at ${page.url()}: ${await page.locator('#screen').innerText().catch(() => '')}; browser errors: ${errors.join('; ')}; server: ${serverOutput}`, { cause: error });
  });
  assert.equal((await page.locator('[data-stat-responses]').textContent()).trim(), '1');
  await page.locator('.survey-question-statistics').getByText('Bạn thích học buổi nào?').waitFor();
  await page.locator('.survey-question-statistics').getByText('Chiều').waitFor();
  await page.locator('.survey-question-statistics').getByText('100%').waitFor();
  const statisticMetricLayout = await page.locator('.survey-statistics-cards .metric').evaluateAll(cards => cards.map(card => {
    const label = card.querySelector('.metric-label').getBoundingClientRect();
    const value = card.querySelector('.metric-value').getBoundingClientRect();
    return { display: getComputedStyle(card.querySelector('.metric-value')).display, labelBottom: label.bottom, valueTop: value.top };
  }));
  assert.ok(statisticMetricLayout.length >= 2 && statisticMetricLayout.every(metric => metric.display === 'block' && metric.valueTop > metric.labelBottom), `survey metric labels and values should have clear vertical spacing: ${JSON.stringify(statisticMetricLayout)}`);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-statistics.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('.sidebar')?.getBoundingClientRect().right <= 0, { timeout: 5000 });
  const mobileStatisticBounds = await page.locator('.survey-statistics-cards').evaluate(cards => ({
    documentWidth: document.documentElement.scrollWidth,
    sidebarRight: document.querySelector('.sidebar').getBoundingClientRect().right,
    cardsRight: cards.getBoundingClientRect().right,
    metrics: [...cards.querySelectorAll('.metric')].map(card => {
      const label = card.querySelector('.metric-label').getBoundingClientRect();
      const value = card.querySelector('.metric-value').getBoundingClientRect();
      return { left: card.getBoundingClientRect().left, right: card.getBoundingClientRect().right, labelBottom: label.bottom, valueTop: value.top };
    }),
  }));
  assert.equal(mobileStatisticBounds.documentWidth, 390, `mobile statistics must not cause horizontal overflow: ${JSON.stringify(mobileStatisticBounds)}`);
  assert.ok(mobileStatisticBounds.sidebarRight <= 0 && mobileStatisticBounds.cardsRight <= 390 && mobileStatisticBounds.metrics.every(metric => metric.left >= 0 && metric.right <= 390 && metric.valueTop > metric.labelBottom), `mobile statistic metrics must fit, clear the closed sidebar and stay vertically separated: ${JSON.stringify(mobileStatisticBounds)}`);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-statistics-mobile.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-survey-results]').click();
  await page.waitForURL(`${base}/survey/results?survey_id=${surveyId}`);
  await page.getByRole('heading', { name: 'Kết quả khảo sát' }).waitFor();
  await page.getByText('Người trả lời QA').waitFor();
  await page.locator('#screen').getByText('Chiều').waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-results.png'), fullPage: true });
  }
  await page.locator('[data-survey-results-list]').click();
  await page.waitForURL(`${base}/survey/results`);
  const resultRow = page.locator('#screen tr').filter({ hasText: 'Khảo sát QA' });
  await resultRow.getByRole('button', { name: 'Xem kết quả' }).click();
  await page.waitForURL(`${base}/survey/results?survey_id=${surveyId}`);

  await page.goto(`${base}/survey/create_survey`);
  const emptyForm = page.locator('#survey-create-form');
  await emptyForm.waitFor();
  await emptyForm.locator('[name=name]').fill('Khảo sát QA chưa có phản hồi');
  await emptyForm.getByRole('button', { name: 'Lưu khảo sát' }).click();
  await page.waitForURL(`${base}/survey`);
  await page.locator('.survey-builder-backdrop').waitFor();
  const emptySurveyId = await page.evaluate(async () => {
    const rows = (await (await fetch('/api/surveys')).json()).data;
    return rows.find(row => row.name === 'Khảo sát QA chưa có phản hồi')?.id;
  });
  assert.ok(emptySurveyId, 'the empty-state survey should persist before route checks');
  await page.locator('.survey-builder-backdrop .close-modal').click();
  await page.goto(`${base}/survey/statistics?survey_id=${emptySurveyId}`);
  await page.getByText('Chưa có phản hồi để thống kê.').waitFor();
  const emptyStatisticMetricLayout = await page.locator('.survey-statistics-cards .metric').evaluateAll(cards => cards.map(card => {
    const label = card.querySelector('.metric-label').getBoundingClientRect();
    const value = card.querySelector('.metric-value').getBoundingClientRect();
    return { display: getComputedStyle(card.querySelector('.metric-value')).display, labelBottom: label.bottom, valueTop: value.top };
  }));
  assert.ok(emptyStatisticMetricLayout.every(metric => metric.display === 'block' && metric.valueTop > metric.labelBottom), `empty survey metric labels and values should have clear vertical spacing: ${JSON.stringify(emptyStatisticMetricLayout)}`);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-statistics-empty.png'), fullPage: true });
  }
  await page.goto(`${base}/survey/results?survey_id=${emptySurveyId}`);
  await page.getByText('Chưa có phản hồi cho khảo sát này.').waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-results-empty.png'), fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('PASS survey create-to-builder, page/question CRUD, required validation, response persistence, row-level statistics/results, answer aggregation, empty states, mobile bounds; clean browser errors');
} finally {
  await browser?.close();
  server.kill('SIGINT');
  rmSync(dir, { recursive: true, force: true });
}

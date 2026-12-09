import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'center-edu-evaluation-session-'));
const password = 'evaluation-session-disposable-test';
const screenshots = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/daily-evaluation-session-20261209/screenshots');
mkdirSync(screenshots, { recursive: true });
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3')], {
  cwd: root, env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const base = `http://127.0.0.1:${port}`;
async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start: ${serverOutput}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const capture = async name => {
    await page.waitForFunction(() => !document.querySelector('#request-feedback') || document.querySelector('#request-feedback').hidden, null, { timeout: 6000 });
    await page.screenshot({ path: join(screenshots, name), fullPage: true });
  };

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const setup = await page.evaluate(async () => {
    const classes = (await window.CenterEdu.api('/api/classes')).data;
    const sessions = (await window.CenterEdu.api('/api/timetable')).data;
    const classroom = classes[0], session = sessions.find(row => row.class_id === classroom.id && row.status !== 'CANCELLED');
    await window.CenterEdu.api('/api/generated/screens', { method: 'POST', body: {
      route: '/setup/daily-evaluation', data: {
        name: 'QA Listening rubric', course_ids: [String(classroom.course_id)],
        criteria: JSON.stringify([{ name: 'Nghe', assessment_type: 'Nhập điểm', max_value: 40, status: 'Hoạt động' }]),
      },
    }});
    return { classroom, session };
  });
  assert.ok(setup.session, 'seeded class has a scheduled lesson');

  await page.evaluate(() => navigate('/training/daily-evaluation-v2'));
  const classFilter = page.locator('#evaluation-class-filter');
  await classFilter.waitFor();
  await classFilter.selectOption(String(setup.classroom.id));
  const sessionFilter = page.locator('#evaluation-session-filter');
  await page.waitForFunction(id => !!document.querySelector(`#evaluation-session-filter option[value="${id}"]`), setup.session.id);
  await sessionFilter.selectOption(String(setup.session.id));
  await page.getByText('Số HV đã đánh giá: 0/1').waitFor();
  await page.getByRole('heading', { name: 'English Foundation' }).waitFor();
  await capture('01-class-session-roster.png');

  await page.getByRole('button', { name: 'Đánh giá nhanh' }).click();
  const quick = page.getByRole('dialog', { name: /Đánh giá nhanh/ });
  await quick.waitFor();
  await quick.locator('.evaluation-score').fill('35');
  await quick.locator('.evaluation-note').fill('Nghe hiểu tốt.');
  await quick.locator('.evaluation-publish').check();
  await quick.locator('.evaluation-quick-comment').fill('Tích cực tham gia hoạt động.');
  await capture('02-quick-evaluation-modal.png');
  await quick.getByRole('button', { name: 'Lưu đánh giá' }).click();
  await page.waitForFunction(() => {
    const modal = document.querySelector('.evaluation-quick-modal');
    return !modal || !!modal.querySelector('.modal-error')?.textContent;
  });
  if (await quick.isVisible()) {
    const message = await quick.locator('.modal-error').innerText();
    assert.fail(`bulk save failed: ${message}`);
  }
  await quick.waitFor({ state: 'detached' });
  await page.getByText('Số HV đã đánh giá: 1/1').waitFor();
  await page.getByText('Số HV đã publish: 1/1').waitFor();
  await page.getByText('Tích cực tham gia hoạt động.').waitFor();
  const savedScore = await page.evaluate(async ({ classId, sessionId }) => (await window.CenterEdu.api(`/api/evaluations?class_id=${classId}&session_id=${sessionId}`)).data.roster[0].evaluation.score, { classId: setup.classroom.id, sessionId: setup.session.id });
  assert.equal(savedScore, 8.75);
  await capture('03-evaluated-and-published.png');

  await page.reload();
  await classFilter.waitFor();
  await classFilter.selectOption(String(setup.classroom.id));
  await page.waitForFunction(id => !!document.querySelector(`#evaluation-session-filter option[value="${id}"]`), setup.session.id);
  await sessionFilter.selectOption(String(setup.session.id));
  await page.getByText('Số HV đã publish: 1/1').waitFor();
  await capture('04-persisted-after-reload.png');
  await page.getByRole('button', { name: 'Đánh giá', exact: true }).waitFor();

  const teacherPage = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  teacherPage.setDefaultTimeout(10000);
  teacherPage.on('pageerror', error => errors.push(error.message));
  teacherPage.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await teacherPage.goto(base);
  await teacherPage.locator('[name=login]').fill('teacher');
  await teacherPage.locator('[name=password]').fill(password);
  await teacherPage.locator('button[type=submit]').click();
  await teacherPage.locator('#main-view:not([hidden])').waitFor();
  await teacherPage.evaluate(() => navigate('/training/daily-evaluation-v2'));
  await teacherPage.locator('#evaluation-class-filter').selectOption(String(setup.classroom.id));
  await teacherPage.waitForFunction(id => !!document.querySelector(`#evaluation-session-filter option[value="${id}"]`), setup.session.id);
  await teacherPage.locator('#evaluation-session-filter').selectOption(String(setup.session.id));
  await teacherPage.getByText('Số HV đã publish: 1/1').waitFor();
  await teacherPage.getByRole('button', { name: 'Xem', exact: true }).click();
  const detail = teacherPage.getByRole('dialog', { name: 'Đánh giá học viên' });
  await detail.waitFor();
  assert.equal(await detail.locator('.evaluation-score').isDisabled(), true, 'published evaluation is locked for a non-manager');
  assert.equal(await detail.locator('[name=note]').inputValue(), 'Nghe hiểu tốt.');
  await detail.getByText('Khi đã publish, chỉ Quản lý mới được phép chỉnh sửa bài đánh giá.').waitFor();
  await teacherPage.waitForFunction(() => !document.querySelector('#request-feedback') || document.querySelector('#request-feedback').hidden, null, { timeout: 6000 });
  await teacherPage.screenshot({ path: join(screenshots, '05-published-edit-lock.png'), fullPage: true });

  await teacherPage.setViewportSize({ width: 390, height: 844 });
  await detail.getByRole('button', { name: 'Đóng' }).click();
  for (let attempt = 0; attempt < 2; attempt++) {
    const sidebarRight = await teacherPage.locator('.sidebar').evaluate(el => el.getBoundingClientRect().right);
    if (sidebarRight <= 0) break;
    await teacherPage.locator('#sidebar-toggle').click();
    await teacherPage.waitForTimeout(220);
  }
  const sidebarRight = await teacherPage.locator('.sidebar').evaluate(el => el.getBoundingClientRect().right);
  assert.ok(sidebarRight <= 0, `mobile sidebar should be closed before capture; right=${sidebarRight}`);
  await teacherPage.waitForFunction(() => !document.querySelector('#request-feedback') || document.querySelector('#request-feedback').hidden, null, { timeout: 6000 });
  const mobileWidth = await teacherPage.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
  assert.ok(mobileWidth.page <= mobileWidth.viewport, `mobile page must not overflow horizontally: ${JSON.stringify(mobileWidth)}`);
  await teacherPage.screenshot({ path: join(screenshots, '06-mobile-session-screen.png'), fullPage: true });
  assert.deepEqual(errors, [], 'no browser errors during evaluation workflow');
  console.log(JSON.stringify({ result: 'PASS', steps: ['class/session selection', 'roster render', 'quick rubric scoring', 'publish', 'class comment', 'reload persistence', 'published edit lock', 'mobile render'], screenshots }, null, 2));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}

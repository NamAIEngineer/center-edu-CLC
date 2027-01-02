import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-class-pagination-'));
const password = 'class-pagination-disposable-test';
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const pageErrors = [];
const capture = async name => {
  if (!captureDir) return;
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  await page.evaluate(async () => {
    const finiteRunning = document.getAnimations({ subtree: true }).filter(animation => {
      const iterations = animation.effect?.getTiming().iterations;
      return animation.playState === 'running' && Number.isFinite(iterations);
    });
    await Promise.all(finiteRunning.map(animation => animation.finished.catch(() => {})));
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: true });
};
let page;

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try {
      if ((await fetch(base)).status === 200) { ready = true; break; }
    } catch { /* server is starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Server did not start: ${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const suffix = String(Date.now());
  const fixture = await page.evaluate(async suffix => {
    const branch = (await CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `QA-CLASS-PAGE-${suffix}`, name: 'QA class page branch',
    } })).data;
    const course = (await CenterEdu.api('/api/courses', { method: 'POST', body: {
      code: `QA-CLASS-PAGE-${suffix}`, name: 'QA pagination course', sessions_count: 12, fee_method: 'Theo khóa', daily_evaluation: 'Đánh giá chuẩn',
    } })).data;
    const classes = [];
    for (let index = 1; index <= 12; index += 1) {
      const code = `QA-PAGE-${suffix}-${String(index).padStart(2, '0')}`;
      const row = (await CenterEdu.api('/api/classes', { method: 'POST', body: {
        course_id: course.id, code, name: `QA class ${String(index).padStart(2, '0')}`,
        status: 'OPEN', sessions_count: 12, branch_id: branch.id,
      } })).data;
      classes.push({ id: row.id, code });
    }
    return { courseId: course.id, branchId: branch.id, classes };
  }, suffix);

  await page.evaluate(() => navigate('/training/class?study_status=all'));
  await page.locator('[data-training-observed-route="/training/class"] .training-observed-filters').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 10);
  const pageHeading = page.locator('#screen h1.class-list-heading');
  assert.equal(await pageHeading.innerText(), 'Lớp học', 'the route keeps an accessible page heading');
  assert.deepEqual(await pageHeading.evaluate(node => {
    const style = getComputedStyle(node);
    return { position: style.position, width: style.width, height: style.height, overflow: style.overflow, clip: style.clip };
  }), { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0px, 0px, 0px, 0px)' }, 'the heading is available to assistive technology without adding a visible title row');
  const headers = await page.locator('#screen table thead th').allTextContents();
  assert.deepEqual(headers, ['No.', 'Lớp học', 'Khóa học', 'Học viên (Đang học)', 'Thời gian', 'Lịch học', 'CM', 'Giáo viên', 'Đã học/Số buổi', 'Hành động']);
  const openProgress = await page.locator('#screen tbody tr[data-class-id] .class-progress-cell').first().innerText();
  assert.match(openProgress, /Đang học/, 'the progress column should include the active state like the demo');
  assert.match(openProgress, /0\/12/, 'the active state should remain alongside session progress');
  assert.match(await page.locator('.training-table-footer').innerText(), /Hiển thị 1 đến 10 của 12 bản ghi/);
  assert.equal(await page.locator('.training-pager button').count(), 4, 'two-page view has previous, page 1, page 2, and next');
  assert.equal(await page.locator('.training-pager').getAttribute('aria-label'), 'Phân trang');
  assert.equal(await page.locator('.training-pager button[aria-label="Trang 1"]').getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('.training-pager button[aria-label="Trang trước"]').isDisabled(), true);
  assert.equal(await page.locator('.training-pager button[aria-label="Trang sau"]').isDisabled(), false);
  await capture('class-list-page-1.png');

  await page.locator('.training-pager button[aria-label="Trang sau"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 2);
  assert.match(await page.locator('.training-table-footer').innerText(), /Hiển thị 11 đến 12 của 12 bản ghi/);
  assert.equal(await page.locator('.training-pager button.active').innerText(), '2');
  assert.equal(await page.locator('.training-pager button[aria-label="Trang 2"]').getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('.training-pager button[aria-label="Trang trước"]').isDisabled(), false);
  assert.equal(await page.locator('.training-pager button[aria-label="Trang sau"]').isDisabled(), true);
  await capture('class-list-page-2.png');

  const search = page.locator('#screen input[data-class-filter="q"]');
  await search.fill(fixture.classes[6].code);
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 1);
  assert.equal(await page.locator('#screen tbody tr[data-class-id]').innerText().then(text => text.includes(fixture.classes[6].code)), true);
  assert.match(await page.locator('.training-table-footer').innerText(), /Hiển thị 1 đến 1 của 1 bản ghi/);
  const classNameLink = page.locator('#screen tbody tr[data-class-id] .class-primary-name');
  assert.equal(await classNameLink.evaluate(node => node.tagName), 'A', 'the class name is an actionable link');
  assert.equal(await classNameLink.getAttribute('href'), `/training/class/detail/${fixture.classes[6].id}`);
  await capture('class-list-name-link.png');
  await classNameLink.click();
  await page.waitForURL(`**/training/class/detail/${fixture.classes[6].id}`);
  await page.locator('#class-detail-students').waitFor();
  await capture('class-detail-opened-from-name.png');
  await page.goBack();
  await page.waitForURL('**/training/class');
  await page.locator('#screen input[data-class-filter="q"]').fill(fixture.classes[6].code);
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 1);
  const detailButton = page.locator('#screen tbody tr[data-class-id] button[aria-label="Chi tiết lớp học"]');
  await detailButton.click();
  const detail = page.locator('.training-class-detail');
  await detail.waitFor();
  assert.match(await detail.innerText(), /QA class 07/);
  assert.match(await detail.innerText(), new RegExp(fixture.classes[6].code));
  const relatedRoutes = page.getByRole('navigation', { name: 'Các mục của khóa học' });
  assert.deepEqual(await relatedRoutes.locator('button').allTextContents(), ['Chương trình học', 'Giáo án', 'Bộ kỹ năng', 'Bài kiểm tra']);
  const routeChecks = [
    ['Chương trình học', 'curriculum/info'],
    ['Giáo án', 'curriculum/lecture'],
    ['Bộ kỹ năng', 'skill/info'],
    ['Bài kiểm tra', 'assignment/info'],
  ];
  for (const [label, section] of routeChecks) {
    await relatedRoutes.getByRole('button', { name: label }).click();
    await page.waitForURL(`**/training/course/${section}/${fixture.courseId}`);
    await page.locator('.course-drilldown').waitFor();
    await page.waitForFunction(() => document.querySelector('.course-drilldown h1')?.textContent === 'QA pagination course');
    assert.equal(await page.locator('.course-drilldown h1').innerText(), 'QA pagination course');
    await page.goBack();
    await page.waitForURL('**/training/class');
    await page.locator('.training-class-detail').waitFor();
  }
  await capture('class-list-search-detail.png');

  await page.evaluate(id => navigate(`/training/class/detail/${id}`), fixture.classes[6].id);
  await page.waitForURL(`**/training/class/detail/${fixture.classes[6].id}`);
  const detailScreenLinks = page.getByRole('navigation', { name: 'Các mục của khóa học' });
  assert.deepEqual(await detailScreenLinks.locator('button').allTextContents(), ['Chương trình học', 'Giáo án', 'Bộ kỹ năng', 'Bài kiểm tra']);
  await capture('class-detail-screen-course-actions.png');
  await page.getByRole('button', { name: 'Bài kiểm tra' }).click();
  await page.waitForURL(`**/training/course/assignment/info/${fixture.courseId}`);
  await page.locator('.course-drilldown').waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(id => navigate(`/training/class/detail/${id}`), fixture.classes[6].id);
  await page.waitForURL(`**/training/class/detail/${fixture.classes[6].id}`);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobileOverflow <= 1, `class detail should fit a 390 px viewport (overflow ${mobileOverflow}px)`);
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 1);
  const mobileSidebar = await page.evaluate(() => {
    const sidebar = document.querySelector('#sidebar');
    const rect = sidebar.getBoundingClientRect();
    return { x: rect.x, width: rect.width, classes: sidebar.className, mobile: matchMedia('(max-width: 900px)').matches };
  });
  assert.ok(mobileSidebar.x + mobileSidebar.width <= 1, `collapsed mobile sidebar should start offscreen (${JSON.stringify(mobileSidebar)})`);
  assert.equal(await page.locator('#sidebar-toggle').getAttribute('aria-expanded'), 'false');
  await page.locator('#sidebar-toggle').click();
  await page.waitForFunction(() => Math.abs(document.querySelector('#sidebar').getBoundingClientRect().left) <= 1);
  assert.ok(Math.abs((await page.locator('#sidebar').boundingBox()).x) <= 1, 'menu button opens the mobile sidebar');
  assert.equal(await page.locator('#sidebar-toggle').getAttribute('aria-expanded'), 'true');
  await page.locator('#sidebar-toggle').click();
  await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().right <= 1);
  assert.equal(await page.locator('#sidebar-toggle').getAttribute('aria-expanded'), 'false');
  assert.ok((await page.locator('#sidebar').boundingBox()).x + (await page.locator('#sidebar').boundingBox()).width <= 1, 'menu button closes the mobile sidebar');
  const assertActionLayout = async width => {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('.class-detail-screen > .class-detail-lifecycle-actions, .class-detail-screen > .class-course-actions')];
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        groups: groups.map(group => ({
          role: group.getAttribute('role'),
          label: group.getAttribute('aria-label'),
          columns: getComputedStyle(group).gridTemplateColumns.split(' ').length,
          buttons: [...group.querySelectorAll('button')].map(button => ({ text: button.textContent.trim(), height: button.getBoundingClientRect().height })),
        })),
      };
    });
    assert.equal(layout.viewportWidth, width, JSON.stringify(layout));
    assert.ok(layout.documentWidth <= width + 1, JSON.stringify(layout));
    assert.equal(layout.groups.length, 2, JSON.stringify(layout));
    assert.equal(layout.groups[0].role, 'group');
    assert.equal(layout.groups[0].label, 'Thao tác lớp học');
    for (const group of layout.groups) {
      assert.equal(group.columns, 2, JSON.stringify(group));
      assert.ok(group.buttons.every(button => button.height >= 44), JSON.stringify(group));
    }
  };
  assert.equal(await page.getByRole('navigation', { name: 'Các mục của khóa học' }).getByRole('button').count(), 4);
  for (const width of [360, 390, 430, 640, 768, 800]) {
    await assertActionLayout(width);
    if (width === 390) await capture('class-detail-screen-course-actions-mobile.png');
    if (width === 768) await capture('class-detail-screen-course-actions-tablet.png');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('navigation', { name: 'Các mục của khóa học' }).getByRole('button', { name: 'Bài kiểm tra' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(`**/training/course/assignment/info/${fixture.courseId}`);
  await page.locator('.course-drilldown').waitFor();

  await page.evaluate(() => navigate('/training/class?study_status=all'));
  await page.locator('[data-training-observed-route="/training/class"] .training-observed-filters').waitFor();
  const mobileListOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobileListOverflow <= 1, `class list should fit a 390 px viewport (overflow ${mobileListOverflow}px)`);
  const mobileClassTable = page.locator('#screen .table-wrap[aria-label="Bảng danh sách lớp"]');
  assert.equal(await mobileClassTable.getAttribute('tabindex'), '0', 'the horizontally scrollable class table should be keyboard reachable');
  assert.equal(await mobileClassTable.getAttribute('aria-describedby'), 'class-list-scroll-help', 'the table region should expose its scroll instructions to assistive technology');
  assert.ok(await mobileClassTable.evaluate(node => node.scrollWidth > node.clientWidth), 'the class columns should scroll inside the table wrapper instead of widening the page');
  assert.equal(await page.locator('#screen .class-list-scroll-hint').isVisible(), true, 'mobile users should see how to reach hidden columns');
  await mobileClassTable.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await mobileClassTable.evaluate(node => node.scrollLeft > 0), 'the focused class table should scroll horizontally with the keyboard');
  await page.keyboard.press('End');
  assert.ok(await mobileClassTable.evaluate(node => node.scrollLeft === node.scrollWidth - node.clientWidth), 'End should reveal the last columns');
  await page.keyboard.press('Home');
  assert.equal(await mobileClassTable.evaluate(node => node.scrollLeft), 0, 'Home should return to the first columns');
  await mobileClassTable.evaluate(node => { node.scrollLeft = 0; node.blur(); });
  await capture('class-list-mobile.png');
  await page.setViewportSize({ width: 768, height: 1024 });
  assert.equal(await page.locator('#screen .class-list-scroll-hint').isVisible(), true, 'tablet users should also be told how to reach hidden class columns');
  assert.ok(await page.locator('#screen .table-wrap[aria-label="Bảng danh sách lớp"]').evaluate(node => node.scrollWidth > node.clientWidth), 'the class table should remain locally scrollable at tablet width');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 768, 'tablet class list should not widen the page');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#screen input[data-class-filter="q"]').waitFor();
  await page.locator('#screen input[data-class-filter="q"]').fill('QA-NO-SUCH-CLASS');
  await page.getByText('Không tìm thấy dữ liệu', { exact: true }).waitFor();
  assert.equal(await page.locator('.training-table-footer').count(), 0, 'empty search results should not show stale pagination');
  await capture('class-list-no-match.png');

  await page.locator('#screen input[data-class-filter="q"]').fill('');
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 10);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-class-id]').length === 10);
  assert.match(await page.locator('.training-table-footer').innerText(), /Hiển thị 1 đến 10 của 12 bản ghi/);
  const saved = await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data.length);
  assert.equal(saved, 12, 'class rows remain available after reloading the list');
  const planned = await page.evaluate(async ({ suffix, courseId, branchId }) => (await CenterEdu.api('/api/classes', { method: 'POST', body: {
    course_id: courseId, code: `QA-PAGE-${suffix}-PLANNED`, name: 'QA planned class', status: 'PLANNED', sessions_count: 12, branch_id: branchId,
  } })).data, { suffix, courseId: fixture.courseId, branchId: fixture.branchId });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/training/class?study_status=all`);
  await page.locator('[data-training-observed-route="/training/class"]').waitFor();
  const plannedRow = page.locator(`#screen tbody tr[data-class-id="${planned.id}"]`);
  await plannedRow.waitFor();
  const studyStatusFilter = page.locator('#screen button.class-filter-multiselect[aria-label="Trạng thái học"]');
  assert.match(await studyStatusFilter.innerText(), /Tất cả/, 'the all-states URL should not display an active-only filter chip');
  const plannedProgress = await plannedRow.locator('.class-progress-cell').innerText();
  assert.match(plannedProgress, /Chưa học/, 'the all-states list should render planned status like the demo');
  assert.match(plannedProgress, /0\/12/, 'the planned state should remain alongside session progress');
  await capture('class-list-status-progress.png');

  await page.goto(`${base}/training/class`);
  await page.locator('[data-training-observed-route="/training/class"] .training-observed-filters').waitFor();
  const statusTrigger = page.locator('#screen button.class-filter-multiselect[aria-label="Trạng thái học"]');
  await statusTrigger.click();
  const statusDialog = page.getByRole('dialog', { name: 'Trạng thái học' });
  await statusDialog.waitFor();
  await statusDialog.locator('label').filter({ hasText: 'Chưa học' }).locator('input').check();
  await statusDialog.waitFor({ state: 'hidden' });
  assert.equal(await statusTrigger.getAttribute('aria-expanded'), 'false', 'the demo closes the status menu after a selection');
  assert.equal(await statusTrigger.evaluate(element => document.activeElement === element), true, 'focus returns to the status trigger after a selection');
  await statusTrigger.click();
  await statusDialog.waitFor({ state: 'visible' });
  await statusDialog.locator('label').filter({ hasText: 'Đang học' }).locator('input').uncheck();
  await statusDialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(id => {
    const rows = [...document.querySelectorAll('#screen tbody tr[data-class-id]')];
    return rows.length === 1 && rows[0].dataset.classId === String(id);
  }, planned.id);
  assert.match(await statusTrigger.innerText(), /Chưa học/, 'the multi-status filter keeps the planned status selected');
  await capture('class-list-multi-status-filter.png');

  assert.deepEqual(pageErrors, []);
  console.log('PASS class list/detail: demo columns and status/progress, pagination, search, empty state, reload, and all four course actions open their persisted course routes');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}

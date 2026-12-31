import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR ? resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) : null;
if (captureDir) mkdirSync(captureDir, { recursive: true });
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 960 }, locale: 'vi-VN' });
page.setDefaultTimeout(10000);
const capture = async name => {
  if (!captureDir) return;
  await page.waitForFunction(() => {
    const screen = document.querySelector('#screen');
    return screen && !screen.classList.contains('route-content-enter') && Number.parseFloat(getComputedStyle(screen).opacity) >= 0.99;
  });
  await page.evaluate(() => Promise.all(document.getAnimations({ subtree: true }).filter(animation => animation.animationName?.startsWith('easyup-')).map(animation => animation.finished.catch(() => undefined))));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: join(captureDir, name), fullPage: true });
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const suffix = String(Date.now());
  const teacherName = `AUDIT Teacher ${suffix}`;
  await page.evaluate(async ({ suffix, teacherName }) => {
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `AUDIT-BR-${suffix}`, name: 'Audit branch' } })).data;
    const teacher = (await api('/api/teachers', { method: 'POST', body: {
      full_name: teacherName, username: `audit_teacher_${suffix}`, email: `audit_${suffix}@example.test`, password: 'TemporaryTeacher_1129#', branch_id: branch.id,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: { code: `AUDIT-COURSE-${suffix}`, name: 'Audit course', daily_evaluation: 'Đánh giá QA' } })).data;
    const klass = (await api('/api/classes', { method: 'POST', body: { course_id: course.id, code: `AUDIT-CLASS-${suffix}`, teacher_id: teacher.id, status: 'OPEN', branch_id: branch.id } })).data;
    await api('/api/timetable', { method: 'POST', body: { class_id: klass.id, session_date: '2026-11-28', start_time: '09:00', end_time: '10:00', room: `Audit room ${suffix}` } });
  }, { suffix, teacherName });

  await page.goto(`${base}/training/timetable`);
  const teacherButton = page.getByRole('button', { name: 'TKB GV' });
  await teacherButton.waitFor();
  assert.equal(await teacherButton.isDisabled(), false);
  await teacherButton.click();
  const timetableScreen = page.locator('#screen.training-teacher-timetable-screen');
  await timetableScreen.waitFor({ state: 'visible' });
  await timetableScreen.getByRole('heading', { name: 'Thời khóa biểu giáo viên' }).waitFor();
  await timetableScreen.locator('select[aria-label="Giáo viên"]').waitFor();
  await timetableScreen.getByText('Tổng số buổi: 0').waitFor();
  await timetableScreen.locator('select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await timetableScreen.getByText('Tổng số buổi: 1').waitFor();
  assert.equal(await page.locator('#screen table thead th').count(), 8);
  assert.equal(await timetableScreen.locator('.training-teacher-timetable-scroll-hint').isVisible(), false, 'the mobile scroll hint should stay out of the desktop layout');
  await page.getByText('Audit room').waitFor();
  await capture('02-teacher-week-session.png');
  await timetableScreen.locator('select[aria-label="Giáo viên"]').selectOption('');
  await timetableScreen.getByText('Tổng số buổi: 0').waitFor();
  assert.equal(await page.locator('#screen table').count(), 0);
  await capture('01-teacher-week-empty.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const mobileTimetable = page.locator('#screen.training-teacher-timetable-screen');
  await mobileTimetable.waitFor({ state: 'visible' });
  await mobileTimetable.getByRole('heading', { name: 'Thời khóa biểu giáo viên' }).waitFor();
  await mobileTimetable.locator('select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await mobileTimetable.getByText('Tổng số buổi: 1').waitFor();
  assert.equal(await page.locator('#sidebar-toggle').getAttribute('aria-expanded'), 'false');
  const mobileLayout = await page.evaluate(() => {
    const region = document.querySelector('#screen.training-teacher-timetable-screen .table-wrap');
    const hint = document.querySelector('.training-teacher-timetable-scroll-hint');
    const hintStyle = hint && getComputedStyle(hint);
    return {
      mobileWidth: document.documentElement.scrollWidth,
      tableOverflow: region.scrollWidth - region.clientWidth,
      role: region.getAttribute('role'),
      label: region.getAttribute('aria-label'),
      describedBy: region.getAttribute('aria-describedby'),
      tabIndex: region.tabIndex,
      hintVisible: Boolean(hint && hintStyle.display !== 'none' && hintStyle.visibility !== 'hidden'),
      hintText: hint?.innerText || '',
      firstVisibleDays: [...region.querySelectorAll('thead th')].filter(cell => {
        const bounds = cell.getBoundingClientRect(); const container = region.getBoundingClientRect();
        return bounds.right > container.left && bounds.left < container.right;
      }).map(cell => cell.innerText.trim()).filter(Boolean),
    };
  });
  const mobileWidth = mobileLayout.mobileWidth;
  assert.ok(mobileWidth <= 390, `teacher timetable overflows mobile viewport by ${mobileWidth - 390}px`);
  assert.ok(mobileLayout.tableOverflow > 0, 'the weekly timetable should scroll inside its own region on mobile');
  assert.equal(mobileLayout.role, 'region', 'screen readers should identify the weekly timetable scroll region');
  assert.equal(mobileLayout.tabIndex, 0, 'keyboard users should be able to focus the weekly timetable');
  assert.match(mobileLayout.label, /cuộn ngang để xem đầy đủ các ngày/);
  assert.equal(mobileLayout.describedBy, 'training-teacher-timetable-scroll-help');
  assert.equal(mobileLayout.hintVisible, true, 'mobile users need a visible hint for the horizontally scrollable timetable');
  assert.match(mobileLayout.hintText, /Vuốt ngang.*phím.*xem các ngày còn lại/);
  assert.ok(mobileLayout.firstVisibleDays.some(day => day.startsWith('Thứ 2')));
  await capture('03-teacher-week-mobile.png');
  const mobileRegion = mobileTimetable.locator('.table-wrap');
  await mobileRegion.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await mobileRegion.evaluate(node => node.scrollLeft > 0), 'the focused timetable should scroll horizontally by keyboard');
  await capture('04-teacher-week-mobile-keyboard.png');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await mobileRegion.evaluate(node => node.scrollLeft), 0, 'the focused timetable should scroll back to its first columns by keyboard');
  await page.keyboard.press('End');
  const weekendVisible = await mobileRegion.locator('thead th').filter({ hasText: 'Chủ nhật' }).evaluate(cell => {
    const bounds = cell.getBoundingClientRect(); const container = cell.closest('.table-wrap').getBoundingClientRect();
    return bounds.right > container.left && bounds.left < container.right;
  });
  assert.equal(weekendVisible, true, 'the last weekday should remain reachable inside the mobile timetable region');
  await capture('05-teacher-week-mobile-weekend.png');
  await page.keyboard.press('Home');
  assert.equal(await mobileRegion.evaluate(node => node.scrollLeft), 0, 'Home should return to the first days in the timetable');
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.reload();
  await page.locator('#screen.training-teacher-timetable-screen').waitFor({ state: 'visible' });
  await page.locator('#screen select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await page.locator('#screen.training-teacher-timetable-screen').getByText('Tổng số buổi: 1').waitFor();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'timetable-teacher.csv');
  await page.reload();
  await page.locator('#screen.training-teacher-timetable-screen').getByText('Tổng số buổi: 0').waitFor();
  assert.equal(await page.locator('#screen select[aria-label="Giáo viên"] option', { hasText: teacherName }).count(), 1);
  await page.locator('#screen select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await page.locator('#screen.training-teacher-timetable-screen').getByText('Tổng số buổi: 1').waitFor();
  assert.equal(await page.locator('#screen table thead th').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(74, 158, 214)');
  await capture('04-teacher-week-reloaded.png');
  await page.evaluate(() => navigate('/center/teacher'));
  assert.equal(await page.locator('#screen').evaluate(el => el.classList.contains('training-teacher-timetable-screen')), false);
  console.log(JSON.stringify({ status: 'PASS', flow: 'teacher timetable link, session persistence, week grid, CSV, reload, mobile scroll hint and keyboard access', mobileWidth, mobileTableOverflow: mobileLayout.tableOverflow, mobileHint: mobileLayout.hintText, weekendReachable: weekendVisible, screenshots: captureDir }));
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const screenshots = {
  createList: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATE_LIST,
  createForm: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATE_FORM,
  createdList: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATED_LIST,
  editForm: process.env.CENTER_EDU_TEST_SCREENSHOT_EDIT_FORM,
  emptyPlans: process.env.CENTER_EDU_TEST_SCREENSHOT_EMPTY_PLANS,
  desktop: process.env.CENTER_EDU_TEST_SCREENSHOT,
  mobile: process.env.CENTER_EDU_TEST_SCREENSHOT_MOBILE,
};
if (!base || !password || Object.values(screenshots).some(value => !value) || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Use a disposable local database and provide screenshot paths');
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const capture = async (path) => {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.screenshot({ path, fullPage: true });
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  assert.equal(await page.evaluate(() => CenterEduHtml.sanitize('<img src=x onerror="alert(1)"><script>alert(2)</script><b>safe</b>')), '<b>safe</b>');
  await page.evaluate(() => navigate('/training/course'));
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  await page.waitForURL('**/training/course/create');

  const courseName = `QA-LECTURE-PLAN-${Date.now()}`;
  await page.locator('.course-wizard-panel [name=name]').fill(courseName);
  await page.getByRole('button', { name: 'Lưu và tiếp tục' }).click();
  await page.waitForURL(/course_id=\d+&step=1/);
  const createdCourseId = new URL(page.url()).searchParams.get('course_id');
  await page.goto(`${base}/training/course/curriculum/lecture/${createdCourseId}`);
  const emptyPlansExcel = page.locator('.course-lecture-plan-controls button').filter({ hasText: 'Excel' });
  await emptyPlansExcel.waitFor();
  assert.equal(await emptyPlansExcel.isDisabled(), true, 'Excel export must not be actionable before lesson sessions exist');
  await capture(screenshots.emptyPlans);
  await page.goto(`${base}/training/course/create?course_id=${createdCourseId}&step=1`);
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.getByRole('button', { name: 'Thêm bài học' }).click();
  await page.locator('.course-wizard-modal [name=session_number]').fill('1');
  await page.locator('.course-wizard-modal [name=title]').fill('Demo lesson');
  await page.locator('.course-wizard-modal [name=content]').fill('Lesson topics');
  await page.locator('.course-wizard-modal button[type=submit]').click();
  await page.locator('.course-wizard-panel tbody tr').filter({ hasText: 'Demo lesson' }).waitFor();
  await page.locator('.course-wizard-panel input[type=file]').setInputFiles({
    name: 'syllabus.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nsyllabus attachment'),
  });
  await page.locator('.course-wizard-panel .course-wizard-toolbar span').filter({ hasText: 'syllabus.pdf' }).waitFor();

  await page.evaluate(() => navigate('/training/course'));
  await page.waitForURL('**/training/course');
  await page.locator('.course-open-page').filter({ hasText: courseName }).click();
  await page.waitForURL(/\/training\/course\/curriculum\/info\/\d+$/);
  await page.getByRole('button', { name: 'Giáo án', exact: true }).waitFor({ state: 'visible' });
  const courseId = new URL(page.url()).pathname.split('/').at(-1);
  const courseTabs = ['Chương trình học', 'Bộ kỹ năng', 'Bài kiểm tra', 'Danh sách lớp'];
  assert.deepEqual(await page.locator('.course-drilldown-tabs button').allTextContents(), courseTabs);
  assert.equal(await page.locator('.course-drilldown-tabs button[aria-current="page"]').innerText(), 'Chương trình học');
  for (const [label, suffix] of [
    ['Chương trình học', 'curriculum/info'], ['Bộ kỹ năng', 'skill/info'],
    ['Bài kiểm tra', 'assignment/info'], ['Danh sách lớp', 'classes'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForURL(`**/training/course/${suffix}/${courseId}`);
    await page.locator('.course-drilldown-panel').locator('h2, .course-drilldown-summary, .course-wizard-empty').first().waitFor();
  }
  await page.getByRole('button', { name: 'Chương trình học', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/info/${courseId}`);
  await page.getByRole('button', { name: 'Giáo án', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  await page.locator('.course-lecture-plan-panel tbody tr').first().waitFor();
  assert.equal(await page.locator('.course-lecture-plan-panel tbody tr').first().locator('td').first().innerText(), '1');
  assert.equal((await page.locator('#breadcrumb').innerText()).replace(/\s+/g, ' ').trim(), `Trang chủ - Danh sách khóa học - ${courseName} - Chương trình học - Giáo án`);
  assert.deepEqual(await page.locator('.course-lecture-plan-panel thead th').allTextContents(), [
    'No.', 'Tên bài giảng', 'Nội dung', 'Bài tập', 'Trang/thiết bị', 'File bài giảng', 'Hành động',
  ]);
  assert.equal(await page.locator('.course-lecture-plan-controls input[type=search]').evaluate(node => node === node.parentElement.firstElementChild), true);
  await page.getByRole('button', { name: 'Tài liệu', exact: true }).waitFor({ state: 'visible' });
  await capture(screenshots.createList);

  const [syllabusDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Tài liệu', exact: true }).click(),
  ]);
  assert.equal(syllabusDownload.suggestedFilename(), 'syllabus.pdf');

  await page.getByRole('button', { name: 'Thêm giáo án', exact: true }).click();
  const planDialog = page.locator('.course-lecture-plan-modal');
  await planDialog.waitFor();
  await capture(screenshots.createForm);
  await planDialog.locator('[name=session_number]').selectOption('1');
  await planDialog.locator('[name=title]').fill('Demo lecture plan');
  const contentEditor = planDialog.locator('[data-rich-text=content]');
  await contentEditor.fill('Explain and practice');
  await contentEditor.selectText();
  await planDialog.locator('[data-field=content]').getByRole('button', { name: 'Đậm' }).click();
  await planDialog.locator('[data-rich-text=homework]').fill('Workbook page 8');
  await planDialog.locator('[name=equipment]').fill('Whiteboard');
  await planDialog.locator('input[type=file]').setInputFiles({
    name: 'lesson.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nlesson attachment'),
  });
  await planDialog.getByRole('button', { name: 'Lưu giáo án' }).click();
  let lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan' });
  await lessonPlanRow.waitFor();
  assert.match(await lessonPlanRow.innerText(), /Workbook page 8/);
  assert.match(await lessonPlanRow.locator('td').nth(2).innerHTML(), /<(?:strong|b)>/);
  await capture(screenshots.createdList);

  await lessonPlanRow.getByRole('button', { name: 'Sửa' }).click();
  await planDialog.waitFor();
  await capture(screenshots.editForm);
  await planDialog.locator('[name=title]').fill('Demo lecture plan edited');
  const editContentEditor = planDialog.locator('[data-rich-text=content]');
  await editContentEditor.fill('Edited lesson steps <review> & support');
  await editContentEditor.selectText();
  await planDialog.locator('[data-field=content]').getByRole('button', { name: 'Nghiêng' }).click();
  await planDialog.getByRole('button', { name: 'Lưu giáo án' }).click();
  lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' });
  await lessonPlanRow.waitFor();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    lessonPlanRow.getByRole('button', { name: 'Tải tệp' }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'lesson.pdf');
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' });
  await lessonPlanRow.waitFor();
  assert.match(await lessonPlanRow.innerText(), /Edited lesson steps/);
  assert.match(await lessonPlanRow.innerText(), /Workbook page 8/);
  assert.match(await lessonPlanRow.locator('td').nth(2).innerHTML(), /<(?:em|i)>/);
  await capture(screenshots.desktop);

  const [excelDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Excel', exact: true }).click(),
  ]);
  assert.equal(excelDownload.suggestedFilename(), 'Danh sách giáo án (Khoá học).xls');
  const workbookStream = await excelDownload.createReadStream();
  const workbookChunks = [];
  for await (const chunk of workbookStream) workbookChunks.push(chunk);
  const workbookHtml = Buffer.concat(workbookChunks).toString('utf8');
  assert.ok(workbookHtml.startsWith('\ufeff'));
  assert.match(workbookHtml, /urn:schemas-microsoft-com:office:excel/);
  assert.match(workbookHtml, /<th>Trang, thiết bị<\/th><th>File bài giảng<\/th><th>Hành động<\/th>/);
  assert.match(workbookHtml, /Edited lesson steps/);
  assert.match(workbookHtml, /&lt;review&gt; &amp; support/);
  assert.match(workbookHtml, /Workbook page 8/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await capture(screenshots.mobile);
  const planTableWrap = page.locator('.course-lecture-plan-scroll');
  assert.ok(await planTableWrap.evaluate(node => node.scrollWidth > node.clientWidth), 'mobile plan table should be horizontally scrollable');

  page.once('dialog', dialog => dialog.accept());
  await lessonPlanRow.getByRole('button', { name: 'Xóa' }).click();
  await page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.course-lecture-plan-panel tbody tr').count(), 1, 'lesson row remains after plan deletion');
  console.log('PASS dedicated course tabs and lesson-plan list/create/edit/reload/download/delete; screenshots saved');
} finally {
  await context.close();
  await browser.close();
}

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const screenshots = {
  createList: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATE_LIST,
  createForm: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATE_FORM,
  createdList: process.env.CENTER_EDU_TEST_SCREENSHOT_CREATED_LIST,
  editForm: process.env.CENTER_EDU_TEST_SCREENSHOT_EDIT_FORM,
  inlineImage: process.env.CENTER_EDU_TEST_SCREENSHOT_INLINE_IMAGE,
  emptyPlans: process.env.CENTER_EDU_TEST_SCREENSHOT_EMPTY_PLANS,
  desktop: process.env.CENTER_EDU_TEST_SCREENSHOT,
  mobile: process.env.CENTER_EDU_TEST_SCREENSHOT_MOBILE,
  mobileEdit: process.env.CENTER_EDU_TEST_SCREENSHOT_EDIT_MOBILE,
};
if (!base || !password || Object.values(screenshots).some(value => !value) || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Use a disposable local database and provide screenshot paths');
}

const browser = await chromium.launch({ headless: true });
const inlineImageFixture = await readFile(new URL('../../static/images/reference-logo.png', import.meta.url));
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
  const imageFixtureData = `data:image/png;base64,${inlineImageFixture.toString('base64')}`;
  const safeInlineHtml = await page.evaluate(source => CenterEduHtml.sanitize(`<img src="${source}" alt="Test &amp; diagram" onerror="alert(1)">`, { allowInlineImages: true }), imageFixtureData);
  assert.match(safeInlineHtml, /^<img src="data:image\/png;base64,/);
  assert.match(safeInlineHtml, /alt="Test &amp; diagram" loading="lazy" referrerpolicy="no-referrer">$/);
  assert.doesNotMatch(await page.evaluate(source => CenterEduHtml.sanitize(`<img src="${source}" alt="blocked">`, { allowInlineImages: true }), 'https://example.test/image.png'), /<img/);
  assert.doesNotMatch(await page.evaluate(() => CenterEduHtml.sanitize('<img src="data:image/svg+xml;base64,PHN2Zy8+" alt="blocked">', { allowInlineImages: true })), /<img/);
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
  const courseId = new URL(page.url()).pathname.split('/').at(-1);
  const courseTabs = ['Chương trình học', 'Bộ kỹ năng', 'Bài kiểm tra', 'Danh sách lớp'];
  await page.goto(`${base}/training/course/detail/${courseId}`);
  await page.locator('.course-drilldown-tabs').waitFor();
  assert.deepEqual(await page.locator('.course-drilldown-tabs button').allTextContents(), courseTabs);
  for (const [label, suffix] of [
    ['Bộ kỹ năng', 'skill/info'],
    ['Bài kiểm tra', 'assignment/info'], ['Danh sách lớp', 'classes'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForURL(`**/training/course/${suffix}/${courseId}`);
    await page.locator('.course-drilldown-panel').locator('h2, .course-drilldown-summary, .course-wizard-empty').first().waitFor();
    assert.deepEqual(await page.locator('.course-drilldown-tabs button').allTextContents(), courseTabs);
    await page.goto(`${base}/training/course/detail/${courseId}`);
    await page.locator('.course-drilldown-tabs').waitFor();
  }
  await page.getByRole('button', { name: 'Chương trình học', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/info/${courseId}`);
  await page.getByRole('button', { name: 'Bài giảng', exact: true }).waitFor();
  assert.deepEqual(await page.locator('.course-drilldown-tabs button').allTextContents(), ['Chương trình học', 'Bài giảng']);
  assert.equal(await page.locator('.course-drilldown-header .course-drilldown-tabs').count(), 1, 'curriculum tabs should share the course header like the demo');
  assert.equal(await page.locator('.course-drilldown-tabs button[aria-current="page"]').innerText(), 'Chương trình học');
  await page.getByRole('button', { name: 'Bài giảng', exact: true }).click();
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
  await page.waitForURL(`**/training/course/curriculum/edit-lecture/${courseId}/0`);
  const planEditor = page.locator('.course-lecture-plan-form');
  await planEditor.waitFor();
  assert.equal(await page.locator('.modal-backdrop').count(), 0, 'lesson editing must use its own route, not a modal');
  assert.equal((await page.locator('#breadcrumb').innerText()).replace(/\s+/g, ' ').trim(), `Trang chủ - Danh sách khóa học - ${courseName} - Chương trình học - Giáo án - Thêm bài giảng`);
  await capture(screenshots.createForm);
  await planEditor.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  await page.getByRole('button', { name: 'Thêm giáo án', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/edit-lecture/${courseId}/0`);
  await planEditor.waitFor();
  await planEditor.locator('[name=session_number]').selectOption('1');
  await planEditor.locator('[name=title]').fill('Demo lecture plan');
  const contentEditor = planEditor.locator('[data-rich-text=content]');
  await contentEditor.fill('Explain and practice');
  await contentEditor.selectText();
  const contentField = planEditor.locator('[data-field=content]');
  await contentField.getByRole('button', { name: 'Đậm' }).click();
  await contentEditor.selectText();
  await contentField.getByRole('button', { name: 'Liên kết', exact: true }).click();
  const linkPanel = contentField.locator('.course-rich-popover[aria-label="Chèn liên kết"]');
  await linkPanel.waitFor({ state: 'visible' });
  await linkPanel.locator('input[type=url]').fill('javascript:alert(1)');
  await linkPanel.getByRole('button', { name: 'Chèn liên kết' }).click();
  await linkPanel.getByText('Liên kết phải bắt đầu bằng http:// hoặc https://.').waitFor();
  await linkPanel.locator('input[type=url]').fill('https://example.com/lesson');
  await linkPanel.getByRole('button', { name: 'Chèn liên kết' }).click();
  assert.match(await contentEditor.innerHTML(), /<a href="https:\/\/example\.com\/lesson"/);
  assert.equal(await contentEditor.locator('a').textContent(), 'Explain and practice');
  await contentEditor.press('ArrowRight');
  await contentField.getByRole('button', { name: 'Bảng' }).click();
  const tablePanel = contentField.locator('.course-rich-popover[aria-label="Chèn bảng"]');
  await tablePanel.waitFor({ state: 'visible' });
  await tablePanel.locator('input[type=number]').nth(0).fill('11');
  await tablePanel.getByRole('button', { name: 'Chèn bảng' }).click();
  await tablePanel.getByText('Chọn từ 1 đến 10 hàng và cột.').waitFor();
  await tablePanel.locator('input[type=number]').nth(0).fill('2');
  await tablePanel.getByRole('button', { name: 'Chèn bảng' }).click();
  await contentField.getByRole('button', { name: 'Ký tự' }).click();
  await contentField.getByRole('button', { name: 'Chèn ký tự ✓' }).click();
  await contentField.getByRole('button', { name: 'Đường kẻ' }).click();
  await contentField.getByRole('button', { name: 'Toàn màn hình' }).click();
  assert.equal(await contentField.evaluate(node => node.classList.contains('is-expanded')), true);
  await contentField.getByRole('button', { name: 'Thu nhỏ' }).click();
  await contentEditor.evaluate(editor => {
    const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false);
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); editor.focus();
  });
  await contentField.locator('.course-rich-toolbar').getByRole('button', { name: 'Chèn ảnh' }).click();
  const imagePanel = contentField.locator('.course-rich-popover[aria-label="Chèn ảnh"]');
  await imagePanel.waitFor({ state: 'visible' });
  await imagePanel.locator('input[type=file]').setInputFiles({ name: 'course-diagram.png', mimeType: 'image/png', buffer: inlineImageFixture });
  await imagePanel.getByLabel('Mô tả ảnh').fill('Sơ đồ khóa học');
  await capture(screenshots.inlineImage);
  await imagePanel.getByRole('button', { name: 'Chèn ảnh' }).click();
  const insertedImage = contentEditor.locator('img[alt="Sơ đồ khóa học"]');
  await insertedImage.waitFor();
  await insertedImage.evaluate(image => new Promise((resolve, reject) => {
    if (image.complete && image.naturalWidth > 0) return resolve();
    image.addEventListener('load', resolve, { once: true }); image.addEventListener('error', reject, { once: true });
  }));
  assert.match(await insertedImage.getAttribute('src'), /^data:image\/png;base64,/);
  const homeworkEditor = planEditor.locator('[data-rich-text=homework]');
  await homeworkEditor.fill('cross out\nH2O\nE=mc2\nItalic and underline\nnumbered item\nbulleted item\nremove link\nWorkbook page 8');
  const homeworkField = planEditor.locator('[data-field=homework]');
  const selectHomeworkPhrase = async phrase => homeworkEditor.evaluate((editor, value) => {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = walker.nextNode())) {
      const start = textNode.nodeValue.indexOf(value);
      if (start < 0) continue;
      const range = document.createRange(); range.setStart(textNode, start); range.setEnd(textNode, start + value.length);
      editor.focus(); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); return true;
    }
    return false;
  }, phrase).then(found => assert.equal(found, true, `test text was not found: ${phrase}`));
  await selectHomeworkPhrase('cross out');
  await homeworkField.getByRole('button', { name: 'Gạch ngang', exact: true }).click();
  assert.match(await homeworkEditor.innerHTML(), /<strike>cross out<\/strike>/);
  await selectHomeworkPhrase('H2O');
  await homeworkField.getByRole('button', { name: 'Chỉ số dưới' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<sub>H2O<\/sub>/);
  await selectHomeworkPhrase('E=mc2');
  await homeworkField.getByRole('button', { name: 'Chỉ số trên' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<sup>E=mc2<\/sup>/);
  await selectHomeworkPhrase('Italic and underline');
  await homeworkField.getByRole('button', { name: 'Nghiêng' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<(?:i|em)>Italic and underline<\/(?:i|em)>/);
  await selectHomeworkPhrase('Italic and underline');
  await homeworkField.getByRole('button', { name: 'Gạch chân' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<u>Italic and underline<\/u>/);
  await homeworkField.getByRole('button', { name: 'Hoàn tác' }).click();
  assert.doesNotMatch(await homeworkEditor.innerHTML(), /<u>/);
  await homeworkField.getByRole('button', { name: 'Làm lại' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<u>/);
  await selectHomeworkPhrase('numbered item');
  await homeworkField.getByRole('button', { name: 'Danh sách số' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<ol>/);
  const beforeIndent = await homeworkEditor.innerHTML();
  await homeworkField.getByRole('button', { name: 'Tăng thụt lề' }).click();
  assert.notEqual(await homeworkEditor.innerHTML(), beforeIndent, 'indent should change the selected list item');
  await homeworkField.getByRole('button', { name: 'Giảm thụt lề' }).click();
  await selectHomeworkPhrase('bulleted item');
  await homeworkField.getByRole('button', { name: 'Danh sách chấm' }).click();
  assert.match(await homeworkEditor.innerHTML(), /<ul>/);
  await selectHomeworkPhrase('remove link');
  await homeworkField.getByRole('button', { name: 'Liên kết', exact: true }).click();
  const homeworkLinkPanel = homeworkField.locator('.course-rich-popover[aria-label="Chèn liên kết"]');
  await homeworkLinkPanel.waitFor({ state: 'visible' });
  await homeworkLinkPanel.locator('input[type=url]').fill('https://example.com/homework');
  await homeworkLinkPanel.getByRole('button', { name: 'Chèn liên kết' }).click();
  assert.equal(await homeworkEditor.locator('a').textContent(), 'remove link');
  await homeworkEditor.locator('a').selectText();
  await homeworkField.getByRole('button', { name: 'Bỏ liên kết' }).click();
  assert.equal(await homeworkEditor.locator('a').count(), 0);
  await planEditor.locator('[name=equipment]').fill('Whiteboard');
  await planEditor.locator('.course-lecture-file-row input[type=file]').nth(0).setInputFiles({
    name: 'lesson.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nlesson attachment'),
  });
  await planEditor.getByRole('button', { name: 'Thêm', exact: true }).click();
  await planEditor.locator('.course-lecture-file-row input[type=file]').nth(1).setInputFiles({
    name: 'diagram.png', mimeType: 'image/png', buffer: inlineImageFixture,
  });
  await planEditor.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  let lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan' });
  await lessonPlanRow.waitFor();
  assert.match(await lessonPlanRow.innerText(), /Workbook page 8/);
  const lessonCells = () => lessonPlanRow.locator(':scope > td');
  const createdRichHtml = await lessonCells().nth(2).innerHTML();
  assert.match(createdRichHtml, /<(?:strong|b)>/);
  assert.match(createdRichHtml, /<a href="https:\/\/example\.com\/lesson"/);
  assert.match(createdRichHtml, /Explain and practice/, createdRichHtml);
  assert.ok(createdRichHtml.indexOf('<table>') > createdRichHtml.indexOf('</a>'), createdRichHtml);
  assert.match(createdRichHtml, /<hr>/);
  assert.match(createdRichHtml, /<img src="data:image\/png;base64,/);
  assert.match(createdRichHtml, /alt="Sơ đồ khóa học"/);
  assert.match(await lessonCells().nth(2).innerText(), /✓/);
  assert.match(await lessonCells().nth(5).innerText(), /lesson\.pdf, diagram\.png/);
  assert.equal(await lessonPlanRow.getByRole('button', { name: 'Tải tệp lesson.pdf', exact: true }).count(), 1);
  assert.equal(await lessonPlanRow.getByRole('button', { name: 'Tải tệp diagram.png', exact: true }).count(), 1);
  await capture(screenshots.createdList);

  for (const fileName of ['lesson.pdf', 'diagram.png']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      lessonPlanRow.getByRole('button', { name: `Tải tệp ${fileName}`, exact: true }).click(),
    ]);
    assert.equal(download.suggestedFilename(), fileName);
  }

  await lessonPlanRow.getByRole('button', { name: 'Sửa' }).click();
  await page.waitForURL(new RegExp(`/training/course/curriculum/edit-lecture/${courseId}/\\d+$`));
  await planEditor.waitFor();
  assert.equal(await page.locator('.modal-backdrop').count(), 0, 'editing an existing lesson must stay on the dedicated route');
  assert.equal((await page.locator('#breadcrumb').innerText()).replace(/\s+/g, ' ').trim(), `Trang chủ - Danh sách khóa học - ${courseName} - Chương trình học - Giáo án - Chỉnh sửa bài giảng`);
  await capture(screenshots.editForm);
  const editorRoute = page.url();
  await page.reload();
  await page.waitForURL(editorRoute);
  await planEditor.waitFor();
  assert.equal(await planEditor.locator('[name=title]').inputValue(), 'Demo lecture plan', 'the dedicated edit route must work after refresh');
  assert.equal(await planEditor.locator('.course-lecture-file-row').count(), 2, 'both lesson files must survive a deep-link reload');
  await planEditor.locator('[name=title]').fill('Demo lecture plan edited');
  const editContentEditor = planEditor.locator('[data-rich-text=content]');
  await editContentEditor.locator('a').selectText();
  await page.keyboard.type('Edited lesson steps <review> & support');
  const editedPhraseSelected = await editContentEditor.evaluate((editor, value) => {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = walker.nextNode())) {
      const start = textNode.nodeValue.indexOf(value);
      if (start < 0) continue;
      const range = document.createRange(); range.setStart(textNode, start); range.setEnd(textNode, start + value.length);
      editor.focus(); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); return true;
    }
    return false;
  }, 'Edited lesson steps <review> & support');
  assert.equal(editedPhraseSelected, true, 'edited lesson text should remain selectable');
  await planEditor.locator('[data-field=content]').getByRole('button', { name: 'Nghiêng' }).click();
  await planEditor.getByRole('button', { name: 'Xóa tệp diagram.png', exact: true }).click();
  assert.equal(await planEditor.locator('.course-lecture-file-row').count(), 1, 'removing an attachment should remove only that row');
  await planEditor.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' });
  await lessonPlanRow.waitFor();

  assert.equal(await lessonCells().nth(5).innerText(), 'lesson.pdf', 'saved attachment removal should persist');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    lessonPlanRow.getByRole('button', { name: 'Tải tệp lesson.pdf', exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'lesson.pdf');
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' });
  await lessonPlanRow.waitFor();
  assert.match(await lessonPlanRow.innerText(), /Edited lesson steps/);
  assert.match(await lessonPlanRow.innerText(), /Workbook page 8/);
  assert.match(await lessonCells().nth(2).innerHTML(), /<(?:em|i)>/);
  assert.equal(await lessonCells().nth(2).locator('img[alt="Sơ đồ khóa học"]').count(), 1);
  const reloadedHomeworkHtml = await lessonCells().nth(3).innerHTML();
  assert.match(reloadedHomeworkHtml, /<strike>cross out<\/strike>/);
  assert.match(reloadedHomeworkHtml, /<sub>H2O<\/sub>/);
  assert.match(reloadedHomeworkHtml, /<sup>E=mc2<\/sup>/);
  assert.match(reloadedHomeworkHtml, /<ol>/);
  assert.match(reloadedHomeworkHtml, /<ul>/);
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
  assert.match(workbookHtml, /\[Ảnh: Sơ đồ khóa học\]/);
  assert.doesNotMatch(workbookHtml, /data:image\//);
  assert.match(workbookHtml, /Workbook page 8/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await capture(screenshots.mobile);
  const planTableWrap = page.locator('.course-lecture-plan-scroll');
  assert.ok(await planTableWrap.evaluate(node => node.scrollWidth > node.clientWidth), 'mobile plan table should be horizontally scrollable');

  await lessonPlanRow.getByRole('button', { name: 'Sửa' }).click();
  await page.waitForURL(new RegExp(`/training/course/curriculum/edit-lecture/${courseId}/\\d+$`));
  await planEditor.waitFor();
  const editorViewport = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
  assert.equal(editorViewport.scrollWidth, editorViewport.width, 'mobile lesson editor must not overflow the viewport');
  await capture(screenshots.mobileEdit);
  await planEditor.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  lessonPlanRow = page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' });
  await lessonPlanRow.waitFor();

  page.once('dialog', dialog => dialog.accept());
  await lessonPlanRow.getByRole('button', { name: 'Xóa' }).click();
  await page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Demo lecture plan edited' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.course-lecture-plan-panel tbody tr').count(), 1, 'lesson row remains after plan deletion');
  console.log('PASS dedicated course tabs and lesson-plan list/create/edit/reload/download/delete; screenshots saved');
} finally {
  await context.close();
  await browser.close();
}

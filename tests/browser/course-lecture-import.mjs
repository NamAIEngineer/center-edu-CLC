import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const templatePath = process.env.CENTER_EDU_TEST_TEMPLATE;
const screenshots = Object.fromEntries(['EMPTY', 'PREVIEW', 'SAVED', 'MOBILE'].map(key => [key.toLowerCase(), process.env[`CENTER_EDU_TEST_SCREENSHOT_${key}`]]));
if (!base || !password || !templatePath || Object.values(screenshots).some(value => !value) || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Use a disposable local database and provide screenshot paths');
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const capture = async path => {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.screenshot({ path, fullPage: true });
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  await page.evaluate(() => navigate('/training/course'));
  await page.waitForURL('**/training/course');
  await page.getByRole('button', { name: 'Thêm mới' }).click();
  await page.waitForURL('**/training/course/create');
  const courseName = `QA-LESSON-IMPORT-${Date.now()}`;
  await page.locator('.course-wizard-panel [name=name]').fill(courseName);
  await page.getByRole('button', { name: 'Lưu và tiếp tục' }).click();
  await page.waitForURL(/course_id=\d+&step=1/);
  const courseId = new URL(page.url()).searchParams.get('course_id');
  const importRoute = `${base}/training/course/curriculum/upload-lecture/${courseId}`;
  await page.goto(importRoute);
  await page.locator('.course-lecture-import').waitFor();
  await page.getByRole('link', { name: 'Tải file mẫu' }).waitFor();
  const templateResponse = await page.request.get(`${base}/templates/easyup-lesson-plan-template.xlsx`);
  assert.equal(templateResponse.status(), 200, 'the displayed Excel template must be downloadable');
  await capture(screenshots.empty);

  const uploadFile = async () => page.locator('.course-lecture-import input[type=file]').setInputFiles(templatePath);
  await uploadFile();
  await page.locator('.course-lecture-import-preview tbody tr').first().waitFor();
  const previewCells = await page.locator('.course-lecture-import-preview tbody tr').first().locator('td').allTextContents();
  assert.deepEqual(previewCells, ['1', 'Bài 1', 'Nội dung giảng dạy bài 1', 'Bài tập 1', 'Nội dung giảng dạy bài 1']);
  assert.equal(await page.getByRole('button', { name: 'Lưu', exact: true }).isDisabled(), false);
  await capture(screenshots.preview);

  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.waitForURL(`**/training/course/curriculum/lecture/${courseId}`);
  await page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Bài 1' }).waitFor();
  await page.reload();
  await page.locator('.course-lecture-plan-panel tbody tr').filter({ hasText: 'Bài 1' }).waitFor();
  assert.equal(await page.locator('.course-lecture-plan-panel tbody tr').count(), 1);
  await capture(screenshots.saved);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(importRoute);
  await uploadFile();
  await page.locator('.course-lecture-import-preview tbody tr').first().waitFor();
  await capture(screenshots.mobile);
  const mobileLayout = await page.evaluate(() => {
    const controls = document.querySelector('.course-lecture-import-controls');
    return {
      viewport: window.innerWidth,
      overflow: { scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth },
      display: getComputedStyle(controls).display,
      controls: controls.getBoundingClientRect().toJSON(),
      children: [...controls.children].filter(node => node.tagName !== 'INPUT').map(node => ({ text: node.textContent.trim(), ...node.getBoundingClientRect().toJSON() })),
    };
  });
  assert.ok(mobileLayout.overflow.scroll <= mobileLayout.overflow.client + 2, `import screen should not create horizontal page overflow: ${JSON.stringify(mobileLayout)}`);
  assert.ok(mobileLayout.children.every(item => item.left >= 0 && item.right <= mobileLayout.viewport + 2), `mobile upload controls should remain visible: ${JSON.stringify(mobileLayout)}`);
} finally {
  await browser.close();
}

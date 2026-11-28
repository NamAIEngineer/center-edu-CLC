import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a new disposable local production database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#branch-first-setup').waitFor();
  await page.locator('#branch-first-setup').click();
  assert.equal(new URL(page.url()).pathname, '/center/manager/index');
  const branchDialog = page.getByRole('dialog', { name: 'Thêm chi nhánh' });
  await branchDialog.waitFor();
  await branchDialog.locator('[name=code]').fill('AUDIT-FIRST-BRANCH');
  await branchDialog.locator('[name=name]').fill('Trung tâm thử đầu tiên');
  await branchDialog.getByRole('button', { name: 'Lưu' }).click();
  await branchDialog.waitFor({ state: 'detached' });
  await page.locator('#branch-manager-scope select option', { hasText: 'Trung tâm thử đầu tiên' }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#branch-manager-scope select').isVisible(), true);
  assert.equal(await page.locator('#branch-first-setup').count(), 0);
  await page.evaluate(() => navigate('/center/teacher'));
  await page.locator('#add-teacher').click();
  const form = page.locator('.modal-backdrop form');
  await form.locator('[name=full_name]').fill('AUDIT First Teacher');
  await form.locator('[name=email]').fill('audit-first-teacher@example.test');
  await form.locator('[name=username]').fill('audit_first_teacher');
  await form.locator('[name=password]').fill('TemporaryTeacher_1129#');
  await form.getByRole('button', { name: 'Lưu' }).click();
  await page.locator('#screen table tbody tr', { hasText: 'AUDIT First Teacher' }).waitFor();
  console.log('PASS production onboarding: first branch popup, scope refresh, teacher creation');
} finally {
  await browser.close();
}

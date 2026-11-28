import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/training/course'));
  await page.locator('#screen .training-observed-actions button').filter({ hasText: 'Thêm mới' }).click();
  const modal = page.locator('.modal-backdrop');
  const code = `TEST-UI-STATUS-${Date.now()}`;
  await modal.locator('[name=code]').fill(code);
  await modal.locator('[name=name]').fill(code);
  await modal.locator('[name=status]').selectOption('Tạm khóa');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  const row = page.locator('tr').filter({ hasText: code });
  await row.waitFor();
  assert.match(await row.innerText(), /Tạm khóa/);
  await row.locator('button.small-action.course-detail').click();
  await page.locator('.modal-backdrop').getByRole('button', { name: 'Sửa' }).click();
  await page.locator('.modal-backdrop [name=status]').selectOption('Hoạt động');
  await page.locator('.modal-backdrop').getByRole('button', { name: 'Lưu' }).click();
  await page.waitForTimeout(250);
  assert.match(await page.locator('tr').filter({ hasText: code }).innerText(), /Hoạt động/);
  console.log('PASS create inactive, list, edit active via UI');
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/app-management'));
  await page.locator('#app-add').waitFor();
  await page.locator('#app-add').click();
  const form = page.locator('.modal-backdrop form');
  await form.locator('[name=student_id]').selectOption({ label: 'APP-UI-001 — Học viên app thử' });
  await form.locator('[name=start_date]').fill('2026-12-03');
  await form.locator('[name=end_date]').fill('2027-12-03');
  await form.getByRole('button', { name: 'Lưu' }).click();
  await page.locator('#screen table tbody tr', { hasText: 'Học viên app thử' }).waitFor();
  await page.reload();
  await page.locator('#screen table tbody tr', { hasText: 'Học viên app thử' }).waitFor();
  await page.getByRole('button', { name: 'Sửa đăng ký của Học viên app thử' }).click();
  const edit = page.locator('.modal-backdrop form');
  await edit.locator('[name=status]').selectOption('ACTIVE');
  await edit.locator('[name=fee_status]').selectOption('PAID');
  await edit.getByRole('button', { name: 'Lưu' }).click();
  const row = page.locator('#screen table tbody tr', { hasText: 'Học viên app thử' });
  await row.getByText('Hoạt động').waitFor();
  await row.getByText('Đã thu').waitFor();
  await page.getByRole('button', { name: 'Xóa đăng ký của Học viên app thử' }).click();
  await page.getByRole('dialog', { name: 'Xóa đăng ký app' }).getByRole('button', { name: 'Xóa' }).click();
  await row.waitFor({ state: 'detached' });
  assert.equal(await page.locator('#screen table tbody tr', { hasText: 'Học viên app thử' }).count(), 0);
  console.log('PASS app management create, reload, update and delete through UI');
} finally { await browser.close(); }

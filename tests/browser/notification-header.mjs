import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({headless:true});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const bell = page.locator('.topbar-icon[title="Thông báo"]');
  await bell.click();
  const panel = page.locator('.notification-dropdown');
  await panel.getByText('Không có thông báo.').waitFor();
  assert.equal(await bell.locator('sup').innerText(), '0');
  assert.equal(await panel.getByRole('tab').count(), 13);
  assert.equal(await panel.getByRole('tabpanel').locator('button').count(), 0);
  assert.equal(await page.locator('.nav-badge').count(), 0);

  await page.evaluate(async () => CenterEdu.api('/api/pending-enrollments', {
    method:'POST', body:{customer_name:'AUDIT-HEADER-NOTIFICATION', phone:'0901234567'},
  }));
  await bell.click();
  await bell.click();
  await panel.getByRole('tab', {name:'Ghi danh mới 1'}).waitFor();
  await panel.getByRole('tab', {name:'Ghi danh mới 1'}).click();
  await panel.getByText('AUDIT-HEADER-NOTIFICATION').waitFor();
  assert.equal(await panel.getByRole('tabpanel').locator('button').count(), 1);
  assert.equal(await panel.getByRole('tab', {name:'Ghi danh 0'}).count(), 1);
  assert.equal(await bell.locator('sup').innerText(), '1');
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await bell.click();
  await panel.getByRole('tab', {name:'Ghi danh mới 1'}).waitFor();
  await page.route('**/api/notifications?tab=H%E1%BB%A3p%20%C4%91%E1%BB%93ng', route => route.fulfill({
    status:503, contentType:'application/json', body:JSON.stringify({ok:false,error:{message:'Không tải được hợp đồng'}}),
  }));
  await bell.click();
  await bell.click();
  await panel.getByRole('tab', {name:/Hợp đồng/}).click();
  await panel.getByRole('alert').filter({hasText:'Không tải được hợp đồng'}).waitFor();
  assert.equal(await bell.locator('sup').innerText(), '—');
  assert.deepEqual(errors, []);
  console.log('PASS notification header: empty production state, persisted row, counts, reload, error');
} finally {
  await browser.close();
}

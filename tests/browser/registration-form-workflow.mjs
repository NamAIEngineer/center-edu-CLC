import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');
const evidenceDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
if (evidenceDir) mkdirSync(evidenceDir, { recursive: true });

const browser = await chromium.launch({headless: true});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
page.setDefaultTimeout(10000);
const suffix = Date.now();
const capture = async (target, name) => {
  if (!evidenceDir) return;
  await target.screenshot({ path: join(evidenceDir, `registration-${suffix}-${name}.png`), fullPage: true });
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const branch = await page.evaluate(async suffix => (await api('/api/branch-manager/branches', {method:'POST', body:{code:`FORM-BR-${suffix}`,name:'Form Test Center'}})).data, suffix);
  // The form inherits the currently selected branch. Reload so the new branch
  // appears in the header selector, then choose it explicitly before creation.
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('#branch-manager-scope select').selectOption(String(branch.id));
  const courseId = await page.evaluate(async suffix => (await api('/api/courses', {method:'POST', body:{code:`FORM-${suffix}`,name:`English Form ${suffix}`}})).data.id, suffix);
  await page.evaluate(() => navigate('/crm/event2/index'));
  await page.getByRole('button', {name:'Tạo Form'}).first().click();
  const modal = page.locator('.modal-backdrop');
  await modal.getByRole('heading', {name:'Tạo Form'}).waitFor();
  const branchField = modal.locator('[name=branch_id]');
  if (await branchField.count()) assert.equal(await branchField.inputValue(), String(branch.id), 'the form should inherit the selected branch');
  await modal.locator('[name=fullname]').fill(`Form test ${suffix}`);
  await modal.locator('[name=description]').fill('Tư vấn khóa học');
  await modal.locator('[name=start_at]').fill('2026-11-01');
  await modal.locator('[name=number_of_people]').fill('1');
  await modal.locator('[name=status]').check();
  await modal.locator('[name=image]').setInputFiles({
    name:'form.png', mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6S8AAAAASUVORK5CYII=', 'base64'),
  });
  await capture(page, 'admin-create-form');
  await modal.getByRole('button', {name:'Lưu'}).click();
  await modal.waitFor({state:'detached'});
  const row = page.locator('#screen table tbody tr', {hasText:`Form test ${suffix}`});
  await row.waitFor();
  const link = row.locator('a[href^="/get_form_register/"]');
  const href = await link.getAttribute('href');
  assert.ok(href);
  await capture(page, 'admin-form-saved');
  const publicPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
  await publicPage.goto(base+href);
  await publicPage.getByRole('heading', {name:`Form test ${suffix}`}).waitFor();
  await publicPage.getByText('Trung tâm: Form Test Center').waitFor();
  await publicPage.locator('#form-image').waitFor({state:'visible'});
  await publicPage.locator('[name=fullname]').fill('Nguyễn An');
  await publicPage.locator('[name=phone]').fill('0901234567');
  await publicPage.locator('[name=email]').fill('an@example.test');
  await publicPage.locator('[name=course_id]').selectOption(String(courseId));
  await publicPage.locator('[name=address]').fill('Hà Nội');
  await capture(publicPage, 'public-form-ready-to-submit');
  await publicPage.getByRole('button', {name:'Gửi'}).click();
  await publicPage.getByText('Đăng ký thành công. Trung tâm sẽ liên hệ với bạn.').waitFor();
  await capture(publicPage, 'public-submission-success');
  await page.reload();
  const saved = page.locator('#screen table tbody tr', {hasText:`Form test ${suffix}`});
  await saved.waitFor();
  assert.match(await saved.innerText(), /\b1\b/);
  await capture(page, 'admin-submission-count-after-reload');
  const leads = await page.evaluate(async () => (await api('/api/potential-customers')).data);
  assert.ok(leads.some(x => x.full_name === 'Nguyễn An' && x.source === 'Form đăng ký'));
  console.log('PASS registration form UI: admin create, public link, submit, count, CRM lead');
} finally { await browser.close(); }

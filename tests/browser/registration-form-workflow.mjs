import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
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
  const logoPath = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH;
  const logoData = logoPath
    ? `data:image/png;base64,${readFileSync(logoPath).toString('base64')}`
    : 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z/h8AAAAASUVORK5CYII=';
  const centerName = 'Hệ thống anh ngữ Quốc tế EasyUp English';
  await page.evaluate(async ({centerName,logoData}) => api('/api/brand', {method:'POST', body:{
    name:centerName,
    address:'175 Ngọc chi, Vĩnh Thanh, Hà Nội',
    hotline:'0867678896',
    website:'www.easyupenglish.edu.vn',
    logo_data:logoData,
  }}), {centerName,logoData});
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
  const pageErrors = [];
  publicPage.on('pageerror', error => pageErrors.push(error.message));
  await publicPage.goto(base+href);
  await publicPage.getByRole('heading', {name:`Form test ${suffix}`}).waitFor();
  await publicPage.getByText('Chi nhánh: Form Test Center').waitFor();
  await publicPage.locator('#center-brand-name').getByText(centerName).waitFor();
  const centerLogo = publicPage.locator('#center-brand-logo');
  await centerLogo.waitFor({state:'visible'});
  await publicPage.waitForFunction(() => document.querySelector('#center-brand-logo')?.naturalWidth > 0);
  await publicPage.locator('#form-image').waitFor({state:'visible'});
  await capture(publicPage, 'public-brand-desktop');
  await publicPage.locator('[name=fullname]').fill('Nguyễn An');
  await publicPage.locator('[name=phone]').fill('0901234567');
  await publicPage.locator('[name=email]').fill('an@example.test');
  await publicPage.locator('[name=course_id]').selectOption(String(courseId));
  await publicPage.locator('[name=address]').fill('Hà Nội');
  await capture(publicPage, 'public-form-ready-to-submit');
  let releaseFirstAttempt;
  let submissionRequests = 0;
  await publicPage.route('**/api/public/registration-forms/*/submissions', async route => {
    submissionRequests++;
    if (submissionRequests === 1) {
      await new Promise(resolve => { releaseFirstAttempt = resolve; });
      return route.fulfill({status:503, contentType:'application/json', body:JSON.stringify({error:{message:'QA thử gửi lỗi, vui lòng thử lại'}})});
    }
    return route.continue();
  });
  await publicPage.setViewportSize({width:390,height:844});
  assert.ok(await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'public form must not overflow the mobile viewport');
  await publicPage.locator('#center-brand-name').waitFor();
  assert.ok(await centerLogo.isVisible(), 'the configured EasyUp logo should remain visible on mobile');
  await capture(publicPage, 'public-brand-mobile');
  for (const field of ['fullname', 'phone', 'email', 'course_id', 'address']) {
    const label = publicPage.locator(`label:has([name=${field}]) .registration-field-label`);
    const titleBounds = await label.boundingBox();
    const requiredBounds = await label.locator('[aria-hidden="true"]').boundingBox();
    assert.ok(titleBounds && requiredBounds && Math.abs(titleBounds.y - requiredBounds.y) < 1, `${field} required marker should stay on its label line`);
  }
  const submitButton = publicPage.locator('#registration-form button[type=submit]');
  await submitButton.click({noWaitAfter:true});
  await publicPage.waitForFunction(() => {
    const button=document.querySelector('#registration-form button[type=submit]');
    return button?.disabled && button.getAttribute('aria-busy')==='true' && button.querySelector('.registration-submit-spinner');
  });
  assert.equal(await submitButton.textContent(), 'Đang gửi…');
  assert.equal(await submitButton.locator('.registration-submit-spinner').evaluate(node=>getComputedStyle(node).animationDuration), '0.65s', 'default request spinner should animate briefly');
  await publicPage.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await submitButton.locator('.registration-submit-spinner').evaluate(node=>getComputedStyle(node).animationDuration), '0s', 'reduced-motion should stop the public form spinner');
  await publicPage.emulateMedia({reducedMotion:'no-preference'});
  await capture(publicPage, 'public-submit-pending-mobile');
  releaseFirstAttempt();
  await publicPage.getByText('QA thử gửi lỗi, vui lòng thử lại').waitFor();
  await publicPage.waitForFunction(() => {
    const button=document.querySelector('#registration-form button[type=submit]');
    return button && !button.disabled && !button.hasAttribute('aria-busy') && !button.querySelector('.registration-submit-spinner');
  });
  assert.equal(submissionRequests, 1, 'the rejected attempt must not create a registration request on the server');
  await capture(publicPage, 'public-submit-error-retry-ready-mobile');
  await submitButton.click({noWaitAfter:true});
  await publicPage.getByText('Đăng ký thành công. Trung tâm sẽ liên hệ với bạn.').waitFor();
  assert.equal(submissionRequests, 2, 'retry should make exactly one new submission request');
  assert.equal(await submitButton.isDisabled(), false, 'submit button should restore after success');
  assert.equal(await submitButton.getAttribute('aria-busy'), null, 'success should clear aria-busy');
  await capture(publicPage, 'public-submission-success-mobile');
  assert.deepEqual(pageErrors, [], 'public registration should not emit browser errors');
  await page.reload();
  const saved = page.locator('#screen table tbody tr', {hasText:`Form test ${suffix}`});
  await saved.waitFor();
  assert.match(await saved.innerText(), /\b1\b/);
  await capture(page, 'admin-submission-count-after-reload');
  const leads = await page.evaluate(async () => (await api('/api/potential-customers')).data);
  assert.ok(leads.some(x => x.full_name === 'Nguyễn An' && x.source === 'Form đăng ký'));
  console.log('PASS registration form UI: admin create, public link, submit, count, CRM lead');
} finally { await browser.close(); }

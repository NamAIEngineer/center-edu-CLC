import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const baseURL = process.env.CENTER_EDU_TEST_URL;
const evidence = process.env.CENTER_EDU_EVIDENCE_DIR;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const login = process.env.CENTER_EDU_TEST_LOGIN || 'admin';
assert.ok(baseURL && evidence && password, 'isolated local URL, evidence directory, and disposable password are required');
assert.match(baseURL, /^http:\/\/127\.0\.0\.1:/, 'discount scope QA must use a disposable loopback server');
fs.mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1,
  locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh',
});
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const settleMotion = () => page.waitForFunction(() =>
  [...document.querySelectorAll('.modal-backdrop, .modal-backdrop .modal')].every(layer =>
    getComputedStyle(layer).opacity === '1' && layer.getAnimations().every(animation => animation.playState === 'finished')));
const shot = async name => {
  await settleMotion();
  await page.screenshot({ path: path.join(evidence, name), fullPage: true });
};
const api = async url => page.evaluate(async path => {
  const response = await fetch(path);
  return { status: response.status, body: await response.json() };
}, url);

try {
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  if (await page.locator('#login-form').count()) {
    await page.locator('#login-form [name="login"]').fill(login);
    await page.locator('#login-form [name="password"]').fill(password);
    await page.locator('#login-form button[type="submit"]').click();
  }
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/crm/discount'));
  await page.locator('#generated-add').waitFor();

  const optionsResult = await api('/api/crm/discount-options');
  assert.equal(optionsResult.status, 200, JSON.stringify(optionsResult.body));
  const options = optionsResult.body.data;
  const courseA = options.courses.find(item => item.code === 'QA-SCOPE-A');
  const courseB = options.courses.find(item => item.code === 'QA-SCOPE-B');
  const packet = options.packets.find(item => item.code === 'QA-SCOPE-PACKET');
  assert.ok(courseA && courseB && packet, 'the local disposable catalog must expose QA course/package fixtures');
  await shot('01-empty-list.png');

  await page.locator('#generated-add').click();
  const modal = page.locator('.crm-discount-modal').last();
  await modal.getByRole('heading', { name: 'Tạo ưu đãi' }).waitFor();
  assert.equal(await modal.locator('[data-scope-mode="except"]').isHidden(), true);
  assert.equal(await modal.locator('[data-scope-mode="specific"]').isHidden(), true);
  await modal.locator('[name="name"]').fill('QA ưu đãi phạm vi khóa và gói');
  await modal.locator('[name="discount_type"]').selectOption('%');
  await modal.locator('[name="discount_value"]').fill('10');
  await modal.locator('[name="apply_type"]').selectOption('Tất cả gói và khóa học ngoại trừ');
  const exceptionGroup = modal.locator('[data-scope-mode="except"]');
  assert.equal(await exceptionGroup.isVisible(), true, 'the exception mode must reveal the two demo scope selectors');
  assert.equal(await exceptionGroup.locator('.crm-discount-scope-field').nth(0).locator('legend').innerText(), 'Ngoại trừ khóa');
  assert.equal(await exceptionGroup.locator('.crm-discount-scope-field').nth(1).locator('legend').innerText(), 'Ngoại trừ gói');
  await shot('02-exclude-mode-open.png');

  let postCount = 0;
  page.on('request', request => {
    if (request.url().includes('/api/generated/screens') && request.method() === 'POST') postCount += 1;
  });
  await modal.getByRole('button', { name: 'Tạo mới' }).click();
  await modal.getByText('Chọn ít nhất một khóa học hoặc gói học phí cho phạm vi ưu đãi.').waitFor();
  assert.equal(postCount, 0, 'an empty scope must be rejected in the form before saving');
  await shot('03-empty-scope-rejected.png');
  await modal.locator(`[name="apply_exception_course"][value="${courseA.id}"]`).check();
  await modal.locator(`[name="apply_exception_packet"][value="${packet.id}"]`).check();
  assert.equal(await modal.locator('.crm-discount-error').innerText(), '', 'scope validation feedback should clear when the user completes the selection');
  await shot('04-excluded-course-and-package-selected.png');

  const code = await modal.locator('[name="code"]').inputValue();
  const createResponsePromise = page.waitForResponse(response =>
    response.url().includes('/api/generated/screens') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Tạo mới' }).click();
  const createResponse = await createResponsePromise;
  assert.equal(createResponse.status(), 201);
  const created = (await createResponse.json()).data;
  const promotionId = created.id;
  assert.equal(created.data.center_name, options.center_name);
  assert.deepEqual(created.data.apply_exception_course, [courseA.id]);
  assert.deepEqual(created.data.apply_exception_packet, [packet.id]);
  assert.deepEqual(created.data.apply_specification_course, []);
  assert.deepEqual(created.data.apply_specification_packet, []);
  await page.locator('tr').filter({ hasText: code }).waitFor();
  await shot('05-exclusion-saved.png');

  await page.reload({ waitUntil: 'networkidle' });
  let row = page.locator('tr').filter({ hasText: code });
  await row.getByRole('button', { name: 'Sửa' }).click();
  let edit = page.locator('.crm-discount-modal').last();
  await edit.getByRole('heading', { name: 'Cập nhật ưu đãi' }).waitFor();
  assert.equal(await edit.locator('[name="apply_type"]').inputValue(), 'Tất cả gói và khóa học ngoại trừ');
  assert.equal(await edit.locator(`[name="apply_exception_course"][value="${courseA.id}"]`).isChecked(), true);
  assert.equal(await edit.locator(`[name="apply_exception_packet"][value="${packet.id}"]`).isChecked(), true);
  await shot('06-exclusion-reopened-after-reload.png');

  await edit.locator('[name="apply_type"]').selectOption('Chỉ gói và khóa cụ thể');
  const specificGroup = edit.locator('[data-scope-mode="specific"]');
  assert.equal(await specificGroup.isVisible(), true);
  assert.equal(await edit.locator('[data-scope-mode="except"]').isHidden(), true);
  assert.equal(await specificGroup.locator('.crm-discount-scope-field').nth(0).locator('legend').innerText(), 'Chọn khóa');
  assert.equal(await specificGroup.locator('.crm-discount-scope-field').nth(1).locator('legend').innerText(), 'Chọn gói học phí');
  await edit.locator(`[name="apply_specification_course"][value="${courseA.id}"]`).check();
  await edit.locator(`[name="apply_specification_packet"][value="${packet.id}"]`).check();
  await shot('07-specific-course-and-package-selected.png');

  const updateResponsePromise = page.waitForResponse(response =>
    response.url().includes(`/api/generated/screens/${promotionId}`) && response.request().method() === 'POST');
  await edit.getByRole('button', { name: 'Cập nhật' }).click();
  const updateResponse = await updateResponsePromise;
  assert.equal(updateResponse.status(), 200);
  const updated = (await updateResponse.json()).data;
  assert.equal(updated.data.center_name, options.center_name);
  assert.deepEqual(updated.data.apply_exception_course, []);
  assert.deepEqual(updated.data.apply_exception_packet, []);
  assert.deepEqual(updated.data.apply_specification_course, [courseA.id]);
  assert.deepEqual(updated.data.apply_specification_packet, [packet.id]);

  await page.reload({ waitUntil: 'networkidle' });
  row = page.locator('tr').filter({ hasText: code });
  await row.getByRole('button', { name: 'Sửa' }).click();
  edit = page.locator('.crm-discount-modal').last();
  await edit.getByRole('heading', { name: 'Cập nhật ưu đãi' }).waitFor();
  assert.equal(await edit.locator('[name="apply_type"]').inputValue(), 'Chỉ gói và khóa cụ thể');
  assert.equal(await edit.locator(`[name="apply_specification_course"][value="${courseA.id}"]`).isChecked(), true);
  assert.equal(await edit.locator(`[name="apply_specification_packet"][value="${packet.id}"]`).isChecked(), true);
  await shot('08-specific-scope-reopened-after-reload.png');
  await edit.locator('.crm-discount-cancel').click();

  const discountList = await api('/api/finance/contract-discounts');
  assert.equal(discountList.status, 200, JSON.stringify(discountList.body));
  const promotion = discountList.body.data.find(item => item.value === String(promotionId));
  assert.equal(promotion.eligible, true);
  assert.deepEqual(promotion.apply_specification_course, [courseA.id]);
  assert.deepEqual(promotion.apply_specification_packet, [packet.id]);

  await page.setViewportSize({ width: 390, height: 844 });
  await row.getByRole('button', { name: 'Sửa' }).click();
  edit = page.locator('.crm-discount-modal').last();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, 'scoped promotion form must not overflow a 390px viewport');
  assert.ok((await edit.boundingBox()).width <= 390);
  await edit.locator('[name="apply_specification_course"]').first().scrollIntoViewIfNeeded();
  const mobileScopeBox = await edit.locator('[name="apply_specification_course"]').first().boundingBox();
  assert.ok(mobileScopeBox && mobileScopeBox.y >= 0 && mobileScopeBox.y <= 844, 'the scoped course selector must be reachable on mobile');
  await shot('09-specific-scope-mobile390.png');
  await edit.locator('.crm-discount-cancel').click();

  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({
    status: 'PASS', route: '/crm/discount',
    actions: [
      'load finance gift/course/package choices through CRM-scoped API',
      'reject empty scoped selection', 'save all-except course/package selections',
      'reload and reopen stored exclusions', 'switch to specific course/package selections',
      'save, reload and reopen selected scope', 'finance contract discount API returns persisted scope and eligibility',
      'mobile 390px scope layout',
    ],
    screenshots: fs.readdirSync(evidence).filter(name => name.endsWith('.png')),
  }));
} finally {
  await browser.close();
}

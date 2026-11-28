import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/teacher'));
  await page.locator('#add-teacher').click();
  const create = page.locator('.modal-backdrop');
  assert.equal(await create.locator('[name=nationality] option').count(), 104);
  assert.equal(await create.locator('[name=department] option').count(), 6);
  assert.equal(await create.locator('[name=position] option').count(), 3);
  assert.equal(await create.locator('[name=permissions] option').count(), 3);
  await create.locator('.close-modal').click();
  const suffix = String(Date.now());
  const teacherId = await page.evaluate(async suffix => {
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `AUDIT-TEACH-${suffix}`, name: 'Audit teacher branch' } })).data;
    return (await api('/api/teachers', { method: 'POST', body: {
      full_name: `AUDIT Teacher ${suffix}`, username: `audit_t_${suffix}`, email: `audit_t_${suffix}@example.test`, password: 'TemporaryTeacher_1129#', branch_id: branch.id,
    } })).data.id;
  }, suffix);
  await page.evaluate(() => navigate('/center/teacher'));
  const row = page.locator(`#screen table tbody tr:has(.teacher-edit[data-id="${teacherId}"])`);
  await row.waitFor();
  assert.equal((await page.locator('#screen table thead th').last().textContent()).trim(), '');
  await row.locator('.teacher-edit[title="Sửa"]').click();
  await page.locator('.modal-backdrop form').waitFor();
  assert.equal(await page.locator('.modal-backdrop').count(), 1);
  const form = page.locator('.modal-backdrop form');
  assert.equal(await form.locator('[name=account_code]').isDisabled(), true);
  assert.equal(await form.locator('[name=username]').isDisabled(), true);
  await form.locator('[name=full_name]').fill(`AUDIT Teacher Updated ${suffix}`);
  await form.locator('[name=date_of_birth]').fill('1990-01-01');
  await form.locator('.teacher-avatar-input').setInputFiles({
    name: 'avatar.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6S8AAAAASUVORK5CYII=', 'base64'),
  });
  await form.locator('.teacher-avatar-preview').waitFor({ state: 'visible' });
  await form.locator('button.primary').click();
  await page.locator(`#screen table tbody tr:has(.teacher-edit[data-id="${teacherId}"])`, { hasText: 'AUDIT Teacher Updated' }).waitFor();
  const updated = await page.evaluate(async id => (await api('/api/teachers')).data.find(x => x.id === id), teacherId);
  assert.equal(updated.date_of_birth, '1990-01-01');
  const detail = await page.evaluate(async id => (await api(`/api/teachers/${id}`)).data, teacherId);
  assert.match(detail.avatar_data, /^data:image\/png;base64,/);
  await page.reload();
  await page.locator(`#screen table tbody tr:has(.teacher-edit[data-id="${teacherId}"])`, { hasText: 'AUDIT Teacher Updated' }).waitFor();
  await page.locator(`#screen table tbody tr:has(.teacher-edit[data-id="${teacherId}"]) .teacher-edit[title="Sửa"]`).click();
  await page.locator('.modal-backdrop form').waitFor();
  assert.equal(await page.locator('.modal-backdrop').count(), 1);
  await page.locator('.teacher-avatar-preview').waitFor({ state: 'visible' });
  console.log('PASS teacher edit: one popup, versioned save, date conversion, reload');
} finally {
  await browser.close();
}

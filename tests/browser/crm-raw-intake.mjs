import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-crm-raw-intake-'));
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const password = randomBytes(24).toString('base64url');
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(), env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const errors = [];
const shot = async (page, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: false, animations: 'disabled' });
};
const login = async page => {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
};

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) { ready = true; break; } } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Server did not start: ${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(page);

  const branch = await page.evaluate(async () => (await window.CenterEdu.api('/api/branch-manager/branches', {
    method: 'POST', body: { code: `CRM-RAW-QA-${Date.now()}`, name: 'CRM Raw Intake QA' },
  })).data);
  await page.evaluate(() => document.dispatchEvent(new Event('center-edu:branches-changed')));
  await page.waitForFunction(branchId => [...document.querySelector('#branch-manager-scope select')?.options || []].some(option => option.value === String(branchId)), branch.id);
  await page.locator('#branch-manager-scope select').selectOption(String(branch.id));
  const course = await page.evaluate(async () => (await window.CenterEdu.api('/api/courses', { method: 'POST', body: {
    code: `CRM-RAW-COURSE-${Date.now()}`, name: 'Synthetic CRM Raw Course QA',
  } })).data);
  assert.ok(course?.name, 'synthetic local course fixture was created');
  await page.goto(`${base}/crm/customer/raw`, { waitUntil: 'networkidle' });

  await page.locator('[data-create]').click();
  const create = page.getByRole('dialog', { name: 'Tạo khách hàng thô' });
  await create.waitFor();
  assert.equal(await create.locator('[name=city] option').count(), 35, 'selector has the current 34 provinces plus placeholder');
  await shot(page, 'crm-raw-intake-create-desktop.png');
  await create.locator('[name=city]').selectOption('Hà Nội');
  assert.equal(await create.locator('[name=district] option').count(), 127, 'Hà Nội selector has 126 commune/ward choices plus placeholder');
  await create.locator('[name=district]').selectOption({ label: 'Phường Ba Đình' });
  await create.locator('[name=city]').selectOption('Bắc Ninh');
  assert.equal(await create.locator('[name=district]').inputValue(), '', 'changing province clears a stale ward');
  await create.locator('[name=city]').selectOption('Hà Nội');
  await create.locator('[name=district]').selectOption({ label: 'Phường Ba Đình' });

  assert.ok(await create.locator(`[name=interested_courses][value="${course.name}"]`).count(), 'active synthetic local course is available as a choice');
  await create.locator('[name=full_name]').fill('Synthetic CRM Raw Intake QA');
  await create.locator('[name=english_name]').fill('Synthetic QA Learner');
  await create.locator('[name=phone]').fill('0900000821');
  await create.locator('[name=email]').fill('crm.raw.intake.qa@example.test');
  await create.locator('[name=school]').fill('Synthetic QA School');
  await create.locator('[name=class_learned]').fill('6A');
  await create.locator(`[name=interested_courses][value="${course.name}"]`).check();
  await create.locator('[name=study_purposes][value="IELTS"]').check();
  await create.locator('[data-custom-course]').fill('Synthetic QA Custom Course');
  await create.locator('[data-add-course]').click();
  await create.locator('[name=parent_name]').fill('Synthetic QA Parent One');
  await create.locator('[name=parent_phone]').fill('0900000822');
  await create.locator('[name=parent_email]').fill('parent.one@example.test');
  await create.locator('[name=other_parent_name]').fill('Synthetic QA Parent Two');
  await create.locator('[name=other_parent_email]').fill('parent.two@example.test');
  await create.locator('[name=source_type]').fill('Synthetic QA Referral');
  await create.locator('[name=source_id]').fill('QA-REF-01');
  await create.locator('[name=source]').fill('Synthetic QA Source');
  await create.locator('button[type=submit]').click();
  await create.waitFor({ state: 'detached' });

  const persisted = await page.evaluate(async () => (await window.CenterEdu.api('/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw')).data.records.find(row => row.data.full_name === 'Synthetic CRM Raw Intake QA'));
  assert.ok(persisted, 'synthetic CRM intake record was saved');
  assert.equal(persisted.data.city, 'Hà Nội');
  assert.equal(persisted.data.district, 'Phường Ba Đình');
  assert.equal(persisted.data.school, 'Synthetic QA School');
  assert.equal(persisted.data.interested_courses[0], course.name);
  assert.ok(persisted.data.interested_courses.includes('Synthetic QA Custom Course'));
  assert.deepEqual(persisted.data.study_purposes, ['IELTS']);
  assert.equal(persisted.data.parent_name, 'Synthetic QA Parent One');
  assert.equal(persisted.data.other_parent_name, 'Synthetic QA Parent Two');
  assert.equal(persisted.data.source_id, 'QA-REF-01');

  const downloadReady=page.waitForEvent('download');
  await page.locator('[data-export]').click();
  const exported=await downloadReady;
  const exportText=readFileSync(await exported.path(),'utf8');
  assert.ok(exportText.includes(`${course.name}; Synthetic QA Custom Course`), 'CSV export keeps all selected courses readable');

  const importMessage=page.waitForEvent('dialog');
  await page.locator('[data-upload]').click();
  await page.locator('[data-file]').setInputFiles({
    name: 'crm-raw-intake-qa.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Họ và tên,Khóa học quan tâm,Mục đích học tập\n"Synthetic CSV Intake QA","Course CSV A; Course CSV B","IELTS; SAT"'),
  });
  const importDialog=await importMessage;
  assert.match(importDialog.message(),/Đã nhập 1 dòng/);
  await importDialog.accept();
  const imported=await page.evaluate(async () => (await window.CenterEdu.api('/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw')).data.records.find(row => row.data.full_name === 'Synthetic CSV Intake QA'));
  assert.deepEqual(imported.data.interested_courses,['Course CSV A','Course CSV B']);
  assert.deepEqual(imported.data.study_purposes,['IELTS','SAT']);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-filter]').click();
  const row = page.locator(`tr[data-id="${persisted.id}"]`);
  await row.waitFor();
  await row.locator('[data-edit]').click();
  const edit = page.getByRole('dialog', { name: 'Sửa khách hàng thô' });
  await edit.locator('[name=interested_courses]:checked').first().waitFor();
  assert.equal(await edit.locator('[name=interested_courses]:checked').count(), 2);
  await edit.locator('[name=interested_courses]').first().uncheck();
  await edit.locator('[name=study_purposes][value="IELTS"]').uncheck();
  await edit.locator('[name=parent_name]').fill('');
  await edit.locator('[name=parent_email]').fill('');
  await edit.locator('button[type=submit]').click();
  await edit.waitFor({ state: 'detached' });
  const updated = await page.evaluate(async id => (await window.CenterEdu.api(`/api/generated/screens?route=%2Fcrm%2Fcustomer%2Fraw`)).data.records.find(row => row.id === id), persisted.id);
  assert.deepEqual(updated.data.interested_courses, ['Synthetic QA Custom Course']);
  assert.deepEqual(updated.data.study_purposes, []);
  assert.equal(updated.data.parent_name, '');
  assert.equal(updated.data.parent_email, '');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-create]').click();
  const mobileCreate = page.getByRole('dialog', { name: 'Tạo khách hàng thô' });
  await mobileCreate.waitFor();
  await shot(page, 'crm-raw-intake-create-mobile.png');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(overflow, false, 'raw intake remains within the mobile viewport');
  await mobileCreate.locator('[data-close]').click();
  assert.deepEqual(errors, [], `browser console errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ ok: true, branchId: branch.id, recordId: persisted.id, provinceChoices: 34, hanoiWardChoices: 126, desktopScreenshot: captureDir ? join(captureDir, 'crm-raw-intake-create-desktop.png') : null, mobileScreenshot: captureDir ? join(captureDir, 'crm-raw-intake-create-mobile.png') : null }));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.route('**/api/reports/catalog', async route => {
    await new Promise(resolve => setTimeout(resolve, 750));
    await route.continue();
  });
  const courseId = await page.evaluate(async () => {
    const get = fetch('/api/reports/catalog');
    const post = fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.CenterEdu.state.csrf },
      body: JSON.stringify({ code: `QA-FEEDBACK-${Date.now()}`, name: 'Feedback QA' }),
    });
    const [loaded, saved] = await Promise.all([get, post]);
    if (!loaded.ok || !saved.ok) throw new Error(`Unexpected HTTP ${loaded.status}/${saved.status}`);
    return (await saved.json()).data.id;
  });
  const feedback = page.locator('#request-feedback');
  assert.equal(await feedback.getAttribute('data-state'), 'done');
  assert.match(await feedback.locator('.request-feedback-label').innerText(), /Đã lưu thay đổi/);
  await page.evaluate(async id => {
    const deleted = await fetch(`/api/courses/${id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': window.CenterEdu.state.csrf } });
    if (!deleted.ok) throw new Error(`Delete returned ${deleted.status}`);
  }, courseId);
  assert.match(await feedback.locator('.request-feedback-label').innerText(), /Đã xóa dữ liệu/);
  console.log('PASS CRUD feedback remains visible when a read finishes after a write');
} finally { await browser.close(); }

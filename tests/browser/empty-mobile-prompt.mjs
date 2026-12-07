import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/student/index'));
  await page.waitForFunction(() => location.pathname === '/center/student/index' && document.querySelector('#screen .screen-head'));
  assert.doesNotMatch(await page.locator('#screen').innerText(), /nhập dữ liệu để thử/i);
  const create = page.locator('#add-student');
  await create.waitFor({ state: 'visible' });
  const box = await create.boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `Create action is off screen: ${JSON.stringify(box)}`);
  await create.click();
  const dialog = page.getByRole('heading', { name: 'Thêm học viên' });
  await dialog.waitFor({ state: 'visible' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, 'student screen should not overflow horizontally on mobile');
  console.log('PASS empty student state has a real create action at 390px and does not show demo test-data copy');
} finally { await browser.close(); }

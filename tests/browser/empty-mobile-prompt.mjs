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
  const prompt = page.locator('#screen .empty-data-prompt .empty-data-trigger');
  await prompt.waitFor();
  const box = await prompt.boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `Prompt is off screen: ${JSON.stringify(box)}`);
  await prompt.click();
  await page.locator('.modal-backdrop').first().waitFor();
  console.log('PASS empty data CTA is visible and opens entry form at 390px');
} finally { await browser.close(); }

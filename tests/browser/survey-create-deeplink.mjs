import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-survey-create-'));
const password = 'survey-disposable-test';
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
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.url().startsWith(base) && response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`); });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.goto(`${base}/survey/create_survey`);
  const form = page.locator('#survey-create-form');
  await form.waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-create.png'), fullPage: true });
  }
  await form.locator('[name=name]').fill('Khảo sát QA');
  await form.locator('[name=due_date]').fill('2026-12-31');
  await form.getByRole('button', { name: 'Lưu khảo sát' }).click();
  await page.waitForURL(`${base}/survey`);
  const row = page.locator('#screen tr').filter({ hasText: 'Khảo sát QA' });
  await row.waitFor();
  await row.getByRole('button', { name: 'Mở' }).click();
  await page.locator('#survey-builder-title').getByText('Khảo sát QA').waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'survey-builder.png'), fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('PASS survey create deep link, save, list and open builder; clean browser errors');
} finally {
  await browser?.close();
  server.kill('SIGINT');
  rmSync(dir, { recursive: true, force: true });
}

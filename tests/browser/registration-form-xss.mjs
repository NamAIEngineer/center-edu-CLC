import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');

const browser = await chromium.launch({headless: true});
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const suffix = Date.now();
  const branchId = await page.evaluate(async suffix => (await api('/api/branch-manager/branches', {method:'POST', body:{code:`XSS-BR-${suffix}`,name:'XSS Test Center'}})).data.id, suffix);
  const courseId = await page.evaluate(async suffix => (await api('/api/courses', {method:'POST', body:{code:`XSS-${suffix}`,name:`English QA ${suffix}`}})).data.id, suffix);

  // Payload mirrors the Codex-reported bypass: an element outside the
  // allowlist (<foo>) wraps a disallowed element with an inline handler
  // (<img onerror>). The old sanitizer unwrapped <foo> without re-scanning
  // the promoted children, letting the <img> through unfiltered. It also
  // covers nested unwrap (two levels), scheme-based href bypasses
  // (javascript:, including whitespace/case variants, and data:), and an
  // inert <script> tag.
  const formId = await page.evaluate(async ({suffix, branchId}) => (await api('/api/generated/screens', {method:'POST', body:{route:'/crm/event2/index', data:{
    fullname: `XSS form ${suffix}`,
    description: 'xss regression',
    start_at: '2026-11-01',
    number_of_people: 100,
    status: '1',
    branch_id: branchId,
    content: '<foo><img src=x onerror="window.__xss_img=true"></foo>' +
      '<bar><baz><svg onload="window.__xss_svg=true"></svg></baz></bar>' +
      '<p>Link labels: ' +
      '<a href="javascript:window.__xss_js=true">js-link</a> ' +
      '<a href="&#9;javascript:window.__xss_js_tab=true">tab-bypass</a> ' +
      '<a href="JaVaScRiPt:window.__xss_js_case=true">case-bypass</a> ' +
      '<a href="data:text/html,bad">data-link</a> ' +
      '<a href="https://example.com">safe-link</a> ' +
      '<a href="/relative/path">relative-link</a></p>' +
      '<script>window.__xss_script=true<\/script>',
  }}})).data.id, {suffix, branchId});

  const publicPage = await browser.newPage();
  publicPage.setDefaultTimeout(10000);
  const xssFlags = [];
  publicPage.on('dialog', dialog => { xssFlags.push('dialog:'+dialog.message()); dialog.dismiss(); });
  await publicPage.goto(`${base}/get_form_register/${formId}`);
  await publicPage.getByRole('heading', {name:`XSS form ${suffix}`}).waitFor();
  await publicPage.locator('#registration-form:not([hidden])').waitFor();
  await publicPage.locator(`[name="course_id"] option[value="${courseId}"]`).waitFor({state:'attached'});

  const result = await publicPage.evaluate(() => ({
    xss_img: window.__xss_img, xss_svg: window.__xss_svg,
    xss_js: window.__xss_js, xss_js_tab: window.__xss_js_tab, xss_js_case: window.__xss_js_case,
    xss_script: window.__xss_script,
    contentHtml: document.getElementById('form-content')?.innerHTML || '',
  }));

  assert.equal(result.xss_img, undefined, 'img onerror inside a disallowed wrapper must not fire');
  assert.equal(result.xss_svg, undefined, 'svg onload nested two levels deep must not fire');
  assert.equal(result.xss_js, undefined, 'javascript: href must not fire');
  assert.equal(result.xss_js_tab, undefined, 'tab-obfuscated javascript: href must not fire');
  assert.equal(result.xss_js_case, undefined, 'mixed-case javascript: href must not fire');
  assert.equal(result.xss_script, undefined, '<script> content must not execute');
  assert.equal(xssFlags.length, 0, `no dialogs expected, got: ${xssFlags.join(', ')}`);
  assert.ok(!/onerror|onload|<script/i.test(result.contentHtml), `sanitized output must not retain handlers: ${result.contentHtml}`);
  assert.ok(!/javascript:|data:/i.test(result.contentHtml), `sanitized output must not retain unsafe url schemes: ${result.contentHtml}`);
  assert.match(result.contentHtml, /href="https:\/\/example\.com"/, 'http(s) links must be preserved');
  assert.match(result.contentHtml, /href="\/relative\/path"/, 'relative links must be preserved');
  const screenshotPath = process.env.CENTER_EDU_TEST_SCREENSHOT;
  if (screenshotPath) {
    mkdirSync(dirname(screenshotPath), { recursive: true });
    await publicPage.screenshot({ path: screenshotPath, fullPage: true });
  }
  console.log('PASS registration form content XSS: nested unwrap and href scheme bypasses are sanitized');
} finally {
  await browser.close();
}

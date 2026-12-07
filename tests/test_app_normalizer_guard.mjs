import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

// Opt-in browser regression against a disposable local server. Dependencies and
// synthetic login are supplied by the caller; this test never starts a server.
test('class-owned real controls survive normalization; unmarked screens retain fallback', { skip: !process.env.CENTER_EDU_TEST_BROWSER_MODULE }, async () => {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CENTER_EDU_TEST_BROWSER_EXE });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.CENTER_EDU_TEST_BASE);
    await page.locator('input[name="login"]').fill('admin');
    await page.locator('input[type="password"]').fill(process.env.CENTER_EDU_TEST_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(700);
    await page.goto(process.env.CENTER_EDU_TEST_BASE + '/training/class', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
    const result = await page.evaluate(async () => {
      const screen = document.querySelector('#screen');
      const controls = [...screen.querySelectorAll('.filter-strip input,.filter-strip select')];
      const snapshot = control => JSON.stringify({ name: control.name, type: control.type, value: control.value, options: control.options ? [...control.options].map(o => [o.value, o.textContent, o.selected, o.disabled]) : null });
      const before = controls.map(snapshot);
      let eventCount = 0;
      controls[0].addEventListener('normalizer-regression', () => eventCount++);
      const original = observedSpec;
      let calls = 0;
      observedSpec = async () => { calls++; return { filters: [] }; };
      try {
        await normalizeObservedControls(screen, '/training/class');
        const after = [...screen.querySelectorAll('.filter-strip input,.filter-strip select')];
        const preserved = controls.length === after.length && controls.every((control, index) => control === after[index] && before[index] === snapshot(control));
        after[0].dispatchEvent(new Event('normalizer-regression'));
        const ownedCalls = calls;
        delete screen.dataset.trainingObservedRoute;
        const fallback = document.createElement('div');
        await normalizeObservedControls(fallback, '/training/class');
        return { semanticKeys: [...screen.querySelectorAll('[data-class-filter]')].map(control => control.dataset.classFilter), preserved, eventCount, ownedCalls, fallbackCalls: calls };
      } finally { observedSpec = original; }
    });
    assert.deepEqual(result.semanticKeys, ['status', 'course_id', 'q', 'manager', 'study_status', 'teacher', 'start_from', 'start_to', 'end_from', 'end_to']);
    assert.equal(result.preserved, true);
    assert.equal(result.eventCount, 1);
    assert.equal(result.ownedCalls, 0);
    assert.equal(result.fallbackCalls, 1);
  } finally { await browser.close(); }
});

test('assessment screens keep only their demo-matched route-owned filters', { skip: !process.env.CENTER_EDU_TEST_BROWSER_MODULE }, async () => {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CENTER_EDU_TEST_BROWSER_EXE });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.CENTER_EDU_TEST_BASE);
    await page.locator('input[name="login"]').fill('admin');
    await page.locator('input[type="password"]').fill(process.env.CENTER_EDU_TEST_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(700);

    for (const [route, expected] of [
      ['/training/daily-evaluation-v2', { selects: 3, inputs: 0 }],
      ['/training/test', { selects: 3, inputs: 1 }],
      ['/training/homework', { selects: 4, inputs: 0 }],
    ]) {
      await page.goto(process.env.CENTER_EDU_TEST_BASE + route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);
      const before = await page.evaluate(() => {
        const strip = document.querySelector('#screen .training-observed-filters');
        return {
          marker: document.querySelector('#screen')?.dataset.trainingObservedRoute,
          selects: strip?.querySelectorAll('select').length ?? 0,
          inputs: strip?.querySelectorAll('input').length ?? 0,
          labels: [...(strip?.querySelectorAll('select,input') || [])].map(control => control.getAttribute('aria-label') || control.getAttribute('placeholder') || control.options?.[control.selectedIndex]?.textContent || ''),
        };
      });
      assert.equal(before.marker, route);
      assert.equal(before.selects, expected.selects, `${route} select count before normalization`);
      assert.equal(before.inputs, expected.inputs, `${route} input count before normalization`);
      if (process.env.CENTER_EDU_TEST_SCREENSHOT_DIR) {
        fs.mkdirSync(process.env.CENTER_EDU_TEST_SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({ path: path.join(process.env.CENTER_EDU_TEST_SCREENSHOT_DIR, `${route.split('/').at(-1)}-filters.png`), fullPage: true });
      }
      const after = await page.evaluate(async route => {
        const screen = document.querySelector('#screen');
        const strip = screen.querySelector('.training-observed-filters');
        const signature = () => [...strip.querySelectorAll('select,input')].map(control => `${control.tagName}:${control.getAttribute('aria-label') || control.getAttribute('placeholder') || control.options?.[control.selectedIndex]?.textContent || ''}`).join('|');
        const original = observedSpec;
        let calls = 0;
        observedSpec = async () => { calls++; return { filters: [{ kind: 'input', placeholder: 'Tìm...' }] }; };
        try {
          const beforeSignature = signature();
          await normalizeObservedControls(screen, route);
          return { calls, beforeSignature, afterSignature: signature() };
        } finally { observedSpec = original; }
      }, route);
      assert.equal(after.calls, 0, `${route} should not request generic observed filters`);
      assert.equal(after.afterSignature, after.beforeSignature, `${route} controls should remain stable`);
    }
  } finally { await browser.close(); }
});

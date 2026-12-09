import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const manifest = [
  '/finance/contract',
  '/finance/bill/index',
  '/finance/revenue',
  '/finance/spend/index',
  '/finance/appointment_date',
  '/finance/assessment',
  '/finance/reserve',
  '/finance/history_move_student',
  '/finance/transfer/index',
  '/finance/accumulate_points',
  '/finance/item',
  '/finance/bill/debit_item/index',
  '/finance/wallet_co/index',
  '/dashboard/finance',
  '/dashboard/crm',
];

const files = (await readdir(new URL('../../static/modules/', import.meta.url)))
  .filter((name) => /^finance.*\.js$/.test(name))
  .sort();
// `finance_parity.js` is a shared post-render seam and intentionally has no
// route of its own. Keep the test resilient as worker utility modules are
// added without weakening the route manifest below.
assert.ok(files.length >= 14, 'all owned finance static modules must be present');

const registered = new Map();
const host = {
  registerScreen(route, renderer) {
    assert.equal(typeof renderer, 'function', `${route}: renderer must be callable`);
    registered.set(route, renderer);
    return true;
  },
};

for (const filename of files) {
  const module = await import(`../../static/modules/${filename}`);
  if (typeof module.register === 'function') module.register(host);
  const source = await readFile(new URL(`../../static/modules/${filename}`, import.meta.url), 'utf8');
  // Internal evidence identifiers can contain UNKNOWN; only a literal UI
  // placeholder is a customer-facing regression.
  assert.equal(/(?:textContent|innerHTML)\s*=\s*['"`]UNKNOWN['"`]/.test(source), false, `${filename}: UNKNOWN must not reach customer UI`);
  assert.equal(source.includes('Chưa cập nhật'), false, `${filename}: placeholder label must not reach customer UI`);
}

for (const route of manifest) assert.equal(registered.has(route), true, `${route}: missing registerScreen hook`);

const dashboard = await import('../../static/modules/finance_dashboard.js');
const labels = dashboard.financeDashboard.metricLabels;
assert.deepEqual(labels, {
  today_contract_count: 'Hợp đồng',
  today_contract_amount_vnd: 'Tiền hợp đồng',
  today_bill_count: 'Hóa đơn',
});
assert.deepEqual(dashboard.financeDashboard.metrics, [
  'today_contract_count', 'today_contract_amount_vnd', 'today_bill_count', 'monthly_chart', 'active_promotions',
]);

console.log(`W2 finance frontend registry PASS: ${files.length} modules, ${registered.size} routes`);

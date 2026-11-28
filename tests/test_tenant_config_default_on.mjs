import assert from 'node:assert/strict';
import test from 'node:test';

import { tenantConfigHtml } from '../static/modules/w6_screen_utils.js';

const catalog = [
  { title: 'Báo cáo mới', route: '/report/training/new' },
  { title: 'Báo cáo đã tắt', route: '/report/training/off' },
  { title: 'Báo cáo trùng', route: '/report/finance/duplicate-a' },
  { title: 'Báo cáo trùng', route: '/report/finance/duplicate-b' },
];

function reportRow(html, title) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return html.match(new RegExp(`<tr class="w6-tenant-report-row"[^>]*data-report-name="${escaped}"[^>]*>[\\s\\S]*?<\\/tr>`))?.[0] || '';
}

test('tenant config reads route-keyed export settings and defaults on', () => {
  const html = tenantConfigHtml(catalog.map(item => ({
    ...item, export_enabled: item.route !== '/report/training/off',
  })), { writable: true, settingsReadable: true });

  const missing = reportRow(html, 'Báo cáo mới');
  const persistedOff = reportRow(html, 'Báo cáo đã tắt');
  assert.match(missing, /data-w6-tenant-toggle[^>]*checked/);
  assert.doesNotMatch(persistedOff, /data-w6-tenant-toggle[^>]*checked/);
});

test('tenant config controls duplicate titles independently by route', () => {
  const html = tenantConfigHtml(catalog, { writable: true, settingsReadable: true });
  const duplicateRows = [...html.matchAll(/<tr class="w6-tenant-report-row"[^>]*data-report-name="Báo cáo trùng"[^>]*>[\s\S]*?<\/tr>/g)].map((match) => match[0]);
  assert.equal(duplicateRows.length, 2);
  for (const row of duplicateRows) {
    assert.match(row, /data-w6-tenant-toggle[^>]*checked/);
    assert.doesNotMatch(row, /data-w6-tenant-toggle disabled/);
  }
  assert.match(html, /data-w6-tenant-master="true"[^>]*checked/);
  assert.match(html, /<thead>[\s\S]*<th colspan="2"><strong>Tất cả<\/strong><\/th>/);
});

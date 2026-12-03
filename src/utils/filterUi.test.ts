import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFilterSummaryText,
  countActiveFilters,
  formatFilterDateRangeSummary,
  getDashboardPresetLabel,
  getDatePresetLabel,
} from './filterUi';

test('getDatePresetLabel maps standard date presets cleanly', () => {
  assert.equal(getDatePresetLabel('today'), 'Hari Ini');
  assert.equal(getDatePresetLabel('7days'), '7 Hari');
  assert.equal(getDatePresetLabel('month'), 'Bulan Ini');
  assert.equal(getDatePresetLabel('custom'), 'Range Tanggal');
});

test('getDashboardPresetLabel maps dashboard presets cleanly', () => {
  assert.equal(getDashboardPresetLabel('day'), 'Hari Ini');
  assert.equal(getDashboardPresetLabel('week'), '7 Hari Terakhir');
  assert.equal(getDashboardPresetLabel('month'), 'Bulan Ini');
  assert.equal(getDashboardPresetLabel('year'), 'Tahun Ini');
  assert.equal(getDashboardPresetLabel('custom'), 'Range Tanggal');
});

test('formatFilterDateRangeSummary handles empty, single-day, open-ended, and multi-day ranges', () => {
  assert.equal(formatFilterDateRangeSummary('', ''), 'Semua Tanggal');
  const single = formatFilterDateRangeSummary('2026-12-03', '2026-12-03');
  assert.ok(single.includes('2026') && !single.includes('–'));

  const multi = formatFilterDateRangeSummary('2026-12-01', '2026-12-03');
  assert.ok(multi.includes('–'));

  assert.ok(formatFilterDateRangeSummary('2026-12-01', '').startsWith('Mulai '));
  assert.ok(formatFilterDateRangeSummary('', '2026-12-03').startsWith('Sampai '));
});

test('buildFilterSummaryText filters falsy/blank parts and joins with middle dot', () => {
  assert.equal(
    buildFilterSummaryText(['7 Hari', false, null, '  Semua Cabang  ', undefined, '', 'Shift 1']),
    '7 Hari · Semua Cabang · Shift 1'
  );
  assert.equal(buildFilterSummaryText([false, '', null]), '');
});

test('countActiveFilters counts active boolean flags accurately', () => {
  assert.equal(countActiveFilters([]), 0);
  assert.equal(countActiveFilters([false, false, false]), 0);
  assert.equal(countActiveFilters([true, false, true, true]), 3);
});

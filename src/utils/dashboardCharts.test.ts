import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboardProfitPieData } from './dashboardCharts';

test('buildDashboardProfitPieData computes non-overlapping Omzet composition with Laba Kotor & Laba Bersih', () => {
  const res = buildDashboardProfitPieData(
    {
      periodRevenue: 1_000_000,
      periodHpp: 550_000,
      periodOperationalExpense: 200_000,
    },
    'omzet'
  );

  assert.equal(res.hasAnyActivity, true);
  assert.equal(res.canRenderPie, true);
  assert.equal(res.isNetLoss, false);
  assert.equal(res.labaKotor, 450_000);
  assert.equal(res.labaBersih, 250_000);
  assert.equal(res.marginKotorPct, 45);
  assert.equal(res.marginBersihPct, 25);
  assert.equal(res.netShareOfGrossPct, 55.6);
  assert.equal(res.centerLabel, 'Total Omzet');
  assert.equal(res.centerValue, 1_000_000);

  // Slices sum strictly to 100% of Omzet
  assert.deepEqual(
    res.slices.map((s) => ({ key: s.key, value: s.value, percentage: s.percentage })),
    [
      { key: 'labaBersih', value: 250_000, percentage: 25 },
      { key: 'biayaOperasional', value: 200_000, percentage: 20 },
      { key: 'hpp', value: 550_000, percentage: 55 },
    ]
  );
});

test('buildDashboardProfitPieData gross mode breaks Laba Kotor into Laba Bersih vs Biaya Operasional', () => {
  const res = buildDashboardProfitPieData(
    {
      periodRevenue: 1_000_000,
      periodHpp: 600_000,
      periodOperationalExpense: 150_000,
    },
    'gross'
  );

  assert.equal(res.canRenderPie, true);
  assert.equal(res.labaKotor, 400_000);
  assert.equal(res.labaBersih, 250_000);
  assert.equal(res.centerLabel, 'Laba Kotor');
  assert.equal(res.centerValue, 400_000);
  assert.deepEqual(
    res.slices.map((s) => ({ key: s.key, value: s.value, percentage: s.percentage })),
    [
      { key: 'labaBersih', value: 250_000, percentage: 62.5 },
      { key: 'biayaOperasional', value: 150_000, percentage: 37.5 },
    ]
  );
});

test('buildDashboardProfitPieData handles zero activity safely without NaN or broken slices', () => {
  const omzetEmpty = buildDashboardProfitPieData(
    { periodRevenue: 0, periodHpp: 0, periodOperationalExpense: 0 },
    'omzet'
  );
  assert.equal(omzetEmpty.hasAnyActivity, false);
  assert.equal(omzetEmpty.canRenderPie, false);
  assert.equal(omzetEmpty.slices.length, 0);
  assert.equal(omzetEmpty.marginKotorPct, 0);
  assert.equal(omzetEmpty.marginBersihPct, 0);

  const grossEmpty = buildDashboardProfitPieData(
    { periodRevenue: 0, periodHpp: 0, periodOperationalExpense: 0 },
    'gross'
  );
  assert.equal(grossEmpty.canRenderPie, false);
  assert.equal(grossEmpty.slices.length, 0);
});

test('buildDashboardProfitPieData keeps pie slices non-negative during net loss or gross loss', () => {
  const netLoss = buildDashboardProfitPieData(
    {
      periodRevenue: 500_000,
      periodHpp: 300_000,
      periodOperationalExpense: 300_000,
    },
    'omzet'
  );

  assert.equal(netLoss.isNetLoss, true);
  assert.equal(netLoss.labaKotor, 200_000);
  assert.equal(netLoss.labaBersih, -100_000);
  assert.equal(netLoss.canRenderPie, true);
  assert.equal(netLoss.centerLabel, 'Total Beban');
  assert.equal(netLoss.centerValue, 600_000);
  assert.ok(netLoss.slices.every((s) => s.value > 0));
  assert.deepEqual(
    netLoss.slices.map((s) => ({ key: s.key, percentage: s.percentage })),
    [
      { key: 'biayaOperasional', percentage: 50 },
      { key: 'hpp', percentage: 50 },
    ]
  );

  const grossLoss = buildDashboardProfitPieData(
    {
      periodRevenue: 200_000,
      periodHpp: 250_000,
      periodOperationalExpense: 50_000,
    },
    'gross'
  );
  assert.equal(grossLoss.isGrossLoss, true);
  assert.equal(grossLoss.isNetLoss, true);
  assert.equal(grossLoss.canRenderPie, false);
  assert.ok(grossLoss.emptyReason);

  const positiveGrossNetLoss = buildDashboardProfitPieData(
    {
      periodRevenue: 500_000,
      periodHpp: 300_000,
      periodOperationalExpense: 300_000,
    },
    'gross'
  );
  assert.equal(positiveGrossNetLoss.isGrossLoss, false);
  assert.equal(positiveGrossNetLoss.isNetLoss, true);
  assert.equal(positiveGrossNetLoss.labaKotor, 200_000);
  assert.equal(positiveGrossNetLoss.canRenderPie, false);
  assert.equal(positiveGrossNetLoss.netShareOfGrossPct, 0);
  assert.ok(positiveGrossNetLoss.emptyReason);
});

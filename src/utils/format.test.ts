import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAngka,
  formatLiveClockWIB,
  formatRupiah,
  formatTransactionNumber,
  getLastNDaysWIB,
  getWIBDashboardPresetRange,
  getWIBDateKey,
  getWIBDatePresetRange,
  getWIBISODate,
  getWIBMonthsInRange,
  isTimestampInWIBDateRange,
  parseRupiahInput,
  sanitizeBranchCode,
} from './format';

test('Rupiah formatting and parsing work accurately', () => {
  assert.equal(formatAngka(15000), '15.000');
  assert.equal(formatRupiah(15000), 'Rp 15.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(parseRupiahInput('15.000'), 15000);
  assert.equal(parseRupiahInput('Rp 27.500'), 27500);
  assert.equal(parseRupiahInput(''), 0);
});

test('WIB (Asia/Jakarta) date keys handle UTC midnight boundary properly', () => {
  // 2026-11-24T18:00:00Z is 2026-11-25 01:00 WIB (+07:00)
  const utcEvening = new Date('2026-11-24T18:00:00Z');
  assert.equal(getWIBDateKey(utcEvening), '20261125');
  assert.equal(getWIBISODate(utcEvening), '2026-11-25');

  const days = getLastNDaysWIB(7, utcEvening);
  assert.equal(days.length, 7);
  assert.equal(days[0].isoDate, '2026-11-19');
  assert.equal(days[6].isoDate, '2026-11-25');

  assert.equal(isTimestampInWIBDateRange(utcEvening, '2026-11-25', '2026-11-25'), true);
  assert.equal(isTimestampInWIBDateRange(utcEvening, '2026-11-24', '2026-11-24'), false);
});

test('Transaction number and branch code formatting', () => {
  assert.equal(sanitizeBranchCode('jkt-1'), 'JKT');
  assert.equal(formatTransactionNumber('jkt', '20261125', 1), 'HC-JKT-20261125-0001');
  assert.equal(formatTransactionNumber('BDG', '20261125', 42), 'HC-BDG-20261125-0042');
});

test('Live WIB clock formatting displays accurate HH:MM:SS WIB and date', () => {
  const utcInstant = new Date('2026-11-24T18:05:09Z'); // 2026-11-25 01:05:09 WIB
  const clock = formatLiveClockWIB(utcInstant);
  assert.equal(clock.waktu, '01:05:09 WIB');
  assert.match(clock.tanggal, /25.*Nov.*2026/);
});

test('WIB date preset ranges compute today, 7days, and month accurately', () => {
  const ref = new Date('2026-11-24T18:05:09Z'); // 2026-11-25 WIB
  assert.deepEqual(getWIBDatePresetRange('today', ref), {
    startDate: '2026-11-25',
    endDate: '2026-11-25',
  });
  assert.deepEqual(getWIBDatePresetRange('7days', ref), {
    startDate: '2026-11-19',
    endDate: '2026-11-25',
  });
  assert.deepEqual(getWIBDatePresetRange('month', ref), {
    startDate: '2026-11-01',
    endDate: '2026-11-25',
  });
});

test('WIB dashboard presets compute day, week, month, year and monthly buckets', () => {
  const ref = new Date('2026-11-24T18:05:09Z'); // 2026-11-25 WIB
  assert.deepEqual(getWIBDashboardPresetRange('day', ref), {
    startDate: '2026-11-25',
    endDate: '2026-11-25',
  });
  assert.deepEqual(getWIBDashboardPresetRange('week', ref), {
    startDate: '2026-11-19',
    endDate: '2026-11-25',
  });
  assert.deepEqual(getWIBDashboardPresetRange('month', ref), {
    startDate: '2026-11-01',
    endDate: '2026-11-25',
  });
  assert.deepEqual(getWIBDashboardPresetRange('year', ref), {
    startDate: '2026-01-01',
    endDate: '2026-11-25',
  });

  const months = getWIBMonthsInRange('2026-01-01', '2026-11-25');
  assert.equal(months.length, 11);
  assert.equal(months[0].monthKey, '2026-01');
  assert.equal(months[10].monthKey, '2026-11');
});

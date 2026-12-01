import test from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../types/index';
import {
  computeShiftOmzetSummary,
  getDefaultShiftForDate,
  getShiftLabel,
  resolveTransactionShift,
} from './shift';

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx-1',
    nomorTransaksi: 'HC-PST-20261130-0001',
    branchId: 'b1',
    kasirId: 'k1',
    kasirNama: 'Kasir A',
    items: [],
    total: 25000,
    metodeBayar: 'Cash',
    uangDiterima: 25000,
    kembalian: 0,
    status: 'selesai',
    createdAt: new Date('2026-11-30T03:00:00Z'), // 10:00 WIB
    ...overrides,
  };
}

test('getDefaultShiftForDate resolves Shift 1 (Pagi-Sore) and Shift 2 (Sore-Pagi) by WIB hour', () => {
  // 08:00 WIB = 01:00 UTC -> Shift 1
  assert.equal(getDefaultShiftForDate(new Date('2026-11-30T01:00:00Z')), 'shift1');
  // 16:30 WIB = 09:30 UTC -> Shift 1
  assert.equal(getDefaultShiftForDate(new Date('2026-11-30T09:30:00Z')), 'shift1');
  // 17:00 WIB = 10:00 UTC -> Shift 2
  assert.equal(getDefaultShiftForDate(new Date('2026-11-30T10:00:00Z')), 'shift2');
  // 02:00 WIB = 19:00 UTC prev day -> Shift 2
  assert.equal(getDefaultShiftForDate(new Date('2026-11-29T19:00:00Z')), 'shift2');
});

test('resolveTransactionShift prefers explicit shift and falls back to WIB timestamp', () => {
  assert.equal(
    resolveTransactionShift(makeTx({ shift: 'shift2', createdAt: new Date('2026-11-30T02:00:00Z') })),
    'shift2'
  );
  assert.equal(
    resolveTransactionShift(makeTx({ shift: undefined, createdAt: new Date('2026-11-30T02:00:00Z') })),
    'shift1'
  );
  assert.equal(
    resolveTransactionShift(makeTx({ shift: undefined, createdAt: new Date('2026-11-30T13:00:00Z') })),
    'shift2'
  );
  assert.equal(getShiftLabel('shift1'), 'Shift 1 (Pagi - Sore)');
  assert.equal(getShiftLabel('shift2'), 'Shift 2 (Sore - Pagi)');
});

test('computeShiftOmzetSummary totals completed transactions per shift and excludes cancelled ones', () => {
  const txs: Transaction[] = [
    makeTx({ id: 't1', shift: 'shift1', total: 60000, status: 'selesai' }),
    makeTx({ id: 't2', shift: 'shift1', total: 40000, status: 'selesai' }),
    makeTx({ id: 't3', shift: 'shift2', total: 100000, status: 'selesai' }),
    makeTx({ id: 't4', shift: 'shift2', total: 500000, status: 'dibatalkan' }),
  ];

  const summary = computeShiftOmzetSummary(txs);
  assert.equal(summary.shift1.omzet, 100000);
  assert.equal(summary.shift1.count, 2);
  assert.equal(summary.shift1.percentage, 50);

  assert.equal(summary.shift2.omzet, 100000);
  assert.equal(summary.shift2.count, 1);
  assert.equal(summary.shift2.percentage, 50);

  assert.equal(summary.totalOmzet, 200000);
  assert.equal(summary.totalCount, 3);
});

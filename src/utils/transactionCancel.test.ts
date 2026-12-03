import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppUser, Branch, Transaction } from '../types/index';
import { computeDashboardStats, computeProfitLossStats } from './pos';
import { computeShiftOmzetSummary } from './shift';
import {
  canActorCancelTransaction,
  filterTransactionsByStatus,
  MAX_CANCEL_REASON_LENGTH,
  summarizeTransactionCounts,
  validateCancelReason,
} from './transactionCancel';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    nomorTransaksi: 'HC-PST-20261202-0001',
    branchId: 'b1',
    kasirId: 'kasir-1',
    kasirNama: 'Rina',
    shift: 'shift1',
    items: [
      {
        menuId: 'm1',
        nama: 'Ayam Geprek Original',
        harga: 15000,
        qty: 2,
        levelPedas: 'Level 1',
        catatan: '',
        subtotal: 30000,
      },
    ],
    total: 30000,
    metodeBayar: 'Cash',
    uangDiterima: 50000,
    kembalian: 20000,
    status: 'selesai',
    createdAt: new Date('2026-12-02T03:00:00Z'), // 10:00 WIB
    ...overrides,
  };
}

function makeUser(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'u1',
    nama: 'Budi',
    email: 'budi@herochicken.id',
    role: 'kasir',
    branchId: 'b1',
    status: 'aktif',
    ...overrides,
  };
}

test('validateCancelReason trims whitespace and enforces non-empty and max length', () => {
  assert.deepEqual(validateCancelReason('   '), {
    valid: false,
    cleanReason: '',
    error: 'Alasan pembatalan wajib diisi.',
  });

  const valid = validateCancelReason('  Salah input jumlah pesanan  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.cleanReason, 'Salah input jumlah pesanan');

  const tooLong = validateCancelReason('a'.repeat(MAX_CANCEL_REASON_LENGTH + 1));
  assert.equal(tooLong.valid, false);
  assert.match(tooLong.error ?? '', /300 karakter/);
});

test('canActorCancelTransaction allows active admin and branch-matched kasir, and blocks invalid cases', () => {
  const tx = makeTx({ branchId: 'b1', status: 'selesai' });

  // Active admin can cancel any branch
  assert.equal(
    canActorCancelTransaction(tx, makeUser({ role: 'admin', branchId: '' })).allowed,
    true
  );

  // Active kasir can cancel transaction in own branch (even if recorded by another kasir in same branch)
  assert.equal(
    canActorCancelTransaction(tx, makeUser({ uid: 'kasir-2', role: 'kasir', branchId: 'b1' }))
      .allowed,
    true
  );

  // Active kasir cannot cancel transaction from another branch
  const wrongBranch = canActorCancelTransaction(
    tx,
    makeUser({ role: 'kasir', branchId: 'b2' })
  );
  assert.equal(wrongBranch.allowed, false);
  assert.match(wrongBranch.error ?? '', /cabangnya sendiri/);

  // Inactive user cannot cancel
  assert.equal(
    canActorCancelTransaction(tx, makeUser({ status: 'nonaktif' })).allowed,
    false
  );

  // Already cancelled transaction cannot be cancelled twice
  const alreadyCancelled = makeTx({ status: 'dibatalkan' });
  assert.equal(
    canActorCancelTransaction(alreadyCancelled, makeUser({ role: 'admin' })).allowed,
    false
  );
  assert.equal(
    canActorCancelTransaction(alreadyCancelled, makeUser({ role: 'kasir', branchId: 'b1' })).allowed,
    false
  );
});

test('summarizeTransactionCounts and filterTransactionsByStatus separate selesai and dibatalkan cleanly', () => {
  const txs = [
    makeTx({ id: 't1', status: 'selesai' }),
    makeTx({ id: 't2', status: 'dibatalkan', alasanBatal: 'Salah input' }),
    makeTx({ id: 't3', status: 'selesai' }),
  ];

  assert.deepEqual(summarizeTransactionCounts(txs), {
    completedCount: 2,
    cancelledCount: 1,
    totalCount: 3,
  });
  assert.equal(filterTransactionsByStatus(txs, 'ALL').length, 3);
  assert.deepEqual(
    filterTransactionsByStatus(txs, 'selesai').map((t) => t.id),
    ['t1', 't3']
  );
  assert.deepEqual(
    filterTransactionsByStatus(txs, 'dibatalkan').map((t) => t.id),
    ['t2']
  );
});

test('Cancelling a transaction removes its amount from shift, dashboard, and profit/loss omzet', () => {
  const refDate = new Date('2026-12-02T05:00:00Z'); // 12:00 WIB
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
  ];

  const tx1 = makeTx({ id: 't1', total: 45000, status: 'selesai', shift: 'shift1' });
  const tx2Active = makeTx({
    id: 't2',
    total: 55000,
    status: 'selesai',
    shift: 'shift2',
    items: [
      {
        menuId: 'm1',
        nama: 'Ayam Geprek Original',
        harga: 15000,
        qty: 3,
        levelPedas: 'Level 2',
        catatan: '',
        subtotal: 55000,
      },
    ],
  });

  // Before cancellation: total omzet = 100.000
  const beforeShift = computeShiftOmzetSummary([tx1, tx2Active]);
  assert.equal(beforeShift.totalOmzet, 100000);
  assert.equal(beforeShift.totalCount, 2);

  // After kasir/admin cancels tx2: status becomes 'dibatalkan'
  const tx2Cancelled: Transaction = {
    ...tx2Active,
    status: 'dibatalkan',
    alasanBatal: 'Pelanggan batal bayar',
    dibatalkanOleh: 'Kasir Rina',
  };

  const afterList = [tx1, tx2Cancelled];
  const afterShift = computeShiftOmzetSummary(afterList);
  assert.equal(afterShift.totalOmzet, 45000);
  assert.equal(afterShift.totalCount, 1);
  assert.equal(afterShift.shift2.omzet, 0);
  assert.equal(afterShift.shift2.count, 0);

  const dashboard = computeDashboardStats(
    afterList,
    branches,
    [],
    refDate,
    [],
    '2026-12-02',
    '2026-12-02'
  );
  assert.equal(dashboard.periodRevenue, 45000);
  assert.equal(dashboard.periodCount, 1);
  assert.equal(dashboard.topMenus[0].qty, 2);

  const pl = computeProfitLossStats(
    afterList,
    [],
    branches,
    '2026-12-02',
    '2026-12-02',
    'ALL'
  );
  assert.equal(pl.totalOmzet, 45000);
  assert.equal(pl.labaBersih, 45000);
});

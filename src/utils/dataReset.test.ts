import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkArray,
  EMPTY_OPERATIONAL_RESET_COUNTS,
  formatOperationalResetSummary,
  getTotalOperationalResetCount,
  isOperationalResetConfirmationValid,
  shouldDeleteUserOnOperationalReset,
} from './dataReset';

test('shouldDeleteUserOnOperationalReset preserves all admins and actor, deletes kasir/non-admin users', () => {
  assert.equal(
    shouldDeleteUserOnOperationalReset({ uid: 'admin-1', role: 'admin' }, 'admin-1'),
    false
  );
  assert.equal(
    shouldDeleteUserOnOperationalReset({ uid: 'admin-2', role: 'admin' }, 'admin-1'),
    false
  );
  assert.equal(
    shouldDeleteUserOnOperationalReset({ uid: 'kasir-1', role: 'kasir' }, 'admin-1'),
    true
  );
  assert.equal(
    shouldDeleteUserOnOperationalReset({ uid: 'staff-1', role: 'staff' }, 'admin-1'),
    true
  );
});

test('isOperationalResetConfirmationValid requires exact HAPUS DATA keyword (case/whitespace insensitive)', () => {
  assert.equal(isOperationalResetConfirmationValid('HAPUS DATA'), true);
  assert.equal(isOperationalResetConfirmationValid('  hapus data  '), true);
  assert.equal(isOperationalResetConfirmationValid('HAPUS'), false);
  assert.equal(isOperationalResetConfirmationValid(''), false);
});

test('getTotalOperationalResetCount and formatOperationalResetSummary summarize deleted entities accurately', () => {
  assert.equal(getTotalOperationalResetCount(EMPTY_OPERATIONAL_RESET_COUNTS), 0);
  assert.match(
    formatOperationalResetSummary(EMPTY_OPERATIONAL_RESET_COUNTS),
    /Database sudah bersih.*Akun admin, daftar menu, dan pengaturan brand tetap dipertahankan/
  );

  const counts = {
    branches: 2,
    kasirUsers: 3,
    transactions: 15,
    counters: 2,
    stocks: 8,
    expenses: 4,
    attendances: 5,
    cleanlinessAttendances: 6,
    images: 1,
    auditLogs: 20,
  };
  assert.equal(getTotalOperationalResetCount(counts), 66);
  const summary = formatOperationalResetSummary(counts);
  assert.match(summary, /66 data/);
  assert.match(summary, /2 cabang/);
  assert.match(summary, /3 kasir/);
  assert.match(summary, /15 transaksi/);
  assert.match(summary, /5 absensi/);
  assert.match(summary, /6 absensi kebersihan/);
  assert.match(summary, /Akun admin, daftar menu, dan pengaturan brand tetap dipertahankan/);
});

test('chunkArray splits large batch references cleanly', () => {
  const items = Array.from({ length: 850 }, (_, idx) => idx);
  const chunks = chunkArray(items, 400);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 400);
  assert.equal(chunks[1].length, 400);
  assert.equal(chunks[2].length, 50);
});

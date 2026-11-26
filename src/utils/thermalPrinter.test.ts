import test from 'node:test';
import assert from 'node:assert/strict';
import type { Branch, BrandSettings, Transaction } from '../types/index';
import {
  buildEscPosReceipt,
  buildRawBtUrl,
  formatReceiptPair,
  getColumnsForPaper,
  sanitizeEscPosText,
  translateBluetoothError,
  wrapReceiptText,
} from './thermalPrinter';

const SAMPLE_BRAND: BrandSettings = {
  namaBrand: 'Hero Chicken',
  tagline: 'Pedasnya Bikin Nagih!',
  alamatPusat: 'Jl. Merdeka No. 1',
  kontak: '0812-3456-7890',
  footerStruk: 'Terima kasih sudah berbelanja!',
  logo: '',
};

const SAMPLE_BRANCH: Branch = {
  id: 'branch-1',
  nama: 'Cabang Kemang',
  kode: 'KMG',
  alamat: 'Jl. Kemang Raya No. 88 Jakarta Selatan',
  status: 'aktif',
};

const SAMPLE_TX: Transaction = {
  id: 'tx-1',
  nomorTransaksi: 'HC-KMG-20261126-0001',
  branchId: 'branch-1',
  branchNama: 'Cabang Kemang',
  kasirId: 'kasir-1',
  kasirNama: 'Budi Santoso',
  items: [
    {
      menuId: 'm1',
      nama: 'Paket Geprek Komplit Extra',
      harga: 25000,
      qty: 2,
      subtotal: 50000,
      levelPedas: 'Level 3',
      catatan: 'Sambal dipisah',
    },
  ],
  total: 50000,
  metodeBayar: 'Cash',
  uangDiterima: 100000,
  kembalian: 50000,
  status: 'selesai',
  createdAt: new Date('2026-11-26T05:30:00Z'),
};

test('paper width column counts match 58mm (32) and 80mm (48) standards', () => {
  assert.equal(getColumnsForPaper('58mm'), 32);
  assert.equal(getColumnsForPaper('80mm'), 48);
});

test('sanitizeEscPosText strips non-ASCII characters and normalizes NBSP/dots', () => {
  assert.equal(sanitizeEscPosText('Rp\u00A025.000 · Level 3 — Pedas'), 'Rp 25.000 - Level 3 - Pedas');
});

test('formatReceiptPair aligns left and right cleanly or wraps gracefully', () => {
  const exact = formatReceiptPair('TOTAL', 'Rp 50.000', 32);
  assert.equal(exact.length, 1);
  assert.equal(exact[0].length, 32);
  assert.ok(exact[0].startsWith('TOTAL'));
  assert.ok(exact[0].endsWith('Rp 50.000'));

  const longLines = formatReceiptPair('Nama Item Sangat Panjang Sekali Untuk Struk', 'Rp 150.000', 32);
  assert.ok(longLines.length >= 2);
  assert.ok(longLines.every((l) => l.length <= 32));
});

test('wrapReceiptText wraps text cleanly within column limits', () => {
  const lines = wrapReceiptText('Jl. Kemang Raya No. 88 Jakarta Selatan', 20);
  assert.ok(lines.length >= 2);
  assert.ok(lines.every((l) => l.length <= 20));
});

test('buildEscPosReceipt generates valid ESC/POS initialization, content, and cut commands', () => {
  const bytes58 = buildEscPosReceipt(SAMPLE_TX, SAMPLE_BRAND, SAMPLE_BRANCH, '58mm');
  assert.ok(bytes58 instanceof Uint8Array);
  // Starts with ESC @ (0x1B 0x40)
  assert.equal(bytes58[0], 0x1b);
  assert.equal(bytes58[1], 0x40);
  // Ends with partial cut GS V 66 0 (0x1D 0x56 0x42 0x00)
  const len = bytes58.length;
  assert.deepEqual(Array.from(bytes58.slice(len - 4)), [0x1d, 0x56, 0x42, 0x00]);

  const decoded = new TextDecoder('ascii').decode(bytes58);
  assert.ok(decoded.includes('HERO CHICKEN'));
  assert.ok(decoded.includes('Cabang Kemang'));
  assert.ok(decoded.includes('HC-KMG-20261126-0001'));
  assert.ok(decoded.includes('Paket Geprek Komplit Extra'));
  assert.ok(decoded.includes('Level 3'));
  assert.ok(decoded.includes('Catatan: Sambal dipisah'));
  assert.ok(decoded.includes('Rp 50.000'));
  assert.ok(decoded.includes('Terima kasih sudah berbelanja!'));

  // RawBT URL uses base64 prefix
  const rawbt = buildRawBtUrl(bytes58);
  assert.ok(rawbt.startsWith('rawbt:base64,'));
});

test('translateBluetoothError returns actionable Indonesian error messages', () => {
  const cancelled = new Error('User cancelled');
  cancelled.name = 'NotFoundError';
  assert.ok(translateBluetoothError(cancelled).includes('dibatalkan'));

  const blocked = new Error('Permissions policy violation: bluetooth is disallowed');
  blocked.name = 'SecurityError';
  assert.ok(translateBluetoothError(blocked).includes('Cetak Sistem'));
});

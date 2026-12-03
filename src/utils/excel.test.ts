import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildExpensesExcelRows,
  buildProfitLossExcelSheets,
  buildTransactionsExcelRows,
  createExcelWorkbook,
} from './excel';
import { computeProfitLossStats } from './pos';
import type { Branch, Expense, Transaction } from '../types/index';

test('Excel builders generate valid .xlsx workbooks for transactions, expenses, and profit-loss', () => {
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
  ];
  const transactions: Transaction[] = [
    {
      id: 't1',
      nomorTransaksi: 'HC-PST-20261125-0001',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [
        { menuId: 'm1', nama: 'Ayam Geprek Original', harga: 15000, qty: 2, levelPedas: 'Level 2', catatan: '', subtotal: 30000 },
      ],
      total: 30000,
      metodeBayar: 'Cash',
      uangDiterima: 50000,
      kembalian: 20000,
      status: 'selesai',
      createdAt: new Date('2026-11-25T04:00:00Z'),
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      branchId: 'b1',
      tanggal: new Date('2026-11-25T05:00:00Z'),
      kategori: 'Bahan Baku',
      deskripsi: 'Beli ayam segar',
      nominal: 18000,
      metodeBayar: 'Tunai',
      dibuatOleh: 'k1',
      dibuatOlehNama: 'Budi',
      status: 'aktif',
    },
  ];

  const txRows = buildTransactionsExcelRows(transactions, branches);
  assert.equal(txRows.length, 2);
  assert.equal(txRows[1][0], 'HC-PST-20261125-0001');
  assert.equal(txRows[1][5], 30000);

  const expRows = buildExpensesExcelRows(expenses, branches);
  assert.equal(expRows.length, 2);
  assert.equal(expRows[1][3], 'Beli ayam segar');
  assert.equal(expRows[1][4], 18000);

  const stats = computeProfitLossStats(transactions, expenses, branches, '2026-11-25', '2026-11-25', 'ALL');
  const plSheets = buildProfitLossExcelSheets(stats, '2026-11-25', '2026-11-25');
  assert.equal(plSheets.length, 4);
  assert.equal(plSheets[0].name, 'Laba Rugi Cabang');

  const wb = createExcelWorkbook(plSheets);
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const parsed = XLSX.read(buf, { type: 'buffer' });
  assert.deepEqual(parsed.SheetNames, [
    'Laba Rugi Cabang',
    'Pengeluaran Kategori',
    'Rincian Harian',
    'Laba Kotor per Menu',
  ]);
  const firstSheet = XLSX.utils.sheet_to_json<Array<string | number>>(parsed.Sheets['Laba Rugi Cabang'], { header: 1 });
  assert.equal(firstSheet[0][4], 'HPP (Rp)');
  assert.equal(firstSheet[1][0], 'Cabang Pusat');
  assert.equal(firstSheet[1][3], 30000); // Omzet
  assert.equal(firstSheet[1][4], 0); // HPP (transaksi tanpa snapshot & tanpa menu)
  assert.equal(firstSheet[1][5], 30000); // Laba Kotor
  assert.equal(firstSheet[1][6], 0); // Biaya Operasional
  assert.equal(firstSheet[1][7], 30000); // Laba Bersih
  assert.equal(firstSheet[1][8], 18000); // Pembelian Bahan Baku (info)

  const menuSheet = XLSX.utils.sheet_to_json<Array<string | number>>(parsed.Sheets['Laba Kotor per Menu'], { header: 1 });
  assert.equal(menuSheet[1][0], 'Ayam Geprek Original');
  assert.equal(menuSheet[1][1], 2);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToCart,
  calculateCartTotal,
  calculateCashChange,
  computeDashboardStats,
  computeProfitLossStats,
  exportExpensesToCsv,
  exportProfitLossToCsv,
  exportTransactionsToCsv,
  removeFromCart,
  removeMenuFromCart,
  updateCartNote,
  updateCartQty,
} from './pos';
import type { Branch, Expense, MenuItem, StockItem, Transaction } from '../types/index';

const sampleMenu: MenuItem = {
  id: 'm1',
  nama: 'Ayam Geprek Original',
  kategori: 'Ayam Geprek',
  harga: 15000,
  levelPedasTersedia: ['Level 0', 'Level 1', 'Level 2', 'Level 3'],
  tersedia: true,
};

test('POS cart handles spicy levels, notes, quantities, and totals', () => {
  let cart = addToCart([], sampleMenu, 'Level 2', '');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 1);

  // Adding same menu with same level & note increments qty
  cart = addToCart(cart, sampleMenu, 'Level 2', '');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 2);
  assert.equal(cart[0].subtotal, 30000);

  // Adding same menu with different level creates separate line item
  cart = addToCart(cart, sampleMenu, 'Level 3', 'Pisah sambal');
  assert.equal(cart.length, 2);
  assert.equal(calculateCartTotal(cart), 45000);

  // Update note merges or updates cleanly
  cart = updateCartQty(cart, cart[0].cartKey, -1);
  assert.equal(cart[0].qty, 1);
  assert.equal(calculateCartTotal(cart), 30000);

  cart = updateCartNote(cart, cart[0].cartKey, 'Level 3', 'Pisah sambal');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].qty, 2);

  cart = removeFromCart(cart, cart[0].cartKey);
  assert.equal(cart.length, 0);

  // removeMenuFromCart clears all variants of the selected menu
  const otherMenu: MenuItem = { ...sampleMenu, id: 'm2', nama: 'Es Teh Manis', harga: 5000, levelPedasTersedia: [] };
  let multiCart = addToCart([], sampleMenu, 'Level 1', '');
  multiCart = addToCart(multiCart, sampleMenu, 'Level 3', 'Ekstra sambal');
  multiCart = addToCart(multiCart, otherMenu, '', '');
  assert.equal(multiCart.length, 3);
  multiCart = removeMenuFromCart(multiCart, 'm1');
  assert.equal(multiCart.length, 1);
  assert.equal(multiCart[0].menuId, 'm2');
});

test('Cash change validation rejects insufficient tender', () => {
  assert.deepEqual(calculateCashChange(25000, 20000), { valid: false, kembalian: 0 });
  assert.deepEqual(calculateCashChange(25000, 50000), { valid: true, kembalian: 25000 });
  assert.deepEqual(calculateCashChange(0, 10000), { valid: false, kembalian: 0 });
});

test('Dashboard stats exclude cancelled transactions/expenses and aggregate per branch', () => {
  const refDate = new Date('2026-11-25T05:00:00Z'); // 12:00 WIB on 2026-11-25
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
    { id: 'b2', nama: 'Cabang Selatan', kode: 'SLT', alamat: 'Jl. Raya 2', status: 'nonaktif' },
  ];
  const stocks: StockItem[] = [
    { id: 's1', branchId: 'b1', namaBahan: 'Ayam Fillet', jumlah: 20, satuan: 'kg', status: 'aman' },
    { id: 's2', branchId: 'b1', namaBahan: 'Cabai Rawit', jumlah: 1, satuan: 'kg', status: 'menipis' },
    { id: 's3', branchId: 'b2', namaBahan: 'Minyak Goreng', jumlah: 0, satuan: 'liter', status: 'habis' },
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
    {
      id: 't2',
      nomorTransaksi: 'HC-PST-20261125-0002',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [
        { menuId: 'm1', nama: 'Ayam Geprek Original', harga: 15000, qty: 5, levelPedas: 'Level 3', catatan: '', subtotal: 75000 },
      ],
      total: 75000,
      metodeBayar: 'QRIS',
      uangDiterima: 75000,
      kembalian: 0,
      status: 'dibatalkan',
      alasanBatal: 'Salah input',
      dibatalkanOleh: 'Admin',
      createdAt: new Date('2026-11-25T04:30:00Z'),
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'e1',
      branchId: 'b1',
      tanggal: new Date('2026-11-25T05:00:00Z'),
      kategori: 'Bahan Baku',
      deskripsi: 'Beli cabai rawit',
      nominal: 12000,
      metodeBayar: 'Tunai',
      dibuatOleh: 'k1',
      dibuatOlehNama: 'Budi',
      status: 'aktif',
    },
    {
      id: 'e2',
      branchId: 'b1',
      tanggal: new Date('2026-11-25T05:00:00Z'),
      kategori: 'Lain-lain',
      deskripsi: 'Input salah',
      nominal: 50000,
      metodeBayar: 'Tunai',
      dibuatOleh: 'k1',
      dibuatOlehNama: 'Budi',
      status: 'dibatalkan',
      alasanBatal: 'Dobel input',
      dibatalkanOleh: 'Admin',
    },
  ];

  const stats = computeDashboardStats(transactions, branches, stocks, refDate, expenses);
  assert.equal(stats.todayRevenue, 30000);
  assert.equal(stats.todayExpense, 12000);
  assert.equal(stats.todayProfit, 18000);
  assert.equal(stats.todayCount, 1);
  assert.equal(stats.activeBranchCount, 1);
  assert.equal(stats.lowStockCount, 2);
  assert.equal(stats.topMenus[0].qty, 2);

  const csv = exportTransactionsToCsv(transactions, branches);
  assert.match(csv, /HC-PST-20261125-0001/);
  assert.match(csv, /Cabang Pusat/);
  assert.match(csv, /Salah input/);
});

test('Profit/loss stats compute branch comparison, categories, daily series, and CSV exports', () => {
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
    { id: 'b2', nama: 'Cabang Timur', kode: 'TMR', alamat: 'Jl. Timur 2', status: 'aktif' },
  ];
  const transactions: Transaction[] = [
    {
      id: 't1',
      nomorTransaksi: 'HC-PST-20261124-0001',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [{ menuId: 'm1', nama: 'Ayam Geprek Original', harga: 15000, qty: 4, levelPedas: 'Level 1', catatan: '', subtotal: 60000 }],
      total: 60000,
      metodeBayar: 'Cash',
      uangDiterima: 60000,
      kembalian: 0,
      status: 'selesai',
      createdAt: new Date('2026-11-24T05:00:00Z'),
    },
    {
      id: 't2',
      nomorTransaksi: 'HC-TMR-20261125-0001',
      branchId: 'b2',
      kasirId: 'k2',
      kasirNama: 'Sari',
      items: [{ menuId: 'm1', nama: 'Ayam Geprek Original', harga: 15000, qty: 2, levelPedas: 'Level 0', catatan: '', subtotal: 30000 }],
      total: 30000,
      metodeBayar: 'QRIS',
      uangDiterima: 30000,
      kembalian: 0,
      status: 'selesai',
      createdAt: new Date('2026-11-25T05:00:00Z'),
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      branchId: 'b1',
      tanggal: new Date('2026-11-24T05:00:00Z'),
      kategori: 'Bahan Baku',
      deskripsi: 'Beli ayam segar',
      nominal: 25000,
      metodeBayar: 'Tunai',
      dibuatOleh: 'k1',
      dibuatOlehNama: 'Budi',
      status: 'aktif',
    },
    {
      id: 'e2',
      branchId: 'b2',
      tanggal: new Date('2026-11-25T05:00:00Z'),
      kategori: 'Listrik/Air/Gas',
      deskripsi: 'Tabung gas 12kg',
      nominal: 45000,
      metodeBayar: 'Transfer',
      dibuatOleh: 'k2',
      dibuatOlehNama: 'Sari',
      status: 'aktif',
    },
    {
      id: 'e3',
      branchId: 'b2',
      tanggal: new Date('2026-11-25T05:00:00Z'),
      kategori: 'Sewa',
      deskripsi: 'Dibatalkan',
      nominal: 100000,
      metodeBayar: 'Transfer',
      dibuatOleh: 'a1',
      dibuatOlehNama: 'Admin',
      status: 'dibatalkan',
      alasanBatal: 'Salah cabang',
      dibatalkanOleh: 'Admin',
    },
  ];

  const allStats = computeProfitLossStats(transactions, expenses, branches, '2026-11-24', '2026-11-25', 'ALL');
  assert.equal(allStats.totalOmzet, 90000);
  assert.equal(allStats.totalPengeluaran, 70000);
  assert.equal(allStats.labaBersih, 20000);
  assert.equal(allStats.branchComparison.length, 2);
  assert.equal(allStats.branchComparison[0].branchId, 'b1');
  assert.equal(allStats.branchComparison[0].laba, 35000);
  assert.equal(allStats.branchComparison[1].branchId, 'b2');
  assert.equal(allStats.branchComparison[1].laba, -15000);
  assert.equal(allStats.categoryBreakdown.length, 2);
  assert.equal(allStats.categoryBreakdown[0].kategori, 'Listrik/Air/Gas');
  assert.equal(allStats.dailySeries.length, 2);
  assert.equal(allStats.dailySeries[0].omzet, 60000);
  assert.equal(allStats.dailySeries[0].pengeluaran, 25000);

  // Branch filter isolates b2 with negative net profit
  const b2Stats = computeProfitLossStats(transactions, expenses, branches, '2026-11-24', '2026-11-25', 'b2');
  assert.equal(b2Stats.totalOmzet, 30000);
  assert.equal(b2Stats.totalPengeluaran, 45000);
  assert.equal(b2Stats.labaBersih, -15000);

  const expCsv = exportExpensesToCsv(expenses, branches);
  assert.match(expCsv, /Beli ayam segar/);
  assert.match(expCsv, /Salah cabang/);

  const plCsv = exportProfitLossToCsv(allStats, '2026-11-24', '2026-11-25');
  assert.match(plCsv, /Cabang Pusat/);
  assert.match(plCsv, /TOTAL KESELURUHAN/);
});


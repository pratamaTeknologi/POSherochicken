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
  assert.equal(stats.periodRevenue, 30000);
  assert.equal(stats.periodExpense, 12000);
  // Pembelian Bahan Baku tidak dikurangkan lagi (biaya bahan masuk lewat HPP); belum ada HPP di data ini
  assert.equal(stats.periodHpp, 0);
  assert.equal(stats.periodOperationalExpense, 0);
  assert.equal(stats.periodProfit, 30000);
  assert.equal(stats.periodCount, 1);
  assert.equal(stats.activeBranchCount, 1);
  assert.equal(stats.lowStockCount, 2);
  assert.equal(stats.chartGranularity, 'day');
  assert.equal(stats.chartData.length, 7);
  assert.equal(stats.topMenus[0].rank, 1);
  assert.equal(stats.topMenus[0].qty, 2);
  assert.equal(stats.shiftSummary.shift1.omzet, 30000);
  assert.equal(stats.shiftSummary.shift1.count, 1);
  assert.equal(stats.shiftSummary.shift2.omzet, 0);

  const csv = exportTransactionsToCsv(transactions, branches);
  assert.match(csv, /HC-PST-20261125-0001/);
  assert.match(csv, /Cabang Pusat/);
  assert.match(csv, /Salah input/);
  assert.match(csv, /Shift 1 \(Pagi - Sore\)/);
});

test('Dashboard filters support 7-day default, custom range, and yearly monthly chart bucketing with ranked topMenus', () => {
  const refDate = new Date('2026-11-27T05:00:00Z'); // 12:00 WIB on 2026-11-27
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
  ];
  const transactions: Transaction[] = [
    // Today (2026-11-27) -> included in 7 days, month, year
    {
      id: 't-today',
      nomorTransaksi: 'HC-PST-20261127-0001',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [
        { menuId: 'm1', nama: 'Menu A', harga: 15000, qty: 3, levelPedas: '', catatan: '', subtotal: 45000 },
      ],
      total: 45000,
      metodeBayar: 'Cash',
      uangDiterima: 50000,
      kembalian: 5000,
      status: 'selesai',
      createdAt: new Date('2026-11-27T05:00:00Z'),
    },
    // 20 days ago (2026-11-07) -> outside 7 days, inside month/year/custom 30-day
    {
      id: 't-20d',
      nomorTransaksi: 'HC-PST-20261107-0001',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [
        { menuId: 'm1', nama: 'Menu A', harga: 15000, qty: 10, levelPedas: '', catatan: '', subtotal: 150000 },
        { menuId: 'm2', nama: 'Menu B', harga: 12000, qty: 8, levelPedas: '', catatan: '', subtotal: 96000 },
        { menuId: 'm3', nama: 'Menu C', harga: 10000, qty: 6, levelPedas: '', catatan: '', subtotal: 60000 },
        { menuId: 'm4', nama: 'Menu D', harga: 10000, qty: 5, levelPedas: '', catatan: '', subtotal: 50000 },
        { menuId: 'm5', nama: 'Menu E', harga: 8000, qty: 4, levelPedas: '', catatan: '', subtotal: 32000 },
        { menuId: 'm6', nama: 'Menu F', harga: 5000, qty: 2, levelPedas: '', catatan: '', subtotal: 10000 },
      ],
      total: 398000,
      metodeBayar: 'Cash',
      uangDiterima: 400000,
      kembalian: 2000,
      status: 'selesai',
      createdAt: new Date('2026-11-07T05:00:00Z'),
    },
    // Earlier in year (2026-03-10) -> included in year
    {
      id: 't-mar',
      nomorTransaksi: 'HC-PST-20260310-0001',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items: [
        { menuId: 'm7', nama: 'Menu Maret', harga: 20000, qty: 20, levelPedas: '', catatan: '', subtotal: 400000 },
      ],
      total: 400000,
      metodeBayar: 'Cash',
      uangDiterima: 400000,
      kembalian: 0,
      status: 'selesai',
      createdAt: new Date('2026-03-10T05:00:00Z'),
    },
  ];

  // Default: 7 days (2026-11-21..2026-11-27)
  const defaultWeek = computeDashboardStats(transactions, branches, [], refDate, []);
  assert.equal(defaultWeek.periodRevenue, 45000);
  assert.equal(defaultWeek.periodCount, 1);
  assert.equal(defaultWeek.topMenus.length, 1);

  // Month range: 2026-11-01..2026-11-27
  const monthStats = computeDashboardStats(transactions, branches, [], refDate, [], '2026-11-01', '2026-11-27');
  assert.equal(monthStats.periodRevenue, 443000);
  assert.equal(monthStats.topMenus.length, 6);
  assert.deepEqual(
    monthStats.topMenus.map((m) => ({ rank: m.rank, nama: m.nama, qty: m.qty })),
    [
      { rank: 1, nama: 'Menu A', qty: 13 },
      { rank: 2, nama: 'Menu B', qty: 8 },
      { rank: 3, nama: 'Menu C', qty: 6 },
      { rank: 4, nama: 'Menu D', qty: 5 },
      { rank: 5, nama: 'Menu E', qty: 4 },
      { rank: 6, nama: 'Menu F', qty: 2 },
    ]
  );

  // Year range: 2026-01-01..2026-11-27 switches chart to monthly buckets
  const yearStats = computeDashboardStats(transactions, branches, [], refDate, [], '2026-01-01', '2026-11-27');
  assert.equal(yearStats.chartGranularity, 'month');
  assert.equal(yearStats.chartData.length, 11);
  assert.equal(yearStats.periodRevenue, 843000);
  assert.equal(yearStats.topMenus[0].nama, 'Menu Maret');
  assert.equal(yearStats.topMenus[0].rank, 1);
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
  assert.equal(allStats.pembelianBahanBaku, 25000);
  assert.equal(allStats.biayaOperasional, 45000);
  assert.equal(allStats.totalHpp, 0);
  assert.equal(allStats.labaKotor, 90000);
  // Laba Bersih = Laba Kotor - Biaya Operasional (Bahan Baku tidak dikurangkan dua kali)
  assert.equal(allStats.labaBersih, 45000);
  assert.equal(allStats.hppCoverage.missingQty, 6);
  assert.equal(allStats.branchComparison.length, 2);
  assert.equal(allStats.branchComparison[0].branchId, 'b1');
  assert.equal(allStats.branchComparison[0].laba, 60000);
  assert.equal(allStats.branchComparison[0].pembelianBahanBaku, 25000);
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


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcIngredientUnitCost,
  calcMargin,
  calcMenuHpp,
  computeTransactionHpp,
  findMenusUsingIngredient,
  getMenuHppStatus,
  recalcMenuHppsForIngredient,
  resolveItemHpp,
  sanitizeRecipe,
  sumItemsHpp,
} from './hpp';
import { addToCart, computeDashboardStats, computeProfitLossStats } from './pos';
import type { Branch, Expense, Ingredient, MenuItem, Transaction, TransactionItem } from '../types/index';

function makeIngredient(partial: Partial<Ingredient> & Pick<Ingredient, 'id' | 'nama'>): Ingredient {
  const hargaBeli = partial.hargaBeli ?? 10000;
  const isi = partial.isiPerSatuanBeli ?? 1000;
  return {
    satuanBeli: 'kg',
    satuanPakai: 'gram',
    aktif: true,
    ...partial,
    hargaBeli,
    isiPerSatuanBeli: isi,
    hargaPerSatuanPakai: partial.hargaPerSatuanPakai ?? calcIngredientUnitCost(hargaBeli, isi),
  };
}

const ayam = makeIngredient({ id: 'i-ayam', nama: 'Ayam Potong', hargaBeli: 40000, isiPerSatuanBeli: 1000 });
const tepung = makeIngredient({ id: 'i-tepung', nama: 'Tepung Bumbu', hargaBeli: 12000, isiPerSatuanBeli: 1000 });
const minyak = makeIngredient({
  id: 'i-minyak',
  nama: 'Minyak Goreng',
  satuanBeli: 'jerigen',
  hargaBeli: 300000,
  isiPerSatuanBeli: 18000,
  satuanPakai: 'ml',
});
const box = makeIngredient({
  id: 'i-box',
  nama: 'Box Kertas',
  satuanBeli: 'pack',
  hargaBeli: 50000,
  isiPerSatuanBeli: 50,
  satuanPakai: 'pcs',
});
const ingredientMap = new Map([ayam, tepung, minyak, box].map((i) => [i.id, i]));

const geprekRecipe = [
  { ingredientId: 'i-ayam', nama: 'Ayam Potong', takaran: 200, satuanPakai: 'gram' },
  { ingredientId: 'i-tepung', nama: 'Tepung Bumbu', takaran: 50, satuanPakai: 'gram' },
  { ingredientId: 'i-minyak', nama: 'Minyak Goreng', takaran: 30, satuanPakai: 'ml' },
  { ingredientId: 'i-box', nama: 'Box Kertas', takaran: 1, satuanPakai: 'pcs' },
];

test('Ingredient unit cost converts purchase price into usage-unit price', () => {
  assert.equal(calcIngredientUnitCost(40000, 1000), 40);
  assert.equal(calcIngredientUnitCost(300000, 18000), 16.6667);
  assert.equal(calcIngredientUnitCost(50000, 50), 1000);
  assert.equal(calcIngredientUnitCost(10000, 0), 0);
  assert.equal(calcIngredientUnitCost(-5, 10), 0);
});

test('Menu HPP sums recipe lines, rounds to rupiah, and flags missing/inactive ingredients', () => {
  const result = calcMenuHpp(geprekRecipe, ingredientMap);
  // 200*40 + 50*12 + 30*16.6667 + 1*1000 = 8000 + 600 + 500.001 + 1000
  assert.equal(result.hpp, 10100);
  assert.equal(result.lines.length, 4);
  assert.deepEqual(result.missingIngredients, []);

  const withMissing = calcMenuHpp(
    [...geprekRecipe, { ingredientId: 'i-deleted', nama: 'Sambal Lama', takaran: 10, satuanPakai: 'gram' }],
    ingredientMap
  );
  assert.equal(withMissing.hpp, 10100);
  assert.deepEqual(withMissing.missingIngredients, ['Sambal Lama']);

  const inactiveMap = new Map(ingredientMap);
  inactiveMap.set('i-box', { ...box, aktif: false });
  const withInactive = calcMenuHpp(geprekRecipe, inactiveMap);
  assert.equal(withInactive.hpp, 10100); // last price still used
  assert.deepEqual(withInactive.inactiveIngredients, ['Box Kertas']);

  assert.equal(calcMenuHpp(undefined, ingredientMap).hpp, 0);
});

test('Margin and food cost percentages and menu HPP status', () => {
  const m = calcMargin(15000, 10100);
  assert.equal(m.marginRp, 4900);
  assert.equal(m.marginPct, 32.7);
  assert.equal(m.foodCostPct, 67.3);

  assert.deepEqual(calcMargin(0, 5000), { marginRp: -5000, marginPct: 0, foodCostPct: 0 });

  assert.equal(getMenuHppStatus({ harga: 15000 }), 'belum_ada_resep');
  assert.equal(getMenuHppStatus({ harga: 15000, hpp: 10100, resep: geprekRecipe }), 'tinggi');
  assert.equal(getMenuHppStatus({ harga: 30000, hpp: 10100, resep: geprekRecipe }), 'aman');
});

test('sanitizeRecipe drops empty rows and merges duplicate ingredients', () => {
  const clean = sanitizeRecipe([
    { ingredientId: 'i-ayam', nama: ' Ayam Potong ', takaran: 100, satuanPakai: 'gram' },
    { ingredientId: 'i-ayam', nama: 'Ayam Potong', takaran: 50.5, satuanPakai: 'gram' },
    { ingredientId: 'i-tepung', nama: 'Tepung', takaran: 0, satuanPakai: 'gram' },
    { ingredientId: '', nama: 'Kosong', takaran: 10, satuanPakai: 'gram' },
    { ingredientId: 'i-box', nama: 'Box', takaran: Number.NaN, satuanPakai: 'pcs' },
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].nama, 'Ayam Potong');
  assert.equal(clean[0].takaran, 150.5);
});

test('Ingredient price change recalculates HPP only for menus using it', () => {
  const menus: MenuItem[] = [
    {
      id: 'm1',
      nama: 'Ayam Geprek',
      kategori: 'Ayam Geprek',
      harga: 15000,
      levelPedasTersedia: [],
      tersedia: true,
      resep: geprekRecipe,
      hpp: 10100,
    },
    {
      id: 'm2',
      nama: 'Es Teh',
      kategori: 'Minuman',
      harga: 5000,
      levelPedasTersedia: [],
      tersedia: true,
      resep: [{ ingredientId: 'i-box', nama: 'Box Kertas', takaran: 1, satuanPakai: 'pcs' }],
      hpp: 1000,
    },
  ];
  assert.deepEqual(
    findMenusUsingIngredient(menus, 'i-ayam').map((m) => m.id),
    ['m1']
  );

  const newMap = new Map(ingredientMap);
  newMap.set('i-ayam', { ...ayam, hargaBeli: 45000, hargaPerSatuanPakai: calcIngredientUnitCost(45000, 1000) });
  const updates = recalcMenuHppsForIngredient(menus, newMap, 'i-ayam');
  assert.equal(updates.length, 1);
  assert.equal(updates[0].menu.id, 'm1');
  assert.equal(updates[0].hpp, 11100); // +5 * 200 gram

  // Unchanged price -> no updates
  assert.equal(recalcMenuHppsForIngredient(menus, ingredientMap, 'i-ayam').length, 0);
});

test('Transaction HPP prefers snapshot, falls back to current menu HPP, and reports missing', () => {
  const menuMap = new Map<string, MenuItem>([
    ['m1', { id: 'm1', nama: 'Ayam Geprek', kategori: 'A', harga: 15000, levelPedasTersedia: [], tersedia: true, hpp: 7000, resep: geprekRecipe }],
    ['m2', { id: 'm2', nama: 'Es Teh', kategori: 'B', harga: 5000, levelPedasTersedia: [], tersedia: true }],
  ]);

  assert.deepEqual(resolveItemHpp({ menuId: 'm1', hpp: 6000 }, menuMap), {
    hppSatuan: 6000,
    estimated: false,
    missing: false,
  });
  assert.deepEqual(resolveItemHpp({ menuId: 'm1' }, menuMap), {
    hppSatuan: 7000,
    estimated: true,
    missing: false,
  });
  // Snapshot 0 = menu had no recipe when sold; estimate from the recipe set later
  assert.deepEqual(resolveItemHpp({ menuId: 'm1', hpp: 0 }, menuMap), {
    hppSatuan: 7000,
    estimated: true,
    missing: false,
  });
  assert.deepEqual(resolveItemHpp({ menuId: 'm2' }, menuMap), {
    hppSatuan: 0,
    estimated: false,
    missing: true,
  });

  const items: TransactionItem[] = [
    { menuId: 'm1', nama: 'Ayam Geprek', harga: 15000, qty: 2, levelPedas: '', catatan: '', subtotal: 30000, hpp: 6000 },
    { menuId: 'm2', nama: 'Es Teh', harga: 5000, qty: 3, levelPedas: '', catatan: '', subtotal: 15000 },
  ];
  const res = computeTransactionHpp({ items }, menuMap);
  assert.equal(res.totalHpp, 12000);
  assert.equal(res.estimated, false);
  assert.equal(res.missingQty, 3);
  assert.equal(sumItemsHpp(items), 12000);
});

test('addToCart snapshots menu HPP into cart items', () => {
  const menu: MenuItem = {
    id: 'm1',
    nama: 'Ayam Geprek',
    kategori: 'A',
    harga: 15000,
    levelPedasTersedia: [],
    tersedia: true,
    hpp: 6500,
    resep: geprekRecipe,
  };
  let cart = addToCart([], menu, '', '');
  cart = addToCart(cart, menu, '', '');
  assert.equal(cart[0].hpp, 6500);
  assert.equal(cart[0].qty, 2);
  assert.equal(sumItemsHpp(cart), 13000);

  const noRecipe = addToCart([], { ...menu, id: 'm2', hpp: undefined, resep: undefined }, '', '');
  assert.equal(noRecipe[0].hpp, 0);
});

test('Profit/loss with HPP: gross profit, operational expenses, estimates, and per-menu margin', () => {
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
  ];
  const menus: MenuItem[] = [
    { id: 'm1', nama: 'Ayam Geprek', kategori: 'A', harga: 15000, levelPedasTersedia: [], tersedia: true, hpp: 6000, resep: geprekRecipe },
    { id: 'm2', nama: 'Es Teh', kategori: 'B', harga: 5000, levelPedasTersedia: [], tersedia: true },
  ];
  const at = new Date('2026-11-25T05:00:00Z'); // 12:00 WIB
  const makeTx = (id: string, items: TransactionItem[], status: Transaction['status'] = 'selesai'): Transaction => {
    const total = items.reduce((s, i) => s + i.subtotal, 0);
    return {
      id,
      nomorTransaksi: `HC-PST-20261125-${id}`,
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      items,
      total,
      metodeBayar: 'Cash',
      uangDiterima: total,
      kembalian: 0,
      status,
      createdAt: at,
    };
  };
  const geprek = (qty: number, hpp?: number): TransactionItem => ({
    menuId: 'm1',
    nama: 'Ayam Geprek',
    harga: 15000,
    qty,
    levelPedas: '',
    catatan: '',
    subtotal: qty * 15000,
    ...(hpp !== undefined ? { hpp } : {}),
  });

  const transactions: Transaction[] = [
    makeTx('0001', [geprek(2, 6000)]), // snapshot: HPP 12.000
    makeTx('0002', [geprek(1)]), // old tx without snapshot -> estimated 6.000
    makeTx('0003', [{ menuId: 'm2', nama: 'Es Teh', harga: 5000, qty: 1, levelPedas: '', catatan: '', subtotal: 5000, hpp: 0 }]),
    makeTx('0004', [geprek(5, 6000)], 'dibatalkan'),
  ];
  const expenses: Expense[] = [
    { id: 'e1', branchId: 'b1', tanggal: at, kategori: 'Bahan Baku', deskripsi: 'Belanja ayam', nominal: 50000, metodeBayar: 'Tunai', dibuatOleh: 'k1', dibuatOlehNama: 'Budi', status: 'aktif' },
    { id: 'e2', branchId: 'b1', tanggal: at, kategori: 'Gaji Karyawan', deskripsi: 'Gaji harian', nominal: 20000, metodeBayar: 'Tunai', dibuatOleh: 'a1', dibuatOlehNama: 'Admin', status: 'aktif' },
    { id: 'e3', branchId: 'b1', tanggal: at, kategori: 'Sewa', deskripsi: 'Batal', nominal: 99999, metodeBayar: 'Transfer', dibuatOleh: 'a1', dibuatOlehNama: 'Admin', status: 'dibatalkan' },
  ];

  const pl = computeProfitLossStats(transactions, expenses, branches, '2026-11-25', '2026-11-25', 'ALL', menus);
  assert.equal(pl.totalOmzet, 50000);
  assert.equal(pl.totalHpp, 18000);
  assert.equal(pl.labaKotor, 32000);
  assert.equal(pl.marginKotorPct, 64);
  assert.equal(pl.biayaOperasional, 20000);
  assert.equal(pl.pembelianBahanBaku, 50000);
  assert.equal(pl.totalPengeluaran, 70000);
  assert.equal(pl.labaBersih, 12000);
  assert.deepEqual(pl.hppCoverage, { totalQty: 4, estimatedTxCount: 1, missingQty: 1 });

  assert.equal(pl.branchComparison[0].hpp, 18000);
  assert.equal(pl.branchComparison[0].labaKotor, 32000);
  assert.equal(pl.branchComparison[0].laba, 12000);

  assert.equal(pl.dailySeries[0].hpp, 18000);
  assert.equal(pl.dailySeries[0].biayaOperasional, 20000);
  assert.equal(pl.dailySeries[0].laba, 12000);

  const geprekRow = pl.menuProfit.find((m) => m.menuId === 'm1');
  assert.ok(geprekRow);
  assert.equal(geprekRow.qty, 3);
  assert.equal(geprekRow.omzet, 45000);
  assert.equal(geprekRow.hpp, 18000);
  assert.equal(geprekRow.labaKotor, 27000);
  assert.equal(geprekRow.marginPct, 60);
  assert.equal(geprekRow.hppEstimated, true);
  assert.equal(geprekRow.hppMissing, false);
  const tehRow = pl.menuProfit.find((m) => m.menuId === 'm2');
  assert.ok(tehRow);
  assert.equal(tehRow.hppMissing, true);

  const dash = computeDashboardStats(
    transactions,
    branches,
    [],
    at,
    expenses,
    '2026-11-25',
    '2026-11-25',
    menus
  );
  assert.equal(dash.periodRevenue, 50000);
  assert.equal(dash.periodHpp, 18000);
  assert.equal(dash.periodOperationalExpense, 20000);
  assert.equal(dash.periodExpense, 70000);
  assert.equal(dash.periodProfit, 12000);
  assert.equal(dash.branchComparison[0].periodProfit, 12000);
});

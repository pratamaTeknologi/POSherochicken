import type {
  Branch,
  CartItem,
  Expense,
  MenuItem,
  StockItem,
  Transaction,
} from '../types/index';
import {
  formatDateTimeWIB,
  formatDateWIB,
  getWIBDashboardPresetRange,
  getWIBDaysInRange,
  getWIBISODate,
  getWIBMonthsInRange,
  isTimestampInWIBDateRange,
  toDate,
  wibIsoDateToDate,
} from './format';
import {
  computeShiftOmzetSummary,
  getShiftLabel,
  resolveTransactionShift,
  type ShiftOmzetSummary,
} from './shift';

export function buildCartKey(menuId: string, levelPedas: string, catatan: string): string {
  return `${menuId}__${levelPedas.trim()}__${catatan.trim().toLowerCase()}`;
}

export function addToCart(
  cart: CartItem[],
  menu: MenuItem,
  levelPedas = '',
  catatan = ''
): CartItem[] {
  const cleanNote = catatan.trim();
  const cleanLevel = levelPedas.trim();
  const key = buildCartKey(menu.id, cleanLevel, cleanNote);
  const existing = cart.find((item) => item.cartKey === key);
  if (existing) {
    return cart.map((item) =>
      item.cartKey === key
        ? {
            ...item,
            qty: item.qty + 1,
            subtotal: (item.qty + 1) * item.harga,
          }
        : item
    );
  }
  return [
    ...cart,
    {
      cartKey: key,
      menuId: menu.id,
      nama: menu.nama,
      harga: menu.harga,
      qty: 1,
      levelPedas: cleanLevel,
      catatan: cleanNote,
      subtotal: menu.harga,
    },
  ];
}

export function updateCartQty(cart: CartItem[], cartKey: string, delta: number): CartItem[] {
  return cart
    .map((item) => {
      if (item.cartKey !== cartKey) return item;
      const nextQty = item.qty + delta;
      if (nextQty <= 0) return null;
      return {
        ...item,
        qty: nextQty,
        subtotal: nextQty * item.harga,
      };
    })
    .filter((item): item is CartItem => item !== null);
}

export function updateCartNote(
  cart: CartItem[],
  cartKey: string,
  nextLevelPedas: string,
  nextCatatan: string
): CartItem[] {
  const target = cart.find((item) => item.cartKey === cartKey);
  if (!target) return cart;

  const cleanLevel = nextLevelPedas.trim();
  const cleanNote = nextCatatan.trim();
  const newKey = buildCartKey(target.menuId, cleanLevel, cleanNote);
  if (newKey === cartKey) return cart;

  const duplicate = cart.find((item) => item.cartKey === newKey);
  if (duplicate) {
    return cart
      .filter((item) => item.cartKey !== cartKey)
      .map((item) =>
        item.cartKey === newKey
          ? {
              ...item,
              qty: item.qty + target.qty,
              subtotal: (item.qty + target.qty) * item.harga,
            }
          : item
      );
  }

  return cart.map((item) =>
    item.cartKey === cartKey
      ? {
          ...item,
          cartKey: newKey,
          levelPedas: cleanLevel,
          catatan: cleanNote,
        }
      : item
  );
}

export function removeFromCart(cart: CartItem[], cartKey: string): CartItem[] {
  return cart.filter((item) => item.cartKey !== cartKey);
}

export function removeMenuFromCart(cart: CartItem[], menuId: string): CartItem[] {
  return cart.filter((item) => item.menuId !== menuId);
}

export function calculateCartTotal(cart: CartItem[]): number {
  return cart.reduce((sum, item) => sum + item.harga * item.qty, 0);
}

export function calculateCashChange(
  total: number,
  uangDiterima: number
): { valid: boolean; kembalian: number } {
  if (total <= 0) {
    return { valid: false, kembalian: 0 };
  }
  if (!Number.isFinite(uangDiterima) || uangDiterima < total) {
    return { valid: false, kembalian: 0 };
  }
  return {
    valid: true,
    kembalian: uangDiterima - total,
  };
}

export interface DashboardStats {
  periodRevenue: number;
  periodExpense: number;
  periodProfit: number;
  periodCount: number;
  activeBranchCount: number;
  lowStockCount: number;
  chartGranularity: 'day' | 'week' | 'month';
  chartData: Array<Record<string, string | number>>;
  topMenus: Array<{ rank: number; nama: string; qty: number; revenue: number }>;
  shiftSummary: ShiftOmzetSummary;
  branchComparison: Array<{
    branchId: string;
    branchNama: string;
    branchKode: string;
    periodCount: number;
    periodRevenue: number;
    periodExpense: number;
    periodProfit: number;
  }>;
}

export function computeDashboardStats(
  transactions: Transaction[],
  branches: Branch[],
  stocks: StockItem[],
  referenceDate: Date = new Date(),
  expenses: Expense[] = [],
  startIso?: string,
  endIso?: string
): DashboardStats {
  const defaultWeek = getWIBDashboardPresetRange('week', referenceDate);
  const resolvedStart = startIso || defaultWeek.startDate;
  const resolvedEnd = endIso || defaultWeek.endDate;
  const validRange = resolvedStart <= resolvedEnd;

  const validTx = transactions.filter((t) => t.status === 'selesai');
  const activeExpenses = expenses.filter((e) => e.status === 'aktif');
  const periodCompletedTx: Transaction[] = [];

  let periodRevenue = 0;
  let periodExpense = 0;
  let periodCount = 0;

  const branchRev = new Map<string, number>();
  const branchExp = new Map<string, number>();
  const branchCnt = new Map<string, number>();
  const menuStats = new Map<string, { nama: string; qty: number; revenue: number }>();

  for (const exp of activeExpenses) {
    if (!validRange || !isTimestampInWIBDateRange(exp.tanggal, resolvedStart, resolvedEnd)) {
      continue;
    }
    periodExpense += exp.nominal;
    branchExp.set(exp.branchId, (branchExp.get(exp.branchId) ?? 0) + exp.nominal);
  }

  // Decide chart granularity based on range span
  const startDt = wibIsoDateToDate(resolvedStart);
  const endDt = wibIsoDateToDate(resolvedEnd);
  const spanDays = validRange
    ? Math.floor((endDt.getTime() - startDt.getTime()) / 86_400_000) + 1
    : 0;

  let chartGranularity: 'day' | 'week' | 'month' = 'day';
  const chartOrder: string[] = [];
  const chartMap = new Map<string, Record<string, string | number>>();

  const makeEmptyRow = (key: string, label: string): Record<string, string | number> => {
    const row: Record<string, string | number> = { key, label };
    for (const b of branches) {
      row[b.id] = 0;
    }
    return row;
  };

  if (validRange) {
    if (spanDays <= 31) {
      chartGranularity = 'day';
      const days = getWIBDaysInRange(resolvedStart, resolvedEnd, 31);
      for (const d of days) {
        chartOrder.push(d.isoDate);
        chartMap.set(d.isoDate, makeEmptyRow(d.isoDate, d.label));
      }
    } else if (spanDays <= 95) {
      chartGranularity = 'week';
      const days = getWIBDaysInRange(resolvedStart, resolvedEnd, 95);
      for (let i = 0; i < days.length; i += 7) {
        const chunk = days.slice(i, i + 7);
        const first = chunk[0];
        const last = chunk[chunk.length - 1];
        const key = `${first.isoDate}..${last.isoDate}`;
        const label = first.isoDate === last.isoDate ? first.label : `${first.label}–${last.label}`;
        chartOrder.push(key);
        chartMap.set(key, makeEmptyRow(key, label));
      }
    } else {
      chartGranularity = 'month';
      const months = getWIBMonthsInRange(resolvedStart, resolvedEnd, 36);
      for (const m of months) {
        chartOrder.push(m.monthKey);
        chartMap.set(m.monthKey, makeEmptyRow(m.monthKey, m.label));
      }
    }
  }

  // Helper to resolve weekly bucket key
  const findWeekBucketKey = (iso: string): string | undefined => {
    for (const key of chartOrder) {
      const [s, e] = key.split('..');
      if (iso >= s && iso <= e) return key;
    }
    return undefined;
  };

  for (const tx of validTx) {
    if (!validRange || !isTimestampInWIBDateRange(tx.createdAt, resolvedStart, resolvedEnd)) {
      continue;
    }
    const dt = toDate(tx.createdAt);
    if (!dt) continue;
    const iso = getWIBISODate(dt);

    periodCompletedTx.push(tx);
    periodRevenue += tx.total;
    periodCount += 1;
    branchRev.set(tx.branchId, (branchRev.get(tx.branchId) ?? 0) + tx.total);
    branchCnt.set(tx.branchId, (branchCnt.get(tx.branchId) ?? 0) + 1);

    let bucketKey: string | undefined;
    if (chartGranularity === 'day') {
      bucketKey = iso;
    } else if (chartGranularity === 'week') {
      bucketKey = findWeekBucketKey(iso);
    } else {
      bucketKey = iso.slice(0, 7);
    }

    if (bucketKey) {
      const bucket = chartMap.get(bucketKey);
      if (bucket) {
        const prev = typeof bucket[tx.branchId] === 'number' ? (bucket[tx.branchId] as number) : 0;
        bucket[tx.branchId] = prev + tx.total;
      }
    }

    for (const item of tx.items) {
      const key = item.menuId || item.nama;
      const curr = menuStats.get(key) ?? { nama: item.nama, qty: 0, revenue: 0 };
      curr.qty += item.qty;
      curr.revenue += item.subtotal;
      menuStats.set(key, curr);
    }
  }

  const topMenus = Array.from(menuStats.values())
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue || a.nama.localeCompare(b.nama))
    .map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));

  const branchComparison = branches
    .map((b) => {
      const rev = branchRev.get(b.id) ?? 0;
      const exp = branchExp.get(b.id) ?? 0;
      return {
        branchId: b.id,
        branchNama: b.nama,
        branchKode: b.kode,
        periodCount: branchCnt.get(b.id) ?? 0,
        periodRevenue: rev,
        periodExpense: exp,
        periodProfit: rev - exp,
      };
    })
    .sort((a, b) => b.periodRevenue - a.periodRevenue || b.periodCount - a.periodCount);

  return {
    periodRevenue,
    periodExpense,
    periodProfit: periodRevenue - periodExpense,
    periodCount,
    activeBranchCount: branches.filter((b) => b.status === 'aktif').length,
    lowStockCount: stocks.filter((s) => s.status === 'menipis' || s.status === 'habis').length,
    chartGranularity,
    chartData: chartOrder.map((k) => chartMap.get(k)!),
    topMenus,
    shiftSummary: computeShiftOmzetSummary(periodCompletedTx),
    branchComparison,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  branches: Branch[]
): string {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers = [
    'Nomor Transaksi',
    'Tanggal & Jam (WIB)',
    'Cabang',
    'Kasir',
    'Daftar Menu',
    'Total (Rp)',
    'Metode Bayar',
    'Uang Diterima (Rp)',
    'Kembalian (Rp)',
    'Status',
    'Alasan Batal',
    'Shift',
  ];

  const rows = transactions.map((tx) => {
    const itemsText = tx.items
      .map((i) => {
        const extras = [i.levelPedas, i.catatan].filter(Boolean).join(', ');
        return `${i.qty}x ${i.nama}${extras ? ` (${extras})` : ''}`;
      })
      .join('; ');

    return [
      tx.nomorTransaksi,
      formatDateTimeWIB(tx.createdAt),
      branchMap.get(tx.branchId) || tx.branchNama || tx.branchId,
      tx.kasirNama,
      itemsText,
      tx.total,
      tx.metodeBayar,
      tx.uangDiterima,
      tx.kembalian,
      tx.status,
      tx.alasanBatal ?? '',
      getShiftLabel(resolveTransactionShift(tx)),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export interface ProfitLossStats {
  totalOmzet: number;
  totalPengeluaran: number;
  labaBersih: number;
  branchComparison: Array<{
    branchId: string;
    branchNama: string;
    branchKode: string;
    omzet: number;
    pengeluaran: number;
    laba: number;
  }>;
  categoryBreakdown: Array<{
    kategori: string;
    total: number;
  }>;
  dailySeries: Array<{
    isoDate: string;
    label: string;
    omzet: number;
    pengeluaran: number;
  }>;
}

export function computeProfitLossStats(
  transactions: Transaction[],
  expenses: Expense[],
  branches: Branch[],
  startIso: string,
  endIso: string,
  branchFilter = 'ALL'
): ProfitLossStats {
  const matchesBranch = (branchId: string) =>
    branchFilter === 'ALL' || branchId === branchFilter;

  const filteredTx = transactions.filter(
    (tx) =>
      tx.status === 'selesai' &&
      matchesBranch(tx.branchId) &&
      isTimestampInWIBDateRange(tx.createdAt, startIso, endIso)
  );

  const filteredExp = expenses.filter(
    (exp) =>
      exp.status === 'aktif' &&
      matchesBranch(exp.branchId) &&
      isTimestampInWIBDateRange(exp.tanggal, startIso, endIso)
  );

  let totalOmzet = 0;
  let totalPengeluaran = 0;

  const branchOmzet = new Map<string, number>();
  const branchExp = new Map<string, number>();
  const categoryTotals = new Map<string, number>();
  const dailyOmzet = new Map<string, number>();
  const dailyExp = new Map<string, number>();

  for (const tx of filteredTx) {
    totalOmzet += tx.total;
    branchOmzet.set(tx.branchId, (branchOmzet.get(tx.branchId) ?? 0) + tx.total);
    const dt = toDate(tx.createdAt);
    if (dt) {
      const iso = getWIBISODate(dt);
      dailyOmzet.set(iso, (dailyOmzet.get(iso) ?? 0) + tx.total);
    }
  }

  for (const exp of filteredExp) {
    totalPengeluaran += exp.nominal;
    branchExp.set(exp.branchId, (branchExp.get(exp.branchId) ?? 0) + exp.nominal);
    categoryTotals.set(exp.kategori, (categoryTotals.get(exp.kategori) ?? 0) + exp.nominal);
    const dt = toDate(exp.tanggal);
    if (dt) {
      const iso = getWIBISODate(dt);
      dailyExp.set(iso, (dailyExp.get(iso) ?? 0) + exp.nominal);
    }
  }

  const targetBranches =
    branchFilter === 'ALL' ? branches : branches.filter((b) => b.id === branchFilter);

  const branchComparison = targetBranches
    .map((b) => {
      const omzet = branchOmzet.get(b.id) ?? 0;
      const pengeluaran = branchExp.get(b.id) ?? 0;
      return {
        branchId: b.id,
        branchNama: b.nama,
        branchKode: b.kode,
        omzet,
        pengeluaran,
        laba: omzet - pengeluaran,
      };
    })
    .sort((a, b) => b.laba - a.laba || b.omzet - a.omzet);

  const categoryBreakdown = Array.from(categoryTotals.entries())
    .map(([kategori, total]) => ({ kategori, total }))
    .sort((a, b) => b.total - a.total);

  const days = getWIBDaysInRange(startIso, endIso);
  const dailySeries = days.map((d) => ({
    isoDate: d.isoDate,
    label: d.label,
    omzet: dailyOmzet.get(d.isoDate) ?? 0,
    pengeluaran: dailyExp.get(d.isoDate) ?? 0,
  }));

  return {
    totalOmzet,
    totalPengeluaran,
    labaBersih: totalOmzet - totalPengeluaran,
    branchComparison,
    categoryBreakdown,
    dailySeries,
  };
}

export function exportExpensesToCsv(expenses: Expense[], branches: Branch[]): string {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers = [
    'Tanggal (WIB)',
    'Cabang',
    'Kategori',
    'Deskripsi',
    'Nominal (Rp)',
    'Metode Bayar',
    'Catatan',
    'Dicatat Oleh',
    'Status',
    'Alasan Batal',
    'Dibatalkan Oleh',
  ];

  const rows = expenses.map((exp) =>
    [
      formatDateWIB(exp.tanggal),
      branchMap.get(exp.branchId) || exp.branchId,
      exp.kategori,
      exp.deskripsi,
      exp.nominal,
      exp.metodeBayar,
      exp.catatan ?? '',
      exp.dibuatOlehNama,
      exp.status,
      exp.alasanBatal ?? '',
      exp.dibatalkanOleh ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function exportProfitLossToCsv(
  stats: ProfitLossStats,
  startIso: string,
  endIso: string
): string {
  const periode = `${startIso || '-'} s/d ${endIso || '-'}`;
  const headers = [
    'Cabang',
    'Kode',
    'Periode (WIB)',
    'Total Omzet (Rp)',
    'Total Pengeluaran (Rp)',
    'Laba Bersih (Rp)',
  ];

  const rows = stats.branchComparison.map((b) =>
    [b.branchNama, b.branchKode, periode, b.omzet, b.pengeluaran, b.laba]
      .map(escapeCsvCell)
      .join(',')
  );

  rows.push(
    [
      'TOTAL KESELURUHAN',
      '-',
      periode,
      stats.totalOmzet,
      stats.totalPengeluaran,
      stats.labaBersih,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}


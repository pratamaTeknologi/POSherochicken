import * as XLSX from 'xlsx';
import type {
  AttendanceRecord,
  Branch,
  CleanlinessAttendanceRecord,
  Expense,
  Transaction,
} from '../types/index';
import { formatDateTimeWIB, formatDateWIB, formatTimeWIB } from './format';
import type { ProfitLossStats } from './pos';
import { RAW_MATERIAL_EXPENSE_CATEGORY } from './hpp';
import { computeShiftOmzetSummary, getShiftLabel, resolveTransactionShift } from './shift';
import {
  computeEmployeeAttendanceSummary,
  formatAttendanceDuration,
  getAttendanceApprovalLabel,
  getAttendanceTypeLabel,
} from './attendance';
import {
  computeCleanlinessAreaSummary,
  getCleanlinessAreaLabel,
  getCleanlinessReviewStatusLabel,
} from './cleanliness';

export interface ExcelSheetData {
  name: string;
  rows: Array<Array<string | number>>;
}

function computeColumnWidths(rows: Array<Array<string | number>>): Array<{ wch: number }> {
  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const widths: Array<{ wch: number }> = [];
  for (let c = 0; c < maxCols; c++) {
    let maxLen = 10;
    for (const row of rows) {
      const cell = row[c];
      const len = cell !== undefined && cell !== null ? String(cell).length : 0;
      if (len > maxLen) maxLen = len;
    }
    widths.push({ wch: Math.min(maxLen + 3, 48) });
  }
  return widths;
}

export function createExcelWorkbook(sheets: ExcelSheetData[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
    ws['!cols'] = computeColumnWidths(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  return wb;
}

function downloadWorkbook(wb: XLSX.WorkBook, filename: string): void {
  XLSX.writeFile(wb, filename);
}

export function buildTransactionsExcelRows(
  transactions: Transaction[],
  branches: Branch[]
): Array<Array<string | number>> {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers: Array<string | number> = [
    'No. Transaksi',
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
    ];
  });

  return [headers, ...rows];
}

export function exportTransactionsToExcel(
  transactions: Transaction[],
  branches: Branch[],
  filename: string
): void {
  const rows = buildTransactionsExcelRows(transactions, branches);
  const shiftSummary = computeShiftOmzetSummary(transactions);
  const shiftRows: Array<Array<string | number>> = [
    ['Shift', 'Jam Operasional', 'Transaksi Selesai', 'Total Omzet (Rp)', 'Kontribusi (%)'],
    [
      shiftSummary.shift1.label,
      shiftSummary.shift1.timeRange,
      shiftSummary.shift1.count,
      shiftSummary.shift1.omzet,
      shiftSummary.shift1.percentage,
    ],
    [
      shiftSummary.shift2.label,
      shiftSummary.shift2.timeRange,
      shiftSummary.shift2.count,
      shiftSummary.shift2.omzet,
      shiftSummary.shift2.percentage,
    ],
    ['TOTAL KESELURUHAN', '-', shiftSummary.totalCount, shiftSummary.totalOmzet, 100],
  ];
  const wb = createExcelWorkbook([
    { name: 'Laporan Penjualan', rows },
    { name: 'Summary Omset Per Shift', rows: shiftRows },
  ]);
  downloadWorkbook(wb, filename);
}

export function buildExpensesExcelRows(
  expenses: Expense[],
  branches: Branch[]
): Array<Array<string | number>> {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers: Array<string | number> = [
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

  const rows = expenses.map((exp) => [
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
  ]);

  return [headers, ...rows];
}

export function exportExpensesToExcel(
  expenses: Expense[],
  branches: Branch[],
  filename: string
): void {
  const rows = buildExpensesExcelRows(expenses, branches);
  const wb = createExcelWorkbook([{ name: 'Pengeluaran', rows }]);
  downloadWorkbook(wb, filename);
}

export function buildProfitLossExcelSheets(
  stats: ProfitLossStats,
  startIso: string,
  endIso: string
): ExcelSheetData[] {
  const periode = `${startIso || '-'} s/d ${endIso || '-'}`;

  const branchRows: Array<Array<string | number>> = [
    [
      'Cabang',
      'Kode',
      'Periode (WIB)',
      'Total Omzet (Rp)',
      'HPP (Rp)',
      'Laba Kotor (Rp)',
      'Biaya Operasional (Rp)',
      'Laba Bersih (Rp)',
      'Pembelian Bahan Baku (Rp)',
    ],
    ...stats.branchComparison.map((b) => [
      b.branchNama,
      b.branchKode,
      periode,
      b.omzet,
      b.hpp,
      b.labaKotor,
      b.biayaOperasional,
      b.laba,
      b.pembelianBahanBaku,
    ]),
    [
      'TOTAL KESELURUHAN',
      '-',
      periode,
      stats.totalOmzet,
      stats.totalHpp,
      stats.labaKotor,
      stats.biayaOperasional,
      stats.labaBersih,
      stats.pembelianBahanBaku,
    ],
  ];

  const categoryRows: Array<Array<string | number>> = [
    ['Kategori Pengeluaran', 'Periode (WIB)', 'Total (Rp)', 'Perlakuan'],
    ...stats.categoryBreakdown.map((c) => [
      c.kategori,
      periode,
      c.total,
      c.kategori === RAW_MATERIAL_EXPENSE_CATEGORY
        ? 'Info arus kas (sudah tercermin di HPP)'
        : 'Biaya Operasional',
    ]),
  ];

  const dailyRows: Array<Array<string | number>> = [
    [
      'Tanggal (WIB)',
      'Omzet (Rp)',
      'HPP (Rp)',
      'Biaya Operasional (Rp)',
      'Laba Bersih Harian (Rp)',
      'Total Pengeluaran (Rp)',
    ],
    ...stats.dailySeries.map((d) => [
      d.isoDate,
      d.omzet,
      d.hpp,
      d.biayaOperasional,
      d.laba,
      d.pengeluaran,
    ]),
  ];

  const menuRows: Array<Array<string | number>> = [
    [
      'Menu',
      'Qty Terjual',
      'Omzet (Rp)',
      'HPP (Rp)',
      'Laba Kotor (Rp)',
      'Margin (%)',
      'Keterangan HPP',
    ],
    ...stats.menuProfit.map((m) => [
      m.nama,
      m.qty,
      m.omzet,
      m.hpp,
      m.labaKotor,
      m.marginPct,
      m.hppMissing
        ? 'Sebagian belum ada resep'
        : m.hppEstimated
          ? 'Sebagian estimasi HPP saat ini'
          : 'Sesuai snapshot transaksi',
    ]),
  ];

  return [
    { name: 'Laba Rugi Cabang', rows: branchRows },
    { name: 'Pengeluaran Kategori', rows: categoryRows },
    { name: 'Rincian Harian', rows: dailyRows },
    { name: 'Laba Kotor per Menu', rows: menuRows },
  ];
}

export function exportProfitLossToExcel(
  stats: ProfitLossStats,
  startIso: string,
  endIso: string,
  filename: string
): void {
  const sheets = buildProfitLossExcelSheets(stats, startIso, endIso);
  const wb = createExcelWorkbook(sheets);
  downloadWorkbook(wb, filename);
}

export function buildAttendanceExcelRows(
  records: AttendanceRecord[],
  branches: Branch[]
): Array<Array<string | number>> {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers: Array<string | number> = [
    'Tanggal (WIB)',
    'Cabang',
    'Nama Kasir',
    'Shift',
    'Jenis Absensi',
    'Jam Masuk (WIB)',
    'Jam Pulang (WIB)',
    'Durasi Kerja',
    'Status Persetujuan',
    'Alasan / Keterangan Ijin',
    'Ditinjau Oleh',
    'Catatan Admin',
  ];

  const rows = records.map((r) => [
    r.tanggalWib,
    branchMap.get(r.branchId) || r.branchNama || r.branchId,
    r.kasirNama,
    getShiftLabel(r.shift),
    getAttendanceTypeLabel(r.tipe),
    r.tipe === 'hadir' ? formatTimeWIB(r.jamMasuk) : '-',
    r.tipe === 'hadir' ? formatTimeWIB(r.jamPulang) : '-',
    r.tipe === 'hadir' ? formatAttendanceDuration(r.jamMasuk, r.jamPulang) : '-',
    getAttendanceApprovalLabel(r.statusPersetujuan),
    r.alasanIjin ?? '',
    r.ditinjauOleh ?? '',
    r.catatanAdmin ?? '',
  ]);

  return [headers, ...rows];
}

export function buildAttendanceEmployeeExcelRows(
  records: AttendanceRecord[]
): Array<Array<string | number>> {
  const summaryRows = computeEmployeeAttendanceSummary(records);
  const headers: Array<string | number> = [
    'Nama Kasir',
    'Cabang',
    'Total Hadir',
    'Sudah Pulang',
    'Ijin Sakit',
    'Ijin Lainnya',
    'Menunggu Persetujuan',
    'Disetujui',
    'Ditolak',
  ];

  const rows = summaryRows.map((s) => [
    s.kasirNama,
    s.branchNama,
    s.hadirCount,
    s.pulangCount,
    s.ijinSakitCount,
    s.ijinLainnyaCount,
    s.menungguCount,
    s.disetujuiCount,
    s.ditolakCount,
  ]);

  return [headers, ...rows];
}

export function exportAttendanceToExcel(
  records: AttendanceRecord[],
  branches: Branch[],
  filename: string
): void {
  const detailRows = buildAttendanceExcelRows(records, branches);
  const summaryRows = buildAttendanceEmployeeExcelRows(records);
  const wb = createExcelWorkbook([
    { name: 'Detail Absensi', rows: detailRows },
    { name: 'Ringkasan Karyawan', rows: summaryRows },
  ]);
  downloadWorkbook(wb, filename);
}

export function buildCleanlinessExcelRows(
  records: CleanlinessAttendanceRecord[],
  branches: Branch[]
): Array<Array<string | number>> {
  const branchMap = new Map(branches.map((b) => [b.id, b.nama]));
  const headers: Array<string | number> = [
    'Tanggal (WIB)',
    'Jam Lapor (WIB)',
    'Cabang',
    'Nama Kasir',
    'Shift',
    'Area Kebersihan',
    'Catatan Kasir',
    'Foto Bukti',
    'Status Tinjauan',
    'Ditinjau Oleh',
    'Catatan Admin',
  ];

  const rows = records.map((r) => [
    r.tanggalWib,
    formatTimeWIB(r.createdAt),
    branchMap.get(r.branchId) || r.branchNama || r.branchId,
    r.kasirNama,
    getShiftLabel(r.shift),
    getCleanlinessAreaLabel(r.area, r.areaLainnya),
    r.catatan ?? '',
    r.fotoId ? 'Ada Foto' : 'Tanpa Foto',
    getCleanlinessReviewStatusLabel(r.statusTinjauan),
    r.ditinjauOleh ?? '',
    r.catatanAdmin ?? '',
  ]);

  return [headers, ...rows];
}

export function buildCleanlinessSummaryExcelRows(
  records: CleanlinessAttendanceRecord[]
): Array<Array<string | number>> {
  const summaryRows = computeCleanlinessAreaSummary(records);
  const headers: Array<string | number> = [
    'Cabang',
    'Area Kebersihan',
    'Total Laporan',
    'Tercatat',
    'Sesuai Standar',
    'Perlu Perbaikan',
    'Dengan Foto Bukti',
  ];

  const rows = summaryRows.map((s) => [
    s.branchNama,
    s.areaLabel,
    s.totalReports,
    s.tercatatCount,
    s.sesuaiCount,
    s.perluPerbaikanCount,
    s.withPhotoCount,
  ]);

  return [headers, ...rows];
}

export function exportCleanlinessToExcel(
  records: CleanlinessAttendanceRecord[],
  branches: Branch[],
  filename: string
): void {
  const detailRows = buildCleanlinessExcelRows(records, branches);
  const summaryRows = buildCleanlinessSummaryExcelRows(records);
  const wb = createExcelWorkbook([
    { name: 'Detail Kebersihan', rows: detailRows },
    { name: 'Ringkasan Area & Cabang', rows: summaryRows },
  ]);
  downloadWorkbook(wb, filename);
}


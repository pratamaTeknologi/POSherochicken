import { useMemo, useState, type FormEvent } from 'react';
import { Ban, Download, Moon, Receipt, Sun, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { cancelTransaction } from '../../services/firestore';
import type { AppUser, Branch, BrandSettings, ShiftId, Transaction } from '../../types/index';
import {
  formatDateTimeWIB,
  formatRupiah,
  getWIBDatePresetRange,
  getWIBISODate,
  isTimestampInWIBDateRange,
  type DatePreset,
} from '../../utils/format';
import { exportTransactionsToExcel } from '../../utils/excel';
import {
  buildFilterSummaryText,
  countActiveFilters,
  formatFilterDateRangeSummary,
  getDatePresetLabel,
} from '../../utils/filterUi';
import {
  computeShiftOmzetSummary,
  getShiftShortLabel,
  resolveTransactionShift,
  SHIFT_OPTIONS,
} from '../../utils/shift';
import { DatePresetSelector } from '../DatePresetSelector';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ReceiptModal } from '../ReceiptModal';

interface SalesReportProps {
  transactions: Transaction[];
  branches: Branch[];
  brand: BrandSettings;
  actor: AppUser;
}

export function SalesReport({ transactions, branches, brand, actor }: SalesReportProps) {
  const todayIso = getWIBISODate(new Date());
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [shiftFilter, setShiftFilter] = useState<'ALL' | ShiftId>('ALL');
  const [preset, setPreset] = useState<DatePreset>('today');
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>(todayIso);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDatePresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Transaction | null>(null);
  const [alasanBatal, setAlasanBatal] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const baseFilteredTx = useMemo(() => {
    return transactions.filter((tx) => {
      if (branchFilter !== 'ALL' && tx.branchId !== branchFilter) return false;
      return isTimestampInWIBDateRange(tx.createdAt, startDate, endDate);
    });
  }, [transactions, branchFilter, startDate, endDate]);

  const shiftSummary = useMemo(
    () => computeShiftOmzetSummary(baseFilteredTx),
    [baseFilteredTx]
  );

  const filteredTx = useMemo(() => {
    if (shiftFilter === 'ALL') return baseFilteredTx;
    return baseFilteredTx.filter((tx) => resolveTransactionShift(tx) === shiftFilter);
  }, [baseFilteredTx, shiftFilter]);

  const summary = useMemo(() => {
    let omzet = 0;
    let selesaiCount = 0;
    let batalCount = 0;
    for (const tx of filteredTx) {
      if (tx.status === 'selesai') {
        omzet += tx.total;
        selesaiCount += 1;
      } else {
        batalCount += 1;
      }
    }
    return { omzet, selesaiCount, batalCount };
  }, [filteredTx]);

  const handleExportExcel = () => {
    exportTransactionsToExcel(
      filteredTx,
      branches,
      `laporan-penjualan-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.xlsx`
    );
  };

  const handleCancelSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError('');
    if (!alasanBatal.trim()) {
      setError('Alasan pembatalan wajib diisi.');
      return;
    }

    setCancelling(true);
    try {
      await cancelTransaction(cancelTarget, alasanBatal, actor);
      setCancelTarget(null);
      setAlasanBatal('');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const activeFilterCount = countActiveFilters([
    preset !== 'today',
    branchFilter !== 'ALL',
    shiftFilter !== 'ALL',
  ]);

  const handleResetFilters = () => {
    setBranchFilter('ALL');
    setShiftFilter('ALL');
    handleSelectPreset('today');
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <ExpandableFilterPanel
        title="Filter Penjualan"
        ariaLabel="Filter Laporan Penjualan"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          branchFilter === 'ALL'
            ? 'Semua Cabang'
            : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
          shiftFilter === 'ALL' ? 'Semua Shift' : getShiftShortLabel(shiftFilter),
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={activeFilterCount}
        onReset={handleResetFilters}
        headerActions={
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredTx.length === 0}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-1.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
        }
        quickSlot={<DatePresetSelector value={preset} onChange={handleSelectPreset} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="report-branch" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="report-branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama} ({b.kode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-shift" className="block text-xs font-bold text-neutral-600 mb-1">
              Shift
            </label>
            <select
              id="report-shift"
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value as 'ALL' | ShiftId)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Shift</option>
              {SHIFT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="report-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label htmlFor="report-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="report-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>
      </ExpandableFilterPanel>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Total Omzet (Transaksi Selesai)</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(summary.omzet)}
          </div>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Transaksi Selesai</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#16A34A]">
            {summary.selesaiCount}
          </div>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Transaksi Dibatalkan</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {summary.batalCount}
          </div>
        </div>
      </div>

      {/* Summary Omset Per Shift */}
      <section aria-label="Summary Omset Per Shift" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)] flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#222222]">
              <Sun className="h-4 w-4" />
              <span>Summary {shiftSummary.shift1.label}</span>
            </div>
            <div className="mt-1.5 text-xl font-extrabold font-mono-num text-[#222222]">
              {formatRupiah(shiftSummary.shift1.omzet)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-neutral-600">
              {shiftSummary.shift1.count} transaksi selesai ({shiftSummary.shift1.percentage}% dari omzet)
            </div>
          </div>
          <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-3 py-1.5 font-mono-num text-sm font-extrabold text-[#222222]">
            {shiftSummary.shift1.percentage}%
          </span>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)] flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#222222]">
              <Moon className="h-4 w-4" />
              <span>Summary {shiftSummary.shift2.label}</span>
            </div>
            <div className="mt-1.5 text-xl font-extrabold font-mono-num text-[#222222]">
              {formatRupiah(shiftSummary.shift2.omzet)}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-neutral-600">
              {shiftSummary.shift2.count} transaksi selesai ({shiftSummary.shift2.percentage}% dari omzet)
            </div>
          </div>
          <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] px-3 py-1.5 font-mono-num text-sm font-extrabold text-[#222222]">
            {shiftSummary.shift2.percentage}%
          </span>
        </div>
      </section>

      {/* Transactions Table */}
      {filteredTx.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Belum ada transaksi pada periode ini</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Ubah filter cabang atau rentang tanggal untuk melihat riwayat penjualan lainnya.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">No. Transaksi</th>
                  <th className="px-4 py-3 font-bold">Waktu (WIB)</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Shift</th>
                  <th className="px-4 py-3 font-bold">Kasir</th>
                  <th className="px-4 py-3 font-bold">Metode</th>
                  <th className="px-4 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredTx.map((tx) => {
                  const branch = branchMap.get(tx.branchId);
                  const txShift = resolveTransactionShift(tx);
                  return (
                    <tr key={tx.id} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#222222] whitespace-nowrap">
                        {tx.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-neutral-700 whitespace-nowrap">
                        {formatDateTimeWIB(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {branch?.nama || tx.branchNama || tx.branchId}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-block rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] px-2.5 py-0.5 text-xs font-extrabold text-[#222222]">
                          {getShiftShortLabel(txShift)}
                        </span>
                      </td>
                      <td className="px-4 py-3">{tx.kasirNama}</td>
                      <td className="px-4 py-3 font-bold">{tx.metodeBayar}</td>
                      <td className="px-4 py-3 font-mono-num text-right font-extrabold">
                        {formatRupiah(tx.total)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${
                            tx.status === 'selesai'
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-[#DD3010] text-white'
                          }`}
                        >
                          {tx.status === 'selesai' ? 'Selesai' : 'Dibatalkan'}
                        </span>
                        {tx.status === 'dibatalkan' && tx.alasanBatal && (
                          <div className="mt-1 text-xs text-[#DD3010] font-semibold">
                            {tx.alasanBatal}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReceiptTx(tx)}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>Struk</span>
                          </button>
                          {tx.status === 'selesai' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(tx);
                                setAlasanBatal('');
                                setError('');
                              }}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-1 text-xs font-bold text-white hover:bg-[#b8260b]"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Batalkan</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cancel Transaction Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-tx-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="cancel-tx-title" className="text-xl font-extrabold text-[#222222]">
                Batalkan Transaksi
              </h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-neutral-700 mb-4">
              Transaksi <strong className="font-mono-num">{cancelTarget.nomorTransaksi}</strong>{' '}
              sebesar <strong>{formatRupiah(cancelTarget.total)}</strong> akan ditandai sebagai{' '}
              <strong>dibatalkan</strong> dan tidak dihitung ke omzet. Data tetap tersimpan untuk audit.
            </p>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleCancelSubmit} className="space-y-4">
              <div>
                <label htmlFor="cancel-reason" className="block text-sm font-bold mb-1">
                  Alasan Pembatalan (Wajib)
                </label>
                <textarea
                  id="cancel-reason"
                  rows={3}
                  value={alasanBatal}
                  onChange={(e) => setAlasanBatal(e.target.value)}
                  placeholder="Contoh: Salah input jumlah pesanan oleh kasir"
                  required
                  className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  disabled={cancelling}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-5 py-2 font-extrabold text-white hover:bg-[#b8260b] disabled:opacity-50"
                >
                  {cancelling ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        transaction={receiptTx}
        brand={brand}
        branch={receiptTx ? branchMap.get(receiptTx.branchId) : undefined}
        primaryButtonLabel="Tutup"
        onClose={() => setReceiptTx(null)}
      />
    </div>
  );
}

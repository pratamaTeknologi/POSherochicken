import { useMemo, useState } from 'react';
import { Moon, Receipt, Sun } from 'lucide-react';
import type { Branch, BrandSettings, ShiftId, Transaction } from '../../types/index';
import { formatDateTimeWIB, formatRupiah, getWIBISODate, toDate } from '../../utils/format';
import { buildFilterSummaryText } from '../../utils/filterUi';
import {
  computeShiftOmzetSummary,
  getShiftShortLabel,
  resolveTransactionShift,
  SHIFT_OPTIONS,
} from '../../utils/shift';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ReceiptModal } from '../ReceiptModal';

interface KasirHistoryProps {
  transactions: Transaction[];
  branch: Branch;
  brand: BrandSettings;
}

export function KasirHistory({ transactions, branch, brand }: KasirHistoryProps) {
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [shiftFilter, setShiftFilter] = useState<'ALL' | ShiftId>('ALL');
  const todayIso = getWIBISODate(new Date());

  const todayTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.branchId !== branch.id) return false;
      const dt = toDate(tx.createdAt);
      return dt ? getWIBISODate(dt) === todayIso : false;
    });
  }, [transactions, branch.id, todayIso]);

  const shiftSummary = useMemo(
    () => computeShiftOmzetSummary(todayTransactions),
    [todayTransactions]
  );

  const visibleTransactions = useMemo(() => {
    if (shiftFilter === 'ALL') return todayTransactions;
    return todayTransactions.filter((tx) => resolveTransactionShift(tx) === shiftFilter);
  }, [todayTransactions, shiftFilter]);

  return (
    <div className="space-y-5">
      {/* Summary Cards + Summary Omset Per Shift */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFEB2B] p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-[#222222]">
            Omzet Cabang Hari Ini (WIB)
          </div>
          <div className="mt-1.5 text-2xl xl:text-3xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(shiftSummary.totalOmzet)}
          </div>
          <div className="mt-1 text-xs font-bold text-[#222222]/80">
            {shiftSummary.totalCount} transaksi selesai
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#222222]">
            <Sun className="h-4 w-4 shrink-0" />
            <span>Shift 1 (Pagi - Sore)</span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(shiftSummary.shift1.omzet)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            {shiftSummary.shift1.count} transaksi ({shiftSummary.shift1.percentage}%)
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#222222]">
            <Moon className="h-4 w-4 shrink-0" />
            <span>Shift 2 (Sore - Pagi)</span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(shiftSummary.shift2.omzet)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            {shiftSummary.shift2.count} transaksi ({shiftSummary.shift2.percentage}%)
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Transaksi Selesai Hari Ini</div>
          <div className="mt-1.5 text-2xl xl:text-3xl font-extrabold font-mono-num text-[#222222]">
            {shiftSummary.totalCount}
          </div>
        </div>
      </div>

      {/* Filter Shift */}
      <ExpandableFilterPanel
        title="Filter Shift"
        ariaLabel="Filter Shift Riwayat"
        summary={buildFilterSummaryText([
          shiftFilter === 'ALL' ? 'Semua Shift' : getShiftShortLabel(shiftFilter),
          `${visibleTransactions.length} transaksi`,
        ])}
        activeCount={shiftFilter !== 'ALL' ? 1 : 0}
        onReset={() => setShiftFilter('ALL')}
      >
        <div>
          <div className="text-xs font-bold text-neutral-600 mb-2">Pilih Shift</div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter Shift Riwayat">
            <button
              type="button"
              onClick={() => setShiftFilter('ALL')}
              className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-4 py-1.5 text-sm font-extrabold whitespace-nowrap ${
                shiftFilter === 'ALL'
                  ? 'bg-[#FFEB2B] text-[#222222]'
                  : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
              }`}
            >
              Semua Shift
            </button>
            {SHIFT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShiftFilter(opt.id)}
                className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-4 py-1.5 text-sm font-extrabold whitespace-nowrap ${
                  shiftFilter === opt.id
                    ? 'bg-[#FFEB2B] text-[#222222]'
                    : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </ExpandableFilterPanel>

      {visibleTransactions.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">
            {todayTransactions.length === 0
              ? 'Belum Ada Transaksi Hari Ini'
              : 'Belum Ada Transaksi di Shift Ini'}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Transaksi yang diselesaikan di kasir hari ini akan muncul secara otomatis di sini.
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
                  <th className="px-4 py-3 font-bold">Shift</th>
                  <th className="px-4 py-3 font-bold">Kasir</th>
                  <th className="px-4 py-3 font-bold">Metode</th>
                  <th className="px-4 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Struk</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {visibleTransactions.map((tx) => {
                  const txShift = resolveTransactionShift(tx);
                  return (
                    <tr key={tx.id} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-mono-num font-bold whitespace-nowrap">
                        {tx.nomorTransaksi}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-neutral-700 whitespace-nowrap">
                        {formatDateTimeWIB(tx.createdAt)}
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
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                            tx.status === 'selesai'
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-[#DD3010] text-white'
                          }`}
                        >
                          {tx.status === 'selesai' ? 'Selesai' : 'Dibatalkan'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-xs font-bold hover:bg-[#FFEB2B]"
                        >
                          <Receipt className="h-4 w-4" />
                          <span>Lihat Struk</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ReceiptModal
        transaction={selectedTx}
        brand={brand}
        branch={branch}
        primaryButtonLabel="Tutup"
        onClose={() => setSelectedTx(null)}
      />
    </div>
  );
}

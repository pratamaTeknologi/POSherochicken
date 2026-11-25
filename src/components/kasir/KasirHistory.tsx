import { useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import type { Branch, BrandSettings, Transaction } from '../../types/index';
import { formatDateTimeWIB, formatRupiah, getWIBISODate, toDate } from '../../utils/format';
import { ReceiptModal } from '../ReceiptModal';

interface KasirHistoryProps {
  transactions: Transaction[];
  branch: Branch;
  brand: BrandSettings;
}

export function KasirHistory({ transactions, branch, brand }: KasirHistoryProps) {
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const todayIso = getWIBISODate(new Date());

  const todayTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.branchId !== branch.id) return false;
      const dt = toDate(tx.createdAt);
      return dt ? getWIBISODate(dt) === todayIso : false;
    });
  }, [transactions, branch.id, todayIso]);

  const todayOmzet = useMemo(() => {
    return todayTransactions
      .filter((t) => t.status === 'selesai')
      .reduce((sum, t) => sum + t.total, 0);
  }, [todayTransactions]);

  const completedCount = useMemo(
    () => todayTransactions.filter((t) => t.status === 'selesai').length,
    [todayTransactions]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFEB2B] p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-[#222222]">
            Omzet Cabang Hari Ini (WIB)
          </div>
          <div className="mt-1.5 text-3xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(todayOmzet)}
          </div>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Transaksi Selesai Hari Ini</div>
          <div className="mt-1.5 text-3xl font-extrabold font-mono-num text-[#222222]">
            {completedCount}
          </div>
        </div>
      </div>

      {todayTransactions.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Belum Ada Transaksi Hari Ini</h2>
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
                  <th className="px-4 py-3 font-bold">Kasir</th>
                  <th className="px-4 py-3 font-bold">Metode</th>
                  <th className="px-4 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Struk</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {todayTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FFFDF5]">
                    <td className="px-4 py-3 font-mono-num font-bold whitespace-nowrap">
                      {tx.nomorTransaksi}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-neutral-700 whitespace-nowrap">
                      {formatDateTimeWIB(tx.createdAt)}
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
                ))}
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

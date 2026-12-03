import { useMemo, useState } from 'react';
import type { Branch, StockItem, StockStatus } from '../../types/index';
import { formatDateTimeWIB } from '../../utils/format';
import { buildFilterSummaryText, countActiveFilters } from '../../utils/filterUi';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';

interface StockMonitoringProps {
  stocks: StockItem[];
  branches: Branch[];
}

const STATUS_STYLE: Record<StockStatus, { label: string; badgeClass: string }> = {
  aman: { label: 'Aman', badgeClass: 'bg-[#16A34A] text-white' },
  menipis: { label: 'Menipis', badgeClass: 'bg-[#FFEB2B] text-[#222222]' },
  habis: { label: 'Habis', badgeClass: 'bg-[#DD3010] text-white' },
};

export function StockMonitoring({ stocks, branches }: StockMonitoringProps) {
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const filteredStocks = useMemo(() => {
    return stocks
      .filter((s) => {
        if (branchFilter !== 'ALL' && s.branchId !== branchFilter) return false;
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const order = { habis: 0, menipis: 1, aman: 2 };
        return order[a.status] - order[b.status] || a.namaBahan.localeCompare(b.namaBahan);
      });
  }, [stocks, branchFilter, statusFilter]);

  const counts = useMemo(() => {
    return {
      aman: stocks.filter((s) => s.status === 'aman').length,
      menipis: stocks.filter((s) => s.status === 'menipis').length,
      habis: stocks.filter((s) => s.status === 'habis').length,
    };
  }, [stocks]);

  return (
    <div className="space-y-5">
      {/* Status Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 flex items-center justify-between shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <span className="text-sm font-bold text-[#222222]">Stok Aman</span>
          <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-3 py-1 font-mono-num text-lg font-extrabold text-white">
            {counts.aman}
          </span>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 flex items-center justify-between shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <span className="text-sm font-bold text-[#222222]">Stok Menipis</span>
          <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-3 py-1 font-mono-num text-lg font-extrabold text-[#222222]">
            {counts.menipis}
          </span>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 flex items-center justify-between shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <span className="text-sm font-bold text-[#222222]">Stok Habis</span>
          <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-1 font-mono-num text-lg font-extrabold text-white">
            {counts.habis}
          </span>
        </div>
      </div>

      {/* Filters */}
      <ExpandableFilterPanel
        title="Filter Stok"
        ariaLabel="Filter Monitoring Stok"
        summary={buildFilterSummaryText([
          branchFilter === 'ALL'
            ? 'Semua Cabang'
            : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
          statusFilter === 'ALL' ? 'Semua Status' : STATUS_STYLE[statusFilter].label,
          `${filteredStocks.length} bahan`,
        ])}
        activeCount={countActiveFilters([branchFilter !== 'ALL', statusFilter !== 'ALL'])}
        onReset={() => {
          setBranchFilter('ALL');
          setStatusFilter('ALL');
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="sm:w-64">
            <label htmlFor="stock-branch-filter" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="stock-branch-filter"
              aria-label="Filter cabang stok"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm font-bold"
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
            <div className="text-xs font-bold text-neutral-600 mb-1">Status Stok</div>
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'habis', 'menipis', 'aman'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-4 py-2 text-sm font-bold whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {st === 'ALL' ? 'Semua Status' : STATUS_STYLE[st].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ExpandableFilterPanel>

      {filteredStocks.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">
            {stocks.length === 0 ? 'Belum ada data stok' : 'Tidak ada stok sesuai filter'}
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {stocks.length === 0
              ? 'Kasir di masing-masing cabang dapat menginput dan memperbarui stok bahan baku melalui halaman Kasir.'
              : 'Ubah pilihan cabang atau status stok pada filter untuk melihat data lainnya.'}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Nama Bahan</th>
                  <th className="px-4 py-3 font-bold text-right">Jumlah</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Diperbarui (WIB)</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredStocks.map((item) => {
                  const branch = branchMap.get(item.branchId);
                  const st = STATUS_STYLE[item.status];
                  const rowHighlight =
                    item.status === 'habis'
                      ? 'bg-[#DD3010]/10'
                      : item.status === 'menipis'
                      ? 'bg-[#FFEB2B]/25'
                      : 'bg-white';
                  return (
                    <tr key={item.id} className={rowHighlight}>
                      <td className="px-4 py-3 font-bold text-[#222222]">
                        {branch ? `${branch.nama} (${branch.kode})` : item.branchId}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#222222]">{item.namaBahan}</td>
                      <td className="px-4 py-3 font-mono-num text-right font-bold">
                        {item.jumlah} {item.satuan}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-neutral-700">
                        {formatDateTimeWIB(item.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

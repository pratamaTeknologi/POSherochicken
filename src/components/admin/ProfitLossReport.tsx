import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download } from 'lucide-react';
import type { Branch, Expense, MenuItem, Transaction } from '../../types/index';
import {
  formatRupiah,
  getWIBDatePresetRange,
  type DatePreset,
} from '../../utils/format';
import {
  buildFilterSummaryText,
  countActiveFilters,
  formatFilterDateRangeSummary,
  getDatePresetLabel,
} from '../../utils/filterUi';
import { exportProfitLossToExcel } from '../../utils/excel';
import { computeProfitLossStats } from '../../utils/pos';
import { DatePresetSelector } from '../DatePresetSelector';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';

interface ProfitLossReportProps {
  transactions: Transaction[];
  expenses: Expense[];
  branches: Branch[];
  menus?: MenuItem[];
}

const EMPTY_MENUS: MenuItem[] = [];

const KPI_CARD =
  'rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]';

export function ProfitLossReport({
  transactions,
  expenses,
  branches,
  menus = EMPTY_MENUS,
}: ProfitLossReportProps) {
  const initialRange = getWIBDatePresetRange('month');

  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDatePresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const stats = useMemo(
    () =>
      computeProfitLossStats(
        transactions,
        expenses,
        branches,
        startDate,
        endDate,
        branchFilter,
        menus
      ),
    [transactions, expenses, branches, startDate, endDate, branchFilter, menus]
  );

  const handleExportExcel = () => {
    exportProfitLossToExcel(
      stats,
      startDate,
      endDate,
      `laba-rugi-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.xlsx`
    );
  };

  const formatYAxis = (val: number) =>
    val >= 1_000_000
      ? `${(val / 1_000_000).toFixed(1)}jt`
      : val >= 1000
      ? `${Math.round(val / 1000)}rb`
      : String(val);

  const hasDailyActivity = stats.dailySeries.some((d) => d.omzet > 0 || d.pengeluaran > 0);

  const selectedBranchName =
    branchFilter === 'ALL'
      ? 'Semua Cabang'
      : (branches.find((b) => b.id === branchFilter)?.nama ?? 'Cabang Dipilih');

  const activeFilterCount = countActiveFilters([
    preset !== 'month',
    branchFilter !== 'ALL',
  ]);

  const handleResetFilters = () => {
    setBranchFilter('ALL');
    handleSelectPreset('month');
  };

  return (
    <div className="space-y-6">
      {/* Filter Card */}
      <ExpandableFilterPanel
        title="Filter Laba Rugi"
        ariaLabel="Filter Laporan Laba Rugi"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          selectedBranchName,
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={activeFilterCount}
        onReset={handleResetFilters}
        headerActions={
          <button
            type="button"
            onClick={handleExportExcel}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-1.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
        }
        quickSlot={<DatePresetSelector value={preset} onChange={handleSelectPreset} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pl-branch" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="pl-branch"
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
            <label htmlFor="pl-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="pl-start"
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
            <label htmlFor="pl-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="pl-end"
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

      {/* Summary KPI Cards */}
      <section
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
        aria-label="Ringkasan Laba Rugi"
      >
        <div className={KPI_CARD}>
          <div className="text-sm font-bold text-neutral-600">Omzet (Transaksi Selesai)</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(stats.totalOmzet)}
          </div>
        </div>

        <div className={KPI_CARD}>
          <div className="text-sm font-bold text-neutral-600">HPP (Harga Pokok)</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(stats.totalHpp)}
          </div>
        </div>

        <div className={KPI_CARD}>
          <div className="text-sm font-bold text-neutral-600">Laba Kotor (Omzet - HPP)</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.labaKotor >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
            }`}
          >
            {formatRupiah(stats.labaKotor)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Margin kotor {stats.marginKotorPct}%
          </div>
        </div>

        <div className={KPI_CARD}>
          <div className="text-sm font-bold text-neutral-600">Biaya Operasional</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(stats.biayaOperasional)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Pengeluaran selain Bahan Baku
          </div>
        </div>

        <div className={KPI_CARD}>
          <div className="text-sm font-bold text-neutral-600">Laba Bersih</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.labaBersih >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
            }`}
          >
            {formatRupiah(stats.labaBersih)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Laba Kotor - Biaya Operasional
          </div>
        </div>
      </section>

      {/* HPP notes */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 text-sm space-y-1.5">
        <p className="font-semibold text-[#222222]">
          Pembelian Bahan Baku periode ini:{' '}
          <span className="font-mono-num font-extrabold">
            {formatRupiah(stats.pembelianBahanBaku)}
          </span>{' '}
          <span className="text-neutral-600">
            (info arus kas, tidak dikurangkan lagi karena biaya bahan sudah dihitung lewat HPP).
          </span>
        </p>
        {stats.hppCoverage.missingQty > 0 && (
          <p className="flex items-start gap-2 font-bold text-[#DD3010]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {stats.hppCoverage.missingQty} dari {stats.hppCoverage.totalQty} porsi terjual belum
              punya HPP karena menunya belum punya resep. Sampai resep diatur di menu HPP &amp;
              Resep, HPP tercatat lebih kecil dan laba lebih besar dari seharusnya.
            </span>
          </p>
        )}
        {stats.hppCoverage.estimatedTxCount > 0 && (
          <p className="text-neutral-700">
            {stats.hppCoverage.estimatedTxCount} transaksi dibuat sebelum HPP tercatat, jadi HPP-nya
            diestimasi dari HPP menu saat ini.
          </p>
        )}
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Omzet vs Pengeluaran */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Omzet vs HPP &amp; Biaya Operasional Harian
          </h2>
          {!hasDailyActivity ? (
            <div className="py-12 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-sm font-bold text-[#222222]">
                Belum ada omzet atau pengeluaran pada periode ini.
              </p>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailySeries} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#222222', fontSize: 12, fontWeight: 700 }}
                    axisLine={{ stroke: '#222222', strokeWidth: 2 }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatYAxis}
                    tick={{ fill: '#222222', fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: '#222222', strokeWidth: 2 }}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '2px solid #222222',
                      borderRadius: '8px',
                      fontWeight: 700,
                    }}
                  />
                  <Legend />
                  <Bar
                    dataKey="omzet"
                    name="Omzet"
                    fill="#16A34A"
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                  <Bar
                    dataKey="hpp"
                    name="HPP"
                    fill="#FFB81C"
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                  <Bar
                    dataKey="biayaOperasional"
                    name="Biaya Operasional"
                    fill="#DD3010"
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Expenses by Category */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Pengeluaran per Kategori
          </h2>
          {stats.categoryBreakdown.length === 0 ? (
            <div className="py-12 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-sm font-bold text-[#222222]">
                Belum ada pengeluaran aktif pada periode ini.
              </p>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.categoryBreakdown}
                  margin={{ top: 10, right: 16, left: 8, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                  <XAxis
                    dataKey="kategori"
                    tick={{ fill: '#222222', fontSize: 11, fontWeight: 700 }}
                    axisLine={{ stroke: '#222222', strokeWidth: 2 }}
                    tickLine={false}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={55}
                  />
                  <YAxis
                    tickFormatter={formatYAxis}
                    tick={{ fill: '#222222', fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: '#222222', strokeWidth: 2 }}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '2px solid #222222',
                      borderRadius: '8px',
                      fontWeight: 700,
                    }}
                  />
                  <Bar
                    dataKey="total"
                    name="Pengeluaran"
                    fill="#FFB81C"
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Branch Comparison Table */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="px-5 py-4 border-b-[0.4px] border-[#222222] flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Perbandingan Laba Rugi per Cabang
          </h2>
          <span className="text-xs font-bold text-neutral-600">
            Periode {startDate || '-'} s/d {endDate || '-'}
          </span>
        </div>

        {stats.branchComparison.length === 0 ? (
          <div className="p-10 text-center bg-[#FFFDF5]">
            <p className="text-sm font-bold text-[#222222]">
              Belum ada cabang terdaftar untuk dibandingkan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold text-right">Omzet</th>
                  <th className="px-4 py-3 font-bold text-right">HPP</th>
                  <th className="px-4 py-3 font-bold text-right">Laba Kotor</th>
                  <th className="px-4 py-3 font-bold text-right">Biaya Operasional</th>
                  <th className="px-4 py-3 font-bold text-right">Laba Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {stats.branchComparison.map((row) => (
                  <tr key={row.branchId} className="hover:bg-[#FFFDF5]">
                    <td className="px-4 py-3 font-bold text-[#222222]">
                      {row.branchNama}{' '}
                      <span className="text-xs text-neutral-500">({row.branchKode})</span>
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold">
                      {formatRupiah(row.omzet)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold text-[#DD3010]">
                      {formatRupiah(row.hpp)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold">
                      {formatRupiah(row.labaKotor)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold text-[#DD3010]">
                      {formatRupiah(row.biayaOperasional)}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono-num text-right font-extrabold ${
                        row.laba >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
                      }`}
                    >
                      {formatRupiah(row.laba)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-[0.4px] border-[#222222] bg-[#FFFDF5]">
                <tr>
                  <td className="px-4 py-3 font-extrabold text-[#222222]">TOTAL</td>
                  <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#222222]">
                    {formatRupiah(stats.totalOmzet)}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#DD3010]">
                    {formatRupiah(stats.totalHpp)}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#222222]">
                    {formatRupiah(stats.labaKotor)}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#DD3010]">
                    {formatRupiah(stats.biayaOperasional)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono-num text-right font-extrabold ${
                      stats.labaBersih >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
                    }`}
                  >
                    {formatRupiah(stats.labaBersih)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Gross Profit per Menu */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="px-5 py-4 border-b-[0.4px] border-[#222222] flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#222222]">Laba Kotor per Menu</h2>
          <span className="text-xs font-bold text-neutral-600">
            {stats.menuProfit.length} menu terjual
          </span>
        </div>

        {stats.menuProfit.length === 0 ? (
          <div className="p-10 text-center bg-[#FFFDF5]">
            <p className="text-sm font-bold text-[#222222]">
              Belum ada menu terjual pada periode ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Menu</th>
                  <th className="px-4 py-3 font-bold text-right">Qty</th>
                  <th className="px-4 py-3 font-bold text-right">Omzet</th>
                  <th className="px-4 py-3 font-bold text-right">HPP</th>
                  <th className="px-4 py-3 font-bold text-right">Laba Kotor</th>
                  <th className="px-4 py-3 font-bold text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {stats.menuProfit.map((m) => (
                  <tr key={m.menuId || m.nama} className="hover:bg-[#FFFDF5]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#222222]">{m.nama}</div>
                      {m.hppMissing ? (
                        <div className="text-xs font-bold text-[#DD3010]">Belum ada resep / HPP</div>
                      ) : m.hppEstimated ? (
                        <div className="text-xs font-semibold text-neutral-500">
                          Sebagian HPP diestimasi
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right">{m.qty}</td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold">
                      {formatRupiah(m.omzet)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold text-[#DD3010]">
                      {formatRupiah(m.hpp)}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono-num text-right font-extrabold ${
                        m.labaKotor >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
                      }`}
                    >
                      {formatRupiah(m.labaKotor)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold">{m.marginPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

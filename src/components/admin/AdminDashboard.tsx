import { useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppUser,
  Branch,
  Expense,
  MenuItem,
  StockItem,
  Transaction,
} from '../../types/index';
import {
  formatDateWIB,
  formatRupiah,
  getWIBDashboardPresetRange,
  wibIsoDateToDate,
  type DashboardFilterPreset,
} from '../../utils/format';
import {
  buildFilterSummaryText,
  formatFilterDateRangeSummary,
  getDashboardPresetLabel,
} from '../../utils/filterUi';
import {
  buildDashboardProfitPieData,
  type ProfitPieMode,
} from '../../utils/dashboardCharts';
import { computeDashboardStats } from '../../utils/pos';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import type { AdminTab } from './AdminLayout';

interface AdminDashboardProps {
  currentUser: AppUser;
  branches: Branch[];
  transactions: Transaction[];
  expenses: Expense[];
  stocks: StockItem[];
  menus?: MenuItem[];
  onNavigate: (tab: AdminTab) => void;
}

const EMPTY_MENUS: MenuItem[] = [];

const CHART_COLORS =['#16A34A', '#4ADE80', '#15803D', '#86EFAC'];

const PRESET_OPTIONS: Array<{ id: DashboardFilterPreset; label: string }> = [
  { id: 'day', label: 'Per Hari' },
  { id: 'week', label: 'Minggu' },
  { id: 'month', label: 'Bulan' },
  { id: 'year', label: 'Tahun' },
  { id: 'custom', label: 'Range Tanggal' },
];

export function AdminDashboard({
  currentUser,
  branches,
  transactions,
  expenses,
  stocks,
  menus = EMPTY_MENUS,
  onNavigate,
}: AdminDashboardProps) {
  const initialWeek = getWIBDashboardPresetRange('week');
  const [preset, setPreset] = useState<DashboardFilterPreset>('week');
  const [startDate, setStartDate] = useState<string>(initialWeek.startDate);
  const [endDate, setEndDate] = useState<string>(initialWeek.endDate);
  const [pieMode, setPieMode] = useState<ProfitPieMode>('omzet');

  const handleSelectPreset = (next: DashboardFilterPreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDashboardPresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const stats = useMemo(
    () =>
      computeDashboardStats(
        transactions,
        branches,
        stocks,
        new Date(),
        expenses,
        startDate,
        endDate,
        menus
      ),
    [transactions, branches, stocks, expenses, startDate, endDate, menus]
  );

  const periodLabel = useMemo(() => {
    if (preset === 'day') return 'Hari Ini';
    if (preset === 'week') return '7 Hari Terakhir';
    if (preset === 'month') return 'Bulan Ini';
    if (preset === 'year') return 'Tahun Ini';
    if (startDate && endDate && startDate === endDate) {
      return formatDateWIB(wibIsoDateToDate(startDate));
    }
    if (startDate && endDate) {
      return `${formatDateWIB(wibIsoDateToDate(startDate))} - ${formatDateWIB(wibIsoDateToDate(endDate))}`;
    }
    return 'Rentang Dipilih';
  }, [preset, startDate, endDate]);

  const pieSummary = useMemo(
    () => buildDashboardProfitPieData(stats, pieMode),
    [stats, pieMode]
  );

  const completedTransactions = transactions.filter((t) => t.status === 'selesai');
  const chartBranches = branches.slice(0, 4);

  return (
    <div className="space-y-6">
      {currentUser.isInitialPassword && (
        <section
          role="alert"
          className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#DD3010] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-white shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
        >
          <div className="font-extrabold text-sm sm:text-base">
            Segera ganti password akun admin awal
          </div>
          <button
            type="button"
            onClick={() => onNavigate('password')}
            className="min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap shrink-0"
          >
            Ganti Password
          </button>
        </section>
      )}

      {/* Dashboard Date Filter */}
      <ExpandableFilterPanel
        title="Filter Periode"
        ariaLabel="Filter Periode Dashboard"
        summary={buildFilterSummaryText([
          getDashboardPresetLabel(preset),
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={preset !== 'week' ? 1 : 0}
        onReset={() => handleSelectPreset('week')}
        quickSlot={
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-neutral-600">Periode Data Dashboard</div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pilih Periode Dashboard">
              {PRESET_OPTIONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleSelectPreset(btn.id)}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap ${
                    preset === btn.id
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="dash-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="dash-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPreset('custom');
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-mono-num font-bold"
            />
          </div>

          <div>
            <label htmlFor="dash-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="dash-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPreset('custom');
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-mono-num font-bold"
            />
          </div>
        </div>
      </ExpandableFilterPanel>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Ringkasan Periode">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Omzet ({periodLabel})</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(stats.periodRevenue)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">HPP + Biaya Operasional ({periodLabel})</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(stats.periodHpp + stats.periodOperationalExpense)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            HPP {formatRupiah(stats.periodHpp)} · Operasional{' '}
            {formatRupiah(stats.periodOperationalExpense)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Laba Bersih ({periodLabel})</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.periodProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
            }`}
          >
            {formatRupiah(stats.periodProfit)}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Laba Kotor {formatRupiah(stats.periodGrossProfit)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Transaksi ({periodLabel})</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {stats.periodCount}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Cabang Aktif</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {stats.activeBranchCount}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Stok Menipis / Habis</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.lowStockCount > 0 ? 'text-[#DD3010]' : 'text-[#222222]'
            }`}
          >
            {stats.lowStockCount}
          </div>
        </div>
      </section>

      {/* Sales Chart per Branch */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Penjualan per Cabang ({periodLabel})
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-neutral-600">
            {stats.chartGranularity !== 'day' && (
              <span>
                {stats.chartGranularity === 'month' ? 'Agregasi per bulan' : 'Agregasi per minggu'}
              </span>
            )}
            {branches.length > 4 && <span>Menampilkan 4 cabang teratas di grafik</span>}
          </div>
        </div>

        {branches.length === 0 || completedTransactions.length === 0 ? (
          <div className="py-12 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
            <p className="text-base font-bold text-[#222222]">
              Belum ada data penjualan untuk ditampilkan di grafik.
            </p>
            <p className="text-sm text-neutral-600 mt-1">
              Grafik penjualan akan muncul otomatis setelah kasir mencatat transaksi.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.chartData} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#222222', fontSize: 12, fontWeight: 700 }}
                  axisLine={{ stroke: '#222222', strokeWidth: 2 }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) =>
                    val >= 1_000_000
                      ? `${(val / 1_000_000).toFixed(1)}jt`
                      : val >= 1000
                      ? `${Math.round(val / 1000)}rb`
                      : String(val)
                  }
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
                {chartBranches.map((branch, idx) => (
                  <Bar
                    key={branch.id}
                    dataKey={branch.id}
                    name={branch.nama}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Pie Chart: Laba Bersih vs Laba Kotor */}
      <section
        aria-label="Grafik Komposisi Laba Bersih dan Laba Kotor"
        data-testid="profit-pie-section"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-extrabold text-[#222222]">
              Komposisi Laba Bersih vs Laba Kotor ({periodLabel})
            </h2>
            <p className="text-xs font-semibold text-neutral-600 mt-0.5">
              {pieMode === 'omzet'
                ? 'Proporsi HPP, Biaya Operasional, dan Laba Bersih dari total omzet (Laba Kotor = Laba Bersih + Biaya Operasional)'
                : 'Pemecahan Laba Kotor (Omzet - HPP) menjadi Laba Bersih dan Biaya Operasional'}
            </p>
          </div>

          <div
            role="group"
            aria-label="Pilih Tampilan Pie Chart Laba"
            className="flex flex-wrap items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => setPieMode('omzet')}
              aria-pressed={pieMode === 'omzet'}
              className={`min-h-[40px] rounded-lg border-[0.4px] px-3.5 py-1.5 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                pieMode === 'omzet'
                  ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                  : 'border-[#222222]/50 bg-white text-[#222222] hover:bg-[#FFFDF5]'
              }`}
            >
              Komposisi Omzet
            </button>
            <button
              type="button"
              onClick={() => setPieMode('gross')}
              aria-pressed={pieMode === 'gross'}
              className={`min-h-[40px] rounded-lg border-[0.4px] px-3.5 py-1.5 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                pieMode === 'gross'
                  ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                  : 'border-[#222222]/50 bg-white text-[#222222] hover:bg-[#FFFDF5]'
              }`}
            >
              Rincian Laba Kotor
            </button>
          </div>
        </div>

        {!pieSummary.hasAnyActivity ? (
          <div className="py-12 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
            <p className="text-base font-bold text-[#222222]">
              Belum ada data omzet, HPP, atau biaya operasional pada periode ini.
            </p>
            <p className="text-sm text-neutral-600 mt-1">
              Grafik komposisi laba akan muncul otomatis setelah ada transaksi penjualan atau pengeluaran aktif.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Donut Chart */}
            <div className="lg:col-span-5 min-w-0">
              {pieSummary.canRenderPie ? (
                <div
                  data-testid="profit-pie-chart"
                  className="relative h-72 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieSummary.slices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="60%"
                        outerRadius="88%"
                        paddingAngle={pieSummary.slices.length > 1 ? 2 : 0}
                        stroke="#222222"
                        strokeWidth={1.5}
                        isAnimationActive={false}
                      >
                        {pieSummary.slices.map((slice) => (
                          <Cell key={slice.key} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value, name) => {
                          const num = Number(value ?? 0);
                          const matched = pieSummary.slices.find((s) => s.name === String(name));
                          const pctText = matched ? ` (${matched.percentage}%)` : '';
                          return [`${formatRupiah(num)}${pctText}`, String(name)];
                        }}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '2px solid #222222',
                          borderRadius: '8px',
                          fontWeight: 700,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                    <span className="text-[11px] sm:text-xs font-bold text-neutral-600">
                      {pieSummary.centerLabel}
                    </span>
                    <span className="mt-0.5 max-w-[136px] text-sm sm:text-base font-extrabold font-mono-num leading-tight text-[#222222]">
                      {formatRupiah(pieSummary.centerValue)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="h-72 flex flex-col items-center justify-center p-6 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
                  <p className="text-sm font-bold text-[#222222]">
                    {pieSummary.emptyReason}
                  </p>
                </div>
              )}
            </div>

            {/* Laba Kotor vs Laba Bersih Breakdown */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b-[0.4px] border-neutral-200">
                <div>
                  <div className="text-xs font-bold text-neutral-600">
                    Laba Kotor (Omzet - HPP)
                  </div>
                  <div
                    className={`mt-1 text-xl sm:text-2xl font-extrabold font-mono-num ${
                      pieSummary.labaKotor >= 0 ? 'text-[#222222]' : 'text-[#DD3010]'
                    }`}
                  >
                    {formatRupiah(pieSummary.labaKotor)}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-neutral-600 font-mono-num">
                    Margin kotor {pieSummary.marginKotorPct}% dari omzet
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-neutral-600">
                    Laba Bersih (Laba Kotor - Operasional)
                  </div>
                  <div
                    className={`mt-1 text-xl sm:text-2xl font-extrabold font-mono-num ${
                      pieSummary.labaBersih >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
                    }`}
                  >
                    {formatRupiah(pieSummary.labaBersih)}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-neutral-600 font-mono-num">
                    Margin bersih {pieSummary.marginBersihPct}% dari omzet
                  </div>
                </div>
              </div>

              {pieSummary.labaKotor > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#222222]">
                    <span>Rasio Laba Bersih terhadap Laba Kotor</span>
                    <span className="font-mono-num">{pieSummary.netShareOfGrossPct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full border-[0.4px] border-[#222222]/30 bg-[#FFFDF5] overflow-hidden">
                    <div
                      className="h-full bg-[#16A34A]"
                      style={{
                        width: `${Math.min(100, Math.max(0, pieSummary.netShareOfGrossPct))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {pieSummary.slices.length > 0 && (
                <div className="divide-y-[0.4px] divide-neutral-200 border-t-[0.4px] border-b-[0.4px] border-neutral-200">
                  {pieSummary.slices.map((slice) => (
                    <div
                      key={slice.key}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3.5 w-3.5 rounded-sm border-[0.4px] border-[#222222] shrink-0"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="font-bold text-[#222222]">{slice.name}</span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 font-mono-num ml-auto">
                        <span className="font-bold text-[#222222]">
                          {formatRupiah(slice.value)}
                        </span>
                        <span className="min-w-[44px] text-right font-extrabold text-neutral-700">
                          {slice.percentage}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {pieSummary.isNetLoss && (
                <div className="rounded-lg border-[0.4px] border-[#DD3010]/40 bg-[#FFFDF5] px-3.5 py-2.5 text-xs font-bold text-[#DD3010]">
                  Rugi bersih sebesar{' '}
                  <span className="font-mono-num">
                    {formatRupiah(Math.abs(pieSummary.labaBersih))}
                  </span>{' '}
                  karena total HPP dan biaya operasional melampaui omzet periode ini.
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('profitloss')}
                  className="min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-1.5 text-xs sm:text-sm font-extrabold text-[#222222] hover:bg-[#FFEB2B] whitespace-nowrap shrink-0"
                >
                  Lihat Laporan Laba Rugi
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Summary Omset Per Shift */}
      <section
        aria-label="Summary Omset Per Shift"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-4">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Summary Omset Per Shift ({periodLabel})
          </h2>
          <span className="text-xs font-semibold text-neutral-600">
            Total {stats.shiftSummary.totalCount} transaksi selesai
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[stats.shiftSummary.shift1, stats.shiftSummary.shift2].map((row) => (
            <div
              key={row.shift}
              className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold text-sm text-[#222222]">
                  {row.shift === 'shift1' ? (
                    <Sun className="h-4 w-4 shrink-0" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{row.label}</span>
                </div>
                <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-2.5 py-0.5 font-mono-num text-xs font-extrabold text-[#222222]">
                  {row.percentage}%
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div className="text-2xl font-extrabold font-mono-num text-[#222222]">
                  {formatRupiah(row.omzet)}
                </div>
                <div className="text-xs font-bold text-neutral-600">
                  {row.count} transaksi
                </div>
              </div>

              <div className="h-2 w-full rounded-full border-[0.4px] border-[#222222]/30 bg-white overflow-hidden">
                <div
                  className="h-full bg-[#FFEB2B]"
                  style={{ width: `${Math.min(100, Math.max(0, row.percentage))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom 2 Columns: Top Menus & Branch Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Menus */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Menu Terlaris ({periodLabel})
          </h2>
          {stats.topMenus.length === 0 ? (
            <div className="py-10 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-sm font-bold text-[#222222]">
                Belum ada transaksi penjualan pada periode ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b-[0.4px] border-[#222222] text-neutral-600">
                    <th className="py-2 pr-3 font-bold w-14">Rank</th>
                    <th className="py-2 px-3 font-bold">Menu</th>
                    <th className="py-2 px-3 font-bold text-right">Terjual</th>
                    <th className="py-2 pl-3 font-bold text-right">Omzet</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {stats.topMenus.map((item) => (
                    <tr key={item.nama}>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md border-[0.4px] px-1.5 font-mono-num text-xs font-extrabold ${
                            item.rank === 1
                              ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                              : item.rank <= 3
                              ? 'border-[#222222]/60 bg-[#FFFDF5] text-[#222222]'
                              : 'border-neutral-300 bg-white text-neutral-700'
                          }`}
                        >
                          {item.rank}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#222222]">{item.nama}</td>
                      <td className="py-2.5 px-3 font-mono-num text-right font-semibold">
                        {item.qty}
                      </td>
                      <td className="py-2.5 pl-3 font-mono-num text-right font-bold">
                        {formatRupiah(item.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Branch Comparison */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Perbandingan Antar Cabang ({periodLabel})
          </h2>
          {branches.length === 0 ? (
            <div className="py-10 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-sm font-bold text-[#222222] mb-3">
                Belum ada cabang terdaftar.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('branches')}
                className="min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
              >
                Tambah Cabang
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b-[0.4px] border-[#222222] text-neutral-600">
                    <th className="py-2 pr-3 font-bold">Cabang</th>
                    <th className="py-2 px-3 font-bold text-right">Trx</th>
                    <th className="py-2 px-3 font-bold text-right">Omzet</th>
                    <th className="py-2 pl-3 font-bold text-right">Laba Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {stats.branchComparison.map((b) => (
                    <tr key={b.branchId}>
                      <td className="py-2.5 pr-3 font-bold text-[#222222]">
                        {b.branchNama}{' '}
                        <span className="text-xs text-neutral-500">({b.branchKode})</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right">{b.periodCount}</td>
                      <td className="py-2.5 px-3 font-mono-num text-right font-bold">
                        {formatRupiah(b.periodRevenue)}
                      </td>
                      <td
                        className={`py-2.5 pl-3 font-mono-num text-right font-bold ${
                          b.periodProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
                        }`}
                      >
                        {formatRupiah(b.periodProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

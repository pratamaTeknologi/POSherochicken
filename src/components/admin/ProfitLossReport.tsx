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
import { Download } from 'lucide-react';
import type { Branch, Expense, Transaction } from '../../types/index';
import {
  formatRupiah,
  getLastNDaysWIB,
  getWIBISODate,
  getWIBMonthStartISO,
} from '../../utils/format';
import { computeProfitLossStats, exportProfitLossToCsv } from '../../utils/pos';

type DatePreset = 'today' | '7days' | 'month' | 'custom';

interface ProfitLossReportProps {
  transactions: Transaction[];
  expenses: Expense[];
  branches: Branch[];
}

export function ProfitLossReport({
  transactions,
  expenses,
  branches,
}: ProfitLossReportProps) {
  const todayIso = getWIBISODate(new Date());
  const monthStartIso = getWIBMonthStartISO(new Date());

  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState<string>(monthStartIso);
  const [endDate, setEndDate] = useState<string>(todayIso);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    const now = new Date();
    const today = getWIBISODate(now);
    if (next === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (next === '7days') {
      setStartDate(getLastNDaysWIB(7, now)[0]?.isoDate ?? today);
      setEndDate(today);
    } else if (next === 'month') {
      setStartDate(getWIBMonthStartISO(now));
      setEndDate(today);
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
        branchFilter
      ),
    [transactions, expenses, branches, startDate, endDate, branchFilter]
  );

  const handleExportCsv = () => {
    const csv = exportProfitLossToCsv(stats, startDate, endDate);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laba-rugi-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formatYAxis = (val: number) =>
    val >= 1_000_000
      ? `${(val / 1_000_000).toFixed(1)}jt`
      : val >= 1000
      ? `${Math.round(val / 1000)}rb`
      : String(val);

  const hasDailyActivity = stats.dailySeries.some((d) => d.omzet > 0 || d.pengeluaran > 0);

  return (
    <div className="space-y-6">
      {/* Filter Card */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 space-y-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pilih Rentang Tanggal">
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: '7days', label: '7 Hari' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'custom', label: 'Pilih Sendiri' },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((btn) => (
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

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-1.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
      </section>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Ringkasan Laba Rugi">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Total Omzet (Transaksi Selesai)</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(stats.totalOmzet)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Total Pengeluaran (Aktif)</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(stats.totalPengeluaran)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Laba Bersih (Omzet - Pengeluaran)</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.labaBersih >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
            }`}
          >
            {formatRupiah(stats.labaBersih)}
          </div>
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Omzet vs Pengeluaran */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Omzet vs Pengeluaran Harian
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
                    fill="#FFEB2B"
                    stroke="#222222"
                    strokeWidth={1.5}
                  />
                  <Bar
                    dataKey="pengeluaran"
                    name="Pengeluaran"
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
                  <th className="px-4 py-3 font-bold text-right">Pengeluaran</th>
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
                      {formatRupiah(row.pengeluaran)}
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
                    {formatRupiah(stats.totalPengeluaran)}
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
    </div>
  );
}

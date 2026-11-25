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
import { CheckCircle2, Circle, ArrowRight } from 'lucide-react';
import type {
  AppUser,
  Branch,
  BrandSettings,
  Expense,
  MenuItem,
  StockItem,
  Transaction,
} from '../../types/index';
import { formatRupiah } from '../../utils/format';
import { computeDashboardStats } from '../../utils/pos';
import type { AdminTab } from './AdminLayout';

interface AdminDashboardProps {
  currentUser: AppUser;
  brand: BrandSettings;
  branches: Branch[];
  menus: MenuItem[];
  users: AppUser[];
  transactions: Transaction[];
  expenses: Expense[];
  stocks: StockItem[];
  onNavigate: (tab: AdminTab) => void;
}

const CHART_COLORS = ['#FFEB2B', '#DD3010', '#222222', '#FFB81C'];

export function AdminDashboard({
  currentUser,
  brand,
  branches,
  menus,
  users,
  transactions,
  expenses,
  stocks,
  onNavigate,
}: AdminDashboardProps) {
  const stats = computeDashboardStats(transactions, branches, stocks, new Date(), expenses);

  const stepBrandDone = Boolean(
    brand.tagline || brand.alamatPusat || brand.kontak || brand.footerStruk
  );
  const stepBranchDone = branches.length > 0;
  const stepMenuDone = menus.length > 0;
  const stepCashierDone = users.some((u) => u.role === 'kasir');
  const allStepsDone = stepBrandDone && stepBranchDone && stepMenuDone && stepCashierDone;

  const setupSteps: Array<{
    num: number;
    label: string;
    done: boolean;
    tab: AdminTab;
  }> = [
    { num: 1, label: 'Isi Pengaturan Brand', done: stepBrandDone, tab: 'brand' },
    { num: 2, label: 'Tambah Cabang', done: stepBranchDone, tab: 'branches' },
    { num: 3, label: 'Tambah Menu', done: stepMenuDone, tab: 'menus' },
    { num: 4, label: 'Tambah Karyawan/Kasir', done: stepCashierDone, tab: 'employees' },
  ];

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

      {/* 4-Step Setup Guide (Auto-hides once all 4 steps are done) */}
      {!allStepsDone && (
        <section
          aria-label="Panduan Mulai Cepat"
          className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFEB2B] p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#222222]">
                Panduan Awal Operasional
              </h2>
              <p className="text-sm font-medium text-[#222222]">
                Lengkapi 4 langkah berikut agar cabang siap berjualan. Kotak ini hilang otomatis setelah selesai.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {setupSteps.map((step) => (
              <button
                key={step.num}
                type="button"
                onClick={() => onNavigate(step.tab)}
                className={`min-h-[56px] rounded-lg border-[0.4px] border-[#222222]/40 p-3 text-left flex items-center justify-between gap-2 shadow-[0_1px_3px_rgba(34,34,34,0.06)] ${
                  step.done ? 'bg-white text-[#222222]' : 'bg-[#FFFDF5] hover:bg-white text-[#222222]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#222222] shrink-0" />
                  )}
                  <span className={`text-sm font-bold ${step.done ? 'line-through text-neutral-500' : ''}`}>
                    {step.num}. {step.label}
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Ringkasan Hari Ini">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Omzet Hari Ini (Semua Cabang)</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {formatRupiah(stats.todayRevenue)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Pengeluaran Hari Ini</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(stats.todayExpense)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Laba Hari Ini</div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              stats.todayProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DD3010]'
            }`}
          >
            {formatRupiah(stats.todayProfit)}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-sm font-bold text-neutral-600">Transaksi Hari Ini</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {stats.todayCount}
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

      {/* 7-Day Sales Chart per Branch */}
      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Penjualan 7 Hari Terakhir per Cabang
          </h2>
          {branches.length > 4 && (
            <span className="text-xs font-semibold text-neutral-600">
              Menampilkan 4 cabang teratas di grafik
            </span>
          )}
        </div>

        {branches.length === 0 || completedTransactions.length === 0 ? (
          <div className="py-12 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
            <p className="text-base font-bold text-[#222222]">
              Belum ada data penjualan untuk ditampilkan di grafik.
            </p>
            <p className="text-sm text-neutral-600 mt-1">
              Grafik penjualan 7 hari terakhir akan muncul otomatis setelah kasir mencatat transaksi.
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

      {/* Bottom 2 Columns: Top Menus & Branch Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Menus */}
        <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222] mb-4">
            Menu Terlaris (7 Hari Terakhir)
          </h2>
          {stats.topMenus.length === 0 ? (
            <div className="py-10 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-sm font-bold text-[#222222]">Belum ada transaksi penjualan.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b-[0.4px] border-[#222222] text-neutral-600">
                    <th className="py-2 pr-3 font-bold">Menu</th>
                    <th className="py-2 px-3 font-bold text-right">Terjual</th>
                    <th className="py-2 pl-3 font-bold text-right">Omzet</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {stats.topMenus.map((item) => (
                    <tr key={item.nama}>
                      <td className="py-2.5 pr-3 font-bold text-[#222222]">{item.nama}</td>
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
            Perbandingan Antar Cabang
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
                    <th className="py-2 px-3 font-bold text-right">Trx Hari Ini</th>
                    <th className="py-2 px-3 font-bold text-right">Omzet Hari Ini</th>
                    <th className="py-2 pl-3 font-bold text-right">Omzet 7 Hari</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {stats.branchComparison.map((b) => (
                    <tr key={b.branchId}>
                      <td className="py-2.5 pr-3 font-bold text-[#222222]">
                        {b.branchNama} <span className="text-xs text-neutral-500">({b.branchKode})</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-right">{b.todayCount}</td>
                      <td className="py-2.5 px-3 font-mono-num text-right font-bold">
                        {formatRupiah(b.todayRevenue)}
                      </td>
                      <td className="py-2.5 pl-3 font-mono-num text-right">
                        {formatRupiah(b.sevenDayRevenue)}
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

import { ArrowRight, BookOpen, CheckCircle2, Circle, HelpCircle } from 'lucide-react';
import type { AppUser, Branch, BrandSettings, MenuItem } from '../../types/index';
import type { AdminTab } from './AdminLayout';

interface HelpPageProps {
  brand: BrandSettings;
  branches: Branch[];
  menus: MenuItem[];
  users: AppUser[];
  onNavigate: (tab: AdminTab) => void;
}

export function HelpPage({
  brand,
  branches,
  menus,
  users,
  onNavigate,
}: HelpPageProps) {
  const stepBrandDone = Boolean(
    brand.tagline || brand.alamatPusat || brand.kontak || brand.footerStruk
  );
  const stepBranchDone = branches.length > 0;
  const stepMenuDone = menus.length > 0;
  const stepCashierDone = users.some((u) => u.role === 'kasir');

  const setupSteps: Array<{
    num: number;
    label: string;
    description: string;
    done: boolean;
    tab: AdminTab;
  }> = [
    {
      num: 1,
      label: 'Isi Pengaturan Brand',
      description: 'Atur nama brand, logo, alamat pusat, kontak, dan catatan struk.',
      done: stepBrandDone,
      tab: 'brand',
    },
    {
      num: 2,
      label: 'Tambah Cabang',
      description: 'Daftarkan outlet cabang beserta kode 3 huruf untuk nomor transaksi.',
      done: stepBranchDone,
      tab: 'branches',
    },
    {
      num: 3,
      label: 'Tambah Menu',
      description: 'Tambahkan daftar menu ayam geprek, harga, foto, dan level pedas.',
      done: stepMenuDone,
      tab: 'menus',
    },
    {
      num: 4,
      label: 'Tambah Karyawan/Kasir',
      description: 'Buat akun kasir beserta PIN 6 digit untuk masing-masing cabang.',
      done: stepCashierDone,
      tab: 'employees',
    },
  ];

  const completedCount = setupSteps.filter((s) => s.done).length;

  return (
    <div className="space-y-6">
      <section
        aria-label="Panduan Awal Operasional"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-[#FFEB2B] p-5 sm:p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg border-[0.4px] border-[#222222] bg-white p-2 shrink-0">
              <HelpCircle className="h-5 w-5 text-[#222222]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#222222]">
                Panduan Awal Operasional
              </h2>
              <p className="text-sm font-medium text-[#222222]">
                Lengkapi 4 langkah berikut agar cabang siap berjualan dan mencatat laporan.
              </p>
            </div>
          </div>
          <div className="self-start sm:self-center rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-xs font-extrabold text-[#222222] whitespace-nowrap">
            {completedCount} / {setupSteps.length} Langkah Selesai
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {setupSteps.map((step) => (
            <button
              key={step.num}
              type="button"
              onClick={() => onNavigate(step.tab)}
              className={`min-h-[88px] rounded-lg border-[0.4px] border-[#222222]/50 p-3.5 text-left flex flex-col justify-between gap-2 shadow-[0_1px_3px_rgba(34,34,34,0.06)] ${
                step.done ? 'bg-white text-[#222222]' : 'bg-[#FFFDF5] hover:bg-white text-[#222222]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <div className="flex items-center gap-2 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#222222] shrink-0" />
                  )}
                  <span className={`text-sm font-extrabold ${step.done ? 'line-through text-neutral-500' : ''}`}>
                    {step.num}. {step.label}
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 mt-0.5" />
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">{step.description}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 sm:p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-4">
        <div className="flex items-center gap-2.5 border-b-[0.4px] border-[#222222] pb-3">
          <BookOpen className="h-5 w-5 text-[#222222]" />
          <h2 className="text-lg font-extrabold text-[#222222]">Ringkasan Alur Penggunaan</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 space-y-1.5">
            <div className="text-sm font-extrabold text-[#222222]">1. Operasional Kasir</div>
            <p className="text-xs text-neutral-700 leading-relaxed">
              Kasir login menggunakan PIN 6 digit cabang masing-masing, memilih menu di tab Kasir, mencatat pembayaran, dan mencetak struk otomatis.
            </p>
          </div>
          <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 space-y-1.5">
            <div className="text-sm font-extrabold text-[#222222]">2. Pengeluaran & Nota</div>
            <p className="text-xs text-neutral-700 leading-relaxed">
              Pengeluaran harian cabang dapat dicatat kasir (hari ini) maupun admin untuk semua tanggal, lengkap dengan foto nota terkompresi.
            </p>
          </div>
          <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 space-y-1.5">
            <div className="text-sm font-extrabold text-[#222222]">3. Laporan & Audit</div>
            <p className="text-xs text-neutral-700 leading-relaxed">
              Pantau omzet, pengeluaran, dan laba bersih per cabang di menu Laporan Penjualan dan Laporan Laba Rugi, serta ekspor ke CSV kapan saja.
            </p>
          </div>
          <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 space-y-1.5">
            <div className="text-sm font-extrabold text-[#222222]">4. HPP (Bahan Baku &amp; Resep)</div>
            <p className="text-xs text-neutral-700 leading-relaxed">
              Di menu HPP Bahan Baku, catat harga beli bahan baku, lalu atur resep tiap menu di menu HPP Resep. HPP tersimpan di setiap transaksi. Laba Kotor = Omzet - HPP, dan Laba Bersih = Laba Kotor - biaya operasional (pengeluaran selain Bahan Baku).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

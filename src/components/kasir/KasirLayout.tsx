import type { ReactNode } from 'react';
import { CalendarCheck, ClipboardCheck, History, LogOut, Package, ShoppingBag, Wallet } from 'lucide-react';
import type { AppUser, Branch, BrandSettings, ShiftId } from '../../types/index';
import { getShiftLabel } from '../../utils/shift';
import { BrandLogo } from '../BrandLogo';
import { HeaderClock } from '../HeaderClock';
import { PWAInstallButton } from '../PWAInstallButton';

export type KasirTab = 'pos' | 'history' | 'expenses' | 'stock' | 'attendance' | 'cleanliness';

interface KasirLayoutProps {
  activeTab: KasirTab;
  onSelectTab: (tab: KasirTab) => void;
  user: AppUser;
  branch?: Branch;
  brand: BrandSettings;
  shift?: ShiftId;
  onLogout: () => void;
  children: ReactNode;
}

export function KasirLayout({
  activeTab,
  onSelectTab,
  user,
  branch,
  brand,
  shift,
  onLogout,
  children,
}: KasirLayoutProps) {
  const isBlocked = !branch || branch.status !== 'aktif';

  return (
    <div className="min-h-screen bg-[#FFFDF5] text-[#222222] flex flex-col">
      {/* Touch-friendly POS Header */}
      <header className="bg-[#222222] text-white border-b-[0.4px] border-[#222222] px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo brand={brand} size="sm" />
          <div className="min-w-0">
            <div className="font-extrabold text-base text-[#FFEB2B] truncate">
              {branch ? branch.nama : 'Cabang Belum Ditentukan'}
            </div>
            <div className="text-xs font-semibold text-white truncate">
              Kasir: {user.nama}
              {shift ? ` · ${getShiftLabel(shift)}` : ''}
            </div>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-2" aria-label="Menu Kasir">
          {!isBlocked && (
            <>
              <button
                type="button"
                onClick={() => onSelectTab('pos')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'pos'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Kasir</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('history')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <History className="h-4 w-4" />
                <span>Riwayat</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('expenses')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'expenses'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <Wallet className="h-4 w-4" />
                <span>Pengeluaran</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('stock')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'stock'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <Package className="h-4 w-4" />
                <span>Stok</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('attendance')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'attendance'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <CalendarCheck className="h-4 w-4" />
                <span>Absensi</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('cleanliness')}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  activeTab === 'cleanliness'
                    ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222]'
                    : 'border-neutral-600 bg-neutral-800 text-white hover:bg-neutral-700'
                }`}
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Kebersihan</span>
              </button>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="dark" />
          <HeaderClock variant="dark" />
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-white bg-[#DD3010] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#b8260b] whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {isBlocked ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-8 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <div className="inline-block rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-1 text-xs font-extrabold text-white mb-3">
              CABANG TIDAK AKTIF
            </div>
            <h1 className="text-xl font-extrabold text-[#222222]">
              {!branch ? 'Cabang Belum Ditentukan' : `Cabang ${branch.nama} Sedang Nonaktif`}
            </h1>
            <p className="mt-2 text-sm text-neutral-700">
              Kasir tidak dapat melakukan transaksi saat cabang berstatus nonaktif. Silakan hubungi admin pusat untuk mengaktifkan cabang ini.
            </p>
            <button
              type="button"
              onClick={onLogout}
              className="mt-6 min-h-[48px] w-full rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-3 text-base font-extrabold text-[#222222]"
            >
              Keluar
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 p-4 max-w-7xl w-full mx-auto">{children}</main>
      )}
    </div>
  );
}

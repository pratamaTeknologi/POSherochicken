import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  HelpCircle,
  KeyRound,
  LogOut,
  Menu,
  Package,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import type { AppUser, BrandSettings } from '../../types/index';
import {
  EMPLOYEE_SUBMENU_ITEMS,
  getAdminTabTitle,
  HPP_SUBMENU_ITEMS,
  isEmployeeTab,
  isHppTab,
  type AdminTab,
} from '../../utils/adminNav';
import { BrandLogo } from '../BrandLogo';
import { HeaderClock } from '../HeaderClock';
import { PWAInstallButton } from '../PWAInstallButton';

export type { AdminTab };

interface AdminLayoutProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  user: AppUser;
  brand: BrandSettings;
  onLogout: () => void;
  children: ReactNode;
}

type NavEntry =
  | { kind: 'item'; id: AdminTab; label: string; icon: typeof BarChart3 }
  | { kind: 'group'; id: 'hpp' | 'employees'; label: string; icon: typeof BarChart3 };

const NAV_ENTRIES: NavEntry[] = [
  { kind: 'item', id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { kind: 'item', id: 'menus', label: 'Kelola Menu', icon: UtensilsCrossed },
  { kind: 'group', id: 'hpp', label: 'HPP', icon: Calculator },
  { kind: 'item', id: 'branches', label: 'Kelola Cabang', icon: Building2 },
  { kind: 'group', id: 'employees', label: 'Kelola Karyawan', icon: Users },
  { kind: 'item', id: 'expenses', label: 'Pengeluaran', icon: Wallet },
  { kind: 'item', id: 'reports', label: 'Laporan Penjualan', icon: ClipboardList },
  { kind: 'item', id: 'profitloss', label: 'Laporan Laba Rugi', icon: TrendingUp },
  { kind: 'item', id: 'stocks', label: 'Monitoring Stok', icon: Package },
  { kind: 'item', id: 'brand', label: 'Pengaturan Brand', icon: Settings },
  { kind: 'item', id: 'logs', label: 'Log Aktivitas', icon: Activity },
  { kind: 'item', id: 'password', label: 'Ganti Password', icon: KeyRound },
  { kind: 'item', id: 'help', label: 'Bantuan', icon: HelpCircle },
];

export function AdminLayout({
  activeTab,
  onSelectTab,
  user,
  brand,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hppMenuOpen, setHppMenuOpen] = useState(isHppTab(activeTab));
  const [employeeMenuOpen, setEmployeeMenuOpen] = useState(isEmployeeTab(activeTab));

  useEffect(() => {
    if (isHppTab(activeTab)) {
      setHppMenuOpen(true);
    }
    if (isEmployeeTab(activeTab)) {
      setEmployeeMenuOpen(true);
    }
  }, [activeTab]);

  const currentTitle = getAdminTabTitle(activeTab);

  const handleNavClick = (tab: AdminTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const renderNavItems = () =>
    NAV_ENTRIES.map((entry) => {
      const Icon = entry.icon;

      if (entry.kind === 'group' && entry.id === 'hpp') {
        const groupActive = isHppTab(activeTab);
        return (
          <div key={entry.id}>
            <button
              type="button"
              onClick={() => setHppMenuOpen((prev) => !prev)}
              aria-expanded={hppMenuOpen}
              className={`w-full min-h-[44px] flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-sm font-bold text-left whitespace-nowrap ${
                groupActive && !hppMenuOpen
                  ? 'bg-neutral-800 text-[#FFEB2B] border-[0.4px] border-[#FFEB2B]/60'
                  : 'text-white hover:bg-neutral-800 border-[0.4px] border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-5 w-5 shrink-0" />
                <span>{entry.label}</span>
              </span>
              {hppMenuOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0" />
              )}
            </button>
            {hppMenuOpen && (
              <div className="ml-5 pl-2.5 border-l-[0.4px] border-neutral-600 mt-1 space-y-1">
                {HPP_SUBMENU_ITEMS.map((sub) => {
                  const SubIcon = sub.id === 'hpp-ingredients' ? Package : BookOpen;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleNavClick(sub.id)}
                      className={`w-full min-h-[38px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold text-left whitespace-nowrap ${
                        activeTab === sub.id
                          ? 'bg-[#FFEB2B] text-[#222222] border-[0.4px] border-[#FFEB2B]'
                          : 'text-neutral-200 hover:bg-neutral-800 border-[0.4px] border-transparent'
                      }`}
                    >
                      <SubIcon className="h-4 w-4 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      if (entry.kind === 'group' && entry.id === 'employees') {
        const groupActive = isEmployeeTab(activeTab);
        return (
          <div key={entry.id}>
            <button
              type="button"
              onClick={() => setEmployeeMenuOpen((prev) => !prev)}
              aria-expanded={employeeMenuOpen}
              className={`w-full min-h-[44px] flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-sm font-bold text-left whitespace-nowrap ${
                groupActive && !employeeMenuOpen
                  ? 'bg-neutral-800 text-[#FFEB2B] border-[0.4px] border-[#FFEB2B]/60'
                  : 'text-white hover:bg-neutral-800 border-[0.4px] border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-5 w-5 shrink-0" />
                <span>{entry.label}</span>
              </span>
              {employeeMenuOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0" />
              )}
            </button>
            {employeeMenuOpen && (
              <div className="ml-5 pl-2.5 border-l-[0.4px] border-neutral-600 mt-1 space-y-1">
                {EMPLOYEE_SUBMENU_ITEMS.map((sub) => {
                  const SubIcon =
                    sub.id === 'employees'
                      ? UserCheck
                      : sub.id === 'attendance'
                        ? CalendarCheck
                        : ClipboardCheck;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleNavClick(sub.id)}
                      className={`w-full min-h-[38px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold text-left whitespace-nowrap ${
                        activeTab === sub.id
                          ? 'bg-[#FFEB2B] text-[#222222] border-[0.4px] border-[#FFEB2B]'
                          : 'text-neutral-200 hover:bg-neutral-800 border-[0.4px] border-transparent'
                      }`}
                    >
                      <SubIcon className="h-4 w-4 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      if (entry.kind !== 'item') return null;

      const active = activeTab === entry.id;
      return (
        <button
          key={entry.id}
          type="button"
          onClick={() => handleNavClick(entry.id)}
          className={`w-full min-h-[44px] flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-bold text-left whitespace-nowrap ${
            active
              ? 'bg-[#FFEB2B] text-[#222222] border-[0.4px] border-[#FFEB2B]'
              : 'text-white hover:bg-neutral-800 border-[0.4px] border-transparent'
          }`}
        >
          <Icon className="h-5 w-5 shrink-0" />
          <span>{entry.label}</span>
        </button>
      );
    });

  return (
    <div className="min-h-screen bg-[#FFFDF5] text-[#222222] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#222222] text-white border-r-[0.4px] border-[#222222] no-print">
        <div className="p-5 border-b-[0.4px] border-neutral-700 flex items-center gap-3">
          <BrandLogo brand={brand} size="sm" />
          <div className="min-w-0">
            <div className="font-extrabold text-base text-white truncate">
              {brand.namaBrand || 'Hero Chicken'}
            </div>
            {brand.tagline && (
              <div className="text-xs text-neutral-300 truncate">{brand.tagline}</div>
            )}
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto" aria-label="Menu Admin">
          {renderNavItems()}
        </nav>

        <div className="p-4 border-t-[0.4px] border-neutral-700 text-xs text-neutral-300 space-y-1">
          <div className="font-bold text-white truncate">{user.nama}</div>
          <div className="truncate">Admin Pusat</div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-[#222222] text-white flex flex-col border-r-[0.4px] border-[#222222]">
            <div className="p-4 border-b-[0.4px] border-neutral-700 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo brand={brand} size="sm" />
                <span className="font-extrabold text-sm truncate">
                  {brand.namaBrand || 'Hero Chicken'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="rounded-lg border-[0.4px] border-neutral-600 p-1.5 text-white hover:bg-neutral-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto" aria-label="Menu Mobile Admin">
              {renderNavItems()}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b-[0.4px] border-[#222222] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border-[0.4px] border-[#222222] bg-white text-[#222222]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#222222] truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <PWAInstallButton variant="light" />
            <HeaderClock variant="light" />
            <span className="hidden sm:inline text-sm font-bold text-[#222222]">
              {user.nama}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-1.5 text-sm font-bold text-[#222222] hover:bg-[#DD3010] hover:text-white whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

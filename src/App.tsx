import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getFirebaseErrorMessage, testFirestoreConnection } from './firebase/config';
import {
  cleanupLegacyKasirAccounts,
  ensureSeedAdmin,
  getCachedBrandSettings,
  getUserProfile,
  isAuthFlowInProgress,
  logoutUser,
  subscribeAuditLogs,
  subscribeBranches,
  subscribeBrandSettings,
  subscribeExpenses,
  subscribeMenus,
  subscribeStocks,
  subscribeTransactions,
  subscribeUsers,
} from './services/firestore';
import type {
  AppUser,
  AuditLog,
  Branch,
  BrandSettings,
  Expense,
  MenuItem,
  ShiftId,
  StockItem,
  Transaction,
} from './types/index';
import { getDefaultShiftForDate, loadKasirShiftPreference, saveKasirShiftPreference } from './utils/shift';
import { BrandLogo } from './components/BrandLogo';
import { ChangePasswordPage } from './components/ChangePasswordPage';
import { LoginPage } from './components/LoginPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminLayout, type AdminTab } from './components/admin/AdminLayout';
import { AttendancePage } from './components/admin/AttendancePage';
import { AuditLogPage } from './components/admin/AuditLogPage';
import { BranchManagement } from './components/admin/BranchManagement';
import { BrandSettingsPage } from './components/admin/BrandSettingsPage';
import { EmployeeManagement } from './components/admin/EmployeeManagement';
import { ExpenseManagement } from './components/admin/ExpenseManagement';
import { HelpPage } from './components/admin/HelpPage';
import { MenuManagement } from './components/admin/MenuManagement';
import { ProfitLossReport } from './components/admin/ProfitLossReport';
import { SalesReport } from './components/admin/SalesReport';
import { StockMonitoring } from './components/admin/StockMonitoring';
import { KasirExpenses } from './components/kasir/KasirExpenses';
import { KasirHistory } from './components/kasir/KasirHistory';
import { KasirLayout, type KasirTab } from './components/kasir/KasirLayout';
import { KasirPOS } from './components/kasir/KasirPOS';
import { KasirStock } from './components/kasir/KasirStock';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Terjadi kesalahan aplikasi.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFFDF5] flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <h1 className="text-xl font-extrabold text-[#DD3010]">Terjadi Kesalahan</h1>
            <p className="mt-2 text-sm text-[#222222]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function HeroChickenApp() {
  const [initializing, setInitializing] = useState(true);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [dataError, setDataError] = useState('');

  const [brand, setBrand] = useState<BrandSettings>(() => getCachedBrandSettings());
  const [branches, setBranches] = useState<Branch[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [stocks, setStocks] = useState<StockItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [kasirTab, setKasirTab] = useState<KasirTab>('pos');
  const [kasirShift, setKasirShift] = useState<ShiftId>(() => getDefaultShiftForDate());

  const currentUserRef = useRef<AppUser | null>(null);
  currentUserRef.current = currentUser;
  const seedingLockRef = useRef(true);
  const legacyCleanupRanRef = useRef(false);

  useEffect(() => {
    let active = true;
    testFirestoreConnection();

    const safetyTimer = setTimeout(() => {
      if (active) setInitializing(false);
    }, 5000);

    let unsubscribeAuth: (() => void) | undefined;

    const boot = async () => {
      // Ensure initial admin seed runs once before login listener activates
      await ensureSeedAdmin();
      if (!active) return;
      seedingLockRef.current = false;

      unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
        if (!active || seedingLockRef.current || isAuthFlowInProgress()) return;
        if (!fbUser) {
          setCurrentUser(null);
          setInitializing(false);
          return;
        }

        if (currentUserRef.current?.uid === fbUser.uid) {
          setInitializing(false);
          return;
        }

        try {
          const profile = await getUserProfile(fbUser.uid);
          if (!active) return;

          if (!profile) {
            await logoutUser();
            setCurrentUser(null);
            setAuthError('Data pengguna belum terdaftar di Firestore.');
          } else if (profile.status !== 'aktif') {
            await logoutUser();
            setCurrentUser(null);
            setAuthError('Akun dinonaktifkan, hubungi admin');
          } else {
            setAuthError('');
            if (profile.role === 'kasir') {
              setKasirShift(loadKasirShiftPreference(profile.uid));
            }
            setCurrentUser(profile);
          }
        } catch (err) {
          if (!active) return;
          setAuthError(getFirebaseErrorMessage(err));
          setCurrentUser(null);
        } finally {
          if (active) setInitializing(false);
        }
      });
    };

    boot();

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, []);

  // Realtime Firestore listeners when signed in
  useEffect(() => {
    if (!currentUser) {
      setBranches([]);
      setMenus([]);
      setUsers([]);
      setTransactions([]);
      setExpenses([]);
      setStocks([]);
      setAuditLogs([]);
      setDataError('');
      return;
    }

    const handleErr = (err: Error) => {
      setDataError(err.message);
    };

    const unsubs = [
      subscribeBrandSettings(setBrand, handleErr),
      subscribeBranches(currentUser, setBranches, handleErr),
      subscribeMenus(setMenus, handleErr),
      subscribeTransactions(currentUser, setTransactions, handleErr),
      subscribeExpenses(currentUser, setExpenses, handleErr),
      subscribeStocks(currentUser, setStocks, handleErr),
    ];

    if (currentUser.role === 'admin') {
      unsubs.push(subscribeUsers(setUsers, handleErr));
      unsubs.push(subscribeAuditLogs(setAuditLogs, handleErr));
      if (!legacyCleanupRanRef.current) {
        legacyCleanupRanRef.current = true;
        cleanupLegacyKasirAccounts(currentUser).catch(() => undefined);
      }
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [currentUser]);

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    setAdminTab('dashboard');
    setKasirTab('pos');
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#FFFDF5] flex flex-col items-center justify-center p-4">
        <BrandLogo brand={brand} size="lg" className="mb-4" />
        <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222]">
          Menyiapkan aplikasi...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        brand={brand}
        externalError={authError}
        onSuccess={(user, shift) => {
          setAuthError('');
          if (user.role === 'kasir') {
            const resolvedShift = shift ?? loadKasirShiftPreference(user.uid);
            saveKasirShiftPreference(user.uid, resolvedShift);
            setKasirShift(resolvedShift);
          }
          setCurrentUser(user);
        }}
      />
    );
  }

  if (currentUser.role === 'admin') {
    return (
      <AdminLayout
        activeTab={adminTab}
        onSelectTab={setAdminTab}
        user={currentUser}
        brand={brand}
        onLogout={handleLogout}
      >
        {dataError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white flex items-center justify-between gap-3"
          >
            <span>{dataError}</span>
            <button
              type="button"
              onClick={() => setDataError('')}
              className="rounded border-[0.4px] border-white px-2.5 py-1 text-xs font-extrabold"
            >
              Tutup
            </button>
          </div>
        )}

        {adminTab === 'dashboard' && (
          <AdminDashboard
            currentUser={currentUser}
            branches={branches}
            transactions={transactions}
            expenses={expenses}
            stocks={stocks}
            onNavigate={setAdminTab}
          />
        )}
        {adminTab === 'menus' && <MenuManagement menus={menus} actor={currentUser} />}
        {adminTab === 'branches' && <BranchManagement branches={branches} actor={currentUser} />}
        {adminTab === 'employees' && (
          <EmployeeManagement
            users={users}
            branches={branches}
            actor={currentUser}
          />
        )}
        {adminTab === 'attendance' && <AttendancePage />}
        {adminTab === 'expenses' && (
          <ExpenseManagement
            expenses={expenses}
            branches={branches}
            actor={currentUser}
          />
        )}
        {adminTab === 'reports' && (
          <SalesReport
            transactions={transactions}
            branches={branches}
            brand={brand}
            actor={currentUser}
          />
        )}
        {adminTab === 'profitloss' && (
          <ProfitLossReport
            transactions={transactions}
            expenses={expenses}
            branches={branches}
          />
        )}
        {adminTab === 'stocks' && <StockMonitoring stocks={stocks} branches={branches} />}
        {adminTab === 'brand' && <BrandSettingsPage brand={brand} actor={currentUser} />}
        {adminTab === 'logs' && <AuditLogPage logs={auditLogs} branches={branches} />}
        {adminTab === 'password' && (
          <ChangePasswordPage
            user={currentUser}
            onPasswordChanged={() =>
              setCurrentUser((prev) =>
                prev ? { ...prev, isInitialPassword: false } : prev
              )
            }
          />
        )}
        {adminTab === 'help' && (
          <HelpPage
            brand={brand}
            branches={branches}
            menus={menus}
            users={users}
            onNavigate={setAdminTab}
          />
        )}
      </AdminLayout>
    );
  }

  // Kasir View
  const assignedBranch = branches.find((b) => b.id === currentUser.branchId);

  return (
    <KasirLayout
      activeTab={kasirTab}
      onSelectTab={setKasirTab}
      user={currentUser}
      branch={assignedBranch}
      brand={brand}
      shift={kasirShift}
      onLogout={handleLogout}
    >
      {dataError && (
        <div
          role="alert"
          className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white flex items-center justify-between gap-3"
        >
          <span>{dataError}</span>
          <button
            type="button"
            onClick={() => setDataError('')}
            className="rounded border-[0.4px] border-white px-2.5 py-1 text-xs font-extrabold"
          >
            Tutup
          </button>
        </div>
      )}

      {assignedBranch && assignedBranch.status === 'aktif' && (
        <>
          {kasirTab === 'pos' && (
            <KasirPOS
              menus={menus}
              branch={assignedBranch}
              kasir={currentUser}
              brand={brand}
              shift={kasirShift}
            />
          )}
          {kasirTab === 'history' && (
            <KasirHistory
              transactions={transactions}
              branch={assignedBranch}
              brand={brand}
            />
          )}
          {kasirTab === 'expenses' && (
            <KasirExpenses
              expenses={expenses}
              branch={assignedBranch}
              kasir={currentUser}
            />
          )}
          {kasirTab === 'stock' && (
            <KasirStock
              stocks={stocks}
              branch={assignedBranch}
              kasir={currentUser}
            />
          )}
        </>
      )}
    </KasirLayout>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <HeroChickenApp />
    </AppErrorBoundary>
  );
}

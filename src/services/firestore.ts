import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  createSecondaryAuthUser,
  db,
  firebaseConfig,
  getFirebaseErrorMessage,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import {
  buildKasirAuthEmail,
  buildKasirAuthPassword,
  hashKasirPin,
  isValidKasirPin,
} from '../utils/pinAuth';
import { canActorCancelTransaction, validateCancelReason } from '../utils/transactionCancel';
import { INITIAL_ADMIN_SEED } from '../firebase/seedConfig';
import type {
  AccountStatus,
  AppUser,
  AttendanceApprovalStatus,
  AttendanceRecord,
  AttendanceType,
  AuditLog,
  Branch,
  BranchStatus,
  BrandSettings,
  CleanlinessArea,
  CleanlinessAttendanceRecord,
  CleanlinessReviewStatus,
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  ImageRecord,
  Ingredient,
  InitSettings,
  MenuItem,
  PaymentMethod,
  RecipeItem,
  ShiftId,
  StockItem,
  StockStatus,
  Transaction,
  TransactionItem,
  UserRole,
} from '../types/index';
import type { CompressedImageResult } from '../utils/compressImage';
import {
  clearAllKasirShiftPreferences,
  getShiftLabel,
  saveKasirShiftPreference,
} from '../utils/shift';
import {
  buildAttendanceDocId,
  getAttendanceTypeLabel,
  sortAttendanceRecordsDesc,
} from '../utils/attendance';
import {
  getCleanlinessAreaLabel,
  sortCleanlinessRecordsDesc,
} from '../utils/cleanliness';
import {
  chunkArray,
  EMPTY_OPERATIONAL_RESET_COUNTS,
  getTotalOperationalResetCount,
  shouldDeleteUserOnOperationalReset,
  type OperationalResetCounts,
} from '../utils/dataReset';
import {
  calcIngredientUnitCost,
  calcMenuHpp,
  findMenusUsingIngredient,
  MAX_RECIPE_ITEMS,
  sanitizeRecipe,
  sumItemsHpp,
} from '../utils/hpp';
import {
  formatTransactionNumber,
  getWIBDateKey,
  getWIBISODate,
  sanitizeBranchCode,
  toDate,
  wibIsoDateToDate,
} from '../utils/format';

const BRAND_CACHE_KEY = 'herochicken_brand_cache_v1';

// In-memory cache for lazy-loaded expense receipt images
const notaImageCache = new Map<string, ImageRecord>();

export const EMPTY_BRAND_SETTINGS: BrandSettings = {
  namaBrand: 'Hero Chicken',
  tagline: '',
  alamatPusat: '',
  kontak: '',
  footerStruk: '',
  logo: '',
  logoUrl: '',
};

export function getCachedBrandSettings(): BrandSettings {
  try {
    const raw = localStorage.getItem(BRAND_CACHE_KEY);
    if (!raw) return EMPTY_BRAND_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BrandSettings>;
    return {
      namaBrand: parsed.namaBrand || 'Hero Chicken',
      tagline: parsed.tagline || '',
      alamatPusat: parsed.alamatPusat || '',
      kontak: parsed.kontak || '',
      footerStruk: parsed.footerStruk || '',
      logo: parsed.logo || parsed.logoUrl || '',
      logoUrl: parsed.logoUrl || '',
    };
  } catch {
    return EMPTY_BRAND_SETTINGS;
  }
}

export function setCachedBrandSettings(brand: BrandSettings): void {
  try {
    localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(brand));
  } catch {
    // Ignore storage quota errors
  }
}

let authFlowInProgress = false;

export function isAuthFlowInProgress(): boolean {
  return authFlowInProgress;
}

export async function ensureSeedAdmin(): Promise<InitSettings> {
  authFlowInProgress = true;
  try {
    const snap = await Promise.race([
      getDocFromServer(doc(db, 'settings', 'init')),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 5000)
      ),
    ]);

    if (snap.exists()) {
      const data = snap.data() as Partial<InitSettings>;
      return {
        adminSeeded: Boolean(data.adminSeeded),
        firstLoginDone: Boolean(data.firstLoginDone),
      };
    }

    // settings/init does not exist yet -> seed initial admin once
    try {
      let uid = '';
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          INITIAL_ADMIN_SEED.email,
          INITIAL_ADMIN_SEED.password
        );
        uid = cred.user.uid;
      } catch (createErr) {
        const code =
          typeof createErr === 'object' && createErr !== null && 'code' in createErr
            ? String((createErr as { code: unknown }).code)
            : '';
        if (code === 'auth/email-already-in-use') {
          // Auth account already exists (e.g. from prior session); sign in with seed password to write initial Firestore docs
          const cred = await signInWithEmailAndPassword(
            auth,
            INITIAL_ADMIN_SEED.email,
            INITIAL_ADMIN_SEED.password
          );
          uid = cred.user.uid;
        } else {
          throw createErr;
        }
      }

      const existingUserSnap = await getDoc(doc(db, 'users', uid));
      const batch = writeBatch(db);
      if (!existingUserSnap.exists()) {
        batch.set(doc(db, 'users', uid), {
          uid,
          nama: INITIAL_ADMIN_SEED.nama,
          email: INITIAL_ADMIN_SEED.email,
          role: INITIAL_ADMIN_SEED.role,
          branchId: '',
          status: INITIAL_ADMIN_SEED.status,
          isInitialPassword: true,
          createdAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'settings', 'init'), {
        adminSeeded: true,
        firstLoginDone: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await signOut(auth).catch(() => undefined);

      return { adminSeeded: true, firstLoginDone: false };
    } catch {
      await signOut(auth).catch(() => undefined);
      return { adminSeeded: true, firstLoginDone: false };
    }
  } catch {
    return { adminSeeded: true, firstLoginDone: false };
  } finally {
    authFlowInProgress = false;
  }
}

export async function loginWithEmail(
  email: string,
  password: string,
  expectedRole?: UserRole
): Promise<AppUser> {
  const cleanEmail = email.trim().toLowerCase();
  authFlowInProgress = true;
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const uid = cred.user.uid;

    let snap;
    try {
      snap = await getDoc(doc(db, 'users', uid));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      } finally {
        await signOut(auth).catch(() => undefined);
      }
    }

    let profile: AppUser;
    if (!snap.exists()) {
      // Recover initial seed admin profile if Auth existed before Firestore DB was ready
      if (cleanEmail === INITIAL_ADMIN_SEED.email.toLowerCase()) {
        const recovered: AppUser = {
          uid,
          nama: INITIAL_ADMIN_SEED.nama,
          email: INITIAL_ADMIN_SEED.email,
          role: INITIAL_ADMIN_SEED.role,
          branchId: '',
          status: INITIAL_ADMIN_SEED.status,
          isInitialPassword: true,
        };
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'users', uid), {
            ...recovered,
            createdAt: serverTimestamp(),
          });
          batch.set(
            doc(db, 'settings', 'init'),
            {
              adminSeeded: true,
              firstLoginDone: true,
            },
            { merge: true }
          );
          await batch.commit();
          profile = recovered;
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
          } finally {
            await signOut(auth).catch(() => undefined);
          }
        }
      } else {
        await signOut(auth).catch(() => undefined);
        throw new Error('Data profil pengguna tidak ditemukan di Firestore.');
      }
    } else {
      profile = snap.data() as AppUser;
    }

    if (expectedRole && profile.role !== expectedRole) {
      await signOut(auth).catch(() => undefined);
      if (expectedRole === 'admin' && profile.role === 'kasir') {
        throw new Error('Akun ini adalah akun Kasir. Gunakan tab Kasir untuk masuk dengan PIN.');
      }
      throw new Error('Peran akun tidak sesuai dengan tab login yang dipilih.');
    }

    if (profile.status !== 'aktif') {
      await signOut(auth).catch(() => undefined);
      throw new Error('Akun dinonaktifkan, hubungi admin');
    }

    // Mark first login done when admin logs in successfully
    if (profile.role === 'admin') {
      try {
        await setDoc(
          doc(db, 'settings', 'init'),
          { adminSeeded: true, firstLoginDone: true },
          { merge: true }
        );
      } catch {
        // Non-blocking if init doc already updated
      }
    }

    // Record login audit log safely
    try {
      const logRef = doc(collection(db, 'auditLogs'));
      await setDoc(logRef, {
        aksi: 'Login',
        oleh: profile.nama,
        olehId: profile.uid,
        branchId: profile.branchId || 'PUSAT',
        detail: `${profile.nama} (${profile.role}) masuk ke sistem`,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log on login
    }

    return profile;
  } finally {
    authFlowInProgress = false;
  }
}

export async function loginWithPin(pin: string, shift?: ShiftId): Promise<AppUser> {
  const cleanPin = pin.trim();
  if (!isValidKasirPin(cleanPin)) {
    throw new Error('PIN kasir harus berupa tepat 6 digit angka.');
  }

  const pinHash = await hashKasirPin(cleanPin, firebaseConfig.projectId);
  const syntheticEmail = buildKasirAuthEmail(pinHash);
  const syntheticPassword = buildKasirAuthPassword(pinHash);

  authFlowInProgress = true;
  try {
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, syntheticEmail, syntheticPassword);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        throw new Error('PIN kasir salah atau belum terdaftar.');
      }
      throw err;
    }

    const uid = cred.user.uid;
    let snap;
    try {
      snap = await getDoc(doc(db, 'users', uid));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      } finally {
        await signOut(auth).catch(() => undefined);
      }
    }

    if (!snap.exists()) {
      await signOut(auth).catch(() => undefined);
      throw new Error('Akun kasir belum terdaftar atau sudah dihapus admin.');
    }

    const profile = snap.data() as AppUser;
    if (profile.role !== 'kasir') {
      await signOut(auth).catch(() => undefined);
      throw new Error('PIN hanya dapat digunakan untuk akun Kasir.');
    }

    if (profile.status !== 'aktif') {
      await signOut(auth).catch(() => undefined);
      throw new Error('Akun dinonaktifkan, hubungi admin');
    }

    if (shift) {
      saveKasirShiftPreference(profile.uid, shift);
    }

    try {
      const logRef = doc(collection(db, 'auditLogs'));
      const shiftSuffix = shift ? ` - ${getShiftLabel(shift)}` : '';
      await setDoc(logRef, {
        aksi: 'Login',
        oleh: profile.nama,
        olehId: profile.uid,
        branchId: profile.branchId || 'PUSAT',
        detail: `${profile.nama} (kasir) masuk menggunakan PIN${shiftSuffix}`,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log on login
    }

    return profile;
  } finally {
    authFlowInProgress = false;
  }
}

export async function cleanupLegacyKasirAccounts(adminUser: AppUser): Promise<number> {
  if (adminUser.role !== 'admin') return 0;

  try {
    const initRef = doc(db, 'settings', 'init');
    const initSnap = await getDoc(initRef);
    const initData = initSnap.exists() ? (initSnap.data() as Partial<InitSettings>) : null;
    if (initData?.legacyKasirCleared) {
      return 0;
    }

    const kasirQuery = query(collection(db, 'users'), where('role', '==', 'kasir'));
    const kasirSnap = await getDocs(kasirQuery);
    const docsToDelete = kasirSnap.docs;

    const batchSize = 400;
    for (let i = 0; i < docsToDelete.length; i += batchSize) {
      const chunk = docsToDelete.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    await setDoc(
      initRef,
      {
        adminSeeded: initData?.adminSeeded ?? true,
        firstLoginDone: initData?.firstLoginDone ?? true,
        legacyKasirCleared: true,
      },
      { merge: true }
    );

    if (docsToDelete.length > 0) {
      await writeAuditLog({
        aksi: 'Hapus Semua Kasir Lama',
        oleh: adminUser.nama,
        olehId: adminUser.uid,
        branchId: 'PUSAT',
        detail: `Menghapus ${docsToDelete.length} akun kasir lama untuk migrasi login PIN`,
      });
    }

    return docsToDelete.length;
  } catch (err) {
    console.error('Gagal membersihkan data kasir lama:', getFirebaseErrorMessage(err));
    return 0;
  }
}

export interface OperationalResetResult {
  ran: boolean;
  counts: OperationalResetCounts;
  totalDeleted: number;
}

/**
 * Deletes all operational Firestore data (branches, non-admin/kasir users,
 * transactions, counters, stocks, expenses, images, auditLogs) while keeping
 * admin accounts, menus, settings/brand, and settings/init intact.
 */
export async function resetOperationalData(
  actor: AppUser,
  options?: { onlyIfNotYetReset?: boolean }
): Promise<OperationalResetResult> {
  if (actor.role !== 'admin') {
    throw new Error('Hanya Admin yang dapat mereset data operasional.');
  }

  const initRef = doc(db, 'settings', 'init');
  const initSnap = await getDoc(initRef);
  const initData = initSnap.exists() ? (initSnap.data() as Partial<InitSettings>) : null;

  if (options?.onlyIfNotYetReset && initData?.operationalDataResetV1) {
    return {
      ran: false,
      counts: { ...EMPTY_OPERATIONAL_RESET_COUNTS },
      totalDeleted: 0,
    };
  }

  try {
    const [
      usersSnap,
      branchesSnap,
      transactionsSnap,
      countersSnap,
      stocksSnap,
      expensesSnap,
      attendancesSnap,
      cleanlinessSnap,
      imagesSnap,
      auditLogsSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'branches')),
      getDocs(collection(db, 'transactions')),
      getDocs(collection(db, 'counters')),
      getDocs(collection(db, 'stocks')),
      getDocs(collection(db, 'expenses')),
      getDocs(collection(db, 'attendances')),
      getDocs(collection(db, 'cleanlinessAttendances')),
      getDocs(collection(db, 'images')),
      getDocs(collection(db, 'auditLogs')),
    ]);

    const nonAdminUserRefs = usersSnap.docs
      .filter((d) =>
        shouldDeleteUserOnOperationalReset(
          { uid: d.id, role: String((d.data() as Partial<AppUser>).role ?? '') },
          actor.uid
        )
      )
      .map((d) => d.ref);

    const refsToDelete = [
      ...branchesSnap.docs.map((d) => d.ref),
      ...nonAdminUserRefs,
      ...transactionsSnap.docs.map((d) => d.ref),
      ...countersSnap.docs.map((d) => d.ref),
      ...stocksSnap.docs.map((d) => d.ref),
      ...expensesSnap.docs.map((d) => d.ref),
      ...attendancesSnap.docs.map((d) => d.ref),
      ...cleanlinessSnap.docs.map((d) => d.ref),
      ...imagesSnap.docs.map((d) => d.ref),
      ...auditLogsSnap.docs.map((d) => d.ref),
    ];

    for (const chunk of chunkArray(refsToDelete, 400)) {
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    notaImageCache.clear();
    clearAllKasirShiftPreferences();

    await setDoc(
      initRef,
      {
        adminSeeded: initData?.adminSeeded ?? true,
        firstLoginDone: initData?.firstLoginDone ?? true,
        legacyKasirCleared: true,
        operationalDataResetV1: true,
      },
      { merge: true }
    );

    const counts: OperationalResetCounts = {
      branches: branchesSnap.size,
      kasirUsers: nonAdminUserRefs.length,
      transactions: transactionsSnap.size,
      counters: countersSnap.size,
      stocks: stocksSnap.size,
      expenses: expensesSnap.size,
      attendances: attendancesSnap.size,
      cleanlinessAttendances: cleanlinessSnap.size,
      images: imagesSnap.size,
      auditLogs: auditLogsSnap.size,
    };

    return {
      ran: true,
      counts,
      totalDeleted: getTotalOperationalResetCount(counts),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'operational-reset');
  }
}

export async function changeUserPassword(
  oldPassword: string,
  newPassword: string,
  actor: AppUser
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk ulang.');
  }
  if (!oldPassword) {
    throw new Error('Password lama wajib diisi.');
  }
  if (newPassword.length < 8) {
    throw new Error('Password baru minimal 8 karakter.');
  }

  const credential = EmailAuthProvider.credential(fbUser.email, oldPassword);
  await reauthenticateWithCredential(fbUser, credential);
  await updatePassword(fbUser, newPassword);

  if (actor.role === 'admin' && actor.isInitialPassword) {
    try {
      await updateDoc(doc(db, 'users', actor.uid), {
        isInitialPassword: false,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${actor.uid}`);
    }
  }

  await writeAuditLog({
    aksi: 'Ganti Password',
    oleh: actor.nama,
    olehId: actor.uid,
    branchId: actor.branchId || 'PUSAT',
    detail: `${actor.nama} memperbarui password akun`,
  });
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function getUserProfile(uid: string): Promise<AppUser | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as AppUser;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function writeAuditLog(params: {
  aksi: string;
  oleh: string;
  olehId: string;
  branchId: string;
  detail: string;
}): Promise<void> {
  try {
    const logRef = doc(collection(db, 'auditLogs'));
    await setDoc(logRef, {
      aksi: params.aksi,
      oleh: params.oleh,
      olehId: params.olehId,
      branchId: params.branchId || 'PUSAT',
      detail: params.detail,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('Gagal menulis log aktivitas:', getFirebaseErrorMessage(err));
  }
}

// ==================== REALTIME SUBSCRIPTIONS ====================

export function subscribeBrandSettings(
  onData: (data: BrandSettings) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'brand'),
    (snap) => {
      if (!snap.exists()) {
        onData(EMPTY_BRAND_SETTINGS);
        return;
      }
      const d = snap.data() as Partial<BrandSettings>;
      const brand: BrandSettings = {
        namaBrand: d.namaBrand?.trim() || 'Hero Chicken',
        tagline: d.tagline?.trim() || '',
        alamatPusat: d.alamatPusat?.trim() || '',
        kontak: d.kontak?.trim() || '',
        footerStruk: d.footerStruk?.trim() || '',
        logo: d.logo?.trim() || d.logoUrl?.trim() || '',
        logoUrl: d.logoUrl?.trim() || '',
      };
      setCachedBrandSettings(brand);
      onData(brand);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeBranches(
  user: AppUser,
  onData: (branches: Branch[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    user.role === 'admin'
      ? query(collection(db, 'branches'), orderBy('nama', 'asc'))
      : query(collection(db, 'branches'), where('id', '==', user.branchId || '__none__'));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Branch), id: d.id }));
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeMenus(
  onData: (menus: MenuItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'menus'), orderBy('nama', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as MenuItem), id: d.id }));
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

/** Master bahan baku untuk HPP (admin only, sesuai firestore.rules). */
export function subscribeIngredients(
  onData: (ingredients: Ingredient[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'ingredients'), orderBy('nama', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Ingredient), id: d.id }));
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeUsers(
  onData: (users: AppUser[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), orderBy('nama', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as AppUser), uid: d.id }));
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeTransactions(
  user: AppUser,
  onData: (transactions: Transaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  // Kasir queries single-field where(branchId) without orderBy to avoid requiring a composite index
  const q =
    user.role === 'admin'
      ? query(collection(db, 'transactions'), orderBy('createdAt', 'desc'))
      : query(
          collection(db, 'transactions'),
          where('branchId', '==', user.branchId || '__none__')
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Transaction), id: d.id }));
      if (user.role !== 'admin') {
        list.sort((a, b) => {
          const tA = toDate(a.createdAt)?.getTime() ?? 0;
          const tB = toDate(b.createdAt)?.getTime() ?? 0;
          return tB - tA;
        });
      }
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeStocks(
  user: AppUser,
  onData: (stocks: StockItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  // Kasir queries single-field where(branchId) without orderBy to avoid requiring a composite index
  const q =
    user.role === 'admin'
      ? query(collection(db, 'stocks'), orderBy('namaBahan', 'asc'))
      : query(
          collection(db, 'stocks'),
          where('branchId', '==', user.branchId || '__none__')
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as StockItem), id: d.id }));
      if (user.role !== 'admin') {
        list.sort((a, b) => (a.namaBahan || '').localeCompare(b.namaBahan || '', 'id'));
      }
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeAuditLogs(
  onData: (logs: AuditLog[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }));
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeExpenses(
  user: AppUser,
  onData: (expenses: Expense[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  // Kasir queries single-field where(branchId) without orderBy to avoid requiring a composite index
  const q =
    user.role === 'admin'
      ? query(collection(db, 'expenses'), orderBy('tanggal', 'desc'))
      : query(
          collection(db, 'expenses'),
          where('branchId', '==', user.branchId || '__none__')
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Expense, 'id'>), id: d.id }));
      list.sort((a, b) => {
        const tA = toDate(a.tanggal)?.getTime() ?? 0;
        const tB = toDate(b.tanggal)?.getTime() ?? 0;
        if (tB !== tA) return tB - tA;
        const cA = toDate(a.createdAt)?.getTime() ?? 0;
        const cB = toDate(b.createdAt)?.getTime() ?? 0;
        return cB - cA;
      });
      onData(list);
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeAttendances(
  user: AppUser,
  onData: (attendances: AttendanceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    user.role === 'admin'
      ? query(collection(db, 'attendances'), orderBy('createdAt', 'desc'))
      : query(
          collection(db, 'attendances'),
          where('branchId', '==', user.branchId || '__none__')
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<AttendanceRecord, 'id'>),
        id: d.id,
      }));
      onData(sortAttendanceRecordsDesc(list));
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

export function subscribeCleanlinessAttendances(
  user: AppUser,
  onData: (records: CleanlinessAttendanceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    user.role === 'admin'
      ? query(collection(db, 'cleanlinessAttendances'), orderBy('createdAt', 'desc'))
      : query(
          collection(db, 'cleanlinessAttendances'),
          where('branchId', '==', user.branchId || '__none__')
        );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Omit<CleanlinessAttendanceRecord, 'id'>),
        id: d.id,
      }));
      onData(sortCleanlinessRecordsDesc(list));
    },
    (err) => {
      if (onError) onError(new Error(getFirebaseErrorMessage(err)));
    }
  );
}

// ==================== MUTATIONS ====================

export async function saveBrandSettings(
  data: BrandSettings,
  actor: AppUser
): Promise<void> {
  const cleanLogo = (data.logo ?? '').trim();
  const payload: BrandSettings & { updatedAt: unknown } = {
    namaBrand: data.namaBrand.trim() || 'Hero Chicken',
    tagline: data.tagline.trim(),
    alamatPusat: data.alamatPusat.trim(),
    kontak: data.kontak.trim(),
    footerStruk: data.footerStruk.trim(),
    logo: cleanLogo,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'settings', 'brand'), payload);
    setCachedBrandSettings(payload);
    await writeAuditLog({
      aksi: 'Ubah Pengaturan Brand',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `Memperbarui informasi brand "${payload.namaBrand}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/brand');
  }
}

export async function saveBranch(
  input: { id?: string; nama: string; kode: string; alamat: string; foto?: string; status: BranchStatus },
  actor: AppUser
): Promise<void> {
  const cleanCode = sanitizeBranchCode(input.kode);
  if (!input.nama.trim()) throw new Error('Nama cabang wajib diisi.');
  if (cleanCode.length !== 3) throw new Error('Kode cabang harus tepat 3 huruf kapital (contoh: JKT).');
  if (!input.alamat.trim()) throw new Error('Alamat cabang wajib diisi.');

  const isEdit = Boolean(input.id);
  const docRef = isEdit ? doc(db, 'branches', input.id!) : doc(collection(db, 'branches'));
  const cleanFoto = input.foto?.trim();

  try {
    if (isEdit) {
      const updatePayload: Record<string, unknown> = {
        nama: input.nama.trim(),
        kode: cleanCode,
        alamat: input.alamat.trim(),
        status: input.status,
      };
      if (input.foto !== undefined) {
        updatePayload.foto = cleanFoto ? cleanFoto : deleteField();
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: docRef.id,
        nama: input.nama.trim(),
        kode: cleanCode,
        alamat: input.alamat.trim(),
        status: input.status,
        createdAt: serverTimestamp(),
      };
      if (cleanFoto) {
        createPayload.foto = cleanFoto;
      }
      await setDoc(docRef, createPayload);
    }

    await writeAuditLog({
      aksi: isEdit ? 'Ubah Cabang' : 'Tambah Cabang',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: docRef.id,
      detail: `${isEdit ? 'Mengubah' : 'Menambah'} cabang ${input.nama.trim()} (${cleanCode})`,
    });
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `branches/${docRef.id}`);
  }
}

export async function toggleBranchStatus(branch: Branch, actor: AppUser): Promise<void> {
  const nextStatus: BranchStatus = branch.status === 'aktif' ? 'nonaktif' : 'aktif';
  try {
    await updateDoc(doc(db, 'branches', branch.id), { status: nextStatus });
    await writeAuditLog({
      aksi: nextStatus === 'aktif' ? 'Aktifkan Cabang' : 'Nonaktifkan Cabang',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: branch.id,
      detail: `Mengubah status cabang ${branch.nama} menjadi ${nextStatus}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `branches/${branch.id}`);
  }
}

export async function saveMenu(
  input: {
    id?: string;
    nama: string;
    kategori: string;
    harga: number;
    levelPedasTersedia: string[];
    tersedia: boolean;
    foto?: string;
    previousHarga?: number;
  },
  actor: AppUser
): Promise<void> {
  if (!input.nama.trim()) throw new Error('Nama menu wajib diisi.');
  if (!input.kategori.trim()) throw new Error('Kategori menu wajib diisi.');
  if (!Number.isFinite(input.harga) || input.harga <= 0) {
    throw new Error('Harga menu harus lebih dari Rp 0.');
  }

  const isEdit = Boolean(input.id);
  const docRef = isEdit ? doc(db, 'menus', input.id!) : doc(collection(db, 'menus'));
  const cleanFoto = input.foto?.trim();

  try {
    if (isEdit) {
      const updatePayload: Record<string, unknown> = {
        nama: input.nama.trim(),
        kategori: input.kategori.trim(),
        harga: Math.round(input.harga),
        levelPedasTersedia: input.levelPedasTersedia,
        tersedia: input.tersedia,
      };
      if (input.foto !== undefined) {
        updatePayload.foto = cleanFoto ? cleanFoto : deleteField();
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: docRef.id,
        nama: input.nama.trim(),
        kategori: input.kategori.trim(),
        harga: Math.round(input.harga),
        levelPedasTersedia: input.levelPedasTersedia,
        tersedia: input.tersedia,
        createdAt: serverTimestamp(),
      };
      if (cleanFoto) {
        createPayload.foto = cleanFoto;
      }
      await setDoc(docRef, createPayload);
    }

    const priceChanged = isEdit && input.previousHarga !== undefined && input.previousHarga !== Math.round(input.harga);
    await writeAuditLog({
      aksi: priceChanged ? 'Ubah Harga Menu' : isEdit ? 'Ubah Menu' : 'Tambah Menu',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: priceChanged
        ? `Mengubah harga ${input.nama.trim()} dari Rp ${input.previousHarga} menjadi Rp ${Math.round(input.harga)}`
        : `${isEdit ? 'Mengubah' : 'Menambah'} menu ${input.nama.trim()} (Rp ${Math.round(input.harga)})`,
    });
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `menus/${docRef.id}`);
  }
}

export async function toggleMenuAvailability(menu: MenuItem, actor: AppUser): Promise<void> {
  const next = !menu.tersedia;
  try {
    await updateDoc(doc(db, 'menus', menu.id), { tersedia: next });
    await writeAuditLog({
      aksi: 'Ubah Status Menu',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `${menu.nama} diubah menjadi ${next ? 'Tersedia' : 'Tidak Tersedia'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `menus/${menu.id}`);
  }
}

export async function deleteMenu(menu: MenuItem, actor: AppUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'menus', menu.id));
    await writeAuditLog({
      aksi: 'Hapus Menu',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `Menghapus menu ${menu.nama}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `menus/${menu.id}`);
  }
}

// ==================== HPP: BAHAN BAKU & RESEP ====================

export interface IngredientInput {
  id?: string;
  nama: string;
  satuanBeli: string;
  hargaBeli: number;
  isiPerSatuanBeli: number;
  satuanPakai: string;
  aktif: boolean;
}

/**
 * Simpan master bahan baku. Jika harga/nama/satuan berubah, resep dan HPP
 * semua menu yang memakai bahan ini ikut diperbarui.
 */
export async function saveIngredient(
  input: IngredientInput,
  context: { menus: MenuItem[]; ingredients: Ingredient[] },
  actor: AppUser
): Promise<{ updatedMenuCount: number }> {
  const nama = input.nama.trim();
  const satuanBeli = input.satuanBeli.trim();
  const satuanPakai = input.satuanPakai.trim();
  const hargaBeli = Math.round(input.hargaBeli);
  const isi = input.isiPerSatuanBeli;

  if (!nama) throw new Error('Nama bahan wajib diisi.');
  if (nama.length > 120) throw new Error('Nama bahan maksimal 120 karakter.');
  if (!satuanBeli) throw new Error('Satuan beli wajib diisi.');
  if (!satuanPakai) throw new Error('Satuan pakai wajib diisi.');
  if (!Number.isFinite(hargaBeli) || hargaBeli <= 0) {
    throw new Error('Harga beli harus lebih dari Rp 0.');
  }
  if (!Number.isFinite(isi) || isi <= 0) {
    throw new Error('Isi per satuan beli harus lebih dari 0.');
  }

  const duplicate = context.ingredients.find(
    (i) => i.id !== input.id && i.nama.trim().toLowerCase() === nama.toLowerCase()
  );
  if (duplicate) throw new Error(`Bahan "${nama}" sudah terdaftar.`);

  const isEdit = Boolean(input.id);
  const docRef = isEdit ? doc(db, 'ingredients', input.id!) : doc(collection(db, 'ingredients'));
  const previous = isEdit ? context.ingredients.find((i) => i.id === input.id) : undefined;
  const hargaPerSatuanPakai = calcIngredientUnitCost(hargaBeli, isi);

  const saved: Ingredient = {
    id: docRef.id,
    nama,
    satuanBeli,
    hargaBeli,
    isiPerSatuanBeli: isi,
    satuanPakai,
    hargaPerSatuanPakai,
    aktif: input.aktif,
  };

  // Recalculate every menu recipe that uses this ingredient
  const ingredientMap = new Map(context.ingredients.map((i) => [i.id, i]));
  ingredientMap.set(saved.id, saved);
  const menuUpdates = isEdit
    ? findMenusUsingIngredient(context.menus, saved.id)
        .map((menu) => {
          const resep = (menu.resep ?? []).map((r) =>
            r.ingredientId === saved.id ? { ...r, nama, satuanPakai } : r
          );
          const hpp = calcMenuHpp(resep, ingredientMap).hpp;
          const recipeChanged = resep.some(
            (r, idx) =>
              r.nama !== menu.resep?.[idx]?.nama || r.satuanPakai !== menu.resep?.[idx]?.satuanPakai
          );
          return { menu, resep, hpp, changed: recipeChanged || menu.hpp !== hpp };
        })
        .filter((u) => u.changed)
    : [];

  try {
    const ingredientPayload: Record<string, unknown> = {
      ...saved,
      updatedAt: serverTimestamp(),
    };
    if (!isEdit) ingredientPayload.createdAt = serverTimestamp();

    // Firestore batch limit is 500 writes: the ingredient goes into the first batch
    // together with up to 400 menu updates; any remaining menus go into further batches.
    const menuChunks = chunkArray(menuUpdates, 400);
    const chunkCount = Math.max(menuChunks.length, 1);
    for (let idx = 0; idx < chunkCount; idx++) {
      const batch = writeBatch(db);
      if (idx === 0) {
        if (isEdit) batch.update(docRef, ingredientPayload);
        else batch.set(docRef, ingredientPayload);
      }
      for (const u of menuChunks[idx] ?? []) {
        batch.update(doc(db, 'menus', u.menu.id), {
          resep: u.resep,
          hpp: u.hpp,
          hppUpdatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const priceChanged = previous !== undefined && previous.hargaBeli !== hargaBeli;
    const unitChanged = previous !== undefined && previous.isiPerSatuanBeli !== isi;
    await writeAuditLog({
      aksi: !isEdit ? 'Tambah Master Bahan' : priceChanged || unitChanged ? 'Ubah Harga Bahan' : 'Ubah Master Bahan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: (priceChanged
        ? `Harga ${nama} berubah dari Rp ${previous!.hargaBeli}/${previous!.satuanBeli} menjadi Rp ${hargaBeli}/${satuanBeli}`
        : `${isEdit ? 'Memperbarui' : 'Menambah'} bahan ${nama}: Rp ${hargaBeli}/${satuanBeli} (isi ${isi} ${satuanPakai})`) +
        (menuUpdates.length > 0 ? `. HPP ${menuUpdates.length} menu dihitung ulang.` : ''),
    });

    return { updatedMenuCount: menuUpdates.length };
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `ingredients/${docRef.id}`);
  }
}

export async function toggleIngredientActive(ingredient: Ingredient, actor: AppUser): Promise<void> {
  const next = !ingredient.aktif;
  try {
    await updateDoc(doc(db, 'ingredients', ingredient.id), {
      aktif: next,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      aksi: 'Ubah Status Bahan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `Bahan ${ingredient.nama} diubah menjadi ${next ? 'Aktif' : 'Nonaktif'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ingredients/${ingredient.id}`);
  }
}

export async function deleteIngredient(
  ingredient: Ingredient,
  menus: MenuItem[],
  actor: AppUser
): Promise<void> {
  const usedBy = findMenusUsingIngredient(menus, ingredient.id);
  if (usedBy.length > 0) {
    const names = usedBy.slice(0, 3).map((m) => m.nama).join(', ');
    throw new Error(
      `Bahan ${ingredient.nama} masih dipakai di resep ${usedBy.length} menu (${names}${usedBy.length > 3 ? ', ...' : ''}). Hapus dari resep terlebih dahulu atau nonaktifkan bahan.`
    );
  }
  try {
    await deleteDoc(doc(db, 'ingredients', ingredient.id));
    await writeAuditLog({
      aksi: 'Hapus Master Bahan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `Menghapus bahan ${ingredient.nama}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ingredients/${ingredient.id}`);
  }
}

/** Simpan resep menu dan HPP hasil perhitungannya. Resep kosong menghapus HPP menu. */
export async function saveMenuRecipe(
  menu: MenuItem,
  resepInput: RecipeItem[],
  ingredients: Ingredient[],
  actor: AppUser
): Promise<{ hpp: number }> {
  const resep = sanitizeRecipe(resepInput);
  if (resep.length > MAX_RECIPE_ITEMS) {
    throw new Error(`Resep maksimal ${MAX_RECIPE_ITEMS} bahan.`);
  }
  const ingredientMap = new Map(ingredients.map((i) => [i.id, i]));
  const result = calcMenuHpp(resep, ingredientMap);
  if (result.missingIngredients.length > 0) {
    throw new Error(`Bahan tidak ditemukan: ${result.missingIngredients.join(', ')}.`);
  }

  try {
    if (resep.length === 0) {
      await updateDoc(doc(db, 'menus', menu.id), {
        resep: deleteField(),
        hpp: deleteField(),
        hppUpdatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'menus', menu.id), {
        resep: result.lines.map((l) => ({
          ingredientId: l.ingredientId,
          nama: l.nama,
          takaran: l.takaran,
          satuanPakai: l.satuanPakai,
        })),
        hpp: result.hpp,
        hppUpdatedAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      aksi: 'Ubah Resep Menu',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail:
        resep.length === 0
          ? `Mengosongkan resep ${menu.nama} (HPP dihapus)`
          : `Mengatur resep ${menu.nama}: ${resep.length} bahan, HPP Rp ${result.hpp}${
              typeof menu.hpp === 'number' && menu.hpp !== result.hpp ? ` (sebelumnya Rp ${menu.hpp})` : ''
            }`,
    });

    return { hpp: resep.length === 0 ? 0 : result.hpp };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `menus/${menu.id}`);
  }
}

export async function createEmployee(
  input: {
    nama: string;
    email?: string;
    password?: string;
    pin?: string;
    role: UserRole;
    branchId: string;
    foto?: string;
  },
  actor: AppUser
): Promise<void> {
  const cleanName = input.nama.trim();
  if (!cleanName) throw new Error('Nama karyawan wajib diisi.');

  const assignedBranch = input.role === 'kasir' ? input.branchId : '';
  const cleanFoto = input.foto?.trim();

  if (input.role === 'kasir') {
    if (!assignedBranch) {
      throw new Error('Cabang penugasan wajib dipilih untuk kasir.');
    }
    const cleanPin = (input.pin ?? '').trim();
    if (!isValidKasirPin(cleanPin)) {
      throw new Error('PIN kasir harus tepat 6 digit angka.');
    }

    const pinHash = await hashKasirPin(cleanPin, firebaseConfig.projectId);
    const existingPinSnap = await getDocs(
      query(collection(db, 'users'), where('pinHash', '==', pinHash))
    );
    if (!existingPinSnap.empty) {
      throw new Error('PIN sudah digunakan kasir lain. Gunakan kombinasi PIN berbeda.');
    }

    const authEmail = buildKasirAuthEmail(pinHash);
    const authPassword = buildKasirAuthPassword(pinHash);
    const uid = await createSecondaryAuthUser(authEmail, authPassword, {
      allowRecreateOrphaned: true,
    });

    try {
      const payload: Record<string, unknown> = {
        uid,
        nama: cleanName,
        pinHash,
        role: 'kasir',
        branchId: assignedBranch,
        status: 'aktif',
        isInitialPassword: false,
        createdAt: serverTimestamp(),
      };
      if (cleanFoto) {
        payload.foto = cleanFoto;
      }

      await setDoc(doc(db, 'users', uid), payload);
      await writeAuditLog({
        aksi: 'Tambah Karyawan',
        oleh: actor.nama,
        olehId: actor.uid,
        branchId: assignedBranch,
        detail: `Menambah akun kasir ${cleanName} (Login PIN)`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
    return;
  }

  const cleanEmail = (input.email ?? '').trim().toLowerCase();
  const cleanPassword = input.password ?? '';
  if (!cleanEmail) throw new Error('Email admin wajib diisi.');
  if (cleanPassword.length < 6) throw new Error('Password minimal 6 karakter.');

  const uid = await createSecondaryAuthUser(cleanEmail, cleanPassword);

  try {
    const payload: Record<string, unknown> = {
      uid,
      nama: cleanName,
      email: cleanEmail,
      role: 'admin',
      branchId: '',
      status: 'aktif',
      isInitialPassword: false,
      createdAt: serverTimestamp(),
    };
    if (cleanFoto) {
      payload.foto = cleanFoto;
    }

    await setDoc(doc(db, 'users', uid), payload);
    await writeAuditLog({
      aksi: 'Tambah Karyawan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: 'PUSAT',
      detail: `Menambah akun admin ${cleanName} (${cleanEmail})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

export async function updateEmployee(
  employee: AppUser,
  updates: { nama: string; role: UserRole; branchId: string; status: AccountStatus; foto?: string },
  actor: AppUser
): Promise<void> {
  if (!updates.nama.trim()) throw new Error('Nama karyawan wajib diisi.');
  if (updates.role === 'kasir' && !updates.branchId) {
    throw new Error('Cabang penugasan wajib dipilih untuk kasir.');
  }

  const assignedBranch = updates.role === 'kasir' ? updates.branchId : '';
  const cleanFoto = updates.foto?.trim();

  try {
    const updatePayload: Record<string, unknown> = {
      nama: updates.nama.trim(),
      role: updates.role,
      branchId: assignedBranch,
      status: updates.status,
    };
    if (updates.foto !== undefined) {
      updatePayload.foto = cleanFoto ? cleanFoto : deleteField();
    }

    await updateDoc(doc(db, 'users', employee.uid), updatePayload);

    const deactivated = employee.status !== updates.status && updates.status === 'nonaktif';
    const identityLabel = employee.email ? `(${employee.email})` : '(Login PIN)';
    await writeAuditLog({
      aksi: deactivated ? 'Nonaktifkan Karyawan' : 'Ubah Data Karyawan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: assignedBranch || 'PUSAT',
      detail: `${deactivated ? 'Menonaktifkan' : 'Memperbarui'} akun ${updates.role} ${updates.nama.trim()} ${identityLabel}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${employee.uid}`);
  }
}

export async function changeKasirPin(
  employee: AppUser,
  newPin: string,
  actor: AppUser
): Promise<void> {
  if (employee.role !== 'kasir') {
    throw new Error('Ganti PIN hanya berlaku untuk akun Kasir.');
  }
  const cleanPin = newPin.trim();
  if (!isValidKasirPin(cleanPin)) {
    throw new Error('PIN kasir baru harus tepat 6 digit angka.');
  }

  const newPinHash = await hashKasirPin(cleanPin, firebaseConfig.projectId);
  if (employee.pinHash && employee.pinHash === newPinHash) {
    throw new Error('PIN baru harus berbeda dari PIN sebelumnya.');
  }

  const existingPinSnap = await getDocs(
    query(collection(db, 'users'), where('pinHash', '==', newPinHash))
  );
  if (!existingPinSnap.empty) {
    throw new Error('PIN sudah digunakan kasir lain. Gunakan kombinasi PIN berbeda.');
  }

  const newUid = await createSecondaryAuthUser(
    buildKasirAuthEmail(newPinHash),
    buildKasirAuthPassword(newPinHash),
    { allowRecreateOrphaned: true }
  );

  try {
    const batch = writeBatch(db);
    const nextPayload: Record<string, unknown> = {
      uid: newUid,
      nama: employee.nama,
      pinHash: newPinHash,
      role: 'kasir',
      branchId: employee.branchId,
      status: employee.status,
      isInitialPassword: false,
      createdAt: serverTimestamp(),
    };
    if (employee.foto) {
      nextPayload.foto = employee.foto;
    }

    batch.set(doc(db, 'users', newUid), nextPayload);
    batch.delete(doc(db, 'users', employee.uid));
    await batch.commit();

    await writeAuditLog({
      aksi: 'Ganti PIN Kasir',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: employee.branchId || 'PUSAT',
      detail: `Memperbarui PIN login kasir ${employee.nama}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${newUid}`);
  }
}

export async function deleteEmployee(
  employee: AppUser,
  actor: AppUser
): Promise<void> {
  if (employee.uid === actor.uid) {
    throw new Error('Anda tidak dapat menghapus akun Anda sendiri.');
  }
  try {
    await deleteDoc(doc(db, 'users', employee.uid));
    await writeAuditLog({
      aksi: 'Hapus Karyawan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: employee.branchId || 'PUSAT',
      detail: `Menghapus akun ${employee.role} ${employee.nama}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${employee.uid}`);
  }
}

export async function sendEmployeePasswordReset(
  employee: AppUser,
  actor: AppUser
): Promise<void> {
  if (!employee.email) {
    throw new Error('Akun kasir menggunakan PIN. Gunakan tombol Ganti PIN.');
  }
  await sendPasswordResetEmail(auth, employee.email);
  await writeAuditLog({
    aksi: 'Reset Password Karyawan',
    oleh: actor.nama,
    olehId: actor.uid,
    branchId: employee.branchId || 'PUSAT',
    detail: `Mengirim email reset password ke ${employee.email}`,
  });
}

export async function createPosTransaction(params: {
  branch: Branch;
  kasir: AppUser;
  shift?: ShiftId;
  items: TransactionItem[];
  metodeBayar: PaymentMethod;
  uangDiterima: number;
  kembalian: number;
}): Promise<Transaction> {
  const { branch, kasir, shift, items, metodeBayar, uangDiterima, kembalian } = params;
  if (items.length === 0) throw new Error('Keranjang belanja masih kosong.');

  const total = items.reduce((sum, item) => sum + item.subtotal, 0);
  const totalHpp = sumItemsHpp(items);
  const wibDateKey = getWIBDateKey(new Date());
  const counterId = `tx_${branch.id}_${wibDateKey}`;
  const counterRef = doc(db, 'counters', counterId);
  const txRef = doc(collection(db, 'transactions'));

  let nomorTransaksi = '';

  try {
    await runTransaction(db, async (transaction) => {
      const counterSnap = await transaction.get(counterRef);
      const currentSeq = counterSnap.exists() ? Number(counterSnap.data().seq || 0) : 0;
      const nextSeq = currentSeq + 1;

      nomorTransaksi = formatTransactionNumber(branch.kode, wibDateKey, nextSeq);

      if (counterSnap.exists()) {
        transaction.update(counterRef, {
          seq: nextSeq,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(counterRef, {
          branchId: branch.id,
          dateKey: wibDateKey,
          seq: nextSeq,
          updatedAt: serverTimestamp(),
        });
      }

      const txPayload: Record<string, unknown> = {
        id: txRef.id,
        nomorTransaksi,
        branchId: branch.id,
        branchNama: branch.nama,
        kasirId: kasir.uid,
        kasirNama: kasir.nama,
        items,
        total,
        totalHpp,
        metodeBayar,
        uangDiterima,
        kembalian,
        status: 'selesai',
        createdAt: serverTimestamp(),
      };
      if (shift) {
        txPayload.shift = shift;
      }

      transaction.set(txRef, txPayload);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transactions/${txRef.id}`);
  }

  return {
    id: txRef.id,
    nomorTransaksi,
    branchId: branch.id,
    branchNama: branch.nama,
    kasirId: kasir.uid,
    kasirNama: kasir.nama,
    ...(shift ? { shift } : {}),
    items,
    total,
    totalHpp,
    metodeBayar,
    uangDiterima,
    kembalian,
    status: 'selesai',
    createdAt: new Date(),
  };
}

export async function cancelTransaction(
  tx: Transaction,
  alasanBatal: string,
  actor: AppUser
): Promise<void> {
  const permission = canActorCancelTransaction(tx, actor);
  if (!permission.allowed) {
    throw new Error(permission.error ?? 'Tidak diizinkan membatalkan transaksi.');
  }

  const reasonCheck = validateCancelReason(alasanBatal);
  if (!reasonCheck.valid) {
    throw new Error(reasonCheck.error ?? 'Alasan pembatalan wajib diisi.');
  }

  const cleanReason = reasonCheck.cleanReason;
  const actorRoleLabel = actor.role === 'admin' ? 'Admin' : 'Kasir';

  try {
    await updateDoc(doc(db, 'transactions', tx.id), {
      status: 'dibatalkan',
      alasanBatal: cleanReason,
      dibatalkanOleh: actor.nama,
      dibatalkanAt: serverTimestamp(),
    });
    await writeAuditLog({
      aksi: 'Batalkan Transaksi',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: tx.branchId,
      detail: `${actorRoleLabel} ${actor.nama} membatalkan transaksi ${tx.nomorTransaksi} (Rp ${tx.total}) - Alasan: ${cleanReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function saveStockItem(
  input: {
    id?: string;
    branchId: string;
    namaBahan: string;
    jumlah: number;
    satuan: string;
    status: StockStatus;
  },
  actor: AppUser
): Promise<void> {
  if (!input.namaBahan.trim()) throw new Error('Nama bahan wajib diisi.');
  if (!input.satuan.trim()) throw new Error('Satuan wajib diisi.');
  if (!Number.isFinite(input.jumlah) || input.jumlah < 0) {
    throw new Error('Jumlah stok tidak boleh negatif.');
  }

  const isEdit = Boolean(input.id);
  const docRef = isEdit ? doc(db, 'stocks', input.id!) : doc(collection(db, 'stocks'));

  try {
    if (isEdit) {
      await updateDoc(docRef, {
        namaBahan: input.namaBahan.trim(),
        jumlah: input.jumlah,
        satuan: input.satuan.trim(),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: docRef.id,
        branchId: input.branchId,
        namaBahan: input.namaBahan.trim(),
        jumlah: input.jumlah,
        satuan: input.satuan.trim(),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      aksi: isEdit ? 'Update Stok' : 'Tambah Bahan Baku',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: input.branchId,
      detail: `${isEdit ? 'Memperbarui' : 'Menambah'} stok ${input.namaBahan.trim()}: ${input.jumlah} ${input.satuan.trim()} (${input.status})`,
    });
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `stocks/${docRef.id}`);
  }
}

export async function getNotaImage(imageId: string): Promise<ImageRecord | null> {
  if (!imageId) return null;
  const cached = notaImageCache.get(imageId);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'images', imageId));
    if (!snap.exists()) return null;
    const record: ImageRecord = {
      ...(snap.data() as Omit<ImageRecord, 'id'>),
      id: snap.id,
    };
    notaImageCache.set(imageId, record);
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `images/${imageId}`);
  }
}

export async function createExpense(
  input: {
    branchId: string;
    tanggalIso: string;
    kategori: ExpenseCategory;
    deskripsi: string;
    nominal: number;
    metodeBayar: ExpensePaymentMethod;
    catatan?: string;
    notaImage?: CompressedImageResult | null;
  },
  actor: AppUser
): Promise<void> {
  const cleanDesc = input.deskripsi.trim();
  const cleanNote = (input.catatan ?? '').trim();
  const nominal = Math.round(input.nominal);

  if (!input.branchId) throw new Error('Cabang wajib dipilih.');
  if (!cleanDesc) throw new Error('Deskripsi pengeluaran wajib diisi.');
  if (!Number.isFinite(nominal) || nominal <= 0) {
    throw new Error('Nominal pengeluaran harus lebih dari Rp 0.');
  }

  const docRef = doc(collection(db, 'expenses'));
  const tanggalTs = Timestamp.fromDate(wibIsoDateToDate(input.tanggalIso));

  const payload: Record<string, unknown> = {
    branchId: input.branchId,
    tanggal: tanggalTs,
    kategori: input.kategori,
    deskripsi: cleanDesc,
    nominal,
    metodeBayar: input.metodeBayar,
    dibuatOleh: actor.uid,
    dibuatOlehNama: actor.nama,
    status: 'aktif',
    createdAt: serverTimestamp(),
  };

  if (cleanNote) {
    payload.catatan = cleanNote;
  }

  try {
    if (input.notaImage) {
      const imageRef = doc(collection(db, 'images'));
      payload.fotoNotaId = imageRef.id;

      const batch = writeBatch(db);
      batch.set(imageRef, {
        data: input.notaImage.dataUrl,
        tipe: 'nota',
        branchId: input.branchId,
        dibuatOleh: actor.uid,
        ukuranAsli: input.notaImage.ukuranAsli,
        ukuranAkhir: input.notaImage.ukuranAkhir,
        createdAt: serverTimestamp(),
      });
      batch.set(docRef, payload);
      await batch.commit();

      notaImageCache.set(imageRef.id, {
        id: imageRef.id,
        data: input.notaImage.dataUrl,
        tipe: 'nota',
        branchId: input.branchId,
        dibuatOleh: actor.uid,
        ukuranAsli: input.notaImage.ukuranAsli,
        ukuranAkhir: input.notaImage.ukuranAkhir,
      });
    } else {
      await setDoc(docRef, payload);
    }

    await writeAuditLog({
      aksi: 'Tambah Pengeluaran',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: input.branchId,
      detail: `Mencatat pengeluaran [${input.kategori}] ${cleanDesc} sebesar Rp ${nominal} (${input.metodeBayar})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${docRef.id}`);
  }
}

export async function updateExpense(
  expense: Expense,
  updates: {
    branchId: string;
    tanggalIso: string;
    kategori: ExpenseCategory;
    deskripsi: string;
    nominal: number;
    metodeBayar: ExpensePaymentMethod;
    catatan?: string;
    notaChange?:
      | { action: 'keep' }
      | { action: 'replace'; image: CompressedImageResult }
      | { action: 'remove' };
  },
  actor: AppUser
): Promise<void> {
  if (expense.status !== 'aktif') {
    throw new Error('Pengeluaran yang sudah dibatalkan tidak dapat diubah.');
  }
  const cleanDesc = updates.deskripsi.trim();
  const cleanNote = (updates.catatan ?? '').trim();
  const nominal = Math.round(updates.nominal);

  if (!updates.branchId) throw new Error('Cabang wajib dipilih.');
  if (!cleanDesc) throw new Error('Deskripsi pengeluaran wajib diisi.');
  if (!Number.isFinite(nominal) || nominal <= 0) {
    throw new Error('Nominal pengeluaran harus lebih dari Rp 0.');
  }

  const tanggalTs = Timestamp.fromDate(wibIsoDateToDate(updates.tanggalIso));
  const notaChange = updates.notaChange ?? { action: 'keep' };

  try {
    const updatePayload: Record<string, unknown> = {
      branchId: updates.branchId,
      tanggal: tanggalTs,
      kategori: updates.kategori,
      deskripsi: cleanDesc,
      nominal,
      metodeBayar: updates.metodeBayar,
      catatan: cleanNote,
    };

    const batch = writeBatch(db);
    const expenseRef = doc(db, 'expenses', expense.id);

    if (notaChange.action === 'replace') {
      const newImageRef = doc(collection(db, 'images'));
      updatePayload.fotoNotaId = newImageRef.id;
      batch.set(newImageRef, {
        data: notaChange.image.dataUrl,
        tipe: 'nota',
        branchId: updates.branchId,
        dibuatOleh: actor.uid,
        ukuranAsli: notaChange.image.ukuranAsli,
        ukuranAkhir: notaChange.image.ukuranAkhir,
        createdAt: serverTimestamp(),
      });
      batch.update(expenseRef, updatePayload);
      if (expense.fotoNotaId) {
        batch.delete(doc(db, 'images', expense.fotoNotaId));
      }
      await batch.commit();
      if (expense.fotoNotaId) notaImageCache.delete(expense.fotoNotaId);
      notaImageCache.set(newImageRef.id, {
        id: newImageRef.id,
        data: notaChange.image.dataUrl,
        tipe: 'nota',
        branchId: updates.branchId,
        dibuatOleh: actor.uid,
        ukuranAsli: notaChange.image.ukuranAsli,
        ukuranAkhir: notaChange.image.ukuranAkhir,
      });
    } else if (notaChange.action === 'remove') {
      updatePayload.fotoNotaId = deleteField();
      batch.update(expenseRef, updatePayload);
      if (expense.fotoNotaId) {
        batch.delete(doc(db, 'images', expense.fotoNotaId));
      }
      await batch.commit();
      if (expense.fotoNotaId) notaImageCache.delete(expense.fotoNotaId);
    } else {
      await updateDoc(expenseRef, updatePayload);
    }

    await writeAuditLog({
      aksi: 'Ubah Pengeluaran',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: updates.branchId,
      detail: `Mengubah pengeluaran "${expense.deskripsi}" (Rp ${expense.nominal}) menjadi "${cleanDesc}" [${updates.kategori}] (Rp ${nominal})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

export async function cancelExpense(
  expense: Expense,
  alasanBatal: string,
  actor: AppUser
): Promise<void> {
  if (expense.status !== 'aktif') {
    throw new Error('Pengeluaran ini sudah dibatalkan.');
  }
  const cleanReason = alasanBatal.trim();
  if (!cleanReason) throw new Error('Alasan pembatalan wajib diisi.');

  try {
    await updateDoc(doc(db, 'expenses', expense.id), {
      status: 'dibatalkan',
      alasanBatal: cleanReason,
      dibatalkanOleh: actor.nama,
    });
    await writeAuditLog({
      aksi: 'Batalkan Pengeluaran',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: expense.branchId,
      detail: `Membatalkan pengeluaran "${expense.deskripsi}" (Rp ${expense.nominal}) - Alasan: ${cleanReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

export const getAttendancePhoto = getNotaImage;

export async function submitAttendanceCheckIn(params: {
  branch: Branch;
  kasir: AppUser;
  shift: ShiftId;
  photo: CompressedImageResult;
}): Promise<void> {
  const { branch, kasir, shift, photo } = params;
  const now = new Date();
  const docId = buildAttendanceDocId(kasir.uid, now);
  const tanggalWib = getWIBISODate(now);
  const attendanceRef = doc(db, 'attendances', docId);
  const imageRef = doc(collection(db, 'images'));

  const existingSnap = await getDoc(attendanceRef);
  if (existingSnap.exists()) {
    throw new Error('Anda sudah mencatat absensi atau ijin untuk hari ini.');
  }

  try {
    const batch = writeBatch(db);
    batch.set(imageRef, {
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
      createdAt: serverTimestamp(),
    });
    batch.set(attendanceRef, {
      id: docId,
      branchId: branch.id,
      branchNama: branch.nama,
      kasirId: kasir.uid,
      kasirNama: kasir.nama,
      shift,
      tanggalWib,
      tipe: 'hadir',
      jamMasuk: serverTimestamp(),
      fotoMasukId: imageRef.id,
      statusPersetujuan: 'otomatis',
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    notaImageCache.set(imageRef.id, {
      id: imageRef.id,
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
    });

    await writeAuditLog({
      aksi: 'Absen Masuk',
      oleh: kasir.nama,
      olehId: kasir.uid,
      branchId: branch.id,
      detail: `${kasir.nama} absen masuk (${getShiftLabel(shift)}) pada ${tanggalWib}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendances/${docId}`);
  }
}

export async function submitAttendanceCheckOut(params: {
  existingRecord: AttendanceRecord;
  branch: Branch;
  kasir: AppUser;
  photo: CompressedImageResult;
}): Promise<void> {
  const { existingRecord, branch, kasir, photo } = params;
  if (existingRecord.tipe !== 'hadir') {
    throw new Error('Absen pulang hanya berlaku untuk status hadir.');
  }
  if (existingRecord.jamPulang) {
    throw new Error('Anda sudah mencatat absen pulang hari ini.');
  }

  const attendanceRef = doc(db, 'attendances', existingRecord.id);
  const imageRef = doc(collection(db, 'images'));

  try {
    const batch = writeBatch(db);
    batch.set(imageRef, {
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
      createdAt: serverTimestamp(),
    });
    batch.update(attendanceRef, {
      jamPulang: serverTimestamp(),
      fotoPulangId: imageRef.id,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    notaImageCache.set(imageRef.id, {
      id: imageRef.id,
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
    });

    await writeAuditLog({
      aksi: 'Absen Pulang',
      oleh: kasir.nama,
      olehId: kasir.uid,
      branchId: branch.id,
      detail: `${kasir.nama} absen pulang (${getShiftLabel(existingRecord.shift)}) pada ${existingRecord.tanggalWib}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendances/${existingRecord.id}`);
  }
}

export async function submitAttendanceLeave(params: {
  branch: Branch;
  kasir: AppUser;
  shift: ShiftId;
  tipe: Exclude<AttendanceType, 'hadir'>;
  alasan: string;
  photo: CompressedImageResult;
}): Promise<void> {
  const { branch, kasir, shift, tipe, alasan, photo } = params;
  const cleanReason = alasan.trim();
  if (!cleanReason) {
    throw new Error('Alasan atau keterangan ijin wajib diisi.');
  }
  if (cleanReason.length > 300) {
    throw new Error('Alasan ijin maksimal 300 karakter.');
  }

  const now = new Date();
  const docId = buildAttendanceDocId(kasir.uid, now);
  const tanggalWib = getWIBISODate(now);
  const attendanceRef = doc(db, 'attendances', docId);
  const imageRef = doc(collection(db, 'images'));

  const existingSnap = await getDoc(attendanceRef);
  if (existingSnap.exists()) {
    throw new Error('Anda sudah mencatat absensi atau mengajukan ijin untuk hari ini.');
  }

  try {
    const batch = writeBatch(db);
    batch.set(imageRef, {
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
      createdAt: serverTimestamp(),
    });
    batch.set(attendanceRef, {
      id: docId,
      branchId: branch.id,
      branchNama: branch.nama,
      kasirId: kasir.uid,
      kasirNama: kasir.nama,
      shift,
      tanggalWib,
      tipe,
      fotoIjinId: imageRef.id,
      alasanIjin: cleanReason,
      statusPersetujuan: 'menunggu',
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    notaImageCache.set(imageRef.id, {
      id: imageRef.id,
      data: photo.dataUrl,
      tipe: 'absen',
      branchId: branch.id,
      dibuatOleh: kasir.uid,
      ukuranAsli: photo.ukuranAsli,
      ukuranAkhir: photo.ukuranAkhir,
    });

    const tipeLabel = getAttendanceTypeLabel(tipe);
    await writeAuditLog({
      aksi: `Ajukan ${tipeLabel}`,
      oleh: kasir.nama,
      olehId: kasir.uid,
      branchId: branch.id,
      detail: `${kasir.nama} mengajukan ${tipeLabel} (${getShiftLabel(shift)}) - ${cleanReason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendances/${docId}`);
  }
}

export async function reviewAttendanceLeave(params: {
  record: AttendanceRecord;
  decision: Extract<AttendanceApprovalStatus, 'disetujui' | 'ditolak'>;
  catatanAdmin?: string;
  actor: AppUser;
}): Promise<void> {
  const { record, decision, catatanAdmin, actor } = params;
  if (actor.role !== 'admin') {
    throw new Error('Hanya Admin yang dapat meninjau pengajuan ijin.');
  }
  if (record.tipe === 'hadir') {
    throw new Error('Persetujuan hanya berlaku untuk pengajuan ijin.');
  }
  if (record.statusPersetujuan !== 'menunggu') {
    throw new Error('Pengajuan ijin ini sudah ditinjau sebelumnya.');
  }

  const cleanNote = (catatanAdmin ?? '').trim();
  if (cleanNote.length > 300) {
    throw new Error('Catatan admin maksimal 300 karakter.');
  }

  try {
    const updatePayload: Record<string, unknown> = {
      statusPersetujuan: decision,
      ditinjauOleh: actor.nama,
      ditinjauOlehId: actor.uid,
      ditinjauAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanNote) {
      updatePayload.catatanAdmin = cleanNote;
    }

    await updateDoc(doc(db, 'attendances', record.id), updatePayload);

    const tipeLabel = getAttendanceTypeLabel(record.tipe);
    await writeAuditLog({
      aksi: decision === 'disetujui' ? 'Setujui Ijin Karyawan' : 'Tolak Ijin Karyawan',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: record.branchId,
      detail: `${decision === 'disetujui' ? 'Menyetujui' : 'Menolak'} ${tipeLabel} ${record.kasirNama} (${record.tanggalWib})${cleanNote ? ` - Catatan: ${cleanNote}` : ''}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendances/${record.id}`);
  }
}

export const getCleanlinessPhoto = getNotaImage;

export async function submitCleanlinessAttendance(params: {
  branch: Branch;
  kasir: AppUser;
  shift: ShiftId;
  area: CleanlinessArea;
  areaLainnya?: string;
  catatan?: string;
  photo?: CompressedImageResult | null;
}): Promise<void> {
  const { branch, kasir, shift, area, areaLainnya, catatan, photo } = params;
  const cleanAreaLainnya = (areaLainnya ?? '').trim();
  const cleanCatatan = (catatan ?? '').trim();

  if (area === 'lainnya' && !cleanAreaLainnya) {
    throw new Error('Nama area kebersihan tambahan wajib diisi.');
  }
  if (cleanAreaLainnya.length > 80) {
    throw new Error('Nama area tambahan maksimal 80 karakter.');
  }
  if (cleanCatatan.length > 300) {
    throw new Error('Catatan kebersihan maksimal 300 karakter.');
  }

  const now = new Date();
  const tanggalWib = getWIBISODate(now);
  const cleanRef = doc(collection(db, 'cleanlinessAttendances'));

  const payload: Record<string, unknown> = {
    id: cleanRef.id,
    branchId: branch.id,
    branchNama: branch.nama,
    kasirId: kasir.uid,
    kasirNama: kasir.nama,
    shift,
    tanggalWib,
    area,
    statusTinjauan: 'tercatat',
    createdAt: serverTimestamp(),
  };

  if (area === 'lainnya') {
    payload.areaLainnya = cleanAreaLainnya;
  }
  if (cleanCatatan) {
    payload.catatan = cleanCatatan;
  }

  try {
    if (photo) {
      const imageRef = doc(collection(db, 'images'));
      payload.fotoId = imageRef.id;

      const batch = writeBatch(db);
      batch.set(imageRef, {
        data: photo.dataUrl,
        tipe: 'kebersihan',
        branchId: branch.id,
        dibuatOleh: kasir.uid,
        ukuranAsli: photo.ukuranAsli,
        ukuranAkhir: photo.ukuranAkhir,
        createdAt: serverTimestamp(),
      });
      batch.set(cleanRef, payload);
      await batch.commit();

      notaImageCache.set(imageRef.id, {
        id: imageRef.id,
        data: photo.dataUrl,
        tipe: 'kebersihan',
        branchId: branch.id,
        dibuatOleh: kasir.uid,
        ukuranAsli: photo.ukuranAsli,
        ukuranAkhir: photo.ukuranAkhir,
      });
    } else {
      await setDoc(cleanRef, payload);
    }

    const areaLabel = getCleanlinessAreaLabel(area, cleanAreaLainnya);
    await writeAuditLog({
      aksi: 'Lapor Kebersihan Area',
      oleh: kasir.nama,
      olehId: kasir.uid,
      branchId: branch.id,
      detail: `${kasir.nama} mencatat absensi kebersihan area ${areaLabel} (${getShiftLabel(shift)})${photo ? ' dengan foto bukti' : ' tanpa foto'}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cleanlinessAttendances/${cleanRef.id}`);
  }
}

export async function reviewCleanlinessAttendance(params: {
  record: CleanlinessAttendanceRecord;
  status: Extract<CleanlinessReviewStatus, 'sesuai' | 'perlu_perbaikan'>;
  catatanAdmin?: string;
  actor: AppUser;
}): Promise<void> {
  const { record, status, catatanAdmin, actor } = params;
  if (actor.role !== 'admin') {
    throw new Error('Hanya Admin yang dapat meninjau laporan kebersihan.');
  }

  const cleanNote = (catatanAdmin ?? '').trim();
  if (cleanNote.length > 300) {
    throw new Error('Catatan admin maksimal 300 karakter.');
  }

  try {
    const updatePayload: Record<string, unknown> = {
      statusTinjauan: status,
      ditinjauOleh: actor.nama,
      ditinjauOlehId: actor.uid,
      ditinjauAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanNote) {
      updatePayload.catatanAdmin = cleanNote;
    } else if (record.catatanAdmin) {
      updatePayload.catatanAdmin = deleteField();
    }

    await updateDoc(doc(db, 'cleanlinessAttendances', record.id), updatePayload);

    const areaLabel = getCleanlinessAreaLabel(record.area, record.areaLainnya);
    await writeAuditLog({
      aksi: 'Tinjau Kebersihan Area',
      oleh: actor.nama,
      olehId: actor.uid,
      branchId: record.branchId,
      detail: `Menandai kebersihan ${areaLabel} (${record.kasirNama}, ${record.tanggalWib}) sebagai ${
        status === 'sesuai' ? 'Sesuai Standar' : 'Perlu Perbaikan'
      }${cleanNote ? ` - Catatan: ${cleanNote}` : ''}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cleanlinessAttendances/${record.id}`);
  }
}




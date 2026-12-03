export interface OperationalResetCounts {
  branches: number;
  kasirUsers: number;
  transactions: number;
  counters: number;
  stocks: number;
  expenses: number;
  attendances: number;
  cleanlinessAttendances: number;
  images: number;
  auditLogs: number;
}

export const EMPTY_OPERATIONAL_RESET_COUNTS: OperationalResetCounts = {
  branches: 0,
  kasirUsers: 0,
  transactions: 0,
  counters: 0,
  stocks: 0,
  expenses: 0,
  attendances: 0,
  cleanlinessAttendances: 0,
  images: 0,
  auditLogs: 0,
};

export const RESET_CONFIRMATION_KEYWORD = 'HAPUS DATA';

export const PRESERVED_DATA_ITEMS = [
  'Akun Admin',
  'Daftar Menu',
  'Bahan Baku & Resep (HPP)',
  'Pengaturan Brand',
] as const;

export const DELETED_DATA_ITEMS = [
  'Data Cabang',
  'Akun Kasir / Non-Admin',
  'Riwayat Transaksi & Counter',
  'Pengeluaran & Foto Nota',
  'Absensi & Ijin Kasir',
  'Absensi Kebersihan Area',
  'Stok Cabang',
  'Log Aktivitas',
] as const;

/**
 * Keeps every admin account intact and protects the signed-in actor.
 * Only non-admin user profiles (such as kasir accounts) are removed.
 */
export function shouldDeleteUserOnOperationalReset(
  user: { uid: string; role: string },
  actorUid: string
): boolean {
  if (!user.uid || user.uid === actorUid) return false;
  return user.role !== 'admin';
}

export function isOperationalResetConfirmationValid(input: string): boolean {
  return input.trim().toUpperCase() === RESET_CONFIRMATION_KEYWORD;
}

export function getTotalOperationalResetCount(counts: OperationalResetCounts): number {
  return (
    counts.branches +
    counts.kasirUsers +
    counts.transactions +
    counts.counters +
    counts.stocks +
    counts.expenses +
    counts.attendances +
    counts.cleanlinessAttendances +
    counts.images +
    counts.auditLogs
  );
}

export function formatOperationalResetSummary(counts: OperationalResetCounts): string {
  const total = getTotalOperationalResetCount(counts);
  if (total === 0) {
    return 'Database sudah bersih. Akun admin, daftar menu, dan pengaturan brand tetap dipertahankan.';
  }

  const parts: string[] = [];
  if (counts.branches > 0) parts.push(`${counts.branches} cabang`);
  if (counts.kasirUsers > 0) parts.push(`${counts.kasirUsers} kasir`);
  if (counts.transactions > 0) parts.push(`${counts.transactions} transaksi`);
  if (counts.expenses > 0) parts.push(`${counts.expenses} pengeluaran`);
  if (counts.attendances > 0) parts.push(`${counts.attendances} absensi`);
  if (counts.cleanlinessAttendances > 0) {
    parts.push(`${counts.cleanlinessAttendances} absensi kebersihan`);
  }
  if (counts.stocks > 0) parts.push(`${counts.stocks} stok`);
  if (counts.images > 0) parts.push(`${counts.images} foto`);
  if (counts.counters > 0) parts.push(`${counts.counters} counter`);
  if (counts.auditLogs > 0) parts.push(`${counts.auditLogs} log aktivitas`);

  return `Berhasil menghapus ${total} data (${parts.join(', ')}). Akun admin, daftar menu, dan pengaturan brand tetap dipertahankan.`;
}

export function chunkArray<T>(items: readonly T[], chunkSize = 400): T[][] {
  if (chunkSize <= 0) {
    throw new Error('chunkSize must be positive');
  }
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    result.push(items.slice(i, i + chunkSize));
  }
  return result;
}

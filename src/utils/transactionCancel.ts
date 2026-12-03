import type { AppUser, Transaction, TransactionStatus } from '../types/index';

export const MAX_CANCEL_REASON_LENGTH = 300;

export type TransactionStatusFilter = 'ALL' | TransactionStatus;

export interface CancelValidationResult {
  valid: boolean;
  cleanReason: string;
  error?: string;
}

export interface CancelPermissionResult {
  allowed: boolean;
  error?: string;
}

export function validateCancelReason(reason: string): CancelValidationResult {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    return {
      valid: false,
      cleanReason: '',
      error: 'Alasan pembatalan wajib diisi.',
    };
  }
  if (cleanReason.length > MAX_CANCEL_REASON_LENGTH) {
    return {
      valid: false,
      cleanReason,
      error: `Alasan pembatalan maksimal ${MAX_CANCEL_REASON_LENGTH} karakter.`,
    };
  }
  return { valid: true, cleanReason };
}

export function canActorCancelTransaction(
  tx: Pick<Transaction, 'status' | 'branchId'>,
  actor: Pick<AppUser, 'role' | 'status' | 'branchId'>
): CancelPermissionResult {
  if (actor.status !== 'aktif') {
    return {
      allowed: false,
      error: 'Akun pengguna tidak aktif.',
    };
  }
  if (tx.status !== 'selesai') {
    return {
      allowed: false,
      error: 'Transaksi ini sudah dibatalkan sebelumnya.',
    };
  }
  if (actor.role === 'admin') {
    return { allowed: true };
  }
  if (actor.role === 'kasir') {
    if (!actor.branchId || actor.branchId !== tx.branchId) {
      return {
        allowed: false,
        error: 'Kasir hanya dapat membatalkan transaksi pada cabangnya sendiri.',
      };
    }
    return { allowed: true };
  }
  return {
    allowed: false,
    error: 'Peran pengguna tidak diizinkan membatalkan transaksi.',
  };
}

export function summarizeTransactionCounts(transactions: ReadonlyArray<Pick<Transaction, 'status'>>): {
  completedCount: number;
  cancelledCount: number;
  totalCount: number;
} {
  let completedCount = 0;
  let cancelledCount = 0;
  for (const tx of transactions) {
    if (tx.status === 'selesai') {
      completedCount += 1;
    } else if (tx.status === 'dibatalkan') {
      cancelledCount += 1;
    }
  }
  return {
    completedCount,
    cancelledCount,
    totalCount: completedCount + cancelledCount,
  };
}

export function filterTransactionsByStatus<T extends Pick<Transaction, 'status'>>(
  transactions: ReadonlyArray<T>,
  statusFilter: TransactionStatusFilter
): T[] {
  if (statusFilter === 'ALL') return [...transactions];
  return transactions.filter((tx) => tx.status === statusFilter);
}

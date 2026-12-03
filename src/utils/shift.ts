import type { ShiftId, Transaction } from '../types/index';
import { toDate } from './format';

export interface ShiftOption {
  id: ShiftId;
  label: string;
  shortLabel: string;
  timeRange: string;
}

export const SHIFT_OPTIONS: ShiftOption[] = [
  {
    id: 'shift1',
    label: 'Shift 1 (Pagi - Sore)',
    shortLabel: 'Shift 1',
    timeRange: 'Pagi - Sore',
  },
  {
    id: 'shift2',
    label: 'Shift 2 (Sore - Pagi)',
    shortLabel: 'Shift 2',
    timeRange: 'Sore - Pagi',
  },
];

const SHIFT_STORAGE_PREFIX = 'herochicken_kasir_shift_v1_';

export function isValidShiftId(value: unknown): value is ShiftId {
  return value === 'shift1' || value === 'shift2';
}

export function getShiftOption(shift?: ShiftId): ShiftOption {
  return shift === 'shift2' ? SHIFT_OPTIONS[1] : SHIFT_OPTIONS[0];
}

export function getShiftLabel(shift?: ShiftId): string {
  if (!shift) return '-';
  return getShiftOption(shift).label;
}

export function getShiftShortLabel(shift?: ShiftId): string {
  if (!shift) return '-';
  return getShiftOption(shift).shortLabel;
}

/**
 * Computes the WIB (UTC+7) hour [0..23] and defaults Shift 1 for 06:00-16:59 WIB
 * and Shift 2 for 17:00-05:59 WIB.
 */
export function getDefaultShiftForDate(date: Date = new Date()): ShiftId {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const hour = wib.getUTCHours();
  return hour >= 6 && hour < 17 ? 'shift1' : 'shift2';
}

export function saveKasirShiftPreference(uid: string, shift: ShiftId): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${SHIFT_STORAGE_PREFIX}${uid}`, shift);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadKasirShiftPreference(uid: string, fallbackDate: Date = new Date()): ShiftId {
  if (typeof window !== 'undefined' && uid) {
    try {
      const saved = window.localStorage.getItem(`${SHIFT_STORAGE_PREFIX}${uid}`);
      if (isValidShiftId(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return getDefaultShiftForDate(fallbackDate);
}

export function clearAllKasirShiftPreferences(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(SHIFT_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Resolves the shift of a transaction: prefers explicit tx.shift, falling back to
 * WIB timestamp hour inference for legacy transactions created before shift tracking.
 */
export function resolveTransactionShift(tx: Pick<Transaction, 'shift' | 'createdAt'>): ShiftId {
  if (isValidShiftId(tx.shift)) {
    return tx.shift;
  }
  const dt = toDate(tx.createdAt);
  if (dt) {
    return getDefaultShiftForDate(dt);
  }
  return 'shift1';
}

export interface ShiftOmzetRow {
  shift: ShiftId;
  label: string;
  shortLabel: string;
  timeRange: string;
  omzet: number;
  count: number;
  percentage: number;
}

export interface ShiftOmzetSummary {
  shift1: ShiftOmzetRow;
  shift2: ShiftOmzetRow;
  totalOmzet: number;
  totalCount: number;
}

export function computeShiftOmzetSummary(transactions: Transaction[]): ShiftOmzetSummary {
  let shift1Omzet = 0;
  let shift1Count = 0;
  let shift2Omzet = 0;
  let shift2Count = 0;

  for (const tx of transactions) {
    if (tx.status !== 'selesai') continue;
    const shift = resolveTransactionShift(tx);
    if (shift === 'shift2') {
      shift2Omzet += tx.total;
      shift2Count += 1;
    } else {
      shift1Omzet += tx.total;
      shift1Count += 1;
    }
  }

  const totalOmzet = shift1Omzet + shift2Omzet;
  const totalCount = shift1Count + shift2Count;

  const pct = (part: number): number =>
    totalOmzet > 0 ? Math.round((part / totalOmzet) * 1000) / 10 : 0;

  return {
    shift1: {
      shift: 'shift1',
      label: SHIFT_OPTIONS[0].label,
      shortLabel: SHIFT_OPTIONS[0].shortLabel,
      timeRange: SHIFT_OPTIONS[0].timeRange,
      omzet: shift1Omzet,
      count: shift1Count,
      percentage: pct(shift1Omzet),
    },
    shift2: {
      shift: 'shift2',
      label: SHIFT_OPTIONS[1].label,
      shortLabel: SHIFT_OPTIONS[1].shortLabel,
      timeRange: SHIFT_OPTIONS[1].timeRange,
      omzet: shift2Omzet,
      count: shift2Count,
      percentage: pct(shift2Omzet),
    },
    totalOmzet,
    totalCount,
  };
}

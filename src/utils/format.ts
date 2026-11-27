export const WIB_TIMEZONE = 'Asia/Jakarta';

export function formatAngka(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe < 0) {
    return `-Rp ${formatAngka(Math.abs(safe))}`;
  }
  return `Rp ${formatAngka(safe)}`;
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10);
}

export function toDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) {
    return Number.isNaN(ts.getTime()) ? null : ts;
  }
  if (typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof obj.seconds === 'number') {
      const ms = obj.seconds * 1000 + Math.floor((obj.nanoseconds ?? 0) / 1_000_000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

function getWIBParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return {
    year: map.year ?? '1970',
    month: map.month ?? '01',
    day: map.day ?? '01',
    hour: map.hour === '24' ? '00' : (map.hour ?? '00'),
    minute: map.minute ?? '00',
    second: map.second ?? '00',
  };
}

export function formatDateWIB(ts: unknown): string {
  const d = toDate(ts);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatTimeWIB(ts: unknown): string {
  const d = toDate(ts);
  if (!d) return '-';
  const parts = getWIBParts(d);
  return `${parts.hour}:${parts.minute} WIB`;
}

export function formatDateTimeWIB(ts: unknown): string {
  const d = toDate(ts);
  if (!d) return '-';
  return `${formatDateWIB(d)}, ${formatTimeWIB(d)}`;
}

export function formatLiveClockWIB(date: Date = new Date()): {
  tanggal: string;
  waktu: string;
} {
  const parts = getWIBParts(date);
  const tanggal = new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return {
    tanggal,
    waktu: `${parts.hour}:${parts.minute}:${parts.second} WIB`,
  };
}

export function getWIBDateKey(date: Date = new Date()): string {
  const p = getWIBParts(date);
  return `${p.year}${p.month}${p.day}`;
}

export function getWIBISODate(date: Date = new Date()): string {
  const p = getWIBParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function getLastNDaysWIB(
  days: number,
  referenceDate: Date = new Date()
): { isoDate: string; label: string }[] {
  const result: { isoDate: string; label: string }[] = [];
  const todayIso = getWIBISODate(referenceDate);
  // Anchor at noon WIB on todayIso to avoid DST/midnight edge shifts
  const [y, m, d] = todayIso.split('-').map(Number);
  const anchorUtc = Date.UTC(y, m - 1, d, 5, 0, 0); // 12:00 WIB = 05:00 UTC

  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(anchorUtc - i * 86_400_000);
    const isoDate = getWIBISODate(dt);
    const label = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      day: '2-digit',
      month: 'short',
    }).format(dt);
    result.push({ isoDate, label });
  }
  return result;
}

export function getWIBMonthStartISO(referenceDate: Date = new Date()): string {
  const p = getWIBParts(referenceDate);
  return `${p.year}-${p.month}-01`;
}

export function getWIBYearStartISO(referenceDate: Date = new Date()): string {
  const p = getWIBParts(referenceDate);
  return `${p.year}-01-01`;
}

export function wibIsoDateToDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    const fallback = getWIBISODate(new Date());
    const [y, m, d] = fallback.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  }
  const [, y, m, d] = match;
  // Anchor at 12:00 WIB (05:00 UTC) so date always resolves to this exact WIB calendar day
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 5, 0, 0));
}

export function getWIBDaysInRange(
  startIso: string,
  endIso: string,
  maxDays = 90
): { isoDate: string; label: string }[] {
  if (!startIso || !endIso || startIso > endIso) return [];
  const start = wibIsoDateToDate(startIso);
  const end = wibIsoDateToDate(endIso);
  const result: { isoDate: string; label: string }[] = [];
  for (let t = start.getTime(); t <= end.getTime() && result.length < maxDays; t += 86_400_000) {
    const dt = new Date(t);
    const isoDate = getWIBISODate(dt);
    const label = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      day: '2-digit',
      month: 'short',
    }).format(dt);
    result.push({ isoDate, label });
  }
  return result;
}

export function getWIBMonthsInRange(
  startIso: string,
  endIso: string,
  maxMonths = 36
): { monthKey: string; label: string }[] {
  if (!startIso || !endIso || startIso > endIso) return [];
  const startMatch = /^(\d{4})-(\d{2})/.exec(startIso.trim());
  const endMatch = /^(\d{4})-(\d{2})/.exec(endIso.trim());
  if (!startMatch || !endMatch) return [];

  let year = Number(startMatch[1]);
  let month = Number(startMatch[2]);
  const endYear = Number(endMatch[1]);
  const endMonth = Number(endMatch[2]);

  const result: { monthKey: string; label: string }[] = [];
  while ((year < endYear || (year === endYear && month <= endMonth)) && result.length < maxMonths) {
    const monthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(year, month - 1, 15, 5, 0, 0));
    const label = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      month: 'short',
      year: '2-digit',
    }).format(dt);
    result.push({ monthKey, label });

    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

export function isTimestampInWIBDateRange(
  ts: unknown,
  startIso: string,
  endIso: string
): boolean {
  const d = toDate(ts);
  if (!d) return false;
  const iso = getWIBISODate(d);
  if (startIso && iso < startIso) return false;
  if (endIso && iso > endIso) return false;
  return true;
}

export type DatePreset = 'today' | '7days' | 'month' | 'custom';

export function getWIBDatePresetRange(
  preset: Exclude<DatePreset, 'custom'>,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string } {
  const today = getWIBISODate(referenceDate);
  if (preset === 'today') {
    return { startDate: today, endDate: today };
  }
  if (preset === '7days') {
    return {
      startDate: getLastNDaysWIB(7, referenceDate)[0]?.isoDate ?? today,
      endDate: today,
    };
  }
  return {
    startDate: getWIBMonthStartISO(referenceDate),
    endDate: today,
  };
}

export type DashboardFilterPreset = 'day' | 'week' | 'month' | 'year' | 'custom';

export function getWIBDashboardPresetRange(
  preset: Exclude<DashboardFilterPreset, 'custom'>,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string } {
  const today = getWIBISODate(referenceDate);
  if (preset === 'day') {
    return { startDate: today, endDate: today };
  }
  if (preset === 'week') {
    return {
      startDate: getLastNDaysWIB(7, referenceDate)[0]?.isoDate ?? today,
      endDate: today,
    };
  }
  if (preset === 'month') {
    return {
      startDate: getWIBMonthStartISO(referenceDate),
      endDate: today,
    };
  }
  return {
    startDate: getWIBYearStartISO(referenceDate),
    endDate: today,
  };
}

export function formatTransactionNumber(
  branchKode: string,
  wibDateKey: string,
  sequence: number
): string {
  const cleanCode = sanitizeBranchCode(branchKode) || 'HCB';
  const seqStr = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `HC-${cleanCode}-${wibDateKey}-${seqStr}`;
}

export function sanitizeBranchCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
}

import {
  formatDateWIB,
  wibIsoDateToDate,
  type DashboardFilterPreset,
  type DatePreset,
} from './format';

export function getDatePresetLabel(preset: DatePreset): string {
  if (preset === 'today') return 'Hari Ini';
  if (preset === '7days') return '7 Hari';
  if (preset === 'month') return 'Bulan Ini';
  return 'Range Tanggal';
}

export function getDashboardPresetLabel(preset: DashboardFilterPreset): string {
  if (preset === 'day') return 'Hari Ini';
  if (preset === 'week') return '7 Hari Terakhir';
  if (preset === 'month') return 'Bulan Ini';
  if (preset === 'year') return 'Tahun Ini';
  return 'Range Tanggal';
}

export function formatFilterDateRangeSummary(startDate: string, endDate: string): string {
  const start = startDate.trim();
  const end = endDate.trim();
  if (!start && !end) return 'Semua Tanggal';
  if (start && end && start === end) {
    return formatDateWIB(wibIsoDateToDate(start));
  }
  if (start && end) {
    return `${formatDateWIB(wibIsoDateToDate(start))} – ${formatDateWIB(wibIsoDateToDate(end))}`;
  }
  if (start) {
    return `Mulai ${formatDateWIB(wibIsoDateToDate(start))}`;
  }
  return `Sampai ${formatDateWIB(wibIsoDateToDate(end))}`;
}

export function buildFilterSummaryText(
  parts: Array<string | null | undefined | false>
): string {
  return parts
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
    .join(' · ');
}

export function countActiveFilters(checks: boolean[]): number {
  let count = 0;
  for (const active of checks) {
    if (active) count += 1;
  }
  return count;
}

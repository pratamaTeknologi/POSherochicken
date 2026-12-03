import type {
  AppUser,
  CleanlinessArea,
  CleanlinessAttendanceRecord,
  CleanlinessReviewStatus,
} from '../types/index';
import { getWIBISODate, toDate } from './format';

export const CLEANLINESS_AREA_OPTIONS: Array<{
  id: CleanlinessArea;
  label: string;
  description: string;
}> = [
  {
    id: 'dapur',
    label: 'Dapur',
    description: 'Kompor, penggorengan, meja persiapan, & peralatan masak.',
  },
  {
    id: 'kasir',
    label: 'Kasir',
    description: 'Meja kasir, mesin POS/EDC, laci uang, & area antrean.',
  },
  {
    id: 'meja_makan',
    label: 'Meja Makan',
    description: 'Meja pelanggan, kursi, lantai makan, & tempat sampah.',
  },
  {
    id: 'toilet',
    label: 'Toilet',
    description: 'Kloset, wastafel, cermin, lantai, & ketersediaan sabun.',
  },
  {
    id: 'lainnya',
    label: 'Lainnya',
    description: 'Teras, gudang, halaman parkir, atau area tambahan lainnya.',
  },
];

export const CLEANLINESS_FIXED_AREAS: readonly CleanlinessArea[] = [
  'dapur',
  'kasir',
  'meja_makan',
  'toilet',
  'lainnya',
];

export function getCleanlinessAreaLabel(
  area: CleanlinessArea,
  areaLainnya?: string
): string {
  switch (area) {
    case 'dapur':
      return 'Dapur';
    case 'kasir':
      return 'Kasir';
    case 'meja_makan':
      return 'Meja Makan';
    case 'toilet':
      return 'Toilet';
    case 'lainnya': {
      const custom = (areaLainnya ?? '').trim();
      return custom ? `Lainnya (${custom})` : 'Lainnya';
    }
  }
}

export function getCleanlinessReviewStatusLabel(
  status: CleanlinessReviewStatus
): string {
  if (status === 'tercatat') return 'Tercatat';
  if (status === 'sesuai') return 'Sesuai Standar';
  return 'Perlu Perbaikan';
}

export function isCleanlinessInWIBDateRange(
  record: Pick<CleanlinessAttendanceRecord, 'tanggalWib'>,
  startIso: string,
  endIso: string
): boolean {
  if (!record.tanggalWib) return false;
  if (startIso && record.tanggalWib < startIso) return false;
  if (endIso && record.tanggalWib > endIso) return false;
  return true;
}

export interface DailyAreaChecklistItem {
  area: CleanlinessArea;
  label: string;
  description: string;
  countToday: number;
  checkedToday: boolean;
  latestRecord: CleanlinessAttendanceRecord | null;
}

export function computeDailyAreaChecklist(
  records: CleanlinessAttendanceRecord[],
  branchId: string,
  todayIso: string = getWIBISODate(new Date())
): DailyAreaChecklistItem[] {
  const branchTodayRecords = sortCleanlinessRecordsDesc(
    records.filter((r) => r.branchId === branchId && r.tanggalWib === todayIso)
  );

  return CLEANLINESS_AREA_OPTIONS.map((opt) => {
    const matching = branchTodayRecords.filter((r) => r.area === opt.id);
    return {
      area: opt.id,
      label: opt.label,
      description: opt.description,
      countToday: matching.length,
      checkedToday: matching.length > 0,
      latestRecord: matching[0] ?? null,
    };
  });
}

export interface CleanlinessSummaryStats {
  totalReports: number;
  tercatatCount: number;
  sesuaiCount: number;
  perluPerbaikanCount: number;
  withPhotoCount: number;
  withoutPhotoCount: number;
}

export function computeCleanlinessSummary(
  records: CleanlinessAttendanceRecord[]
): CleanlinessSummaryStats {
  let tercatatCount = 0;
  let sesuaiCount = 0;
  let perluPerbaikanCount = 0;
  let withPhotoCount = 0;
  let withoutPhotoCount = 0;

  for (const rec of records) {
    if (rec.statusTinjauan === 'tercatat') tercatatCount += 1;
    else if (rec.statusTinjauan === 'sesuai') sesuaiCount += 1;
    else if (rec.statusTinjauan === 'perlu_perbaikan') perluPerbaikanCount += 1;

    if (rec.fotoId) withPhotoCount += 1;
    else withoutPhotoCount += 1;
  }

  return {
    totalReports: records.length,
    tercatatCount,
    sesuaiCount,
    perluPerbaikanCount,
    withPhotoCount,
    withoutPhotoCount,
  };
}

export interface CleanlinessAreaBranchSummaryRow {
  branchId: string;
  branchNama: string;
  area: CleanlinessArea;
  areaLabel: string;
  totalReports: number;
  tercatatCount: number;
  sesuaiCount: number;
  perluPerbaikanCount: number;
  withPhotoCount: number;
}

export function computeCleanlinessAreaSummary(
  records: CleanlinessAttendanceRecord[]
): CleanlinessAreaBranchSummaryRow[] {
  const map = new Map<string, CleanlinessAreaBranchSummaryRow>();

  for (const rec of records) {
    const key = `${rec.branchId}__${rec.area}`;
    let row = map.get(key);
    if (!row) {
      row = {
        branchId: rec.branchId,
        branchNama: rec.branchNama || rec.branchId,
        area: rec.area,
        areaLabel: getCleanlinessAreaLabel(rec.area),
        totalReports: 0,
        tercatatCount: 0,
        sesuaiCount: 0,
        perluPerbaikanCount: 0,
        withPhotoCount: 0,
      };
      map.set(key, row);
    }

    row.totalReports += 1;
    if (rec.statusTinjauan === 'tercatat') row.tercatatCount += 1;
    else if (rec.statusTinjauan === 'sesuai') row.sesuaiCount += 1;
    else if (rec.statusTinjauan === 'perlu_perbaikan') row.perluPerbaikanCount += 1;

    if (rec.fotoId) row.withPhotoCount += 1;
  }

  return Array.from(map.values()).sort((a, b) => {
    const branchCmp = a.branchNama.localeCompare(b.branchNama, 'id');
    if (branchCmp !== 0) return branchCmp;
    return CLEANLINESS_FIXED_AREAS.indexOf(a.area) - CLEANLINESS_FIXED_AREAS.indexOf(b.area);
  });
}

export interface CleanlinessKasirOption {
  id: string;
  nama: string;
  branchId: string;
  status?: 'aktif' | 'nonaktif';
}

export function buildCleanlinessKasirOptions(
  records: CleanlinessAttendanceRecord[],
  users: AppUser[] = [],
  branchFilter = 'ALL'
): CleanlinessKasirOption[] {
  const map = new Map<string, CleanlinessKasirOption>();

  for (const user of users) {
    if (user.role !== 'kasir') continue;
    if (branchFilter !== 'ALL' && user.branchId !== branchFilter) continue;
    map.set(user.uid, {
      id: user.uid,
      nama: user.nama,
      branchId: user.branchId,
      status: user.status,
    });
  }

  for (const rec of records) {
    if (!rec.kasirId) continue;
    if (branchFilter !== 'ALL' && rec.branchId !== branchFilter) continue;
    if (!map.has(rec.kasirId)) {
      map.set(rec.kasirId, {
        id: rec.kasirId,
        nama: rec.kasirNama || rec.kasirId,
        branchId: rec.branchId,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export interface CleanlinessFilterCriteria {
  branchFilter?: string;
  kasirFilter?: string;
  areaFilter?: 'ALL' | CleanlinessArea;
  statusFilter?: 'ALL' | CleanlinessReviewStatus;
  startDate?: string;
  endDate?: string;
}

export function filterCleanlinessRecords(
  records: CleanlinessAttendanceRecord[],
  criteria: CleanlinessFilterCriteria
): CleanlinessAttendanceRecord[] {
  const {
    branchFilter = 'ALL',
    kasirFilter = 'ALL',
    areaFilter = 'ALL',
    statusFilter = 'ALL',
    startDate = '',
    endDate = '',
  } = criteria;

  return records.filter((r) => {
    if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
    if (kasirFilter !== 'ALL' && r.kasirId !== kasirFilter) return false;
    if (areaFilter !== 'ALL' && r.area !== areaFilter) return false;
    if (statusFilter !== 'ALL' && r.statusTinjauan !== statusFilter) return false;
    return isCleanlinessInWIBDateRange(r, startDate, endDate);
  });
}

export function sortCleanlinessRecordsDesc(
  records: CleanlinessAttendanceRecord[]
): CleanlinessAttendanceRecord[] {
  return [...records].sort((a, b) => {
    if (b.tanggalWib !== a.tanggalWib) {
      return b.tanggalWib.localeCompare(a.tanggalWib);
    }
    const tA = toDate(a.createdAt)?.getTime() ?? 0;
    const tB = toDate(b.createdAt)?.getTime() ?? 0;
    return tB - tA;
  });
}

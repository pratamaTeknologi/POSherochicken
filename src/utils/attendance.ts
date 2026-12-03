import type {
  AppUser,
  AttendanceApprovalStatus,
  AttendanceRecord,
  AttendanceType,
} from '../types/index';
import { getWIBDateKey, getWIBISODate, toDate } from './format';

export const ATTENDANCE_TYPE_OPTIONS: Array<{
  id: AttendanceType;
  label: string;
  description: string;
}> = [
  {
    id: 'hadir',
    label: 'Hadir (Masuk / Pulang)',
    description: 'Catat jam masuk & pulang kerja dengan selfie kamera.',
  },
  {
    id: 'ijin_sakit',
    label: 'Ijin Sakit',
    description: 'Ajukan ijin sakit dengan foto bukti kamera dan keterangan.',
  },
  {
    id: 'ijin_lainnya',
    label: 'Ijin Lainnya',
    description: 'Ajukan ijin keperluan lainnya beserta foto bukti & alasan.',
  },
];

export function buildAttendanceDocId(
  kasirUid: string,
  referenceDate: Date = new Date()
): string {
  const cleanUid = kasirUid.trim();
  if (!cleanUid) {
    throw new Error('ID kasir wajib tersedia.');
  }
  return `absen_${cleanUid}_${getWIBDateKey(referenceDate)}`;
}

export function getAttendanceTypeLabel(tipe: AttendanceType): string {
  if (tipe === 'hadir') return 'Hadir';
  if (tipe === 'ijin_sakit') return 'Ijin Sakit';
  return 'Ijin Lainnya';
}

export function getAttendanceApprovalLabel(status: AttendanceApprovalStatus): string {
  if (status === 'otomatis') return 'Tercatat';
  if (status === 'menunggu') return 'Menunggu Persetujuan';
  if (status === 'disetujui') return 'Disetujui';
  return 'Ditolak';
}

export interface TodayAttendanceState {
  todayRecord: AttendanceRecord | null;
  canCheckInOrRequestLeave: boolean;
  canCheckOut: boolean;
  phaseLabel: string;
}

export function resolveTodayAttendanceState(
  records: AttendanceRecord[],
  kasirUid: string,
  todayIso: string = getWIBISODate(new Date())
): TodayAttendanceState {
  const todayRecord =
    records.find((r) => r.kasirId === kasirUid && r.tanggalWib === todayIso) ?? null;

  if (!todayRecord) {
    return {
      todayRecord: null,
      canCheckInOrRequestLeave: true,
      canCheckOut: false,
      phaseLabel: 'Belum Absen Hari Ini',
    };
  }

  if (todayRecord.tipe === 'hadir') {
    if (!todayRecord.jamPulang) {
      return {
        todayRecord,
        canCheckInOrRequestLeave: false,
        canCheckOut: true,
        phaseLabel: 'Sudah Absen Masuk (Menunggu Absen Pulang)',
      };
    }
    return {
      todayRecord,
      canCheckInOrRequestLeave: false,
      canCheckOut: false,
      phaseLabel: 'Absen Masuk & Pulang Selesai',
    };
  }

  const leaveLabel = getAttendanceTypeLabel(todayRecord.tipe);
  const approvalLabel = getAttendanceApprovalLabel(todayRecord.statusPersetujuan);
  return {
    todayRecord,
    canCheckInOrRequestLeave: false,
    canCheckOut: false,
    phaseLabel: `${leaveLabel} · ${approvalLabel}`,
  };
}

export function isAttendanceInWIBDateRange(
  record: Pick<AttendanceRecord, 'tanggalWib'>,
  startIso: string,
  endIso: string
): boolean {
  if (!record.tanggalWib) return false;
  if (startIso && record.tanggalWib < startIso) return false;
  if (endIso && record.tanggalWib > endIso) return false;
  return true;
}

export function formatAttendanceDuration(jamMasuk: unknown, jamPulang: unknown): string {
  const start = toDate(jamMasuk);
  const end = toDate(jamPulang);
  if (!start || !end) return '-';
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return '-';
  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}j ${minutes}m`;
}

export interface AttendanceSummaryStats {
  totalRecords: number;
  hadirCount: number;
  sudahPulangCount: number;
  belumPulangCount: number;
  menungguIjinCount: number;
  disetujuiIjinCount: number;
  ditolakIjinCount: number;
  ijinSakitCount: number;
  ijinLainnyaCount: number;
}

export function computeAttendanceSummary(records: AttendanceRecord[]): AttendanceSummaryStats {
  let hadirCount = 0;
  let sudahPulangCount = 0;
  let belumPulangCount = 0;
  let menungguIjinCount = 0;
  let disetujuiIjinCount = 0;
  let ditolakIjinCount = 0;
  let ijinSakitCount = 0;
  let ijinLainnyaCount = 0;

  for (const r of records) {
    if (r.tipe === 'hadir') {
      hadirCount += 1;
      if (r.jamPulang) {
        sudahPulangCount += 1;
      } else {
        belumPulangCount += 1;
      }
      continue;
    }

    if (r.tipe === 'ijin_sakit') {
      ijinSakitCount += 1;
    } else {
      ijinLainnyaCount += 1;
    }

    if (r.statusPersetujuan === 'menunggu') menungguIjinCount += 1;
    else if (r.statusPersetujuan === 'disetujui') disetujuiIjinCount += 1;
    else if (r.statusPersetujuan === 'ditolak') ditolakIjinCount += 1;
  }

  return {
    totalRecords: records.length,
    hadirCount,
    sudahPulangCount,
    belumPulangCount,
    menungguIjinCount,
    disetujuiIjinCount,
    ditolakIjinCount,
    ijinSakitCount,
    ijinLainnyaCount,
  };
}

export interface EmployeeAttendanceSummaryRow {
  kasirId: string;
  kasirNama: string;
  branchNama: string;
  hadirCount: number;
  pulangCount: number;
  ijinSakitCount: number;
  ijinLainnyaCount: number;
  menungguCount: number;
  disetujuiCount: number;
  ditolakCount: number;
}

export function computeEmployeeAttendanceSummary(
  records: AttendanceRecord[]
): EmployeeAttendanceSummaryRow[] {
  const map = new Map<string, EmployeeAttendanceSummaryRow>();

  for (const r of records) {
    let row = map.get(r.kasirId);
    if (!row) {
      row = {
        kasirId: r.kasirId,
        kasirNama: r.kasirNama,
        branchNama: r.branchNama || r.branchId,
        hadirCount: 0,
        pulangCount: 0,
        ijinSakitCount: 0,
        ijinLainnyaCount: 0,
        menungguCount: 0,
        disetujuiCount: 0,
        ditolakCount: 0,
      };
      map.set(r.kasirId, row);
    }

    if (r.tipe === 'hadir') {
      row.hadirCount += 1;
      if (r.jamPulang) row.pulangCount += 1;
    } else {
      if (r.tipe === 'ijin_sakit') row.ijinSakitCount += 1;
      else row.ijinLainnyaCount += 1;

      if (r.statusPersetujuan === 'menunggu') row.menungguCount += 1;
      else if (r.statusPersetujuan === 'disetujui') row.disetujuiCount += 1;
      else if (r.statusPersetujuan === 'ditolak') row.ditolakCount += 1;
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.kasirNama.localeCompare(b.kasirNama, 'id')
  );
}

export function sortAttendanceRecordsDesc(records: AttendanceRecord[]): AttendanceRecord[] {
  return [...records].sort((a, b) => {
    if (b.tanggalWib !== a.tanggalWib) {
      return b.tanggalWib.localeCompare(a.tanggalWib);
    }
    const tA = toDate(a.createdAt)?.getTime() ?? 0;
    const tB = toDate(b.createdAt)?.getTime() ?? 0;
    return tB - tA;
  });
}

export interface AttendanceKasirOption {
  id: string;
  nama: string;
  branchId: string;
  status?: 'aktif' | 'nonaktif';
}

export function buildAttendanceKasirOptions(
  records: AttendanceRecord[],
  users: AppUser[] = [],
  branchFilter = 'ALL'
): AttendanceKasirOption[] {
  const map = new Map<string, AttendanceKasirOption>();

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

export interface AttendanceFilterCriteria {
  branchFilter?: string;
  kasirFilter?: string;
  typeFilter?: 'ALL' | AttendanceType;
  statusFilter?: 'ALL' | AttendanceApprovalStatus;
  startDate?: string;
  endDate?: string;
}

export function filterAttendanceRecords(
  records: AttendanceRecord[],
  criteria: AttendanceFilterCriteria
): AttendanceRecord[] {
  const {
    branchFilter = 'ALL',
    kasirFilter = 'ALL',
    typeFilter = 'ALL',
    statusFilter = 'ALL',
    startDate = '',
    endDate = '',
  } = criteria;

  return records.filter((r) => {
    if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
    if (kasirFilter !== 'ALL' && r.kasirId !== kasirFilter) return false;
    if (typeFilter !== 'ALL' && r.tipe !== typeFilter) return false;
    if (statusFilter !== 'ALL' && r.statusPersetujuan !== statusFilter) return false;
    return isAttendanceInWIBDateRange(r, startDate, endDate);
  });
}

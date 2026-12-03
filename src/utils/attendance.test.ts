import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { AppUser, AttendanceRecord, Branch } from '../types/index';
import {
  buildAttendanceDocId,
  buildAttendanceKasirOptions,
  computeAttendanceSummary,
  computeEmployeeAttendanceSummary,
  filterAttendanceRecords,
  formatAttendanceDuration,
  getAttendanceApprovalLabel,
  getAttendanceTypeLabel,
  isAttendanceInWIBDateRange,
  resolveTodayAttendanceState,
  sortAttendanceRecordsDesc,
} from './attendance';
import {
  buildAttendanceEmployeeExcelRows,
  buildAttendanceExcelRows,
  createExcelWorkbook,
} from './excel';

test('buildAttendanceDocId builds deterministic WIB daily key per kasir', () => {
  // 2026-12-01 20:00 UTC -> 2026-12-02 03:00 WIB
  const dt = new Date('2026-12-01T20:00:00Z');
  assert.equal(buildAttendanceDocId('kasir123', dt), 'absen_kasir123_20261202');
});

test('resolveTodayAttendanceState transitions cleanly through empty, checked-in, checked-out, and leave', () => {
  const emptyState = resolveTodayAttendanceState([], 'k1', '2026-12-02');
  assert.equal(emptyState.canCheckInOrRequestLeave, true);
  assert.equal(emptyState.canCheckOut, false);
  assert.equal(emptyState.todayRecord, null);

  const checkedInRecord: AttendanceRecord = {
    id: 'absen_k1_20261202',
    branchId: 'b1',
    kasirId: 'k1',
    kasirNama: 'Rina',
    shift: 'shift1',
    tanggalWib: '2026-12-02',
    tipe: 'hadir',
    jamMasuk: new Date('2026-12-02T01:00:00Z'),
    fotoMasukId: 'img1',
    statusPersetujuan: 'otomatis',
    createdAt: new Date('2026-12-02T01:00:00Z'),
  };
  const checkedInState = resolveTodayAttendanceState([checkedInRecord], 'k1', '2026-12-02');
  assert.equal(checkedInState.canCheckInOrRequestLeave, false);
  assert.equal(checkedInState.canCheckOut, true);

  const checkedOutRecord: AttendanceRecord = {
    ...checkedInRecord,
    jamPulang: new Date('2026-12-02T09:30:00Z'),
    fotoPulangId: 'img2',
  };
  const checkedOutState = resolveTodayAttendanceState([checkedOutRecord], 'k1', '2026-12-02');
  assert.equal(checkedOutState.canCheckInOrRequestLeave, false);
  assert.equal(checkedOutState.canCheckOut, false);

  const leaveRecord: AttendanceRecord = {
    id: 'absen_k2_20261202',
    branchId: 'b1',
    kasirId: 'k2',
    kasirNama: 'Dedi',
    shift: 'shift2',
    tanggalWib: '2026-12-02',
    tipe: 'ijin_sakit',
    fotoIjinId: 'img3',
    alasanIjin: 'Demam tinggi',
    statusPersetujuan: 'menunggu',
    createdAt: new Date('2026-12-02T02:00:00Z'),
  };
  const leaveState = resolveTodayAttendanceState([leaveRecord], 'k2', '2026-12-02');
  assert.equal(leaveState.canCheckInOrRequestLeave, false);
  assert.equal(leaveState.canCheckOut, false);
  assert.match(leaveState.phaseLabel, /Ijin Sakit/);
  assert.match(leaveState.phaseLabel, /Menunggu Persetujuan/);
});

test('computeAttendanceSummary and computeEmployeeAttendanceSummary aggregate attendance & leave states', () => {
  const records: AttendanceRecord[] = [
    {
      id: 'absen_k1_20261202',
      branchId: 'b1',
      branchNama: 'Cabang Utara',
      kasirId: 'k1',
      kasirNama: 'Rina',
      shift: 'shift1',
      tanggalWib: '2026-12-02',
      tipe: 'hadir',
      jamMasuk: new Date('2026-12-02T01:00:00Z'),
      jamPulang: new Date('2026-12-02T09:15:00Z'),
      fotoMasukId: 'img1',
      fotoPulangId: 'img2',
      statusPersetujuan: 'otomatis',
      createdAt: new Date('2026-12-02T01:00:00Z'),
    },
    {
      id: 'absen_k2_20261202',
      branchId: 'b1',
      branchNama: 'Cabang Utara',
      kasirId: 'k2',
      kasirNama: 'Dedi',
      shift: 'shift2',
      tanggalWib: '2026-12-02',
      tipe: 'ijin_sakit',
      fotoIjinId: 'img3',
      alasanIjin: 'Flu',
      statusPersetujuan: 'menunggu',
      createdAt: new Date('2026-12-02T02:00:00Z'),
    },
    {
      id: 'absen_k2_20261201',
      branchId: 'b1',
      branchNama: 'Cabang Utara',
      kasirId: 'k2',
      kasirNama: 'Dedi',
      shift: 'shift1',
      tanggalWib: '2026-12-01',
      tipe: 'ijin_lainnya',
      fotoIjinId: 'img4',
      alasanIjin: 'Urusan keluarga',
      statusPersetujuan: 'disetujui',
      ditinjauOleh: 'Admin Hero',
      createdAt: new Date('2026-12-01T02:00:00Z'),
    },
  ];

  const stats = computeAttendanceSummary(records);
  assert.equal(stats.totalRecords, 3);
  assert.equal(stats.hadirCount, 1);
  assert.equal(stats.sudahPulangCount, 1);
  assert.equal(stats.belumPulangCount, 0);
  assert.equal(stats.ijinSakitCount, 1);
  assert.equal(stats.ijinLainnyaCount, 1);
  assert.equal(stats.menungguIjinCount, 1);
  assert.equal(stats.disetujuiIjinCount, 1);
  assert.equal(stats.ditolakIjinCount, 0);

  const byEmployee = computeEmployeeAttendanceSummary(records);
  assert.equal(byEmployee.length, 2);
  assert.equal(byEmployee[0].kasirNama, 'Dedi');
  assert.equal(byEmployee[0].ijinSakitCount, 1);
  assert.equal(byEmployee[0].ijinLainnyaCount, 1);
  assert.equal(byEmployee[1].kasirNama, 'Rina');
  assert.equal(byEmployee[1].hadirCount, 1);
  assert.equal(byEmployee[1].pulangCount, 1);

  assert.equal(
    formatAttendanceDuration(records[0].jamMasuk, records[0].jamPulang),
    '8j 15m'
  );
  assert.equal(isAttendanceInWIBDateRange(records[2], '2026-12-02', '2026-12-02'), false);
  assert.equal(isAttendanceInWIBDateRange(records[0], '2026-12-02', '2026-12-02'), true);
  assert.equal(getAttendanceTypeLabel('ijin_lainnya'), 'Ijin Lainnya');
  assert.equal(getAttendanceApprovalLabel('disetujui'), 'Disetujui');

  const sorted = sortAttendanceRecordsDesc([records[2], records[0]]);
  assert.equal(sorted[0].tanggalWib, '2026-12-02');
});

test('buildAttendanceExcelRows and buildAttendanceEmployeeExcelRows generate valid xlsx workbook', () => {
  const branches: Branch[] = [
    { id: 'b1', nama: 'Cabang Pusat', kode: 'PST', alamat: 'Jl. Merdeka 1', status: 'aktif' },
  ];
  const records: AttendanceRecord[] = [
    {
      id: 'absen_k1_20261202',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Rina',
      shift: 'shift1',
      tanggalWib: '2026-12-02',
      tipe: 'hadir',
      jamMasuk: new Date('2026-12-02T01:00:00Z'),
      jamPulang: new Date('2026-12-02T09:00:00Z'),
      fotoMasukId: 'img1',
      fotoPulangId: 'img2',
      statusPersetujuan: 'otomatis',
      createdAt: new Date('2026-12-02T01:00:00Z'),
    },
  ];

  const detailRows = buildAttendanceExcelRows(records, branches);
  const empRows = buildAttendanceEmployeeExcelRows(records);
  const wb = createExcelWorkbook([
    { name: 'Detail Absensi', rows: detailRows },
    { name: 'Ringkasan Karyawan', rows: empRows },
  ]);
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const parsed = XLSX.read(buf, { type: 'buffer' });
  assert.deepEqual(parsed.SheetNames, ['Detail Absensi', 'Ringkasan Karyawan']);
  const firstSheet = XLSX.utils.sheet_to_json<Array<string | number>>(parsed.Sheets['Detail Absensi'], { header: 1 });
  assert.equal(firstSheet[1][1], 'Cabang Pusat');
  assert.equal(firstSheet[1][2], 'Rina');
  assert.equal(firstSheet[1][7], '8j 0m');
});

test('buildAttendanceKasirOptions merges active kasir users with historical attendance and filterAttendanceRecords filters by kasirId', () => {
  const users: AppUser[] = [
    { uid: 'admin1', nama: 'Bos Admin', role: 'admin', branchId: '', status: 'aktif' },
    { uid: 'k1', nama: 'Budi', role: 'kasir', branchId: 'b1', status: 'aktif' },
    { uid: 'k2', nama: 'Ani', role: 'kasir', branchId: 'b2', status: 'aktif' },
  ];
  const records: AttendanceRecord[] = [
    {
      id: 'absen_k1_20261202',
      branchId: 'b1',
      kasirId: 'k1',
      kasirNama: 'Budi',
      shift: 'shift1',
      tanggalWib: '2026-12-02',
      tipe: 'hadir',
      statusPersetujuan: 'otomatis',
      createdAt: new Date('2026-12-02T01:00:00Z'),
    },
    {
      id: 'absen_k3_20261202',
      branchId: 'b1',
      kasirId: 'k3',
      kasirNama: 'Citra (Ex)',
      shift: 'shift2',
      tanggalWib: '2026-12-02',
      tipe: 'ijin_sakit',
      alasanIjin: 'Sakit',
      statusPersetujuan: 'menunggu',
      createdAt: new Date('2026-12-02T02:00:00Z'),
    },
  ];

  const allOptions = buildAttendanceKasirOptions(records, users, 'ALL');
  assert.deepEqual(
    allOptions.map((o) => o.nama),
    ['Ani', 'Budi', 'Citra (Ex)']
  );

  const branch1Options = buildAttendanceKasirOptions(records, users, 'b1');
  assert.deepEqual(
    branch1Options.map((o) => o.id),
    ['k1', 'k3']
  );

  const filtered = filterAttendanceRecords(records, {
    branchFilter: 'b1',
    kasirFilter: 'k3',
    startDate: '2026-12-01',
    endDate: '2026-12-02',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].kasirNama, 'Citra (Ex)');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppUser, CleanlinessAttendanceRecord } from '../types/index';
import {
  buildCleanlinessKasirOptions,
  CLEANLINESS_AREA_OPTIONS,
  computeCleanlinessAreaSummary,
  computeCleanlinessSummary,
  computeDailyAreaChecklist,
  filterCleanlinessRecords,
  getCleanlinessAreaLabel,
  getCleanlinessReviewStatusLabel,
  sortCleanlinessRecordsDesc,
} from './cleanliness';

function makeRecord(
  overrides: Partial<CleanlinessAttendanceRecord>
): CleanlinessAttendanceRecord {
  return {
    id: 'clean_1',
    branchId: 'b-jkt',
    branchNama: 'Hero Chicken Jakarta',
    kasirId: 'k-1',
    kasirNama: 'Rina',
    shift: 'shift1',
    tanggalWib: '2026-12-03',
    area: 'dapur',
    statusTinjauan: 'tercatat',
    createdAt: new Date('2026-12-03T02:00:00Z'),
    ...overrides,
  };
}

test('CLEANLINESS_AREA_OPTIONS covers the 5 fixed areas and labels format properly', () => {
  assert.deepEqual(
    CLEANLINESS_AREA_OPTIONS.map((o) => o.id),
    ['dapur', 'kasir', 'meja_makan', 'toilet', 'lainnya']
  );
  assert.equal(getCleanlinessAreaLabel('dapur'), 'Dapur');
  assert.equal(getCleanlinessAreaLabel('kasir'), 'Kasir');
  assert.equal(getCleanlinessAreaLabel('meja_makan'), 'Meja Makan');
  assert.equal(getCleanlinessAreaLabel('toilet'), 'Toilet');
  assert.equal(getCleanlinessAreaLabel('lainnya'), 'Lainnya');
  assert.equal(getCleanlinessAreaLabel('lainnya', '  Teras Depan '), 'Lainnya (Teras Depan)');

  assert.equal(getCleanlinessReviewStatusLabel('tercatat'), 'Tercatat');
  assert.equal(getCleanlinessReviewStatusLabel('sesuai'), 'Sesuai Standar');
  assert.equal(getCleanlinessReviewStatusLabel('perlu_perbaikan'), 'Perlu Perbaikan');
});

test('computeDailyAreaChecklist marks branch areas checked today and ignores other days/branches', () => {
  const records: CleanlinessAttendanceRecord[] = [
    makeRecord({
      id: 'c1',
      branchId: 'b-jkt',
      area: 'dapur',
      tanggalWib: '2026-12-03',
      createdAt: new Date('2026-12-03T01:00:00Z'),
    }),
    makeRecord({
      id: 'c2',
      branchId: 'b-jkt',
      area: 'dapur',
      tanggalWib: '2026-12-03',
      statusTinjauan: 'sesuai',
      createdAt: new Date('2026-12-03T04:00:00Z'),
    }),
    makeRecord({
      id: 'c3',
      branchId: 'b-jkt',
      area: 'toilet',
      tanggalWib: '2026-12-02', // yesterday
    }),
    makeRecord({
      id: 'c4',
      branchId: 'b-bdg',
      area: 'kasir',
      tanggalWib: '2026-12-03', // different branch
    }),
  ];

  const checklist = computeDailyAreaChecklist(records, 'b-jkt', '2026-12-03');
  assert.equal(checklist.length, 5);

  const dapur = checklist.find((item) => item.area === 'dapur');
  assert.ok(dapur);
  assert.equal(dapur.checkedToday, true);
  assert.equal(dapur.countToday, 2);
  assert.equal(dapur.latestRecord?.id, 'c2');

  const kasir = checklist.find((item) => item.area === 'kasir');
  assert.ok(kasir);
  assert.equal(kasir.checkedToday, false);
  assert.equal(kasir.countToday, 0);

  const toilet = checklist.find((item) => item.area === 'toilet');
  assert.ok(toilet);
  assert.equal(toilet.checkedToday, false);
});

test('computeCleanlinessSummary counts statuses and optional photos accurately', () => {
  const records: CleanlinessAttendanceRecord[] = [
    makeRecord({ id: 'c1', statusTinjauan: 'tercatat', fotoId: 'img-1' }),
    makeRecord({ id: 'c2', statusTinjauan: 'sesuai' }),
    makeRecord({ id: 'c3', statusTinjauan: 'perlu_perbaikan', fotoId: 'img-2' }),
    makeRecord({ id: 'c4', statusTinjauan: 'sesuai', fotoId: 'img-3' }),
  ];

  const stats = computeCleanlinessSummary(records);
  assert.equal(stats.totalReports, 4);
  assert.equal(stats.tercatatCount, 1);
  assert.equal(stats.sesuaiCount, 2);
  assert.equal(stats.perluPerbaikanCount, 1);
  assert.equal(stats.withPhotoCount, 3);
  assert.equal(stats.withoutPhotoCount, 1);
});

test('computeCleanlinessAreaSummary groups by branch and area in fixed area order', () => {
  const records: CleanlinessAttendanceRecord[] = [
    makeRecord({ id: 'c1', branchId: 'b-jkt', branchNama: 'Jakarta', area: 'toilet', statusTinjauan: 'tercatat' }),
    makeRecord({ id: 'c2', branchId: 'b-jkt', branchNama: 'Jakarta', area: 'dapur', statusTinjauan: 'sesuai', fotoId: 'img-1' }),
    makeRecord({ id: 'c3', branchId: 'b-jkt', branchNama: 'Jakarta', area: 'dapur', statusTinjauan: 'perlu_perbaikan' }),
    makeRecord({ id: 'c4', branchId: 'b-bdg', branchNama: 'Bandung', area: 'kasir', statusTinjauan: 'sesuai' }),
  ];

  const rows = computeCleanlinessAreaSummary(records);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].branchNama, 'Bandung');
  assert.equal(rows[0].area, 'kasir');
  assert.equal(rows[1].branchNama, 'Jakarta');
  assert.equal(rows[1].area, 'dapur');
  assert.equal(rows[1].totalReports, 2);
  assert.equal(rows[1].sesuaiCount, 1);
  assert.equal(rows[1].perluPerbaikanCount, 1);
  assert.equal(rows[1].withPhotoCount, 1);
  assert.equal(rows[2].area, 'toilet');
});

test('buildCleanlinessKasirOptions and filterCleanlinessRecords filter accurately', () => {
  const users: AppUser[] = [
    { uid: 'k-1', nama: 'Rina', role: 'kasir', branchId: 'b-jkt', status: 'aktif' },
    { uid: 'k-2', nama: 'Budi', role: 'kasir', branchId: 'b-bdg', status: 'aktif' },
    { uid: 'adm-1', nama: 'Admin', role: 'admin', branchId: '', status: 'aktif' },
  ];

  const records: CleanlinessAttendanceRecord[] = [
    makeRecord({
      id: 'c1',
      branchId: 'b-jkt',
      kasirId: 'k-1',
      kasirNama: 'Rina',
      area: 'dapur',
      statusTinjauan: 'sesuai',
      tanggalWib: '2026-12-03',
    }),
    makeRecord({
      id: 'c2',
      branchId: 'b-jkt',
      kasirId: 'k-old',
      kasirNama: 'Sari',
      area: 'toilet',
      statusTinjauan: 'perlu_perbaikan',
      tanggalWib: '2026-12-02',
    }),
    makeRecord({
      id: 'c3',
      branchId: 'b-bdg',
      kasirId: 'k-2',
      kasirNama: 'Budi',
      area: 'kasir',
      statusTinjauan: 'tercatat',
      tanggalWib: '2026-12-03',
    }),
  ];

  const jktKasirs = buildCleanlinessKasirOptions(records, users, 'b-jkt');
  assert.deepEqual(
    jktKasirs.map((k) => k.id),
    ['k-1', 'k-old']
  );

  const filtered = filterCleanlinessRecords(records, {
    branchFilter: 'b-jkt',
    kasirFilter: 'k-old',
    areaFilter: 'toilet',
    statusFilter: 'perlu_perbaikan',
    startDate: '2026-12-01',
    endDate: '2026-12-03',
  });
  assert.deepEqual(
    filtered.map((r) => r.id),
    ['c2']
  );
});

test('sortCleanlinessRecordsDesc orders by date descending then createdAt descending', () => {
  const sorted = sortCleanlinessRecordsDesc([
    makeRecord({ id: 'old-date', tanggalWib: '2026-12-01', createdAt: new Date('2026-12-01T10:00:00Z') }),
    makeRecord({ id: 'today-early', tanggalWib: '2026-12-03', createdAt: new Date('2026-12-03T01:00:00Z') }),
    makeRecord({ id: 'today-late', tanggalWib: '2026-12-03', createdAt: new Date('2026-12-03T05:00:00Z') }),
  ]);

  assert.deepEqual(
    sorted.map((r) => r.id),
    ['today-late', 'today-early', 'old-date']
  );
});

import {
  buildCleanlinessExcelRows,
  buildCleanlinessSummaryExcelRows,
} from './excel';
import type { Branch } from '../types/index';

test('buildCleanlinessExcelRows and buildCleanlinessSummaryExcelRows format detail and summary sheets', () => {
  const branches: Branch[] = [
    { id: 'b-jkt', nama: 'Cabang Jakarta', kode: 'JKT', alamat: 'Jl. A', status: 'aktif' },
  ];
  const records: CleanlinessAttendanceRecord[] = [
    makeRecord({
      id: 'c1',
      branchId: 'b-jkt',
      kasirNama: 'Rina',
      area: 'lainnya',
      areaLainnya: 'Gudang Depan',
      catatan: 'Sudah disapu dan dipel',
      statusTinjauan: 'sesuai',
      ditinjauOleh: 'Admin',
    }),
    makeRecord({
      id: 'c2',
      branchId: 'b-jkt',
      kasirNama: 'Rina',
      area: 'dapur',
      fotoId: 'img-1',
      statusTinjauan: 'tercatat',
    }),
  ];

  const detail = buildCleanlinessExcelRows(records, branches);
  assert.equal(detail.length, 3);
  assert.equal(detail[1][2], 'Cabang Jakarta');
  assert.equal(detail[1][5], 'Lainnya (Gudang Depan)');
  assert.equal(detail[1][7], 'Tanpa Foto');
  assert.equal(detail[1][8], 'Sesuai Standar');
  assert.equal(detail[2][7], 'Ada Foto');

  const summary = buildCleanlinessSummaryExcelRows(records);
  assert.equal(summary.length, 3);
});


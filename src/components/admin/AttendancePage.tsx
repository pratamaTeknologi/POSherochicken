import { useMemo, useState, type FormEvent } from 'react';
import { Camera, Check, Clock, Download, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { reviewAttendanceLeave } from '../../services/firestore';
import type {
  AppUser,
  AttendanceApprovalStatus,
  AttendanceRecord,
  AttendanceType,
  Branch,
} from '../../types/index';
import {
  buildAttendanceKasirOptions,
  computeAttendanceSummary,
  filterAttendanceRecords,
  formatAttendanceDuration,
  getAttendanceApprovalLabel,
  getAttendanceTypeLabel,
} from '../../utils/attendance';
import { exportAttendanceToExcel } from '../../utils/excel';
import {
  buildFilterSummaryText,
  countActiveFilters,
  formatFilterDateRangeSummary,
  getDatePresetLabel,
} from '../../utils/filterUi';
import {
  formatTimeWIB,
  getWIBDatePresetRange,
  type DatePreset,
} from '../../utils/format';
import { getShiftShortLabel } from '../../utils/shift';
import { AttendancePhotoModal } from '../AttendancePhotoModal';
import { DatePresetSelector } from '../DatePresetSelector';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';

interface AttendancePageProps {
  attendances: AttendanceRecord[];
  branches: Branch[];
  users: AppUser[];
  actor: AppUser;
}

export function AttendancePage({ attendances, branches, users, actor }: AttendancePageProps) {
  const initialRange = getWIBDatePresetRange('7days');
  const [preset, setPreset] = useState<DatePreset>('7days');
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [kasirFilter, setKasirFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AttendanceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceApprovalStatus>('ALL');

  const [photoModal, setPhotoModal] = useState<{
    imageId: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    record: AttendanceRecord;
    decision: 'disetujui' | 'ditolak';
  } | null>(null);
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDatePresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const kasirOptions = useMemo(
    () => buildAttendanceKasirOptions(attendances, users, branchFilter),
    [attendances, users, branchFilter]
  );

  const effectiveKasirFilter = useMemo(() => {
    if (kasirFilter === 'ALL') return 'ALL';
    return kasirOptions.some((opt) => opt.id === kasirFilter) ? kasirFilter : 'ALL';
  }, [kasirFilter, kasirOptions]);

  const totalPendingGlobal = useMemo(
    () => attendances.filter((r) => r.tipe !== 'hadir' && r.statusPersetujuan === 'menunggu').length,
    [attendances]
  );

  const filteredRecords = useMemo(
    () =>
      filterAttendanceRecords(attendances, {
        branchFilter,
        kasirFilter: effectiveKasirFilter,
        typeFilter,
        statusFilter,
        startDate,
        endDate,
      }),
    [attendances, branchFilter, effectiveKasirFilter, typeFilter, statusFilter, startDate, endDate]
  );

  const summary = useMemo(
    () => computeAttendanceSummary(filteredRecords),
    [filteredRecords]
  );

  const handleExportExcel = () => {
    exportAttendanceToExcel(
      filteredRecords,
      branches,
      `absensi-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.xlsx`
    );
  };

  const openReviewModal = (record: AttendanceRecord, decision: 'disetujui' | 'ditolak') => {
    setReviewTarget({ record, decision });
    setCatatanAdmin('');
    setError('');
    setSuccess('');
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;

    setReviewing(true);
    setError('');
    try {
      await reviewAttendanceLeave({
        record: reviewTarget.record,
        decision: reviewTarget.decision,
        catatanAdmin,
        actor,
      });
      setSuccess(
        `Pengajuan ${getAttendanceTypeLabel(reviewTarget.record.tipe)} atas nama ${reviewTarget.record.kasirNama} berhasil ${
          reviewTarget.decision === 'disetujui' ? 'disetujui' : 'ditolak'
        }.`
      );
      setReviewTarget(null);
      setCatatanAdmin('');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setReviewing(false);
    }
  };

  const showOnlyPending = () => {
    setPreset('custom');
    setStartDate('');
    setEndDate('');
    setBranchFilter('ALL');
    setKasirFilter('ALL');
    setTypeFilter('ALL');
    setStatusFilter('menunggu');
  };

  return (
    <div className="space-y-5">
      {/* Pending Leave Alert Banner */}
      {totalPendingGlobal > 0 && statusFilter !== 'menunggu' && (
        <div
          role="status"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
        >
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#222222] shrink-0" />
            <span className="text-sm font-extrabold text-[#222222]">
              Ada {totalPendingGlobal} pengajuan ijin karyawan menunggu persetujuan Anda.
            </span>
          </div>
          <button
            type="button"
            onClick={showOnlyPending}
            className="min-h-[38px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#222222] hover:bg-[#FFFDF5] whitespace-nowrap shrink-0"
          >
            Tampilkan Menunggu Persetujuan
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-4 py-3 text-sm font-bold text-white"
        >
          {success}
        </div>
      )}

      {/* Filter Bar */}
      <ExpandableFilterPanel
        title="Filter Absensi"
        ariaLabel="Filter Absensi Karyawan"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          branchFilter === 'ALL'
            ? 'Semua Cabang'
            : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
          effectiveKasirFilter === 'ALL'
            ? 'Semua Kasir'
            : (kasirOptions.find((k) => k.id === effectiveKasirFilter)?.nama ?? 'Kasir Dipilih'),
          typeFilter === 'ALL' ? 'Semua Jenis' : getAttendanceTypeLabel(typeFilter),
          statusFilter === 'ALL' ? 'Semua Status' : getAttendanceApprovalLabel(statusFilter),
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={countActiveFilters([
          preset !== '7days',
          branchFilter !== 'ALL',
          effectiveKasirFilter !== 'ALL',
          typeFilter !== 'ALL',
          statusFilter !== 'ALL',
        ])}
        onReset={() => {
          setBranchFilter('ALL');
          setKasirFilter('ALL');
          setTypeFilter('ALL');
          setStatusFilter('ALL');
          handleSelectPreset('7days');
        }}
        headerActions={
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRecords.length === 0}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-1.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
        }
        quickSlot={<DatePresetSelector value={preset} onChange={handleSelectPreset} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="absen-branch" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="absen-branch"
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setKasirFilter('ALL');
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama} ({b.kode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="absen-kasir" className="block text-xs font-bold text-neutral-600 mb-1">
              Pilih Kasir
            </label>
            <select
              id="absen-kasir"
              value={effectiveKasirFilter}
              onChange={(e) => setKasirFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Kasir</option>
              {kasirOptions.map((k) => {
                const branchLabel =
                  branchFilter === 'ALL' ? branchMap.get(k.branchId)?.kode : undefined;
                return (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                    {branchLabel ? ` (${branchLabel})` : ''}
                    {k.status === 'nonaktif' ? ' [Nonaktif]' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="absen-type" className="block text-xs font-bold text-neutral-600 mb-1">
              Jenis Absensi
            </label>
            <select
              id="absen-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | AttendanceType)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Jenis</option>
              <option value="hadir">Hadir</option>
              <option value="ijin_sakit">Ijin Sakit</option>
              <option value="ijin_lainnya">Ijin Lainnya</option>
            </select>
          </div>

          <div>
            <label htmlFor="absen-status" className="block text-xs font-bold text-neutral-600 mb-1">
              Status Persetujuan
            </label>
            <select
              id="absen-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | AttendanceApprovalStatus)
              }
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Status</option>
              <option value="otomatis">Tercatat (Hadir)</option>
              <option value="menunggu">Menunggu Persetujuan</option>
              <option value="disetujui">Disetujui</option>
              <option value="ditolak">Ditolak</option>
            </select>
          </div>

          <div>
            <label htmlFor="absen-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="absen-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label htmlFor="absen-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="absen-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>
      </ExpandableFilterPanel>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Total Kehadiran (Hadir)</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#16A34A]">
            {summary.hadirCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            {summary.sudahPulangCount} pulang · {summary.belumPulangCount} belum pulang
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Menunggu Persetujuan Ijin</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#D97706]">
            {summary.menungguIjinCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Perlu ditinjau admin
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Ijin Disetujui</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {summary.disetujuiIjinCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Sakit: {summary.ijinSakitCount} · Lainnya: {summary.ijinLainnyaCount}
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Ijin Ditolak</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {summary.ditolakIjinCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Total {summary.totalRecords} catatan absensi
          </div>
        </div>
      </div>

      {/* Attendance Records Table */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-3">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Belum Ada Catatan Absensi pada Filter Ini
          </h2>
          <p className="text-sm text-neutral-600">
            Data absen masuk, absen pulang, ijin sakit, dan ijin lainnya dari kasir akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Tanggal (WIB)</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Kasir</th>
                  <th className="px-4 py-3 font-bold">Shift</th>
                  <th className="px-4 py-3 font-bold">Jenis & Alasan</th>
                  <th className="px-4 py-3 font-bold">Jam Masuk / Pulang</th>
                  <th className="px-4 py-3 font-bold">Durasi</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Foto Bukti</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredRecords.map((rec) => {
                  const branchName = branchMap.get(rec.branchId)?.nama || rec.branchNama || rec.branchId;
                  return (
                    <tr key={rec.id} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-mono-num font-bold whitespace-nowrap">
                        {rec.tanggalWib}
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{branchName}</td>
                      <td className="px-4 py-3 font-bold">{rec.kasirNama}</td>
                      <td className="px-4 py-3 text-xs font-bold whitespace-nowrap">
                        {getShiftShortLabel(rec.shift)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-[#222222] whitespace-nowrap">
                          {getAttendanceTypeLabel(rec.tipe)}
                        </div>
                        {rec.alasanIjin && (
                          <div className="text-xs text-neutral-700 mt-0.5 max-w-xs">
                            {rec.alasanIjin}
                          </div>
                        )}
                        {rec.catatanAdmin && (
                          <div className="text-xs text-neutral-500 mt-0.5 max-w-xs">
                            Catatan Admin: {rec.catatanAdmin}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs whitespace-nowrap">
                        {rec.tipe === 'hadir' ? (
                          <div>
                            <div>Masuk: {formatTimeWIB(rec.jamMasuk)}</div>
                            <div>
                              Pulang: {rec.jamPulang ? formatTimeWIB(rec.jamPulang) : 'Belum'}
                            </div>
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs font-bold whitespace-nowrap">
                        {rec.tipe === 'hadir'
                          ? formatAttendanceDuration(rec.jamMasuk, rec.jamPulang)
                          : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                            rec.statusPersetujuan === 'disetujui' ||
                            rec.statusPersetujuan === 'otomatis'
                              ? 'bg-[#16A34A] text-white'
                              : rec.statusPersetujuan === 'ditolak'
                                ? 'bg-[#DD3010] text-white'
                                : 'bg-[#FFEB2B] text-[#222222]'
                          }`}
                        >
                          {getAttendanceApprovalLabel(rec.statusPersetujuan)}
                        </span>
                        {rec.ditinjauOleh && (
                          <div className="text-[11px] text-neutral-600 mt-1">
                            Oleh: {rec.ditinjauOleh}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {rec.fotoMasukId && (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModal({
                                  imageId: rec.fotoMasukId!,
                                  title: 'Foto Absen Masuk',
                                  subtitle: `${rec.kasirNama} (${branchName}) · ${rec.tanggalWib} · ${formatTimeWIB(rec.jamMasuk)}`,
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Masuk</span>
                            </button>
                          )}
                          {rec.fotoPulangId && (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModal({
                                  imageId: rec.fotoPulangId!,
                                  title: 'Foto Absen Pulang',
                                  subtitle: `${rec.kasirNama} (${branchName}) · ${rec.tanggalWib} · ${formatTimeWIB(rec.jamPulang)}`,
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Pulang</span>
                            </button>
                          )}
                          {rec.fotoIjinId && (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModal({
                                  imageId: rec.fotoIjinId!,
                                  title: `Foto Bukti ${getAttendanceTypeLabel(rec.tipe)}`,
                                  subtitle: `${rec.kasirNama} (${branchName}) · ${rec.tanggalWib}`,
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Bukti Ijin</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {rec.tipe !== 'hadir' && rec.statusPersetujuan === 'menunggu' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec, 'disetujui')}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-2.5 py-1 text-xs font-extrabold text-white hover:opacity-90"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec, 'ditolak')}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-2.5 py-1 text-xs font-extrabold text-white hover:opacity-90"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Tolak</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lazy-Loaded Selfie Photo Viewer Modal */}
      <AttendancePhotoModal
        imageId={photoModal?.imageId ?? null}
        title={photoModal?.title ?? 'Foto Bukti Absensi'}
        subtitle={photoModal?.subtitle}
        onClose={() => setPhotoModal(null)}
      />

      {/* Leave Approval / Rejection Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-leave-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h3 id="review-leave-modal-title" className="text-lg font-extrabold text-[#222222]">
                {reviewTarget.decision === 'disetujui'
                  ? 'Setujui Pengajuan Ijin'
                  : 'Tolak Pengajuan Ijin'}
              </h3>
              <button
                type="button"
                onClick={() => !reviewing && setReviewTarget(null)}
                aria-label="Tutup modal tinjauan"
                className="rounded-lg border-[0.4px] border-[#222222] p-1.5 hover:bg-[#FFFDF5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border-[0.4px] border-[#222222]/30 bg-[#FFFDF5] p-3 mb-4 text-xs space-y-1">
              <div>
                <span className="font-bold">Kasir:</span> {reviewTarget.record.kasirNama}
              </div>
              <div>
                <span className="font-bold">Tanggal & Jenis:</span> {reviewTarget.record.tanggalWib} ·{' '}
                {getAttendanceTypeLabel(reviewTarget.record.tipe)}
              </div>
              {reviewTarget.record.alasanIjin && (
                <div>
                  <span className="font-bold">Alasan:</span> {reviewTarget.record.alasanIjin}
                </div>
              )}
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label htmlFor="review-admin-note" className="block text-xs font-bold text-[#222222] mb-1">
                  Catatan Admin (Opsional)
                </label>
                <textarea
                  id="review-admin-note"
                  rows={3}
                  maxLength={300}
                  value={catatanAdmin}
                  onChange={(e) => setCatatanAdmin(e.target.value)}
                  placeholder="Contoh: Semoga lekas sembuh / Harap kirim surat dokter besok"
                  disabled={reviewing}
                  className="w-full rounded-lg border-[0.4px] border-[#222222] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  disabled={reviewing}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-bold text-[#222222] hover:bg-[#FFFDF5]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={reviewing}
                  className={`min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-50 ${
                    reviewTarget.decision === 'disetujui'
                      ? 'bg-[#16A34A] hover:opacity-90'
                      : 'bg-[#DD3010] hover:opacity-90'
                  }`}
                >
                  {reviewing
                    ? 'Menyimpan...'
                    : reviewTarget.decision === 'disetujui'
                      ? 'Ya, Setujui Ijin'
                      : 'Ya, Tolak Ijin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

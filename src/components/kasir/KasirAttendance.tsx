import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarCheck, Camera, CheckCircle2, Clock, FileText, LogIn, LogOut } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import {
  submitAttendanceCheckIn,
  submitAttendanceCheckOut,
  submitAttendanceLeave,
} from '../../services/firestore';
import type {
  AppUser,
  AttendanceRecord,
  AttendanceType,
  Branch,
  ShiftId,
} from '../../types/index';
import type { CompressedImageResult } from '../../utils/compressImage';
import {
  ATTENDANCE_TYPE_OPTIONS,
  buildAttendanceKasirOptions,
  filterAttendanceRecords,
  formatAttendanceDuration,
  getAttendanceApprovalLabel,
  getAttendanceTypeLabel,
  resolveTodayAttendanceState,
} from '../../utils/attendance';
import { formatLiveClockWIB, formatTimeWIB, getWIBISODate } from '../../utils/format';
import { buildFilterSummaryText, countActiveFilters } from '../../utils/filterUi';
import { getShiftLabel, getShiftShortLabel } from '../../utils/shift';
import { AttendancePhotoModal } from '../AttendancePhotoModal';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { SelfieCameraCapture } from '../SelfieCameraCapture';

interface KasirAttendanceProps {
  attendances: AttendanceRecord[];
  branch: Branch;
  kasir: AppUser;
  shift: ShiftId;
}

export function KasirAttendance({
  attendances,
  branch,
  kasir,
  shift,
}: KasirAttendanceProps) {
  const [nowClock, setNowClock] = useState(() => formatLiveClockWIB(new Date()));
  const [selectedType, setSelectedType] = useState<AttendanceType>('hadir');
  const [alasanIjin, setAlasanIjin] = useState('');
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [historyScope, setHistoryScope] = useState<'mine' | 'branch'>('mine');
  const [kasirFilter, setKasirFilter] = useState<string>('ALL');
  const [photoModal, setPhotoModal] = useState<{
    imageId: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowClock(formatLiveClockWIB(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const todayIso = getWIBISODate(new Date());
  const todayState = useMemo(
    () => resolveTodayAttendanceState(attendances, kasir.uid, todayIso),
    [attendances, kasir.uid, todayIso]
  );

  const branchKasirOptions = useMemo(
    () => buildAttendanceKasirOptions(attendances, [], branch.id),
    [attendances, branch.id]
  );

  const visibleHistory = useMemo(() => {
    if (historyScope === 'mine') {
      return filterAttendanceRecords(attendances, {
        branchFilter: branch.id,
        kasirFilter: kasir.uid,
      });
    }
    return filterAttendanceRecords(attendances, {
      branchFilter: branch.id,
      kasirFilter,
    });
  }, [attendances, branch.id, historyScope, kasir.uid, kasirFilter]);

  const handleSubmitInitial = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!photo) {
      setError('Foto bukti kamera selfie wajib diambil terlebih dahulu.');
      return;
    }

    if (selectedType !== 'hadir' && !alasanIjin.trim()) {
      setError('Alasan atau keterangan ijin wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      if (selectedType === 'hadir') {
        await submitAttendanceCheckIn({ branch, kasir, shift, photo });
        setSuccess('Absen masuk berhasil dicatat.');
      } else {
        await submitAttendanceLeave({
          branch,
          kasir,
          shift,
          tipe: selectedType,
          alasan: alasanIjin,
          photo,
        });
        setSuccess(
          `Pengajuan ${getAttendanceTypeLabel(selectedType)} berhasil dikirim dan menunggu persetujuan admin.`
        );
      }
      setPhoto(null);
      setAlasanIjin('');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCheckOut = async (e: FormEvent) => {
    e.preventDefault();
    if (!todayState.todayRecord) return;
    setError('');
    setSuccess('');

    if (!photo) {
      setError('Foto bukti kamera selfie wajib diambil untuk absen pulang.');
      return;
    }

    setSubmitting(true);
    try {
      await submitAttendanceCheckOut({
        existingRecord: todayState.todayRecord,
        branch,
        kasir,
        photo,
      });
      setPhoto(null);
      setSuccess('Absen pulang berhasil dicatat.');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const todayRecord = todayState.todayRecord;

  return (
    <div className="space-y-6">
      {/* Live Clock & Today's Status Header */}
      <section
        aria-label="Status Absensi Hari Ini"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-600">
              <span>{nowClock.tanggal}</span>
              <span aria-hidden="true">·</span>
              <span>{branch.nama}</span>
              <span aria-hidden="true">·</span>
              <span>{getShiftLabel(shift)}</span>
            </div>
            <h1 className="text-xl font-extrabold text-[#222222]">
              Absensi & Ijin Kasir — {kasir.nama}
            </h1>
            <p className="text-sm font-bold text-neutral-700">
              Status Hari Ini: <span className="text-[#222222]">{todayState.phaseLabel}</span>
            </p>
          </div>

          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-3 text-left lg:text-right shrink-0">
            <div className="text-xs font-bold text-[#222222]">Waktu Saat Ini (WIB)</div>
            <div className="text-2xl font-extrabold font-mono-num text-[#222222]">
              {nowClock.waktu}
            </div>
          </div>
        </div>

        {/* Today's snapshot details */}
        {todayRecord && (
          <div className="mt-4 pt-4 border-t-[0.4px] border-[#222222]/20 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {todayRecord.tipe === 'hadir' ? (
              <>
                <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-neutral-600">Jam Masuk</div>
                    <div className="text-base font-extrabold font-mono-num text-[#16A34A]">
                      {formatTimeWIB(todayRecord.jamMasuk)}
                    </div>
                  </div>
                  {todayRecord.fotoMasukId && (
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModal({
                          imageId: todayRecord.fotoMasukId!,
                          title: 'Foto Bukti Absen Masuk',
                          subtitle: `${todayRecord.kasirNama} · ${todayRecord.tanggalWib} · ${formatTimeWIB(todayRecord.jamMasuk)}`,
                        })
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Foto</span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-neutral-600">Jam Pulang</div>
                    <div className="text-base font-extrabold font-mono-num text-[#222222]">
                      {todayRecord.jamPulang ? formatTimeWIB(todayRecord.jamPulang) : 'Belum Pulang'}
                    </div>
                  </div>
                  {todayRecord.fotoPulangId && (
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModal({
                          imageId: todayRecord.fotoPulangId!,
                          title: 'Foto Bukti Absen Pulang',
                          subtitle: `${todayRecord.kasirNama} · ${todayRecord.tanggalWib} · ${formatTimeWIB(todayRecord.jamPulang)}`,
                        })
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Foto</span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-3">
                  <div className="text-xs font-bold text-neutral-600">Durasi Kerja</div>
                  <div className="text-base font-extrabold font-mono-num text-[#222222]">
                    {formatAttendanceDuration(todayRecord.jamMasuk, todayRecord.jamPulang)}
                  </div>
                </div>
              </>
            ) : (
              <div className="sm:col-span-3 rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[#222222]">
                      {getAttendanceTypeLabel(todayRecord.tipe)}
                    </span>
                    <span
                      className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                        todayRecord.statusPersetujuan === 'disetujui'
                          ? 'bg-[#16A34A] text-white'
                          : todayRecord.statusPersetujuan === 'ditolak'
                            ? 'bg-[#DD3010] text-white'
                            : 'bg-[#FFEB2B] text-[#222222]'
                      }`}
                    >
                      {getAttendanceApprovalLabel(todayRecord.statusPersetujuan)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-700">
                    Alasan: <span className="font-semibold text-[#222222]">{todayRecord.alasanIjin}</span>
                  </p>
                  {todayRecord.ditinjauOleh && (
                    <p className="text-xs text-neutral-600">
                      Ditinjau oleh {todayRecord.ditinjauOleh}
                      {todayRecord.catatanAdmin ? ` · Catatan: "${todayRecord.catatanAdmin}"` : ''}
                    </p>
                  )}
                </div>

                {todayRecord.fotoIjinId && (
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoModal({
                        imageId: todayRecord.fotoIjinId!,
                        title: `Foto Bukti ${getAttendanceTypeLabel(todayRecord.tipe)}`,
                        subtitle: `${todayRecord.kasirNama} · ${todayRecord.tanggalWib}`,
                      })
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#222222] hover:bg-[#FFEB2B] shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Lihat Foto Bukti</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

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

      {/* Action Form: Check-in / Leave OR Check-out */}
      {todayState.canCheckInOrRequestLeave && (
        <section
          aria-label="Form Absensi dan Pengajuan Ijin"
          className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 sm:p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-5"
        >
          <div>
            <h2 className="text-base font-extrabold text-[#222222] mb-2">
              Pilih Jenis Pencatatan Hari Ini
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="group" aria-label="Jenis Absensi">
              {ATTENDANCE_TYPE_OPTIONS.map((opt) => {
                const active = selectedType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedType(opt.id);
                      setError('');
                    }}
                    className={`min-h-[56px] rounded-lg border-[0.4px] border-[#222222] p-3 text-left transition-colors ${
                      active
                        ? 'bg-[#FFEB2B] text-[#222222]'
                        : 'bg-[#FFFDF5] text-[#222222] hover:bg-white'
                    }`}
                  >
                    <div className="text-sm font-extrabold">{opt.label}</div>
                    <div className="text-xs text-neutral-700 mt-0.5">{opt.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmitInitial} className="space-y-4">
            <SelfieCameraCapture
              value={photo}
              onChange={(res) => {
                setPhoto(res);
                setError('');
              }}
              label={
                selectedType === 'hadir'
                  ? 'Foto Bukti Selfie Absen Masuk'
                  : `Foto Bukti Kamera (${getAttendanceTypeLabel(selectedType)})`
              }
              disabled={submitting}
            />

            {selectedType !== 'hadir' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="kasir-leave-reason" className="text-sm font-bold text-[#222222]">
                    Alasan / Keterangan {getAttendanceTypeLabel(selectedType)}
                  </label>
                  <span className="text-xs font-mono-num text-neutral-600">
                    {alasanIjin.length} / 300
                  </span>
                </div>
                <textarea
                  id="kasir-leave-reason"
                  rows={3}
                  maxLength={300}
                  value={alasanIjin}
                  onChange={(e) => setAlasanIjin(e.target.value)}
                  placeholder={
                    selectedType === 'ijin_sakit'
                      ? 'Contoh: Demam dan batuk sejak semalam, istirahat di rumah'
                      : 'Contoh: Ada keperluan keluarga mendesak di pagi hari'
                  }
                  disabled={submitting}
                  required
                  className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-6 py-2.5 text-base font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
            >
              {selectedType === 'hadir' ? (
                <>
                  <LogIn className="h-5 w-5" />
                  <span>{submitting ? 'Menyimpan...' : 'Konfirmasi Absen Masuk'}</span>
                </>
              ) : (
                <>
                  <FileText className="h-5 w-5" />
                  <span>
                    {submitting
                      ? 'Mengirim...'
                      : `Kirim Pengajuan ${getAttendanceTypeLabel(selectedType)}`}
                  </span>
                </>
              )}
            </button>
          </form>
        </section>
      )}

      {todayState.canCheckOut && (
        <section
          aria-label="Form Absen Pulang"
          className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 sm:p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-4"
        >
          <div className="flex items-center gap-2.5 border-b-[0.4px] border-[#222222]/20 pb-3">
            <Clock className="h-5 w-5 text-[#222222]" />
            <div>
              <h2 className="text-base font-extrabold text-[#222222]">Absen Pulang Shift</h2>
              <p className="text-xs text-neutral-600">
                Ambil foto selfie kamera langsung sebelum mengakhiri shift hari ini.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitCheckOut} className="space-y-4">
            <SelfieCameraCapture
              value={photo}
              onChange={(res) => {
                setPhoto(res);
                setError('');
              }}
              label="Foto Bukti Selfie Absen Pulang"
              disabled={submitting}
            />

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-6 py-2.5 text-base font-extrabold text-white hover:opacity-90 disabled:opacity-50"
            >
              <LogOut className="h-5 w-5" />
              <span>{submitting ? 'Menyimpan...' : 'Konfirmasi Absen Pulang'}</span>
            </button>
          </form>
        </section>
      )}

      {!todayState.canCheckInOrRequestLeave && !todayState.canCheckOut && todayRecord && (
        <section className="rounded-lg border-[0.4px] border-[#222222]/40 bg-[#F0FDF4] p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
          <p className="text-sm font-bold text-[#222222]">
            Pencatatan absensi hari ini ({todayIso}) telah selesai. Terima kasih!
          </p>
        </section>
      )}

      {/* Attendance History Table */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-5 w-5 text-[#222222]" />
          <h2 className="text-base font-extrabold text-[#222222]">Riwayat Absensi & Ijin</h2>
        </div>

        <ExpandableFilterPanel
          title="Filter Riwayat"
          ariaLabel="Filter Riwayat Absensi"
          summary={buildFilterSummaryText([
            historyScope === 'mine' ? 'Absensi Saya' : 'Semua Kasir Cabang',
            historyScope === 'branch' &&
              (kasirFilter === 'ALL'
                ? 'Semua Kasir'
                : (branchKasirOptions.find((opt) => opt.id === kasirFilter)?.nama ??
                  'Kasir Dipilih')),
            `${visibleHistory.length} catatan`,
          ])}
          activeCount={countActiveFilters([
            historyScope !== 'mine',
            historyScope === 'branch' && kasirFilter !== 'ALL',
          ])}
          onReset={() => {
            setHistoryScope('mine');
            setKasirFilter('ALL');
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div>
              <div className="text-xs font-bold text-neutral-600 mb-1.5">Tampilkan Data</div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter Riwayat Absensi">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryScope('mine');
                    setKasirFilter('ALL');
                  }}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                    historyScope === 'mine'
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  Absensi Saya
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryScope('branch')}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                    historyScope === 'branch'
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  Semua Kasir Cabang
                </button>
              </div>
            </div>

            {historyScope === 'branch' && (
              <div className="sm:w-64">
                <label htmlFor="kasir-absen-select" className="block text-xs font-bold text-neutral-600 mb-1.5">
                  Pilih Kasir Cabang
                </label>
                <select
                  id="kasir-absen-select"
                  aria-label="Pilih Kasir Cabang"
                  value={kasirFilter}
                  onChange={(e) => setKasirFilter(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-xs font-extrabold text-[#222222]"
                >
                  <option value="ALL">Semua Kasir</option>
                  {branchKasirOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </ExpandableFilterPanel>

        {visibleHistory.length === 0 ? (
          <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-8 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <p className="text-sm font-bold text-neutral-600">
              Belum ada riwayat absensi atau pengajuan ijin.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#222222] text-white">
                  <tr>
                    <th className="px-4 py-3 font-bold">Tanggal (WIB)</th>
                    <th className="px-4 py-3 font-bold">Kasir</th>
                    <th className="px-4 py-3 font-bold">Shift</th>
                    <th className="px-4 py-3 font-bold">Jenis</th>
                    <th className="px-4 py-3 font-bold">Masuk / Pulang</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold text-right">Foto Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {visibleHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-mono-num font-bold whitespace-nowrap">
                        {rec.tanggalWib}
                      </td>
                      <td className="px-4 py-3 font-bold">{rec.kasirNama}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-bold">
                        {getShiftShortLabel(rec.shift)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-[#222222]">
                          {getAttendanceTypeLabel(rec.tipe)}
                        </div>
                        {rec.alasanIjin && (
                          <div className="text-xs text-neutral-600 max-w-xs truncate">
                            {rec.alasanIjin}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs whitespace-nowrap">
                        {rec.tipe === 'hadir' ? (
                          <div>
                            <span>Masuk: {formatTimeWIB(rec.jamMasuk)}</span>
                            <br />
                            <span>
                              Pulang: {rec.jamPulang ? formatTimeWIB(rec.jamPulang) : '-'}
                            </span>
                          </div>
                        ) : (
                          <span>-</span>
                        )}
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
                        {rec.catatanAdmin && (
                          <div className="text-xs text-neutral-600 mt-1 max-w-xs truncate">
                            Catatan: {rec.catatanAdmin}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {rec.fotoMasukId && (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModal({
                                  imageId: rec.fotoMasukId!,
                                  title: 'Foto Absen Masuk',
                                  subtitle: `${rec.kasirNama} · ${rec.tanggalWib} · ${formatTimeWIB(rec.jamMasuk)}`,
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
                                  subtitle: `${rec.kasirNama} · ${rec.tanggalWib} · ${formatTimeWIB(rec.jamPulang)}`,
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
                                  subtitle: `${rec.kasirNama} · ${rec.tanggalWib}`,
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <AttendancePhotoModal
        imageId={photoModal?.imageId ?? null}
        title={photoModal?.title ?? 'Foto Bukti Absensi'}
        subtitle={photoModal?.subtitle}
        onClose={() => setPhotoModal(null)}
      />
    </div>
  );
}

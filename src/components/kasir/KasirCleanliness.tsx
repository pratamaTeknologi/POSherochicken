import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, ClipboardCheck, Send } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { submitCleanlinessAttendance } from '../../services/firestore';
import type {
  AppUser,
  Branch,
  CleanlinessArea,
  CleanlinessAttendanceRecord,
  ShiftId,
} from '../../types/index';
import type { CompressedImageResult } from '../../utils/compressImage';
import {
  buildCleanlinessKasirOptions,
  CLEANLINESS_AREA_OPTIONS,
  computeDailyAreaChecklist,
  filterCleanlinessRecords,
  getCleanlinessAreaLabel,
  getCleanlinessReviewStatusLabel,
} from '../../utils/cleanliness';
import { formatLiveClockWIB, formatTimeWIB, getWIBISODate } from '../../utils/format';
import { buildFilterSummaryText, countActiveFilters } from '../../utils/filterUi';
import { getShiftLabel, getShiftShortLabel } from '../../utils/shift';
import { AttendancePhotoModal } from '../AttendancePhotoModal';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { SelfieCameraCapture } from '../SelfieCameraCapture';

interface KasirCleanlinessProps {
  cleanlinessAttendances: CleanlinessAttendanceRecord[];
  branch: Branch;
  kasir: AppUser;
  shift: ShiftId;
}

export function KasirCleanliness({
  cleanlinessAttendances,
  branch,
  kasir,
  shift,
}: KasirCleanlinessProps) {
  const [nowClock, setNowClock] = useState(() => formatLiveClockWIB(new Date()));
  const [selectedArea, setSelectedArea] = useState<CleanlinessArea>('dapur');
  const [areaLainnya, setAreaLainnya] = useState('');
  const [catatan, setCatatan] = useState('');
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [historyScope, setHistoryScope] = useState<'mine' | 'branch'>('mine');
  const [kasirFilter, setKasirFilter] = useState<string>('ALL');
  const [areaFilter, setAreaFilter] = useState<'ALL' | CleanlinessArea>('ALL');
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

  const dailyChecklist = useMemo(
    () => computeDailyAreaChecklist(cleanlinessAttendances, branch.id, todayIso),
    [cleanlinessAttendances, branch.id, todayIso]
  );

  const checkedCount = useMemo(
    () => dailyChecklist.filter((item) => item.checkedToday).length,
    [dailyChecklist]
  );

  const branchKasirOptions = useMemo(
    () => buildCleanlinessKasirOptions(cleanlinessAttendances, [], branch.id),
    [cleanlinessAttendances, branch.id]
  );

  const visibleHistory = useMemo(() => {
    if (historyScope === 'mine') {
      return filterCleanlinessRecords(cleanlinessAttendances, {
        branchFilter: branch.id,
        kasirFilter: kasir.uid,
        areaFilter,
      });
    }
    return filterCleanlinessRecords(cleanlinessAttendances, {
      branchFilter: branch.id,
      kasirFilter,
      areaFilter,
    });
  }, [cleanlinessAttendances, branch.id, historyScope, kasir.uid, kasirFilter, areaFilter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (selectedArea === 'lainnya' && !areaLainnya.trim()) {
      setError('Nama area kebersihan tambahan wajib diisi saat memilih Lainnya.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCleanlinessAttendance({
        branch,
        kasir,
        shift,
        area: selectedArea,
        areaLainnya,
        catatan,
        photo,
      });

      const label = getCleanlinessAreaLabel(selectedArea, areaLainnya);
      setSuccess(`Laporan kebersihan area ${label} berhasil dicatat.`);
      setAreaLainnya('');
      setCatatan('');
      setPhoto(null);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Clock & Daily Area Checklist Header */}
      <section
        aria-label="Checklist Kebersihan Area Hari Ini"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-neutral-600">
              <span>{nowClock.tanggal}</span>
              <span aria-hidden="true">·</span>
              <span>{branch.nama}</span>
              <span aria-hidden="true">·</span>
              <span>{getShiftLabel(shift)}</span>
            </div>
            <h1 className="text-xl font-extrabold text-[#222222]">
              Absensi Kebersihan Area — {kasir.nama}
            </h1>
            <p className="text-sm font-bold text-neutral-700">
              Progres Area Hari Ini ({todayIso}):{' '}
              <span className="text-[#222222] font-mono-num">
                {checkedCount} / {dailyChecklist.length} area tercatat
              </span>
            </p>
          </div>

          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-3 text-left lg:text-right shrink-0">
            <div className="text-xs font-bold text-[#222222]">Waktu Saat Ini (WIB)</div>
            <div className="text-2xl font-extrabold font-mono-num text-[#222222]">
              {nowClock.waktu}
            </div>
          </div>
        </div>

        {/* 5 Fixed Areas Status Strip */}
        <div className="pt-3 border-t-[0.4px] border-[#222222]/20 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {dailyChecklist.map((item) => {
            const isSelected = selectedArea === item.area;
            return (
              <button
                key={item.area}
                type="button"
                onClick={() => {
                  setSelectedArea(item.area);
                  setError('');
                }}
                className={`rounded-lg border-[0.4px] border-[#222222] p-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#FFEB2B]'
                    : item.checkedToday
                      ? 'bg-[#F0FDF4] hover:bg-[#FFFDF5]'
                      : 'bg-[#FFFDF5] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-sm font-extrabold text-[#222222]">{item.label}</span>
                  {item.checkedToday && (
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                  )}
                </div>
                <div className="mt-1 text-xs font-bold text-neutral-700">
                  {item.checkedToday ? (
                    <span className="text-[#16A34A]">
                      Tercatat ({item.countToday}x)
                    </span>
                  ) : (
                    <span className="text-neutral-500">Belum Dicek</span>
                  )}
                </div>
                {item.latestRecord && (
                  <div className="mt-0.5 text-[11px] font-semibold text-neutral-600 truncate">
                    {getCleanlinessReviewStatusLabel(item.latestRecord.statusTinjauan)}
                  </div>
                )}
              </button>
            );
          })}
        </div>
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

      {/* Cleanliness Report Form */}
      <section
        aria-label="Form Absensi Kebersihan Area"
        className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 sm:p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-5"
      >
        <div>
          <h2 className="text-base font-extrabold text-[#222222] mb-2">
            Pilih Area Kebersihan yang Dilaporkan
          </h2>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
            role="group"
            aria-label="Area Kebersihan"
          >
            {CLEANLINESS_AREA_OPTIONS.map((opt) => {
              const active = selectedArea === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectedArea(opt.id);
                    setError('');
                  }}
                  className={`min-h-[60px] rounded-lg border-[0.4px] border-[#222222] p-3 text-left transition-colors ${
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedArea === 'lainnya' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="kasir-cleanliness-other-area"
                  className="text-sm font-bold text-[#222222]"
                >
                  Nama Area Lainnya (Wajib)
                </label>
                <span className="text-xs font-mono-num text-neutral-600">
                  {areaLainnya.length} / 80
                </span>
              </div>
              <input
                id="kasir-cleanliness-other-area"
                type="text"
                maxLength={80}
                value={areaLainnya}
                onChange={(e) => setAreaLainnya(e.target.value)}
                placeholder="Contoh: Teras Depan / Area Parkir / Gudang Bahan"
                disabled={submitting}
                required
                className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-sm font-semibold"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="kasir-cleanliness-note"
                className="text-sm font-bold text-[#222222]"
              >
                Catatan Kondisi Kebersihan (Opsional)
              </label>
              <span className="text-xs font-mono-num text-neutral-600">
                {catatan.length} / 300
              </span>
            </div>
            <textarea
              id="kasir-cleanliness-note"
              rows={2}
              maxLength={300}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Lantai sudah dipel, meja dibersihkan dengan disinfektan, tempat sampah dikosongkan"
              disabled={submitting}
              className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2.5 text-sm"
            />
          </div>

          <SelfieCameraCapture
            value={photo}
            onChange={(res) => {
              setPhoto(res);
              setError('');
            }}
            label="Foto Bukti Kebersihan Area (Opsional)"
            disabled={submitting}
            defaultFacingMode="environment"
            allowFacingToggle
            optional
            imageKind="kebersihan"
          />

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-6 py-2.5 text-base font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            <span>
              {submitting ? 'Menyimpan Laporan...' : 'Kirim Laporan Kebersihan'}
            </span>
          </button>
        </form>
      </section>

      {/* Cleanliness History Table */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-[#222222]" />
          <h2 className="text-base font-extrabold text-[#222222]">
            Riwayat Absensi Kebersihan
          </h2>
        </div>

        <ExpandableFilterPanel
          title="Filter Riwayat"
          ariaLabel="Filter Riwayat Kebersihan"
          summary={buildFilterSummaryText([
            historyScope === 'mine' ? 'Laporan Saya' : 'Semua Kasir Cabang',
            historyScope === 'branch' &&
              (kasirFilter === 'ALL'
                ? 'Semua Kasir'
                : (branchKasirOptions.find((opt) => opt.id === kasirFilter)?.nama ??
                  'Kasir Dipilih')),
            areaFilter === 'ALL' ? 'Semua Area' : getCleanlinessAreaLabel(areaFilter),
            `${visibleHistory.length} laporan`,
          ])}
          activeCount={countActiveFilters([
            historyScope !== 'mine',
            historyScope === 'branch' && kasirFilter !== 'ALL',
            areaFilter !== 'ALL',
          ])}
          onReset={() => {
            setHistoryScope('mine');
            setKasirFilter('ALL');
            setAreaFilter('ALL');
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-end gap-3">
            <div>
              <div className="text-xs font-bold text-neutral-600 mb-1.5">Tampilkan Data</div>
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Filter Riwayat Kebersihan"
              >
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
                  Laporan Saya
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
              <div className="sm:w-56">
                <label
                  htmlFor="kasir-clean-select"
                  className="block text-xs font-bold text-neutral-600 mb-1.5"
                >
                  Pilih Kasir Cabang
                </label>
                <select
                  id="kasir-clean-select"
                  aria-label="Pilih Kasir Cabang Kebersihan"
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

            <div className="sm:w-52">
              <label
                htmlFor="kasir-clean-area-select"
                className="block text-xs font-bold text-neutral-600 mb-1.5"
              >
                Area Kebersihan
              </label>
              <select
                id="kasir-clean-area-select"
                aria-label="Filter Area Kebersihan"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value as 'ALL' | CleanlinessArea)}
                className="w-full min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-xs font-extrabold text-[#222222]"
              >
                <option value="ALL">Semua Area</option>
                {CLEANLINESS_AREA_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </ExpandableFilterPanel>

        {visibleHistory.length === 0 ? (
          <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-8 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <p className="text-sm font-bold text-neutral-600">
              Belum ada laporan absensi kebersihan area.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#222222] text-white">
                  <tr>
                    <th className="px-4 py-3 font-bold">Tanggal & Jam (WIB)</th>
                    <th className="px-4 py-3 font-bold">Kasir</th>
                    <th className="px-4 py-3 font-bold">Shift</th>
                    <th className="px-4 py-3 font-bold">Area</th>
                    <th className="px-4 py-3 font-bold">Catatan</th>
                    <th className="px-4 py-3 font-bold">Status Tinjauan</th>
                    <th className="px-4 py-3 font-bold text-right">Foto Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y-[0.4px] divide-neutral-200">
                  {visibleHistory.map((rec) => {
                    const areaLabel = getCleanlinessAreaLabel(rec.area, rec.areaLainnya);
                    return (
                      <tr key={rec.id} className="hover:bg-[#FFFDF5]">
                        <td className="px-4 py-3 font-mono-num whitespace-nowrap">
                          <div className="font-bold text-[#222222]">{rec.tanggalWib}</div>
                          <div className="text-xs text-neutral-600">
                            {formatTimeWIB(rec.createdAt)} WIB
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold">{rec.kasirNama}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-bold">
                          {getShiftShortLabel(rec.shift)}
                        </td>
                        <td className="px-4 py-3 font-extrabold text-[#222222] whitespace-nowrap">
                          {areaLabel}
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-700 max-w-xs">
                          {rec.catatan || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                              rec.statusTinjauan === 'sesuai'
                                ? 'bg-[#16A34A] text-white'
                                : rec.statusTinjauan === 'perlu_perbaikan'
                                  ? 'bg-[#DD3010] text-white'
                                  : 'bg-[#FFEB2B] text-[#222222]'
                            }`}
                          >
                            {getCleanlinessReviewStatusLabel(rec.statusTinjauan)}
                          </span>
                          {rec.catatanAdmin && (
                            <div className="text-xs text-neutral-600 mt-1 max-w-xs truncate">
                              Admin: {rec.catatanAdmin}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {rec.fotoId ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModal({
                                  imageId: rec.fotoId!,
                                  title: `Foto Kebersihan · ${areaLabel}`,
                                  subtitle: `${rec.kasirNama} · ${rec.tanggalWib} · ${formatTimeWIB(rec.createdAt)} WIB`,
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-bold hover:bg-[#FFEB2B] whitespace-nowrap"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Lihat Foto</span>
                            </button>
                          ) : (
                            <span className="text-xs font-semibold text-neutral-400">
                              Tanpa foto
                            </span>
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
      </section>

      <AttendancePhotoModal
        imageId={photoModal?.imageId ?? null}
        title={photoModal?.title ?? 'Foto Bukti Kebersihan'}
        subtitle={photoModal?.subtitle}
        onClose={() => setPhotoModal(null)}
      />
    </div>
  );
}

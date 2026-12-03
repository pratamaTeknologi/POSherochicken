import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Camera, Check, Download, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { reviewCleanlinessAttendance } from '../../services/firestore';
import type {
  AppUser,
  Branch,
  CleanlinessArea,
  CleanlinessAttendanceRecord,
  CleanlinessReviewStatus,
} from '../../types/index';
import {
  buildCleanlinessKasirOptions,
  CLEANLINESS_AREA_OPTIONS,
  computeCleanlinessSummary,
  filterCleanlinessRecords,
  getCleanlinessAreaLabel,
  getCleanlinessReviewStatusLabel,
} from '../../utils/cleanliness';
import { exportCleanlinessToExcel } from '../../utils/excel';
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

interface CleanlinessPageProps {
  cleanlinessAttendances: CleanlinessAttendanceRecord[];
  branches: Branch[];
  users: AppUser[];
  actor: AppUser;
}

export function CleanlinessPage({
  cleanlinessAttendances,
  branches,
  users,
  actor,
}: CleanlinessPageProps) {
  const initialRange = getWIBDatePresetRange('7days');
  const [preset, setPreset] = useState<DatePreset>('7days');
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [kasirFilter, setKasirFilter] = useState<string>('ALL');
  const [areaFilter, setAreaFilter] = useState<'ALL' | CleanlinessArea>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CleanlinessReviewStatus>('ALL');

  const [photoModal, setPhotoModal] = useState<{
    imageId: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    record: CleanlinessAttendanceRecord;
    status: 'sesuai' | 'perlu_perbaikan';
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
    () => buildCleanlinessKasirOptions(cleanlinessAttendances, users, branchFilter),
    [cleanlinessAttendances, users, branchFilter]
  );

  const effectiveKasirFilter = useMemo(() => {
    if (kasirFilter === 'ALL') return 'ALL';
    return kasirOptions.some((opt) => opt.id === kasirFilter) ? kasirFilter : 'ALL';
  }, [kasirFilter, kasirOptions]);

  const totalNeedsImprovementGlobal = useMemo(
    () =>
      cleanlinessAttendances.filter((r) => r.statusTinjauan === 'perlu_perbaikan').length,
    [cleanlinessAttendances]
  );

  const filteredRecords = useMemo(
    () =>
      filterCleanlinessRecords(cleanlinessAttendances, {
        branchFilter,
        kasirFilter: effectiveKasirFilter,
        areaFilter,
        statusFilter,
        startDate,
        endDate,
      }),
    [
      cleanlinessAttendances,
      branchFilter,
      effectiveKasirFilter,
      areaFilter,
      statusFilter,
      startDate,
      endDate,
    ]
  );

  const summary = useMemo(
    () => computeCleanlinessSummary(filteredRecords),
    [filteredRecords]
  );

  const handleExportExcel = () => {
    exportCleanlinessToExcel(
      filteredRecords,
      branches,
      `absensi-kebersihan-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.xlsx`
    );
  };

  const openReviewModal = (
    record: CleanlinessAttendanceRecord,
    status: 'sesuai' | 'perlu_perbaikan'
  ) => {
    setReviewTarget({ record, status });
    setCatatanAdmin(record.catatanAdmin ?? '');
    setError('');
    setSuccess('');
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;

    setReviewing(true);
    setError('');
    try {
      await reviewCleanlinessAttendance({
        record: reviewTarget.record,
        status: reviewTarget.status,
        catatanAdmin,
        actor,
      });
      const areaLabel = getCleanlinessAreaLabel(
        reviewTarget.record.area,
        reviewTarget.record.areaLainnya
      );
      setSuccess(
        `Status kebersihan area ${areaLabel} (${reviewTarget.record.kasirNama}) diperbarui menjadi ${
          reviewTarget.status === 'sesuai' ? 'Sesuai Standar' : 'Perlu Perbaikan'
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

  const showOnlyNeedsImprovement = () => {
    setPreset('custom');
    setStartDate('');
    setEndDate('');
    setBranchFilter('ALL');
    setKasirFilter('ALL');
    setAreaFilter('ALL');
    setStatusFilter('perlu_perbaikan');
  };

  return (
    <div className="space-y-5">
      {/* Alert Banner for Needs Improvement Items */}
      {totalNeedsImprovementGlobal > 0 && statusFilter !== 'perlu_perbaikan' && (
        <div
          role="status"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#DD3010] shrink-0" />
            <span className="text-sm font-extrabold text-[#222222]">
              Ada {totalNeedsImprovementGlobal} laporan kebersihan ditandai Perlu Perbaikan.
            </span>
          </div>
          <button
            type="button"
            onClick={showOnlyNeedsImprovement}
            className="min-h-[38px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#222222] hover:bg-[#FFFDF5] whitespace-nowrap shrink-0"
          >
            Tampilkan Perlu Perbaikan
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
        title="Filter Kebersihan"
        ariaLabel="Filter Absensi Kebersihan"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          branchFilter === 'ALL'
            ? 'Semua Cabang'
            : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
          effectiveKasirFilter === 'ALL'
            ? 'Semua Kasir'
            : (kasirOptions.find((k) => k.id === effectiveKasirFilter)?.nama ?? 'Kasir Dipilih'),
          areaFilter === 'ALL' ? 'Semua Area' : getCleanlinessAreaLabel(areaFilter),
          statusFilter === 'ALL' ? 'Semua Status' : getCleanlinessReviewStatusLabel(statusFilter),
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={countActiveFilters([
          preset !== '7days',
          branchFilter !== 'ALL',
          effectiveKasirFilter !== 'ALL',
          areaFilter !== 'ALL',
          statusFilter !== 'ALL',
        ])}
        onReset={() => {
          setBranchFilter('ALL');
          setKasirFilter('ALL');
          setAreaFilter('ALL');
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
            <label htmlFor="clean-branch" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="clean-branch"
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
            <label htmlFor="clean-kasir" className="block text-xs font-bold text-neutral-600 mb-1">
              Pilih Kasir
            </label>
            <select
              id="clean-kasir"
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
            <label htmlFor="clean-area" className="block text-xs font-bold text-neutral-600 mb-1">
              Area Kebersihan
            </label>
            <select
              id="clean-area"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value as 'ALL' | CleanlinessArea)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Area</option>
              {CLEANLINESS_AREA_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="clean-status" className="block text-xs font-bold text-neutral-600 mb-1">
              Status Tinjauan
            </label>
            <select
              id="clean-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | CleanlinessReviewStatus)
              }
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Status</option>
              <option value="tercatat">Tercatat</option>
              <option value="sesuai">Sesuai Standar</option>
              <option value="perlu_perbaikan">Perlu Perbaikan</option>
            </select>
          </div>

          <div>
            <label htmlFor="clean-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="clean-start"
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
            <label htmlFor="clean-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="clean-end"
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
          <div className="text-xs font-bold text-neutral-600">Total Laporan Kebersihan</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {summary.totalReports}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            {summary.withPhotoCount} dengan foto · {summary.withoutPhotoCount} tanpa foto
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Tercatat (Belum Ditinjau)</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#D97706]">
            {summary.tercatatCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Siap ditinjau admin
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Sesuai Standar</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#16A34A]">
            {summary.sesuaiCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Memenuhi standar kebersihan
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Perlu Perbaikan</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {summary.perluPerbaikanCount}
          </div>
          <div className="mt-1 text-xs font-semibold text-neutral-600">
            Butuh tindak lanjut cabang
          </div>
        </div>
      </div>

      {/* Cleanliness Records Table */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-3">
          <h2 className="text-lg font-extrabold text-[#222222]">
            Belum Ada Laporan Kebersihan pada Filter Ini
          </h2>
          <p className="text-sm text-neutral-600">
            Laporan kebersihan area Dapur, Kasir, Meja Makan, Toilet, dan Lainnya dari kasir akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Tanggal & Jam (WIB)</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Kasir</th>
                  <th className="px-4 py-3 font-bold">Shift</th>
                  <th className="px-4 py-3 font-bold">Area & Catatan</th>
                  <th className="px-4 py-3 font-bold">Status Tinjauan</th>
                  <th className="px-4 py-3 font-bold">Foto Bukti</th>
                  <th className="px-4 py-3 font-bold text-right">Tinjau Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredRecords.map((rec) => {
                  const branchName =
                    branchMap.get(rec.branchId)?.nama || rec.branchNama || rec.branchId;
                  const areaLabel = getCleanlinessAreaLabel(rec.area, rec.areaLainnya);
                  return (
                    <tr key={rec.id} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-mono-num whitespace-nowrap">
                        <div className="font-bold text-[#222222]">{rec.tanggalWib}</div>
                        <div className="text-xs text-neutral-600">
                          {formatTimeWIB(rec.createdAt)} WIB
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{branchName}</td>
                      <td className="px-4 py-3 font-bold">{rec.kasirNama}</td>
                      <td className="px-4 py-3 text-xs font-bold whitespace-nowrap">
                        {getShiftShortLabel(rec.shift)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-[#222222] whitespace-nowrap">
                          {areaLabel}
                        </div>
                        {rec.catatan && (
                          <div className="text-xs text-neutral-700 mt-0.5 max-w-xs">
                            {rec.catatan}
                          </div>
                        )}
                        {rec.catatanAdmin && (
                          <div className="text-xs text-neutral-500 mt-0.5 max-w-xs">
                            Catatan Admin: {rec.catatanAdmin}
                          </div>
                        )}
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
                        {rec.ditinjauOleh && (
                          <div className="text-[11px] text-neutral-600 mt-1">
                            Oleh: {rec.ditinjauOleh}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {rec.fotoId ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModal({
                                imageId: rec.fotoId!,
                                title: `Foto Kebersihan · ${areaLabel}`,
                                subtitle: `${rec.kasirNama} (${branchName}) · ${rec.tanggalWib} · ${formatTimeWIB(rec.createdAt)} WIB`,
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
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {rec.statusTinjauan !== 'sesuai' && (
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec, 'sesuai')}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-2.5 py-1 text-xs font-extrabold text-white hover:opacity-90 whitespace-nowrap"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Sesuai</span>
                            </button>
                          )}
                          {rec.statusTinjauan !== 'perlu_perbaikan' && (
                            <button
                              type="button"
                              onClick={() => openReviewModal(rec, 'perlu_perbaikan')}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-2.5 py-1 text-xs font-extrabold text-white hover:opacity-90 whitespace-nowrap"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>Perlu Perbaikan</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Lazy-Loaded Cleanliness Photo Viewer Modal */}
      <AttendancePhotoModal
        imageId={photoModal?.imageId ?? null}
        title={photoModal?.title ?? 'Foto Bukti Kebersihan'}
        subtitle={photoModal?.subtitle}
        onClose={() => setPhotoModal(null)}
      />

      {/* Admin Review Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-cleanliness-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h3
                id="review-cleanliness-modal-title"
                className="text-lg font-extrabold text-[#222222]"
              >
                {reviewTarget.status === 'sesuai'
                  ? 'Tandai Kebersihan Sesuai Standar'
                  : 'Tandai Kebersihan Perlu Perbaikan'}
              </h3>
              <button
                type="button"
                onClick={() => !reviewing && setReviewTarget(null)}
                aria-label="Tutup modal tinjauan kebersihan"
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
                <span className="font-bold">Tanggal & Area:</span>{' '}
                {reviewTarget.record.tanggalWib} ·{' '}
                {getCleanlinessAreaLabel(
                  reviewTarget.record.area,
                  reviewTarget.record.areaLainnya
                )}
              </div>
              {reviewTarget.record.catatan && (
                <div>
                  <span className="font-bold">Catatan Kasir:</span>{' '}
                  {reviewTarget.record.catatan}
                </div>
              )}
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="review-cleanliness-admin-note"
                  className="block text-xs font-bold text-[#222222] mb-1"
                >
                  Catatan Tinjauan Admin (Opsional)
                </label>
                <textarea
                  id="review-cleanliness-admin-note"
                  rows={3}
                  maxLength={300}
                  value={catatanAdmin}
                  onChange={(e) => setCatatanAdmin(e.target.value)}
                  placeholder="Contoh: Area dapur bersih rapi / Mohon bersihkan ulang sudut wastafel"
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
                  className={`min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-5 py-2 text-sm font-extrabold text-white disabled:opacity-50 whitespace-nowrap ${
                    reviewTarget.status === 'sesuai'
                      ? 'bg-[#16A34A] hover:opacity-90'
                      : 'bg-[#DD3010] hover:opacity-90'
                  }`}
                >
                  {reviewing
                    ? 'Menyimpan...'
                    : reviewTarget.status === 'sesuai'
                      ? 'Ya, Tandai Sesuai'
                      : 'Ya, Tandai Perlu Perbaikan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

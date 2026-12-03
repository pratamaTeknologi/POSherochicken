import { useMemo, useState, type FormEvent } from 'react';
import { Ban, Download, Edit2, FileImage, Plus, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { cancelExpense, createExpense, getNotaImage, updateExpense } from '../../services/firestore';
import {
  EXPENSE_CATEGORIES,
  type AppUser,
  type Branch,
  type Expense,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from '../../types/index';
import type { CompressedImageResult } from '../../utils/compressImage';
import {
  formatAngka,
  formatDateWIB,
  formatRupiah,
  getWIBDatePresetRange,
  getWIBISODate,
  getWIBMonthStartISO,
  isTimestampInWIBDateRange,
  parseRupiahInput,
  toDate,
  type DatePreset,
} from '../../utils/format';
import { exportExpensesToExcel } from '../../utils/excel';
import {
  buildFilterSummaryText,
  countActiveFilters,
  formatFilterDateRangeSummary,
  getDatePresetLabel,
} from '../../utils/filterUi';
import { DatePresetSelector } from '../DatePresetSelector';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ImageUploader } from '../ImageUploader';
import { NotaViewerModal } from '../NotaViewerModal';

interface ExpenseManagementProps {
  expenses: Expense[];
  branches: Branch[];
  actor: AppUser;
}

export function ExpenseManagement({ expenses, branches, actor }: ExpenseManagementProps) {
  const todayIso = getWIBISODate(new Date());
  const monthStartIso = getWIBMonthStartISO(new Date());

  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState<string>(monthStartIso);
  const [endDate, setEndDate] = useState<string>(todayIso);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const range = getWIBDatePresetRange(next);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [formBranchId, setFormBranchId] = useState('');
  const [formTanggalIso, setFormTanggalIso] = useState(todayIso);
  const [formKategori, setFormKategori] = useState<ExpenseCategory>(EXPENSE_CATEGORIES[0]);
  const [formDeskripsi, setFormDeskripsi] = useState('');
  const [formNominalText, setFormNominalText] = useState('');
  const [formMetodeBayar, setFormMetodeBayar] = useState<ExpensePaymentMethod>('Tunai');
  const [formCatatan, setFormCatatan] = useState('');
  const [formNotaPreview, setFormNotaPreview] = useState('');
  const [formNotaImage, setFormNotaImage] = useState<CompressedImageResult | null>(null);
  const [formNotaAction, setFormNotaAction] = useState<'keep' | 'replace' | 'remove'>('keep');
  const [loadingExistingNota, setLoadingExistingNota] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [viewerNotaId, setViewerNotaId] = useState<string | null>(null);
  const [viewerTitle, setViewerTitle] = useState('');

  const [cancelTarget, setCancelTarget] = useState<Expense | null>(null);
  const [alasanBatal, setAlasanBatal] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (branchFilter !== 'ALL' && exp.branchId !== branchFilter) return false;
      if (categoryFilter !== 'ALL' && exp.kategori !== categoryFilter) return false;
      return isTimestampInWIBDateRange(exp.tanggal, startDate, endDate);
    });
  }, [expenses, branchFilter, categoryFilter, startDate, endDate]);

  const summary = useMemo(() => {
    let totalAktif = 0;
    let countAktif = 0;
    let countBatal = 0;
    for (const exp of filteredExpenses) {
      if (exp.status === 'aktif') {
        totalAktif += exp.nominal;
        countAktif += 1;
      } else {
        countBatal += 1;
      }
    }
    return { totalAktif, countAktif, countBatal };
  }, [filteredExpenses]);

  const openAddModal = () => {
    const defaultBranch =
      (branchFilter !== 'ALL' ? branchFilter : '') ||
      branches.find((b) => b.status === 'aktif')?.id ||
      branches[0]?.id ||
      '';
    setEditing(null);
    setFormBranchId(defaultBranch);
    setFormTanggalIso(getWIBISODate(new Date()));
    setFormKategori(EXPENSE_CATEGORIES[0]);
    setFormDeskripsi('');
    setFormNominalText('');
    setFormMetodeBayar('Tunai');
    setFormCatatan('');
    setFormNotaPreview('');
    setFormNotaImage(null);
    setFormNotaAction('keep');
    setLoadingExistingNota(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (exp: Expense) => {
    const dt = toDate(exp.tanggal);
    setEditing(exp);
    setFormBranchId(exp.branchId);
    setFormTanggalIso(dt ? getWIBISODate(dt) : todayIso);
    setFormKategori(exp.kategori);
    setFormDeskripsi(exp.deskripsi);
    setFormNominalText(formatAngka(exp.nominal));
    setFormMetodeBayar(exp.metodeBayar);
    setFormCatatan(exp.catatan ?? '');
    setFormNotaPreview('');
    setFormNotaImage(null);
    setFormNotaAction('keep');
    setFormError('');
    setModalOpen(true);

    if (exp.fotoNotaId) {
      setLoadingExistingNota(true);
      getNotaImage(exp.fotoNotaId)
        .then((img) => {
          if (img) {
            setFormNotaPreview(img.data);
          }
        })
        .catch(() => {
          // Non-blocking: admin can still keep or replace receipt
        })
        .finally(() => {
          setLoadingExistingNota(false);
        });
    } else {
      setLoadingExistingNota(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const nominal = parseRupiahInput(formNominalText);
    if (!formBranchId) {
      setFormError('Cabang wajib dipilih.');
      return;
    }
    if (!formTanggalIso) {
      setFormError('Tanggal pengeluaran wajib diisi.');
      return;
    }
    if (!formDeskripsi.trim()) {
      setFormError('Deskripsi pengeluaran wajib diisi.');
      return;
    }
    if (nominal <= 0) {
      setFormError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const notaChange =
          formNotaAction === 'replace' && formNotaImage
            ? { action: 'replace' as const, image: formNotaImage }
            : formNotaAction === 'remove'
            ? { action: 'remove' as const }
            : { action: 'keep' as const };
        await updateExpense(
          editing,
          {
            branchId: formBranchId,
            tanggalIso: formTanggalIso,
            kategori: formKategori,
            deskripsi: formDeskripsi,
            nominal,
            metodeBayar: formMetodeBayar,
            catatan: formCatatan,
            notaChange,
          },
          actor
        );
      } else {
        await createExpense(
          {
            branchId: formBranchId,
            tanggalIso: formTanggalIso,
            kategori: formKategori,
            deskripsi: formDeskripsi,
            nominal,
            metodeBayar: formMetodeBayar,
            catatan: formCatatan,
            notaImage: formNotaImage,
          },
          actor
        );
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCancelSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelError('');
    if (!alasanBatal.trim()) {
      setCancelError('Alasan pembatalan wajib diisi.');
      return;
    }

    setCancelling(true);
    try {
      await cancelExpense(cancelTarget, alasanBatal, actor);
      setCancelTarget(null);
      setAlasanBatal('');
    } catch (err) {
      setCancelError(getFirebaseErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const handleExportExcel = () => {
    exportExpensesToExcel(
      filteredExpenses,
      branches,
      `pengeluaran-hero-chicken-${startDate || 'all'}-${endDate || 'all'}.xlsx`
    );
  };

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-neutral-700">
          Catat dan pantau seluruh biaya operasional per cabang.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredExpenses.length === 0}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-bold text-[#222222] hover:bg-[#FFFDF5] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            disabled={branches.length === 0}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Pengeluaran</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <ExpandableFilterPanel
        title="Filter Pengeluaran"
        ariaLabel="Filter Pengeluaran"
        summary={buildFilterSummaryText([
          getDatePresetLabel(preset),
          branchFilter === 'ALL'
            ? 'Semua Cabang'
            : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
          categoryFilter === 'ALL' ? 'Semua Kategori' : categoryFilter,
          formatFilterDateRangeSummary(startDate, endDate),
        ])}
        activeCount={countActiveFilters([
          preset !== 'month',
          branchFilter !== 'ALL',
          categoryFilter !== 'ALL',
        ])}
        onReset={() => {
          setBranchFilter('ALL');
          setCategoryFilter('ALL');
          handleSelectPreset('month');
        }}
        quickSlot={<DatePresetSelector value={preset} onChange={handleSelectPreset} />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="exp-filter-branch" className="block text-xs font-bold text-neutral-600 mb-1">
              Cabang
            </label>
            <select
              id="exp-filter-branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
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
            <label htmlFor="exp-filter-cat" className="block text-xs font-bold text-neutral-600 mb-1">
              Kategori
            </label>
            <select
              id="exp-filter-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="ALL">Semua Kategori</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-filter-start" className="block text-xs font-bold text-neutral-600 mb-1">
              Dari Tanggal (WIB)
            </label>
            <input
              id="exp-filter-start"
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
            <label htmlFor="exp-filter-end" className="block text-xs font-bold text-neutral-600 mb-1">
              Sampai Tanggal (WIB)
            </label>
            <input
              id="exp-filter-end"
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

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Total Pengeluaran (Aktif)</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#DD3010]">
            {formatRupiah(summary.totalAktif)}
          </div>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Catatan Aktif</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#16A34A]">
            {summary.countAktif}
          </div>
        </div>
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="text-xs font-bold text-neutral-600">Pengeluaran Dibatalkan</div>
          <div className="mt-1.5 text-2xl font-extrabold font-mono-num text-[#222222]">
            {summary.countBatal}
          </div>
        </div>
      </div>

      {/* Table or Empty State */}
      {branches.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Belum ada cabang</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Tambahkan cabang terlebih dahulu di menu Kelola Cabang sebelum mencatat pengeluaran.
          </p>
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">
            {expenses.length === 0
              ? 'Belum ada pengeluaran. Klik Tambah Pengeluaran untuk mulai'
              : 'Tidak ada pengeluaran pada filter ini'}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 mb-5">
            {expenses.length === 0
              ? 'Catat pembelian bahan baku, gaji, listrik, atau biaya cabang lainnya.'
              : 'Ubah filter cabang, kategori, atau rentang tanggal untuk melihat catatan lain.'}
          </p>
          {expenses.length === 0 && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222]"
            >
              <Plus className="h-5 w-5" />
              <span>Tambah Pengeluaran</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Tanggal (WIB)</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Kategori</th>
                  <th className="px-4 py-3 font-bold">Deskripsi</th>
                  <th className="px-4 py-3 font-bold">Metode</th>
                  <th className="px-4 py-3 font-bold text-right">Nominal</th>
                  <th className="px-4 py-3 font-bold">Dicatat Oleh</th>
                  <th className="px-4 py-3 font-bold">Nota</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredExpenses.map((exp) => {
                  const branch = branchMap.get(exp.branchId);
                  const cancelled = exp.status === 'dibatalkan';
                  return (
                    <tr
                      key={exp.id}
                      className={cancelled ? 'bg-neutral-50' : 'hover:bg-[#FFFDF5]'}
                    >
                      <td className="px-4 py-3 font-mono-num text-xs font-bold whitespace-nowrap">
                        {formatDateWIB(exp.tanggal)}
                      </td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        {branch ? branch.nama : exp.branchId}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-block rounded border-[0.4px] border-[#222222] bg-[#FFFDF5] px-2 py-0.5 text-xs font-bold">
                          {exp.kategori}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className={cancelled ? 'line-through text-neutral-500 font-semibold' : 'font-bold text-[#222222]'}>
                          {exp.deskripsi}
                        </div>
                        {exp.catatan && (
                          <div className="text-xs text-neutral-600 mt-0.5">
                            {exp.catatan}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{exp.metodeBayar}</td>
                      <td
                        className={`px-4 py-3 font-mono-num text-right font-extrabold whitespace-nowrap ${
                          cancelled ? 'line-through text-neutral-500' : 'text-[#222222]'
                        }`}
                      >
                        {formatRupiah(exp.nominal)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                        {exp.dibuatOlehNama}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {exp.fotoNotaId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setViewerTitle(`Nota: ${exp.deskripsi}`);
                              setViewerNotaId(exp.fotoNotaId!);
                            }}
                            aria-label={`Lihat Nota ${exp.deskripsi}`}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-2.5 py-1 text-xs font-extrabold text-[#222222] hover:bg-[#FFEB2B]"
                          >
                            <FileImage className="h-3.5 w-3.5" />
                            <span>Lihat Nota</span>
                          </button>
                        ) : (
                          <span className="text-xs text-neutral-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${
                            cancelled
                              ? 'bg-[#DD3010] text-white'
                              : 'bg-[#16A34A] text-white'
                          }`}
                        >
                          {cancelled ? 'Dibatalkan' : 'Aktif'}
                        </span>
                        {cancelled && exp.alasanBatal && (
                          <div className="mt-1 text-xs text-[#DD3010] font-semibold">
                            {exp.alasanBatal}
                            {exp.dibatalkanOleh ? ` (${exp.dibatalkanOleh})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {exp.status === 'aktif' && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(exp)}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(exp);
                                setAlasanBatal('');
                                setCancelError('');
                              }}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-1 text-xs font-bold text-white hover:bg-[#b8260b]"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Batalkan</span>
                            </button>
                          </div>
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

      {/* Add/Edit Expense Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[90vh] overflow-y-auto shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="expense-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editing ? 'Ubah Pengeluaran' : 'Tambah Pengeluaran'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-exp-branch" className="block text-sm font-bold mb-1">
                    Cabang
                  </label>
                  <select
                    id="admin-exp-branch"
                    value={formBranchId}
                    onChange={(e) => setFormBranchId(e.target.value)}
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama} ({b.kode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-exp-date" className="block text-sm font-bold mb-1">
                    Tanggal (WIB)
                  </label>
                  <input
                    id="admin-exp-date"
                    type="date"
                    required
                    value={formTanggalIso}
                    onChange={(e) => setFormTanggalIso(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-exp-cat" className="block text-sm font-bold mb-1">
                  Kategori
                </label>
                <select
                  id="admin-exp-cat"
                  value={formKategori}
                  onChange={(e) => setFormKategori(e.target.value as ExpenseCategory)}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm font-bold"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="admin-exp-desc" className="block text-sm font-bold mb-1">
                  Deskripsi (Wajib)
                </label>
                <input
                  id="admin-exp-desc"
                  type="text"
                  required
                  maxLength={200}
                  value={formDeskripsi}
                  onChange={(e) => setFormDeskripsi(e.target.value)}
                  placeholder="Contoh: Beli minyak goreng 10 liter"
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="admin-exp-nominal" className="block text-sm font-bold mb-1">
                    Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-extrabold text-neutral-600">
                      Rp
                    </span>
                    <input
                      id="admin-exp-nominal"
                      type="text"
                      inputMode="numeric"
                      required
                      value={formNominalText}
                      onChange={(e) => {
                        const num = parseRupiahInput(e.target.value);
                        setFormNominalText(num > 0 ? formatAngka(num) : '');
                      }}
                      placeholder="15.000"
                      className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white pl-10 pr-3.5 py-2 text-base font-mono-num font-extrabold"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-bold mb-1">Metode Bayar</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Tunai', 'Transfer'] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setFormMetodeBayar(method)}
                        className={`min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3 py-2 text-sm font-extrabold ${
                          formMetodeBayar === method
                            ? 'bg-[#FFEB2B] text-[#222222]'
                            : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="admin-exp-note" className="block text-sm font-bold mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  id="admin-exp-note"
                  type="text"
                  maxLength={300}
                  value={formCatatan}
                  onChange={(e) => setFormCatatan(e.target.value)}
                  placeholder="Contoh: Nota supplier resmi"
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                {loadingExistingNota ? (
                  <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-3.5 py-2.5 text-xs font-extrabold text-[#222222]">
                    Memuat foto nota tersimpan...
                  </div>
                ) : (
                  <ImageUploader
                    jenis="nota"
                    value={formNotaPreview}
                    onChange={(res) => {
                      if (res) {
                        setFormNotaPreview(res.dataUrl);
                        setFormNotaImage(res);
                        setFormNotaAction('replace');
                      } else {
                        setFormNotaPreview('');
                        setFormNotaImage(null);
                        setFormNotaAction(editing?.fotoNotaId ? 'remove' : 'keep');
                      }
                    }}
                    label="Foto Nota (Opsional)"
                    disabled={saving}
                  />
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Expense Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-exp-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="cancel-exp-title" className="text-xl font-extrabold text-[#222222]">
                Batalkan Pengeluaran
              </h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-neutral-700 mb-4">
              Pengeluaran <strong>{cancelTarget.deskripsi}</strong> sebesar{' '}
              <strong>{formatRupiah(cancelTarget.nominal)}</strong> akan ditandai{' '}
              <strong>dibatalkan</strong> dan tidak dihitung ke total pengeluaran atau laporan laba rugi.
            </p>

            {cancelError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {cancelError}
              </div>
            )}

            <form onSubmit={handleCancelSubmit} className="space-y-4">
              <div>
                <label htmlFor="cancel-exp-reason" className="block text-sm font-bold mb-1">
                  Alasan Pembatalan (Wajib)
                </label>
                <textarea
                  id="cancel-exp-reason"
                  rows={3}
                  required
                  value={alasanBatal}
                  onChange={(e) => setAlasanBatal(e.target.value)}
                  placeholder="Contoh: Salah input nominal atau tercatat ganda"
                  className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  disabled={cancelling}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-5 py-2 font-extrabold text-white hover:bg-[#b8260b] disabled:opacity-50"
                >
                  {cancelling ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <NotaViewerModal
        fotoNotaId={viewerNotaId}
        title={viewerTitle}
        onClose={() => setViewerNotaId(null)}
      />
    </div>
  );
}

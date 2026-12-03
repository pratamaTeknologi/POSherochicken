import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, FileImage, Info, PlusCircle, ReceiptText } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { createExpense } from '../../services/firestore';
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
  getWIBISODate,
  isTimestampInWIBDateRange,
  parseRupiahInput,
} from '../../utils/format';
import { buildFilterSummaryText } from '../../utils/filterUi';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ImageUploader } from '../ImageUploader';
import { NotaViewerModal } from '../NotaViewerModal';

interface KasirExpensesProps {
  expenses: Expense[];
  branch: Branch;
  kasir: AppUser;
}

export function KasirExpenses({ expenses, branch, kasir }: KasirExpensesProps) {
  const todayIso = getWIBISODate(new Date());
  const todayLabel = formatDateWIB(new Date());

  const [kategori, setKategori] = useState<ExpenseCategory>(EXPENSE_CATEGORIES[0]);
  const [deskripsi, setDeskripsi] = useState('');
  const [nominalText, setNominalText] = useState('');
  const [metodeBayar, setMetodeBayar] = useState<ExpensePaymentMethod>('Tunai');
  const [catatan, setCatatan] = useState('');
  const [notaImage, setNotaImage] = useState<CompressedImageResult | null>(null);
  const [viewerNotaId, setViewerNotaId] = useState<string | null>(null);
  const [viewerTitle, setViewerTitle] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ExpenseCategory>('ALL');

  const todayExpenses = useMemo(() => {
    return expenses.filter(
      (exp) =>
        exp.branchId === branch.id &&
        isTimestampInWIBDateRange(exp.tanggal, todayIso, todayIso)
    );
  }, [expenses, branch.id, todayIso]);

  const filteredTodayExpenses = useMemo(() => {
    if (categoryFilter === 'ALL') return todayExpenses;
    return todayExpenses.filter((exp) => exp.kategori === categoryFilter);
  }, [todayExpenses, categoryFilter]);

  const todayTotal = useMemo(() => {
    return todayExpenses
      .filter((exp) => exp.status === 'aktif')
      .reduce((sum, exp) => sum + exp.nominal, 0);
  }, [todayExpenses]);

  const handleNominalChange = (raw: string) => {
    const num = parseRupiahInput(raw);
    setNominalText(num > 0 ? formatAngka(num) : '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedNotice('');

    const nominal = parseRupiahInput(nominalText);
    if (!deskripsi.trim()) {
      setError('Deskripsi pengeluaran wajib diisi.');
      return;
    }
    if (nominal <= 0) {
      setError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    try {
      await createExpense(
        {
          branchId: branch.id,
          tanggalIso: getWIBISODate(new Date()),
          kategori,
          deskripsi,
          nominal,
          metodeBayar,
          catatan,
          notaImage,
        },
        kasir
      );
      setDeskripsi('');
      setNominalText('');
      setCatatan('');
      setMetodeBayar('Tunai');
      setNotaImage(null);
      setSavedNotice('Pengeluaran tersimpan');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Expense Entry Form */}
      <section className="lg:col-span-5 rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex items-center gap-2 border-b-[0.4px] border-[#222222] pb-3 mb-4">
          <PlusCircle className="h-5 w-5 text-[#222222]" />
          <h2 className="text-lg font-extrabold text-[#222222]">Catat Pengeluaran</h2>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] px-3 py-2">
            <div className="text-xs font-bold text-neutral-600">Cabang</div>
            <div className="text-sm font-extrabold text-[#222222] truncate">{branch.nama}</div>
          </div>
          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] px-3 py-2">
            <div className="text-xs font-bold text-neutral-600">Tanggal (Otomatis Hari Ini)</div>
            <div className="text-sm font-extrabold text-[#222222]">{todayLabel}</div>
          </div>
        </div>

        {savedNotice && (
          <div
            role="status"
            className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-3.5 py-2.5 text-sm font-extrabold text-white flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="kasir-exp-kategori" className="block text-sm font-bold mb-1">
              Kategori
            </label>
            <select
              id="kasir-exp-kategori"
              value={kategori}
              onChange={(e) => setKategori(e.target.value as ExpenseCategory)}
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
            <label htmlFor="kasir-exp-deskripsi" className="block text-sm font-bold mb-1">
              Deskripsi (Wajib)
            </label>
            <input
              id="kasir-exp-deskripsi"
              type="text"
              required
              maxLength={200}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Contoh: Beli cabai rawit 3 kg"
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm font-semibold"
            />
          </div>

          <div>
            <label htmlFor="kasir-exp-nominal" className="block text-sm font-bold mb-1">
              Nominal (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-extrabold text-neutral-600">
                Rp
              </span>
              <input
                id="kasir-exp-nominal"
                type="text"
                inputMode="numeric"
                required
                value={nominalText}
                onChange={(e) => handleNominalChange(e.target.value)}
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
                  onClick={() => setMetodeBayar(method)}
                  className={`min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3 py-2 text-sm font-extrabold ${
                    metodeBayar === method
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="kasir-exp-catatan" className="block text-sm font-bold mb-1">
              Catatan (Opsional)
            </label>
            <input
              id="kasir-exp-catatan"
              type="text"
              maxLength={300}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Nota pasar pagi"
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-sm"
            />
          </div>

          <ImageUploader
            jenis="nota"
            value={notaImage?.dataUrl ?? ''}
            onChange={setNotaImage}
            label="Foto Nota (Opsional)"
            disabled={saving}
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-base font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengeluaran'}
          </button>
        </form>
      </section>

      {/* Right: Today's Branch Expense List */}
      <section className="lg:col-span-7 space-y-4">
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-neutral-600">
              Total Pengeluaran Hari Ini ({branch.nama})
            </div>
            <div className="mt-1 text-2xl font-extrabold font-mono-num text-[#DD3010]">
              {formatRupiah(todayTotal)}
            </div>
          </div>
          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] px-3 py-2 text-xs font-bold text-[#222222] flex items-center gap-2 max-w-xs">
            <Info className="h-4 w-4 shrink-0 text-[#222222]" />
            <span>Jika ada salah input pengeluaran, hubungi admin untuk perbaikan atau pembatalan.</span>
          </div>
        </div>

        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <ReceiptText className="h-5 w-5 text-[#222222]" />
              <h2 className="text-lg font-extrabold text-[#222222]">
                Daftar Pengeluaran Hari Ini
              </h2>
            </div>
            <span className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-2.5 py-0.5 text-xs font-extrabold">
              {todayExpenses.length} Catatan
            </span>
          </div>

          {todayExpenses.length > 0 && (
            <div className="mb-4">
              <ExpandableFilterPanel
                title="Filter Kategori"
                ariaLabel="Filter Pengeluaran Hari Ini"
                summary={buildFilterSummaryText([
                  categoryFilter === 'ALL' ? 'Semua Kategori' : categoryFilter,
                  `${filteredTodayExpenses.length} catatan`,
                ])}
                activeCount={categoryFilter !== 'ALL' ? 1 : 0}
                onReset={() => setCategoryFilter('ALL')}
              >
                <div>
                  <label
                    htmlFor="kasir-exp-filter-cat"
                    className="block text-xs font-bold text-neutral-600 mb-1"
                  >
                    Kategori Pengeluaran
                  </label>
                  <select
                    id="kasir-exp-filter-cat"
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as 'ALL' | ExpenseCategory)
                    }
                    className="w-full sm:w-64 min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-sm font-bold"
                  >
                    <option value="ALL">Semua Kategori</option>
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </ExpandableFilterPanel>
            </div>
          )}

          {todayExpenses.length === 0 ? (
            <div className="py-10 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-base font-extrabold text-[#222222]">
                Belum ada pengeluaran hari ini
              </p>
              <p className="mt-1 text-sm text-neutral-600">
                Isi form Catat Pengeluaran di samping untuk mencatat biaya operasional cabang.
              </p>
            </div>
          ) : filteredTodayExpenses.length === 0 ? (
            <div className="py-10 text-center border-[0.4px] border-dashed border-neutral-300 rounded-lg bg-[#FFFDF5]">
              <p className="text-base font-extrabold text-[#222222]">
                Tidak ada pengeluaran di kategori ini
              </p>
              <p className="mt-1 text-sm text-neutral-600">
                Ubah atau reset filter kategori untuk melihat pengeluaran lainnya hari ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTodayExpenses.map((exp) => {
                const cancelled = exp.status === 'dibatalkan';
                return (
                  <div
                    key={exp.id}
                    className={`rounded-lg border-[0.4px] border-[#222222] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                      cancelled ? 'bg-neutral-100' : 'bg-[#FFFDF5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border-[0.4px] border-[#222222] bg-white px-2 py-0.5 text-xs font-extrabold">
                          {exp.kategori}
                        </span>
                        <span className="rounded border-[0.4px] border-[#222222] bg-[#FFEB2B] px-2 py-0.5 text-xs font-extrabold">
                          {exp.metodeBayar}
                        </span>
                        {cancelled && (
                          <span className="rounded border-[0.4px] border-[#222222] bg-[#DD3010] px-2 py-0.5 text-xs font-extrabold text-white">
                            Dibatalkan
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1.5 font-bold text-sm ${
                          cancelled ? 'line-through text-neutral-500' : 'text-[#222222]'
                        }`}
                      >
                        {exp.deskripsi}
                      </div>
                      {exp.catatan && (
                        <div className="text-xs text-neutral-600 mt-0.5">
                          Catatan: {exp.catatan}
                        </div>
                      )}
                      {cancelled && exp.alasanBatal && (
                        <div className="text-xs font-semibold text-[#DD3010] mt-0.5">
                          Alasan batal: {exp.alasanBatal}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {exp.fotoNotaId && (
                        <button
                          type="button"
                          onClick={() => {
                            setViewerTitle(`Nota: ${exp.deskripsi}`);
                            setViewerNotaId(exp.fotoNotaId!);
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-extrabold text-[#222222] hover:bg-[#FFEB2B]"
                        >
                          <FileImage className="h-3.5 w-3.5" />
                          <span>Lihat Nota</span>
                        </button>
                      )}
                      <div
                        className={`text-base font-mono-num font-extrabold whitespace-nowrap ${
                          cancelled ? 'line-through text-neutral-500' : 'text-[#222222]'
                        }`}
                      >
                        {formatRupiah(exp.nominal)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <NotaViewerModal
        fotoNotaId={viewerNotaId}
        title={viewerTitle}
        onClose={() => setViewerNotaId(null)}
      />
    </div>
  );
}

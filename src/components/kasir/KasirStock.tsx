import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { saveStockItem } from '../../services/firestore';
import type { AppUser, Branch, StockItem, StockStatus } from '../../types/index';
import { formatDateTimeWIB } from '../../utils/format';
import { buildFilterSummaryText } from '../../utils/filterUi';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';

interface KasirStockProps {
  stocks: StockItem[];
  branch: Branch;
  kasir: AppUser;
}

const STATUS_STYLE: Record<StockStatus, { label: string; badgeClass: string }> = {
  aman: { label: 'Aman', badgeClass: 'bg-[#16A34A] text-white' },
  menipis: { label: 'Menipis', badgeClass: 'bg-[#FFEB2B] text-[#222222]' },
  habis: { label: 'Habis', badgeClass: 'bg-[#DD3010] text-white' },
};

export function KasirStock({ stocks, branch, kasir }: KasirStockProps) {
  const branchStocks = useMemo(
    () => stocks.filter((s) => s.branchId === branch.id),
    [stocks, branch.id]
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');

  const filteredStocks = useMemo(() => {
    if (statusFilter === 'ALL') return branchStocks;
    return branchStocks.filter((s) => s.status === statusFilter);
  }, [branchStocks, statusFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [namaBahan, setNamaBahan] = useState('');
  const [jumlah, setJumlah] = useState('0');
  const [satuan, setSatuan] = useState('kg');
  const [status, setStatus] = useState<StockStatus>('aman');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const openAdd = () => {
    setEditingItem(null);
    setNamaBahan('');
    setJumlah('1');
    setSatuan('kg');
    setStatus('aman');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (item: StockItem) => {
    setEditingItem(item);
    setNamaBahan(item.namaBahan);
    setJumlah(String(item.jumlah));
    setSatuan(item.satuan);
    setStatus(item.status);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numJumlah = Number(jumlah);
    if (!namaBahan.trim()) {
      setError('Nama bahan wajib diisi.');
      return;
    }
    if (!satuan.trim()) {
      setError('Satuan wajib diisi.');
      return;
    }
    if (!Number.isFinite(numJumlah) || numJumlah < 0) {
      setError('Jumlah harus berupa angka 0 atau lebih.');
      return;
    }

    setSaving(true);
    try {
      await saveStockItem(
        {
          id: editingItem?.id,
          branchId: branch.id,
          namaBahan,
          jumlah: numJumlah,
          satuan,
          status,
        },
        kasir
      );
      setModalOpen(false);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#222222]">Stok Bahan Baku — {branch.nama}</h1>
          <p className="text-sm text-neutral-600">
            Laporkan kondisi stok agar admin pusat bisa memantau ketersediaan bahan.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
        >
          <Plus className="h-5 w-5" />
          <span>Tambah Bahan Baku</span>
        </button>
      </div>

      {branchStocks.length > 0 && (
        <ExpandableFilterPanel
          title="Filter Stok"
          ariaLabel="Filter Status Stok Cabang"
          summary={buildFilterSummaryText([
            statusFilter === 'ALL' ? 'Semua Status' : STATUS_STYLE[statusFilter].label,
            `${filteredStocks.length} bahan`,
          ])}
          activeCount={statusFilter !== 'ALL' ? 1 : 0}
          onReset={() => setStatusFilter('ALL')}
        >
          <div>
            <div className="text-xs font-bold text-neutral-600 mb-2">Status Stok</div>
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'habis', 'menipis', 'aman'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-4 py-1.5 text-sm font-bold whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {st === 'ALL' ? 'Semua Status' : STATUS_STYLE[st].label}
                </button>
              ))}
            </div>
          </div>
        </ExpandableFilterPanel>
      )}

      {branchStocks.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Belum Ada Data Stok</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Klik Tambah Bahan Baku untuk mulai mencatat stok ayam, cabai, minyak, atau kemasan.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-5 min-h-[48px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222]"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Bahan Baku</span>
          </button>
        </div>
      ) : filteredStocks.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Tidak ada bahan dengan status ini</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Ubah atau reset filter status untuk melihat seluruh bahan baku cabang.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStocks.map((item) => {
            const st = STATUS_STYLE[item.status];
            return (
              <div
                key={item.id}
                className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-4 flex flex-col justify-between gap-3 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#222222]">{item.namaBahan}</h2>
                    <div className="mt-1 font-mono-num text-xl font-extrabold text-[#222222]">
                      {item.jumlah} {item.satuan}
                    </div>
                  </div>
                  <span
                    className={`rounded-lg border-[0.4px] border-[#222222] px-3 py-1 text-xs font-extrabold ${st.badgeClass}`}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t-[0.4px] border-neutral-100">
                  <span className="font-mono-num text-xs text-neutral-500">
                    {formatDateTimeWIB(item.updatedAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-extrabold hover:bg-[#FFEB2B]"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Update</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="stock-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editingItem ? 'Update Stok Bahan' : 'Tambah Bahan Baku'}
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

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="stock-nama" className="block text-sm font-bold mb-1">
                  Nama Bahan Baku
                </label>
                <input
                  id="stock-nama"
                  type="text"
                  value={namaBahan}
                  onChange={(e) => setNamaBahan(e.target.value)}
                  placeholder="Contoh: Ayam Potong"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stock-jumlah" className="block text-sm font-bold mb-1">
                    Jumlah
                  </label>
                  <input
                    id="stock-jumlah"
                    type="number"
                    min="0"
                    step="any"
                    value={jumlah}
                    onChange={(e) => setJumlah(e.target.value)}
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="stock-satuan" className="block text-sm font-bold mb-1">
                    Satuan
                  </label>
                  <input
                    id="stock-satuan"
                    type="text"
                    value={satuan}
                    onChange={(e) => setSatuan(e.target.value)}
                    placeholder="kg / liter / pcs"
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <div className="text-sm font-bold mb-2">Status Stok</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['aman', 'menipis', 'habis'] as StockStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`min-h-[48px] rounded-lg border-[0.4px] border-[#222222] text-sm font-extrabold ${
                        status === st ? STATUS_STYLE[st].badgeClass : 'bg-white text-[#222222]'
                      }`}
                    >
                      {STATUS_STYLE[st].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-white font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] font-extrabold hover:bg-[#FFB81C] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

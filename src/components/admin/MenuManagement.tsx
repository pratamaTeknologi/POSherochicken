import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { deleteMenu, saveMenu, toggleMenuAvailability } from '../../services/firestore';
import type { AppUser, MenuItem } from '../../types/index';
import { formatAngka, formatRupiah, parseRupiahInput } from '../../utils/format';
import { buildFilterSummaryText } from '../../utils/filterUi';
import { calcMargin, FOOD_COST_WARNING_PCT } from '../../utils/hpp';
import { ConfirmModal } from '../ConfirmModal';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ImageUploader } from '../ImageUploader';

interface MenuManagementProps {
  menus: MenuItem[];
  actor: AppUser;
}

const DEFAULT_CATEGORIES = ['Ayam Geprek', 'Paket Hemat', 'Minuman', 'Tambahan'];
const ALL_SPICY_LEVELS = ['Level 0', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];

export function MenuManagement({ menus, actor }: MenuManagementProps) {
  const [filterKategori, setFilterKategori] = useState<string>('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);

  const [nama, setNama] = useState('');
  const [kategori, setKategori] = useState('Ayam Geprek');
  const [customKategori, setCustomKategori] = useState('');
  const [hargaText, setHargaText] = useState('');
  const [hasSpicyLevels, setHasSpicyLevels] = useState(true);
  const [selectedLevels, setSelectedLevels] = useState<string[]>(ALL_SPICY_LEVELS);
  const [tersedia, setTersedia] = useState(true);
  const [foto, setFoto] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(menus.map((m) => m.kategori));
    return ['Semua', ...Array.from(set).sort()];
  }, [menus]);

  const filteredMenus = useMemo(() => {
    if (filterKategori === 'Semua') return menus;
    return menus.filter((m) => m.kategori === filterKategori);
  }, [menus, filterKategori]);

  const openAddModal = () => {
    setEditingMenu(null);
    setNama('');
    setKategori('Ayam Geprek');
    setCustomKategori('');
    setHargaText('');
    setHasSpicyLevels(true);
    setSelectedLevels(ALL_SPICY_LEVELS);
    setTersedia(true);
    setFoto('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (menu: MenuItem) => {
    setEditingMenu(menu);
    setNama(menu.nama);
    if (DEFAULT_CATEGORIES.includes(menu.kategori)) {
      setKategori(menu.kategori);
      setCustomKategori('');
    } else {
      setKategori('__custom__');
      setCustomKategori(menu.kategori);
    }
    setHargaText(formatAngka(menu.harga));
    const hasLevels = menu.levelPedasTersedia && menu.levelPedasTersedia.length > 0;
    setHasSpicyLevels(hasLevels);
    setSelectedLevels(hasLevels ? menu.levelPedasTersedia : ALL_SPICY_LEVELS);
    setTersedia(menu.tersedia);
    setFoto(menu.foto || '');
    setError('');
    setModalOpen(true);
  };

  const toggleLevel = (lvl: string) => {
    setSelectedLevels((prev) =>
      prev.includes(lvl) ? prev.filter((item) => item !== lvl) : [...prev, lvl]
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const finalKategori = kategori === '__custom__' ? customKategori.trim() : kategori;
    const hargaNumber = parseRupiahInput(hargaText);

    if (!nama.trim()) {
      setError('Nama menu wajib diisi.');
      return;
    }
    if (!finalKategori) {
      setError('Kategori menu wajib diisi.');
      return;
    }
    if (hargaNumber <= 0) {
      setError('Harga harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    try {
      await saveMenu(
        {
          id: editingMenu?.id,
          nama,
          kategori: finalKategori,
          harga: hargaNumber,
          levelPedasTersedia: hasSpicyLevels ? selectedLevels : [],
          tersedia,
          foto,
          previousHarga: editingMenu?.harga,
        },
        actor
      );
      setModalOpen(false);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMenu(deleteTarget, actor);
      setDeleteTarget(null);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {menus.length > 0 ? (
        <ExpandableFilterPanel
          title="Filter Menu"
          ariaLabel="Filter Kategori Menu"
          summary={buildFilterSummaryText([
            filterKategori === 'Semua' ? 'Semua Kategori' : filterKategori,
            `${filteredMenus.length} menu`,
          ])}
          activeCount={filterKategori !== 'Semua' ? 1 : 0}
          onReset={() => setFilterKategori('Semua')}
          headerActions={
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Menu</span>
            </button>
          }
        >
          <div>
            <div className="text-xs font-bold text-neutral-600 mb-2">Kategori Menu</div>
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterKategori(cat)}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-sm font-bold whitespace-nowrap ${
                    filterKategori === cat
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </ExpandableFilterPanel>
      ) : (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap shrink-0"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Menu</span>
          </button>
        </div>
      )}

      {menus.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-xl font-extrabold text-[#222222]">Belum ada menu</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Belum ada menu. Klik Tambah Menu untuk mulai menambahkan daftar makanan dan minuman.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Menu</span>
          </button>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Nama Menu</th>
                  <th className="px-4 py-3 font-bold">Kategori</th>
                  <th className="px-4 py-3 font-bold text-right">Harga</th>
                  <th className="px-4 py-3 font-bold text-right">HPP / Margin</th>
                  <th className="px-4 py-3 font-bold">Level Pedas</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredMenus.map((menu) => (
                  <tr key={menu.id} className="hover:bg-[#FFFDF5]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {menu.foto ? (
                          <img
                            src={menu.foto}
                            alt={menu.nama}
                            loading="lazy"
                            className="w-12 h-9 shrink-0 rounded border-[0.4px] border-[#222222] object-cover bg-white"
                          />
                        ) : (
                          <div className="w-12 h-9 shrink-0 rounded border-[0.4px] border-[#222222] bg-[#FFEB2B] flex items-center justify-center font-extrabold text-sm text-[#222222]">
                            {menu.nama.trim().charAt(0).toUpperCase() || 'M'}
                          </div>
                        )}
                        <span className="font-extrabold text-[#222222]">{menu.nama}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-neutral-700 font-semibold">{menu.kategori}</td>
                    <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#222222]">
                      {formatRupiah(menu.harga)}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right whitespace-nowrap">
                      {typeof menu.hpp === 'number' && (menu.resep?.length ?? 0) > 0 ? (
                        (() => {
                          const m = calcMargin(menu.harga, menu.hpp);
                          return (
                            <>
                              <div className="font-bold text-[#222222]">{formatRupiah(menu.hpp)}</div>
                              <div
                                className={`text-xs font-bold ${
                                  m.foodCostPct > FOOD_COST_WARNING_PCT || m.marginRp < 0
                                    ? 'text-[#DD3010]'
                                    : 'text-[#16A34A]'
                                }`}
                              >
                                Margin {m.marginPct}%
                              </div>
                            </>
                          );
                        })()
                      ) : (
                        <span className="text-xs font-bold text-neutral-500">Belum ada resep</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-neutral-700">
                      {menu.levelPedasTersedia?.length
                        ? menu.levelPedasTersedia.join(', ')
                        : 'Tidak ada'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleMenuAvailability(menu, actor)}
                        className={`min-h-[34px] rounded-lg border-[0.4px] border-[#222222] px-3 py-1 text-xs font-extrabold whitespace-nowrap ${
                          menu.tersedia
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-[#DD3010] text-white'
                        }`}
                      >
                        {menu.tersedia ? 'Tersedia' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(menu)}
                          aria-label={`Edit ${menu.nama}`}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold text-[#222222] hover:bg-[#FFEB2B]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(menu)}
                          aria-label={`Hapus ${menu.nama}`}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-1 text-xs font-bold text-white hover:bg-[#b8260b]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Menu Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="menu-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[90vh] overflow-y-auto shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="menu-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editingMenu ? 'Edit Menu' : 'Tambah Menu Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5 text-[#222222]"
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
              <ImageUploader
                jenis="menu"
                value={foto}
                onChange={(res) => setFoto(res ? res.dataUrl : '')}
                label="Foto Menu (Opsional)"
                disabled={saving}
              />

              <div>
                <label htmlFor="menu-nama" className="block text-sm font-bold mb-1">
                  Nama Menu
                </label>
                <input
                  id="menu-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Paket Geprek Komplit"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div>
                <label htmlFor="menu-kategori" className="block text-sm font-bold mb-1">
                  Kategori
                </label>
                <select
                  id="menu-kategori"
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base"
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">Kategori Lainnya...</option>
                </select>
              </div>

              {kategori === '__custom__' && (
                <div>
                  <label htmlFor="menu-custom-kategori" className="block text-sm font-bold mb-1">
                    Nama Kategori Baru
                  </label>
                  <input
                    id="menu-custom-kategori"
                    type="text"
                    value={customKategori}
                    onChange={(e) => setCustomKategori(e.target.value)}
                    placeholder="Contoh: Camilan"
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                  />
                </div>
              )}

              <div>
                <label htmlFor="menu-harga" className="block text-sm font-bold mb-1">
                  Harga (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-neutral-600">
                    Rp
                  </span>
                  <input
                    id="menu-harga"
                    type="text"
                    inputMode="numeric"
                    value={hargaText}
                    onChange={(e) => {
                      const num = parseRupiahInput(e.target.value);
                      setHargaText(num > 0 ? formatAngka(num) : '');
                    }}
                    placeholder="15.000"
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] pl-11 pr-3.5 py-2 text-base font-mono-num font-bold"
                  />
                </div>
              </div>

              <div className="rounded-lg border-[0.4px] border-[#222222] p-3.5 bg-[#FFFDF5]">
                <label className="flex items-center gap-2.5 font-bold text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasSpicyLevels}
                    onChange={(e) => setHasSpicyLevels(e.target.checked)}
                    className="h-5 w-5 accent-[#222222]"
                  />
                  <span>Menu ini memiliki pilihan Level Pedas</span>
                </label>

                {hasSpicyLevels && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ALL_SPICY_LEVELS.map((lvl) => {
                      const active = selectedLevels.includes(lvl);
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => toggleLevel(lvl)}
                          className={`min-h-[36px] rounded-lg border-[0.4px] border-[#222222] px-3 py-1 text-xs font-bold ${
                            active
                              ? 'bg-[#FFEB2B] text-[#222222]'
                              : 'bg-white text-neutral-500'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2.5 font-bold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={tersedia}
                  onChange={(e) => setTersedia(e.target.checked)}
                  className="h-5 w-5 accent-[#222222]"
                />
                <span>Menu langsung tersedia untuk dijual di kasir</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold text-[#222222]"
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Menu?"
        message={`Anda yakin ingin menghapus menu "${deleteTarget?.nama}"? Menu yang dihapus tidak bisa dikembalikan.`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

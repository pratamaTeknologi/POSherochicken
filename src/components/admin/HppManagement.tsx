import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, BookOpen, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import {
  deleteIngredient,
  saveIngredient,
  saveMenuRecipe,
  toggleIngredientActive,
} from '../../services/firestore';
import type { AppUser, Ingredient, MenuItem, RecipeItem } from '../../types/index';
import { formatAngka, formatRupiah, parseRupiahInput } from '../../utils/format';
import {
  calcIngredientUnitCost,
  calcMargin,
  calcMenuHpp,
  FOOD_COST_WARNING_PCT,
  findMenusUsingIngredient,
  formatUnitCost,
  getMenuHppStatus,
  MAX_RECIPE_ITEMS,
  type MenuHppStatus,
} from '../../utils/hpp';
import { ConfirmModal } from '../ConfirmModal';

interface HppManagementProps {
  menus: MenuItem[];
  ingredients: Ingredient[];
  actor: AppUser;
}

type HppTab = 'menu' | 'bahan';

const CARD = 'rounded-lg border-[0.4px] border-[#222222]/50 bg-white shadow-[0_2px_8px_rgba(34,34,34,0.08)]';
const INPUT = 'w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base';

const STATUS_BADGE: Record<MenuHppStatus, { label: string; className: string }> = {
  belum_ada_resep: { label: 'Belum ada resep', className: 'bg-neutral-200 text-[#222222]' },
  aman: { label: 'Aman', className: 'bg-[#16A34A] text-white' },
  tinggi: { label: `Food cost > ${FOOD_COST_WARNING_PCT}%`, className: 'bg-[#DD3010] text-white' },
};

const SATUAN_BELI_OPTIONS = ['kg', 'liter', 'pcs', 'pack', 'karton', 'jerigen', 'ikat', 'botol'];
const SATUAN_PAKAI_OPTIONS = ['gram', 'ml', 'pcs', 'lembar', 'sdm', 'sdt'];

function parseDecimal(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return Number.NaN;
  return Number(cleaned);
}

export function HppManagement({ menus, ingredients, actor }: HppManagementProps) {
  const [tab, setTab] = useState<HppTab>('menu');

  return (
    <div className="space-y-5">
      <div className={`${CARD} p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
        <div>
          <h1 className="text-lg font-extrabold text-[#222222]">HPP (Harga Pokok Penjualan)</h1>
          <p className="text-sm text-neutral-600">
            Atur harga bahan baku pusat dan resep tiap menu. HPP dihitung otomatis dan disimpan
            pada setiap transaksi untuk laporan Laba Rugi.
          </p>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Bagian HPP">
          {(
            [
              { id: 'menu', label: 'Analisa Menu', icon: BookOpen },
              { id: 'bahan', label: 'Bahan Baku', icon: Package },
            ] as Array<{ id: HppTab; label: string; icon: typeof BookOpen }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] px-4 py-2 text-sm font-extrabold whitespace-nowrap ${
                  tab === t.id ? 'bg-[#FFEB2B] text-[#222222]' : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'menu' ? (
        <MenuHppTab
          menus={menus}
          ingredients={ingredients}
          actor={actor}
          onGoToIngredients={() => setTab('bahan')}
        />
      ) : (
        <IngredientTab menus={menus} ingredients={ingredients} actor={actor} />
      )}
    </div>
  );
}

// ==================== ANALISA MENU ====================

function MenuHppTab({
  menus,
  ingredients,
  actor,
  onGoToIngredients,
}: {
  menus: MenuItem[];
  ingredients: Ingredient[];
  actor: AppUser;
  onGoToIngredients: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | MenuHppStatus>('ALL');
  const [recipeMenu, setRecipeMenu] = useState<MenuItem | null>(null);

  const rows = useMemo(
    () =>
      menus.map((menu) => {
        const status = getMenuHppStatus(menu);
        const hpp = typeof menu.hpp === 'number' ? menu.hpp : 0;
        return { menu, status, hpp, ...calcMargin(menu.harga, hpp) };
      }),
    [menus]
  );

  const summary = useMemo(() => {
    const withRecipe = rows.filter((r) => r.status !== 'belum_ada_resep');
    const avgFoodCost =
      withRecipe.length > 0
        ? Math.round((withRecipe.reduce((s, r) => s + r.foodCostPct, 0) / withRecipe.length) * 10) / 10
        : 0;
    return {
      withRecipe: withRecipe.length,
      total: rows.length,
      avgFoodCost,
      highCount: rows.filter((r) => r.status === 'tinggi').length,
    };
  }, [rows]);

  const filtered = rows
    .filter((r) => statusFilter === 'ALL' || r.status === statusFilter)
    .sort((a, b) => {
      const order: Record<MenuHppStatus, number> = { tinggi: 0, belum_ada_resep: 1, aman: 2 };
      return order[a.status] - order[b.status] || a.menu.nama.localeCompare(b.menu.nama);
    });

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Ringkasan HPP Menu">
        <div className={`${CARD} p-5`}>
          <div className="text-sm font-bold text-neutral-600">Menu dengan Resep</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {summary.withRecipe} / {summary.total}
          </div>
        </div>
        <div className={`${CARD} p-5`}>
          <div className="text-sm font-bold text-neutral-600">Rata-rata Food Cost</div>
          <div className="mt-2 text-2xl font-extrabold font-mono-num text-[#222222]">
            {summary.avgFoodCost}%
          </div>
        </div>
        <div className={`${CARD} p-5`}>
          <div className="text-sm font-bold text-neutral-600">
            Food Cost di atas {FOOD_COST_WARNING_PCT}%
          </div>
          <div
            className={`mt-2 text-2xl font-extrabold font-mono-num ${
              summary.highCount > 0 ? 'text-[#DD3010]' : 'text-[#16A34A]'
            }`}
          >
            {summary.highCount} menu
          </div>
        </div>
      </section>

      {ingredients.length === 0 && (
        <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B]/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm font-bold text-[#222222]">
            Belum ada data bahan baku. Tambahkan bahan baku dan harganya terlebih dahulu sebelum
            mengatur resep menu.
          </p>
          <button
            type="button"
            onClick={onGoToIngredients}
            className="min-h-[40px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
          >
            Kelola Bahan Baku
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status HPP">
        {(
          [
            { id: 'ALL', label: 'Semua Menu' },
            { id: 'tinggi', label: 'Food Cost Tinggi' },
            { id: 'belum_ada_resep', label: 'Belum Ada Resep' },
            { id: 'aman', label: 'Aman' },
          ] as Array<{ id: 'ALL' | MenuHppStatus; label: string }>
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStatusFilter(f.id)}
            className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-1.5 text-sm font-bold whitespace-nowrap ${
              statusFilter === f.id ? 'bg-[#FFEB2B] text-[#222222]' : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {menus.length === 0 ? (
        <div className={`${CARD} p-10 text-center`}>
          <h2 className="text-lg font-extrabold text-[#222222]">Belum ada menu</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Tambahkan menu di halaman Kelola Menu, lalu atur resepnya di sini.
          </p>
        </div>
      ) : (
        <div className={`${CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Menu</th>
                  <th className="px-4 py-3 font-bold text-right">Harga Jual</th>
                  <th className="px-4 py-3 font-bold text-right">HPP</th>
                  <th className="px-4 py-3 font-bold text-right">Margin</th>
                  <th className="px-4 py-3 font-bold text-right">Food Cost</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center font-bold text-neutral-600">
                      Tidak ada menu untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const noRecipe = r.status === 'belum_ada_resep';
                    const badge = STATUS_BADGE[r.status];
                    return (
                      <tr key={r.menu.id} className="hover:bg-[#FFFDF5]">
                        <td className="px-4 py-3">
                          <div className="font-extrabold text-[#222222]">{r.menu.nama}</div>
                          <div className="text-xs text-neutral-500">
                            {r.menu.kategori}
                            {!noRecipe && ` · ${r.menu.resep?.length ?? 0} bahan`}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono-num text-right font-bold">
                          {formatRupiah(r.menu.harga)}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-right font-bold">
                          {noRecipe ? '-' : formatRupiah(r.hpp)}
                        </td>
                        <td
                          className={`px-4 py-3 font-mono-num text-right font-bold ${
                            !noRecipe && r.marginRp < 0 ? 'text-[#DD3010]' : 'text-[#16A34A]'
                          }`}
                        >
                          {noRecipe ? '-' : `${formatRupiah(r.marginRp)} (${r.marginPct}%)`}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-right font-bold">
                          {noRecipe ? '-' : `${r.foodCostPct}%`}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setRecipeMenu(r.menu)}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold text-[#222222] hover:bg-[#FFEB2B] whitespace-nowrap"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{noRecipe ? 'Buat Resep' : 'Atur Resep'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {recipeMenu && (
        <RecipeModal
          menu={recipeMenu}
          ingredients={ingredients}
          actor={actor}
          onClose={() => setRecipeMenu(null)}
        />
      )}
    </div>
  );
}

interface RecipeRow {
  key: number;
  ingredientId: string;
  takaranText: string;
}

function RecipeModal({
  menu,
  ingredients,
  actor,
  onClose,
}: {
  menu: MenuItem;
  ingredients: Ingredient[];
  actor: AppUser;
  onClose: () => void;
}) {
  const ingredientMap = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const [rows, setRows] = useState<RecipeRow[]>(() => {
    const initial = (menu.resep ?? []).map((r, idx) => ({
      key: idx + 1,
      ingredientId: r.ingredientId,
      takaranText: String(r.takaran),
    }));
    return initial.length > 0 ? initial : [{ key: 1, ingredientId: '', takaranText: '' }];
  });
  const [nextKey, setNextKey] = useState(() => (menu.resep?.length ?? 0) + 2);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const usedIds = new Set(rows.map((r) => r.ingredientId).filter(Boolean));
  const recipeIds = new Set((menu.resep ?? []).map((r) => r.ingredientId));
  // Only active ingredients are selectable, except ones already in this recipe
  const selectable = ingredients.filter((i) => i.aktif || recipeIds.has(i.id));

  const recipeItems: RecipeItem[] = rows
    .filter((r) => r.ingredientId)
    .map((r) => {
      const ing = ingredientMap.get(r.ingredientId);
      const takaran = parseDecimal(r.takaranText);
      return {
        ingredientId: r.ingredientId,
        nama: ing?.nama ?? menu.resep?.find((x) => x.ingredientId === r.ingredientId)?.nama ?? '',
        takaran: Number.isFinite(takaran) ? takaran : 0,
        satuanPakai: ing?.satuanPakai ?? '',
      };
    });

  const result = calcMenuHpp(recipeItems, ingredientMap);
  const margin = calcMargin(menu.harga, result.hpp);
  const lineByIngredient = new Map(result.lines.map((l) => [l.ingredientId, l]));

  const updateRow = (key: number, patch: Partial<RecipeRow>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () => {
    if (rows.length >= MAX_RECIPE_ITEMS) return;
    setRows((prev) => [...prev, { key: nextKey, ingredientId: '', takaranText: '' }]);
    setNextKey((k) => k + 1);
  };

  const removeRow = (key: number) => setRows((prev) => prev.filter((r) => r.key !== key));

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    for (const r of rows) {
      if (!r.ingredientId) continue;
      const t = parseDecimal(r.takaranText);
      if (!Number.isFinite(t) || t <= 0) {
        const nama = ingredientMap.get(r.ingredientId)?.nama ?? 'bahan';
        setError(`Takaran ${nama} harus lebih dari 0.`);
        return;
      }
    }
    if (result.missingIngredients.length > 0) {
      setError(`Bahan sudah dihapus dari master: ${result.missingIngredients.join(', ')}. Hapus baris tersebut.`);
      return;
    }
    setSaving(true);
    try {
      await saveMenuRecipe(menu, recipeItems, ingredients, actor);
      onClose();
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-modal-title"
    >
      <div className="w-full max-w-3xl rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[92vh] overflow-y-auto shadow-md">
        <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
          <div>
            <h2 id="recipe-modal-title" className="text-xl font-extrabold text-[#222222]">
              Resep {menu.nama}
            </h2>
            <p className="text-xs text-neutral-600">
              Takaran untuk 1 porsi, dalam satuan pakai bahan. Kemasan (box, plastik, sendok) juga
              dimasukkan sebagai bahan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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

        {selectable.length === 0 ? (
          <div className="rounded-lg border-[0.4px] border-dashed border-neutral-300 bg-[#FFFDF5] p-6 text-center text-sm font-bold text-[#222222]">
            Belum ada bahan baku aktif. Tambahkan di tab Bahan Baku terlebih dahulu.
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-[1fr_130px_120px_110px_40px] gap-2 px-1 text-xs font-bold text-neutral-600">
                <span>Bahan</span>
                <span>Takaran</span>
                <span className="text-right">Harga/Satuan</span>
                <span className="text-right">Subtotal</span>
                <span />
              </div>
              {rows.map((row) => {
                const ing = ingredientMap.get(row.ingredientId);
                const line = row.ingredientId ? lineByIngredient.get(row.ingredientId) : undefined;
                const isDuplicateRow =
                  row.ingredientId !== '' &&
                  rows.findIndex((r) => r.ingredientId === row.ingredientId) !== rows.indexOf(row);
                return (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_130px_120px_110px_40px] gap-2 items-center rounded-lg border-[0.4px] border-neutral-200 p-2 sm:border-0 sm:p-0"
                  >
                    <select
                      aria-label="Pilih bahan"
                      value={row.ingredientId}
                      onChange={(e) => updateRow(row.key, { ingredientId: e.target.value })}
                      className={INPUT}
                    >
                      <option value="">— Pilih bahan —</option>
                      {selectable.map((i) => (
                        <option
                          key={i.id}
                          value={i.id}
                          disabled={usedIds.has(i.id) && i.id !== row.ingredientId}
                        >
                          {`${i.nama} (${formatUnitCost(i.hargaPerSatuanPakai)}/${i.satuanPakai})${
                            i.aktif ? '' : ' — nonaktif'
                          }`}
                        </option>
                      ))}
                      {row.ingredientId && !ing && (
                        <option value={row.ingredientId}>Bahan terhapus</option>
                      )}
                    </select>
                    <div className="relative">
                      <input
                        aria-label="Takaran"
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.takaranText}
                        onChange={(e) => updateRow(row.key, { takaranText: e.target.value })}
                        placeholder="0"
                        className={`${INPUT} pr-14 font-mono-num font-bold`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-500">
                        {ing?.satuanPakai ?? ''}
                      </span>
                    </div>
                    <div className="font-mono-num text-sm text-right text-neutral-700">
                      {ing ? formatUnitCost(ing.hargaPerSatuanPakai) : '-'}
                    </div>
                    <div className="font-mono-num text-sm text-right font-extrabold text-[#222222]">
                      {line ? formatUnitCost(line.subtotal) : '-'}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      aria-label="Hapus baris"
                      className="justify-self-end min-h-[40px] w-10 inline-flex items-center justify-center rounded-lg border-[0.4px] border-[#222222] bg-white hover:bg-[#DD3010] hover:text-white"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    {(isDuplicateRow || (ing && !ing.aktif)) && (
                      <p className="sm:col-span-5 text-xs font-bold text-[#DD3010]">
                        {isDuplicateRow
                          ? 'Bahan sudah ada di baris lain; takaran akan digabung saat disimpan.'
                          : 'Bahan ini nonaktif. Harga terakhir tetap dipakai.'}
                      </p>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={addRow}
                disabled={rows.length >= MAX_RECIPE_ITEMS}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-dashed border-[#222222] bg-white px-4 py-2 text-sm font-bold text-[#222222] hover:bg-[#FFFDF5] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Bahan</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] p-4">
              <div>
                <div className="text-xs font-bold text-neutral-600">Harga Jual</div>
                <div className="font-mono-num text-lg font-extrabold">{formatRupiah(menu.harga)}</div>
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-600">HPP / Porsi</div>
                <div className="font-mono-num text-lg font-extrabold">{formatRupiah(result.hpp)}</div>
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-600">Margin</div>
                <div
                  className={`font-mono-num text-lg font-extrabold ${
                    margin.marginRp < 0 ? 'text-[#DD3010]' : 'text-[#16A34A]'
                  }`}
                >
                  {formatRupiah(margin.marginRp)} ({margin.marginPct}%)
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-600">Food Cost</div>
                <div
                  className={`font-mono-num text-lg font-extrabold ${
                    margin.foodCostPct > FOOD_COST_WARNING_PCT ? 'text-[#DD3010]' : 'text-[#222222]'
                  }`}
                >
                  {margin.foodCostPct}%
                </div>
              </div>
            </div>

            {recipeItems.length === 0 && (menu.resep?.length ?? 0) > 0 && (
              <p className="text-xs font-bold text-[#DD3010]">
                Menyimpan resep kosong akan menghapus HPP menu ini.
              </p>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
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
                {saving ? 'Menyimpan...' : 'Simpan Resep'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ==================== BAHAN BAKU ====================

function IngredientTab({
  menus,
  ingredients,
  actor,
}: {
  menus: MenuItem[];
  ingredients: Ingredient[];
  actor: AppUser;
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [nama, setNama] = useState('');
  const [satuanBeli, setSatuanBeli] = useState('kg');
  const [hargaText, setHargaText] = useState('');
  const [isiText, setIsiText] = useState('1000');
  const [satuanPakai, setSatuanPakai] = useState('gram');
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Ingredient | null>(null);
  const [deleting, setDeleting] = useState(false);

  const usageCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const ing of ingredients) {
      map.set(ing.id, findMenusUsingIngredient(menus, ing.id).length);
    }
    return map;
  }, [menus, ingredients]);

  const filtered = ingredients.filter((i) =>
    i.nama.toLowerCase().includes(search.trim().toLowerCase())
  );

  const hargaBeli = parseRupiahInput(hargaText);
  const isi = parseDecimal(isiText);
  const previewUnitCost = calcIngredientUnitCost(hargaBeli, Number.isFinite(isi) ? isi : 0);
  const editingUsage = editing ? usageCount.get(editing.id) ?? 0 : 0;

  const openAdd = () => {
    setEditing(null);
    setNama('');
    setSatuanBeli('kg');
    setHargaText('');
    setIsiText('1000');
    setSatuanPakai('gram');
    setAktif(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (ing: Ingredient) => {
    setEditing(ing);
    setNama(ing.nama);
    setSatuanBeli(ing.satuanBeli);
    setHargaText(formatAngka(ing.hargaBeli));
    setIsiText(String(ing.isiPerSatuanBeli));
    setSatuanPakai(ing.satuanPakai);
    setAktif(ing.aktif);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await saveIngredient(
        {
          id: editing?.id,
          nama,
          satuanBeli,
          hargaBeli,
          isiPerSatuanBeli: isi,
          satuanPakai,
          aktif,
        },
        { menus, ingredients },
        actor
      );
      setModalOpen(false);
      setNotice(
        res.updatedMenuCount > 0
          ? `Bahan ${nama.trim()} disimpan. HPP ${res.updatedMenuCount} menu dihitung ulang.`
          : `Bahan ${nama.trim()} disimpan.`
      );
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (ing: Ingredient) => {
    setNotice('');
    try {
      await toggleIngredientActive(ing, actor);
    } catch (err) {
      setNotice(getFirebaseErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteIngredient(deleteTarget, menus, actor);
      setNotice(`Bahan ${deleteTarget.nama} dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setNotice(getFirebaseErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
          <input
            type="search"
            aria-label="Cari bahan baku"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari bahan..."
            className={`${INPUT} pl-9 text-sm`}
          />
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Bahan</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] px-3.5 py-2.5 text-sm font-bold text-[#222222] flex items-start justify-between gap-3"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Tutup pesan">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {ingredients.length === 0 ? (
        <div className={`${CARD} p-10 text-center`}>
          <h2 className="text-lg font-extrabold text-[#222222]">Belum ada bahan baku</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Catat bahan seperti ayam, tepung, minyak, cabai, nasi, dan kemasan beserta harga belinya.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Bahan</span>
          </button>
        </div>
      ) : (
        <div className={`${CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Bahan</th>
                  <th className="px-4 py-3 font-bold text-right">Harga Beli</th>
                  <th className="px-4 py-3 font-bold text-right">Isi</th>
                  <th className="px-4 py-3 font-bold text-right">Harga / Satuan Pakai</th>
                  <th className="px-4 py-3 font-bold text-right">Dipakai</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filtered.map((ing) => (
                  <tr key={ing.id} className={ing.aktif ? 'hover:bg-[#FFFDF5]' : 'bg-neutral-50 text-neutral-500'}>
                    <td className="px-4 py-3 font-extrabold text-[#222222]">{ing.nama}</td>
                    <td className="px-4 py-3 font-mono-num text-right font-bold">
                      {formatRupiah(ing.hargaBeli)} / {ing.satuanBeli}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right">
                      {ing.isiPerSatuanBeli.toLocaleString('id-ID')} {ing.satuanPakai}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right font-extrabold text-[#222222]">
                      {formatUnitCost(ing.hargaPerSatuanPakai)} / {ing.satuanPakai}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-right">
                      {usageCount.get(ing.id) ?? 0} menu
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleToggle(ing)}
                        className={`min-h-[34px] rounded-lg border-[0.4px] border-[#222222] px-3 py-1 text-xs font-extrabold whitespace-nowrap ${
                          ing.aktif ? 'bg-[#16A34A] text-white' : 'bg-neutral-300 text-[#222222]'
                        }`}
                      >
                        {ing.aktif ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(ing)}
                          aria-label={`Edit ${ing.nama}`}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold text-[#222222] hover:bg-[#FFEB2B]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ing)}
                          aria-label={`Hapus ${ing.nama}`}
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ingredient-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[90vh] overflow-y-auto shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="ingredient-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editing ? 'Edit Bahan Baku' : 'Tambah Bahan Baku'}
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
              <div>
                <label htmlFor="ing-nama" className="block text-sm font-bold mb-1">
                  Nama Bahan
                </label>
                <input
                  id="ing-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Ayam Potong"
                  maxLength={120}
                  required
                  className={INPUT}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ing-harga" className="block text-sm font-bold mb-1">
                    Harga Beli (Rp)
                  </label>
                  <input
                    id="ing-harga"
                    type="text"
                    inputMode="numeric"
                    value={hargaText}
                    onChange={(e) => {
                      const num = parseRupiahInput(e.target.value);
                      setHargaText(num > 0 ? formatAngka(num) : '');
                    }}
                    placeholder="40.000"
                    required
                    className={`${INPUT} font-mono-num font-bold`}
                  />
                </div>
                <div>
                  <label htmlFor="ing-satuan-beli" className="block text-sm font-bold mb-1">
                    Per Satuan Beli
                  </label>
                  <input
                    id="ing-satuan-beli"
                    type="text"
                    list="ing-satuan-beli-options"
                    value={satuanBeli}
                    onChange={(e) => setSatuanBeli(e.target.value)}
                    placeholder="kg"
                    maxLength={40}
                    required
                    className={INPUT}
                  />
                  <datalist id="ing-satuan-beli-options">
                    {SATUAN_BELI_OPTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ing-isi" className="block text-sm font-bold mb-1">
                    Isi per {satuanBeli.trim() || 'satuan beli'}
                  </label>
                  <input
                    id="ing-isi"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={isiText}
                    onChange={(e) => setIsiText(e.target.value)}
                    required
                    className={`${INPUT} font-mono-num font-bold`}
                  />
                </div>
                <div>
                  <label htmlFor="ing-satuan-pakai" className="block text-sm font-bold mb-1">
                    Satuan Pakai (Resep)
                  </label>
                  <input
                    id="ing-satuan-pakai"
                    type="text"
                    list="ing-satuan-pakai-options"
                    value={satuanPakai}
                    onChange={(e) => setSatuanPakai(e.target.value)}
                    placeholder="gram"
                    maxLength={40}
                    required
                    className={INPUT}
                  />
                  <datalist id="ing-satuan-pakai-options">
                    {SATUAN_PAKAI_OPTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] p-3.5 text-sm">
                <div className="font-bold text-neutral-600">Harga per satuan pakai</div>
                <div className="mt-1 font-mono-num text-lg font-extrabold text-[#222222]">
                  {formatUnitCost(previewUnitCost)} / {satuanPakai.trim() || '-'}
                </div>
                <div className="mt-1 text-xs text-neutral-600">
                  Contoh: 1 kg ayam Rp 40.000 dengan isi 1000 gram menjadi Rp 40 / gram.
                </div>
              </div>

              {editing && editingUsage > 0 && (
                <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B]/40 p-3 text-xs font-bold text-[#222222] flex gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Bahan ini dipakai di {editingUsage} resep menu. Perubahan harga akan menghitung
                    ulang HPP menu tersebut (transaksi lama tetap memakai HPP saat itu).
                    {satuanPakai.trim() !== editing.satuanPakai &&
                      ` Satuan pakai berubah dari "${editing.satuanPakai}": periksa kembali takaran di resep.`}
                  </span>
                </div>
              )}

              <label className="flex items-center gap-2.5 font-bold text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={aktif}
                  onChange={(e) => setAktif(e.target.checked)}
                  className="h-5 w-5 accent-[#222222]"
                />
                <span>Bahan aktif (bisa dipilih di resep)</span>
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
        title="Hapus Bahan Baku?"
        message={`Hapus bahan "${deleteTarget?.nama}"? Bahan yang masih dipakai di resep tidak bisa dihapus; nonaktifkan saja.`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

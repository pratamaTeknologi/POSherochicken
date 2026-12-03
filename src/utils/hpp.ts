import type { Ingredient, MenuItem, RecipeItem, Transaction, TransactionItem } from '../types/index';

/** Ambang food cost (%) di atas ini ditandai sebagai peringatan. */
export const FOOD_COST_WARNING_PCT = 40;

/** Batas jumlah baris resep per menu (sinkron dengan firestore.rules). */
export const MAX_RECIPE_ITEMS = 50;

/**
 * Kategori pengeluaran pembelian bahan baku. Biayanya sudah tercermin di HPP,
 * sehingga tidak dikurangkan lagi sebagai biaya operasional (hanya info arus kas).
 */
export const RAW_MATERIAL_EXPENSE_CATEGORY = 'Bahan Baku';

export function isRawMaterialExpense(expense: { kategori: string }): boolean {
  return expense.kategori === RAW_MATERIAL_EXPENSE_CATEGORY;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Harga per satuan pakai = harga beli / isi per satuan beli.
 * Contoh: 1 jerigen minyak (18.000 ml) Rp 300.000 -> Rp 16,6667 / ml.
 * Disimpan dengan presisi 4 desimal agar bahan murah (per gram/ml) tetap akurat.
 */
export function calcIngredientUnitCost(hargaBeli: number, isiPerSatuanBeli: number): number {
  if (!Number.isFinite(hargaBeli) || hargaBeli < 0) return 0;
  if (!Number.isFinite(isiPerSatuanBeli) || isiPerSatuanBeli <= 0) return 0;
  return roundTo(hargaBeli / isiPerSatuanBeli, 4);
}

export interface RecipeCostLine extends RecipeItem {
  hargaSatuan: number;
  subtotal: number;
  missing: boolean; // bahan sudah dihapus dari master
  inactive: boolean; // bahan dinonaktifkan (harga terakhir tetap dipakai)
}

export interface MenuHppResult {
  hpp: number; // dibulatkan ke rupiah
  lines: RecipeCostLine[];
  missingIngredients: string[];
  inactiveIngredients: string[];
}

/**
 * Menghitung HPP satu porsi menu dari resep dan master bahan baku.
 * Bahan yang tidak ditemukan dihitung Rp 0 dan dilaporkan di missingIngredients.
 */
export function calcMenuHpp(
  resep: RecipeItem[] | undefined,
  ingredientMap: Map<string, Ingredient>
): MenuHppResult {
  const lines: RecipeCostLine[] = [];
  const missingIngredients: string[] = [];
  const inactiveIngredients: string[] = [];
  let total = 0;

  for (const item of resep ?? []) {
    const ing = ingredientMap.get(item.ingredientId);
    const takaran = Number.isFinite(item.takaran) && item.takaran > 0 ? item.takaran : 0;
    if (!ing) {
      missingIngredients.push(item.nama || item.ingredientId);
      lines.push({ ...item, takaran, hargaSatuan: 0, subtotal: 0, missing: true, inactive: false });
      continue;
    }
    if (!ing.aktif) inactiveIngredients.push(ing.nama);
    const hargaSatuan = ing.hargaPerSatuanPakai;
    const subtotal = hargaSatuan * takaran;
    total += subtotal;
    lines.push({
      ...item,
      nama: ing.nama,
      satuanPakai: ing.satuanPakai,
      takaran,
      hargaSatuan,
      subtotal: roundTo(subtotal, 2),
      missing: false,
      inactive: !ing.aktif,
    });
  }

  return {
    hpp: Math.round(total),
    lines,
    missingIngredients,
    inactiveIngredients,
  };
}

export interface MarginResult {
  marginRp: number;
  marginPct: number; // terhadap harga jual, 1 desimal
  foodCostPct: number; // HPP / harga jual, 1 desimal
}

export function calcMargin(hargaJual: number, hpp: number): MarginResult {
  const safeHpp = Number.isFinite(hpp) && hpp > 0 ? hpp : 0;
  if (!Number.isFinite(hargaJual) || hargaJual <= 0) {
    return { marginRp: -safeHpp, marginPct: 0, foodCostPct: 0 };
  }
  const marginRp = hargaJual - safeHpp;
  return {
    marginRp,
    marginPct: roundTo((marginRp / hargaJual) * 100, 1),
    foodCostPct: roundTo((safeHpp / hargaJual) * 100, 1),
  };
}

export type MenuHppStatus = 'belum_ada_resep' | 'aman' | 'tinggi';

export function getMenuHppStatus(
  menu: Pick<MenuItem, 'harga' | 'hpp' | 'resep'>,
  warningPct = FOOD_COST_WARNING_PCT
): MenuHppStatus {
  if (!menu.resep || menu.resep.length === 0 || typeof menu.hpp !== 'number') {
    return 'belum_ada_resep';
  }
  const { foodCostPct } = calcMargin(menu.harga, menu.hpp);
  return foodCostPct > warningPct ? 'tinggi' : 'aman';
}

/**
 * Membersihkan input resep: buang takaran <= 0 / bahan kosong,
 * dan gabungkan bahan yang sama menjadi satu baris.
 */
export function sanitizeRecipe(resep: RecipeItem[]): RecipeItem[] {
  const merged = new Map<string, RecipeItem>();
  for (const item of resep) {
    if (!item.ingredientId) continue;
    if (!Number.isFinite(item.takaran) || item.takaran <= 0) continue;
    const existing = merged.get(item.ingredientId);
    if (existing) {
      existing.takaran = roundTo(existing.takaran + item.takaran, 4);
    } else {
      merged.set(item.ingredientId, {
        ingredientId: item.ingredientId,
        nama: item.nama.trim(),
        takaran: roundTo(item.takaran, 4),
        satuanPakai: item.satuanPakai.trim(),
      });
    }
  }
  return Array.from(merged.values());
}

export function findMenusUsingIngredient(menus: MenuItem[], ingredientId: string): MenuItem[] {
  return menus.filter((m) => (m.resep ?? []).some((r) => r.ingredientId === ingredientId));
}

/**
 * Hitung ulang HPP menu-menu yang memakai bahan tertentu.
 * Hanya mengembalikan menu yang nilai HPP-nya berubah.
 */
export function recalcMenuHppsForIngredient(
  menus: MenuItem[],
  ingredientMap: Map<string, Ingredient>,
  ingredientId: string
): Array<{ menu: MenuItem; hpp: number }> {
  return findMenusUsingIngredient(menus, ingredientId)
    .map((menu) => ({ menu, hpp: calcMenuHpp(menu.resep, ingredientMap).hpp }))
    .filter(({ menu, hpp }) => menu.hpp !== hpp);
}

export interface ItemHppResolution {
  hppSatuan: number;
  estimated: boolean; // tidak ada snapshot, memakai HPP menu saat ini
  missing: boolean; // tidak ada snapshot maupun HPP menu
}

/**
 * HPP per unit untuk satu item transaksi.
 * Prioritas: snapshot (> 0) di transaksi -> HPP menu saat ini (estimasi) -> 0 (tidak diketahui).
 * Snapshot bernilai 0 berarti menu belum punya resep saat dijual, sehingga
 * diestimasi dengan HPP menu saat ini bila resepnya sudah diatur kemudian.
 */
export function resolveItemHpp(
  item: Pick<TransactionItem, 'menuId' | 'hpp'>,
  menuMap: Map<string, MenuItem>
): ItemHppResolution {
  if (typeof item.hpp === 'number' && Number.isFinite(item.hpp) && item.hpp > 0) {
    return { hppSatuan: item.hpp, estimated: false, missing: false };
  }
  const menu = menuMap.get(item.menuId);
  if (menu && typeof menu.hpp === 'number' && menu.hpp > 0) {
    return { hppSatuan: menu.hpp, estimated: true, missing: false };
  }
  return { hppSatuan: 0, estimated: false, missing: true };
}

export interface TransactionHppResult {
  totalHpp: number;
  estimated: boolean; // ada item yang memakai estimasi
  missingQty: number; // jumlah porsi tanpa HPP sama sekali
  items: Array<{
    item: TransactionItem;
    hppSatuan: number;
    hppTotal: number;
    estimated: boolean;
    missing: boolean;
  }>;
}

export function computeTransactionHpp(
  tx: Pick<Transaction, 'items'>,
  menuMap: Map<string, MenuItem>
): TransactionHppResult {
  let totalHpp = 0;
  let estimated = false;
  let missingQty = 0;
  const items: TransactionHppResult['items'] = [];

  for (const item of tx.items) {
    const res = resolveItemHpp(item, menuMap);
    const hppTotal = res.hppSatuan * item.qty;
    totalHpp += hppTotal;
    if (res.estimated) estimated = true;
    if (res.missing) missingQty += item.qty;
    items.push({
      item,
      hppSatuan: res.hppSatuan,
      hppTotal,
      estimated: res.estimated,
      missing: res.missing,
    });
  }

  return { totalHpp: Math.round(totalHpp), estimated, missingQty, items };
}

/** Total HPP dari item keranjang/transaksi baru (berdasarkan snapshot item.hpp). */
export function sumItemsHpp(items: Array<Pick<TransactionItem, 'hpp' | 'qty'>>): number {
  return Math.round(
    items.reduce((sum, item) => sum + (typeof item.hpp === 'number' ? item.hpp : 0) * item.qty, 0)
  );
}

export function formatUnitCost(value: number): string {
  // Rupiah dengan maksimal 2 desimal untuk harga per gram/ml
  return `Rp ${value.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

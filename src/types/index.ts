export type UserRole = 'admin' | 'kasir';
export type AccountStatus = 'aktif' | 'nonaktif';
export type BranchStatus = 'aktif' | 'nonaktif';
export type StockStatus = 'aman' | 'menipis' | 'habis';
export type PaymentMethod = 'Cash' | 'QRIS' | 'Debit';
export type TransactionStatus = 'selesai' | 'dibatalkan';
export type ShiftId = 'shift1' | 'shift2';
export type AttendanceType = 'hadir' | 'ijin_sakit' | 'ijin_lainnya';
export type AttendanceApprovalStatus = 'otomatis' | 'menunggu' | 'disetujui' | 'ditolak';
export type CleanlinessArea = 'dapur' | 'kasir' | 'meja_makan' | 'toilet' | 'lainnya';
export type CleanlinessReviewStatus = 'tercatat' | 'sesuai' | 'perlu_perbaikan';

export interface InitSettings {
  adminSeeded: boolean;
  firstLoginDone: boolean;
  legacyKasirCleared?: boolean;
  operationalDataResetV1?: boolean;
  createdAt?: unknown;
}

export interface BrandSettings {
  namaBrand: string;
  tagline: string;
  alamatPusat: string;
  kontak: string;
  footerStruk: string;
  logo?: string;
  logoUrl?: string;
}

export interface Branch {
  id: string;
  nama: string;
  kode: string; // 3 uppercase letters e.g. JKT
  alamat: string;
  foto?: string;
  status: BranchStatus;
  createdAt?: unknown;
}

export interface AppUser {
  uid: string;
  nama: string;
  email?: string;
  pinHash?: string;
  role: UserRole;
  branchId: string;
  foto?: string;
  status: AccountStatus;
  isInitialPassword?: boolean;
  createdAt?: unknown;
}

export interface MenuItem {
  id: string;
  nama: string;
  kategori: string;
  harga: number;
  levelPedasTersedia: string[]; // e.g. ["Level 0", "Level 1", "Level 2", "Level 3", "Level 4", "Level 5"] or []
  tersedia: boolean;
  foto?: string;
  resep?: RecipeItem[]; // Bill of materials per 1 porsi
  hpp?: number; // Harga Pokok Penjualan per porsi (Rp), dihitung dari resep
  hppUpdatedAt?: unknown;
  createdAt?: unknown;
}

/** Master bahan baku (harga pusat, berlaku untuk semua cabang). */
export interface Ingredient {
  id: string;
  nama: string;
  satuanBeli: string; // e.g. "kg", "jerigen", "pack"
  hargaBeli: number; // Rp per satuanBeli
  isiPerSatuanBeli: number; // jumlah satuanPakai dalam 1 satuanBeli, e.g. 1000 (gram per kg)
  satuanPakai: string; // e.g. "gram", "ml", "pcs"
  hargaPerSatuanPakai: number; // turunan: hargaBeli / isiPerSatuanBeli
  aktif: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** Satu baris resep: bahan × takaran (dalam satuanPakai bahan). */
export interface RecipeItem {
  ingredientId: string;
  nama: string;
  takaran: number;
  satuanPakai: string;
}

export interface TransactionItem {
  menuId: string;
  nama: string;
  harga: number;
  qty: number;
  levelPedas: string;
  catatan: string;
  subtotal: number;
  hpp?: number; // snapshot HPP per unit saat transaksi dibuat
}

export interface CartItem extends TransactionItem {
  cartKey: string; // menuId + levelPedas + catatan
}

export interface Transaction {
  id: string;
  nomorTransaksi: string;
  branchId: string;
  branchNama?: string;
  kasirId: string;
  kasirNama: string;
  shift?: ShiftId;
  items: TransactionItem[];
  total: number;
  totalHpp?: number; // snapshot total HPP transaksi
  metodeBayar: PaymentMethod;
  uangDiterima: number;
  kembalian: number;
  status: TransactionStatus;
  alasanBatal?: string;
  dibatalkanOleh?: string;
  dibatalkanAt?: unknown;
  createdAt: unknown; // Firestore Timestamp or Date or number
}

export interface StockItem {
  id: string;
  branchId: string;
  namaBahan: string;
  jumlah: number;
  satuan: string;
  status: StockStatus;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  aksi: string;
  oleh: string;
  olehId: string;
  branchId: string;
  detail: string;
  createdAt: unknown;
}

export const EXPENSE_CATEGORIES = [
  'Bahan Baku',
  'Gaji Karyawan',
  'Sewa',
  'Listrik/Air/Gas',
  'Transportasi',
  'Peralatan',
  'Marketing',
  'Perawatan',
  'Lain-lain',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type ExpensePaymentMethod = 'Tunai' | 'Transfer';
export type ExpenseStatus = 'aktif' | 'dibatalkan';

export interface Expense {
  id: string;
  branchId: string;
  tanggal: unknown; // Firestore Timestamp
  kategori: ExpenseCategory;
  deskripsi: string;
  nominal: number;
  metodeBayar: ExpensePaymentMethod;
  catatan?: string;
  fotoNotaId?: string;
  dibuatOleh: string;
  dibuatOlehNama: string;
  status: ExpenseStatus;
  alasanBatal?: string;
  dibatalkanOleh?: string;
  createdAt?: unknown;
}

export interface ImageRecord {
  id: string;
  data: string;
  tipe: 'nota' | 'absen' | 'kebersihan';
  branchId: string;
  dibuatOleh: string;
  ukuranAsli: number;
  ukuranAkhir: number;
  createdAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  branchId: string;
  branchNama?: string;
  kasirId: string;
  kasirNama: string;
  shift: ShiftId;
  tanggalWib: string; // YYYY-MM-DD (WIB)
  tipe: AttendanceType;
  jamMasuk?: unknown;
  jamPulang?: unknown;
  fotoMasukId?: string;
  fotoPulangId?: string;
  fotoIjinId?: string;
  alasanIjin?: string;
  statusPersetujuan: AttendanceApprovalStatus;
  ditinjauOleh?: string;
  ditinjauOlehId?: string;
  ditinjauAt?: unknown;
  catatanAdmin?: string;
  createdAt: unknown;
  updatedAt?: unknown;
}

export interface CleanlinessAttendanceRecord {
  id: string;
  branchId: string;
  branchNama?: string;
  kasirId: string;
  kasirNama: string;
  shift: ShiftId;
  tanggalWib: string; // YYYY-MM-DD (WIB)
  area: CleanlinessArea;
  areaLainnya?: string;
  catatan?: string;
  fotoId?: string;
  statusTinjauan: CleanlinessReviewStatus;
  ditinjauOleh?: string;
  ditinjauOlehId?: string;
  ditinjauAt?: unknown;
  catatanAdmin?: string;
  createdAt: unknown;
  updatedAt?: unknown;
}


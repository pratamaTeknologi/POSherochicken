export type AdminTab =
  | 'dashboard'
  | 'menus'
  | 'hpp-ingredients'
  | 'hpp-recipes'
  | 'branches'
  | 'employees'
  | 'attendance'
  | 'cleanliness'
  | 'expenses'
  | 'reports'
  | 'profitloss'
  | 'stocks'
  | 'brand'
  | 'logs'
  | 'password'
  | 'help';

export const HPP_SUBMENU_ITEMS: Array<{ id: 'hpp-ingredients' | 'hpp-recipes'; label: string }> = [
  { id: 'hpp-ingredients', label: 'HPP Bahan Baku' },
  { id: 'hpp-recipes', label: 'HPP Resep' },
];

export const EMPLOYEE_SUBMENU_ITEMS: Array<{
  id: 'employees' | 'attendance' | 'cleanliness';
  label: string;
}> = [
  { id: 'employees', label: 'Data Karyawan' },
  { id: 'attendance', label: 'Absensi' },
  { id: 'cleanliness', label: 'Absensi Kebersihan' },
];

export function isHppTab(tab: AdminTab): boolean {
  return tab === 'hpp-ingredients' || tab === 'hpp-recipes';
}

export function isEmployeeTab(tab: AdminTab): boolean {
  return tab === 'employees' || tab === 'attendance' || tab === 'cleanliness';
}

const TAB_TITLES: Record<AdminTab, string> = {
  dashboard: 'Dashboard',
  menus: 'Kelola Menu',
  'hpp-ingredients': 'HPP Bahan Baku',
  'hpp-recipes': 'HPP Resep',
  branches: 'Kelola Cabang',
  employees: 'Kelola Karyawan',
  attendance: 'Absensi',
  cleanliness: 'Absensi Kebersihan',
  expenses: 'Pengeluaran',
  reports: 'Laporan Penjualan',
  profitloss: 'Laporan Laba Rugi',
  stocks: 'Monitoring Stok',
  brand: 'Pengaturan Brand',
  logs: 'Log Aktivitas',
  password: 'Ganti Password',
  help: 'Bantuan',
};

export function getAdminTabTitle(tab: AdminTab): string {
  return TAB_TITLES[tab] ?? 'Dashboard';
}

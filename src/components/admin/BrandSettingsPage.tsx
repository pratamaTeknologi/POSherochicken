import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, ShieldCheck, Trash2, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { resetOperationalData, saveBrandSettings } from '../../services/firestore';
import type { AppUser, BrandSettings } from '../../types/index';
import {
  DELETED_DATA_ITEMS,
  formatOperationalResetSummary,
  isOperationalResetConfirmationValid,
  PRESERVED_DATA_ITEMS,
  RESET_CONFIRMATION_KEYWORD,
} from '../../utils/dataReset';
import { BrandLogo } from '../BrandLogo';
import { ImageUploader } from '../ImageUploader';

interface BrandSettingsPageProps {
  brand: BrandSettings;
  actor: AppUser;
}

export function BrandSettingsPage({ brand, actor }: BrandSettingsPageProps) {
  const [namaBrand, setNamaBrand] = useState(brand.namaBrand || 'Hero Chicken');
  const [tagline, setTagline] = useState(brand.tagline || '');
  const [alamatPusat, setAlamatPusat] = useState(brand.alamatPusat || '');
  const [kontak, setKontak] = useState(brand.kontak || '');
  const [footerStruk, setFooterStruk] = useState(brand.footerStruk || '');
  const [logo, setLogo] = useState(brand.logo || brand.logoUrl || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  useEffect(() => {
    setNamaBrand(brand.namaBrand || 'Hero Chicken');
    setTagline(brand.tagline || '');
    setAlamatPusat(brand.alamatPusat || '');
    setKontak(brand.kontak || '');
    setFooterStruk(brand.footerStruk || '');
    setLogo(brand.logo || brand.logoUrl || '');
  }, [brand]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!namaBrand.trim()) {
      setError('Nama brand wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await saveBrandSettings(
        { namaBrand, tagline, alamatPusat, kontak, footerStruk, logo },
        actor
      );
      setSuccess('Pengaturan brand berhasil disimpan.');
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openResetModal = () => {
    setConfirmInput('');
    setResetError('');
    setResetModalOpen(true);
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOperationalResetConfirmationValid(confirmInput)) {
      setResetError(`Ketik "${RESET_CONFIRMATION_KEYWORD}" untuk mengonfirmasi.`);
      return;
    }

    setResetError('');
    setResetSuccess('');
    setResetting(true);
    try {
      const result = await resetOperationalData(actor);
      setResetSuccess(formatOperationalResetSummary(result.counts));
      setResetModalOpen(false);
      setConfirmInput('');
    } catch (err) {
      setResetError(getFirebaseErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-[0.4px] border-[#222222] pb-4 mb-5">
          <div>
            <h2 className="text-lg font-extrabold text-[#222222]">
              Pengaturan Brand & Struk
            </h2>
            <p className="text-sm text-neutral-600 mt-0.5">
              Logo dan informasi ini tampil di halaman login, sidebar, dan struk kasir. Kolom kosong tidak ditampilkan.
            </p>
          </div>
          <BrandLogo brand={{ ...brand, logo }} size="md" />
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white"
          >
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-4 py-3 text-sm font-bold text-white">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] p-4">
            <ImageUploader
              jenis="logo"
              value={logo}
              onChange={(res) => {
                setLogo(res ? res.dataUrl : '');
                setSuccess('');
              }}
              label="Logo Brand (Opsional)"
              disabled={saving}
            />
            <p className="mt-2 text-xs text-neutral-600">
              Jika dikosongkan, aplikasi menggunakan logo bawaan Hero Chicken. Klik Simpan Pengaturan Brand untuk menyimpan perubahan.
            </p>
          </div>

          <div>
            <label htmlFor="brand-nama" className="block text-sm font-bold mb-1">
              Nama Brand
            </label>
            <input
              id="brand-nama"
              type="text"
              value={namaBrand}
              onChange={(e) => setNamaBrand(e.target.value)}
              placeholder="Hero Chicken"
              required
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="brand-tagline" className="block text-sm font-bold mb-1">
              Tagline (opsional)
            </label>
            <input
              id="brand-tagline"
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Contoh: Juaranya Ayam Geprek Crispy"
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="brand-alamat" className="block text-sm font-bold mb-1">
              Alamat Pusat (opsional)
            </label>
            <textarea
              id="brand-alamat"
              rows={2}
              value={alamatPusat}
              onChange={(e) => setAlamatPusat(e.target.value)}
              placeholder="Alamat kantor pusat"
              className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="brand-kontak" className="block text-sm font-bold mb-1">
              Kontak / WhatsApp / Instagram (opsional)
            </label>
            <input
              id="brand-kontak"
              type="text"
              value={kontak}
              onChange={(e) => setKontak(e.target.value)}
              placeholder="Contoh: 0812-3456-7890"
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="brand-footer" className="block text-sm font-bold mb-1">
              Footer Struk (opsional)
            </label>
            <textarea
              id="brand-footer"
              rows={3}
              value={footerStruk}
              onChange={(e) => setFooterStruk(e.target.value)}
              placeholder="Contoh: Terima kasih sudah makan di Hero Chicken!"
              className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-6 py-2.5 text-base font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Brand'}
          </button>
        </form>
      </div>

      {/* Operational Data Reset Card */}
      <section
        aria-label="Reset Data Operasional"
        className="rounded-lg border-[0.4px] border-[#DD3010] bg-white p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)] space-y-4"
      >
        <div className="flex items-start gap-3 border-b-[0.4px] border-[#222222]/30 pb-4">
          <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] p-2 text-white shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#222222]">
              Reset Data Operasional
            </h2>
            <p className="text-sm text-neutral-600 mt-0.5">
              Hapus seluruh data operasional toko secara permanen sambil mempertahankan data inti.
            </p>
          </div>
        </div>

        {resetSuccess && (
          <div
            role="status"
            className="rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-4 py-3 text-sm font-bold text-white"
          >
            {resetSuccess}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border-[0.4px] border-[#16A34A] bg-[#F0FDF4] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#16A34A]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Tetap Dipertahankan</span>
            </div>
            <ul className="text-xs font-semibold text-[#222222] space-y-1">
              {PRESERVED_DATA_ITEMS.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border-[0.4px] border-[#DD3010]/60 bg-[#FEF2F2] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#DD3010]">
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Akan Dihapus Permanen</span>
            </div>
            <ul className="text-xs font-semibold text-[#222222] space-y-1">
              {DELETED_DATA_ITEMS.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={openResetModal}
          disabled={resetting}
          className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-5 py-2.5 text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>Hapus Semua Data (Kecuali Admin, Menu & Brand)</span>
        </button>
      </section>

      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-data-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] p-2 text-white shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h3 id="reset-data-modal-title" className="text-lg font-extrabold text-[#222222]">
                  Konfirmasi Hapus Semua Data
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !resetting && setResetModalOpen(false)}
                aria-label="Tutup modal konfirmasi"
                className="rounded-lg border-[0.4px] border-[#222222] p-1.5 hover:bg-[#FFFDF5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm text-neutral-700 leading-relaxed mb-4">
              Semua cabang, akun kasir/non-admin, transaksi, pengeluaran, foto nota, stok, counter, dan log aktivitas akan dihapus permanen.{' '}
              <strong className="text-[#222222]">Akun Admin, Daftar Menu, dan Pengaturan Brand tetap aman.</strong>
            </p>

            {resetError && (
              <div
                role="alert"
                className="mb-3 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-xs font-bold text-white"
              >
                {resetError}
              </div>
            )}

            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div>
                <label htmlFor="reset-confirm-input" className="block text-xs font-bold text-[#222222] mb-1.5">
                  Ketik <span className="font-extrabold text-[#DD3010]">{RESET_CONFIRMATION_KEYWORD}</span> untuk melanjutkan:
                </label>
                <input
                  id="reset-confirm-input"
                  type="text"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder={RESET_CONFIRMATION_KEYWORD}
                  autoComplete="off"
                  disabled={resetting}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base font-bold uppercase"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  disabled={resetting}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-bold text-[#222222] hover:bg-[#FFFDF5] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetting || !isOperationalResetConfirmationValid(confirmInput)}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-5 py-2 text-sm font-extrabold text-white hover:opacity-90 disabled:opacity-40"
                >
                  {resetting ? 'Menghapus Data...' : 'Ya, Hapus Semua Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

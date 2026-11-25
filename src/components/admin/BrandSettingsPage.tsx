import { useEffect, useState, type FormEvent } from 'react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { saveBrandSettings } from '../../services/firestore';
import type { AppUser, BrandSettings } from '../../types/index';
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
    </div>
  );
}

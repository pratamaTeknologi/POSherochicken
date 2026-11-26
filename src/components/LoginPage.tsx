import { useState, type FormEvent } from 'react';
import { getFirebaseErrorMessage } from '../firebase/config';
import { loginWithEmail } from '../services/firestore';
import type { AppUser, BrandSettings } from '../types/index';
import { BrandLogo } from './BrandLogo';

interface LoginPageProps {
  brand: BrandSettings;
  externalError?: string;
  onSuccess: (user: AppUser) => void;
}

export function LoginPage({
  brand,
  externalError,
  onSuccess,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const activeError = error || externalError || '';

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Email wajib diisi.');
      return;
    }
    if (!password) {
      setError('Password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const user = await loginWithEmail(email, password);
      onSuccess(user);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDF5] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 sm:p-8 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
        <div className="flex flex-col items-center text-center mb-5">
          <BrandLogo brand={brand} size="lg" className="mb-4" />
          <h1 className="text-2xl font-extrabold text-[#222222]">
            Selamat Datang di {brand.namaBrand || 'Hero Chicken'}
          </h1>
          {brand.tagline && (
            <p className="mt-1 text-sm font-medium text-neutral-700">{brand.tagline}</p>
          )}
        </div>

        {activeError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-semibold text-white"
          >
            {activeError}
          </div>
        )}

        <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-sm font-bold text-[#222222] mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              required
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2.5 text-base text-[#222222] focus:outline-none focus:ring-[0.4px] focus:ring-[#FFEB2B]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-bold text-[#222222] mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              required
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2.5 text-base text-[#222222] focus:outline-none focus:ring-[0.4px] focus:ring-[#FFEB2B]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[52px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-3 text-lg font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
          >
            {loading ? 'Memeriksa Akun...' : 'Masuk'}
          </button>
        </form>

        {(brand.alamatPusat || brand.kontak) && (
          <div className="mt-6 border-t-[0.4px] border-neutral-200 pt-4 text-center text-xs text-neutral-600 space-y-1">
            {brand.alamatPusat && <div>{brand.alamatPusat}</div>}
            {brand.kontak && <div>Kontak: {brand.kontak}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

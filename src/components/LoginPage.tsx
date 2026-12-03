import { useState, type FormEvent } from 'react';
import { Delete, Eye, EyeOff, KeyRound, Moon, ShieldCheck, Sun } from 'lucide-react';
import { getFirebaseErrorMessage } from '../firebase/config';
import { loginWithEmail, loginWithPin } from '../services/firestore';
import type { AppUser, BrandSettings, ShiftId } from '../types/index';
import { isValidKasirPin, KASIR_PIN_LENGTH, sanitizePinInput } from '../utils/pinAuth';
import { getDefaultShiftForDate, SHIFT_OPTIONS } from '../utils/shift';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginPageProps {
  brand: BrandSettings;
  externalError?: string;
  onSuccess: (user: AppUser, shift?: ShiftId) => void;
}

type LoginTab = 'kasir' | 'admin';

export function LoginPage({
  brand,
  externalError,
  onSuccess,
}: LoginPageProps) {
  const [activeTab, setActiveTab] = useState<LoginTab>('kasir');

  const [selectedShift, setSelectedShift] = useState<ShiftId>(() => getDefaultShiftForDate());
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const activeError = error || externalError || '';

  const handleSelectTab = (tab: LoginTab) => {
    if (loading || tab === activeTab) return;
    setActiveTab(tab);
    setError('');
  };

  const handleAppendDigit = (digit: string) => {
    if (loading) return;
    setError('');
    setPin((prev) => sanitizePinInput(`${prev}${digit}`));
  };

  const handleBackspace = () => {
    if (loading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClearPin = () => {
    if (loading) return;
    setError('');
    setPin('');
  };

  const handleKasirSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPin = sanitizePinInput(pin);
    if (!isValidKasirPin(cleanPin)) {
      setError(`PIN kasir harus tepat ${KASIR_PIN_LENGTH} digit angka.`);
      return;
    }

    setLoading(true);
    try {
      const user = await loginWithPin(cleanPin, selectedShift);
      onSuccess(user, selectedShift);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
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
      const user = await loginWithEmail(email, password, 'admin');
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
          <PWAInstallButton variant="light" className="mt-3" />
        </div>

        {/* Role Selector Tabs */}
        <div
          role="tablist"
          aria-label="Pilih tipe login"
          className="grid grid-cols-2 gap-2 rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] p-1.5 mb-5"
        >
          <button
            type="button"
            role="tab"
            id="tab-kasir"
            aria-selected={activeTab === 'kasir'}
            aria-controls="panel-kasir"
            onClick={() => handleSelectTab('kasir')}
            disabled={loading}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] px-3 py-2 text-sm font-extrabold transition-colors ${
              activeTab === 'kasir'
                ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                : 'border-transparent bg-transparent text-neutral-700 hover:bg-white'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            <span>Login Kasir</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-admin"
            aria-selected={activeTab === 'admin'}
            aria-controls="panel-admin"
            onClick={() => handleSelectTab('admin')}
            disabled={loading}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] px-3 py-2 text-sm font-extrabold transition-colors ${
              activeTab === 'admin'
                ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                : 'border-transparent bg-transparent text-neutral-700 hover:bg-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Login Admin</span>
          </button>
        </div>

        {activeError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-semibold text-white"
          >
            {activeError}
          </div>
        )}

        {activeTab === 'kasir' ? (
          <form
            id="panel-kasir"
            role="tabpanel"
            aria-labelledby="tab-kasir"
            onSubmit={handleKasirSubmit}
            className="space-y-4"
            noValidate
          >
            {/* Shift Selector */}
            <div>
              <div className="text-sm font-bold text-[#222222] mb-1.5">Pilih Shift Kerja</div>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilih Shift Kerja">
                {SHIFT_OPTIONS.map((opt) => {
                  const isSelected = selectedShift === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedShift(opt.id)}
                      aria-pressed={isSelected}
                      disabled={loading}
                      className={`min-h-[54px] rounded-lg border-[0.4px] px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'border-[#222222] bg-[#FFEB2B] text-[#222222]'
                          : 'border-[#222222]/50 bg-[#FFFDF5] text-[#222222] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-extrabold text-sm">
                        {opt.id === 'shift1' ? (
                          <Sun className="h-4 w-4 shrink-0" />
                        ) : (
                          <Moon className="h-4 w-4 shrink-0" />
                        )}
                        <span>{opt.shortLabel}</span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-neutral-700">
                        {opt.timeRange}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-pin" className="block text-sm font-bold text-[#222222]">
                  PIN Kasir (6 Digit)
                </label>
                <span className="text-xs font-bold text-neutral-600 tabular-nums">
                  {pin.length} / {KASIR_PIN_LENGTH}
                </span>
              </div>
              <div className="relative">
                <input
                  id="login-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={KASIR_PIN_LENGTH}
                  value={pin}
                  onChange={(e) => {
                    setError('');
                    setPin(sanitizePinInput(e.target.value));
                  }}
                  placeholder="Masukkan 6 digit PIN"
                  autoComplete="one-time-code"
                  required
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-white pl-4 pr-12 py-2.5 text-center text-xl font-extrabold tracking-[0.35em] text-[#222222] placeholder:tracking-normal placeholder:text-sm placeholder:font-medium focus:outline-none focus:ring-[0.4px] focus:ring-[#FFEB2B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-neutral-700 hover:bg-[#FFFDF5]"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Touch-friendly Numeric PIN Keypad */}
            <div className="grid grid-cols-3 gap-2" aria-label="Tombol angka PIN">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppendDigit(digit)}
                  disabled={loading || pin.length >= KASIR_PIN_LENGTH}
                  aria-label={`Angka ${digit}`}
                  className="min-h-[46px] rounded-lg border-[0.4px] border-[#222222]/50 bg-[#FFFDF5] text-lg font-extrabold text-[#222222] hover:bg-[#FFEB2B] active:bg-[#FFB81C] disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClearPin}
                disabled={loading || pin.length === 0}
                className="min-h-[46px] rounded-lg border-[0.4px] border-[#222222]/50 bg-white text-xs font-extrabold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
              >
                Bersihkan
              </button>
              <button
                type="button"
                onClick={() => handleAppendDigit('0')}
                disabled={loading || pin.length >= KASIR_PIN_LENGTH}
                aria-label="Angka 0"
                className="min-h-[46px] rounded-lg border-[0.4px] border-[#222222]/50 bg-[#FFFDF5] text-lg font-extrabold text-[#222222] hover:bg-[#FFEB2B] active:bg-[#FFB81C] disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                disabled={loading || pin.length === 0}
                aria-label="Hapus satu digit"
                className="min-h-[46px] inline-flex items-center justify-center rounded-lg border-[0.4px] border-[#222222]/50 bg-white text-[#222222] hover:bg-neutral-100 disabled:opacity-50"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[52px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-3 text-lg font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
            >
              {loading ? 'Memeriksa PIN...' : 'Masuk Kasir'}
            </button>
          </form>
        ) : (
          <form
            id="panel-admin"
            role="tabpanel"
            aria-labelledby="tab-admin"
            onSubmit={handleAdminSubmit}
            className="space-y-4"
            noValidate
          >
            <div>
              <label htmlFor="login-email" className="block text-sm font-bold text-[#222222] mb-1.5">
                Email Admin
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@email.com"
                required
                disabled={loading}
                className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2.5 text-base text-[#222222] focus:outline-none focus:ring-[0.4px] focus:ring-[#FFEB2B]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-bold text-[#222222] mb-1.5">
                Password Admin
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
              {loading ? 'Memeriksa Akun...' : 'Masuk Admin'}
            </button>
          </form>
        )}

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

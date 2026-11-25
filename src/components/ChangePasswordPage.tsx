import { useState, type FormEvent } from 'react';
import { getFirebaseErrorMessage } from '../firebase/config';
import { changeUserPassword } from '../services/firestore';
import type { AppUser } from '../types/index';

interface ChangePasswordPageProps {
  user: AppUser;
  onPasswordChanged?: () => void;
}

export function ChangePasswordPage({ user, onPasswordChanged }: ChangePasswordPageProps) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!oldPassword) {
      setError('Password lama wajib diisi.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    if (oldPassword === newPassword) {
      setError('Password baru harus berbeda dari password lama.');
      return;
    }

    setSaving(true);
    try {
      await changeUserPassword(oldPassword, newPassword, user);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password berhasil diperbarui.');
      if (onPasswordChanged) onPasswordChanged();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setError('Password lama tidak sesuai.');
      } else {
        setError(getFirebaseErrorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
      <h2 className="text-xl font-extrabold text-[#222222]">Ganti Password</h2>
      <p className="mt-1 text-sm text-neutral-600">
        Perbarui password untuk akun <span className="font-bold text-[#222222]">{user.email}</span>.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white"
        >
          {error}
        </div>
      )}

      {success && (
        <div className="mt-4 rounded-lg border-[0.4px] border-[#222222] bg-[#16A34A] px-4 py-3 text-sm font-bold text-white">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="pw-old" className="block text-sm font-bold text-[#222222] mb-1">
            Password Lama
          </label>
          <input
            id="pw-old"
            type="password"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            placeholder="Masukkan password saat ini"
            required
            disabled={saving}
            className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
          />
        </div>

        <div>
          <label htmlFor="pw-new" className="block text-sm font-bold text-[#222222] mb-1">
            Password Baru (minimal 8 karakter)
          </label>
          <input
            id="pw-new"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimal 8 karakter"
            required
            disabled={saving}
            className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
          />
        </div>

        <div>
          <label htmlFor="pw-confirm" className="block text-sm font-bold text-[#222222] mb-1">
            Konfirmasi Password Baru
          </label>
          <input
            id="pw-confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Ulangi password baru"
            required
            disabled={saving}
            className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-6 py-2.5 text-base font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
        >
          {saving ? 'Menyimpan...' : 'Simpan Password Baru'}
        </button>
      </form>
    </div>
  );
}

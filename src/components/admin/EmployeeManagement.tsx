import { useState, type FormEvent } from 'react';
import { KeyRound, Pencil, Plus, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import {
  createEmployee,
  sendEmployeePasswordReset,
  updateEmployee,
} from '../../services/firestore';
import type { AccountStatus, AppUser, Branch, UserRole } from '../../types/index';
import { ConfirmModal } from '../ConfirmModal';
import { ImageUploader } from '../ImageUploader';

interface EmployeeManagementProps {
  users: AppUser[];
  branches: Branch[];
  actor: AppUser;
}

export function EmployeeManagement({
  users,
  branches,
  actor,
}: EmployeeManagementProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('kasir');
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState<AccountStatus>('aktif');
  const [foto, setFoto] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [resetting, setResetting] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<AppUser | null>(null);
  const [toggling, setToggling] = useState(false);

  const branchMap = new Map(branches.map((b) => [b.id, b]));

  const openAddModal = () => {
    setEditingUser(null);
    setNama('');
    setEmail('');
    setPassword('');
    setRole(branches.length > 0 ? 'kasir' : 'admin');
    setBranchId(branches[0]?.id || '');
    setStatus('aktif');
    setFoto('');
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const openEditModal = (emp: AppUser) => {
    setEditingUser(emp);
    setNama(emp.nama);
    setEmail(emp.email);
    setPassword('');
    setRole(emp.role);
    setBranchId(emp.branchId || branches[0]?.id || '');
    setStatus(emp.status);
    setFoto(emp.foto || '');
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nama.trim()) {
      setError('Nama karyawan wajib diisi.');
      return;
    }

    if (!editingUser) {
      if (!email.trim()) {
        setError('Email wajib diisi.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
    }

    if (role === 'kasir' && !branchId) {
      setError('Cabang penugasan wajib dipilih untuk role Kasir.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await updateEmployee(editingUser, { nama, role, branchId, status, foto }, actor);
        setNotice(`Data akun ${nama.trim()} berhasil diperbarui.`);
      } else {
        await createEmployee({ nama, email, password, role, branchId, foto }, actor);
        setNotice(`Akun ${role === 'admin' ? 'Admin' : 'Kasir'} ${nama.trim()} berhasil dibuat.`);
      }
      setModalOpen(false);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    setError('');
    try {
      await sendEmployeePasswordReset(resetTarget, actor);
      setNotice(`Email reset password telah dikirim ke ${resetTarget.email}.`);
      setResetTarget(null);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
      setResetTarget(null);
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextStatus: AccountStatus = toggleTarget.status === 'aktif' ? 'nonaktif' : 'aktif';
      await updateEmployee(
        toggleTarget,
        {
          nama: toggleTarget.nama,
          role: toggleTarget.role,
          branchId: toggleTarget.branchId,
          status: nextStatus,
        },
        actor
      );
      setNotice(
        `Akun ${toggleTarget.nama} berhasil di${nextStatus === 'aktif' ? 'aktifkan' : 'nonaktifkan'}.`
      );
      setToggleTarget(null);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
      setToggleTarget(null);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm font-medium text-neutral-700">
          Kelola akun Admin dan Kasir cabang. Akun berstatus nonaktif tidak bisa login.
        </p>
        <button
          type="button"
          onClick={openAddModal}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>Tambah Karyawan</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-3 text-sm font-bold text-[#222222]">
          {notice}
        </div>
      )}

      {error && !modalOpen && (
        <div
          role="alert"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white"
        >
          {error}
        </div>
      )}

      {users.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-xl font-extrabold text-[#222222]">Belum ada karyawan terdaftar</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Klik Tambah Karyawan untuk membuat akun Admin atau Kasir cabang.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Karyawan</span>
          </button>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Nama</th>
                  <th className="px-4 py-3 font-bold">Email</th>
                  <th className="px-4 py-3 font-bold">Role</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {users.map((emp) => {
                  const branch = branchMap.get(emp.branchId);
                  const isSelf = emp.uid === actor.uid;
                  return (
                    <tr key={emp.uid} className="hover:bg-[#FFFDF5]">
                      <td className="px-4 py-3 font-extrabold text-[#222222]">
                        <div className="flex items-center gap-3">
                          {emp.foto ? (
                            <img
                              src={emp.foto}
                              alt={emp.nama}
                              loading="lazy"
                              className="w-9 h-9 shrink-0 rounded-full border-[0.4px] border-[#222222] object-cover bg-white"
                            />
                          ) : (
                            <div className="w-9 h-9 shrink-0 rounded-full border-[0.4px] border-[#222222] bg-[#FFEB2B] flex items-center justify-center text-xs font-extrabold text-[#222222]">
                              {emp.nama.trim().charAt(0).toUpperCase() || 'K'}
                            </div>
                          )}
                          <span>
                            {emp.nama}
                            {isSelf && (
                              <span className="ml-2 text-xs font-bold text-neutral-500">(Anda)</span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-neutral-700">{emp.email}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                            emp.role === 'admin'
                              ? 'bg-[#FFEB2B] text-[#222222]'
                              : 'bg-white text-[#222222]'
                          }`}
                        >
                          {emp.role === 'admin' ? 'Admin' : 'Kasir'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#222222]">
                        {emp.role === 'admin'
                          ? 'Semua Cabang (Pusat)'
                          : branch
                          ? `${branch.nama} (${branch.kode})`
                          : 'Belum ditentukan'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg border-[0.4px] border-[#222222] px-2.5 py-0.5 text-xs font-extrabold ${
                            emp.status === 'aktif'
                              ? 'bg-[#16A34A] text-white'
                              : 'bg-[#DD3010] text-white'
                          }`}
                        >
                          {emp.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            aria-label={`Edit ${emp.nama}`}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFEB2B]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTarget(emp)}
                            aria-label={`Reset password ${emp.nama}`}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFB81C]"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Reset Password</span>
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setToggleTarget(emp)}
                              className={`min-h-[36px] rounded-lg border-[0.4px] border-[#222222] px-3 py-1 text-xs font-extrabold ${
                                emp.status === 'aktif'
                                  ? 'bg-[#DD3010] text-white'
                                  : 'bg-[#16A34A] text-white'
                              }`}
                            >
                              {emp.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Employee Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[90vh] overflow-y-auto shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="employee-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editingUser ? 'Edit Akun Karyawan' : 'Tambah Akun Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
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
                jenis="karyawan"
                value={foto}
                onChange={(res) => setFoto(res ? res.dataUrl : '')}
                label="Foto Profil Karyawan (Opsional)"
                disabled={saving}
              />

              <div>
                <label htmlFor="emp-nama" className="block text-sm font-bold mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="emp-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Siti Aminah"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div>
                <label htmlFor="emp-role" className="block text-sm font-bold mb-1">
                  Role Akun
                </label>
                <select
                  id="emp-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base font-bold"
                >
                  <option value="kasir">Kasir</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {!editingUser && (
                <>
                  <div>
                    <label htmlFor="emp-email" className="block text-sm font-bold mb-1">
                      Email Login
                    </label>
                    <input
                      id="emp-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      required
                      className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="emp-password" className="block text-sm font-bold mb-1">
                      Password Awal (min. 6 karakter)
                    </label>
                    <input
                      id="emp-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      required
                      className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                    />
                  </div>
                </>
              )}

              {role === 'kasir' && (
                <div>
                  <label htmlFor="emp-branch" className="block text-sm font-bold mb-1">
                    Cabang Penugasan
                  </label>
                  {branches.length === 0 ? (
                    <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FEF9C3] px-3.5 py-2.5 text-xs font-bold text-[#222222]">
                      Belum ada cabang. Tambahkan cabang terlebih dahulu atau pilih role Admin.
                    </div>
                  ) : (
                    <select
                      id="emp-branch"
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nama} ({b.kode})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {editingUser && (
                <div>
                  <label htmlFor="emp-status" className="block text-sm font-bold mb-1">
                    Status Akun
                  </label>
                  <select
                    id="emp-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AccountStatus)}
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || (role === 'kasir' && branches.length === 0)}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 font-extrabold hover:bg-[#FFB81C] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(resetTarget)}
        title="Kirim Email Reset Password?"
        message={`Sistem akan mengirim tautan reset password ke email ${resetTarget?.email}.`}
        confirmLabel="Kirim Email Reset"
        variant="primary"
        loading={resetting}
        onConfirm={handleConfirmReset}
        onCancel={() => setResetTarget(null)}
      />

      <ConfirmModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.status === 'aktif' ? 'Nonaktifkan Akun?' : 'Aktifkan Akun?'}
        message={
          toggleTarget?.status === 'aktif'
            ? `Akun "${toggleTarget?.nama}" tidak akan bisa login ke sistem sampai diaktifkan kembali.`
            : `Aktifkan kembali akun "${toggleTarget?.nama}"?`
        }
        confirmLabel={toggleTarget?.status === 'aktif' ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan'}
        variant={toggleTarget?.status === 'aktif' ? 'danger' : 'primary'}
        loading={toggling}
        onConfirm={handleConfirmToggle}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}

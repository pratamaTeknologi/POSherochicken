import { useMemo, useState, type FormEvent } from 'react';
import { KeyRound, Pencil, Plus, Trash2, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import {
  changeKasirPin,
  createEmployee,
  deleteEmployee,
  sendEmployeePasswordReset,
  updateEmployee,
} from '../../services/firestore';
import type { AccountStatus, AppUser, Branch, UserRole } from '../../types/index';
import { buildFilterSummaryText, countActiveFilters } from '../../utils/filterUi';
import { isValidKasirPin, KASIR_PIN_LENGTH, sanitizePinInput } from '../../utils/pinAuth';
import { ConfirmModal } from '../ConfirmModal';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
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
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserRole>('kasir');
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState<AccountStatus>('aktif');
  const [foto, setFoto] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [pinTarget, setPinTarget] = useState<AppUser | null>(null);
  const [newPin, setNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [resetting, setResetting] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<AppUser | null>(null);
  const [toggling, setToggling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const filteredUsers = useMemo(() => {
    return users.filter((emp) => {
      if (roleFilter !== 'ALL' && emp.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && emp.status !== statusFilter) return false;
      if (branchFilter !== 'ALL') {
        if (emp.role === 'admin' || emp.branchId !== branchFilter) return false;
      }
      return true;
    });
  }, [users, roleFilter, branchFilter, statusFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setNama('');
    setEmail('');
    setPassword('');
    setPin('');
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
    setEmail(emp.email || '');
    setPassword('');
    setPin('');
    setRole(emp.role);
    setBranchId(emp.branchId || branches[0]?.id || '');
    setStatus(emp.status);
    setFoto(emp.foto || '');
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const openPinModal = (emp: AppUser) => {
    setPinTarget(emp);
    setNewPin('');
    setPinError('');
    setNotice('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nama.trim()) {
      setError('Nama karyawan wajib diisi.');
      return;
    }

    if (!editingUser) {
      if (role === 'kasir') {
        if (!isValidKasirPin(pin)) {
          setError(`PIN kasir harus tepat ${KASIR_PIN_LENGTH} digit angka.`);
          return;
        }
      } else {
        if (!email.trim()) {
          setError('Email wajib diisi untuk akun Admin.');
          return;
        }
        if (password.length < 6) {
          setError('Password minimal 6 karakter.');
          return;
        }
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
      } else if (role === 'kasir') {
        await createEmployee({ nama, pin, role: 'kasir', branchId, foto }, actor);
        setNotice(`Akun Kasir ${nama.trim()} berhasil dibuat dengan login PIN.`);
      } else {
        await createEmployee({ nama, email, password, role: 'admin', branchId: '', foto }, actor);
        setNotice(`Akun Admin ${nama.trim()} berhasil dibuat.`);
      }
      setModalOpen(false);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinTarget) return;
    setPinError('');

    if (!isValidKasirPin(newPin)) {
      setPinError(`PIN baru harus tepat ${KASIR_PIN_LENGTH} digit angka.`);
      return;
    }

    setSavingPin(true);
    try {
      await changeKasirPin(pinTarget, newPin, actor);
      setNotice(`PIN login kasir ${pinTarget.nama} berhasil diperbarui.`);
      setPinTarget(null);
    } catch (err) {
      setPinError(getFirebaseErrorMessage(err));
    } finally {
      setSavingPin(false);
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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteEmployee(deleteTarget, actor);
      setNotice(`Akun ${deleteTarget.nama} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm font-medium text-neutral-700">
          Kelola akun Admin (Email & Password) dan Kasir cabang (PIN 6 digit). Akun nonaktif tidak bisa login.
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

      {users.length > 0 && (
        <ExpandableFilterPanel
          title="Filter Karyawan"
          ariaLabel="Filter Daftar Karyawan"
          summary={buildFilterSummaryText([
            roleFilter === 'ALL'
              ? 'Semua Role'
              : roleFilter === 'admin'
              ? 'Admin'
              : 'Kasir',
            branchFilter === 'ALL'
              ? 'Semua Cabang'
              : (branchMap.get(branchFilter)?.nama ?? 'Cabang Dipilih'),
            statusFilter === 'ALL'
              ? 'Semua Status'
              : statusFilter === 'aktif'
              ? 'Aktif'
              : 'Nonaktif',
            `${filteredUsers.length} karyawan`,
          ])}
          activeCount={countActiveFilters([
            roleFilter !== 'ALL',
            branchFilter !== 'ALL',
            statusFilter !== 'ALL',
          ])}
          onReset={() => {
            setRoleFilter('ALL');
            setBranchFilter('ALL');
            setStatusFilter('ALL');
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="emp-filter-role" className="block text-xs font-bold text-neutral-600 mb-1">
                Role
              </label>
              <select
                id="emp-filter-role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
                className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="ALL">Semua Role</option>
                <option value="kasir">Kasir</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div>
              <label htmlFor="emp-filter-branch" className="block text-xs font-bold text-neutral-600 mb-1">
                Cabang
              </label>
              <select
                id="emp-filter-branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="ALL">Semua Cabang</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama} ({b.kode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="emp-filter-status" className="block text-xs font-bold text-neutral-600 mb-1">
                Status Akun
              </label>
              <select
                id="emp-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
                className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="ALL">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
        </ExpandableFilterPanel>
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
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Tidak ada karyawan yang cocok</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Ubah atau reset filter untuk melihat seluruh karyawan terdaftar.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white overflow-hidden shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#222222] text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Nama</th>
                  <th className="px-4 py-3 font-bold">Akses Login</th>
                  <th className="px-4 py-3 font-bold">Role</th>
                  <th className="px-4 py-3 font-bold">Cabang</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.4px] divide-neutral-200">
                {filteredUsers.map((emp) => {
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
                      <td className="px-4 py-3 text-neutral-700">
                        {emp.role === 'kasir' ? (
                          <span className="inline-block rounded-lg border-[0.4px] border-[#222222]/40 bg-[#FFFDF5] px-2.5 py-0.5 text-xs font-extrabold text-[#222222]">
                            PIN 6 Digit
                          </span>
                        ) : (
                          emp.email || '-'
                        )}
                      </td>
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

                          {emp.role === 'kasir' ? (
                            <button
                              type="button"
                              onClick={() => openPinModal(emp)}
                              aria-label={`Ganti PIN ${emp.nama}`}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFB81C]"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Ganti PIN</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setResetTarget(emp)}
                              aria-label={`Reset password ${emp.nama}`}
                              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-bold hover:bg-[#FFB81C]"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Reset Password</span>
                            </button>
                          )}

                          {!isSelf && (
                            <>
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
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(emp)}
                                aria-label={`Hapus ${emp.nama}`}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1 text-xs font-extrabold text-[#DD3010] hover:bg-[#DD3010] hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            </>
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
                  disabled={Boolean(editingUser)}
                  onChange={(e) => {
                    setError('');
                    setRole(e.target.value as UserRole);
                  }}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base font-bold disabled:bg-neutral-100"
                >
                  <option value="kasir">Kasir (Login PIN)</option>
                  <option value="admin">Admin (Login Email & Password)</option>
                </select>
              </div>

              {!editingUser && role === 'kasir' && (
                <div>
                  <label htmlFor="emp-pin" className="block text-sm font-bold mb-1">
                    PIN Kasir (6 Digit Angka)
                  </label>
                  <input
                    id="emp-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={KASIR_PIN_LENGTH}
                    value={pin}
                    onChange={(e) => setPin(sanitizePinInput(e.target.value))}
                    placeholder="Contoh: 123456"
                    required
                    className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base font-bold tracking-[0.25em]"
                  />
                  <p className="mt-1 text-xs text-neutral-600">
                    Kasir login hanya menggunakan PIN ini tanpa email maupun password.
                  </p>
                </div>
              )}

              {!editingUser && role === 'admin' && (
                <>
                  <div>
                    <label htmlFor="emp-email" className="block text-sm font-bold mb-1">
                      Email Login Admin
                    </label>
                    <input
                      id="emp-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@email.com"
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

      {/* Ganti PIN Kasir Modal */}
      {pinTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-modal-title"
        >
          <div className="w-full max-w-sm rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="pin-modal-title" className="text-lg font-extrabold text-[#222222]">
                Ganti PIN Kasir
              </h2>
              <button
                type="button"
                onClick={() => setPinTarget(null)}
                aria-label="Tutup"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-neutral-700 mb-4">
              Atur PIN 6 digit baru untuk kasir <span className="font-bold text-[#222222]">{pinTarget.nama}</span>.
            </p>

            {pinError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {pinError}
              </div>
            )}

            <form onSubmit={handleSavePin} className="space-y-4">
              <div>
                <label htmlFor="emp-new-pin" className="block text-sm font-bold mb-1">
                  PIN Baru (6 Digit Angka)
                </label>
                <input
                  id="emp-new-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={KASIR_PIN_LENGTH}
                  value={newPin}
                  onChange={(e) => setNewPin(sanitizePinInput(e.target.value))}
                  placeholder="Masukkan 6 digit PIN baru"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base font-bold tracking-[0.25em]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPinTarget(null)}
                  disabled={savingPin}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 font-extrabold hover:bg-[#FFB81C] disabled:opacity-50"
                >
                  {savingPin ? 'Menyimpan...' : 'Simpan PIN'}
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Akun Karyawan?"
        message={`Akun "${deleteTarget?.nama}" akan dihapus permanen dan tidak bisa lagi login ke sistem.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

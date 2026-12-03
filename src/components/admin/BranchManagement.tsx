import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../../firebase/config';
import { saveBranch, toggleBranchStatus } from '../../services/firestore';
import type { AppUser, Branch, BranchStatus } from '../../types/index';
import { buildFilterSummaryText } from '../../utils/filterUi';
import { sanitizeBranchCode } from '../../utils/format';
import { ConfirmModal } from '../ConfirmModal';
import { ExpandableFilterPanel } from '../ExpandableFilterPanel';
import { ImageUploader } from '../ImageUploader';

interface BranchManagementProps {
  branches: Branch[];
  actor: AppUser;
}

export function BranchManagement({ branches, actor }: BranchManagementProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  const [nama, setNama] = useState('');
  const [kode, setKode] = useState('');
  const [alamat, setAlamat] = useState('');
  const [foto, setFoto] = useState('');
  const [status, setStatus] = useState<BranchStatus>('aktif');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [confirmTarget, setConfirmTarget] = useState<Branch | null>(null);
  const [toggling, setToggling] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | BranchStatus>('ALL');

  const filteredBranches = useMemo(() => {
    if (statusFilter === 'ALL') return branches;
    return branches.filter((b) => b.status === statusFilter);
  }, [branches, statusFilter]);

  const openAddModal = () => {
    setEditingBranch(null);
    setNama('');
    setKode('');
    setAlamat('');
    setFoto('');
    setStatus('aktif');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (branch: Branch) => {
    setEditingBranch(branch);
    setNama(branch.nama);
    setKode(branch.kode);
    setAlamat(branch.alamat);
    setFoto(branch.foto || '');
    setStatus(branch.status);
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = sanitizeBranchCode(kode);
    if (!nama.trim()) {
      setError('Nama cabang wajib diisi.');
      return;
    }
    if (cleanCode.length !== 3) {
      setError('Kode cabang harus tepat 3 huruf (contoh: JKT).');
      return;
    }
    if (!alamat.trim()) {
      setError('Alamat cabang wajib diisi.');
      return;
    }

    const duplicate = branches.find(
      (b) => b.kode === cleanCode && b.id !== editingBranch?.id
    );
    if (duplicate) {
      setError(`Kode "${cleanCode}" sudah dipakai cabang ${duplicate.nama}.`);
      return;
    }

    setSaving(true);
    try {
      await saveBranch(
        {
          id: editingBranch?.id,
          nama,
          kode: cleanCode,
          alamat,
          foto,
          status,
        },
        actor
      );
      setModalOpen(false);
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (branch: Branch) => {
    if (branch.status === 'aktif') {
      setConfirmTarget(branch);
      return;
    }
    await toggleBranchStatus(branch, actor);
  };

  const handleConfirmDeactivate = async () => {
    if (!confirmTarget) return;
    setToggling(true);
    try {
      await toggleBranchStatus(confirmTarget, actor);
      setConfirmTarget(null);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium text-neutral-700">
          Kode cabang 3 huruf digunakan otomatis pada nomor transaksi (contoh: HC-JKT-20261125-0001).
        </p>
        <button
          type="button"
          onClick={openAddModal}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>Tambah Cabang</span>
        </button>
      </div>

      {branches.length > 0 && (
        <ExpandableFilterPanel
          title="Filter Cabang"
          ariaLabel="Filter Status Cabang"
          summary={buildFilterSummaryText([
            statusFilter === 'ALL'
              ? 'Semua Status'
              : statusFilter === 'aktif'
              ? 'Aktif'
              : 'Nonaktif',
            `${filteredBranches.length} cabang`,
          ])}
          activeCount={statusFilter !== 'ALL' ? 1 : 0}
          onReset={() => setStatusFilter('ALL')}
        >
          <div>
            <div className="text-xs font-bold text-neutral-600 mb-2">Status Cabang</div>
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'aktif', 'nonaktif'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-4 py-1.5 text-sm font-bold whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#FFEB2B] text-[#222222]'
                      : 'bg-white text-[#222222] hover:bg-[#FFFDF5]'
                  }`}
                >
                  {st === 'ALL' ? 'Semua Status' : st === 'aktif' ? 'Aktif' : 'Nonaktif'}
                </button>
              ))}
            </div>
          </div>
        </ExpandableFilterPanel>
      )}

      {branches.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-xl font-extrabold text-[#222222]">Belum ada cabang</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Belum ada cabang. Klik Tambah Cabang untuk mulai mendaftarkan outlet pertama Anda.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2.5 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
          >
            <Plus className="h-5 w-5" />
            <span>Tambah Cabang</span>
          </button>
        </div>
      ) : filteredBranches.length === 0 ? (
        <div className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-10 text-center shadow-[0_2px_8px_rgba(34,34,34,0.08)]">
          <h2 className="text-lg font-extrabold text-[#222222]">Tidak ada cabang yang cocok</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Ubah atau reset filter status untuk melihat cabang lainnya.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBranches.map((branch) => (
            <div
              key={branch.id}
              className="rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 flex flex-col justify-between gap-4 shadow-[0_2px_8px_rgba(34,34,34,0.08)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {branch.foto ? (
                      <img
                        src={branch.foto}
                        alt={branch.nama}
                        loading="lazy"
                        className="w-14 h-14 shrink-0 rounded-lg border-[0.4px] border-[#222222] object-cover bg-white"
                      />
                    ) : (
                      <div className="w-14 h-14 shrink-0 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] flex items-center justify-center font-extrabold text-base text-[#222222]">
                        {branch.kode}
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="inline-block rounded border-[0.4px] border-[#222222] bg-[#FFEB2B] px-2 py-0.5 text-xs font-extrabold font-mono-num text-[#222222]">
                        {branch.kode}
                      </span>
                      <h2 className="mt-1.5 text-lg font-extrabold text-[#222222] leading-snug">
                        {branch.nama}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`rounded-lg border-[0.4px] border-[#222222] px-2.5 py-1 text-xs font-extrabold whitespace-nowrap shrink-0 ${
                      branch.status === 'aktif'
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-[#DD3010] text-white'
                    }`}
                  >
                    {branch.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-2.5 text-sm text-neutral-700">{branch.alamat}</p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t-[0.4px] border-neutral-100">
                <button
                  type="button"
                  onClick={() => openEditModal(branch)}
                  className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-3 py-1.5 text-xs font-bold text-[#222222] hover:bg-[#FFEB2B]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(branch)}
                  className={`flex-1 min-h-[40px] rounded-lg border-[0.4px] border-[#222222] px-3 py-1.5 text-xs font-extrabold ${
                    branch.status === 'aktif'
                      ? 'bg-[#DD3010] text-white hover:bg-[#b8260b]'
                      : 'bg-[#16A34A] text-white'
                  }`}
                >
                  {branch.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 max-h-[90vh] overflow-y-auto shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="branch-modal-title" className="text-xl font-extrabold text-[#222222]">
                {editingBranch ? 'Edit Cabang' : 'Tambah Cabang Baru'}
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
                jenis="cabang"
                value={foto}
                onChange={(res) => setFoto(res ? res.dataUrl : '')}
                label="Foto Outlet / Cabang (Opsional)"
                disabled={saving}
              />

              <div>
                <label htmlFor="branch-nama" className="block text-sm font-bold mb-1">
                  Nama Cabang
                </label>
                <input
                  id="branch-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Hero Chicken Kemang"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div>
                <label htmlFor="branch-kode" className="block text-sm font-bold mb-1">
                  Kode Cabang (3 Huruf)
                </label>
                <input
                  id="branch-kode"
                  type="text"
                  maxLength={3}
                  value={kode}
                  onChange={(e) => setKode(sanitizeBranchCode(e.target.value))}
                  placeholder="Contoh: KMG"
                  required
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base font-mono-num font-extrabold uppercase"
                />
              </div>

              <div>
                <label htmlFor="branch-alamat" className="block text-sm font-bold mb-1">
                  Alamat Lengkap
                </label>
                <textarea
                  id="branch-alamat"
                  rows={3}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Jl. Kemang Raya No. 12, Jakarta Selatan"
                  required
                  className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
                />
              </div>

              <div>
                <label htmlFor="branch-status" className="block text-sm font-bold mb-1">
                  Status Cabang
                </label>
                <select
                  id="branch-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BranchStatus)}
                  className="w-full min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-base"
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>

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
                  disabled={saving}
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
        open={Boolean(confirmTarget)}
        title="Nonaktifkan Cabang?"
        message={`Jika cabang "${confirmTarget?.nama}" dinonaktifkan, kasir yang bertugas di cabang ini tidak bisa melayani transaksi sampai cabang diaktifkan kembali.`}
        confirmLabel="Ya, Nonaktifkan"
        loading={toggling}
        onConfirm={handleConfirmDeactivate}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}

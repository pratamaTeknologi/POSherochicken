import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../firebase/config';
import { cancelTransaction } from '../services/firestore';
import type { AppUser, Transaction } from '../types/index';
import { formatRupiah } from '../utils/format';
import { MAX_CANCEL_REASON_LENGTH, validateCancelReason } from '../utils/transactionCancel';

interface CancelTransactionModalProps {
  transaction: Transaction | null;
  actor: AppUser;
  onClose: () => void;
}

export function CancelTransactionModal({
  transaction,
  actor,
  onClose,
}: CancelTransactionModalProps) {
  const [alasanBatal, setAlasanBatal] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setAlasanBatal('');
    setError('');
    setCancelling(false);
  }, [transaction?.id]);

  if (!transaction) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const validation = validateCancelReason(alasanBatal);
    if (!validation.valid) {
      setError(validation.error ?? 'Alasan pembatalan wajib diisi.');
      return;
    }

    setCancelling(true);
    try {
      await cancelTransaction(transaction, validation.cleanReason, actor);
      onClose();
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-tx-title"
    >
      <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-6 shadow-md">
        <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
          <h2 id="cancel-tx-title" className="text-xl font-extrabold text-[#222222]">
            Batalkan Transaksi
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={cancelling}
            aria-label="Tutup"
            className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5 hover:bg-neutral-100 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-neutral-700 mb-4">
          Transaksi <strong className="font-mono-num">{transaction.nomorTransaksi}</strong>{' '}
          sebesar <strong className="font-mono-num">{formatRupiah(transaction.total)}</strong> akan
          ditandai sebagai <strong>dibatalkan</strong> dan tidak dihitung ke omzet. Data tetap
          tersimpan untuk audit.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-sm font-bold text-white"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor="cancel-reason" className="block text-sm font-bold text-[#222222]">
                Alasan Pembatalan (Wajib)
              </label>
              <span className="text-xs font-mono-num text-neutral-500">
                {alasanBatal.trim().length}/{MAX_CANCEL_REASON_LENGTH}
              </span>
            </div>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={MAX_CANCEL_REASON_LENGTH}
              value={alasanBatal}
              onChange={(e) => setAlasanBatal(e.target.value)}
              placeholder="Contoh: Salah input jumlah pesanan atau pelanggan membatalkan order"
              required
              autoFocus
              className="w-full rounded-lg border-[0.4px] border-[#222222] px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={cancelling}
              className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 font-bold whitespace-nowrap"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={cancelling}
              className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-5 py-2 font-extrabold text-white hover:bg-[#b8260b] disabled:opacity-50 whitespace-nowrap"
            >
              {cancelling ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

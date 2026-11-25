import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getFirebaseErrorMessage } from '../firebase/config';
import { getNotaImage } from '../services/firestore';
import type { ImageRecord } from '../types/index';
import { formatCompressionSavings } from '../utils/compressImage';

interface NotaViewerModalProps {
  fotoNotaId: string | null;
  title?: string;
  onClose: () => void;
}

export function NotaViewerModal({
  fotoNotaId,
  title = 'Foto Nota Pengeluaran',
  onClose,
}: NotaViewerModalProps) {
  const [loading, setLoading] = useState(false);
  const [record, setRecord] = useState<ImageRecord | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!fotoNotaId) {
      setRecord(null);
      setError('');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError('');
    setRecord(null);

    getNotaImage(fotoNotaId)
      .then((img) => {
        if (!active) return;
        if (!img) {
          setError('Foto nota tidak ditemukan.');
        } else {
          setRecord(img);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getFirebaseErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fotoNotaId]);

  if (!fotoNotaId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nota-viewer-title"
    >
      <div className="w-full max-w-lg rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 max-h-[90vh] overflow-y-auto shadow-md">
        <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
          <h2 id="nota-viewer-title" className="text-lg font-extrabold text-[#222222] truncate pr-3">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="py-12 text-center rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B]">
            <p className="text-sm font-extrabold text-[#222222]">Memuat foto nota...</p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-3 text-sm font-bold text-white"
          >
            {error}
          </div>
        )}

        {!loading && !error && record && (
          <div className="space-y-3">
            <div className="rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] p-2 flex items-center justify-center">
              <img
                src={record.data}
                alt={title}
                loading="lazy"
                className="max-h-[65vh] w-auto object-contain rounded"
              />
            </div>
            <p className="text-xs font-semibold text-neutral-600">
              {formatCompressionSavings(record.ukuranAsli, record.ukuranAkhir)}
            </p>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-5 py-2 text-sm font-bold text-[#222222] hover:bg-[#FFEB2B]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

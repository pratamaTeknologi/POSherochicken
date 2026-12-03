import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getAttendancePhoto } from '../services/firestore';
import { getFirebaseErrorMessage } from '../firebase/config';

interface AttendancePhotoModalProps {
  imageId: string | null;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function AttendancePhotoModal({
  imageId,
  title,
  subtitle,
  onClose,
}: AttendancePhotoModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!imageId) {
      setDataUrl('');
      setError('');
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    setDataUrl('');

    getAttendancePhoto(imageId)
      .then((rec) => {
        if (!active) return;
        if (!rec) {
          setError('Foto bukti absensi tidak ditemukan.');
        } else {
          setDataUrl(rec.data);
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
  }, [imageId]);

  if (!imageId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendance-photo-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border-[0.4px] border-[#222222] bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b-[0.4px] border-[#222222]/30 pb-3">
          <div>
            <h3 id="attendance-photo-modal-title" className="text-lg font-extrabold text-[#222222]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs font-semibold text-neutral-600 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup foto bukti"
            className="rounded-lg border-[0.4px] border-[#222222] p-1.5 hover:bg-[#FFFDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5] aspect-[4/3] flex items-center justify-center">
          {loading ? (
            <span className="text-sm font-bold text-neutral-600">Memuat foto bukti...</span>
          ) : error ? (
            <div className="p-4 text-center text-sm font-bold text-[#DD3010]">{error}</div>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : null}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

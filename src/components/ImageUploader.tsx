import { useId, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Trash2, Upload } from 'lucide-react';
import {
  compressImage,
  formatCompressionSavings,
  type CompressedImageResult,
  type ImageKind,
} from '../utils/compressImage';

interface ImageUploaderProps {
  jenis: ImageKind;
  value: string;
  onChange: (result: CompressedImageResult | null) => void;
  label?: string;
  aspect?: 'square' | '4/3';
  disabled?: boolean;
}

export function ImageUploader({
  jenis,
  value,
  onChange,
  label = 'Foto',
  aspect,
  disabled = false,
}: ImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');
  const [savingsInfo, setSavingsInfo] = useState('');

  const resolvedAspect =
    aspect ?? (jenis === 'karyawan' || jenis === 'logo' ? 'square' : '4/3');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setError('');
    setSavingsInfo('');
    setCompressing(true);

    try {
      const result = await compressImage(file, jenis);
      setSavingsInfo(formatCompressionSavings(result.ukuranAsli, result.ukuranAkhir));
      onChange(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memproses foto, coba foto lain.';
      setError(message);
    } finally {
      setCompressing(false);
    }
  };

  const handleRemove = () => {
    setError('');
    setSavingsInfo('');
    onChange(null);
  };

  return (
    <div className="space-y-2">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-bold text-[#222222]">
          {label}
        </label>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Preview Box */}
        <div
          className={`relative shrink-0 overflow-hidden rounded-lg border-[0.4px] border-[#222222] ${
            resolvedAspect === 'square' ? 'w-28 h-28' : 'w-40 aspect-[4/3]'
          } ${value ? 'bg-white' : 'bg-[#FFEB2B]'}`}
        >
          {compressing ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-[#FFEB2B]">
              <span className="text-xs font-extrabold text-[#222222]">
                Mengecilkan foto...
              </span>
            </div>
          ) : value ? (
            <img
              src={value}
              alt={label}
              loading="lazy"
              className={`w-full h-full ${
                jenis === 'logo' || jenis === 'nota' ? 'object-contain p-1' : 'object-cover'
              }`}
            />
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50"
            >
              <Camera className="h-6 w-6 text-[#222222]" />
              <span className="text-xs font-extrabold">Tambah Foto</span>
            </button>
          )}
        </div>

        {/* Action Buttons & Info */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={disabled || compressing}
              className="sr-only"
            />
            <button
              type="button"
              disabled={disabled || compressing}
              onClick={() => inputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#222222] hover:bg-[#FFEB2B] disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>{compressing ? 'Mengecilkan foto...' : 'Pilih Foto'}</span>
            </button>

            {value && (
              <button
                type="button"
                disabled={disabled || compressing}
                onClick={handleRemove}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#b8260b] disabled:opacity-50 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>

          {savingsInfo && (
            <p className="text-xs font-bold text-[#16A34A]">{savingsInfo}</p>
          )}
          {!error && !savingsInfo && (
            <p className="text-xs text-neutral-600">
              Format JPG, PNG, atau WebP (maks. 10 MB).
            </p>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-2 text-xs font-bold text-white"
        >
          {error}
        </div>
      )}
    </div>
  );
}

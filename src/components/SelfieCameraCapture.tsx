import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Camera, RefreshCw, Smartphone, SwitchCamera, Trash2, VideoOff } from 'lucide-react';
import {
  compressCanvasImage,
  compressImage,
  formatCompressionSavings,
  type CompressedImageResult,
} from '../utils/compressImage';

export type CameraFacingMode = 'user' | 'environment';

interface SelfieCameraCaptureProps {
  value: CompressedImageResult | null;
  onChange: (result: CompressedImageResult | null) => void;
  label?: string;
  disabled?: boolean;
  defaultFacingMode?: CameraFacingMode;
  allowFacingToggle?: boolean;
  optional?: boolean;
  imageKind?: 'absen' | 'kebersihan';
}

type CameraPhase = 'idle' | 'starting' | 'streaming' | 'error';

export function SelfieCameraCapture({
  value,
  onChange,
  label = 'Foto Bukti Kamera Langsung (Selfie)',
  disabled = false,
  defaultFacingMode = 'user',
  allowFacingToggle = false,
  optional = false,
  imageKind = 'absen',
}: SelfieCameraCaptureProps) {
  const fallbackInputId = useId();
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<CameraFacingMode>(defaultFacingMode);
  const [phase, setPhase] = useState<CameraPhase>('idle');
  const [cameraError, setCameraError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [savingsInfo, setSavingsInfo] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    if (phase === 'streaming' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => undefined);
    }
  }, [phase]);

  const startCameraWithMode = async (targetMode: CameraFacingMode) => {
    setCameraError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setPhase('error');
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol Kamera Perangkat di bawah.'
      );
      return;
    }

    stopStream();
    setPhase('starting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: targetMode,
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setPhase('streaming');
    } catch (err) {
      stopStream();
      setPhase('error');
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Izin kamera ditolak. Aktifkan izin kamera pada browser atau gunakan tombol Kamera Perangkat.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError(
          'Kamera tidak ditemukan pada perangkat ini. Pastikan kamera terpasang atau gunakan perangkat berkamera.'
        );
      } else {
        setCameraError(
          'Gagal membuka kamera langsung. Coba muat ulang atau gunakan tombol Kamera Perangkat.'
        );
      }
    }
  };

  const startCamera = () => startCameraWithMode(facingMode);

  const handleToggleFacing = () => {
    const nextMode: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (phase === 'streaming') {
      void startCameraWithMode(nextMode);
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError('Kamera belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }

    setProcessing(true);
    setCameraError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Browser tidak mendukung pemrosesan gambar.');
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const compressed = compressCanvasImage(canvas, imageKind);
      setSavingsInfo(formatCompressionSavings(compressed.ukuranAsli, compressed.ukuranAkhir));
      stopStream();
      setPhase('idle');
      onChange(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal mengambil foto dari kamera.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleFallbackCapture = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    setCameraError('');
    setSavingsInfo('');
    try {
      const compressed = await compressImage(file, imageKind);
      setSavingsInfo(formatCompressionSavings(compressed.ukuranAsli, compressed.ukuranAkhir));
      stopStream();
      setPhase('idle');
      onChange(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal memproses foto kamera.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleRetake = () => {
    setSavingsInfo('');
    setCameraError('');
    onChange(null);
    void startCamera();
  };

  const handleClear = () => {
    stopStream();
    setPhase('idle');
    setSavingsInfo('');
    setCameraError('');
    onChange(null);
  };

  const cameraModeLabel = facingMode === 'user' ? 'Depan' : 'Belakang';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#222222]">{label}</span>
        <span className="text-xs font-semibold text-neutral-600">
          {optional ? 'Opsional · Kamera langsung' : 'Wajib kamera langsung'}
        </span>
      </div>

      {/* Camera Viewport / Preview Frame */}
      <div className="w-full max-w-md overflow-hidden rounded-lg border-[0.4px] border-[#222222] bg-[#FFFDF5]">
        <div className="relative w-full aspect-[4/3] bg-neutral-900 flex items-center justify-center overflow-hidden">
          {value ? (
            <img
              src={value.dataUrl}
              alt="Hasil foto bukti kamera"
              className="w-full h-full object-cover"
            />
          ) : phase === 'streaming' ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
          ) : phase === 'starting' ? (
            <div className="p-4 text-center text-white text-sm font-bold">
              {facingMode === 'user' ? 'Membuka kamera depan...' : 'Membuka kamera belakang...'}
            </div>
          ) : (
            <div className="p-6 text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B]">
                {phase === 'error' ? (
                  <VideoOff className="h-6 w-6 text-[#DD3010]" />
                ) : (
                  <Camera className="h-6 w-6 text-[#222222]" />
                )}
              </div>
              <p className="text-xs font-semibold text-neutral-200 max-w-xs mx-auto">
                {phase === 'error'
                  ? 'Kamera langsung tidak tersedia atau izin belum diberikan.'
                  : allowFacingToggle
                    ? `Tekan Buka Kamera untuk mengambil foto (${cameraModeLabel.toLowerCase()}) secara langsung.`
                    : 'Tekan Buka Kamera untuk mengambil foto bukti selfie saat ini.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Camera Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {!value && phase !== 'streaming' && (
          <button
            type="button"
            disabled={disabled || processing || phase === 'starting'}
            onClick={startCamera}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
          >
            <Camera className="h-4 w-4" />
            <span>
              {phase === 'starting'
                ? 'Membuka Kamera...'
                : allowFacingToggle
                  ? `Buka Kamera (${cameraModeLabel})`
                  : 'Buka Kamera Selfie'}
            </span>
          </button>
        )}

        {!value && phase === 'streaming' && (
          <>
            <button
              type="button"
              disabled={disabled || processing}
              onClick={handleCaptureFrame}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-5 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C] disabled:opacity-50 whitespace-nowrap"
            >
              <Camera className="h-4 w-4" />
              <span>{processing ? 'Memproses...' : 'Ambil Foto'}</span>
            </button>
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => {
                stopStream();
                setPhase('idle');
              }}
              className="min-h-[44px] rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-bold text-[#222222] hover:bg-neutral-100 whitespace-nowrap"
            >
              Tutup Kamera
            </button>
          </>
        )}

        {!value && allowFacingToggle && (
          <button
            type="button"
            disabled={disabled || processing || phase === 'starting'}
            onClick={handleToggleFacing}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-xs font-extrabold text-[#222222] hover:bg-[#FFFDF5] disabled:opacity-50 whitespace-nowrap"
          >
            <SwitchCamera className="h-4 w-4" />
            <span>{facingMode === 'user' ? 'Pakai Kamera Belakang' : 'Pakai Kamera Depan'}</span>
          </button>
        )}

        {value && (
          <>
            <button
              type="button"
              disabled={disabled || processing}
              onClick={handleRetake}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFEB2B] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Foto Ulang</span>
            </button>
            <button
              type="button"
              disabled={disabled || processing}
              onClick={handleClear}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#b8260b] disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus</span>
            </button>
          </>
        )}

        {/* Device camera-only capture fallback (no gallery selector intent) */}
        {!value && (
          <>
            <input
              ref={fallbackInputRef}
              id={fallbackInputId}
              type="file"
              accept="image/*"
              capture={facingMode}
              onChange={handleFallbackCapture}
              disabled={disabled || processing}
              className="sr-only"
            />
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => fallbackInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-3.5 py-2 text-xs font-bold text-[#222222] hover:bg-[#FFFDF5] disabled:opacity-50 whitespace-nowrap"
            >
              <Smartphone className="h-4 w-4" />
              <span>Kamera Perangkat</span>
            </button>
          </>
        )}
      </div>

      {savingsInfo && (
        <p className="text-xs font-bold text-[#16A34A]">
          Foto siap · {savingsInfo}
        </p>
      )}

      {cameraError && (
        <div
          role="alert"
          className="rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3.5 py-2.5 text-xs font-bold text-white"
        >
          {cameraError}
        </div>
      )}
    </div>
  );
}

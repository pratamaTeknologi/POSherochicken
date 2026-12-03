import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export function PWAInstallButton({
  variant = 'light',
  className = '',
}: PWAInstallButtonProps) {
  const { uiMode, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (uiMode === 'hidden' || uiMode === 'none') {
    return null;
  }

  const buttonStyle =
    variant === 'dark'
      ? 'border-[#FFEB2B] bg-[#FFEB2B] text-[#222222] hover:bg-[#FFB81C]'
      : 'border-[#222222] bg-[#FFEB2B] text-[#222222] hover:bg-[#FFB81C]';

  if (uiMode === 'native') {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap shrink-0 ${buttonStyle} ${className}`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap shrink-0 ${buttonStyle} ${className}`}
      >
        <Smartphone className="h-4 w-4 shrink-0" />
        <span>Pasang di iOS</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-lg border-[0.4px] border-[#222222] bg-white p-6 text-[#222222] shadow-md">
            <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
              <h2 id="ios-install-title" className="text-lg font-extrabold">
                Pasang di iPhone / iPad
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Tutup panduan pasang aplikasi"
                className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-neutral-700 list-decimal pl-5">
              <li>
                Ketuk tombol{' '}
                <strong className="inline-flex items-center gap-1 text-[#222222]">
                  <Share className="h-3.5 w-3.5 inline" /> Bagikan (Share)
                </strong>{' '}
                di bilah Safari.
              </li>
              <li>
                Gulir ke bawah dan pilih <strong>Tambahkan ke Layar Utama</strong> (Add to Home
                Screen).
              </li>
              <li>
                Ketuk <strong>Tambah</strong> agar aplikasi terbuka penuh tanpa address bar.
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2 text-sm font-extrabold text-[#222222] hover:bg-[#FFB81C]"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { Printer, X } from 'lucide-react';
import type { Branch, BrandSettings, Transaction } from '../types/index';
import { formatDateTimeWIB, formatRupiah } from '../utils/format';
import { BrandLogo } from './BrandLogo';

interface ReceiptModalProps {
  transaction: Transaction | null;
  brand: BrandSettings;
  branch?: Branch;
  primaryButtonLabel?: string;
  onClose: () => void;
}

export function ReceiptModal({
  transaction,
  brand,
  branch,
  primaryButtonLabel = 'Selesai',
  onClose,
}: ReceiptModalProps) {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-md print-only-root">
        <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4 no-print">
          <h2 id="receipt-modal-title" className="text-lg font-extrabold text-[#222222]">
            Struk Pembayaran
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="rounded-lg border-[0.4px] border-[#222222] bg-white p-1.5 text-[#222222] hover:bg-neutral-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Thermal Receipt Content */}
        <div id="thermal-receipt" className="text-[#222222] text-sm">
          <div className="flex flex-col items-center text-center border-b-[0.4px] border-dashed border-[#222222] pb-3">
            <BrandLogo brand={brand} size="md" className="mb-2" />
            <div className="text-lg font-extrabold tracking-tight uppercase">
              {brand.namaBrand || 'Hero Chicken'}
            </div>
            {brand.tagline && (
              <div className="text-xs font-medium text-neutral-700 mt-0.5">{brand.tagline}</div>
            )}
            <div className="text-sm font-bold mt-1">
              {branch?.nama || transaction.branchNama || 'Cabang'}
            </div>
            {branch?.alamat && (
              <div className="text-xs text-neutral-700 mt-0.5">{branch.alamat}</div>
            )}
            {brand.kontak && (
              <div className="text-xs text-neutral-700 mt-0.5">Telp: {brand.kontak}</div>
            )}
          </div>

          <div className="py-3 border-b-[0.4px] border-dashed border-[#222222] space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-neutral-600">No. Struk</span>
              <span className="font-mono-num font-bold text-right">
                {transaction.nomorTransaksi}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-neutral-600">Tanggal</span>
              <span className="font-mono-num text-right">
                {formatDateTimeWIB(transaction.createdAt)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-neutral-600">Kasir</span>
              <span className="font-semibold text-right">{transaction.kasirNama}</span>
            </div>
            {transaction.status === 'dibatalkan' && (
              <div className="mt-2 rounded border-[0.4px] border-[#222222] bg-[#DD3010] px-2 py-1 text-center font-extrabold text-white">
                DIBATALKAN: {transaction.alasanBatal || '-'}
              </div>
            )}
          </div>

          <div className="py-3 border-b-[0.4px] border-dashed border-[#222222] space-y-2">
            {transaction.items.map((item, idx) => (
              <div key={`${item.menuId}-${idx}`} className="text-xs">
                <div className="flex justify-between gap-2 font-bold">
                  <span>{item.nama}</span>
                  <span className="font-mono-num shrink-0">{formatRupiah(item.subtotal)}</span>
                </div>
                <div className="flex justify-between text-neutral-700">
                  <span>
                    {item.qty} x {formatRupiah(item.harga)}
                    {item.levelPedas ? ` · ${item.levelPedas}` : ''}
                  </span>
                </div>
                {item.catatan && (
                  <div className="text-neutral-600 italic">Catatan: {item.catatan}</div>
                )}
              </div>
            ))}
          </div>

          <div className="py-3 space-y-1.5 text-sm">
            <div className="flex justify-between font-extrabold text-base">
              <span>TOTAL</span>
              <span className="font-mono-num">{formatRupiah(transaction.total)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>Metode Bayar</span>
              <span className="font-bold">{transaction.metodeBayar}</span>
            </div>
            {transaction.metodeBayar === 'Cash' && (
              <>
                <div className="flex justify-between text-xs">
                  <span>Uang Diterima</span>
                  <span className="font-mono-num">{formatRupiah(transaction.uangDiterima)}</span>
                </div>
                <div className="flex justify-between text-xs font-bold">
                  <span>Kembalian</span>
                  <span className="font-mono-num">{formatRupiah(transaction.kembalian)}</span>
                </div>
              </>
            )}
          </div>

          {brand.footerStruk && (
            <div className="border-t-[0.4px] border-dashed border-[#222222] pt-3 text-center text-xs text-neutral-700 whitespace-pre-line">
              {brand.footerStruk}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3 no-print">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2.5 font-bold text-[#222222] hover:bg-neutral-100 whitespace-nowrap"
          >
            <Printer className="h-5 w-5" />
            <span>Cetak Struk</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-4 py-2.5 font-extrabold text-[#222222] hover:bg-[#FFB81C] whitespace-nowrap"
          >
            {primaryButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

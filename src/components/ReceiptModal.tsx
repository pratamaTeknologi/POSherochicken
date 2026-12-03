import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { Branch, BrandSettings, Transaction } from '../types/index';
import { formatDateTimeWIB, formatRupiah } from '../utils/format';
import { getShiftLabel } from '../utils/shift';
import {
  buildEscPosReceipt,
  disconnectBluetoothPrinter,
  isWebBluetoothSupported,
  printEscPosViaBluetooth,
  translateBluetoothError,
} from '../utils/thermalPrinter';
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
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState('');

  useEffect(() => {
    setPrintError('');
    setPrinting(false);
  }, [transaction?.id]);

  if (!transaction) return null;

  const customLogoUrl = brand.logo || brand.logoUrl || '';

  const handlePrint = async () => {
    setPrintError('');

    if (!isWebBluetoothSupported()) {
      window.print();
      return;
    }

    setPrinting(true);
    try {
      const escPosBytes = buildEscPosReceipt(transaction, brand, branch, '58mm');
      await printEscPosViaBluetooth(escPosBytes);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : String(err ?? '');

      if (
        name === 'SecurityError' ||
        name === 'NotSupportedError' ||
        name === 'NotFoundError' ||
        /permissions policy|disallowed|secure context|kanal tulis/i.test(msg)
      ) {
        // Fall back cleanly to browser/system thermal print (e.g., OS Bluetooth driver or Android RawBT print service)
        window.print();
      } else {
        disconnectBluetoothPrinter();
        setPrintError(translateBluetoothError(err));
      }
    } finally {
      setPrinting(false);
    }
  };

  const renderReceiptContent = (forPrint: boolean) => (
    <div
      id={forPrint ? 'thermal-receipt-print' : 'thermal-receipt'}
      className={forPrint ? 'text-black text-[11px] leading-snug' : 'text-[#222222] text-sm'}
    >
      <div
        className={`flex flex-col items-center text-center border-b-[0.4px] border-dashed pb-3 ${
          forPrint ? 'border-black' : 'border-[#222222]'
        }`}
      >
        {forPrint ? (
          customLogoUrl ? (
            <img
              src={customLogoUrl}
              alt={`Logo ${brand.namaBrand || 'Hero Chicken'}`}
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain mb-1.5 grayscale contrast-125"
            />
          ) : null
        ) : (
          <BrandLogo brand={brand} size="md" className="mb-2" />
        )}
        <div className="text-lg font-extrabold tracking-tight uppercase">
          {brand.namaBrand || 'Hero Chicken'}
        </div>
        {brand.tagline && (
          <div className={`text-xs font-medium mt-0.5 ${forPrint ? 'text-black' : 'text-neutral-700'}`}>
            {brand.tagline}
          </div>
        )}
        <div className="text-sm font-bold mt-1">
          {branch?.nama || transaction.branchNama || 'Cabang'}
        </div>
        {branch?.alamat && (
          <div className={`text-xs mt-0.5 ${forPrint ? 'text-black' : 'text-neutral-700'}`}>
            {branch.alamat}
          </div>
        )}
        {brand.kontak && (
          <div className={`text-xs mt-0.5 ${forPrint ? 'text-black' : 'text-neutral-700'}`}>
            Telp: {brand.kontak}
          </div>
        )}
      </div>

      <div
        className={`py-3 border-b-[0.4px] border-dashed space-y-1 text-xs ${
          forPrint ? 'border-black' : 'border-[#222222]'
        }`}
      >
        <div className="flex justify-between gap-2">
          <span className={forPrint ? 'text-black' : 'text-neutral-600'}>No. Struk</span>
          <span className="font-mono-num font-bold text-right">
            {transaction.nomorTransaksi}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className={forPrint ? 'text-black' : 'text-neutral-600'}>Tanggal</span>
          <span className="font-mono-num text-right">
            {formatDateTimeWIB(transaction.createdAt)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className={forPrint ? 'text-black' : 'text-neutral-600'}>Kasir</span>
          <span className="font-semibold text-right">{transaction.kasirNama}</span>
        </div>
        {transaction.shift && (
          <div className="flex justify-between gap-2">
            <span className={forPrint ? 'text-black' : 'text-neutral-600'}>Shift</span>
            <span className="font-semibold text-right">{getShiftLabel(transaction.shift)}</span>
          </div>
        )}
        {transaction.status === 'dibatalkan' && (
          <div
            className={`mt-2 rounded border-[0.4px] px-2.5 py-1.5 text-center font-extrabold ${
              forPrint
                ? 'border-black bg-white text-black'
                : 'border-[#222222] bg-[#DD3010] text-white'
            }`}
          >
            <div>DIBATALKAN: {transaction.alasanBatal || '-'}</div>
            {transaction.dibatalkanOleh && (
              <div className="text-[11px] font-semibold opacity-95">
                Oleh: {transaction.dibatalkanOleh}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className={`py-3 border-b-[0.4px] border-dashed space-y-2 ${
          forPrint ? 'border-black' : 'border-[#222222]'
        }`}
      >
        {transaction.items.map((item, idx) => (
          <div key={`${item.menuId}-${idx}`} className="text-xs">
            <div className="flex justify-between gap-2 font-bold">
              <span>{item.nama}</span>
              <span className="font-mono-num shrink-0">{formatRupiah(item.subtotal)}</span>
            </div>
            <div
              className={`flex justify-between ${
                forPrint ? 'text-black' : 'text-neutral-700'
              }`}
            >
              <span>
                {item.qty} x {formatRupiah(item.harga)}
                {item.levelPedas ? ` · ${item.levelPedas}` : ''}
              </span>
            </div>
            {item.catatan && (
              <div className={`italic ${forPrint ? 'text-black' : 'text-neutral-600'}`}>
                Catatan: {item.catatan}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="py-3 space-y-1.5 text-sm">
        <div className="flex justify-between font-extrabold text-base">
          <span>{transaction.status === 'dibatalkan' ? 'TOTAL (DIBATALKAN)' : 'TOTAL'}</span>
          <span
            className={`font-mono-num ${
              transaction.status === 'dibatalkan' && !forPrint
                ? 'line-through text-neutral-500'
                : ''
            }`}
          >
            {formatRupiah(transaction.total)}
          </span>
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
        <div
          className={`border-t-[0.4px] border-dashed pt-3 text-center text-xs whitespace-pre-line ${
            forPrint ? 'border-black text-black' : 'border-[#222222] text-neutral-700'
          }`}
        >
          {brand.footerStruk}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto no-print"
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
      >
        <div className="w-full max-w-md rounded-lg border-[0.4px] border-[#222222]/50 bg-white p-5 shadow-md my-auto">
          <div className="flex items-center justify-between border-b-[0.4px] border-[#222222] pb-3 mb-4">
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

          {printError && (
            <div
              role="alert"
              className="mb-3 rounded-lg border-[0.4px] border-[#222222] bg-[#DD3010] px-3 py-2 text-xs font-bold text-white"
            >
              {printError}
            </div>
          )}

          {/* Thermal Receipt Content */}
          {renderReceiptContent(false)}

          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing}
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-white px-4 py-2.5 font-bold text-[#222222] hover:bg-neutral-100 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-5 w-5" />
              <span>{printing ? 'Mencetak...' : 'Cetak Struk'}</span>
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

      {typeof document !== 'undefined' &&
        createPortal(
          <div id="thermal-print-portal" className="hidden print-paper-58">
            {renderReceiptContent(true)}
          </div>,
          document.body
        )}
    </>
  );
}

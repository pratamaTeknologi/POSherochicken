import type { Branch, BrandSettings, Transaction } from '../types/index';
import { formatDateTimeWIB, formatRupiah } from './format';
import { getShiftLabel } from './shift';

export type PaperWidth = '58mm' | '80mm';

const PAPER_WIDTH_STORAGE_KEY = 'hero_chicken_paper_width';

const THERMAL_BLE_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ff10-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000af30-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '38eb4a80-c570-11e3-9507-0002a5d5c51b',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
];

interface BleCharacteristicLike {
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  uuid: string;
  getCharacteristics: () => Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  id: string;
  name?: string;
  gatt?: BleGattServerLike;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorBluetoothLike {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }) => Promise<BleDeviceLike>;
}

let activeDevice: BleDeviceLike | null = null;
let activeCharacteristic: BleCharacteristicLike | null = null;

export function getSavedPaperWidth(): PaperWidth {
  if (typeof window === 'undefined') return '58mm';
  try {
    const stored = window.localStorage.getItem(PAPER_WIDTH_STORAGE_KEY);
    return stored === '80mm' ? '80mm' : '58mm';
  } catch {
    return '58mm';
  }
}

export function savePaperWidth(width: PaperWidth): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PAPER_WIDTH_STORAGE_KEY, width);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function getColumnsForPaper(paperWidth: PaperWidth): number {
  return paperWidth === '80mm' ? 48 : 32;
}

export function sanitizeEscPosText(raw: string): string {
  return raw
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[·•]/g, '-')
    .replace(/[—–]/g, '-')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\n]/g, '');
}

export function wrapReceiptText(text: string, width: number): string[] {
  const clean = sanitizeEscPosText(text);
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      if (word.length > width) {
        if (current) {
          lines.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += width) {
          lines.push(word.slice(i, i + width));
        }
        continue;
      }

      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= width) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

export function formatReceiptPair(left: string, right: string, width: number): string[] {
  const cleanLeft = sanitizeEscPosText(left).trim();
  const cleanRight = sanitizeEscPosText(right).trim();

  if (cleanLeft.length + 1 + cleanRight.length <= width) {
    const spaces = Math.max(1, width - cleanLeft.length - cleanRight.length);
    return [`${cleanLeft}${' '.repeat(spaces)}${cleanRight}`];
  }

  const wrappedLeft = wrapReceiptText(cleanLeft, width);
  const rightPadding = Math.max(0, width - cleanRight.length);
  const lastLine = wrappedLeft[wrappedLeft.length - 1] ?? '';

  if (lastLine.length + 1 + cleanRight.length <= width) {
    const spaces = width - lastLine.length - cleanRight.length;
    wrappedLeft[wrappedLeft.length - 1] = `${lastLine}${' '.repeat(spaces)}${cleanRight}`;
    return wrappedLeft;
  }

  return [...wrappedLeft, `${' '.repeat(rightPadding)}${cleanRight}`];
}

class EscPosBuilder {
  private chunks: number[] = [];

  bytes(...values: number[]): this {
    for (const v of values) {
      this.chunks.push(v & 0xff);
    }
    return this;
  }

  init(): this {
    return this.bytes(0x1b, 0x40);
  }

  align(mode: 'left' | 'center' | 'right'): this {
    const code = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    return this.bytes(0x1b, 0x61, code);
  }

  bold(enabled: boolean): this {
    return this.bytes(0x1b, 0x45, enabled ? 1 : 0);
  }

  textSize(mode: 'normal' | 'tall' | 'double'): this {
    const code = mode === 'double' ? 0x11 : mode === 'tall' ? 0x01 : 0x00;
    return this.bytes(0x1d, 0x21, code);
  }

  text(value: string): this {
    const ascii = sanitizeEscPosText(value);
    for (let i = 0; i < ascii.length; i++) {
      this.chunks.push(ascii.charCodeAt(i) & 0x7f);
    }
    return this;
  }

  line(value = ''): this {
    return this.text(value).bytes(0x0a);
  }

  divider(width: number): this {
    return this.line('-'.repeat(width));
  }

  feed(lines: number): this {
    for (let i = 0; i < lines; i++) {
      this.bytes(0x0a);
    }
    return this;
  }

  cut(): this {
    return this.bytes(0x1d, 0x56, 0x42, 0x00);
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.chunks);
  }
}

export function buildEscPosReceipt(
  transaction: Transaction,
  brand: BrandSettings,
  branch?: Branch,
  paperWidth: PaperWidth = '58mm'
): Uint8Array {
  const width = getColumnsForPaper(paperWidth);
  const b = new EscPosBuilder();

  b.init();

  // Header
  b.align('center');
  b.bold(true).textSize('double');
  for (const line of wrapReceiptText((brand.namaBrand || 'Hero Chicken').toUpperCase(), Math.max(12, Math.floor(width / 2)))) {
    b.line(line);
  }
  b.textSize('normal').bold(false);

  if (brand.tagline) {
    for (const line of wrapReceiptText(brand.tagline, width)) {
      b.line(line);
    }
  }

  b.bold(true);
  for (const line of wrapReceiptText(branch?.nama || transaction.branchNama || 'Cabang', width)) {
    b.line(line);
  }
  b.bold(false);

  if (branch?.alamat) {
    for (const line of wrapReceiptText(branch.alamat, width)) {
      b.line(line);
    }
  }
  if (brand.kontak) {
    for (const line of wrapReceiptText(`Telp: ${brand.kontak}`, width)) {
      b.line(line);
    }
  }

  b.align('left').divider(width);

  // Transaction metadata
  for (const line of formatReceiptPair('No. Struk', transaction.nomorTransaksi, width)) {
    b.line(line);
  }
  for (const line of formatReceiptPair('Tanggal', formatDateTimeWIB(transaction.createdAt), width)) {
    b.line(line);
  }
  for (const line of formatReceiptPair('Kasir', transaction.kasirNama, width)) {
    b.line(line);
  }
  if (transaction.shift) {
    for (const line of formatReceiptPair('Shift', getShiftLabel(transaction.shift), width)) {
      b.line(line);
    }
  }

  if (transaction.status === 'dibatalkan') {
    b.align('center').bold(true).line('*** DIBATALKAN ***').bold(false).align('left');
    for (const line of wrapReceiptText(`Alasan: ${transaction.alasanBatal || '-'}`, width)) {
      b.line(line);
    }
  }

  b.divider(width);

  // Line items
  for (const item of transaction.items) {
    b.bold(true);
    for (const line of wrapReceiptText(item.nama, width)) {
      b.line(line);
    }
    b.bold(false);

    const detailLeft = `${item.qty} x ${formatRupiah(item.harga)}${
      item.levelPedas ? ` (${item.levelPedas})` : ''
    }`;
    const detailRight = formatRupiah(item.subtotal);
    for (const line of formatReceiptPair(detailLeft, detailRight, width)) {
      b.line(line);
    }

    if (item.catatan) {
      for (const line of wrapReceiptText(`Catatan: ${item.catatan}`, width)) {
        b.line(line);
      }
    }
  }

  b.divider(width);

  // Totals
  b.bold(true).textSize('tall');
  for (const line of formatReceiptPair('TOTAL', formatRupiah(transaction.total), width)) {
    b.line(line);
  }
  b.textSize('normal').bold(false);

  for (const line of formatReceiptPair('Metode Bayar', transaction.metodeBayar, width)) {
    b.line(line);
  }

  if (transaction.metodeBayar === 'Cash') {
    for (const line of formatReceiptPair('Uang Diterima', formatRupiah(transaction.uangDiterima), width)) {
      b.line(line);
    }
    b.bold(true);
    for (const line of formatReceiptPair('Kembalian', formatRupiah(transaction.kembalian), width)) {
      b.line(line);
    }
    b.bold(false);
  }

  if (brand.footerStruk) {
    b.divider(width).align('center');
    for (const line of wrapReceiptText(brand.footerStruk, width)) {
      b.line(line);
    }
  }

  b.align('left').feed(4).cut();
  return b.toUint8Array();
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function buildRawBtUrl(bytes: Uint8Array): string {
  return `rawbt:base64,${uint8ArrayToBase64(bytes)}`;
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as unknown as { bluetooth?: NavigatorBluetoothLike }).bluetooth);
}

export function getConnectedBluetoothPrinterName(): string | null {
  if (!activeDevice?.gatt?.connected || !activeCharacteristic) {
    return null;
  }
  return activeDevice.name || 'Printer Bluetooth';
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
  activeDevice = null;
  activeCharacteristic = null;
}

async function resolveWritableCharacteristic(
  device: BleDeviceLike
): Promise<BleCharacteristicLike> {
  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung koneksi GATT.');
  }

  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let fallbackWritable: BleCharacteristicLike | null = null;

  for (const service of services) {
    try {
      const characteristics = await service.getCharacteristics();
      for (const ch of characteristics) {
        if (ch.properties.writeWithoutResponse) {
          return ch;
        }
        if (ch.properties.write && !fallbackWritable) {
          fallbackWritable = ch;
        }
      }
    } catch {
      // Skip restricted/unreadable services
    }
  }

  if (fallbackWritable) {
    return fallbackWritable;
  }

  throw new Error(
    'Printer Bluetooth tidak memiliki kanal tulis ESC/POS BLE. Untuk printer Bluetooth klasik (SPP) di Android, gunakan "Cetak via RawBT" atau "Cetak Sistem".'
  );
}

export async function connectBluetoothPrinter(): Promise<string> {
  const nav = navigator as unknown as { bluetooth?: NavigatorBluetoothLike };
  if (!nav.bluetooth) {
    throw new Error(
      'Web Bluetooth tidak tersedia di browser ini. Gunakan Chrome/Edge di Android/Desktop, atau gunakan "Cetak Sistem" / "RawBT".'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: THERMAL_BLE_SERVICE_UUIDS,
  });

  const characteristic = await resolveWritableCharacteristic(device);

  device.addEventListener?.('gattserverdisconnected', () => {
    if (activeDevice?.id === device.id) {
      activeCharacteristic = null;
    }
  });

  activeDevice = device;
  activeCharacteristic = characteristic;

  return device.name || 'Printer Bluetooth';
}

async function ensureConnectedCharacteristic(): Promise<BleCharacteristicLike> {
  if (activeDevice && activeCharacteristic && activeDevice.gatt?.connected) {
    return activeCharacteristic;
  }

  if (activeDevice?.gatt) {
    const ch = await resolveWritableCharacteristic(activeDevice);
    activeCharacteristic = ch;
    return ch;
  }

  await connectBluetoothPrinter();
  if (!activeCharacteristic) {
    throw new Error('Gagal terhubung ke printer Bluetooth.');
  }
  return activeCharacteristic;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function writeChunk(
  characteristic: BleCharacteristicLike,
  chunk: Uint8Array
): Promise<void> {
  const copy = new Uint8Array(chunk.length);
  copy.set(chunk);
  const buffer: ArrayBuffer = copy.buffer;
  if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
    await characteristic.writeValueWithoutResponse(buffer);
    return;
  }
  if (characteristic.writeValueWithResponse) {
    await characteristic.writeValueWithResponse(buffer);
    return;
  }
  if (characteristic.writeValue) {
    await characteristic.writeValue(buffer);
    return;
  }
  throw new Error('Karakteristik printer Bluetooth tidak dapat menerima data.');
}

export function translateBluetoothError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const name = err instanceof Error ? err.name : '';

  if (name === 'NotFoundError') {
    return 'Pemilihan printer dibatalkan. Pastikan printer thermal Bluetooth menyala dan berada di dekat perangkat.';
  }
  if (name === 'SecurityError' || /permissions policy|disallowed|secure context/i.test(msg)) {
    return 'Akses Web Bluetooth diblokir di mode pratinjau/browser ini. Buka URL aplikasi langsung di tab browser Chrome, atau gunakan "Cetak Sistem" / "RawBT (Android)".';
  }
  if (name === 'NotSupportedError') {
    return 'Printer yang dipilih tidak mendukung BLE ESC/POS. Untuk printer Bluetooth klasik (SPP) di Android, gunakan "RawBT (Android)" atau "Cetak Sistem".';
  }
  if (name === 'NetworkError') {
    return 'Koneksi Bluetooth ke printer terputus. Nyalakan ulang printer lalu hubungkan kembali.';
  }
  return msg || 'Gagal mencetak ke printer thermal Bluetooth.';
}

export async function printEscPosViaBluetooth(bytes: Uint8Array): Promise<string> {
  const characteristic = await ensureConnectedCharacteristic();
  // 20-byte chunks safely fit the default 23-byte BLE ATT MTU on all 58mm/80mm thermal printers
  const chunkSize = 20;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    await writeChunk(characteristic, slice);
    await sleep(15);
  }
  return activeDevice?.name || 'Printer Bluetooth';
}

export type ImageKind = 'menu' | 'logo' | 'cabang' | 'karyawan' | 'nota' | 'absen' | 'kebersihan';

export interface CompressedImageResult {
  dataUrl: string;
  ukuranAsli: number;
  ukuranAkhir: number;
}

export interface ImageKindRule {
  maxLongestSide: number;
  minLongestSide: number;
  maxDataUrlLength: number;
  squareCrop: boolean;
}

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const IMAGE_KIND_RULES: Record<ImageKind, ImageKindRule> = {
  menu: { maxLongestSide: 600, minLongestSide: 240, maxDataUrlLength: 80_000, squareCrop: false },
  logo: { maxLongestSide: 512, minLongestSide: 240, maxDataUrlLength: 80_000, squareCrop: false },
  cabang: { maxLongestSide: 600, minLongestSide: 240, maxDataUrlLength: 80_000, squareCrop: false },
  karyawan: { maxLongestSide: 300, minLongestSide: 240, maxDataUrlLength: 40_000, squareCrop: true },
  nota: { maxLongestSide: 1000, minLongestSide: 600, maxDataUrlLength: 200_000, squareCrop: false },
  absen: { maxLongestSide: 900, minLongestSide: 480, maxDataUrlLength: 200_000, squareCrop: false },
  kebersihan: { maxLongestSide: 900, minLongestSide: 480, maxDataUrlLength: 200_000, squareCrop: false },
};

export const FORMAT_ERROR_MESSAGE = 'Format harus JPG, PNG, atau WebP, maksimal 10 MB';
export const TOO_LARGE_ERROR_MESSAGE = 'Gambar terlalu besar, coba foto lain';

export function validateImageFile(file: { type: string; size: number; name?: string }): void {
  const mime = (file.type || '').toLowerCase();
  const ext = (file.name || '').toLowerCase();
  const validExt = /\.(jpe?g|png|webp)$/.test(ext);
  const validType = ALLOWED_IMAGE_MIME_TYPES.has(mime) || (!mime && validExt);

  if (!validType || !Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error(FORMAT_ERROR_MESSAGE);
  }
}

export function calculateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  if (!base64) return 0;
  let padding = 0;
  if (base64.endsWith('==')) padding = 2;
  else if (base64.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxLongestSide: number,
  squareCrop: boolean
): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
} {
  if (squareCrop) {
    const side = Math.min(srcWidth, srcHeight);
    const sx = Math.floor((srcWidth - side) / 2);
    const sy = Math.floor((srcHeight - side) / 2);
    const targetSide = Math.max(1, Math.min(side, maxLongestSide));
    return { sx, sy, sw: side, sh: side, dw: targetSide, dh: targetSide };
  }

  const longest = Math.max(srcWidth, srcHeight);
  const scale = longest > maxLongestSide ? maxLongestSide / longest : 1;
  const dw = Math.max(1, Math.round(srcWidth * scale));
  const dh = Math.max(1, Math.round(srcHeight * scale));
  return { sx: 0, sy: 0, sw: srcWidth, sh: srcHeight, dw, dh };
}

export function formatFileSizeId(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1).replace('.', ',')} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

export function formatCompressionSavings(ukuranAsli: number, ukuranAkhir: number): string {
  if (ukuranAsli <= 0) return '';
  const pct = Math.max(0, Math.round(((ukuranAsli - ukuranAkhir) / ukuranAsli) * 100));
  return `Ukuran asli ${formatFileSizeId(ukuranAsli)}, jadi ${formatFileSizeId(ukuranAkhir)} (hemat ${pct}%)`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(TOO_LARGE_ERROR_MESSAGE));
      }
    };
    reader.onerror = () => reject(new Error(TOO_LARGE_ERROR_MESSAGE));
    reader.readAsDataURL(file);
  });
}

function detectCanvasWebpSupport(): boolean {
  const probe = document.createElement('canvas');
  probe.width = 2;
  probe.height = 2;
  const out = probe.toDataURL('image/webp', 0.8);
  return out.startsWith('data:image/webp');
}

export async function compressImage(
  file: File,
  jenis: ImageKind
): Promise<CompressedImageResult> {
  validateImageFile(file);

  const rule = IMAGE_KIND_RULES[jenis];
  const ukuranAsli = file.size;
  const targetMaxBytes = ukuranAsli * 0.4;

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    const supportsWebp = detectCanvasWebpSupport();
    const mimeType = supportsWebp ? 'image/webp' : 'image/jpeg';
    const isTransparentLogo = jenis === 'logo' || file.type === 'image/png';

    let currentMaxSide = rule.squareCrop
      ? Math.min(Math.min(srcW, srcH), rule.maxLongestSide)
      : Math.min(Math.max(srcW, srcH), rule.maxLongestSide);

    const effectiveMinSide = Math.min(
      rule.minLongestSide,
      rule.squareCrop ? Math.min(srcW, srcH) : Math.max(srcW, srcH)
    );

    let bestDataUrl = '';
    let bestBytes = Number.POSITIVE_INFINITY;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    const qualities = [0.8, 0.7, 0.6, 0.5, 0.4];

    // Iterate dimension steps (15% shrink each round) down to minimum allowed side
    for (let step = 0; step < 10; step++) {
      const dims = computeTargetDimensions(srcW, srcH, currentMaxSide, rule.squareCrop);
      canvas.width = dims.dw;
      canvas.height = dims.dh;
      ctx.clearRect(0, 0, dims.dw, dims.dh);

      // Preserve transparency for WebP / PNG logos; fill white when falling back to JPEG
      if (mimeType === 'image/jpeg' && !isTransparentLogo) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, dims.dw, dims.dh);
      } else if (mimeType === 'image/jpeg' && isTransparentLogo) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, dims.dw, dims.dh);
      }

      ctx.drawImage(bitmap, dims.sx, dims.sy, dims.sw, dims.sh, 0, 0, dims.dw, dims.dh);

      for (const quality of qualities) {
        const candidateUrl = canvas.toDataURL(mimeType, quality);
        const candidateBytes = calculateDataUrlBytes(candidateUrl);

        if (candidateBytes < bestBytes) {
          bestBytes = candidateBytes;
          bestDataUrl = candidateUrl;
        }

        if (candidateBytes <= targetMaxBytes && candidateUrl.length <= rule.maxDataUrlLength) {
          return {
            dataUrl: candidateUrl,
            ukuranAsli,
            ukuranAkhir: candidateBytes,
          };
        }
      }

      if (currentMaxSide <= effectiveMinSide) {
        break;
      }
      const nextSide = Math.round(currentMaxSide * 0.85);
      currentMaxSide = nextSide >= currentMaxSide ? currentMaxSide - 1 : Math.max(effectiveMinSide, nextSide);
    }

    // If compressed output became larger than the original file, try keeping the original if it fits limit
    if (bestBytes > ukuranAsli) {
      const originalDataUrl = await readFileAsDataUrl(file);
      if (originalDataUrl.length <= rule.maxDataUrlLength) {
        return {
          dataUrl: originalDataUrl,
          ukuranAsli,
          ukuranAkhir: ukuranAsli,
        };
      }
    }

    if (!bestDataUrl || bestDataUrl.length > rule.maxDataUrlLength) {
      throw new Error(TOO_LARGE_ERROR_MESSAGE);
    }

    return {
      dataUrl: bestDataUrl,
      ukuranAsli,
      ukuranAkhir: bestBytes,
    };
  } finally {
    bitmap.close();
  }
}

export function compressCanvasImage(
  sourceCanvas: HTMLCanvasElement,
  jenis: ImageKind
): CompressedImageResult {
  const rule = IMAGE_KIND_RULES[jenis];
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Hasil kamera tidak valid. Silakan ambil foto ulang.');
  }

  const rawDataUrl = sourceCanvas.toDataURL('image/png');
  const ukuranAsli = calculateDataUrlBytes(rawDataUrl);
  const supportsWebp = detectCanvasWebpSupport();
  const mimeType = supportsWebp ? 'image/webp' : 'image/jpeg';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  let currentMaxSide = Math.min(Math.max(srcW, srcH), rule.maxLongestSide);
  const effectiveMinSide = Math.min(rule.minLongestSide, Math.max(srcW, srcH));
  const qualities = [0.8, 0.7, 0.6, 0.5, 0.4];

  let bestDataUrl = '';
  let bestBytes = Number.POSITIVE_INFINITY;

  for (let step = 0; step < 10; step++) {
    const dims = computeTargetDimensions(srcW, srcH, currentMaxSide, rule.squareCrop);
    canvas.width = dims.dw;
    canvas.height = dims.dh;
    ctx.clearRect(0, 0, dims.dw, dims.dh);
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dims.dw, dims.dh);
    }
    ctx.drawImage(sourceCanvas, dims.sx, dims.sy, dims.sw, dims.sh, 0, 0, dims.dw, dims.dh);

    for (const quality of qualities) {
      const candidateUrl = canvas.toDataURL(mimeType, quality);
      const candidateBytes = calculateDataUrlBytes(candidateUrl);
      if (candidateBytes < bestBytes) {
        bestBytes = candidateBytes;
        bestDataUrl = candidateUrl;
      }
      if (candidateUrl.length <= rule.maxDataUrlLength) {
        return {
          dataUrl: candidateUrl,
          ukuranAsli: Math.max(ukuranAsli, candidateBytes),
          ukuranAkhir: candidateBytes,
        };
      }
    }

    if (currentMaxSide <= effectiveMinSide) {
      break;
    }
    const nextSide = Math.round(currentMaxSide * 0.85);
    currentMaxSide = nextSide >= currentMaxSide ? currentMaxSide - 1 : Math.max(effectiveMinSide, nextSide);
  }

  if (!bestDataUrl || bestDataUrl.length > rule.maxDataUrlLength) {
    throw new Error(TOO_LARGE_ERROR_MESSAGE);
  }

  return {
    dataUrl: bestDataUrl,
    ukuranAsli: Math.max(ukuranAsli, bestBytes),
    ukuranAkhir: bestBytes,
  };
}

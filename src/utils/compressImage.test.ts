import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDataUrlBytes,
  computeTargetDimensions,
  FORMAT_ERROR_MESSAGE,
  formatCompressionSavings,
  formatFileSizeId,
  IMAGE_KIND_RULES,
  validateImageFile,
} from './compressImage';

test('validateImageFile enforces JPG/PNG/WebP and 10 MB limit', () => {
  assert.doesNotThrow(() => validateImageFile({ type: 'image/jpeg', size: 1024 * 500, name: 'a.jpg' }));
  assert.doesNotThrow(() => validateImageFile({ type: 'image/png', size: 1024 * 500, name: 'a.png' }));
  assert.doesNotThrow(() => validateImageFile({ type: 'image/webp', size: 10 * 1024 * 1024, name: 'a.webp' }));

  assert.throws(
    () => validateImageFile({ type: 'image/gif', size: 1000, name: 'anim.gif' }),
    new RegExp(FORMAT_ERROR_MESSAGE)
  );
  assert.throws(
    () => validateImageFile({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1, name: 'huge.jpg' }),
    new RegExp(FORMAT_ERROR_MESSAGE)
  );
  assert.throws(
    () => validateImageFile({ type: 'application/pdf', size: 5000, name: 'doc.pdf' }),
    new RegExp(FORMAT_ERROR_MESSAGE)
  );
});

test('computeTargetDimensions preserves aspect ratio without upscaling and center-crops karyawan', () => {
  // Smaller than max -> never upscale
  assert.deepEqual(computeTargetDimensions(400, 300, 600, false), {
    sx: 0,
    sy: 0,
    sw: 400,
    sh: 300,
    dw: 400,
    dh: 300,
  });

  // Landscape larger than max -> scales down proportionally
  assert.deepEqual(computeTargetDimensions(1200, 800, 600, false), {
    sx: 0,
    sy: 0,
    sw: 1200,
    sh: 800,
    dw: 600,
    dh: 400,
  });

  // Portrait karyawan -> center-cropped square capped at 300px
  assert.deepEqual(computeTargetDimensions(600, 1000, 300, true), {
    sx: 0,
    sy: 200,
    sw: 600,
    sh: 600,
    dw: 300,
    dh: 300,
  });

  // Landscape small karyawan (200x400) -> center square 200x200 without upscaling
  assert.deepEqual(computeTargetDimensions(400, 200, 300, true), {
    sx: 100,
    sy: 0,
    sw: 200,
    sh: 200,
    dw: 200,
    dh: 200,
  });
});

test('IMAGE_KIND_RULES and byte/size helpers match exact specifications', () => {
  assert.equal(IMAGE_KIND_RULES.menu.maxLongestSide, 600);
  assert.equal(IMAGE_KIND_RULES.menu.maxDataUrlLength, 80_000);
  assert.equal(IMAGE_KIND_RULES.logo.maxLongestSide, 512);
  assert.equal(IMAGE_KIND_RULES.logo.maxDataUrlLength, 80_000);
  assert.equal(IMAGE_KIND_RULES.cabang.maxLongestSide, 600);
  assert.equal(IMAGE_KIND_RULES.cabang.maxDataUrlLength, 80_000);
  assert.equal(IMAGE_KIND_RULES.karyawan.maxLongestSide, 300);
  assert.equal(IMAGE_KIND_RULES.karyawan.maxDataUrlLength, 40_000);
  assert.equal(IMAGE_KIND_RULES.karyawan.squareCrop, true);
  assert.equal(IMAGE_KIND_RULES.nota.maxLongestSide, 1000);
  assert.equal(IMAGE_KIND_RULES.nota.minLongestSide, 600);
  assert.equal(IMAGE_KIND_RULES.nota.maxDataUrlLength, 200_000);

  // "hello" in base64 = "aGVsbG8=" -> 5 bytes
  assert.equal(calculateDataUrlBytes('data:image/webp;base64,aGVsbG8='), 5);
  assert.equal(formatFileSizeId(2.4 * 1024 * 1024), '2,4 MB');
  assert.equal(formatFileSizeId(85 * 1024), '85 KB');
  assert.equal(
    formatCompressionSavings(2.4 * 1024 * 1024, 85 * 1024),
    'Ukuran asli 2,4 MB, jadi 85 KB (hemat 97%)'
  );
});

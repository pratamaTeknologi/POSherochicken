import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectIOSUserAgent,
  isStandaloneDisplayMode,
  resolvePWAInstallUiMode,
} from './pwa';

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface WebManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
}

test('detectIOSUserAgent identifies iPhone, iPad, and iPod user agents', () => {
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'), true);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), true);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false);
  assert.equal(detectIOSUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), false);
});

test('isStandaloneDisplayMode detects Chromium matchMedia or iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
});

test('resolvePWAInstallUiMode hides button in standalone and picks native or iOS flow', () => {
  assert.equal(
    resolvePWAInstallUiMode({ isInstalled: true, hasDeferredPrompt: true, isIOS: true }),
    'hidden'
  );
  assert.equal(
    resolvePWAInstallUiMode({ isInstalled: false, hasDeferredPrompt: true, isIOS: false }),
    'native'
  );
  assert.equal(
    resolvePWAInstallUiMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: true }),
    'ios'
  );
  assert.equal(
    resolvePWAInstallUiMode({ isInstalled: false, hasDeferredPrompt: false, isIOS: false }),
    'none'
  );
});

test('public/manifest.json meets standalone PWA standards and references existing PNG icons', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const manifestPath = path.join(publicDir, 'manifest.json');
  assert.equal(fs.existsSync(manifestPath), true, 'public/manifest.json must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as WebManifest;
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.display === 'standalone' || manifest.display === 'fullscreen');
  assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12);
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.theme_color);
  assert.ok(manifest.background_color);

  const has192Any = manifest.icons.some(
    (i) => i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any'
  );
  const has512Any = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any'
  );
  const has512Maskable = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'maskable'
  );
  const hasCombinedPurpose = manifest.icons.some((i) => i.purpose === 'any maskable');

  assert.equal(has192Any, true, 'Must include 192x192 any PNG icon');
  assert.equal(has512Any, true, 'Must include 512x512 any PNG icon');
  assert.equal(has512Maskable, true, 'Must include separate 512x512 maskable PNG icon');
  assert.equal(hasCombinedPurpose, false, 'Must not combine "any maskable" on same icon');

  for (const icon of manifest.icons) {
    const iconFile = path.join(publicDir, icon.src.replace(/^\//, ''));
    assert.equal(fs.existsSync(iconFile), true, `Referenced icon missing: ${icon.src}`);
  }
  assert.equal(fs.existsSync(path.join(publicDir, 'apple-touch-icon.png')), true);
  assert.equal(fs.existsSync(path.join(publicDir, 'icon.svg')), true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  buildKasirAuthEmail,
  buildKasirAuthPassword,
  hashKasirPin,
  isValidKasirPin,
  sanitizePinInput,
  sha256Utf8Fallback,
} from './pinAuth';

test('sanitizePinInput strips non-digits and enforces 6-digit max length', () => {
  assert.equal(sanitizePinInput('12ab34cd5678'), '123456');
  assert.equal(sanitizePinInput('  009-12 '), '00912');
  assert.equal(sanitizePinInput('abc'), '');
});

test('isValidKasirPin accepts only exact 6-digit numeric strings', () => {
  assert.equal(isValidKasirPin('123456'), true);
  assert.equal(isValidKasirPin('000000'), true);
  assert.equal(isValidKasirPin('12345'), false);
  assert.equal(isValidKasirPin('1234567'), false);
  assert.equal(isValidKasirPin('12345a'), false);
  assert.equal(isValidKasirPin(''), false);
});

test('sha256Utf8Fallback matches Node crypto SHA-256 bit-for-bit', () => {
  const sample = 'herochicken:pin:pendataan-perusahaan:123456';
  const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
  assert.equal(sha256Utf8Fallback(sample), expected);
});

test('hashKasirPin is deterministic, scoped by projectId, and produces valid auth credentials', async () => {
  const h1 = await hashKasirPin('123456', 'project-a');
  const h2 = await hashKasirPin('123456', 'project-a');
  const h3 = await hashKasirPin('123456', 'project-b');
  const h4 = await hashKasirPin('654321', 'project-a');

  assert.equal(h1, h2);
  assert.match(h1, /^[a-f0-9]{64}$/);
  assert.notEqual(h1, h3);
  assert.notEqual(h1, h4);

  const email = buildKasirAuthEmail(h1);
  const password = buildKasirAuthPassword(h1);
  assert.match(email, /^kasir\.[a-f0-9]{24}@pin\.herochicken\.local$/);
  assert.ok(password.length >= 12);
  assert.ok(password.startsWith('HcPin#'));
});

test('hashKasirPin throws on invalid PIN', async () => {
  await assert.rejects(() => hashKasirPin('123', 'project-a'), /6 digit/);
});

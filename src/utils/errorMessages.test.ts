import test from 'node:test';
import assert from 'node:assert/strict';
import { formatUserFriendlyError, isTechnicalServerMessage } from './errorMessages';

test('formatUserFriendlyError hides Firebase rules, Firestore, and permission leaks behind friendly message', () => {
  const leaks = [
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    new Error('FirebaseError: Missing or insufficient permissions.'),
    new Error('Akses ditolak oleh aturan keamanan Firestore (firestore.rules).'),
  ];

  for (const err of leaks) {
    const out = formatUserFriendlyError(err);
    assert.equal(out, 'Anda tidak memiliki izin untuk melakukan tindakan ini.');
    assert.doesNotMatch(out, /firebase|firestore|rules|permission/i);
  }
});

test('formatUserFriendlyError maps not-found, offline, and server errors without leaking internals', () => {
  assert.equal(
    formatUserFriendlyError({ code: 'not-found', message: 'No document to update' }),
    'Data tidak ditemukan.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('Data profil pengguna tidak ditemukan di Firestore.')),
    'Data tidak ditemukan.'
  );
  assert.equal(
    formatUserFriendlyError({ code: 'unavailable', message: 'Service unavailable' }),
    'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('Failed to get document because the client is offline.')),
    'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
  );
  assert.equal(
    formatUserFriendlyError({ code: 'internal', message: 'Internal server error 500' }),
    'Terjadi gangguan pada server. Silakan coba lagi.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('TypeError: Cannot read properties of undefined (reading "x")')),
    'Terjadi kesalahan. Silakan coba lagi.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('{"error":"Missing permissions","operationType":"create"}')),
    'Terjadi kesalahan. Silakan coba lagi.'
  );
});

test('formatUserFriendlyError maps auth errors cleanly and preserves safe validation errors', () => {
  assert.equal(
    formatUserFriendlyError({ code: 'auth/wrong-password' }),
    'Email atau password salah.'
  );
  assert.equal(
    formatUserFriendlyError({ code: 'auth/operation-not-allowed' }),
    'Metode masuk ini sedang tidak tersedia. Hubungi admin.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('Nama bahan wajib diisi.')),
    'Nama bahan wajib diisi.'
  );
  assert.equal(
    formatUserFriendlyError(new Error('PIN kasir salah atau belum terdaftar.')),
    'PIN kasir salah atau belum terdaftar.'
  );
  assert.equal(isTechnicalServerMessage('FirebaseError: quota exceeded'), true);
  assert.equal(isTechnicalServerMessage('Harga beli harus lebih dari Rp 0.'), false);
});

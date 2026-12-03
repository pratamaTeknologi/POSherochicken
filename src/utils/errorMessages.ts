const TECHNICAL_MESSAGE_PATTERNS: RegExp[] = [
  /firebase/i,
  /firestore/i,
  /firestore\.rules/i,
  /googleapis/i,
  /firebaseerror/i,
  /missing or insufficient permissions/i,
  /permission[_-]?denied/i,
  /the client is offline/i,
  /failed to get document/i,
  /no document to update/i,
  /failed to fetch/i,
  /networkerror/i,
  /network error/i,
  /err_internet_disconnected/i,
  /internal server/i,
  /status code 5\d\d/i,
  /syntaxerror|typeerror|referenceerror|rangeerror/i,
  /cannot read propert/i,
  /undefined is not/i,
  /null is not/i,
  /grpc/i,
  /^\s*\{.*"(error|operationType|code|message)".*\}\s*$/s,
];

function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code: unknown }).code ?? '').trim();
  }
  return '';
}

function extractRawMessage(error: unknown): string {
  if (error instanceof Error) return error.message.trim();
  if (typeof error === 'string') return error.trim();
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message ?? '').trim();
  }
  return '';
}

export function isTechnicalServerMessage(message: string): boolean {
  if (!message) return false;
  return TECHNICAL_MESSAGE_PATTERNS.some((pattern) => pattern.test(message));
}

export function formatUserFriendlyError(error: unknown): string {
  const code = extractErrorCode(error);
  const rawMsg = extractRawMessage(error);
  const lowerMsg = rawMsg.toLowerCase();

  // 1. Auth error codes
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email atau password salah.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email sudah terdaftar. Gunakan email lain.';
  }
  if (code === 'auth/weak-password') {
    return 'Password terlalu lemah. Minimal 8 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format email tidak valid.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Sesi Anda perlu diperbarui. Silakan keluar dan masuk kembali.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun dinonaktifkan, hubungi admin.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Metode masuk ini sedang tidak tersedia. Hubungi admin.';
  }
  if (
    code === 'auth/network-request-failed' ||
    lowerMsg.includes('the client is offline') ||
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('network error') ||
    lowerMsg.includes('networkerror') ||
    code === 'unavailable' ||
    code === 'deadline-exceeded'
  ) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (code.startsWith('auth/')) {
    return 'Terjadi kesalahan saat memproses akun. Silakan coba lagi.';
  }

  // 2. Permission & Auth session errors
  if (
    code === 'permission-denied' ||
    lowerMsg.includes('missing or insufficient permissions') ||
    lowerMsg.includes('permission_denied') ||
    lowerMsg.includes('permission-denied') ||
    lowerMsg.includes('firestore.rules')
  ) {
    return 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
  }
  if (code === 'unauthenticated') {
    return 'Sesi login telah berakhir. Silakan masuk kembali.';
  }

  // 3. Not-found / already-exists / server errors
  if (
    code === 'not-found' ||
    lowerMsg.includes('no document to update') ||
    (lowerMsg.includes('tidak ditemukan') && lowerMsg.includes('firestore'))
  ) {
    return 'Data tidak ditemukan.';
  }
  if (code === 'already-exists') {
    return 'Data sudah terdaftar. Periksa kembali input Anda.';
  }
  if (code === 'resource-exhausted') {
    return 'Server sedang sibuk. Silakan coba beberapa saat lagi.';
  }
  if (
    code === 'internal' ||
    code === 'data-loss' ||
    code === 'aborted' ||
    code === 'failed-precondition' ||
    code === 'cancelled' ||
    code === 'unknown' ||
    code === 'invalid-argument'
  ) {
    return 'Terjadi gangguan pada server. Silakan coba lagi.';
  }

  // 4. Preserve intentional Indonesian business/validation messages, block raw technical/server leaks
  if (rawMsg && !isTechnicalServerMessage(rawMsg)) {
    return rawMsg;
  }

  return 'Terjadi kesalahan. Silakan coba lagi.';
}

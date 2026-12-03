export type PWAInstallUiMode = 'hidden' | 'native' | 'ios' | 'none';

export interface PWAInstallModeInput {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}

export function detectIOSUserAgent(userAgent: string): boolean {
  return /iphone|ipad|ipod/i.test(userAgent);
}

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export function resolvePWAInstallUiMode({
  isInstalled,
  hasDeferredPrompt,
  isIOS,
}: PWAInstallModeInput): PWAInstallUiMode {
  if (isInstalled) return 'hidden';
  if (hasDeferredPrompt) return 'native';
  if (isIOS) return 'ios';
  return 'none';
}

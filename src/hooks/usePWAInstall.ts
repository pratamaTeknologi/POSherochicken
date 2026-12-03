import { useEffect, useState } from 'react';
import {
  detectIOSUserAgent,
  isStandaloneDisplayMode,
  resolvePWAInstallUiMode,
} from '../utils/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const navStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone;

    const updateStandalone = () => {
      setIsInstalled(isStandaloneDisplayMode(standaloneMedia.matches, navStandalone));
    };
    updateStandalone();

    setIsIOS(detectIOSUserAgent(window.navigator.userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneMedia.addEventListener('change', updateStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneMedia.removeEventListener('change', updateStandalone);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const uiMode = resolvePWAInstallUiMode({
    isInstalled,
    hasDeferredPrompt: !!deferredPrompt,
    isIOS,
  });

  return {
    isInstallable: uiMode === 'native',
    isInstalled,
    isIOS: uiMode === 'ios',
    uiMode,
    install,
  };
}

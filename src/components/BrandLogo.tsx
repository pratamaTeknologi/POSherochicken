import { useEffect, useState } from 'react';
import type { BrandSettings } from '../types/index';

interface BrandLogoProps {
  brand?: BrandSettings;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-10 h-10 text-xs',
  md: 'w-14 h-14 text-sm',
  lg: 'w-24 h-24 text-xl',
};

let localLogoCheckPromise: Promise<boolean> | null = null;

function checkLocalLogoExists(): Promise<boolean> {
  if (!localLogoCheckPromise) {
    localLogoCheckPromise = fetch('/LOGO_Hero.png', { method: 'HEAD' })
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.startsWith('image/');
      })
      .catch(() => false);
  }
  return localLogoCheckPromise;
}

export function BrandLogo({ brand, size = 'md', className = '' }: BrandLogoProps) {
  const [localReady, setLocalReady] = useState<boolean | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const resolvedLogo = brand?.logo || brand?.logoUrl || '';

  useEffect(() => {
    let active = true;
    if (resolvedLogo) {
      setImgFailed(false);
      return;
    }
    checkLocalLogoExists().then((exists) => {
      if (active) setLocalReady(exists);
    });
    return () => {
      active = false;
    };
  }, [resolvedLogo]);

  const sizeClass = SIZE_MAP[size];
  const activeUrl = resolvedLogo || (localReady ? '/LOGO_Hero.png' : '');

  if (!activeUrl || imgFailed) {
    return (
      <div
        className={`${sizeClass} ${className} shrink-0 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] flex flex-col items-center justify-center font-extrabold tracking-tight text-[#222222] select-none`}
        aria-label={brand?.namaBrand || 'Hero Chicken'}
      >
        <span className="leading-none">HERO</span>
        <span className="text-[0.58em] leading-tight text-[#DD3010] font-extrabold">CHICKEN</span>
      </div>
    );
  }

  return (
    <img
      src={activeUrl}
      alt={`Logo ${brand?.namaBrand || 'Hero Chicken'}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} ${className} shrink-0 object-contain rounded-lg border-[0.4px] border-[#222222] bg-white p-0.5`}
    />
  );
}

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatLiveClockWIB } from '../utils/format';

interface HeaderClockProps {
  variant?: 'light' | 'dark';
}

export function HeaderClock({ variant = 'light' }: HeaderClockProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const { tanggal, waktu } = formatLiveClockWIB(now);
  const isDark = variant === 'dark';

  return (
    <div
      aria-label={`Jam saat ini ${tanggal} ${waktu}`}
      className={`inline-flex items-center gap-2 rounded-lg border-[0.4px] px-3 py-1.5 text-xs whitespace-nowrap ${
        isDark
          ? 'min-h-[44px] border-neutral-600 bg-neutral-800 text-white'
          : 'min-h-[40px] border-[#222222]/50 bg-[#FFFDF5] text-[#222222]'
      }`}
    >
      <Clock
        className={`h-4 w-4 shrink-0 ${isDark ? 'text-[#FFEB2B]' : 'text-[#222222]'}`}
        aria-hidden="true"
      />
      <div className="flex items-center gap-2 leading-none">
        <span
          className={`hidden md:inline font-semibold ${
            isDark ? 'text-neutral-300' : 'text-neutral-600'
          }`}
        >
          {tanggal}
        </span>
        <span
          className={`hidden md:inline ${isDark ? 'text-neutral-600' : 'text-neutral-300'}`}
          aria-hidden="true"
        >
          |
        </span>
        <span
          className={`font-mono-num font-extrabold text-xs sm:text-sm ${
            isDark ? 'text-[#FFEB2B]' : 'text-[#222222]'
          }`}
        >
          {waktu}
        </span>
      </div>
    </div>
  );
}

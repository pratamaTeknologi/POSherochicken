import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border-[0.4px] border-[#222222] bg-[#FFEB2B] px-3.5 py-2 text-xs font-extrabold text-[#222222] shadow-md no-print"
    >
      <WifiOff className="h-4 w-4 text-[#DD3010] shrink-0" />
      <span>Mode Offline — Menampilkan data cache tersimpan.</span>
    </div>
  );
}

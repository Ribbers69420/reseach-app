import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-950 text-amber-50 border-b border-amber-900"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-medium">
          <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span>
            Offline Mode — All 7 archival dossiers, evidence tables, model registry, and Local
            Archive Synthesis remain fully available.
          </span>
        </div>
        <span className="font-mono text-[11px] text-amber-200/90">
          Cached locally · Online web sweeps paused
        </span>
      </div>
    </div>
  );
}

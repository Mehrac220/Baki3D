import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg border border-amber-400/35 px-3 py-1.5 text-xs font-medium text-amber-100 shadow-lg pointer-events-none"
      style={{ backgroundColor: 'rgba(18, 13, 26, 0.90)' }}
    >
      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
      Oflayn rejim — oyun yaddaşdan işləyir
    </div>
  );
}

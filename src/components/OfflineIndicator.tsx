import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { LocaleCode } from '../shared/types.ts';

const OFFLINE_TEXT: Record<LocaleCode, string> = {
  tr: 'Çevrimdışı mod — Tek başına oynamaya devam edebilirsin.',
  en: 'Offline mode — Solo play remains available.',
  de: 'Offlinemodus — Solo-Spiel bleibt verfügbar.',
  es: 'Modo sin conexión — Puedes seguir jugando en solitario.',
  fr: 'Mode hors ligne — Le jeu solo reste disponible.',
  it: 'Modalità offline — Puoi continuare in solitaria.',
};

export function OfflineIndicator({ locale }: { locale: LocaleCode }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{OFFLINE_TEXT[locale]}</span>
    </div>
  );
}

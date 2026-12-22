import { useState } from 'react';
import { Download } from 'lucide-react';
import type { LocaleCode } from '../shared/types.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

const INSTALL_COPY: Record<
  LocaleCode,
  { button: string; iosTitle: string; iosBody: string; close: string }
> = {
  tr: {
    button: 'Uygulamayı yükle',
    iosTitle: 'Ana ekrana ekle',
    iosBody: 'Safari araç çubuğundaki Paylaş düğmesine dokun, ardından "Ana Ekrana Ekle" seçeneğini seç.',
    close: 'Kapat',
  },
  en: {
    button: 'Install app',
    iosTitle: 'Add to Home Screen',
    iosBody: 'Tap the Share button in Safari, then scroll down and tap "Add to Home Screen".',
    close: 'Close',
  },
  de: {
    button: 'App installieren',
    iosTitle: 'Zum Home-Bildschirm',
    iosBody: 'Tippe in Safari auf Teilen und wähle „Zum Home-Bildschirm“.',
    close: 'Schließen',
  },
  es: {
    button: 'Instalar app',
    iosTitle: 'Añadir a inicio',
    iosBody: 'Pulsa Compartir en Safari y elige "Añadir a pantalla de inicio".',
    close: 'Cerrar',
  },
  fr: {
    button: 'Installer l’app',
    iosTitle: 'Sur l’écran d’accueil',
    iosBody: 'Appuyez sur Partager dans Safari puis sur « Sur l’écran d’accueil ».',
    close: 'Fermer',
  },
  it: {
    button: 'Installa app',
    iosTitle: 'Aggiungi alla Home',
    iosBody: 'Tocca Condividi in Safari e seleziona "Aggiungi a schermata Home".',
    close: 'Chiudi',
  },
};

export function PWAInstallButton({ locale }: { locale: LocaleCode }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const copy = INSTALL_COPY[locale];

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
        {copy.button}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
          {copy.button}
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
            <div className="animate-pop-in w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {copy.iosTitle}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {copy.iosBody}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-blue-700 dark:bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
              >
                {copy.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

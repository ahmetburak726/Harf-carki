import { Lightbulb, Eye, SkipForward, Coins, Check } from 'lucide-react';
import { useState } from 'react';
import type { LocaleCode, PlayerInventory, StoreItemId } from '../shared/types.ts';
import { STORE_PRICES } from '../utils/storage.ts';

interface StoreCopy {
  navLabel: string;
  title: string;
  subtitle: string;
  balanceLabel: string;
  ownedLabel: (n: number) => string;
  buyBtn: string;
  insufficient: string;
  purchased: string;
  earnNote: string;
  pointsSuffix: string;
  items: Record<StoreItemId, { name: string; desc: string }>;
}

export const STORE_STRINGS: Record<LocaleCode, StoreCopy> = {
  tr: {
    navLabel: 'Mağaza',
    title: 'Güçlendirme mağazası',
    subtitle: 'Oyunlardan kazandığın puanlarla ekstra ipucu, pas hakkı veya cevabı görüntüleme alabilirsin.',
    balanceLabel: 'Puan bakiyen',
    ownedLabel: (n) => `Çantanda: ${n}`,
    buyBtn: 'Satın al',
    insufficient: 'Yetersiz puan',
    purchased: 'Çantana eklendi',
    earnNote: 'Her oyun sonunda kazandığın toplam puan doğrudan bakiyene eklenir.',
    pointsSuffix: 'puan',
    items: {
      extra_hint: {
        name: 'Ekstra İpucu (+1)',
        desc: 'Oyun içindeki 1 ücretsiz ipucuna ek olarak harf iskeletini açar.',
      },
      extra_pass: {
        name: 'Ekstra Pas (+1)',
        desc: '3 ücretsiz pas hakkın bittiğinde zor bir harfi bir kez daha atlatır.',
      },
      reveal_answer: {
        name: 'Cevabı Göster (+1)',
        desc: 'İstediğin harfin tam doğru kelimesini doğrudan açar.',
      },
    },
  },
  en: {
    navLabel: 'Store',
    title: 'Power-up store',
    subtitle: 'Spend the points you earn in matches on extra hints, extra passes, or answer reveals.',
    balanceLabel: 'Point balance',
    ownedLabel: (n) => `Owned: ${n}`,
    buyBtn: 'Buy',
    insufficient: 'Not enough points',
    purchased: 'Added to inventory',
    earnNote: 'Points earned at the end of every game are added automatically to your balance.',
    pointsSuffix: 'pts',
    items: {
      extra_hint: {
        name: 'Extra Hint (+1)',
        desc: 'Reveals the letter skeleton once your free match hint is used.',
      },
      extra_pass: {
        name: 'Extra Pass (+1)',
        desc: 'Skip one additional tricky letter after your 3 free passes.',
      },
      reveal_answer: {
        name: 'Reveal Answer (+1)',
        desc: 'Shows the exact correct word for the active letter right away.',
      },
    },
  },
  de: {
    navLabel: 'Shop',
    title: 'Power-up-Shop',
    subtitle: 'Löse erspielte Punkte gegen Extra-Tipps, Extra-Passen oder Lösungen ein.',
    balanceLabel: 'Punkteguthaben',
    ownedLabel: (n) => `Besitz: ${n}`,
    buyBtn: 'Kaufen',
    insufficient: 'Nicht genug Punkte',
    purchased: 'Hinzugefügt',
    earnNote: 'Jede gespielte Runde füllt dein Punkteguthaben automatisch auf.',
    pointsSuffix: 'Pkt',
    items: {
      extra_hint: {
        name: 'Extra-Tipp (+1)',
        desc: 'Deckt das Buchstabenmuster nach dem Gratis-Tipp erneut auf.',
      },
      extra_pass: {
        name: 'Extra-Pass (+1)',
        desc: 'Überspringe einen weiteren Buchstaben nach den 3 Gratis-Pässen.',
      },
      reveal_answer: {
        name: 'Antwort zeigen (+1)',
        desc: 'Zeigt sofort das gesuchte Lösungswort an.',
      },
    },
  },
  es: {
    navLabel: 'Tienda',
    title: 'Tienda de ayudas',
    subtitle: 'Usa los puntos ganados para comprar pistas extra, pases extra o ver la respuesta.',
    balanceLabel: 'Saldo de puntos',
    ownedLabel: (n) => `Tienes: ${n}`,
    buyBtn: 'Comprar',
    insufficient: 'Puntos insuficientes',
    purchased: 'Añadido',
    earnNote: 'Los puntos de cada partida se suman automáticamente a tu saldo.',
    pointsSuffix: 'pts',
    items: {
      extra_hint: {
        name: 'Pista extra (+1)',
        desc: 'Muestra la estructura de la palabra cuando se agota la pista gratis.',
      },
      extra_pass: {
        name: 'Pase extra (+1)',
        desc: 'Salta una letra adicional después de tus 3 pases gratis.',
      },
      reveal_answer: {
        name: 'Ver respuesta (+1)',
        desc: 'Revela directamente la palabra exacta de la letra activa.',
      },
    },
  },
  fr: {
    navLabel: 'Boutique',
    title: 'Boutique de bonus',
    subtitle: 'Échangez vos points contre des indices, passages supplémentaires ou révélations.',
    balanceLabel: 'Solde de points',
    ownedLabel: (n) => `Stock : ${n}`,
    buyBtn: 'Acheter',
    insufficient: 'Points insuffisants',
    purchased: 'Ajouté',
    earnNote: 'Les points gagnés en fin de partie sont ajoutés automatiquement.',
    pointsSuffix: 'pts',
    items: {
      extra_hint: {
        name: 'Indice extra (+1)',
        desc: 'Dévoile le motif des lettres après l’indice gratuit.',
      },
      extra_pass: {
        name: 'Passage extra (+1)',
        desc: 'Passez une lettre de plus après vos 3 passages gratuits.',
      },
      reveal_answer: {
        name: 'Voir la réponse (+1)',
        desc: 'Affiche immédiatement le mot exact pour la lettre active.',
      },
    },
  },
  it: {
    navLabel: 'Negozio',
    title: 'Negozio potenziamenti',
    subtitle: 'Usa i punti guadagnati per acquistare aiuti extra, passi extra o svelare la risposta.',
    balanceLabel: 'Saldo punti',
    ownedLabel: (n) => `Disponibili: ${n}`,
    buyBtn: 'Acquista',
    insufficient: 'Punti insufficienti',
    purchased: 'Aggiunto',
    earnNote: 'I punti ottenuti a fine partita si sommano al tuo saldo.',
    pointsSuffix: 'pt',
    items: {
      extra_hint: {
        name: 'Aiuto extra (+1)',
        desc: 'Mostra lo schema delle lettere dopo l’aiuto gratuito.',
      },
      extra_pass: {
        name: 'Passo extra (+1)',
        desc: 'Salta una lettera in più dopo i 3 passi gratuiti.',
      },
      reveal_answer: {
        name: 'Mostra risposta (+1)',
        desc: 'Svela subito la parola esatta della lettera attiva.',
      },
    },
  },
};

interface StoreViewProps {
  locale: LocaleCode;
  walletPoints: number;
  inventory: PlayerInventory;
  onBuy: (item: StoreItemId) => boolean;
}

export function StoreView({
  locale,
  walletPoints,
  inventory,
  onBuy,
}: StoreViewProps) {
  const copy = STORE_STRINGS[locale];
  const [recentBought, setRecentBought] = useState<StoreItemId | null>(null);

  const cards: {
    id: StoreItemId;
    owned: number;
    icon: typeof Lightbulb;
    tintClass: string;
  }[] = [
    {
      id: 'extra_hint',
      owned: inventory.extraHints,
      icon: Lightbulb,
      tintClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    },
    {
      id: 'extra_pass',
      owned: inventory.extraPasses,
      icon: SkipForward,
      tintClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      id: 'reveal_answer',
      owned: inventory.reveals,
      icon: Eye,
      tintClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
  ];

  function handlePurchase(id: StoreItemId) {
    if (onBuy(id)) {
      setRecentBought(id);
      setTimeout(() => {
        setRecentBought((curr) => (curr === id ? null : curr));
      }, 1500);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {copy.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl">
            {copy.subtitle}
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-3.5 shrink-0">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.balanceLabel}
          </div>
          <div className="mt-1 flex items-center gap-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            <Coins className="h-5 w-5 text-amber-500" />
            <span>{walletPoints.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {cards.map(({ id, owned, icon: Icon, tintClass }) => {
          const price = STORE_PRICES[id];
          const canAfford = walletPoints >= price;
          const justBought = recentBought === id;

          return (
            <div
              key={id}
              className="flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6"
            >
              <div>
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${tintClass}`}>
                  <Icon className="h-5 w-5" />
                </div>

                <h2 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  {copy.items[id].name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {copy.items[id].desc}
                </p>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-baseline justify-between mb-4">
                  <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {price} <span className="text-xs font-sans font-medium text-slate-500 dark:text-slate-400">{copy.pointsSuffix}</span>
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {copy.ownedLabel(owned)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => handlePurchase(id)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    justBought
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                  }`}
                >
                  {justBought ? (
                    <>
                      <Check className="h-4 w-4" />
                      {copy.purchased}
                    </>
                  ) : canAfford ? (
                    copy.buyBtn
                  ) : (
                    copy.insufficient
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-8 text-sm text-slate-500 dark:text-slate-400">
        {copy.earnNote}
      </p>
    </main>
  );
}

import type { CategoryId, LocaleCode, PlayerInventory, StoreItemId, ThemeMode } from '../shared/types.ts';

export const STORE_PRICES: Record<StoreItemId, number> = {
  extra_hint: 250,
  extra_pass: 300,
  reveal_answer: 600,
};

const STORAGE_WALLET = 'harf_carki_wallet';
const STORAGE_INVENTORY = 'harf_carki_inventory';
const STORAGE_THEME = 'harf_carki_theme';
const STORAGE_RECENT = 'harf_carki_recent_answers';

export function loadWallet(): number {
  try {
    const raw = localStorage.getItem(STORAGE_WALLET);
    const val = raw !== null ? Number(raw) : 0;
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function saveWallet(points: number): void {
  try {
    localStorage.setItem(STORAGE_WALLET, String(Math.max(0, Math.floor(points))));
  } catch {
    // Ignore storage error
  }
}

export function loadInventory(): PlayerInventory {
  try {
    const raw = localStorage.getItem(STORAGE_INVENTORY);
    if (!raw) return { extraHints: 0, extraPasses: 0, reveals: 0 };
    const parsed = JSON.parse(raw) as Partial<PlayerInventory>;
    return {
      extraHints: Math.max(0, Math.floor(Number(parsed.extraHints) || 0)),
      extraPasses: Math.max(0, Math.floor(Number(parsed.extraPasses) || 0)),
      reveals: Math.max(0, Math.floor(Number(parsed.reveals) || 0)),
    };
  } catch {
    return { extraHints: 0, extraPasses: 0, reveals: 0 };
  }
}

export function saveInventory(inv: PlayerInventory): void {
  try {
    localStorage.setItem(STORAGE_INVENTORY, JSON.stringify(inv));
  } catch {
    // Ignore storage error
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_THEME);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage error
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_THEME, theme);
  } catch {
    // Ignore storage error
  }
}

export function loadRecentAnswers(locale: LocaleCode, category: CategoryId): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, string[]>;
    const list = map[`${locale}:${category}`];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function recordRecentAnswers(
  locale: LocaleCode,
  category: CategoryId,
  answers: string[]
): void {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const key = `${locale}:${category}`;
    const prev = Array.isArray(map[key]) ? map[key] : [];
    const merged = Array.from(new Set([...answers, ...prev])).slice(0, 120);
    map[key] = merged;
    localStorage.setItem(STORAGE_RECENT, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

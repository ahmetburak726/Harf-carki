import type { CategoryId, ClueEntry, LocaleCode, PublicClue } from '../shared/types.ts';
import { LOCALES } from './locales.ts';
import { TR_QUESTIONS } from './questions/tr.ts';
import { TR_EXTRA_QUESTIONS } from './questions/trExtra.ts';
import { EN_QUESTIONS } from './questions/en.ts';
import { EN_EXTRA_QUESTIONS } from './questions/enExtra.ts';
import { DE_QUESTIONS, ES_QUESTIONS, FR_QUESTIONS, IT_QUESTIONS } from './questions/intl.ts';

const BANKS: Record<LocaleCode, ClueEntry[]> = {
  tr: [...TR_QUESTIONS, ...TR_EXTRA_QUESTIONS],
  en: [...EN_QUESTIONS, ...EN_EXTRA_QUESTIONS],
  de: DE_QUESTIONS,
  es: ES_QUESTIONS,
  fr: FR_QUESTIONS,
  it: IT_QUESTIONS,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildAlphabetDeck(
  locale: LocaleCode,
  category: CategoryId,
  seed: number = Date.now(),
  excludeAnswers: string[] = []
): ClueEntry[] {
  const bank = BANKS[locale];
  const alphabet = LOCALES[locale].alphabet;
  const rand = mulberry32(seed);
  const excludedSet = new Set(excludeAnswers.map((a) => a.toLowerCase()));

  return alphabet.map((letter) => {
    const exactLetterPool = bank.filter((q) => q.letter === letter);
    const categoryPool =
      category === 'mixed'
        ? exactLetterPool
        : exactLetterPool.filter((q) => q.category === category);

    const basePool = categoryPool.length > 0 ? categoryPool : exactLetterPool;

    // Prefer fresh clues that haven't been seen recently in this category
    const freshPool = basePool.filter((q) => !excludedSet.has(q.answer.toLowerCase()));
    const finalPool = freshPool.length > 0 ? freshPool : basePool;

    const picked = finalPool[Math.floor(rand() * finalPool.length)];

    return {
      ...picked,
      matchMode:
        picked.matchMode ??
        (LOCALES[locale].containsLetters.includes(letter) ? 'contains' : 'starts'),
    };
  });
}

export function toPublicClues(deck: ClueEntry[]): PublicClue[] {
  return deck.map((entry, index) => ({
    index,
    letter: entry.letter,
    clue: entry.clue,
    category: entry.category,
    matchMode: entry.matchMode ?? 'starts',
    length: entry.answer.trim().length,
  }));
}

import type { ClueEntry, LocaleCode } from '../shared/types.ts';
import { LOCALES } from '../data/locales.ts';

function foldDiacritics(input: string, locale: LocaleCode): string {
  const bcp47 = LOCALES[locale].bcp47;
  let value = input.trim().toLocaleLowerCase(bcp47);

  // German sharp s equivalence
  value = value.replace(/ß/g, 'ss');

  // Turkish dotless i / dotted i unification for forgiving keyboard matching
  if (locale === 'tr') {
    value = value
      .replace(/ı/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/ş/g, 's')
      .replace(/ç/g, 'c')
      .replace(/ö/g, 'o')
      .replace(/ü/g, 'u');
  }

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function exactNormalize(input: string, locale: LocaleCode): string {
  const bcp47 = LOCALES[locale].bcp47;
  return input
    .trim()
    .toLocaleLowerCase(bcp47)
    .normalize('NFC')
    .replace(/[.,!?;:'"’`\-–—()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAnswerCorrect(
  userInput: string,
  entry: ClueEntry,
  locale: LocaleCode
): boolean {
  const raw = userInput.trim();
  if (!raw) return false;

  const candidates = [entry.answer, ...(entry.aliases ?? [])];
  const userExact = exactNormalize(raw, locale);
  const userFolded = foldDiacritics(raw, locale);

  return candidates.some((candidate) => {
    if (exactNormalize(candidate, locale) === userExact) return true;
    if (foldDiacritics(candidate, locale) === userFolded) return true;
    return false;
  });
}

export function buildHintPattern(answer: string, locale: LocaleCode): string {
  const chars = Array.from(answer.trim());
  const nonSpaceCount = chars.filter((c) => c !== ' ').length;
  const revealCount = nonSpaceCount >= 6 ? 2 : 1;

  let revealed = 0;
  let afterSpace = true;

  return chars
    .map((ch) => {
      if (ch === ' ') {
        afterSpace = true;
        return '   ';
      }
      if (ch === '-' || ch === "'") {
        return ch;
      }
      if (revealed < revealCount) {
        revealed++;
        const shown = afterSpace ? ch.toLocaleUpperCase(LOCALES[locale].bcp47) : ch;
        afterSpace = false;
        return shown;
      }
      afterSpace = false;
      return '_';
    })
    .join(' ');
}

export function formatTimeClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

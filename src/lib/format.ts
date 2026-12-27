import type { EndedBy } from '../api/types';

/** 300 → "5 min", 90 → "1 min 30 s", 45 → "45 s" */
export function duration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  if (!minutes) return `${rest} s`;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** A clock as the participant's screen shows it: "5:00". */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** "Today, 14:05", "Yesterday, 09:12" or "3 Dec 2026". */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) /
      86_400_000,
  );
  if (days === 0) return `Today, ${timeFormat.format(date)}`;
  if (days === 1) return `Yesterday, ${timeFormat.format(date)}`;
  return dateFormat.format(date);
}

/** "3 Dec 2026". */
export const calendarDay = (iso: string) => dateFormat.format(new Date(iso));

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** Time limits offered in the editor, in seconds. */
export const TIME_LIMITS = [
  30, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200,
];

/** Pass marks offered in the editor, in percent of the points. */
export const PASS_MARKS = [50, 60, 70, 75, 80, 90, 100];

/** Points needed to pass, for showing next to the mark; the server makes the actual decision. */
export const pointsToPass = (passPercent: number, maxScore: number) =>
  Math.ceil((passPercent * maxScore) / 100);

/** "https://quiz.example.com/q/AB3X9K" shown without the scheme: "quiz.example.com/q/AB3X9K". */
export const bareUrl = (url: string) => url.replace(/^https?:\/\//, '');

/** How a finished sheet ended, in the words the results table uses. */
export function endedInWords(endedBy: EndedBy | null): string {
  if (endedBy === 'time_up') return 'Time is up';
  if (endedBy === 'closed') return 'Quiz closed';
  return 'Handed in';
}

/** The letter of an option on a sheet: 0 → "A". */
export const optionLetter = (index: number) => String.fromCharCode(65 + index);

/** The start of a long text for a one-line mention: "Which extinguisher is safe on…" */
export function clip(text: string, max = 40): string {
  const flat = text.replace(/\s+/g, ' ');
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** A number of days in plain words: 365 → "1 year", 90 → "about 3 months", 1000 → "about 2.5 years". */
export function daysInWords(days: number): string {
  if (days >= 365 && days % 365 === 0) return plural(days / 365, 'year');
  if (days < 730) return `about ${plural(Math.max(1, Math.round(days / 30.44)), 'month')}`;
  return `about ${Math.round((days / 365) * 2) / 2} years`;
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

/** A repeat sheet of the same person: "2nd sheet of 3"; null for someone's first or only sheet. */
export function repeatSheet(row: { sheetNumber: number; sheetsByThisPerson: number }): string | null {
  return row.sheetNumber > 1 ? `${ordinal(row.sheetNumber)} sheet of ${row.sheetsByThisPerson}` : null;
}

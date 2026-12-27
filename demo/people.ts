import type { EditorQuestion, EndedBy } from '../src/api/types';

/*
 * The made-up participants. Each sheet is written in advance with the moment of every answer, some
 * of them still to come: whoever looks sees only what has happened by then (sheetAt), so a live
 * quiz fills up while the visitor watches.
 */

export interface DemoSheet {
  id: string;
  name: string;
  /** What they typed as their ID when the quiz asks for one. */
  personId: string | null;
  startedAt: number;
  finishedAt: number | null;
  endedBy: EndedBy | null;
  answers: DemoAnswer[];
}

export interface DemoAnswer {
  questionId: string;
  at: number;
  /** Indexes of the chosen options; empty for a typed answer. */
  chosen: number[];
  typed: string | null;
}

/** People who join a quiz the visitor publishes. */
export const PASSERS_BY = [
  'Hanna Berg',
  'Felix Braun',
  'Zoe Martin',
  'Ivo Petrov',
  'Carla Mendes',
  'Nils Larsen',
  'Amira Aziz',
  'Paul Schmitt',
];

/** Wrong answers people would type, by the first accepted one. */
const TYPED_WRONG: Readonly<Record<string, string[]>> = {
  crema: ['foam', 'cream', 'Foam'],
  nuts: ['milk', 'lactose'],
  latte: ['lette', 'milch'],
  '7:30': ['8:00'],
};

/** The same numbers for the same seed (mulberry32), so the demo starts with the same results. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Random = () => number;
const pick = <T>(items: readonly T[], random: Random): T | undefined =>
  items[Math.floor(random() * items.length)];

function respond(
  question: EditorQuestion,
  knows: boolean,
  random: Random,
): Pick<DemoAnswer, 'chosen' | 'typed'> {
  if (question.type === 'text') {
    const accepted = question.answers[0] ?? '';
    const wrong = TYPED_WRONG[accepted.toLowerCase()] ?? ['Not sure'];
    return { chosen: [], typed: knows ? accepted : (pick(wrong, random) ?? 'Not sure') };
  }
  const key = question.options.flatMap((option, index) => (option.correct ? [index] : []));
  if (knows) return { chosen: key, typed: null };
  const others = question.options.flatMap((option, index) => (option.correct ? [] : [index]));
  // Several answers: most often one of them is forgotten.
  if (question.type === 'multiple' && key.length > 1) return { chosen: key.slice(0, -1), typed: null };
  return { chosen: [pick(others, random) ?? 0], typed: null };
}

/** One sheet for each person, started at moments spread over `over` ms after `from`. */
export function fillIn(
  quiz: {
    questions: (EditorQuestion & { id: string })[];
    timeLimitSeconds: number;
    participantIdLabel: string | null;
  },
  names: readonly string[],
  { from, over, random }: { from: number; over: number; random: Random },
): DemoSheet[] {
  // A later question is a harder one, so the results have something to say about them.
  const chance = (index: number) => 0.92 - 0.45 * (index / Math.max(1, quiz.questions.length));
  return names.map((name, position) => {
    const startedAt = Math.round(from + (over * (position + random() * 0.6)) / names.length);
    const deadline = startedAt + quiz.timeLimitSeconds * 1000;
    const answers: DemoAnswer[] = [];
    let at = startedAt;
    quiz.questions.forEach((question, index) => {
      at += Math.round(6_000 + random() * 16_000);
      if (at >= deadline || random() < 0.04) return;
      answers.push({ questionId: question.id, at, ...respond(question, random() < chance(index), random) });
    });
    const handedIn = at + 4_000;
    return {
      id: crypto.randomUUID(),
      name,
      // The number belongs to the name, so a second sheet counts as the same person.
      personId:
        quiz.participantIdLabel === null
          ? null
          : String(1000 + ([...name].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 9000)),
      startedAt,
      finishedAt: Math.min(handedIn, deadline),
      endedBy: handedIn < deadline ? 'handed_in' : 'time_up',
      answers,
    };
  });
}

/** The sheet as it stood at a moment, or null when nobody had started it yet. */
export function sheetAt(sheet: DemoSheet, now: number): DemoSheet | null {
  if (sheet.startedAt > now) return null;
  const finished = sheet.finishedAt !== null && sheet.finishedAt <= now;
  return {
    ...sheet,
    finishedAt: finished ? sheet.finishedAt : null,
    endedBy: finished ? sheet.endedBy : null,
    answers: sheet.answers.filter((answer) => answer.at <= now),
  };
}

/** Closing a quiz stops everyone who is still answering, and nobody comes after that. */
export const stopSheets = (sheets: DemoSheet[], now: number): DemoSheet[] =>
  sheets.flatMap((sheet) => {
    const seen = sheetAt(sheet, now);
    if (!seen) return [];
    return [seen.finishedAt === null ? { ...seen, finishedAt: now, endedBy: 'closed' as const } : seen];
  });

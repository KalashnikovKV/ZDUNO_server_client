import type { AttemptResult, ResultQuestion } from '../api/types';

/**
 * Handed-in sheets only, placed among themselves. The server ranks everyone, including people
 * still answering, so its places can start at 2 once those are left out. Ties (same score and
 * same time) share a place, as on the server.
 */
export function handedIn(rows: readonly AttemptResult[]): AttemptResult[] {
  const done = rows.filter((row) => !row.inProgress);
  const placed: AttemptResult[] = [];
  done.forEach((row, index) => {
    const before = placed[index - 1];
    const tied = before && before.score === row.score && before.durationSeconds === row.durationSeconds;
    placed.push({ ...row, rank: tied ? before.rank : index + 1 });
  });
  return placed;
}

/** The lowest share of correct answers first; questions nobody has answered yet go last. */
export const hardestFirst = (questions: readonly ResultQuestion[]) =>
  [...questions].sort(
    (a, b) => (a.correctPercent ?? 101) - (b.correctPercent ?? 101) || a.position - b.position,
  );

/** The question to explain again: the lowest share, if anybody got it wrong at all. */
export function hardestOf(questions: readonly ResultQuestion[]): ResultQuestion | undefined {
  const first = hardestFirst(questions)[0];
  return first && first.correctPercent !== null && first.correctPercent < 100 ? first : undefined;
}

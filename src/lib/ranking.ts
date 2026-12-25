import type { AttemptResult } from '../api/api';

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

import { cleanCode } from './code';

/** Quizzes whose title contains the search, or whose code does (typed with or without the dash). */
export function matchesSearch(quiz: { title: string; accessCode: string | null }, search: string): boolean {
  const words = search.trim().toLowerCase();
  if (!words) return true;
  const code = cleanCode(search);
  return (
    quiz.title.toLowerCase().includes(words) ||
    (code.length >= 3 && (quiz.accessCode?.includes(code) ?? false))
  );
}

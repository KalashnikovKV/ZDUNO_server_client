/**
 * Where to go after sign-in. Only paths inside the panel are followed: "//evil.test" and
 * "https://evil.test" would turn the sign-in page into an open redirect.
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/quizzes';
  return next;
}

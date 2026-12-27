/**
 * Where to go after sign-in. Only paths inside the panel are followed: "//evil.test",
 * "https://evil.test", "/\\evil.test" or "/\t/evil.test" (browsers drop tabs and line breaks and
 * read a backslash as a slash) would turn the sign-in page into an open redirect.
 */
export function safeNext(next: string | null): string {
  const fallback = '/quizzes';
  // eslint-disable-next-line no-control-regex
  if (!next || !next.startsWith('/') || next.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(next)) {
    return fallback;
  }
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

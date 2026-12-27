import type { SerializedError } from '@reduxjs/toolkit';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

/* A failed request, in words and in codes. */

/** What a failed request gives a component. */
export type AnyError = FetchBaseQueryError | SerializedError | undefined;

/** The body of every error response of the API. */
interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: { path: string; message: string }[] };
}

const body = (error: AnyError) =>
  error && 'status' in error ? (error.data as ApiErrorBody | undefined)?.error : undefined;

export const errorStatus = (error: AnyError) =>
  error && 'status' in error && typeof error.status === 'number' ? error.status : undefined;

export const errorCode = (error: AnyError) => body(error)?.code;

/**
 * An owner action refused because the caller is no longer an owner: another owner changed their
 * role after the page opened (the API re-reads the role on every request).
 */
export const notOwnerAnyMore = (error: AnyError) =>
  errorStatus(error) === 403 && errorCode(error) === 'forbidden';

/** Resetting another owner's password, refused by the server (owners set their own). */
export const ownerResetRefused = (error: AnyError) =>
  errorStatus(error) === 403 && errorCode(error) === 'owner_reset_forbidden';

/** Field-level problems from a 400 response: "1.options" → "Mark exactly one correct option". */
export const errorDetails = (error: AnyError) => body(error)?.details ?? [];

export function errorMessage(error: AnyError): string {
  if (!error) return '';
  // The server's own words, for a 429 too: they say how long to wait, a minute or most of an hour.
  const message = body(error)?.message;
  if (message) return message;
  if (errorStatus(error) === 429) return 'Too many tries. Wait a minute and try again.';
  if ('status' in error && error.status === 'FETCH_ERROR') {
    return 'No connection to ZDUNO. Check your internet and try again.';
  }
  return 'Something went wrong. Try again.';
}

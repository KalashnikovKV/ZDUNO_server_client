import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { api, errorMessage, notOwnerAnyMore } from '../api/api';

/**
 * For pages with owner actions. When the server refuses one because the caller is no longer an
 * owner (another owner changed their role meanwhile), the profile and the team are read again, so
 * the page shows what they can do now. The refusal is kept: the control that sent the request may
 * be gone by then, and the page still has to say why.
 */
export function useOwnerRefusal() {
  const dispatch = useDispatch();
  /** The server's words, for the moment before the fresh profile arrives. */
  const [refused, setRefused] = useState<string | null>(null);
  /** True when the error was such a refusal: the page explains it, the control shows nothing. */
  const handle = (error: unknown): boolean => {
    const failure = error as Parameters<typeof notOwnerAnyMore>[0];
    if (!notOwnerAnyMore(failure)) return false;
    setRefused(errorMessage(failure));
    dispatch(api.util.invalidateTags(['Me', 'Team']));
    return true;
  };
  return { refused, handle };
}

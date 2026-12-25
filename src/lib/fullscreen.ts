import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
};

/** Whether the page fills the screen, and a toggle; `supported` is false on iPhone Safari. */
export function useFullscreen() {
  const active = useSyncExternalStore(
    subscribe,
    () => Boolean(document.fullscreenElement),
    () => false,
  );
  const supported =
    typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled;
  const toggle = () => {
    const request = active ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    // Refused (no user gesture, a policy): the page simply stays as it is.
    void request.catch(() => undefined);
  };
  return { active, supported, toggle };
}

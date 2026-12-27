import type { ReactNode } from 'react';

/** What went wrong, read out at once by a screen reader. One line of text or a few with a button. */
export function ErrorNotice({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="alert" className={`notice ${className}`} data-tone="error">
      {children}
    </div>
  );
}

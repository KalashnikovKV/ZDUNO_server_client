import type { ReactNode } from 'react';

interface PageSheetProps {
  title: ReactNode;
  /** One or two lines under the title. */
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** One page of the panel: the title with its actions, and the content straight on the page. */
export function PageSheet({ title, meta, actions, children, className = '' }: PageSheetProps) {
  return (
    <section className={className}>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words">{title}</h1>
          {meta ? <div className="mt-2 max-w-[70ch] text-ink-soft">{meta}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

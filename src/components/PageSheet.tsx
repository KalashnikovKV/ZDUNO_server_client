import type { ReactNode } from 'react';

interface PageSheetProps {
  title: ReactNode;
  /** Shown under the title in form ink. */
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** One page of the panel: a sheet with a ruled header. */
export function PageSheet({ title, meta, actions, children, className = '' }: PageSheetProps) {
  return (
    <section className={`sheet ${className}`}>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
        <div className="min-w-0">
          <h1 className="text-[2rem] sm:text-[2.375rem]">{title}</h1>
          {meta ? <div className="mt-1 text-graphite-soft">{meta}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

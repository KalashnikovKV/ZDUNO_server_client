import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';

interface CenteredSheetProps {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
  busy?: boolean;
  wide?: boolean;
}

/** Sign-in, sign-up, loading and error states: one sheet in the middle of the desk. */
export function CenteredSheet({ title, lead, children, busy, wide }: CenteredSheetProps) {
  return (
    <main className="grid min-h-dvh place-items-center px-3 py-8 sm:px-6">
      <section
        className={`sheet w-full ${wide ? 'max-w-[34rem]' : 'max-w-[29rem]'}`}
        aria-busy={busy || undefined}
      >
        <header className="border-b-2 border-graphite px-6 pb-4 pt-6 sm:px-9">
          <Logo className="text-[2.5rem]" />
          <p className="condensed mt-1 text-lg text-form-strong">Organizer panel</p>
        </header>
        <div className="px-6 pb-9 pt-7 sm:px-9">
          <h1 className="text-[1.75rem]">{title}</h1>
          {lead ? <p className="mt-1.5 text-graphite-soft">{lead}</p> : null}
          {children}
        </div>
      </section>
    </main>
  );
}

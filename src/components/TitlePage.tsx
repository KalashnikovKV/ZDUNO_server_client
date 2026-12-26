import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';

interface TitlePageProps {
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
  busy?: boolean;
}

/** The screens outside the menu (sign-in, sign-up, the first password, loading): one column on yellow. */
export function TitlePage({ title, lead, children, busy }: TitlePageProps) {
  return (
    <main className="entry stage" aria-busy={busy || undefined}>
      <div className="entry-column">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Logo className="text-[1.75rem]" />
          <span className="text-lg">Organizer panel</span>
        </p>
        <h1 className="mt-10">{title}</h1>
        {lead ? <p className="mt-3 text-lg">{lead}</p> : null}
        {children}
      </div>
    </main>
  );
}

import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';

interface TitlePageProps {
  /** Printed form number, e.g. "Z-0". */
  form: string;
  /** What the form is for, e.g. "Organizer sign-in". */
  name: string;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}

/**
 * Sign-in, sign-up and the first password: the title page of an answer form, not a card in the
 * middle of the desk. A printed service line on top, left-aligned fields ruled like boxes on a form.
 */
export function TitlePage({ form, name, title, lead, children }: TitlePageProps) {
  return (
    <main className="title-page">
      <div className="title-page-column">
        <header className="title-page-head">
          <p className="title-page-service">
            Form {form} · {name}
          </p>
          <p className="title-page-service" aria-hidden="true">
            No. <span className="title-page-blank" />
          </p>
        </header>
        <div className="title-page-body">
          <div>
            <Logo className="text-[2.5rem]" />
            <p className="condensed mt-1 text-lg text-form-strong">Organizer panel</p>
          </div>
          <section className="title-page-fields">
            <h1 className="text-[1.75rem]">{title}</h1>
            {lead ? <p className="mt-1.5 text-graphite-soft">{lead}</p> : null}
            {children}
          </section>
        </div>
      </div>
    </main>
  );
}

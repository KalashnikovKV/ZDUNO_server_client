import { useState } from 'react';
import { useUpdateCompanyMutation } from '../api/api';
import { errorMessage, notOwnerAnyMore } from '../api/errors';
import type { Profile } from '../api/types';
import { useFormCheck } from '../lib/formCheck';
import { useOwnerRefusal, type OnRefused } from '../lib/ownerRefusal';
import { themeOf } from '../lib/theme';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Field } from '../ui/Field';
import { KeepSheets } from './KeepSheets';
import { SheetColour } from './SheetColour';

/** Name, colour and how long sheets are kept: owners change them, editors see them. */
export function CompanySettings({ me }: { me: Profile }) {
  const owner = me.user.role === 'owner';
  // A save refused because another owner made this person an editor meanwhile: the forms turn
  // read-only once the profile is read again, and this says why.
  const { refused, handle: onRefused } = useOwnerRefusal();
  return (
    <section className="mt-12" aria-labelledby="company-title">
      <header className="pb-4 pt-6">
        <h2 id="company-title" className="text-heading">
          Company
        </h2>
        <p className="text-ink-soft">
          {owner
            ? 'Participants see this name above every quiz.'
            : 'Only the owner can rename the company, change its colour or how long sheets are kept.'}
        </p>
      </header>
      {refused ? (
        <ErrorNotice className="mt-5">
          {owner ? refused : 'Another owner has made you an editor, so this was not saved.'}
        </ErrorNotice>
      ) : null}
      {owner ? <CompanyName current={me.company.name} onRefused={onRefused} /> : null}
      <SheetColour current={themeOf(me.company)} canChange={owner} onRefused={onRefused} />
      <KeepSheets current={me.company.retentionDays} canChange={owner} onRefused={onRefused} />
    </section>
  );
}

function CompanyName({ current, onRefused }: { current: string; onRefused: OnRefused }) {
  const [rename, { isLoading, error, isSuccess, reset }] = useUpdateCompanyMutation();
  const [name, setName] = useState(current);
  const { problems, check, clear } = useFormCheck();
  return (
    <form
      className="grid max-w-md gap-4 py-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!check(event.currentTarget)) return;
        void rename({ name }).unwrap().catch(onRefused);
      }}
      onChange={clear}
    >
      <Field id="company-name" label="Company name" error={problems['company-name']}>
        <input
          id="company-name"
          className="input"
          value={name}
          maxLength={80}
          required
          onChange={(event) => {
            setName(event.target.value);
            if (isSuccess || error) reset();
          }}
        />
      </Field>
      <button
        type="submit"
        className="btn btn-primary justify-self-start"
        disabled={isLoading || name.trim() === current}
      >
        Save name
      </button>
      {isSuccess ? (
        <p role="status" className="text-small text-ink">
          Saved.
        </p>
      ) : null}
      {error && !notOwnerAnyMore(error) ? (
        <p role="alert" className="text-small text-wrong">
          {errorMessage(error)}
        </p>
      ) : null}
    </form>
  );
}

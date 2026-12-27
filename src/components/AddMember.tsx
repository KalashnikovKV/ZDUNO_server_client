import { useState } from 'react';
import { useAddMemberMutation } from '../api/api';
import { errorDetails, errorMessage, notOwnerAnyMore } from '../api/errors';
import type { Role } from '../api/types';
import { useFormCheck } from '../lib/formCheck';
import type { OnRefused } from '../lib/ownerRefusal';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Field } from '../ui/Field';
import type { Handout } from './MemberDialog';

/** Creates the account at once; the owner passes the temporary password on, ZDUNO sends no email. */
export function AddMember({
  onAdded,
  onRefused,
}: {
  onAdded: (handout: Handout) => void;
  onRefused: OnRefused;
}) {
  const [add, { isLoading, error, reset }] = useAddMemberMutation();
  const [form, setForm] = useState({ name: '', email: '', role: 'editor' as Role });
  const { problems, check, clear } = useFormCheck();
  const fieldError = (path: string) =>
    problems[`member-${path}`] ?? errorDetails(error).find((d) => d.path === path)?.message;

  return (
    <section className="mt-12" aria-labelledby="add-title">
      <header className="pb-4 pt-6">
        <h2 id="add-title" className="text-heading">
          Add a teammate
        </h2>
        <p className="text-ink-soft">
          ZDUNO does not send email: you hand over a temporary password yourself.
        </p>
      </header>
      <form
        className="grid gap-4 py-6 md:grid-cols-[1fr_1fr_9rem_auto] md:items-start"
        noValidate
        onChange={(event) => {
          clear(event);
          if (error) reset();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!check(event.currentTarget)) return;
          void add(form)
            .unwrap()
            .then((result) => {
              onAdded({
                name: result.user.name,
                email: result.user.email,
                password: result.temporaryPassword,
              });
              setForm({ name: '', email: '', role: 'editor' });
            })
            .catch(onRefused);
        }}
      >
        <Field id="member-name" label="Name" error={fieldError('name')}>
          <input
            id="member-name"
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={80}
            required
          />
        </Field>
        <Field id="member-email" label="Work email" error={fieldError('email')}>
          <input
            id="member-email"
            type="email"
            className="input"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </Field>
        <Field id="member-role" label="Role">
          <select
            id="member-role"
            className="input"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
          >
            <option value="editor">Editor</option>
            <option value="owner">Owner</option>
          </select>
        </Field>
        <button type="submit" className="btn btn-primary md:mt-[1.6rem]" disabled={isLoading}>
          Add teammate
        </button>
        {error && !errorDetails(error).length && !notOwnerAnyMore(error) ? (
          <ErrorNotice className="md:col-span-4">{errorMessage(error)}</ErrorNotice>
        ) : null}
      </form>
    </section>
  );
}

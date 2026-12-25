import { useState } from 'react';
import { Loading } from '../ui/Loading';
import {
  errorDetails,
  errorMessage,
  notOwnerAnyMore,
  ownerResetRefused,
  useAddMemberMutation,
  useMeQuery,
  useRemoveMemberMutation,
  useResetPasswordMutation,
  useTeamQuery,
  useUpdateMemberMutation,
  type Member,
  type Role,
} from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { useFormCheck } from '../lib/formCheck';
import { useOwnerRefusal } from '../lib/ownerRefusal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { Field } from '../ui/Field';
import { useDocumentTitle } from '../lib/title';

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', editor: 'Editor' };

export function TeamPage() {
  useDocumentTitle('Team · ZDUNO');
  const { data: me } = useMeQuery();
  const { data: team, error, isLoading } = useTeamQuery();
  const owner = me?.user.role === 'owner';
  const [handout, setHandout] = useState<{ name: string; email: string; password: string } | null>(null);
  const [toRemove, setToRemove] = useState<Member | null>(null);
  // Whose password was reset last, for the message when the server refuses it.
  const [resetFor, setResetFor] = useState<Member | null>(null);
  const [update, updating] = useUpdateMemberMutation();
  const [reset, resetting] = useResetPasswordMutation();
  const [remove, removing] = useRemoveMemberMutation();
  // An owner action refused because another owner made this person an editor meanwhile: the
  // page is read again (the owner controls go away) and says why.
  const { refused, handle: onRefused } = useOwnerRefusal();
  const rowError = [updating.error, resetting.error].find((e) => e && !notOwnerAnyMore(e));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageSheet
        title="Team"
        meta={
          owner
            ? 'Owners manage the team and delete quizzes with results. Editors build and run quizzes.'
            : 'Only an owner can change the team.'
        }
      >
        {handout ? (
          <div className="notice mx-5 mt-5 sm:mx-8" role="status">
            <p>
              Give {handout.name} this one-time password. They sign in with {handout.email} and choose their
              own.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <code className="condensed rounded-[4px] border border-form-line bg-sheet px-3 py-1.5 text-xl font-semibold tracking-wide">
                {handout.password}
              </code>
              <CopyButton text={handout.password} label="Copy password" />
              <button type="button" className="btn btn-quiet" onClick={() => setHandout(null)}>
                Done
              </button>
            </div>
          </div>
        ) : null}
        {refused ? (
          <p role="alert" className="notice mx-5 mt-5 sm:mx-8" data-tone="error">
            {owner
              ? refused
              : 'Another owner has made you an editor, so this was not done. Owners add teammates, reset passwords and change roles.'}
          </p>
        ) : rowError ? (
          <p role="alert" className="notice mx-5 mt-5 sm:mx-8" data-tone="error">
            {ownerResetRefused(rowError)
              ? // Someone made them an owner after this page opened; the list is read again.
                `${resetFor?.name ?? 'This teammate'} is an owner now, and owners change their own password in Account. Make them an editor first if you must reset it.`
              : errorMessage(rowError)}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="notice m-5 sm:m-8" data-tone="error">
            {errorMessage(error)}
          </p>
        ) : isLoading || !team ? (
          <Loading />
        ) : (
          <ul className="band-rows mt-4">
            {team.map((member) => {
              const self = member.id === me?.user.id;
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-form-line/60 px-5 py-3.5 sm:px-8"
                >
                  <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                    <p className="font-medium">
                      {member.name}
                      {self ? <span className="text-graphite-soft"> (you)</span> : null}
                    </p>
                    <p className="text-sm break-all text-graphite-soft sm:truncate sm:break-normal">
                      {member.email}
                      {member.mustChangePassword ? ', has not set a password yet' : ''}
                    </p>
                    {owner && !self && member.role === 'owner' ? (
                      <p className="text-sm text-graphite-soft">
                        Owners change their own password in Account. To reset it, make them an editor first.
                      </p>
                    ) : null}
                  </div>
                  {owner && !self ? (
                    <>
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        Role of {member.name}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        className="input w-auto py-1.5"
                        value={member.role}
                        onChange={(event) =>
                          void update({ id: member.id, role: event.target.value as Role })
                            .unwrap()
                            .catch(onRefused)
                        }
                      >
                        <option value="editor">Editor</option>
                        <option value="owner">Owner</option>
                      </select>
                      {/* The server refuses it for an owner: they change their own password. */}
                      {member.role === 'owner' ? null : (
                        <button
                          type="button"
                          className="btn btn-quiet"
                          onClick={() => {
                            setResetFor(member);
                            void reset(member.id)
                              .unwrap()
                              .then((r) =>
                                setHandout({
                                  name: member.name,
                                  email: member.email,
                                  password: r.temporaryPassword,
                                }),
                              )
                              .catch(onRefused);
                          }}
                        >
                          Reset password
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-quiet row-action"
                        onClick={() => setToRemove(member)}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <span className="condensed font-semibold text-form-strong">
                      {ROLE_LABEL[member.role]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PageSheet>

      {owner ? <AddMember onAdded={setHandout} onRefused={onRefused} /> : null}

      <ConfirmDialog
        open={toRemove !== null}
        title={`Remove ${toRemove?.name ?? ''}?`}
        confirmLabel="Remove from team"
        tone="danger"
        busy={removing.isLoading}
        error={removing.error && !notOwnerAnyMore(removing.error) ? errorMessage(removing.error) : undefined}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          if (!toRemove) return;
          void remove(toRemove.id)
            .unwrap()
            .then(() => setToRemove(null))
            .catch((error: unknown) => {
              if (onRefused(error)) setToRemove(null);
            });
        }}
      >
        They are signed out at once. Quizzes they made stay with the company.
      </ConfirmDialog>
    </div>
  );
}

function AddMember({
  onAdded,
  onRefused,
}: {
  onAdded: (handout: { name: string; email: string; password: string }) => void;
  /** True when the server refused because the caller is no longer an owner; the page explains it. */
  onRefused: (error: unknown) => boolean;
}) {
  const [add, { isLoading, error, reset }] = useAddMemberMutation();
  const [form, setForm] = useState({ name: '', email: '', role: 'editor' as Role });
  const { problems, check, clear } = useFormCheck();
  const fieldError = (path: string) =>
    problems[`member-${path}`] ?? errorDetails(error).find((d) => d.path === path)?.message;

  return (
    <section className="sheet" aria-labelledby="add-title">
      <header className="border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
        <h2 id="add-title" className="text-[1.75rem]">
          Add a teammate
        </h2>
        <p className="text-graphite-soft">
          ZDUNO does not send email: you hand over a one-time password yourself.
        </p>
      </header>
      <form
        className="grid gap-4 px-5 py-6 sm:px-8 md:grid-cols-[1fr_1fr_9rem_auto] md:items-start"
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
          <p role="alert" className="notice md:col-span-4" data-tone="error">
            {errorMessage(error)}
          </p>
        ) : null}
      </form>
    </section>
  );
}

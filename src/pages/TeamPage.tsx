import { useState } from 'react';
import { useMeQuery, useTeamQuery } from '../api/api';
import { errorMessage } from '../api/errors';
import type { Role } from '../api/types';
import { AddMember } from '../components/AddMember';
import { MemberDialog, type Handout, type MemberQuestion } from '../components/MemberDialog';
import { PageSheet } from '../components/PageSheet';
import { useOwnerRefusal } from '../lib/ownerRefusal';
import { useDocumentTitle } from '../lib/title';
import { CopyButton } from '../ui/CopyButton';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Loading } from '../ui/Loading';

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', editor: 'Editor' };

export function TeamPage() {
  useDocumentTitle('Team · ZDUNO');
  const { data: me } = useMeQuery();
  const { data: team, error, isLoading } = useTeamQuery();
  const owner = me?.user.role === 'owner';
  const [handout, setHandout] = useState<Handout | null>(null);
  const [question, setQuestion] = useState<MemberQuestion | null>(null);
  // An owner action refused because another owner made this person an editor meanwhile: the
  // page is read again (the owner controls go away) and says why.
  const { refused, handle: onRefused } = useOwnerRefusal();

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
          <div className="notice mt-5" role="status">
            <p>
              Give {handout.name} this temporary password. They sign in with {handout.email} within 7 days and
              choose their own.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <code className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xl font-semibold tracking-wide">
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
          <ErrorNotice className="mt-5">
            {owner
              ? refused
              : 'Another owner has made you an editor, so this was not done. Owners add teammates, reset passwords and change roles.'}
          </ErrorNotice>
        ) : null}

        {error ? (
          <ErrorNotice className="mt-5">{errorMessage(error)}</ErrorNotice>
        ) : isLoading || !team ? (
          <Loading />
        ) : (
          <ul className="mt-4">
            {team.map((member) => {
              const self = member.id === me?.user.id;
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-3.5"
                >
                  <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                    <p className="font-medium">
                      {member.name}
                      {self ? <span className="text-ink-soft"> (you)</span> : null}
                    </p>
                    <p className="text-small break-all text-ink-soft sm:truncate sm:break-normal">
                      {member.email}
                      {member.mustChangePassword ? ', has not set a password yet' : ''}
                    </p>
                    {owner && !self && member.role === 'owner' ? (
                      <p className="text-small text-ink-soft">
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
                        // Shows the current role until the dialog is confirmed.
                        onChange={() => setQuestion({ action: 'role', member })}
                      >
                        <option value="editor">Editor</option>
                        <option value="owner">Owner</option>
                      </select>
                      {/* The server refuses it for an owner: they change their own password. */}
                      {member.role === 'owner' ? null : (
                        <button
                          type="button"
                          className="btn btn-quiet max-sm:px-0!"
                          onClick={() => setQuestion({ action: 'reset', member })}
                        >
                          Reset password
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-quiet max-sm:px-0!"
                        onClick={() => setQuestion({ action: 'remove', member })}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <span className="font-semibold text-ink">{ROLE_LABEL[member.role]}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PageSheet>

      {owner ? <AddMember onAdded={setHandout} onRefused={onRefused} /> : null}

      <MemberDialog
        question={question}
        onClose={() => setQuestion(null)}
        onHandout={setHandout}
        onRefused={onRefused}
      />
    </div>
  );
}

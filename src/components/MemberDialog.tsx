import { useRemoveMemberMutation, useResetPasswordMutation, useUpdateMemberMutation } from '../api/api';
import { errorMessage, notOwnerAnyMore, ownerResetRefused, type AnyError } from '../api/errors';
import type { Member } from '../api/types';
import type { OnRefused } from '../lib/ownerRefusal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/** A temporary password for the owner to pass on; shown once, the server keeps only its hash. */
export interface Handout {
  name: string;
  email: string;
  password: string;
}

/** What an owner is about to do to a teammate. */
export interface MemberQuestion {
  action: 'reset' | 'role' | 'remove';
  member: Member;
}

interface Wording {
  title: string;
  confirmLabel: string;
  tone: 'primary' | 'danger';
  text: string;
}

function wording({ action, member }: MemberQuestion): Wording {
  if (action === 'reset') {
    return {
      title: `Reset ${member.name}’s password?`,
      confirmLabel: 'Reset password',
      tone: 'primary',
      text: 'Their password stops working and they are signed out everywhere at once. You get a temporary password to pass on; it works for 7 days.',
    };
  }
  if (action === 'remove') {
    return {
      title: `Remove ${member.name}?`,
      confirmLabel: 'Remove from team',
      tone: 'danger',
      text: 'They are signed out at once. Quizzes they made stay with the company.',
    };
  }
  return member.role === 'owner'
    ? {
        title: `Make ${member.name} an editor?`,
        confirmLabel: 'Make editor',
        tone: 'primary',
        text: 'Editors build and run quizzes. They can no longer manage the team or the company settings, see the activity log or delete quizzes with results.',
      }
    : {
        title: `Make ${member.name} an owner?`,
        confirmLabel: 'Make owner',
        tone: 'primary',
        text: 'Owners manage the team and the company settings, see the activity log and delete quizzes with results. They can also make you an editor or remove you.',
      };
}

/**
 * Asks before a teammate loses something at once (their password and sessions, their rights, their
 * account) or gets power over the company. One dialog for the three, so each says in the same
 * place what will happen.
 */
export function MemberDialog({
  question,
  onClose,
  onHandout,
  onRefused,
}: {
  /** Null: closed. The dialog stays mounted, or focus would not go back to the button. */
  question: MemberQuestion | null;
  onClose: () => void;
  onHandout: (handout: Handout) => void;
  onRefused: OnRefused;
}) {
  const [update, updating] = useUpdateMemberMutation();
  const [resetPassword, resetting] = useResetPasswordMutation();
  const [remove, removing] = useRemoveMemberMutation();
  const request = { reset: resetting, role: updating, remove: removing }[question?.action ?? 'remove'];
  const words = question ? wording(question) : null;

  const close = () => {
    // The next question must not open with the error of this one.
    request.reset();
    onClose();
  };

  async function run({ action, member }: MemberQuestion) {
    try {
      if (action === 'reset') {
        const { temporaryPassword } = await resetPassword(member.id).unwrap();
        onHandout({ name: member.name, email: member.email, password: temporaryPassword });
      } else if (action === 'role') {
        await update({ id: member.id, role: member.role === 'owner' ? 'editor' : 'owner' }).unwrap();
      } else {
        await remove(member.id).unwrap();
      }
      close();
    } catch (error) {
      // No longer an owner: the page says so. Anything else is explained in the dialog.
      if (onRefused(error)) close();
    }
  }

  return (
    <ConfirmDialog
      open={question !== null}
      title={words?.title ?? ''}
      confirmLabel={words?.confirmLabel ?? ''}
      tone={words?.tone}
      busy={request.isLoading}
      error={question ? problemOf(request.error, question.member.name) : undefined}
      onCancel={close}
      onConfirm={() => {
        if (question) void run(question);
      }}
    >
      {words?.text}
    </ConfirmDialog>
  );
}

function problemOf(error: AnyError, name: string): string | undefined {
  if (!error || notOwnerAnyMore(error)) return undefined;
  // Someone made them an owner after this page opened; the list is read again.
  if (ownerResetRefused(error)) {
    return `${name} is an owner now, and owners change their own password in Account. Make them an editor first if you must reset it.`;
  }
  return errorMessage(error);
}

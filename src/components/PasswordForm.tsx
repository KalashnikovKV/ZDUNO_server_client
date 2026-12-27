import { useState } from 'react';
import { useChangePasswordMutation } from '../api/api';
import { errorDetails, errorMessage } from '../api/errors';
import { useFormCheck } from '../lib/formCheck';
import { Field } from '../ui/Field';
import { PasswordInput } from '../ui/PasswordInput';
import { ErrorNotice } from '../ui/ErrorNotice';

interface PasswordFormProps {
  currentLabel: string;
  submitLabel: string;
  onDone?: () => void;
}

/** Current password, new password twice. Other devices are signed out by the server. */
export function PasswordForm({ currentLabel, submitLabel, onDone }: PasswordFormProps) {
  const [change, { isLoading, error, isSuccess, reset }] = useChangePasswordMutation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const { problems, check, clear } = useFormCheck();
  const detail = errorDetails(error).find((d) => d.path === 'newPassword')?.message;

  return (
    <form
      className="grid max-w-md gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!check(event.currentTarget)) return;
        if (next !== repeat) {
          setMismatch(true);
          return;
        }
        void change({ currentPassword: current, newPassword: next })
          .unwrap()
          .then(() => {
            setCurrent('');
            setNext('');
            setRepeat('');
            onDone?.();
          })
          .catch(() => undefined);
      }}
      onChange={(event) => {
        clear(event);
        setMismatch(false);
        if (isSuccess || error) reset();
      }}
    >
      <Field id="current-password" label={currentLabel} error={problems['current-password']}>
        <PasswordInput
          id="current-password"
          what="current password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          required
        />
      </Field>
      <Field
        id="new-password"
        label="New password"
        error={problems['new-password'] ?? detail}
        hint="At least 10 characters. Signs you out on other devices."
      >
        <PasswordInput
          id="new-password"
          what="new password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          minLength={10}
          autoComplete="new-password"
          required
        />
      </Field>
      <Field
        id="repeat-password"
        label="New password again"
        error={problems['repeat-password'] ?? (mismatch ? 'The two new passwords differ.' : null)}
      >
        <PasswordInput
          id="repeat-password"
          what="new password again"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          autoComplete="new-password"
          required
        />
      </Field>
      {error && !detail ? <ErrorNotice>{errorMessage(error)}</ErrorNotice> : null}
      {isSuccess ? (
        <p role="status" className="notice">
          Password changed.
        </p>
      ) : null}
      <div>
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

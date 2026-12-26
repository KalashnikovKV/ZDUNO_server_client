import { useState, type InputHTMLAttributes } from 'react';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> {
  id: string;
  /** What the switch names, e.g. "new password": "Show new password". */
  what?: string;
}

/** A password field with a Show/Hide switch: a long passphrase is easier to type when it is visible. */
export function PasswordInput({ id, what = 'password', ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className="input pr-[4.5rem]"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...props}
      />
      <button
        type="button"
        className="btn btn-quiet absolute inset-y-0 right-0 min-h-0 px-3 text-small"
        aria-controls={id}
        aria-pressed={visible}
        aria-label={`${visible ? 'Hide' : 'Show'} ${what}`}
        onClick={() => setVisible((shown) => !shown)}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}

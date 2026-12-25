import { useId, useState } from 'react';
import {
  errorMessage,
  useMeQuery,
  useSessionsQuery,
  useSignOutOthersMutation,
  useUpdateCompanyMutation,
  type Profile,
  type Theme,
} from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { PasswordForm } from '../components/PasswordForm';
import { useFormCheck } from '../lib/formCheck';
import { plural } from '../lib/format';
import { chooseMode, MODES, storedMode, type Mode } from '../lib/mode';
import { THEMES, themeOf, usePreviewTheme } from '../lib/theme';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { Field } from '../ui/Field';
import { useDocumentTitle } from '../lib/title';

export function AccountPage() {
  useDocumentTitle('Account · ZDUNO');
  const { data: me } = useMeQuery();
  if (!me) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageSheet
        title="Account"
        meta={`${me.user.name}, ${me.user.email}, ${me.user.role === 'owner' ? 'owner' : 'editor'} at ${me.company.name}`}
      >
        <section aria-labelledby="password-title" className="px-5 py-7 sm:px-8">
          <h2 id="password-title" className="mb-4 text-2xl">
            Password
          </h2>
          <PasswordForm currentLabel="Current password" submitLabel="Change password" />
        </section>
        <OtherDevices />
        <Appearance />
      </PageSheet>
      <CompanySheet me={me} />
    </div>
  );
}

/** Light or dark for this device only; System follows the device setting. */
function Appearance() {
  const [mode, setMode] = useState<Mode>(storedMode);
  return (
    <section aria-labelledby="appearance-title" className="border-t border-form-line px-5 py-7 sm:px-8">
      <h2 id="appearance-title" className="mb-2 text-2xl">
        Appearance
      </h2>
      <p id="appearance-hint" className="mb-3 max-w-prose text-graphite-soft">
        Only on this device. System follows the light or dark setting of the device.
      </p>
      <ChoiceBubbles
        legend="Appearance"
        hideLegend
        value={mode}
        options={MODES}
        onChange={(next) => {
          setMode(next);
          chooseMode(next);
        }}
      />
    </section>
  );
}

function CompanySheet({ me }: { me: Profile }) {
  const owner = me.user.role === 'owner';
  return (
    <section className="sheet" aria-labelledby="company-title">
      <header className="border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
        <h2 id="company-title" className="text-[1.75rem]">
          Company
        </h2>
        <p className="text-graphite-soft">
          {owner
            ? 'Participants see this name above every quiz.'
            : 'Only the owner can rename the company or change its colour.'}
        </p>
      </header>
      {owner ? <CompanyName current={me.company.name} /> : null}
      <SheetColour current={themeOf(me.company)} canChange={owner} />
    </section>
  );
}

/** Where else this person is signed in, and a way to end those sessions (a lost laptop, a shared PC). */
function OtherDevices() {
  const { data, error } = useSessionsQuery();
  const [signOut, { data: done, isLoading, error: signOutError, reset }] = useSignOutOthersMutation();
  const others = data?.otherDevices;
  return (
    <section aria-labelledby="devices-title" className="border-t border-form-line px-5 py-7 sm:px-8">
      <h2 id="devices-title" className="mb-2 text-2xl">
        Other devices
      </h2>
      {error ? (
        <p role="alert" className="notice" data-tone="error">
          {errorMessage(error)}
        </p>
      ) : others === undefined ? (
        <p className="text-graphite-soft">Checking…</p>
      ) : others === 0 ? (
        <p className="text-graphite-soft">You are signed in only on this device.</p>
      ) : (
        <>
          <p className="max-w-prose">
            You are also signed in on {plural(others, 'other device')}. If one of them is not yours any more,
            a shared computer or a lost phone, sign them out. This device stays signed in.
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4"
            disabled={isLoading}
            onClick={() => {
              reset();
              void signOut();
            }}
          >
            Sign out other devices
          </button>
        </>
      )}
      {done && done.signedOut > 0 ? (
        <p role="status" className="mt-3 text-sm text-form-strong">
          Signed out on {plural(done.signedOut, 'device')}.
        </p>
      ) : null}
      {signOutError ? (
        <p role="alert" className="mt-3 text-sm text-pen">
          {errorMessage(signOutError)}
        </p>
      ) : null}
    </section>
  );
}

function CompanyName({ current }: { current: string }) {
  const [rename, { isLoading, error, isSuccess, reset }] = useUpdateCompanyMutation();
  const [name, setName] = useState(current);
  const { problems, check, clear } = useFormCheck();
  return (
    <form
      className="grid max-w-md gap-4 px-5 py-6 sm:px-8"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!check(event.currentTarget)) return;
        void rename({ name });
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
        <p role="status" className="text-sm text-form-strong">
          Saved.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-pen">
          {errorMessage(error)}
        </p>
      ) : null}
    </form>
  );
}

/**
 * The ink of the company's sheets. Picking one shows it at once on this page; Save makes it the
 * company's, for the team and for participants. Editors see it but cannot change it (the server
 * refuses them anyway).
 */
function SheetColour({ current, canChange }: { current: Theme; canChange: boolean }) {
  const [update, { isLoading, error, isSuccess, reset }] = useUpdateCompanyMutation();
  const [picked, setPicked] = useState(current);
  const name = useId();
  usePreviewTheme(canChange ? picked : null);
  return (
    <form
      className="border-t border-form-line px-5 py-6 sm:px-8"
      onSubmit={(event) => {
        event.preventDefault();
        void update({ theme: picked });
      }}
    >
      <fieldset role="radiogroup" aria-describedby="sheet-colour-hint" disabled={!canChange}>
        <legend className="text-2xl font-[650] [font-stretch:82%]">Sheet colour</legend>
        <p id="sheet-colour-hint" className="text-graphite-soft">
          Participants see their sheets in this colour too.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          {THEMES.map((theme) => (
            <label
              key={theme.value}
              className="flex cursor-pointer items-center gap-2 py-1 pr-1.5 has-disabled:cursor-default pointer-coarse:min-h-11"
            >
              <input
                type="radio"
                name={name}
                value={theme.value}
                checked={picked === theme.value}
                onChange={() => {
                  setPicked(theme.value);
                  if (isSuccess || error) reset();
                }}
                className="peer sr-only"
              />
              {/* The swatch carries its own data-theme, so bg-form is that ink. Green is the
                  default and has no block of its own: under another ink on <html> it would
                  inherit that one, hence the fixed value (the same as --color-form). */}
              <span
                data-theme={theme.value}
                aria-hidden="true"
                className={`size-6 shrink-0 rounded-full border border-graphite/30 outline-2 outline-offset-2 outline-transparent peer-checked:outline-graphite ${
                  theme.value === 'form' ? 'bg-[#2f7d55]' : 'bg-form'
                }`}
              />
              <span
                className={`rounded-[4px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-form ${
                  picked === theme.value ? 'font-medium' : 'text-graphite-soft'
                }`}
              >
                {theme.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {canChange ? (
        <button type="submit" className="btn btn-primary mt-5" disabled={isLoading || picked === current}>
          Save colour
        </button>
      ) : null}
      {isSuccess ? (
        <p role="status" className="mt-3 text-sm text-form-strong">
          Saved. New sheets and the panel use this colour.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-pen">
          {errorMessage(error)}
        </p>
      ) : null}
    </form>
  );
}

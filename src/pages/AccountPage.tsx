import { useId, useState } from 'react';
import {
  errorDetails,
  errorMessage,
  notOwnerAnyMore,
  RETENTION_DAYS,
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
import { daysInWords, plural } from '../lib/format';
import { chooseMode, MODES, storedMode, type Mode } from '../lib/mode';
import { useOwnerRefusal } from '../lib/ownerRefusal';
import { THEMES, themeOf, usePreviewTheme } from '../lib/theme';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { ConfirmDialog } from '../ui/ConfirmDialog';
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
  // A save refused because another owner made this person an editor meanwhile: the forms turn
  // read-only once the profile is read again, and this says why.
  const { refused, handle: onRefused } = useOwnerRefusal();
  return (
    <section className="sheet" aria-labelledby="company-title">
      <header className="border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
        <h2 id="company-title" className="text-[1.75rem]">
          Company
        </h2>
        <p className="text-graphite-soft">
          {owner
            ? 'Participants see this name above every quiz.'
            : 'Only the owner can rename the company, change its colour or how long sheets are kept.'}
        </p>
      </header>
      {refused ? (
        <p role="alert" className="notice mx-5 mt-5 sm:mx-8" data-tone="error">
          {owner ? refused : 'Another owner has made you an editor, so this was not saved.'}
        </p>
      ) : null}
      {owner ? <CompanyName current={me.company.name} onRefused={onRefused} /> : null}
      <SheetColour current={themeOf(me.company)} canChange={owner} onRefused={onRefused} />
      <KeepSheets current={me.company.retentionDays} canChange={owner} onRefused={onRefused} />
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

/** Explains a refused save on the page: true when the error was "you are no longer an owner". */
type OnRefused = (error: unknown) => boolean;

function CompanyName({ current, onRefused }: { current: string; onRefused: OnRefused }) {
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
        <p role="status" className="text-sm text-form-strong">
          Saved.
        </p>
      ) : null}
      {error && !notOwnerAnyMore(error) ? (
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
function SheetColour({
  current,
  canChange,
  onRefused,
}: {
  current: Theme;
  canChange: boolean;
  onRefused: OnRefused;
}) {
  const [update, { isLoading, error, isSuccess, reset }] = useUpdateCompanyMutation();
  const [picked, setPicked] = useState(current);
  const name = useId();
  usePreviewTheme(canChange ? picked : null);
  return (
    <form
      className="border-t border-form-line px-5 py-6 sm:px-8"
      onSubmit={(event) => {
        event.preventDefault();
        void update({ theme: picked }).unwrap().catch(onRefused);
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
              {/* The proof carries its own data-theme, so it prints in that ink (see shell.css; green
                  too: zduno.css has a [data-theme='form'] block for use inside another ink). */}
              <span data-theme={theme.value} aria-hidden="true" className="proof" />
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
      {error && !notOwnerAnyMore(error) ? (
        <p role="alert" className="mt-3 text-sm text-pen">
          {errorMessage(error)}
        </p>
      ) : null}
    </form>
  );
}

/**
 * How long answer sheets are kept (GDPR storage limitation). What the API does with the number:
 * every 6 hours (and when it starts) it deletes the sheets, with their answers, of every quiz that
 * was closed longer ago than this many days; the quiz itself stays. Live quizzes are not touched.
 * The period applies to quizzes closed before a change too, so shortening it is confirmed first.
 */
function KeepSheets({
  current,
  canChange,
  onRefused,
}: {
  current: number;
  canChange: boolean;
  onRefused: OnRefused;
}) {
  const [update, { data: saved, isLoading, error, isSuccess, reset }] = useUpdateCompanyMutation();
  const [days, setDays] = useState(String(current));
  const [confirming, setConfirming] = useState(false);
  const { problems, check, clear } = useFormCheck();
  const wanted = Number(days);
  const valid = Number.isInteger(wanted) && wanted >= RETENTION_DAYS.min && wanted <= RETENTION_DAYS.max;
  // The form checks the range first; a refusal from the server is put in the same words.
  const serverProblem = errorDetails(error).some((detail) => detail.path === 'retentionDays')
    ? `Enter a whole number from ${RETENTION_DAYS.min} to ${RETENTION_DAYS.max}.`
    : undefined;
  const otherError = error && !serverProblem && !notOwnerAnyMore(error) ? errorMessage(error) : undefined;

  const save = () =>
    void update({ retentionDays: wanted })
      .unwrap()
      .then(() => setConfirming(false))
      .catch((failure: unknown) => {
        if (onRefused(failure)) setConfirming(false);
      });

  return (
    <section aria-labelledby="keep-sheets-title" className="border-t border-form-line px-5 py-6 sm:px-8">
      <h3 id="keep-sheets-title" className="text-2xl">
        Answer sheets
      </h3>
      <div className="mt-1 grid max-w-prose gap-2 text-graphite-soft">
        <p>
          Once a quiz has been closed for the period below, ZDUNO deletes its answer sheets: participants’
          names, their answers, scores and times. The quiz itself, with its questions and key, stays. Sheets
          of a live quiz are kept while it is live; a quiz closes by itself after a year.
        </p>
        <p>
          The clean-up runs every 6 hours.
          {canChange
            ? ' The period counts for quizzes closed earlier too, so a shorter one deletes their older sheets at the next clean-up.'
            : ''}{' '}
          Deleted sheets cannot be brought back: download the CSV first if you need the results for longer.
        </p>
      </div>
      {canChange ? (
        <form
          className="mt-4 grid max-w-md gap-4"
          noValidate
          onChange={(event) => {
            clear(event);
            if (isSuccess || error) reset();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!check(event.currentTarget)) return;
            // Shorter means sheets may go at the next clean-up: ask first, like any deletion.
            if (wanted < current) setConfirming(true);
            else save();
          }}
        >
          <Field
            id="retention-days"
            label="Keep sheets for, in days"
            hint={`From ${RETENTION_DAYS.min} days to 10 years (${RETENTION_DAYS.max} days).${
              valid ? ` ${plural(wanted, 'day')} is ${daysInWords(wanted)}.` : ''
            }`}
            error={problems['retention-days'] ?? serverProblem}
          >
            <input
              id="retention-days"
              type="number"
              inputMode="numeric"
              min={RETENTION_DAYS.min}
              max={RETENTION_DAYS.max}
              className="input tabular w-36"
              value={days}
              required
              onChange={(event) => setDays(event.target.value)}
            />
          </Field>
          <button
            type="submit"
            className="btn btn-primary justify-self-start"
            disabled={isLoading || (valid && wanted === current)}
          >
            Save period
          </button>
          {saved ? (
            <p role="status" className="text-sm text-form-strong">
              Saved. Sheets are kept for {plural(saved.retentionDays, 'day')} after a quiz closes.
            </p>
          ) : null}
          {otherError && !confirming ? (
            <p role="alert" className="text-sm text-pen">
              {otherError}
            </p>
          ) : null}
        </form>
      ) : (
        <dl className="mt-4">
          <dt className="label">Kept for</dt>
          <dd className="condensed tabular text-[1.75rem] font-semibold leading-tight">
            {plural(current, 'day')}
          </dd>
          <dd className="text-sm text-graphite-soft">
            After a quiz closes, that is {daysInWords(current)}. Only the owner can change this.
          </dd>
        </dl>
      )}
      <ConfirmDialog
        open={confirming}
        title={`Keep sheets for ${plural(wanted, 'day')} instead of ${current}?`}
        confirmLabel="Shorten the period"
        tone="danger"
        busy={isLoading}
        error={otherError}
        onCancel={() => {
          reset();
          setConfirming(false);
        }}
        onConfirm={save}
      >
        Sheets of quizzes closed more than {plural(wanted, 'day')} ago are deleted at the next clean-up,
        within 6 hours. This cannot be undone.
      </ConfirmDialog>
    </section>
  );
}

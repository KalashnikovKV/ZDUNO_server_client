import { useState } from 'react';
import { useUpdateCompanyMutation } from '../api/api';
import { errorDetails, errorMessage, notOwnerAnyMore } from '../api/errors';
import { RETENTION_DAYS } from '../api/types';
import { useFormCheck } from '../lib/formCheck';
import { daysInWords, plural } from '../lib/format';
import type { OnRefused } from '../lib/ownerRefusal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Field } from '../ui/Field';

/**
 * How long answer sheets are kept (GDPR storage limitation). What the API does with the number:
 * every 6 hours (and when it starts) it deletes the sheets, with their answers, of every quiz that
 * was closed longer ago than this many days; the quiz itself stays. Live quizzes are not touched.
 * The period applies to quizzes closed before a change too, so shortening it is confirmed first.
 */
export function KeepSheets({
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
    <section aria-labelledby="keep-sheets-title" className="border-t border-line py-6">
      <h3 id="keep-sheets-title" className="text-heading">
        Answer sheets
      </h3>
      <div className="mt-1 grid max-w-prose gap-2 text-ink-soft">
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
            <p role="status" className="text-small text-ink">
              Saved. Sheets are kept for {plural(saved.retentionDays, 'day')} after a quiz closes.
            </p>
          ) : null}
          {otherError && !confirming ? (
            <p role="alert" className="text-small text-wrong">
              {otherError}
            </p>
          ) : null}
        </form>
      ) : (
        <dl className="mt-4">
          <dt className="label">Kept for</dt>
          <dd className="tabular text-[1.75rem] font-semibold leading-tight">{plural(current, 'day')}</dd>
          <dd className="text-small text-ink-soft">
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

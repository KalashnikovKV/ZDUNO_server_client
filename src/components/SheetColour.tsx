import { useId, useState } from 'react';
import { useUpdateCompanyMutation } from '../api/api';
import { errorMessage, notOwnerAnyMore } from '../api/errors';
import type { Theme } from '../api/types';
import type { OnRefused } from '../lib/ownerRefusal';
import { THEMES, usePreviewTheme } from '../lib/theme';

/**
 * The ink of the company's sheets. Picking one shows it at once on this page; Save makes it the
 * company's, for the team and for participants. Editors see it but cannot change it (the server
 * refuses them anyway).
 */
export function SheetColour({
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
      className="border-t border-line py-6"
      onSubmit={(event) => {
        event.preventDefault();
        void update({ theme: picked }).unwrap().catch(onRefused);
      }}
    >
      <fieldset role="radiogroup" aria-describedby="sheet-colour-hint" disabled={!canChange}>
        <legend className="text-heading font-semibold">Company colour</legend>
        <p id="sheet-colour-hint" className="text-ink-soft">
          Participants see their screens in this colour, and so does everybody at the projector.
        </p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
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
              {/* The swatch carries its own data-theme, so it shows that company colour. */}
              <span data-theme={theme.value} aria-hidden="true" className="proof" />
              <span
                className={`rounded-xl peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${
                  picked === theme.value ? 'font-medium' : 'text-ink-soft'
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
        <p role="status" className="mt-3 text-small text-ink">
          Saved. The participants’ screens and the panel use this colour.
        </p>
      ) : null}
      {error && !notOwnerAnyMore(error) ? (
        <p role="alert" className="mt-3 text-small text-wrong">
          {errorMessage(error)}
        </p>
      ) : null}
    </form>
  );
}

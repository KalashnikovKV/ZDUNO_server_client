import { Fragment, useId } from 'react';

interface ChoiceBubblesProps<T extends string> {
  legend: string;
  value: T;
  /** With a hint, the options stand one under another, each hint under its label. */
  options: readonly { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  /** Hide the legend visually but keep it for screen readers. */
  hideLegend?: boolean;
  /** As pills (a filter) or one strip (a setting); by default a bubble beside each label. */
  look?: 'pills' | 'segments';
  className?: string;
}

/** A radio group drawn as answer bubbles or pills: the chosen one is filled in. */
export function ChoiceBubbles<T extends string>({
  legend,
  value,
  options,
  onChange,
  hideLegend,
  look,
  className = '',
}: ChoiceBubblesProps<T>) {
  const name = useId();
  const stacked = options.some((option) => option.hint);
  if (look) {
    return (
      <fieldset className={className}>
        <legend className={hideLegend ? 'sr-only' : 'label mb-2'}>{legend}</legend>
        <div className={look === 'segments' ? 'segments' : 'flex flex-wrap gap-2'}>
          {options.map((option) => (
            <label key={option.value} className="pill">
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className={className}>
      <legend className={hideLegend ? 'sr-only' : 'label mb-1.5'}>{legend}</legend>
      <div className={stacked ? 'grid gap-1.5' : 'flex flex-wrap gap-x-4 gap-y-1'}>
        {options.map((option) => {
          const hintId = option.hint ? `${name}-${option.value}-hint` : undefined;
          const chosen = value === option.value;
          const choice = (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl py-1 pr-1.5 pointer-coarse:min-h-11">
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={chosen}
                onChange={() => onChange(option.value)}
                aria-describedby={hintId}
                className="peer sr-only"
              />
              <span
                className="bubble shrink-0 [--bubble-size:1.25rem] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                data-marked={chosen || undefined}
                aria-hidden="true"
              />
              <span className={chosen ? 'font-medium' : ''}>{option.label}</span>
            </label>
          );
          // The hint sits under the label, in line with its text rather than with the bubble.
          return hintId ? (
            <div key={option.value}>
              {choice}
              <p id={hintId} className="-mt-0.5 pl-7 text-small text-ink-soft">
                {option.hint}
              </p>
            </div>
          ) : (
            <Fragment key={option.value}>{choice}</Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}

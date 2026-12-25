import { useId } from 'react';

interface ChoiceBubblesProps<T extends string> {
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Hide the legend visually but keep it for screen readers. */
  hideLegend?: boolean;
  className?: string;
}

/** A radio group drawn as a row of answer bubbles: the chosen one is filled in. */
export function ChoiceBubbles<T extends string>({
  legend,
  value,
  options,
  onChange,
  hideLegend,
  className = '',
}: ChoiceBubblesProps<T>) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className={hideLegend ? 'sr-only' : 'label mb-1.5'}>{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2 rounded-[4px] py-1 pr-1.5 pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span
              className="bubble [--bubble-size:1.25rem] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-form"
              data-marked={value === option.value || undefined}
              aria-hidden="true"
            />
            <span className={value === option.value ? 'font-medium' : 'text-graphite-soft'}>
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

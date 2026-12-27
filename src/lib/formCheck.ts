import { useState, type FormEvent } from 'react';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Our own wording for the constraints written on the inputs (required, type="email", minLength).
 * The browser's bubbles vanish, look foreign and speak the browser's language, not the app's.
 */
export function problemOf(control: Control): string | null {
  if (control.disabled) return null;
  const value = control.value.trim();
  if (control instanceof HTMLInputElement && control.type === 'number') {
    const number = numberProblem(control);
    if (number) return number;
  }
  if (control.required && !value) return 'Fill this in.';
  if (control instanceof HTMLInputElement && value) {
    if (control.type === 'email' && !EMAIL.test(value)) return 'Enter an email like name@company.com.';
    if (control.minLength > 0 && control.value.length < control.minLength) {
      return `Use at least ${control.minLength} characters.`;
    }
  }
  return null;
}

/**
 * A number field (min, max, whole numbers unless step="any"). Letters typed into it leave the
 * value empty, so `badInput` is checked before "Fill this in." could say something untrue.
 */
function numberProblem(control: HTMLInputElement): string | null {
  const min = control.min === '' ? null : Number(control.min);
  const max = control.max === '' ? null : Number(control.max);
  const whole = control.step !== 'any';
  const wanted =
    min !== null && max !== null
      ? `from ${min} to ${max}`
      : min !== null
        ? `of at least ${min}`
        : max !== null
          ? `of at most ${max}`
          : '';
  const message = `Enter ${whole ? 'a whole number' : 'a number'}${wanted ? ` ${wanted}` : ''}.`;
  if (control.validity.badInput) return message;
  const value = control.value.trim();
  if (!value) return null;
  const number = Number(value);
  if (
    !Number.isFinite(number) ||
    (whole && !Number.isInteger(number)) ||
    (min !== null && number < min) ||
    (max !== null && number > max)
  ) {
    return message;
  }
  return null;
}

/** Checks a form before it is sent; a field's message stays until that field is edited. */
export function useFormCheck() {
  const [problems, setProblems] = useState<Readonly<Record<string, string>>>({});

  /** True when the form may be sent; otherwise shows the problems and focuses the first one. */
  function check(form: HTMLFormElement): boolean {
    const found: Record<string, string> = {};
    let first: Control | null = null;
    for (const element of Array.from(form.elements)) {
      if (
        !(
          element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement ||
          element instanceof HTMLSelectElement
        ) ||
        !element.id
      ) {
        continue;
      }
      const problem = problemOf(element);
      if (problem) {
        found[element.id] = problem;
        first ??= element;
      }
    }
    setProblems(found);
    first?.focus();
    return first === null;
  }

  /** Form-level onChange: the edited field's message goes away. */
  function clear(event: FormEvent<HTMLFormElement>) {
    const { id } = event.target as HTMLElement;
    if (!id) return;
    setProblems((current) => {
      if (!(id in current)) return current;
      const rest = { ...current };
      delete rest[id];
      return rest;
    });
  }

  return { problems, check, clear };
}

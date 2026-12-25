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
  if (control.required && !value) return 'Fill this in.';
  if (control instanceof HTMLInputElement && value) {
    if (control.type === 'email' && !EMAIL.test(value)) return 'Enter an email like name@company.com.';
    if (control.minLength > 0 && control.value.length < control.minLength) {
      return `Use at least ${control.minLength} characters.`;
    }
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

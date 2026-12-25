import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A modal question with one way forward and one way back. Escape and Cancel both close it. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = 'primary',
  busy,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // A page can hold several dialogs; each needs its own title id.
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Under the lamp graphite is light: the page behind is dimmed with the dark desk instead.
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      aria-labelledby={titleId}
      className="sheet m-auto w-[min(32rem,calc(100vw-2rem))] p-0 text-graphite backdrop:bg-graphite/40 dark:backdrop:bg-desk/80"
    >
      <div className="border-b-2 border-rule px-6 py-4">
        <h2 id={titleId} className="text-2xl">
          {title}
        </h2>
      </div>
      <div className="px-6 py-5 text-graphite-soft">{children}</div>
      {error ? (
        <p role="alert" className="notice mx-6 mb-4" data-tone="error">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3 px-6 pb-6">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

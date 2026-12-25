import type { QuizStatus } from '../api/api';

const LOOK: Record<QuizStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'border-dashed border-form-line text-graphite-soft' },
  published: { label: 'Live', className: 'border-graphite bg-graphite text-sheet' },
  closed: { label: 'Closed', className: 'border-form-line bg-form-tint text-form-strong' },
};

/** Draft is an empty box, Live is filled in graphite, Closed is set aside in form ink. */
export function StatusStamp({ status }: { status: QuizStatus }) {
  const look = LOOK[status];
  return (
    <span
      className={`condensed inline-flex items-center gap-1.5 rounded-[4px] border-[1.5px] px-2 py-0.5 text-sm font-semibold leading-5 ${look.className}`}
    >
      {status === 'published' ? <span className="h-2 w-2 rounded-full bg-sheet" aria-hidden="true" /> : null}
      {look.label}
    </span>
  );
}

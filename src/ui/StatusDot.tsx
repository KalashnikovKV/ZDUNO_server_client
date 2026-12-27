import { useEffect, useRef, useState } from 'react';
import type { QuizStatus } from '../api/types';

const LABEL: Record<QuizStatus, string> = { draft: 'Draft', published: 'Live', closed: 'Closed' };

/** The status of a quiz: a bubble (dashed, in the company colour, filled) and the word beside it. */
export function StatusDot({ status }: { status: QuizStatus }) {
  const previous = useRef(status);
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    if (previous.current !== status) {
      previous.current = status;
      setChanges((n) => n + 1);
    }
  }, [status]);
  return (
    <span key={changes} className="status" data-status={status} data-fresh={changes > 0 ? '' : undefined}>
      {LABEL[status]}
    </span>
  );
}

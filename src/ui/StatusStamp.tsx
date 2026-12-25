import { useEffect, useRef, useState } from 'react';
import type { QuizStatus } from '../api/api';

const LABEL: Record<QuizStatus, string> = { draft: 'Draft', published: 'Live', closed: 'Closed' };

/**
 * A rubber stamp (the shared .stamp, styled for statuses in stamp.css): Draft is a dashed graphite
 * box, Live is green ink set at −2° that thumps once when the status changes, Closed is solid
 * graphite. The status is real text, so screen readers read it.
 */
export function StatusStamp({ status }: { status: QuizStatus }) {
  const previous = useRef(status);
  const [thump, setThump] = useState(0);
  useEffect(() => {
    if (previous.current !== status) {
      previous.current = status;
      setThump((n) => n + 1);
    }
  }, [status]);
  return (
    <span key={thump} className="stamp" data-status={status} data-fresh={thump > 0 ? '' : undefined}>
      {LABEL[status]}
    </span>
  );
}

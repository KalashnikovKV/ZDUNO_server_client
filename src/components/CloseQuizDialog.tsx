import { useCloseQuizMutation } from '../api/api';
import { errorCode, errorMessage, type AnyError } from '../api/errors';
import { ConfirmDialog } from '../ui/ConfirmDialog';

/**
 * "Close this quiz?" on the quiz page and on the presenter screen. A quiz a colleague closed
 * meanwhile (409 not_live) counts as done: the refreshed quiz shows it closed.
 */
export function CloseQuizDialog({
  quizId,
  open,
  marksOnClose = false,
  onCancel,
  onDone,
}: {
  quizId: string;
  open: boolean;
  /** The quiz shows marks only after it is closed: closing is what shows them. */
  marksOnClose?: boolean;
  onCancel: () => void;
  onDone: (alreadyClosed: boolean) => void;
}) {
  const [close, closing] = useCloseQuizMutation();
  return (
    <ConfirmDialog
      open={open}
      title="Close this quiz?"
      confirmLabel="Close quiz"
      busy={closing.isLoading}
      error={closing.error ? errorMessage(closing.error) : undefined}
      onCancel={() => {
        closing.reset();
        onCancel();
      }}
      onConfirm={() => {
        void close(quizId)
          .unwrap()
          .then(() => onDone(false))
          .catch((error: unknown) => {
            if (errorCode(error as AnyError) !== 'not_live') return;
            closing.reset();
            onDone(true);
          });
      }}
    >
      Nobody new can join, and sheets still open are handed in as they are. Results stay available.
      {marksOnClose ? ' Participants then see their score and marks.' : ''}
    </ConfirmDialog>
  );
}

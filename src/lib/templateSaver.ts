import { useSaveAsTemplateMutation } from '../api/api';
import { errorMessage } from '../api/errors';

/** "Save as template" of the editor and of a published quiz: the request and what to say of it. */
export function useTemplateSaver(quizId: string) {
  const [saveAsTemplate, { isLoading, isSuccess, error, reset }] = useSaveAsTemplateMutation();
  return {
    save: () => void saveAsTemplate(quizId),
    saving: isLoading,
    notice: isSuccess ? 'Saved as a template for your company.' : null,
    error: error ? `The template was not saved. ${errorMessage(error)}` : null,
    /** Takes the message off, once it is about an older version of the quiz. */
    reset,
  };
}

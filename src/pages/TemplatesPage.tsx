import { PageSheet } from '../components/PageSheet';
import { TemplateList } from '../components/TemplateList';
import { useDocumentTitle } from '../lib/title';

export function TemplatesPage() {
  useDocumentTitle('Templates · ZDUNO');
  return (
    <PageSheet
      title="Templates"
      meta="Ready-made quizzes. Using one makes an editable draft; the template itself stays unchanged."
    >
      <TemplateList headingLevel={2} />
    </PageSheet>
  );
}

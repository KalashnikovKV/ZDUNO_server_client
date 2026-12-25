import { PageSheet } from '../components/PageSheet';
import { TemplateList } from '../components/TemplateList';

export function TemplatesPage() {
  return (
    <PageSheet
      title="Templates"
      meta="Ready-made quizzes. Using one makes an editable draft; the template itself stays unchanged."
    >
      <TemplateList headingLevel={2} />
    </PageSheet>
  );
}

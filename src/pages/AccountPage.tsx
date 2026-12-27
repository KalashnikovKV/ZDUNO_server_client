import { useMeQuery } from '../api/api';
import { Appearance } from '../components/Appearance';
import { CompanySettings } from '../components/CompanySettings';
import { OtherDevices } from '../components/OtherDevices';
import { PageSheet } from '../components/PageSheet';
import { PasswordForm } from '../components/PasswordForm';
import { useDocumentTitle } from '../lib/title';

export function AccountPage() {
  useDocumentTitle('Account · ZDUNO');
  const { data: me } = useMeQuery();
  if (!me) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageSheet
        title="Account"
        meta={`${me.user.name}, ${me.user.email}, ${me.user.role === 'owner' ? 'owner' : 'editor'} at ${me.company.name}`}
      >
        <section aria-labelledby="password-title" className="py-7">
          <h2 id="password-title" className="mb-4 text-2xl">
            Password
          </h2>
          <PasswordForm currentLabel="Current password" submitLabel="Change password" />
        </section>
        <OtherDevices />
        <Appearance />
      </PageSheet>
      <CompanySettings me={me} />
    </div>
  );
}

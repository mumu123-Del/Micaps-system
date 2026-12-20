import { notFound } from 'next/navigation';
import AccountForm from './AccountForm';
export const dynamic = 'force-dynamic';
export default function AccountPage() {
  return <Entry entry="login" />;
}
export function Entry({ entry }: { entry: string }) {
  const local = process.env.MICAPS_WEB_PUBLIC !== '1';
  const admin = entry === 'admin' || entry === 'admin-register';
  if (!['login', 'register', 'admin', 'admin-register'].includes(entry) || (!local && admin)) notFound();
  return (
    <AccountForm
      admin={admin}
      local={local}
      register={entry.endsWith('register')}
      siteKey={process.env.MICAPS_WEB_MODE === '1' ? process.env.MICAPS_TURNSTILE_SITE_KEY : undefined}
    />
  );
}

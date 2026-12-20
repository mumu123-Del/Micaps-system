import { adminEnabled } from '@/lib/adminEnabled';
import { notFound } from 'next/navigation';
import AccountForm from './AccountForm';
export const dynamic = 'force-dynamic';
export default function AccountPage() {
  return <Entry entry="login" />;
}
export function Entry({ entry }: { entry: string }) {
  const allowAdmin = adminEnabled();
  const admin = entry === 'admin' || entry === 'admin-register';
  if (!['login', 'register', 'admin', 'admin-register'].includes(entry) || (!allowAdmin && admin)) notFound();
  return (
    <AccountForm
      admin={admin}
      allowAdmin={allowAdmin}
      register={entry.endsWith('register')}
      siteKey={process.env.MICAPS_WEB_MODE === '1' ? process.env.MICAPS_TURNSTILE_SITE_KEY : undefined}
    />
  );
}

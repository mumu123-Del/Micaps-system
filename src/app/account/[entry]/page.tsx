import { Entry } from '../Entry';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ entry: string }> }) {
  return <Entry entry={(await params).entry} />;
}

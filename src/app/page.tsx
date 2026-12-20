import MicapsWorkstation from '@/components/MicapsWorkstation';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return <MicapsWorkstation webMode={process.env.MICAPS_WEB_MODE === '1'} />;
}

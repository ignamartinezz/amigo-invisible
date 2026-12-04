import type { Metadata } from 'next';

import JoinApp from '@/components/join/JoinApp';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '🎄 Anotate al Amigo Invisible',
  description: 'Sumate y anotá a tu familia antes del sorteo.',
};

export default async function JoinPage({
  params,
}: {
  params: Promise<{ inviteToken: string }>;
}) {
  const { inviteToken } = await params;
  return <JoinApp inviteToken={inviteToken} />;
}

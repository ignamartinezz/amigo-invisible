import type { Metadata } from 'next';

import ParticipantApp from '@/components/participant/ParticipantApp';

export const dynamic = 'force-dynamic';

// Metadata estática y genérica: no filtramos nada del participante.
export const metadata: Metadata = {
  title: '🎁 Amigo Invisible Familiar',
  description: 'Entrá a tu link secreto para destapar a quién le regalás y dejar tus pistas.',
};

export default async function ParticipantPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ParticipantApp token={token} />;
}

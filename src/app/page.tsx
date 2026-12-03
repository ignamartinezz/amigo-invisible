import Link from 'next/link';

import ChristmasCountdown from '@/components/ChristmasCountdown';
import GiftMascot from '@/components/GiftMascot';
import ThemeToggle from '@/components/ThemeToggle';

export default function HomePage() {
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <section className="pasito-card px-6 py-8 text-center">
        <div className="flex justify-center">
          <GiftMascot mood="idle" size={150} />
        </div>
        <h1 className="font-display mt-4 text-3xl font-bold text-ink">🎁 Amigo Invisible Familiar</h1>
        <p className="mt-3 text-ink-soft">
          El sorteo más seguro de la familia: cada familiar entra desde su <strong>link secreto personal</strong>,
          que el organizador le manda por WhatsApp. ¡Nadie se entera de quién le regala a quién!
        </p>

        <ul className="mx-auto mt-7 max-w-xs space-y-3 text-left">
          <li className="flex items-start gap-3">
            <span className="pasito-chip bg-coral-soft">1</span>
            <span>El organizador arma el evento, carga a la familia y hace el sorteo.</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="pasito-chip bg-mint-soft">2</span>
            <span>Cada familiar recibe su link secreto por WhatsApp.</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="pasito-chip bg-sunny-soft">3</span>
            <span>Destapás a quién le regalás, dejás pistas y podés preguntar en modo ninja 🕵️.</span>
          </li>
        </ul>
      </section>

      <div className="mt-6">
        <ChristmasCountdown />
      </div>

      <footer className="mt-6 text-center">
        <Link
          href="/admin"
          className="text-sm font-bold text-ink-soft underline decoration-dotted underline-offset-4"
        >
          ¿Sos el/la organizador/a? Entrá al panel
        </Link>
      </footer>
    </main>
  );
}

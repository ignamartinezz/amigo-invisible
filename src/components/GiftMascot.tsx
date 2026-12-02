export type MascotMood = 'idle' | 'happy' | 'detective' | 'shrug';

interface GiftMascotProps {
  mood: MascotMood;
  size?: number;
  className?: string;
}

const MOOD_LABELS: Record<MascotMood, string> = {
  idle: 'Caja de regalo sonriendo, mirando con curiosidad',
  happy: 'Caja de regalo feliz con la tapa abierta y estrellitas',
  detective: 'Caja de regalo disfrazada de detective, con lupa y bigote',
  shrug: 'Caja de regalo encogida de hombros',
};

/**
 * Mascota de la app: SVG propio, sin archivos externos.
 * Moods: idle (curiosa, wiggle), happy (tapa abierta + estrellitas),
 * detective (bigote + lupa, para preguntas anónimas) y shrug (estados vacíos).
 */
export default function GiftMascot({ mood, size = 140, className = '' }: GiftMascotProps) {
  const animationClass = mood === 'idle' ? 'mascot-wiggle' : mood === 'happy' ? 'mascot-bounce' : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={MOOD_LABELS[mood]}
      className={`${animationClass} ${className}`.trim()}
    >
      {/* Moño */}
      <g>
        <ellipse
          cx="82"
          cy="52"
          rx="17"
          ry="11"
          fill="#FFD166"
          stroke="#2B2623"
          strokeWidth="5"
          transform="rotate(-22 82 52)"
        />
        <ellipse
          cx="118"
          cy="52"
          rx="17"
          ry="11"
          fill="#FFD166"
          stroke="#2B2623"
          strokeWidth="5"
          transform="rotate(22 118 52)"
        />
        <circle cx="100" cy="54" r="9" fill="#FFD166" stroke="#2B2623" strokeWidth="5" />
      </g>

      {/* Tapa (en happy: abierta e inclinada) */}
      <g transform={mood === 'happy' ? 'rotate(-14 100 74) translate(-2 -16)' : undefined}>
        <rect x="44" y="62" width="112" height="26" rx="9" fill="#FF5C5C" stroke="#2B2623" strokeWidth="6" />
        <rect x="92" y="62" width="16" height="26" fill="#FFD166" />
      </g>

      {/* Cuerpo */}
      <rect x="52" y="86" width="96" height="76" rx="12" fill="#FF5C5C" stroke="#2B2623" strokeWidth="6" />
      <rect x="92" y="86" width="16" height="76" fill="#FFD166" />

      {/* Ojitos */}
      {mood === 'happy' ? (
        <g stroke="#2B2623" strokeWidth="6" fill="none" strokeLinecap="round">
          <path d="M64 112 q10 -13 20 0" />
          <path d="M116 112 q10 -13 20 0" />
        </g>
      ) : (
        <g>
          <circle cx="74" cy="115" r="11" fill="#FFFFFF" stroke="#2B2623" strokeWidth="4" />
          <circle cx="126" cy="115" r="11" fill="#FFFFFF" stroke="#2B2623" strokeWidth="4" />
          <circle cx="76" cy="117" r="4.5" fill="#2B2623" />
          <circle cx="124" cy="117" r="4.5" fill="#2B2623" />
        </g>
      )}

      {/* Cejas (shrug) */}
      {mood === 'shrug' && (
        <g stroke="#2B2623" strokeWidth="5" strokeLinecap="round">
          <line x1="64" y1="96" x2="84" y2="101" />
          <line x1="136" y1="96" x2="116" y2="101" />
        </g>
      )}

      {/* Boquita */}
      {mood === 'shrug' ? (
        <circle cx="100" cy="143" r="6" fill="#2B2623" />
      ) : (
        <path
          d="M84 138 Q100 152 116 138"
          fill="none"
          stroke="#2B2623"
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}

      {/* Bigote (detective) */}
      {mood === 'detective' && (
        <g stroke="#2B2623" strokeWidth="6" fill="none" strokeLinecap="round">
          <path d="M98 146 C 90 154, 80 153, 75 147" />
          <path d="M102 146 C 110 154, 120 153, 125 147" />
        </g>
      )}

      {/* Mejillas */}
      <ellipse cx="60" cy="134" rx="8" ry="5" fill="#FFD166" opacity="0.55" />
      <ellipse cx="140" cy="134" rx="8" ry="5" fill="#FFD166" opacity="0.55" />

      {/* Estrellitas (happy) */}
      {mood === 'happy' && (
        <g fill="#FFD166" stroke="#2B2623" strokeWidth="2.5">
          <path d="M34 44 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
          <path d="M162 30 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z" />
          <path d="M150 74 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" />
        </g>
      )}

      {/* Bracitos (shrug) */}
      {mood === 'shrug' && (
        <g fill="#FF5C5C" stroke="#2B2623" strokeWidth="5" strokeLinecap="round">
          <rect x="18" y="112" width="30" height="14" rx="7" transform="rotate(-28 33 119)" />
          <rect x="152" y="112" width="30" height="14" rx="7" transform="rotate(28 167 119)" />
        </g>
      )}

      {/* Lupa (detective) */}
      {mood === 'detective' && (
        <g>
          <circle cx="164" cy="126" r="20" fill="#E6FAF8" fillOpacity="0.9" stroke="#2B2623" strokeWidth="6" />
          <line x1="178" y1="140" x2="192" y2="156" stroke="#2B2623" strokeWidth="8" strokeLinecap="round" />
        </g>
      )}

      {/* Signos de pregunta (shrug) */}
      {mood === 'shrug' && (
        <g fill="#A78BFA" fontFamily="Fredoka, sans-serif" fontWeight="700" aria-hidden="true">
          <text x="20" y="46" fontSize="30">
            ¿
          </text>
          <text x="162" y="46" fontSize="30">
            ?
          </text>
        </g>
      )}
    </svg>
  );
}

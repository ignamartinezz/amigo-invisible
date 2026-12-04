'use client';

import type { AssignmentPair } from '@/lib/types';

/** Color por participante: relleno pastel (nodo) + acento (flecha, dot, fila). */
const PARTICIPANT_COLORS = [
  { fill: '#FFF0F0', accent: '#FF5C5C' }, // coral
  { fill: '#E6FAF8', accent: '#2EC4B6' }, // menta
  { fill: '#FFF9E6', accent: '#F0B429' }, // amarillo
  { fill: '#F3EEFF', accent: '#A78BFA' }, // lila
  { fill: '#EAF4FF', accent: '#5CA9FF' }, // celeste
  { fill: '#FFF3E8', accent: '#FF9F5C' }, // naranja
  { fill: '#FFEFF6', accent: '#FF7EB6' }, // rosa
  { fill: '#EDF7E6', accent: '#77B255' }, // verde
] as const;

function colorFor(index: number): (typeof PARTICIPANT_COLORS)[number] {
  return PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];
}

interface NodePos {
  x: number;
  y: number;
  cos: number;
  sin: number;
}

interface AssignmentsGraphProps {
  pairs: AssignmentPair[];
}

function shorten(name: string, max = 18): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** Píldora de rótulo: borde grueso + relleno de superficie (estilo chip Pasito). */
function labelPill(name: string): { text: string; width: number; height: number } {
  const text = shorten(name);
  const width = Math.min(214, text.length * 10 + 40); // +18: espacio para el dot de color
  return { text, width, height: 30 };
}

/**
 * Grafo circular de emparejamientos: cada participante es un nodo con su
 * inicial y cada flecha es un "le regala a". Debajo siempre va la lista en
 * texto (accesible para lectores de pantalla y para copiar rápido).
 * Colores temáticos via variables de tema: funciona en claro y noche.
 */
export default function AssignmentsGraph({ pairs }: AssignmentsGraphProps) {
  if (pairs.length === 0) {
    return <p className="mt-3 text-sm text-ink-soft">Todavía no hay emparejamientos para mostrar.</p>;
  }

  const nodeNames: string[] = [];
  for (const pair of pairs) {
    if (!nodeNames.includes(pair.giver)) nodeNames.push(pair.giver);
  }
  const indexByName = new Map(nodeNames.map((name, index) => [name, index] as const));

  const n = Math.max(nodeNames.length, 1);
  const size = 480;
  const center = size / 2;
  const radius = 128;
  const nodeR = n > 20 ? 16 : n > 12 ? 21 : 28;

  const nodeAt = (index: number): NodePos => {
    const angle = (index / n) * Math.PI * 2 - Math.PI / 2;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
      cos: Math.cos(angle),
      sin: Math.sin(angle),
    };
  };

  const edgeFor = (pair: AssignmentPair) => {
    const from = nodeAt(indexByName.get(pair.giver) ?? 0);
    const to = nodeAt(indexByName.get(pair.target) ?? 0);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    // Recortes para no tapar el círculo del nodo ni la punta de la flecha.
    const sx = from.x + (dx / len) * (nodeR + 4);
    const sy = from.y + (dy / len) * (nodeR + 4);
    const ex = to.x - (dx / len) * (nodeR + 11);
    const ey = to.y - (dy / len) * (nodeR + 11);
    // Curva suave hacia el centro para que las flechas no tapen los nodos.
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const cxp = center + (mx - center) * 0.35;
    const cyp = center + (my - center) * 0.35;
    return { sx, sy, ex, ey, cxp, cyp };
  };

  return (
    <div>
      <div className="px-2">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="mx-auto mt-3 w-full max-w-md"
          style={{ overflow: 'visible' }}
          role="img"
          aria-label="Grafo de emparejamientos: cada flecha indica quién le regala a quién"
        >
          <defs>
            {PARTICIPANT_COLORS.map((color, colorIndex) => (
              <marker
                key={`arrow-${colorIndex}`}
                id={`pasito-arrow-${colorIndex}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth={n > 16 ? 4.5 : 6.5}
                markerHeight={n > 16 ? 4.5 : 6.5}
                orient="auto"
              >
                <path d="M0 0 L10 5 L0 10 z" fill={color.accent} />
              </marker>
            ))}
          </defs>

          {n <= 12 && (
            <text x={center} y={center} textAnchor="middle" dominantBaseline="central" fontSize={34}>
              🎁
            </text>
          )}

          {pairs.map((pair) => {
            const edge = edgeFor(pair);
            const giverIndex = indexByName.get(pair.giver) ?? 0;
            const color = colorFor(giverIndex);
            return (
              <path
                key={`edge-${pair.giver}-${pair.target}`}
                d={`M ${edge.sx.toFixed(1)} ${edge.sy.toFixed(1)} Q ${edge.cxp.toFixed(1)} ${edge.cyp.toFixed(1)} ${edge.ex.toFixed(1)} ${edge.ey.toFixed(1)}`}
                fill="none"
                stroke={color.accent}
                strokeWidth={n > 16 ? 2 : 3.5}
                strokeLinecap="round"
                opacity={0.9}
                markerEnd={`url(#pasito-arrow-${giverIndex % PARTICIPANT_COLORS.length})`}
              />
            );
          })}

          {nodeNames.map((name, index) => {
            const node = nodeAt(index);
            const pill = labelPill(name);
            // Rótulo afuera del anillo, con clamp para que la píldora nunca
            // se salga del lienzo (los nombres largos se acercan al centro).
            const spread = radius + nodeR + 30;
            let labelX = center + spread * node.cos;
            let labelY = center + spread * node.sin;
            labelX = Math.min(Math.max(labelX, pill.width / 2 + 8), size - pill.width / 2 - 8);
            labelY = Math.min(Math.max(labelY, pill.height / 2 + 14), size - pill.height / 2 - 6);
            return (
              <g key={`node-${name}`}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={nodeR}
                  fill={colorFor(index).fill}
                  strokeWidth={3}
                  style={{ stroke: 'var(--p-line)' }}
                />
                <text
                  x={node.x}
                  y={node.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontFamily: 'var(--font-fredoka)', fill: 'var(--p-text)' }}
                  fontSize={nodeR > 18 ? 18 : 14}
                  fontWeight={700}
                >
                  {name.trim().charAt(0).toUpperCase()}
                </text>
                <g>
                  <rect
                    x={labelX - pill.width / 2}
                    y={labelY - pill.height / 2}
                    width={pill.width}
                    height={pill.height}
                    rx={15}
                    strokeWidth={2.5}
                    style={{ fill: 'var(--p-surface)', stroke: 'var(--p-line)' }}
                  />
                  <circle
                    cx={labelX - pill.width / 2 + 14}
                    cy={labelY}
                    r={5}
                    fill={colorFor(index).accent}
                    strokeWidth={2}
                    style={{ stroke: 'var(--p-line)' }}
                  />
                  <text
                    x={labelX + 7}
                    y={labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{ fontFamily: 'var(--font-nunito)', fill: 'var(--p-text)' }}
                    fontSize={16}
                    fontWeight={800}
                  >
                    {pill.text}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      <ul className="mt-4 space-y-2">
        {pairs.map((pair) => {
          const giverColor = colorFor(indexByName.get(pair.giver) ?? 0);
          const targetColor = colorFor(indexByName.get(pair.target) ?? 0);
          return (
            <li
              key={`row-${pair.giver}-${pair.target}`}
              className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-cream px-3 py-2 text-sm"
            >
              <span
                aria-hidden
                className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-ink"
                style={{ backgroundColor: giverColor.accent }}
              />
              <span className="font-bold">{pair.giver}</span>
              <span className="font-extrabold" style={{ color: giverColor.accent }}>
                🎁 →
              </span>
              <span className="font-bold">{pair.target}</span>
              <span
                aria-hidden
                className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-ink"
                style={{ backgroundColor: targetColor.accent }}
              />
              {pair.has_revealed && (
                <span className="pasito-chip ml-auto shrink-0 bg-mint-soft">Ya espió ✅</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

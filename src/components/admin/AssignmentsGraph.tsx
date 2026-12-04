'use client';

import type { AssignmentPair } from '@/lib/types';

const NODE_FILLS = ['#FFF0F0', '#E6FAF8', '#FFF9E6', '#F3EEFF'];
const EDGE_COLOR = '#FF5C5C';

interface NodePos {
  x: number;
  y: number;
  cos: number;
  sin: number;
}

interface AssignmentsGraphProps {
  pairs: AssignmentPair[];
}

function shorten(name: string, max = 14): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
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
  const radius = 150;
  const nodeR = n > 20 ? 15 : n > 12 ? 19 : 26;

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
            <marker
              id="pasito-arrow"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto"
            >
              <path d="M0 0 L10 5 L0 10 z" fill={EDGE_COLOR} />
            </marker>
          </defs>

          {pairs.map((pair) => {
            const edge = edgeFor(pair);
            return (
              <path
                key={`edge-${pair.giver}-${pair.target}`}
                d={`M ${edge.sx.toFixed(1)} ${edge.sy.toFixed(1)} Q ${edge.cxp.toFixed(1)} ${edge.cyp.toFixed(1)} ${edge.ex.toFixed(1)} ${edge.ey.toFixed(1)}`}
                fill="none"
                stroke={EDGE_COLOR}
                strokeWidth={n > 16 ? 2 : 3}
                strokeLinecap="round"
                opacity={0.85}
                markerEnd="url(#pasito-arrow)"
              />
            );
          })}

          {nodeNames.map((name, index) => {
            const node = nodeAt(index);
            const labelX = center + (radius + nodeR + 16) * node.cos;
            const labelY = center + (radius + nodeR + 16) * node.sin;
            const anchor = node.cos > 0.3 ? 'start' : node.cos < -0.3 ? 'end' : 'middle';
            const dy = node.sin > 0.3 ? 13 : node.sin < -0.3 ? -8 : 5;
            return (
              <g key={`node-${name}`}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={nodeR}
                  fill={NODE_FILLS[index % 4]}
                  strokeWidth={3}
                  style={{ stroke: 'var(--p-line)' }}
                />
                <text
                  x={node.x}
                  y={node.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontFamily: 'var(--font-fredoka)', fill: 'var(--p-text)' }}
                  fontSize={nodeR > 18 ? 17 : 13}
                  fontWeight={700}
                >
                  {name.trim().charAt(0).toUpperCase()}
                </text>
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  dy={dy}
                  style={{ fontFamily: 'var(--font-nunito)', fill: 'var(--p-text)' }}
                  fontSize={12.5}
                  fontWeight={800}
                >
                  {shorten(name)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <ul className="mt-4 space-y-2">
        {pairs.map((pair) => (
          <li
            key={`row-${pair.giver}-${pair.target}`}
            className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-cream px-3 py-2 text-sm"
          >
            <span className="font-bold">{pair.giver}</span>
            <span className="font-extrabold text-coral">🎁 →</span>
            <span className="font-bold">{pair.target}</span>
            {pair.has_revealed && (
              <span className="pasito-chip ml-auto shrink-0 bg-mint-soft">Ya espió ✅</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

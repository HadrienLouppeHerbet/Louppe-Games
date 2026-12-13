/**
 * Paysage d'hiver fixe en fond du site : étoiles, montagnes, sapins, neige.
 * Étoiles et neige sont des images (public/winter, scripts/winter-sky.cjs) : les étoiles ne bougent pas (une moitié
 * scintille d'un bloc), la neige glisse du haut vers le bas en boucle. Le navigateur ne fait que déplacer des images :
 * plus de dizaines d'étoiles animées une à une ni de flou recalculé (ça ralentissait le Rami, 13/12/2026).
 */

// Pseudo-aléatoire déterministe (même rendu serveur / client).
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const rndT = seeded(7);
const TREES = Array.from({ length: 26 }, (_, i) => ({
  x: (i / 26) * 1440 + rndT() * 40,
  h: 60 + rndT() * 70,
  y: 300 + rndT() * 30,
}));

function Tree({ x, y, h }: { x: number; y: number; h: number }) {
  const w = h * 0.55;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-3} y={-6} width={6} height={10} fill="#0b1c33" />
      {[0, 1, 2].map((k) => {
        const top = -h + k * h * 0.28;
        const half = (w / 2) * (0.55 + k * 0.25);
        const bottom = top + h * 0.45;
        return (
          <g key={k}>
            <polygon points={`0,${top} ${half},${bottom} ${-half},${bottom}`} fill="#0f2a49" />
            <polygon points={`0,${top} ${half * 0.45},${top + h * 0.2} ${-half * 0.45},${top + h * 0.2}`} fill="#e6eefc" opacity="0.85" />
          </g>
        );
      })}
    </g>
  );
}

export default function WinterScene() {
  return (
    <div className="winter" aria-hidden="true">
      <div className="sky">
        <div className="stars a" />
        <div className="stars b" />
      </div>
      <svg className="land" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="mtn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a5f99" />
            <stop offset="1" stopColor="#1c3866" />
          </linearGradient>
          <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dce8fb" />
            <stop offset="1" stopColor="#a9c1e6" />
          </linearGradient>
        </defs>
        {/* montagnes lointaines */}
        <path d="M0 250 L110 120 L200 200 L330 40 L470 190 L570 100 L690 210 L820 30 L960 180 L1080 70 L1210 200 L1330 90 L1440 170 L1440 360 L0 360Z" fill="url(#mtn)" />
        <path d="M330 40 L295 83 L316 76 L333 92 L352 74 L371 86 Z M820 30 L784 76 L806 68 L824 84 L843 66 L862 80 Z M1080 70 L1052 104 L1070 98 L1084 110 L1100 96 L1114 104 Z M110 120 L88 146 L104 141 L116 151 L128 140 L134 144 Z M570 100 L548 126 L564 121 L576 131 L588 120 L594 124 Z" fill="#eaf1fd" opacity=".9" />
        {/* collines enneigées */}
        <path d="M0 290 Q240 230 480 275 T960 265 T1440 270 L1440 360 L0 360Z" fill="url(#hill)" />
        {TREES.map((t, i) => (
          <Tree key={i} {...t} />
        ))}
        <path d="M0 330 Q360 300 720 325 T1440 318 L1440 360 L0 360Z" fill="#f2f7ff" />
      </svg>
      <div className="snowfall">
        <div className="snow far" />
        <div className="snow near" />
      </div>
    </div>
  );
}

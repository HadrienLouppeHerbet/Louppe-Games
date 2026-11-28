import Link from "next/link";

const BULBS = ["#ff5d73", "#ffd56b", "#6ee7ff", "#4fd69a"];

/** Un chalet illuminé (jeu disponible) ou éteint (à venir). */
function ChaletSvg({ emoji, lit }: { emoji: string; lit: boolean }) {
  // ampoules le long des deux pentes du toit
  const bulbs = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const x = 18 + t * 164;
    const y = 104 - (1 - Math.abs(t * 2 - 1)) * 70;
    return { x, y: y + 6, c: BULBS[i % BULBS.length], d: (i % 4) * 0.4 };
  });
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={`win-${lit}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#ffe7a0" : "#2a3b63"} />
          <stop offset="1" stopColor={lit ? "#ffb347" : "#1a2747"} />
        </linearGradient>
      </defs>
      {/* fumée */}
      {lit &&
        [0, 1.2, 2.4].map((d) => (
          <circle key={d} className="smoke" cx="150" cy="28" r="7" fill="#dfe8f7" style={{ animationDelay: `${d}s`, transformBox: "fill-box", transformOrigin: "center" }} />
        ))}
      {/* cheminée */}
      <rect x="140" y="38" width="18" height="40" fill="#5a3a2e" />
      <rect x="136" y="33" width="26" height="9" rx="4" fill="#f2f7ff" />
      {/* murs en rondins */}
      <rect x="32" y="98" width="136" height="88" fill="#8a5233" />
      {[110, 122, 134, 146, 158, 170].map((y) => (
        <line key={y} x1="32" x2="168" y1={y} y2={y} stroke="#6e3f26" strokeWidth="2" />
      ))}
      {/* toit + neige */}
      <polygon points="14,106 100,32 186,106" fill="#8c1d2c" />
      <path d="M10 108 L100 26 L190 108 L180 112 Q172 120 166 110 L100 50 L34 110 Q28 121 20 112 Z" fill="#f2f7ff" />
      {/* couronne */}
      <circle cx="100" cy="78" r="11" fill="none" stroke="#2fb67c" strokeWidth="6" />
      <circle cx="100" cy="89" r="3.5" fill="#ff5d73" />
      {/* guirlande */}
      {lit && <path d="M18 110 L100 40 L182 110" fill="none" stroke="#1d2a44" strokeWidth="1.2" />}
      {lit &&
        bulbs.map((b, i) => (
          <circle key={i} className="bulb" cx={b.x} cy={b.y} r="3.6" fill={b.c} style={{ animationDelay: `${b.d}s` }} />
        ))}
      {/* fenêtre */}
      <g className={lit ? "win" : undefined}>
        <rect x="66" y="112" width="68" height="52" rx="6" fill={`url(#win-${lit})`} stroke="#4a2a18" strokeWidth="5" />
      </g>
      <text x="100" y="149" textAnchor="middle" fontSize="30" opacity={lit ? 1 : 0.6}>
        {emoji}
      </text>
      {/* neige au sol */}
      <ellipse cx="100" cy="188" rx="98" ry="12" fill="#f2f7ff" />
    </svg>
  );
}

export function GameChalet({ href, emoji, name, subject, description }: { href: string; emoji: string; name: string; subject: string; description: string }) {
  return (
    <Link href={href} className="chalet lit">
      <ChaletSvg emoji={emoji} lit />
      <div className="sign">
        <div className="name">{name}</div>
        <span className="badge gold" style={{ marginTop: 6 }}>{subject}</span>
        <div className="desc">{description}</div>
        <span className="go">Jouer →</span>
      </div>
    </Link>
  );
}

export function SoonChalet() {
  return (
    <div className="chalet off">
      <ChaletSvg emoji="💤" lit={false} />
      <div className="sign">
        <div className="name">Bientôt…</div>
        <div className="desc">D'autres jeux arrivent !</div>
      </div>
    </div>
  );
}

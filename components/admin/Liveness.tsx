/** sans passage d'un joueur depuis ce délai, la salle est endormie (voir lib/presence.ts) */
export const ACTIVE_MS = 90_000;

function ago(ms: number) {
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} j`;
}

export const isAsleep = (r: object) => {
  const idle = (r as { idleMs?: number | null }).idleMs;
  return idle === null || (typeof idle === "number" && idle >= ACTIVE_MS);
};

/** Pastille de l'espace formateur : salle active (un joueur y est en ce moment) ou endormie depuis combien de temps. */
export default function Liveness({ idleMs }: { idleMs?: number | null }) {
  if (idleMs === undefined) return null;
  if (idleMs === null) return <span className="live-badge off" title="Aucun joueur n'a encore ouvert la salle">💤 Personne pour l'instant</span>;
  return idleMs < ACTIVE_MS ? (
    <span className="live-badge on" title="Au moins un joueur a la salle ouverte en ce moment">● Active</span>
  ) : (
    <span className="live-badge off" title="Aucun joueur n'a la salle ouverte">💤 Endormie · {ago(idleMs)}</span>
  );
}

/**
 * Liste des salles de l'espace formateur : les salles actives d'abord, puis les endormies regroupées dans un
 * encadré replié (on l'ouvre d'un clic). `wrap` : la mise en page d'un groupe (grille de cartes ou liste).
 */
export function ByLiveness<R extends { id: string }>({ rooms, render, wrap, word = "salle", masc = false }: {
  rooms: R[];
  render: (r: R) => React.ReactNode;
  wrap: (children: React.ReactNode) => React.ReactNode;
  /** « salle », « table », « village »… */
  word?: string;
  /** mot masculin (« village ») */
  masc?: boolean;
}) {
  const active = rooms.filter((r) => !isAsleep(r));
  const asleep = rooms.filter((r) => isAsleep(r));
  const s = asleep.length > 1 ? "s" : "";
  const e = masc ? "" : "e";
  return (
    <>
      {active.length > 0 ? wrap(active.map(render)) : asleep.length > 0 && <p className="small muted" style={{ margin: 0 }}>Aucun{e} {word} {masc ? "actif" : "active"} en ce moment.</p>}
      {asleep.length > 0 && (
        <details className="asleep-fold">
          <summary>💤 {asleep.length} {word}{s} endormi{e}{s}</summary>
          <div className="asleep-body">{wrap(asleep.map(render))}</div>
        </details>
      )}
    </>
  );
}

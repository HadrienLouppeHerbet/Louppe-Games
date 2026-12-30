"use client";
/**
 * Accueil de l'espace formateur, format paysage (PC) : le jeu choisi en grand au centre d'un carrousel
 * (les voisins dépassent sur les côtés), et tous les jeux en petit dans une bande en bas.
 * Flèches du clavier, molette, boutons ‹ › ou clic sur un jeu pour changer ; le dernier jeu choisi est retenu.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminGate from "@/components/AdminGate";
import SiteQr from "@/components/SiteQr";
import { CATEGORIES, GAMES, SOON_GAMES, LIVE_GAMES, type Category } from "@/lib/games";
import { api, useSession } from "@/lib/client";

const LAST_KEY = "admin-carrousel";

/** Jeux jouables, jeux en direct (Tag-Tag), puis jeux en cours de développement (affichés, mais sans salles à gérer). */
const EVERY = [...GAMES, ...LIVE_GAMES, ...SOON_GAMES];
const isDev = (slug: string) => SOON_GAMES.some((g) => g.slug === slug);
const isLive = (slug: string) => LIVE_GAMES.some((g) => g.slug === slug);

type Stat = { rooms: number; players: number; playing: number };

/** Salles ouvertes de chaque jeu (rafraîchi toutes les 15 s). */
function useStats() {
  const [stats, setStats] = useState<Record<string, Stat>>({});
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all(
        GAMES.filter((g) => !g.solo).map((g) =>
          api<{ rooms: { players: number; phase: string; solo?: boolean }[] }>(`/api/${g.slug}/rooms`)
            .then((d) => {
              const rooms = d.rooms.filter((r) => !r.solo);
              return [g.slug, { rooms: rooms.length, players: rooms.reduce((n, r) => n + r.players, 0), playing: rooms.filter((r) => r.phase !== "lobby" && r.phase !== "end").length }] as const;
            })
            .catch(() => [g.slug, { rooms: 0, players: 0, playing: 0 }] as const),
        ),
      ).then((rows) => alive && setStats(Object.fromEntries(rows)));
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return stats;
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

export default function AdminHome() {
  const { session } = useSession();
  const stats = useStats();
  const [active, setActive] = useState(0);
  const [cat, setCat] = useState<Category | null>(null);
  /** jeux du rayon choisi */
  const ALL = useMemo(() => EVERY.filter((g) => !cat || g.category === cat), [cat]);
  const n = ALL.length;

  useEffect(() => {
    try {
      const i = EVERY.findIndex((g) => g.slug === localStorage.getItem(LAST_KEY));
      if (i > 0) setActive(i);
    } catch {}
  }, []);

  const go = useCallback(
    (i: number) => {
      const k = ((i % n) + n) % n;
      setActive(k);
      try {
        localStorage.setItem(LAST_KEY, ALL[k].slug);
      } catch {}
    },
    [n, ALL],
  );

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") go(active + 1);
      if (e.key === "ArrowLeft") go(active - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, go]);

  // molette : un jeu par cran (au plus un tous les 350 ms)
  const [wheelAt, setWheelAt] = useState(0);
  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 12 || Date.now() - wheelAt < 350) return;
    setWheelAt(Date.now());
    go(active + (d > 0 ? 1 : -1));
  };

  /** change de rayon en gardant, si possible, le jeu au centre */
  const pickCat = (c: Category | null) => {
    const slug = ALL[active]?.slug;
    setCat(c);
    setActive(Math.max(0, EVERY.filter((g) => !c || g.category === c).findIndex((g) => g.slug === slug)));
  };

  /** position d'un jeu par rapport au jeu au centre (−2 … 2), en tournant */
  const offset = (i: number) => {
    let d = i - active;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };

  return (
    <AdminGate>
      <div className="fm-home">
        <header className="fm-head">
          <div>
            <h1>Mes jeux</h1>
            <p className="muted">Choisis un jeu pour créer et piloter ses salles.</p>
          </div>
          <div className="row">
            {session?.admin && <Link className="btn small" href="/admin/stats">📊 Tableau de bord</Link>}
            {session?.admin && <Link className="btn small" href="/admin/joueurs">👤 Stats par joueur</Link>}
            {session?.admin && <Link className="btn small" href="/admin/jeux">🎮 Stats par jeu</Link>}
            {session?.admin && <Link className="btn small" href="/admin/avis">💬 Avis</Link>}
            <Link className="btn small" href="/admin/classement">🏆 Classement</Link>
            {session?.admin && <Link className="btn secondary small" href="/admin/classes">👥 Classes & élèves inscrits</Link>}
            <SiteQr />
          </div>
        </header>

        <section className="fm-stage" onWheel={onWheel} aria-roledescription="carrousel" aria-label="Jeux">
          <button className="fm-arrow left" aria-label="Jeu précédent" onClick={() => go(active - 1)}>‹</button>
          {ALL.map((g, i) => {
            const d = offset(i);
            const dev = isDev(g.slug);
            const s = stats[g.slug];
            const center = d === 0;
            return (
              <article
                key={g.slug}
                className={`fm-card ${center ? "active" : ""}`}
                style={{ "--d": d, zIndex: 10 - Math.abs(d), visibility: Math.abs(d) > 2 ? "hidden" : undefined } as React.CSSProperties}
                aria-hidden={!center}
                onClick={() => !center && go(i)}
              >
                <div className="fm-art">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {g.image ? <img src={g.image} alt="" /> : <span>{g.emoji}</span>}
                </div>
                <div className="fm-info">
                  <span className="badge gold">{dev ? "🛠️ En développement" : g.subject}</span>
                  <h2>{g.name}</h2>
                  <p className="fm-short">{g.short}</p>
                  <p className="fm-desc">{g.description}</p>
                  <div className="fm-stats">
                    {dev ? (
                      <span className="muted">Pas encore jouable (« Bientôt » sur l'accueil des élèves).</span>
                    ) : g.solo ? (
                      <span className="muted">{g.slug === "animalerie" ? "Jeu solo : chaque élève développe sa rue, avec sauvegarde et classement aux pièces gagnées." : g.slug === "toboggan" ? "Jeu solo : chaque élève bat ses records et dépense ses pièces, classement à la distance." : "Jeu solo : chaque élève joue de son côté, classement par temps."}</span>
                    ) : isLive(g.slug) ? (
                      <span className="muted">Jeu en direct : les élèves créent leurs salles, tu suis les parties en écran de classe.</span>
                    ) : !s ? (
                      <span className="muted">…</span>
                    ) : s.rooms === 0 ? (
                      <span className="muted">Aucune salle ouverte</span>
                    ) : (
                      <>
                        <span><b>{plural(s.rooms, "salle")}</b> ouverte{s.rooms > 1 ? "s" : ""}</span>
                        <span><b>{plural(s.players, "joueur")}</b></span>
                        {s.playing > 0 && <span className="live">● {plural(s.playing, "partie")} en cours</span>}
                      </>
                    )}
                  </div>
                  {dev ? (
                    <button className="btn fm-go" disabled>En cours de développement</button>
                  ) : (
                    <Link className="btn fm-go" href={`/admin/${g.slug}`} tabIndex={center ? 0 : -1}>{g.solo ? "Voir le classement →" : isLive(g.slug) ? "Suivre les parties →" : "Gérer les salles →"}</Link>
                  )}
                </div>
              </article>
            );
          })}
          <button className="fm-arrow right" aria-label="Jeu suivant" onClick={() => go(active + 1)}>›</button>
        </section>

        <div className="fm-foot">
        <div className="gm-cats" role="group" aria-label="Type de jeu">
          <button type="button" aria-pressed={cat === null} onClick={() => pickCat(null)}><i aria-hidden="true">✨</i>Tous</button>
          {CATEGORIES.map((c) => <button key={c.key} type="button" aria-pressed={cat === c.key} onClick={() => pickCat(c.key)}><i aria-hidden="true">{c.emoji}</i>{c.fr}</button>)}
        </div>
        <nav className="fm-strip" aria-label="Tous les jeux">
          {ALL.map((g, i) => {
            const s = stats[g.slug];
            return (
              <button key={g.slug} className={`fm-mini ${i === active ? "active" : ""}`} aria-current={i === active} onClick={() => go(i)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {g.image ? <img src={g.image} alt="" /> : <span className="fm-mini-emoji">{g.emoji}</span>}
                <span className="fm-mini-name">{g.name}{isDev(g.slug) && " 🛠️"}</span>
                {!!s?.rooms && <span className="fm-mini-count" title={`${plural(s.rooms, "salle")} ouverte(s)`}>{s.rooms}</span>}
              </button>
            );
          })}
        </nav>
        </div>
      </div>
    </AdminGate>
  );
}

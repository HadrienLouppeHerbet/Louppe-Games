"use client";
/** Stats par jeu : on choisit un jeu, la page montre les chiffres qui ont un sens pour lui (lib/gameStats.ts). */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AdminTabs from "@/components/AdminTabs";
import { api } from "@/lib/client";
import { isSoon, PLAYED_GAMES } from "@/lib/games";
import type { GameStats, Panel } from "@/lib/gameStats";
import "../stats/stats.css";
import "./jeux.css";

const info = (slug: string) => PLAYED_GAMES.find((g) => g.slug === slug)!;

export default function AdminGames() {
  return <AdminGate adminOnly><Suspense fallback={<p className="muted pulse">Chargement…</p>}><Games /></Suspense></AdminGate>;
}

function Icon({ slug }: { slug: string }) {
  const g = info(slug);
  // eslint-disable-next-line @next/next/no-img-element
  return g.image ? <img src={g.image} alt="" /> : <span aria-hidden>{g.emoji}</span>;
}

function Games() {
  const router = useRouter(), asked = useSearchParams().get("jeu");
  const [games, setGames] = useState<GameStats[] | null>(null), [err, setErr] = useState("");
  useEffect(() => { api<{ games: GameStats[] }>("/api/admin/jeux").then((d) => setGames([...d.games].sort((a, b) => b.games - a.games)), (e: Error) => setErr(e.message)); }, []);
  const g = games?.find((x) => x.slug === asked) ?? games?.[0];
  return (
    <div className="st">
      <AdminTabs />
      <header className="st-hero">
        <div className="st-hero-in">
          <div>
            <div className="st-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/admin-stats/deco-sparkle.webp" alt="" />
              LOUPPE GAMES <span>|</span> <Link href="/admin">Espace formateur</Link>
            </div>
            <h1>Stats par jeu</h1>
            <div className="st-period">{g ? info(g.slug).name : "Choisis un jeu"}</div>
          </div>
        </div>
      </header>
      <main className="st-body">
        {err && <div className="error">{err}</div>}
        {!games && !err && <p className="muted pulse">Chargement…</p>}
        {games && g && (
          <>
            <nav className="st-pane pg-pick" aria-label="Jeu">
              {games.map((x) => (
                <button key={x.slug} className={x === g ? "on" : ""} aria-pressed={x === g} onClick={() => router.replace(`/admin/jeux?jeu=${x.slug}`, { scroll: false })}>
                  <Icon slug={x.slug} /> {info(x.slug).name} <small>{x.games}</small>
                </button>
              ))}
            </nav>
            <Game g={g} />
          </>
        )}
      </main>
    </div>
  );
}

function Game({ g }: { g: GameStats }) {
  return (
    <>
      {g.games === 0 && (
        <section className="st-pane st-empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/themes/boutique/d2.webp" alt="" />
          <h2>{isSoon(g.slug) ? "Ce jeu n'est pas encore ouvert" : "Aucune partie pour l'instant"}</h2>
          <p className="muted">Les chiffres apparaîtront dès que des élèves y joueront.</p>
        </section>
      )}
      {g.games > 0 && (
        <section className="st-tiles">
          {g.tiles.map((t) => (
            <div key={t.label} className="st-pane st-tile">
              <span className="pg-icon" aria-hidden>{t.icon}</span>
              <div>
                <div className="st-tile-label">{t.label}</div>
                <div className="st-tile-value pg-value">{t.value}</div>
                {t.sub && <div className="pg-sub">{t.sub}</div>}
              </div>
            </div>
          ))}
        </section>
      )}
      {g.panels.length > 0 && <div className="pg-panels">{g.panels.map((p) => <Bars key={p.title} p={p} />)}</div>}
      {g.since && <p className="st-note">Parties jouées depuis le {new Date(g.since).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}. Les parties des formateurs ne sont pas comptées.</p>}
    </>
  );
}

function Bars({ p }: { p: Panel }) {
  return (
    <section className="st-pane pg-panel">
      <div className="st-head"><h2>{p.title}</h2></div>
      {p.note && <p className="pg-sub">{p.note}</p>}
      {p.lines.map((l) => (
        <div key={l.name} className="st-game">
          <div className="st-game-mid">
            <div className="st-game-name">{l.name} {l.sub && <small>{l.sub}</small>}</div>
            <div className="st-track"><div style={{ width: `${Math.min(100, Math.max(0, l.part * 100))}%` }} /></div>
          </div>
          <b>{l.value}</b>
        </div>
      ))}
    </section>
  );
}

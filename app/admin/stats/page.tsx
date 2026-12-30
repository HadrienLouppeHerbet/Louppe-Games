"use client";
/**
 * Tableau de bord du formateur, style « hall des records » (images : public/admin-stats, faites avec ChatGPT) :
 * fréquentation sur 7 ou 30 jours, jeux les plus joués, élèves qui jouent le plus (parties, jours, temps par jour).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AdminTabs from "@/components/AdminTabs";
import { api } from "@/lib/client";
import { PLAYED_GAMES } from "@/lib/games";
import type { Dashboard, Period, StudentStat } from "@/lib/dashboard";
import type { ThemeStats } from "@/lib/themeStats";
import { DEFAULT_THEME, THEMES } from "@/lib/themes";
import "./stats.css";

const IMG = "/admin-stats/";
const date = (day: string) => new Date(day + "T12:00:00Z");
const fmt = (day: string, o: Intl.DateTimeFormatOptions) => date(day).toLocaleDateString("fr-FR", { timeZone: "UTC", ...o });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const game = (slug: string | null) => PLAYED_GAMES.find((g) => g.slug === slug);
const nb = (n: number) => n.toLocaleString("fr-FR");

export default function AdminStats() {
  return (
    <AdminGate adminOnly>
      <Stats />
    </AdminGate>
  );
}

function Stats() {
  const [data, setData] = useState<(Dashboard & { themes: ThemeStats }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [month, setMonth] = useState(false);
  useEffect(() => {
    api<Dashboard & { themes: ThemeStats }>("/api/admin/stats").then(setData, (e: Error) => setErr(e.message));
  }, []);
  const p = data ? (month ? data.month : data.week) : null;
  return (
    <div className="st">
      <AdminTabs />
      <header className="st-hero">
        <div className="st-hero-in">
          <div>
            <div className="st-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={IMG + "deco-sparkle.webp"} alt="" />
              LOUPPE GAMES <span>|</span> <Link href="/admin">Espace formateur</Link>
            </div>
            <h1>Tableau de bord</h1>
            {p && p.days.length > 0 && (
              <div className="st-period">
                Du {fmt(p.days[0].day, { day: "numeric", month: month ? "long" : undefined })} au {fmt(p.days.at(-1)!.day, { day: "numeric", month: "long", year: "numeric" })}
              </div>
            )}
          </div>
          <div className="st-range" role="radiogroup" aria-label="Période">
            <button role="radio" aria-checked={!month} className={!month ? "on" : ""} onClick={() => setMonth(false)}>7 jours</button>
            <button role="radio" aria-checked={month} className={month ? "on" : ""} onClick={() => setMonth(true)}>30 jours</button>
          </div>
        </div>
      </header>
      <main className="st-body">
        {err && <div className="error">{err}</div>}
        {!p && !err && <p className="muted pulse">Chargement…</p>}
        {p && <Board p={p} month={month} since={data!.since} />}
        {data && <Themes s={data.themes} />}
      </main>
    </div>
  );
}

function Board({ p, month, since }: { p: Period; month: boolean; since: string | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const [byTime, setByTime] = useState(false);
  useEffect(() => setHover(null), [month]);
  const max = Math.max(1, ...p.days.map((d) => d.players));
  const peak = p.best ? p.days.findIndex((d) => d.day === p.best!.day) : -1;
  const shown = hover ?? (peak >= 0 ? peak : null);
  const measuredLate = since && since > p.days[0].day;
  const students = [...p.students].sort((a, b) => (byTime ? (b.minutes ?? -1) - (a.minutes ?? -1) : 0) || b.games - a.games);
  const tiles = [
    { icon: "icon-players", label: "Joueurs différents", value: nb(p.players) },
    { icon: "icon-games", label: "Parties jouées", value: nb(p.games) },
    { icon: "icon-time", label: "Temps moyen par jour", value: p.minutes === null ? "—" : `${p.minutes} min` },
    { icon: "icon-day", label: "Jour le plus actif", value: p.best ? cap(fmt(p.best.day, month ? { weekday: "short", day: "numeric" } : { weekday: "long" })) : "—", gold: true },
  ];
  if (p.players === 0)
    return (
      <section className="st-pane st-empty">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/themes/boutique/d2.webp" alt="" />
        <h2>Pas encore de partie sur cette période</h2>
        <p className="muted">Les chiffres apparaîtront dès que des élèves inscrits joueront.</p>
      </section>
    );
  return (
    <>
      <section className="st-tiles">
        {tiles.map((k) => (
          <div key={k.icon} className="st-pane st-tile">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={IMG + k.icon + ".webp"} alt="" />
            <div>
              <div className="st-tile-label">{k.label}</div>
              <div className={`st-tile-value ${k.gold ? "gold" : ""}`}>{k.value}</div>
            </div>
          </div>
        ))}
      </section>
      {measuredLate && (
        <p className="st-note">Temps passé sur le site : mesuré depuis le {fmt(since!, { weekday: "long", day: "numeric", month: "long" })}.</p>
      )}

      <div className="st-row">
        <section className="st-pane st-chart">
          <div className="st-head">
            <h2>Joueurs par jour</h2>
            {shown !== null && (
              <span className="st-chip">
                {shown === peak ? "✦ Pic : " : ""}
                {fmt(p.days[shown].day, { weekday: "long", day: "numeric", month: "long" })} · {p.days[shown].players} joueur{p.days[shown].players > 1 ? "s" : ""} · {p.days[shown].games} partie{p.days[shown].games > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <div className={`st-bars ${month ? "dense" : ""}`} onMouseLeave={() => setHover(null)}>
            {p.days.map((d, i) => (
              <button
                key={d.day}
                className={`st-bar ${i === peak ? "peak" : ""} ${i === hover ? "on" : ""}`}
                aria-label={`${fmt(d.day, { weekday: "long", day: "numeric", month: "long" })} : ${d.players} joueurs, ${d.games} parties`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onClick={() => setHover(i)}
              >
                {(!month || i === peak || i === hover) && d.players > 0 && <span className="st-num">{d.players}</span>}
                <span className="st-fill" style={{ height: `${Math.max(1.5, (d.players / max) * 76)}%` }} />
              </button>
            ))}
          </div>
          <div className={`st-days ${month ? "dense" : ""}`}>
            {p.days.map((d, i) => (
              <span key={d.day} className={i === peak ? "peak" : ""}>
                {month ? (i % 5 === 0 || i === p.days.length - 1 ? date(d.day).getUTCDate() : "") : cap(fmt(d.day, { weekday: "short", day: "numeric" }))}
              </span>
            ))}
          </div>
        </section>

        <section className="st-pane st-games">
          <div className="st-head">
            <h2>Jeux les plus joués</h2>
            <span className="st-sub">Parties</span>
          </div>
          {p.byGame.length === 0 && <p className="muted">Aucune partie sur cette période.</p>}
          {p.byGame.map((g, i) => {
            const info = game(g.game);
            return (
              <div key={g.game} className={`st-game ${i === 0 ? "first" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {info?.image ? <img src={info.image} alt="" /> : <span className="st-game-emoji">{info?.emoji ?? "🎮"}</span>}
                <div className="st-game-mid">
                  <div className="st-game-name">
                    {info?.name ?? g.game} <small>{g.players} joueur{g.players > 1 ? "s" : ""}</small>
                  </div>
                  <div className="st-track">
                    <div style={{ width: `${(g.games / p.byGame[0].games) * 100}%` }} />
                  </div>
                </div>
                <b>{nb(g.games)}</b>
              </div>
            );
          })}
        </section>
      </div>

      <section className="st-pane st-rank">
        <div className="st-head">
          <div className="st-title">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={IMG + "crown.webp"} alt="" />
            <h2>Classement des élèves</h2>
          </div>
          <div className="st-sort">
            <span className="st-sub">Classer par</span>
            <button className={!byTime ? "on" : ""} aria-pressed={!byTime} onClick={() => setByTime(false)}>Parties</button>
            <button className={byTime ? "on" : ""} aria-pressed={byTime} onClick={() => setByTime(true)}>Temps / jour</button>
          </div>
        </div>
        <div className="st-scroll">
          <table>
            <thead>
              <tr>
                <th>Rang</th>
                <th>Élève</th>
                <th>Classe</th>
                <th className="num">Parties</th>
                <th className="num">Jours actifs</th>
                <th className="num">Temps moyen / jour</th>
                <th>Jeu préféré</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => (
                <Row key={s.id} s={s} i={i} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** Thèmes du site choisis par les joueurs (hors thème par défaut) : inscrits et invités. */
function Themes({ s }: { s: ThemeStats }) {
  const rows = THEMES.map((t) => ({ ...t, m: s.members[t.id], g: s.guests[t.id] })).sort((a, b) => b.m + b.g - a.m - a.g);
  const total = rows.reduce((n, r) => n + r.m + r.g, 0);
  const max = Math.max(1, ...rows.map((r) => r.m + r.g));
  return (
    <section className="st-pane st-themes">
      <div className="st-head">
        <h2>Thèmes choisis par les joueurs</h2>
        <span className="st-chip">{total === 0 ? "Aucun choix pour l'instant" : `${nb(total)} choix`}</span>
      </div>
      <div className="st-theme-list">
        {rows.map((r) => (
          <div key={r.id} className="st-theme">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/themes/${r.id}/apercu.webp`} alt="" />
            <div className="st-game-mid">
              <div className="st-game-name">{r.fr} <small>{r.m} inscrit{r.m > 1 ? "s" : ""}, {r.g} invité{r.g > 1 ? "s" : ""}</small></div>
              <div className="st-track"><div style={{ width: `${((r.m + r.g) / max) * 100}%` }} /></div>
            </div>
            <b>{nb(r.m + r.g)}<small>{total ? `${Math.round(((r.m + r.g) / total) * 100)} %` : ""}</small></b>
          </div>
        ))}
      </div>
      <p className="st-note">
        Seuls les joueurs qui ont choisi eux-mêmes un thème sont comptés. {s.untouched > 0 && <>{nb(s.untouched)} inscrit{s.untouched > 1 ? "s n'ont" : " n'a"} encore rien choisi et {s.untouched > 1 ? "voient" : "voit"} « {THEMES.find((t) => t.id === DEFAULT_THEME)!.fr} », le thème par défaut. </>}
        La classe Formateur n'est pas comptée.
      </p>
    </section>
  );
}

const MEDALS = ["medal-gold", "medal-silver", "medal-bronze"];

function Row({ s, i }: { s: StudentStat; i: number }) {
  const fav = game(s.fav);
  return (
    <tr className={i === 0 ? "first" : ""}>
      <td className="st-rk">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {i < 3 ? <img src={IMG + MEDALS[i] + ".webp"} alt={`${i + 1}${i ? "e" : "er"}`} /> : <span>{i + 1}</span>}
      </td>
      <td className="st-name">
        <Link href={`/admin/joueurs?id=${s.id}`} title="Voir ses statistiques">{s.name}</Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {i === 0 && <img src={IMG + "crown.webp"} alt="" />}
      </td>
      <td className="muted">{s.classe}</td>
      <td className="num strong">{s.games}</td>
      <td className="num">{s.days}</td>
      <td className="num strong">{s.minutes === null ? "—" : `${s.minutes} min`}</td>
      <td>
        {fav ? (
          <span className="st-fav">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {fav.image && <img src={fav.image} alt="" />}
            {fav.name}
          </span>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
    </tr>
  );
}

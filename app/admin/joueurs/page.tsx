"use client";
/**
 * Statistiques par joueur, pour le formateur : recherche d'un élève inscrit, puis sa page (points et rangs,
 * activité sur 30 jours, jours et heures de jeu, résultats, chaque jeu, Échecs, Dog Shepherd, dernières parties).
 * Même style que le tableau de bord (stats.css, images dans public/admin-stats).
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AdminTabs from "@/components/AdminTabs";
import AvatarView from "@/components/AvatarView";
import { api } from "@/lib/client";
import { PLAYED_GAMES } from "@/lib/games";
import type { HistoryEntry } from "@/lib/history";
import type { PlayerListItem, PlayerStats } from "@/lib/playerStats";
import { isSolo } from "@/lib/soloGame";
import "../stats/stats.css";
import "./joueurs.css";

const IMG = "/admin-stats/";
const game = (slug: string | null) => PLAYED_GAMES.find((g) => g.slug === slug);
const nb = (n: number) => n.toLocaleString("fr-FR");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDay = (day: string, o: Intl.DateTimeFormatOptions) => new Date(day + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", ...o });
const fmtAt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString("fr-FR", { timeZone: "Europe/Paris", ...o });
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ord = (n: number) => (n === 1 ? "er" : "e");
const WEEK = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const RESULT = { win: "🏆 Gagné", draw: "🤝 Égalité", lose: "Perdu" } as const;
const MODE = { facile: "Facile", normal: "Normal", difficile: "Difficile" } as const;

export default function AdminPlayers() {
  return (
    <AdminGate adminOnly>
      <Suspense fallback={<p className="muted pulse">Chargement…</p>}>
        <Players />
      </Suspense>
    </AdminGate>
  );
}

function Players() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [list, setList] = useState<PlayerListItem[] | null>(null);
  const [data, setData] = useState<PlayerStats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<{ players: PlayerListItem[] }>("/api/admin/joueur").then((d) => setList(d.players), (e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    setData(null);
    setErr(null);
    if (id) api<PlayerStats>(`/api/admin/joueur?id=${encodeURIComponent(id)}`).then(setData, (e: Error) => setErr(e.message));
  }, [id]);
  const open = (pid: string | null) => router.push(pid ? `/admin/joueurs?id=${pid}` : "/admin/joueurs", { scroll: false });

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
            <h1>Stats par joueur</h1>
            <div className="st-period">{data ? `${data.name} · ${data.classe}` : "Cherche un élève par son nom ou sa classe"}</div>
          </div>
          <Search list={list} onPick={open} />
        </div>
      </header>
      <main className="st-body">
        {err && <div className="error">{err}</div>}
        {!id && list && <Welcome list={list} onPick={open} />}
        {id && !data && !err && <p className="muted pulse">Chargement…</p>}
        {data && <Player p={data} />}
      </main>
    </div>
  );
}

/* --------------------------------- recherche --------------------------------- */

function Search({ list, onPick }: { list: PlayerListItem[] | null; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [focus, setFocus] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const found = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!list || !words.length) return [];
    return list.filter((p) => words.every((w) => norm(`${p.name} ${p.classe}`).includes(w))).slice(0, 8);
  }, [q, list]);
  useEffect(() => setSel(0), [q]);
  const pick = (p: PlayerListItem) => {
    onPick(p.id);
    setQ("");
    box.current?.blur();
  };
  return (
    <div className="pj-search" role="search">
      <input
        ref={box}
        type="search"
        placeholder={list ? `🔍 Chercher parmi ${list.length} élèves…` : "Chargement…"}
        aria-label="Chercher un élève"
        aria-expanded={focus && found.length > 0}
        aria-controls="pj-found"
        role="combobox"
        aria-autocomplete="list"
        value={q}
        disabled={!list}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, found.length - 1)));
          else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
          else if (e.key === "Enter" && found[sel]) pick(found[sel]);
          else if (e.key === "Escape") setQ("");
        }}
      />
      {focus && q.trim() && (
        <ul id="pj-found" className="pj-found" role="listbox">
          {found.length === 0 && <li className="muted pj-none">Aucun élève trouvé</li>}
          {found.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === sel}>
              <button className={i === sel ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setSel(i)}>
                <b>{p.name}</b>
                <span>{p.classe}</span>
                <small>{p.games ? `${p.games} partie${p.games > 1 ? "s" : ""}` : "aucune partie"}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Welcome({ list, onPick }: { list: PlayerListItem[]; onPick: (id: string) => void }) {
  const top = [...list].sort((a, b) => b.games - a.games).filter((p) => p.games > 0).slice(0, 12);
  return (
    <section className="st-pane st-empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/themes/boutique/d2.webp" alt="" />
      <h2>Choisis un élève</h2>
      <p className="muted">Tape son prénom, son nom ou sa classe dans la recherche en haut.</p>
      {top.length > 0 && (
        <>
          <p className="st-sub">Ou un des plus actifs :</p>
          <div className="pj-chips">
            {top.map((p) => (
              <button key={p.id} onClick={() => onPick(p.id)}>
                {p.name} <small>{p.classe}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------- page d'un élève ------------------------------- */

function Player({ p }: { p: PlayerStats }) {
  const s = p.summary;
  const tiles = [
    { icon: "crown", label: "Points · tous les jeux", value: nb(p.total), sub: p.rank ? `${p.rank}${ord(p.rank)} sur ${p.of} · ${p.classRank}${ord(p.classRank ?? 0)} de sa classe` : "pas encore classé", gold: true },
    { icon: "icon-games", label: "Parties jouées", value: nb(s.total), sub: `dont ${p.counted} au classement` },
    { icon: "medal-gold", label: "Victoires à plusieurs", value: nb(s.multi.wins), sub: tallySub(s.multi), gold: s.multi.wins > 0 },
    { icon: "medal-silver", label: "Victoires en solo", value: nb(s.solo.wins), sub: tallySub(s.solo) },
    { icon: "icon-time", label: "Temps moyen par jour", value: s.avgMinutes === null ? "—" : `${s.avgMinutes} min`, sub: s.totalMinutes ? `${hm(s.totalMinutes)} en 30 jours` : "30 derniers jours" },
    { icon: "icon-day", label: "Jours actifs", value: `${s.activeDays} / 30`, sub: "joué ou venu sur le site" },
  ];
  return (
    <>
      <section className="st-pane pj-id">
        {p.avatar ? <AvatarView avatar={p.avatar} size={110} /> : <span className="pj-noav">{p.name.charAt(0)}</span>}
        <div className="pj-id-txt">
          <h2>{p.name}</h2>
          <div className="pj-meta">
            <span>👥 {p.classe || "sans classe"}</span>
            <span>📝 Inscrit le {fmtAt(p.createdAt, { day: "numeric", month: "long", year: "numeric" })}</span>
            {s.first && <span>🎮 1re partie : {fmtAt(s.first, { day: "numeric", month: "long" })}</span>}
            {s.last && <span>🕒 Dernière partie : {ago(s.last)}</span>}
          </div>
        </div>
        {p.chess !== null && (
          <div className="pj-badge">
            <small>Cote aux échecs</small>
            <b>♞ {p.chess}</b>
          </div>
        )}
      </section>

      <section className="st-tiles">
        {tiles.map((k) => (
          <div key={k.label} className="st-pane st-tile">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={IMG + k.icon + ".webp"} alt="" />
            <div>
              <div className="st-tile-label">{k.label}</div>
              <div className={`st-tile-value pj-val ${k.gold ? "gold" : ""}`}>{k.value}</div>
              <div className="pj-tile-sub">{k.sub}</div>
            </div>
          </div>
        ))}
      </section>

      {s.total === 0 && s.totalMinutes === 0 ? (
        <section className="st-pane st-empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/themes/boutique/d2.webp" alt="" />
          <h2>Pas encore de partie</h2>
          <p className="muted">Les statistiques apparaîtront dès que {p.name} aura joué.</p>
        </section>
      ) : (
        <>
          <div className="st-row">
            <Activity p={p} />
            <Results p={p} />
          </div>
          <div className="st-row">
            <Spread title="Jours de la semaine" values={s.weekdays} labels={WEEK} />
            <Spread title="Heures de jeu" values={s.hours} labels={s.hours.map((_, h) => `${h}h`)} trim />
          </div>
          <Games p={p} />
          {p.dog && <Dog p={p} />}
          <Recent list={s.recent} />
        </>
      )}
      <p className="st-note">Parties : les 100 dernières de l&apos;élève (contre les robots comprises). Temps et jours actifs : les 30 derniers jours.</p>
    </>
  );
}

const tallySub = (t: PlayerStats["summary"]["solo"]) =>
  t.games ? `sur ${t.games} partie${t.games > 1 ? "s" : ""} · ${t.winRate} %` : "aucune partie";

const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`);

function ago(t: number) {
  const d = Math.floor((Date.now() - t) / 86400_000);
  const when = fmtAt(t, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  if (d <= 0) return `aujourd'hui (${fmtAt(t, { hour: "2-digit", minute: "2-digit" })})`;
  if (d === 1) return `hier · ${when}`;
  return `il y a ${d} jours · ${when}`;
}

function Activity({ p }: { p: PlayerStats }) {
  const [minutes, setMinutes] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const days = p.summary.days;
  const val = (d: (typeof days)[number]) => (minutes ? d.minutes : d.games);
  const max = Math.max(1, ...days.map(val));
  const peak = days.reduce((b, d, i) => (val(d) > 0 && (b < 0 || val(d) >= val(days[b])) ? i : b), -1);
  const shown = hover ?? (peak >= 0 ? peak : null);
  return (
    <section className="st-pane st-chart">
      <div className="st-head">
        <h2>Activité sur 30 jours</h2>
        <div className="st-sort">
          <button className={!minutes ? "on" : ""} aria-pressed={!minutes} onClick={() => setMinutes(false)}>Parties</button>
          <button className={minutes ? "on" : ""} aria-pressed={minutes} onClick={() => setMinutes(true)}>Minutes</button>
        </div>
      </div>
      <div className="pj-chip-line">
        {shown !== null && (
          <span className="st-chip">
            {shown === peak ? "✦ Pic : " : ""}
            {fmtDay(days[shown].day, { weekday: "long", day: "numeric", month: "long" })} · {days[shown].games} partie{days[shown].games > 1 ? "s" : ""} · {days[shown].minutes} min
          </span>
        )}
      </div>
      <div className="st-bars dense" onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => (
          <button
            key={d.day}
            className={`st-bar ${i === peak ? "peak" : ""} ${i === hover ? "on" : ""}`}
            aria-label={`${fmtDay(d.day, { weekday: "long", day: "numeric", month: "long" })} : ${d.games} parties, ${d.minutes} minutes`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
          >
            {(i === peak || i === hover) && val(d) > 0 && <span className="st-num">{val(d)}</span>}
            <span className="st-fill" style={{ height: `${val(d) ? Math.max(3, (val(d) / max) * 76) : 1.5}%` }} />
          </button>
        ))}
      </div>
      <div className="st-days dense">
        {days.map((d, i) => (
          <span key={d.day} className={i === peak ? "peak" : ""}>{i % 5 === 0 || i === days.length - 1 ? new Date(d.day + "T12:00:00Z").getUTCDate() : ""}</span>
        ))}
      </div>
    </section>
  );
}

function Results({ p }: { p: PlayerStats }) {
  const s = p.summary;
  const parts = [
    { k: "win", label: "Victoires", n: s.results.win },
    { k: "draw", label: "Égalités", n: s.results.draw },
    { k: "lose", label: "Défaites", n: s.results.lose },
  ];
  const best = s.bestGame;
  const fav = s.games[0];
  const favInfo = game(fav?.game ?? null);
  return (
    <section className="st-pane st-games">
      <div className="st-head">
        <h2>Résultats</h2>
        <span className="st-sub">{s.total} parties</span>
      </div>
      <div className="pj-split" aria-label={parts.map((x) => `${x.label} : ${x.n}`).join(", ")}>
        {parts.map((x) => x.n > 0 && <div key={x.k} className={`pj-${x.k}`} style={{ flex: x.n }} />)}
      </div>
      <div className="pj-legend">
        {parts.map((x) => (
          <span key={x.k}>
            <i className={`pj-${x.k}`} /> {x.label} <b>{x.n}</b>
          </span>
        ))}
      </div>
      <div className="pj-modes">
        {([["👥 À plusieurs", s.multi], ["🤖 En solo", s.solo]] as const).map(([label, t]) => (
          <div key={label}>
            <small>{label}</small>
            <b>
              <span className="gold">{t.wins}</span> victoire{t.wins > 1 ? "s" : ""} <span className="muted">/ {t.games}</span>
            </b>
            <div className="st-track">
              <div style={{ width: `${t.winRate ?? 0}%` }} />
            </div>
            <span>
              {t.games ? `${t.winRate} % · ${t.draws} nulle${t.draws > 1 ? "s" : ""} · ${t.losses} perdue${t.losses > 1 ? "s" : ""}` : "aucune partie"}
            </span>
          </div>
        ))}
      </div>
      <div className="pj-facts">
        <div>
          <small>Meilleure série</small>
          <b>{s.bestStreak} victoire{s.bestStreak > 1 ? "s" : ""}</b>
          <span>{s.streak > 1 ? `en cours : ${s.streak} d'affilée 🔥` : "d'affilée, solo compris"}</span>
        </div>
        {favInfo && (
          <div>
            <small>Jeu préféré</small>
            <b>
              {favInfo.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={favInfo.image} alt="" />
              ) : (
                favInfo.emoji
              )}{" "}
              {favInfo.name}
            </b>
            <span>{fav.played} partie{fav.played > 1 ? "s" : ""}</span>
          </div>
        )}
        {best && (
          <div>
            <small>Plus grosse partie</small>
            <b className="gold">+{best.points} pts</b>
            <span>
              {game(best.game)?.name ?? best.game} · {fmtAt(best.at, { day: "numeric", month: "short" })}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

/** Petit histogramme (jours de la semaine, heures) ; `trim` : seulement de la première à la dernière valeur non nulle. */
function Spread({ title, values, labels, trim }: { title: string; values: number[]; labels: string[]; trim?: boolean }) {
  let from = 0,
    to = values.length - 1;
  if (trim) {
    while (from < to && !values[from]) from++;
    while (to > from && !values[to]) to--;
  }
  const v = values.slice(from, to + 1);
  const l = labels.slice(from, to + 1);
  const max = Math.max(1, ...v);
  const top = v.indexOf(Math.max(...v));
  return (
    <section className="st-pane pj-spread">
      <div className="st-head">
        <h2>{title}</h2>
        {v[top] > 0 && <span className="st-chip">✦ Surtout : {trim ? `${l[top]} – ${from + top + 1}h` : l[top]}</span>}
      </div>
      <div className="st-bars pj-mini">
        {v.map((n, i) => (
          <div key={i} className={`st-bar ${i === top && n > 0 ? "peak" : ""}`} title={`${l[i]} : ${n} partie${n > 1 ? "s" : ""}`}>
            {n > 0 && <span className="st-num">{n}</span>}
            <span className="st-fill" style={{ height: `${n ? Math.max(3, (n / max) * 72) : 1.5}%` }} />
          </div>
        ))}
      </div>
      <div className="st-days pj-mini-days">
        {l.map((x, i) => (
          <span key={i} className={i === top && v[i] > 0 ? "peak" : ""}>{x}</span>
        ))}
      </div>
    </section>
  );
}

function Games({ p }: { p: PlayerStats }) {
  return (
    <section className="st-pane st-rank">
      <div className="st-head">
        <div className="st-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={IMG + "crown.webp"} alt="" />
          <h2>Jeu par jeu</h2>
        </div>
        <span className="st-sub">Rang : parmi les élèves classés dans ce jeu</span>
      </div>
      <div className="st-scroll">
        <table>
          <thead>
            <tr>
              <th>Jeu</th>
              <th className="num">Parties</th>
              <th className="num">Victoires</th>
              <th>Résultats</th>
              <th className="num">Place moyenne</th>
              <th className="num">Points</th>
              <th className="num">Rang</th>
              <th>Dernière fois</th>
            </tr>
          </thead>
          <tbody>
            {p.games.map((g, i) => {
              const info = game(g.game);
              const rate = g.played ? Math.round((g.wins / g.played) * 100) : null;
              return (
                <tr key={g.game} className={g.rank === 1 ? "first" : ""}>
                  <td>
                    <span className="st-fav">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {info?.image ? <img src={info.image} alt="" /> : <span>{info?.emoji ?? "🎮"}</span>}
                      <b>{info?.name ?? g.game}</b>
                    </span>
                  </td>
                  <td className="num strong">{g.played || "—"}</td>
                  <td className="num">{rate === null ? "—" : `${rate} %`}</td>
                  <td>
                    {g.played > 0 ? (
                      <span className="pj-wdl">
                        <span className="w">{g.wins}</span> / <span className="d">{g.draws}</span> / <span className="l">{g.losses}</span>
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="num">{g.avgPlace === null ? "—" : `${g.avgPlace.toLocaleString("fr-FR")}${ord(Math.round(g.avgPlace))}`}</td>
                  <td className="num strong">{g.pts === null ? "—" : g.game === "chess" ? `cote ${g.pts}` : nb(g.pts)}</td>
                  <td className="num">
                    {g.rank === null ? (
                      <span className="muted">—</span>
                    ) : (
                      <span className={g.rank <= 3 ? "pj-podium" : ""}>
                        {g.rank <= 3 ? ["🥇", "🥈", "🥉"][g.rank - 1] + " " : ""}
                        {g.rank}
                        {ord(g.rank)} <small className="muted">/ {g.of}</small>
                      </span>
                    )}
                  </td>
                  <td className="muted">{g.last ? fmtAt(g.last, { day: "numeric", month: "short" }) : "—"}</td>
                </tr>
              );
            })}
            {p.games.length === 0 && (
              <tr>
                <td colSpan={8} className="muted">Aucun jeu pour l&apos;instant.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="st-note pj-legend-note">Résultats : <span className="pj-wdl"><span className="w">gagnées</span> / <span className="d">nulles</span> / <span className="l">perdues</span></span></p>
    </section>
  );
}

function Dog({ p }: { p: PlayerStats }) {
  const info = game("dog-shepherd");
  return (
    <section className="st-pane">
      <div className="st-head">
        <div className="st-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {info?.image && <img src={info.image} alt="" className="pj-round" />}
          <h2>Dog Shepherd</h2>
        </div>
        <span className="st-sub">Cartes réussies sans perdre de brebis</span>
      </div>
      <div className="pj-dog">
        {p.dog!.map((m) => (
          <div key={m.mode} className={m.rank === 1 ? "first" : ""}>
            <small>{MODE[m.mode]}</small>
            <div className="st-track">
              <div style={{ width: `${(m.done / m.of) * 100}%` }} />
            </div>
            <b>
              {m.done} / {m.of} cartes
            </b>
            <span>{m.rank ? `${m.rank}${ord(m.rank)} · moyenne ${m.avgSeconds?.toLocaleString("fr-FR")} s` : m.done ? "pas encore classé" : "pas commencé"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Recent({ list }: { list: HistoryEntry[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 12);
  if (!list.length) return null;
  return (
    <section className="st-pane st-rank">
      <div className="st-head">
        <h2>Dernières parties</h2>
        <span className="st-sub">{list.length} dans l&apos;historique</span>
      </div>
      <div className="st-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Jeu</th>
              <th>Salle</th>
              <th className="num">Joueurs</th>
              <th>Résultat</th>
              <th>Détail</th>
              <th className="num">Points</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((h, i) => {
              const info = game(h.game);
              return (
                <tr key={`${h.at}-${i}`}>
                  <td className="muted">{cap(fmtAt(h.at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</td>
                  <td>
                    <span className="st-fav">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {info?.image ? <img src={info.image} alt="" /> : <span>{info?.emoji ?? "🎮"}</span>}
                      {info?.name ?? h.game}
                    </span>
                  </td>
                  <td className="muted">{h.room}</td>
                  <td className="num">{isSolo(h) ? <span className="muted">🤖 solo</span> : h.players}</td>
                  <td>
                    <span className={`pj-res ${h.result}`}>{RESULT[h.result]}</span>
                  </td>
                  <td className="muted">{h.detail ?? ""}{h.guests ? " · avec un invité" : ""}</td>
                  <td className="num strong">{h.points ? `+${h.points}` : <span className="muted">0</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {list.length > 12 && (
        <div className="pj-more">
          <button className="btn secondary small" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${list.length} parties`}</button>
        </div>
      )}
    </section>
  );
}

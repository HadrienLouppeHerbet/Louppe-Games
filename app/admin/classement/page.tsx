"use client";
/**
 * Classement vu par le formateur, dans le style du tableau de bord : tous les élèves inscrits (ou toutes les classes)
 * dans un seul tableau, pour tous les jeux ou un jeu choisi, filtrable par classe et par nom, exportable en CSV.
 * En « Tous les jeux », une colonne par jeu montre d'où viennent les points. Rappel des coefficients de chaque jeu.
 * Mêmes données et mêmes calculs que la page Classement des élèves (/api/classement, lib/leaderView.ts).
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AdminTabs from "@/components/AdminTabs";
import AvatarView from "@/components/AvatarView";
import { api } from "@/lib/client";
import { PLAYED_GAMES as GAMES } from "@/lib/games";
import { coefOf } from "@/lib/gameCoef";
import { ALL, avgPlace, CLASS_TOP, classRanking, studentRanking, type Stats } from "@/lib/leaderView";
import type { LeaderRow } from "@/lib/points";
import "../stats/stats.css";
import "./classement.css";

const IMG = "/admin-stats/";
const MEDALS = ["medal-gold", "medal-silver", "medal-bronze"];
const nb = (n: number) => n.toLocaleString("fr-FR");
const place = (s: Stats) => {
  const a = avgPlace(s);
  return a === null ? "—" : a.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
};
const gameName = (slug: string) => GAMES.find((g) => g.slug === slug)?.name ?? slug;

export default function AdminClassement() {
  return (
    <AdminGate>
      <Ranking />
    </AdminGate>
  );
}

function Ranking() {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [classes, setClassesView] = useState(false);
  const [game, setGame] = useState(ALL);
  const [classe, setClasse] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    api<{ rows: LeaderRow[] }>("/api/classement").then((d) => setRows(d.rows), (e: Error) => setErr(e.message));
  }, []);

  const classNames = useMemo(() => [...new Set((rows ?? []).map((r) => r.classe))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [rows]);
  /** jeux joués par au moins un élève : colonnes du tableau « Tous les jeux » */
  const played = useMemo(() => GAMES.filter((g) => (rows ?? []).some((r) => r.games[g.slug]?.games)), [rows]);

  // élèves : classement recalculé dans la classe choisie (1er de la classe…), puis recherche par nom sans changer les rangs
  const students = useMemo(() => {
    const list = studentRanking((rows ?? []).filter((r) => !classe || r.classe === classe), game);
    const q = query.trim().toLowerCase();
    return q ? list.filter((s) => s.name.toLowerCase().includes(q)) : list;
  }, [rows, classe, game, query]);
  const byId = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r])), [rows]);
  const classList = useMemo(() => classRanking(rows ?? [], game), [rows, game]);

  const where = game === ALL ? "tous les jeux" : gameName(game);
  const exportCsv = () => {
    const cell = (v: string | number) => (typeof v === "number" ? String(v) : `"${v.replace(/"/g, '""')}"`);
    const lines = classes
      ? [["Rang", "Classe", `Points par élève (${CLASS_TOP} meilleurs)`, "Points de la classe", "Élèves comptés", "Parties", "Victoires"],
        ...classList.map((c) => [c.rank, c.name, c.pts, c.total, c.students, c.games, c.wins])]
      : [["Rang", "Élève", "Classe", "Points", "Parties", "Victoires", "Classement moyen", ...(game === ALL ? played.map((g) => g.name) : [])],
        ...students.map((s) => [s.rank, s.name, s.classe, s.pts, s.games, s.wins, place(s), ...(game === ALL ? played.map((g) => byId.get(s.id)?.games[g.slug]?.pts ?? 0) : [])])];
    const csv = "﻿" + lines.map((l) => l.map(cell).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `classement-${classes ? "classes" : classe || "eleves"}-${game === ALL ? "tous-les-jeux" : game}.csv`.replace(/\s+/g, "-");
    a.click();
    URL.revokeObjectURL(a.href);
  };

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
            <h1>Classement</h1>
            <div className="st-period">{classes ? "Classes" : classe ? `Élèves · ${classe}` : "Tous les élèves inscrits"} · {where}</div>
          </div>
          <div className="st-range" role="radiogroup" aria-label="Vue">
            <button role="radio" aria-checked={!classes} className={!classes ? "on" : ""} onClick={() => setClassesView(false)}>Élèves</button>
            <button role="radio" aria-checked={classes} className={classes ? "on" : ""} onClick={() => setClassesView(true)}>Classes</button>
          </div>
        </div>
      </header>

      <main className="st-body">
        {err && <div className="error">{err}</div>}
        {!rows && !err && <p className="muted pulse">Chargement…</p>}
        {rows && (
          <>
            <section className="st-pane lb-filters">
              <div className="lb-games" role="radiogroup" aria-label="Jeu">
                {[{ slug: ALL, name: "Tous les jeux" }, ...GAMES].map((g) => (
                  <button key={g.slug} role="radio" aria-checked={game === g.slug} className={game === g.slug ? "on" : ""} onClick={() => setGame(g.slug)}>
                    {g.name}
                    {g.slug !== ALL && <small>{g.slug === "chess" ? "cote" : `×${coefOf(g.slug)}`}</small>}
                  </button>
                ))}
              </div>
              <div className="lb-tools">
                {!classes && (
                  <>
                    <select value={classe} onChange={(e) => setClasse(e.target.value)} aria-label="Classe">
                      <option value="">Toutes les classes</option>
                      {classNames.map((c) => <option key={c} value={c}>{c || "(sans classe)"}</option>)}
                    </select>
                    <input type="search" placeholder="Chercher un élève…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Chercher un élève" />
                  </>
                )}
                <button className="btn secondary small" onClick={exportCsv}>⬇ Exporter (CSV)</button>
              </div>
            </section>

            <section className="st-pane st-rank">
              <div className="st-head">
                <div className="st-title">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={IMG + "crown.webp"} alt="" />
                  <h2>{classes ? "Classement des classes" : "Classement des élèves"}</h2>
                </div>
                <span className="st-sub">
                  {classes ? `Moyenne des points de leurs ${CLASS_TOP} meilleurs élèves` : `${nb(students.length)} élève${students.length > 1 ? "s" : ""}`}
                </span>
              </div>
              <div className="st-scroll">
                {classes ? (
                  <ClassTable list={classList} />
                ) : students.length === 0 ? (
                  <p className="muted">Personne n&apos;a encore de points ici.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Rang</th>
                        <th>Élève</th>
                        <th>Classe</th>
                        <th className="num">Points</th>
                        <th className="num">Parties</th>
                        <th className="num">Victoires</th>
                        <th className="num" title="Place moyenne à la fin de chaque partie">Place moy.</th>
                        {game === ALL && played.map((g) => <th key={g.slug} className="num lb-game-col" title={`${g.name} (×${coefOf(g.slug)})`}>{g.name}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s) => {
                        const r = byId.get(s.id);
                        return (
                          <tr key={s.id} className={s.rank === 1 ? "first" : ""}>
                            <Rank rank={s.rank} />
                            <td className="st-name">
                              <span className="lb-who">
                                {r?.avatar && <AvatarView avatar={r.avatar} size={30} crop="tete" />}
                                {s.name}
                              </span>
                            </td>
                            <td className="muted">{s.classe}</td>
                            <td className="num strong lb-pts">{nb(s.pts)}</td>
                            <td className="num">{s.games}</td>
                            <td className="num">{s.wins}</td>
                            <td className="num">{place(s)}</td>
                            {game === ALL && played.map((g) => {
                              const v = r?.games[g.slug];
                              return <td key={g.slug} className="num lb-game-col">{v?.games ? nb(v.pts) : <span className="muted">·</span>}</td>;
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="st-pane lb-how">
              <div className="st-head"><h2>Calcul des points</h2></div>
              <ul>
                <li>Partie à plusieurs : victoire 10, égalité 6, défaite 3, multipliés par le coefficient du jeu (pour qu&apos;une heure de jeu rapporte à peu près autant partout).</li>
                <li>Échecs : classement à la cote (départ 1000, Elo : plus ou moins de points selon l&apos;écart de niveau). Dans « tous les jeux », seule la cote gagnée au-dessus de 1000 compte.</li>
                <li>Tag-Tag : seul le vainqueur marque, 3 points de base par manche, puis ×{coefOf("tag-tag")}.</li>
                <li>Dog Shepherd : points selon la place dans le classement des temps de chaque mode.</li>
                <li>Grand Prix de la ferme : points selon la place dans le classement des temps de chaque circuit, seul ou à plusieurs (500 pour le 1er, 50 pour le 10e).</li>
                <li>Seul contre les robots : pas de points (sauf les formateurs à Five Crowns). Les invités n&apos;apparaissent pas.</li>
                <li>Avec un invité parmi les joueurs : la partie compte seulement pour les formateurs inscrits, pas pour les élèves.</li>
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Rank({ rank }: { rank: number }) {
  return (
    <td className="st-rk">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {rank <= 3 ? <img src={IMG + MEDALS[rank - 1] + ".webp"} alt={`${rank}${rank > 1 ? "e" : "er"}`} /> : <span>{rank}</span>}
    </td>
  );
}

function ClassTable({ list }: { list: ReturnType<typeof classRanking> }) {
  if (list.length === 0) return <p className="muted">Aucune classe n&apos;a encore de points ici.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Rang</th>
          <th>Classe</th>
          <th className="num">Points / élève</th>
          <th className="num">Points de la classe</th>
          <th className="num">Élèves comptés</th>
          <th className="num">Parties</th>
          <th className="num">Victoires</th>
        </tr>
      </thead>
      <tbody>
        {list.map((c) => (
          <tr key={c.id} className={c.rank === 1 ? "first" : ""}>
            <Rank rank={c.rank} />
            <td className="st-name">{c.name || "(sans classe)"}</td>
            <td className="num strong lb-pts">{nb(c.pts)}</td>
            <td className="num">{nb(c.total)}</td>
            <td className="num">{c.students}</td>
            <td className="num">{c.games}</td>
            <td className="num">{c.wins}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

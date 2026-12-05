"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { api, useSession } from "@/lib/client";
import { GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";
import type { LeaderRow } from "@/lib/points";
import { TOP, topAndMine } from "@/lib/topRows";

type Data = { rows: LeaderRow[]; me: string | null; registered: boolean };
const MEDALS = ["🥇", "🥈", "🥉"];
type Stats = { pts: number; games: number; wins: number };

/** Tri par points puis victoires ; les ex æquo ont le même rang. */
function ranked<T extends Stats>(list: T[], tie: (a: T, b: T) => number): (T & { rank: number })[] {
  const sorted = [...list].sort((a, b) => b.pts - a.pts || b.wins - a.wins || tie(a, b));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.pts !== sorted[i - 1].pts || r.wins !== sorted[i - 1].wins) rank = i + 1;
    return { ...r, rank };
  });
}

export default function Classement() {
  const { session } = useSession();
  const { t, lang } = useLang();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [game, setGame] = useState<string>("all");
  const [classe, setClasse] = useState<string>("all");
  const [view, setView] = useState<"eleves" | "classes">("eleves");

  useEffect(() => {
    api<Data>("/api/classement").then(setData, (e: Error) => setError(e.message));
  }, []);

  const classes = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.classe).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [data]);

  /** élèves ayant joué au jeu choisi (ou à n'importe quel jeu), avec leurs points pour ce choix */
  const players = useMemo(
    () =>
      (data?.rows ?? [])
        .map((r) => {
          const stats = game === "all"
            ? Object.values(r.games).reduce((a, g) => ({ pts: a.pts + g.pts, games: a.games + g.games, wins: a.wins + g.wins }), { pts: 0, games: 0, wins: 0 })
            : r.games[game];
          return stats && stats.games > 0 ? { ...r, ...stats } : null;
        })
        .filter((r): r is LeaderRow & Stats => !!r),
    [data, game],
  );

  const rows = useMemo(
    () => ranked(players.filter((r) => classe === "all" || r.classe === classe), (a, b) => a.name.localeCompare(b.name, "fr")),
    [players, classe],
  );

  /** classement des classes : somme des points de leurs élèves */
  const classRows = useMemo(() => {
    const by = new Map<string, Stats & { classe: string; students: number }>();
    for (const p of players) {
      const c = by.get(p.classe) ?? { classe: p.classe, students: 0, pts: 0, games: 0, wins: 0 };
      c.students += 1;
      c.pts += p.pts;
      c.games += p.games;
      c.wins += p.wins;
      by.set(p.classe, c);
    }
    return ranked([...by.values()], (a, b) => a.classe.localeCompare(b.classe, "fr", { numeric: true }));
  }, [players]);

  const myClasse = data?.rows.find((r) => r.id === data.me)?.classe;
  const topRows = useMemo(() => topAndMine(rows, (r) => r.id === data?.me), [rows, data]);
  const topClasses = useMemo(() => topAndMine(classRows, (c) => !!myClasse && c.classe === myClasse), [classRows, myClasse]);
  const gapRow = (cols: number) => (
    <tr className="lb-gap" aria-hidden="true"><td colSpan={cols}>⋯</td></tr>
  );

  const gameName = (slug: string) => {
    const g = GAMES.find((x) => x.slug === slug)!;
    return lang === "en" ? g.en.name : g.name;
  };

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container stack" style={{ maxWidth: 900 }}>
        <section className="center">
          <h1 style={{ margin: 0 }}>🏆 {t("Classement", "Leaderboard")}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {t("Chaque partie terminée rapporte des points aux élèves inscrits.", "Every finished game earns points for registered students.")}
          </p>
        </section>

        {data && !data.registered && (
          <div className="notice center">
            {t("Pour apparaître au classement, il faut être inscrit : ", "To appear on the leaderboard you must be registered: ")}
            <Link href="/" className="gold"><b>{t("connecte-toi avec ton compte élève", "log in with your student account")}</b></Link>.
          </div>
        )}

        <div className="seg lb-view" role="tablist">
          <button role="tab" aria-selected={view === "eleves"} className={view === "eleves" ? "active" : ""} onClick={() => setView("eleves")}>👤 {t("Élèves", "Students")}</button>
          <button role="tab" aria-selected={view === "classes"} className={view === "classes" ? "active" : ""} onClick={() => setView("classes")}>🏫 {t("Classes", "Classes")}</button>
        </div>

        <div className="lb-tabs" role="tablist">
          <button role="tab" aria-selected={game === "all"} className={game === "all" ? "active" : ""} onClick={() => setGame("all")}>🌍 {t("Global", "Overall")}</button>
          {GAMES.map((g) => (
            <button key={g.slug} role="tab" aria-selected={game === g.slug} className={game === g.slug ? "active" : ""} onClick={() => setGame(g.slug)}>
              {g.emoji} {gameName(g.slug)}
            </button>
          ))}
        </div>

        {view === "eleves" && classes.length > 1 && (
          <div className="row" style={{ justifyContent: "center", alignItems: "center", flexWrap: "nowrap" }}>
            <label className="small muted" htmlFor="lb-classe">{t("Classe", "Class")}</label>
            <select id="lb-classe" style={{ width: "auto", minWidth: 180 }} value={classe} onChange={(e) => setClasse(e.target.value)}>
              <option value="all">{t("Toutes les classes", "All classes")}</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}

        <div className="card">
          {error && <div className="error">{error}</div>}
          {!data && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
          {data && (view === "eleves" ? rows : classRows).length === 0 && (
            <p className="muted center" style={{ margin: 0 }}>
              {t("Personne n'a encore de points ici. À toi de jouer !", "Nobody has points here yet. Go play!")}
            </p>
          )}
          {view === "classes" && classRows.length > 0 && (
            <div className="scroll">
              <table className="lb-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th style={{ textAlign: "left" }}>{t("Classe", "Class")}</th>
                    <th>{t("Élèves", "Students")}</th>
                    <th className="lb-hide-sm">{t("Parties", "Games")}</th>
                    <th className="lb-hide-sm">{t("Victoires", "Wins")}</th>
                    <th title={t("Points par élève classé", "Points per ranked student")}>{t("Moy./élève", "Avg/student")}</th>
                    <th>Points</th>
                  </tr>
                </thead>
                <tbody>
                  {topClasses.shown.map((c, i) => (
                    <Fragment key={c.classe}>
                    {topClasses.gap && i === TOP && gapRow(7)}
                    <tr
                      className={`lb-click ${c.classe === myClasse ? "me" : ""} ${c.rank <= 3 ? "top" : ""}`}
                      title={t("Voir les élèves de cette classe", "See this class's students")}
                      onClick={() => { setClasse(c.classe); setView("eleves"); }}
                    >
                      <td className="lb-rank">{c.rank <= 3 ? MEDALS[c.rank - 1] : c.rank}</td>
                      <td><b>{c.classe || t("(sans classe)", "(no class)")}</b></td>
                      <td className="num">{c.students}</td>
                      <td className="num lb-hide-sm">{c.games}</td>
                      <td className="num lb-hide-sm">{c.wins}</td>
                      <td className="num muted">{Math.round(c.pts / c.students)}</td>
                      <td className="num lb-pts">{c.pts}</td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {view === "eleves" && rows.length > 0 && (
            <div className="scroll">
              <table className="lb-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th style={{ textAlign: "left" }}>{t("Élève", "Student")}</th>
                    <th className="lb-hide-sm" style={{ textAlign: "left" }}>{t("Classe", "Class")}</th>
                    <th>{t("Parties", "Games")}</th>
                    <th>{t("Victoires", "Wins")}</th>
                    <th>Points</th>
                  </tr>
                </thead>
                <tbody>
                  {topRows.shown.map((r, i) => (
                    <Fragment key={r.id}>
                    {topRows.gap && i === TOP && gapRow(6)}
                    <tr className={`${r.id === data?.me ? "me" : ""} ${r.rank <= 3 ? "top" : ""}`}>
                      <td className="lb-rank">{r.rank <= 3 ? MEDALS[r.rank - 1] : r.rank}</td>
                      <td>
                        <span className="lb-who">
                          {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="lb-initial">{r.name[0]}</span>}
                          <b>{r.name}</b>
                        </span>
                        <span className="lb-show-sm small muted">{r.classe}</span>
                      </td>
                      <td className="lb-hide-sm muted">{r.classe}</td>
                      <td className="num">{r.games}</td>
                      <td className="num">{r.wins}</td>
                      <td className="num lb-pts">{r.pts}</td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <details className="card small">
          <summary><b>{t("Comment gagner des points ?", "How do I earn points?")}</b></summary>
          <ul style={{ margin: "10px 0 0", paddingLeft: 20, lineHeight: 1.7 }}>
            <li>{t("Partie à plusieurs (salle du formateur ou d'un élève) : victoire 10 pts, égalité 6 pts, défaite 3 pts.", "Multiplayer game (teacher's or student's room): win 10 pts, draw 6 pts, loss 3 pts.")}</li>
            <li>{t("Seul contre les robots : pas de points.", "Alone against robots: no points.")}</li>
            <li>{t("Seuls les élèves inscrits gagnent des points et apparaissent au classement.", "Only registered students earn points and appear on the leaderboard.")}</li>
          </ul>
        </details>
      </main>
    </>
  );
}

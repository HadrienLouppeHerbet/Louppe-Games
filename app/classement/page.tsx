"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { api, useSession } from "@/lib/client";
import { isSoon, PLAYED_GAMES as GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";
import { Modal } from "@/components/common";
import DogTimes from "@/components/dogshepherd/Times";
import StreetRanking from "@/components/animalerie/Ranking";
import SplashRanking from "@/components/toboggan/Ranking";
import KartTimes from "@/components/kart/Times";
import { ALL, avgPlace, CLASS_TOP, classRanking, placeOf, studentRanking, type Place, type Stats } from "@/lib/leaderView";
import { GAME_COEF, coefOf } from "@/lib/gameCoef";
import { POINTS_PER_ROUND } from "@/lib/tagtag/rules";
import type { LeaderRow } from "@/lib/points";

type Data = { rows: LeaderRow[]; me: string | null; registered: boolean };
type View = "eleves" | "classes";
/** une marche du podium : élève (avatar) ou classe */
/** classes : `pts` est la moyenne par élève, `total` la somme de la classe */
type Step = Stats & { id: string; name: string; rank: number; avatar?: LeaderRow["avatar"]; classe?: string; students?: number; total?: number };

/** jeux solo avec leur propre classement, sans points */
const APART = ["animalerie", "toboggan"].filter((slug) => !isSoon(slug));

/**
 * Classement, tout sur un écran : sa place dans le classement regardé (tous les jeux ou le jeu choisi),
 * le podium de ce classement (toucher une marche : parties et classement moyen du joueur),
 * puis sa place dans les jeux où l'on est classé (toucher une tuile affiche le podium de ce jeu).
 * Vue « Classes » : même page, pour les classes et la sienne.
 */
export default function Classement() {
  const { session } = useSession();
  // réservé aux élèves inscrits et au formateur
  const away = !!session && !session.student?.id && !session.admin;
  useEffect(() => {
    if (away) window.location.replace(session?.student ? "/jeux" : "/");
  }, [away, session]);
  const { t, lang } = useLang();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("eleves");
  const [game, setGame] = useState<string>(ALL);
  const [picked, setPicked] = useState<Step | null>(null);

  useEffect(() => {
    api<Data>("/api/classement").then(setData, (e: Error) => setError(e.message));
  }, []);

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const myClasse = rows.find((r) => r.id === data?.me)?.classe ?? null;
  const myId = view === "eleves" ? data?.me ?? null : myClasse;

  /** classement d'un jeu (ou de tous), selon la vue */
  const rankingFor = useMemo(() => {
    const cache = new Map<string, Step[]>();
    return (g: string): Step[] => {
      if (!cache.has(g)) cache.set(g, view === "eleves" ? studentRanking(rows, g) : classRanking(rows, g));
      return cache.get(g)!;
    };
  }, [rows, view]);

  const current = placeOf(rankingFor(game), myId);
  const podium = rankingFor(game).slice(0, 3);
  // seulement les jeux où l'on est classé : les autres encombraient la page
  const perGame = GAMES.filter((g) => !APART.includes(g.slug)).flatMap((g) => {
    const place = placeOf(rankingFor(g.slug), myId);
    return place ? [{ g, place }] : [];
  });
  const street = APART.includes(game) && view === "eleves";
  const best = [...perGame].sort((a, b) => a.place.me.rank - b.place.me.rank || b.place.me.pts - a.place.me.pts)[0]?.g.slug;

  const gameName = (slug: string) => {
    const g = GAMES.find((x) => x.slug === slug)!;
    return lang === "en" ? g.en.name : g.name;
  };
  /** unité des points : par élève dans la vue Classes */
  const unit = view === "classes" ? t("pts / élève", "pts / student") : "pts";
  const ord = (n: number) => (lang === "en" ? (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th") : n === 1 ? (view === "eleves" ? "er" : "re") : "e");

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container narrow lbx">
        <header className="lbx-head">
          <h1>{t("Classement", "Leaderboard")}</h1>
          <div className="lbx-view" role="tablist">
            <button role="tab" aria-selected={view === "eleves"} className={view === "eleves" ? "active" : ""} onClick={() => setView("eleves")}>{t("Élèves", "Students")}</button>
            <button role="tab" aria-selected={view === "classes"} className={view === "classes" ? "active" : ""} onClick={() => { setView("classes"); if (APART.includes(game)) setGame(ALL); }}>{t("Classes", "Classes")}</button>
          </div>
        </header>

        {error && !away && <div className="error">{error}</div>}
        {!data && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}

        {data && (
          <>
            {/* La rue des animaux (pièces gagnées) et Splash Toboggan (distance) : classements à part, sans points */}
            {street && (game === "toboggan" ? <SplashRanking /> : <StreetRanking />)}
            {/* sa place, tous les jeux */}
            {street ? null : !data.registered ? (
              <section className="lbx-me lbx-me-empty">
                <span>
                  {t("Pour avoir ta place au classement, il faut être inscrit : ", "To get your place on the leaderboard you must be registered: ")}
                  <Link href="/" className="gold"><b>{t("connecte-toi avec ton compte élève", "log in with your student account")}</b></Link>.
                </span>
              </section>
            ) : (
              <MyPlace
                place={current}
                view={view}
                unit={unit}
                avatar={rows.find((r) => r.id === data.me)?.avatar ?? null}
                label={(() => {
                  const where = game === ALL ? t("tous les jeux", "all games") : gameName(game);
                  return view === "eleves" ? t(`Ta place · ${where}`, `Your place · ${where}`) : t(`Ta classe (${myClasse ?? "?"}) · ${where}`, `Your class (${myClasse ?? "?"}) · ${where}`);
                })()}
                ord={ord}
              />
            )}

            {/* podium du jeu choisi */}
            {!street && <section aria-label={t("Podium", "Podium")}>
              <div className="lbx-sub">
                <b>{t("Le podium", "The podium")}</b>
                <span>{game === ALL ? t("tous les jeux", "all games") : gameName(game)}</span>
              </div>
              {podium.length === 0 ? (
                <p className="muted center lbx-none">{t("Personne n'a encore de points ici. À toi de jouer !", "Nobody has points here yet. Go play!")}</p>
              ) : (
                <div className="lbx-podium">
                  {[1, 0, 2].map((i) => {
                    const s = podium[i];
                    return (
                      <div key={i} className={`lbx-step s${i + 1} ${s && s.id === myId ? "me" : ""}`}>
                        {s && (
                          <button className="lbx-step-btn" onClick={() => setPicked(s)} title={t("Voir ses parties", "See their games")}>
                            {i === 0 && (
                              <svg className="lbx-crown" viewBox="0 0 30 20" aria-hidden="true"><path d="M2 18 L5 4 L11 11 L15 2 L19 11 L25 4 L28 18 Z" /></svg>
                            )}
                            <span className="lbx-face">
                              {view === "eleves" && s.avatar ? <AvatarView avatar={s.avatar} size="100%" crop="tete" /> : <span className="lbx-initial">{(s.name || "?").slice(0, view === "eleves" ? 1 : 4)}</span>}
                            </span>
                            <b className="lbx-name">{s.name || t("(sans classe)", "(no class)")}</b>
                            <span className="lbx-pts">{s.pts} {unit}</span>
                          </button>
                        )}
                        <div className="lbx-block">{s ? s.rank : ""}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>}

            {/* Échecs : la liste complète, classée à la cote */}
            {game === "chess" && rankingFor(game).length > 0 && (
              <section aria-label={t("Classement complet", "Full ranking")}>
                <div className="lbx-sub">
                  <b>{t("Classement complet", "Full ranking")}</b>
                  <span>{view === "eleves" ? t("classé à la cote (départ 1000)", "by rating (starts at 1000)") : t(`cote moyenne de leurs ${CLASS_TOP} meilleurs`, `average rating of their top ${CLASS_TOP}`)}</span>
                </div>
                <table className="lbx-list">
                  <thead>
                    <tr>
                      <th className="num">{t("Place", "Rank")}</th>
                      <th>{view === "eleves" ? t("Joueur", "Player") : t("Classe", "Class")}</th>
                      {view === "eleves" ? <th>{t("Classe", "Class")}</th> : <th className="num">{t("Élèves", "Students")}</th>}
                      <th className="num">{t("Parties", "Games")}</th>
                      <th className="num">{t("Points", "Points")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingFor(game).map((s) => (
                      <tr key={s.id} className={s.id === myId ? "me" : ""}>
                        <td className="num">{s.rank}</td>
                        <td>{s.name || t("(sans classe)", "(no class)")}</td>
                        {view === "eleves" ? <td className="lbx-list-classe">{s.classe || "—"}</td> : <td className="num">{s.students}</td>}
                        <td className="num">{s.games}</td>
                        <td className="num lbx-list-pts">{s.pts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Dog Shepherd : ses classements par temps (un par mode) */}
            {game === "dog-shepherd" && view === "eleves" && <DogTimes />}
            {/* Grand Prix de la ferme : un classement par circuit */}
            {game === "kart" && view === "eleves" && <KartTimes />}

            {/* sa place dans chaque jeu */}
            {data.registered && (perGame.length > 0 || game !== ALL || view === "eleves") && (
              <section>
                <div className="lbx-sub">
                  <b>{view === "eleves" ? t("Ta place dans chaque jeu", "Your place in each game") : t("Ta classe dans chaque jeu", "Your class in each game")}</b>
                  {game !== ALL && <button className="lbx-reset" onClick={() => setGame(ALL)}>{t("Tous les jeux", "All games")}</button>}
                </div>
                <div className="lbx-tiles">
                  {perGame.map(({ g, place }) => (
                    <button
                      key={g.slug}
                      className={`lbx-tile ${game === g.slug ? "active" : ""} ${best === g.slug ? "best" : ""}`}
                      aria-pressed={game === g.slug}
                      title={t("Voir le podium de ce jeu", "See this game's podium")}
                      onClick={() => setGame(game === g.slug ? ALL : g.slug)}
                    >
                      <span className="lbx-tile-name">{best === g.slug && <span className="lbx-star" title={t("Ton meilleur jeu", "Your best game")} aria-label={t("ton meilleur jeu", "your best game")}>★ </span>}{gameName(g.slug)}</span>
                      <span><b>{place.me.rank}<sup>{ord(place.me.rank)}</sup></b> {place.me.pts} {unit}</span>
                    </button>
                  ))}
                  {view === "eleves" && APART.map((slug) => (
                    <button key={slug} className={`lbx-tile ${game === slug ? "active" : ""}`} aria-pressed={game === slug} onClick={() => setGame(game === slug ? ALL : slug)}>
                      <span className="lbx-tile-name">{gameName(slug)}</span>
                      <span>{t("Voir le classement", "See the ranking")}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {picked && (
              <Modal title={picked.name || t("(sans classe)", "(no class)")} onClose={() => setPicked(null)}>
                <div className="lbx-pick">
                  <span className="lbx-pick-face">
                    {view === "eleves" && picked.avatar ? <AvatarView avatar={picked.avatar} size="100%" crop="tete" /> : <span className="lbx-initial">{(picked.name || "?").slice(0, view === "eleves" ? 1 : 4)}</span>}
                  </span>
                  <div>
                    <div className="lbx-pick-where">
                      {picked.rank}{ord(picked.rank)} · {game === ALL ? t("tous les jeux", "all games") : gameName(game)}
                      {view === "eleves" && picked.classe ? <> · {picked.classe}</> : null}
                      {view === "classes" && picked.students ? <> · {picked.students} {t("élèves", "students")}</> : null}
                    </div>
                    <div className="lbx-pick-stats">
                      <div><b>{picked.games}</b><span>{t("parties", "games")}</span></div>
                      <div><b>{(() => { const a = avgPlace(picked); return a === null ? "—" : <>{a.toLocaleString(lang === "en" ? "en" : "fr", { maximumFractionDigits: 1 })}<sup>{ord(Math.round(a))}</sup></>; })()}</b><span>{t("classement moyen par partie", "average place per game")}</span></div>
                      <div><b>{picked.wins}</b><span>{t("victoires", "wins")}</span></div>
                      <div><b>{picked.pts}</b><span>{view === "classes" ? t("points par élève", "points per student") : "points"}</span></div>
                      {view === "classes" && picked.total !== undefined && <div><b>{picked.total}</b><span>{t("points de la classe", "class points")}</span></div>}
                    </div>
                  </div>
                </div>
              </Modal>
            )}

            <details className="lbx-how small">
              <summary>{t("Comment gagner des points ?", "How do I earn points?")}</summary>
              <ul>
                <li>{t("Partie à plusieurs (salle du formateur ou d'un élève) : victoire 10 pts, égalité 6 pts, défaite 3 pts.", "Multiplayer game (teacher's or student's room): win 10 pts, draw 6 pts, loss 3 pts.")}</li>
                <li>
                  {t("Les jeux longs rapportent plus, pour qu'une heure de jeu vaille à peu près autant partout : ", "Longer games are worth more, so an hour of play is worth about the same everywhere: ")}
                  {GAMES.filter((g) => GAME_COEF[g.slug]).map((g) => `${gameName(g.slug)} ×${GAME_COEF[g.slug]}`).join(", ")}.
                </li>
                <li>{t("Échecs : classement à la cote. Chacun commence à 1000 ; une partie à deux en fait gagner ou perdre selon l'écart de niveau (battre plus fort rapporte beaucoup, battre plus faible très peu, perdre contre plus faible coûte cher). Dans « tous les jeux », les échecs comptent ce que la cote a gagné au-dessus de 1000.", "Chess: ranked by rating. Everyone starts at 1000; a two-player game raises or lowers it depending on the level gap (beating a stronger player earns a lot, a weaker one very little, losing to a weaker one costs a lot). In “all games”, chess counts what the rating has gained above 1000.")}</li>
                <li>{(() => { const r = POINTS_PER_ROUND * coefOf("tag-tag"); return t(`Tag-Tag : seul le vainqueur de la partie marque, ${r} pts par manche jouée (5 manches = ${5 * r} pts).`, `Tag-Tag: only the game winner scores, ${r} pts per round played (5 rounds = ${5 * r} pts).`); })()}</li>
                <li>
                  {t(
                    "Dog Shepherd (solo) : classement par temps dans chaque mode, seulement les parties sans brebis perdue. Les 10 premiers de chaque mode gagnent des points selon leur place (normal 500 → 50, facile la moitié, difficile × 1,5), et les perdent s'ils sont dépassés.",
                    "Dog Shepherd (solo): best times in each mode, only games with no sheep lost. The top 10 in each mode earn points by place (normal 500 → 50, easy half, hard × 1.5), and lose them if someone beats them.",
                  )}
                </li>
                <li>
                  {t(
                    "Grand Prix de la ferme : classement par temps sur chaque circuit, seul ou à plusieurs, quel que soit le niveau des robots. Les 10 premiers de chaque circuit gagnent des points selon leur place (500 → 50), et les perdent s'ils sont dépassés.",
                    "Farm Grand Prix: best times on each track, solo or with friends, whatever the robots' level. The top 10 on each track earn points by place (500 → 50), and lose them if someone beats them.",
                  )}
                </li>
                <li>{t("La rue des animaux : classement à part, aux pièces gagnées dans sa meilleure partie. Il ne donne pas de points.", "Animal Street: a separate leaderboard, by coins earned in your best game. It gives no points.")}</li>
                <li>{t("Classes : rangées à la moyenne des points de leurs 10 meilleurs élèves (une grande classe n'est pas avantagée).", "Classes: ranked by the average points of their top 10 students (a big class has no advantage).")}</li>
                <li>{t("Seul contre les robots : pas de points (sauf les formateurs à Five Crowns).", "Alone against robots: no points (except trainers at Five Crowns).")}</li>
                <li>{t("Seules les parties entre inscrits comptent : s'il y a un invité parmi les joueurs, la partie ne rapporte pas de points (sauf aux formateurs).", "Only games between registered players count: if a guest is playing, nobody earns points (except trainers).")}</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </>
  );
}

/** Grande carte « ta place » (ou celle de ta classe). */
function MyPlace({ place, view, unit, avatar, label, ord }: { place: Place<Step> | null; view: View; unit: string; avatar: LeaderRow["avatar"]; label: string; ord: (n: number) => string }) {
  const { t } = useLang();
  return (
    <section className="lbx-me">
      <span className="lbx-me-face">{avatar ? <AvatarView avatar={avatar} size="100%" crop="tete" /> : <span className="lbx-initial">?</span>}</span>
      <div className="lbx-me-text">
        <div className="lbx-me-label">{label}</div>
        {place ? (
          <>
            <div className="lbx-me-rank"><b>{place.me.rank}<sup>{ord(place.me.rank)}</sup></b><span>{t(`sur ${place.total}`, `of ${place.total}`)}</span></div>
            <div className="lbx-me-stats">
              {place.me.pts} {unit} · {place.me.games} {t("parties", "games")} · {place.me.wins} {t("victoires", "wins")}
            </div>
            <div className="lbx-bar"><div style={{ width: `${Math.round(place.progress * 100)}%` }} /></div>
            <div className="lbx-me-next">
              {place.toNext
                ? t(`Plus que ${place.toNext.pts} ${unit} pour passer ${place.toNext.rank}${ord(place.toNext.rank)}`, `Just ${place.toNext.pts} ${unit} to reach ${place.toNext.rank}${ord(place.toNext.rank)}`)
                : view === "eleves" ? t("Tu es en tête !", "You're in the lead!") : t("Ta classe est en tête !", "Your class is in the lead!")}
            </div>
          </>
        ) : (
          <div className="lbx-me-next">{t("Joue une partie à plusieurs, ou fais un temps à Dog Shepherd ou au Grand Prix de la ferme, pour entrer au classement.", "Play a multiplayer game, or set a time in Dog Shepherd or Farm Grand Prix, to get on the leaderboard.")}</div>
        )}
      </div>
    </section>
  );
}

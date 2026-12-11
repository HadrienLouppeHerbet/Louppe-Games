"use client";
/**
 * Dog Shepherd : choix solo ou multijoueur (multi pas encore ouvert), puis du chien, du mode et de la carte (✓ sur les cartes déjà réussies dans ce mode),
 * partie, puis résultat vérifié par le serveur. Les classements sont sur la page Classement.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import Play, { type PlayResult } from "@/components/dogshepherd/Play";
import { api, useAdminAway, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MAPS } from "@/lib/dogshepherd/maps";
import { ALL_MODES, CONTEST, DOGS, formatTime, isClassic, MODE_INFO, mapsFor, type ClassicMode, type DogKind, type Mode } from "@/lib/dogshepherd/sim";

const PREFS = "lg:dog-shepherd";

/**
 * Téléphone : plein écran bloqué en paysage pendant la partie (Android ; iPhone ne le permet pas,
 * la partie affiche alors « Tourne ton téléphone » et se met en pause tant qu'il est en portrait).
 */
function landscape(on: boolean) {
  if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
  try {
    if (on) {
      const el = document.documentElement;
      const fs = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : Promise.reject();
      fs.then(() => orientation?.lock?.("landscape")).catch(() => {});
    } else {
      orientation?.unlock?.();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  } catch {}
}
type Run = { runId: string; seed: number; map: string; mode: Mode; dog: DogKind };
type Result = {
  perfect: boolean; saved: number; lost: number; total: number; ticks: number; mode: Mode;
  mapBest: number | null; newBest: boolean; done: number; maps: number; rank: number | null; avg: number | null; points: number; registered: boolean;
  /** Concours : points de la partie et meilleure partie */
  score: number | null; best: { points: number; ticks: number } | null;
};
/** meilleurs temps de l'élève : mode → carte → temps */
type Mine = Record<ClassicMode, Record<string, number>>;

export default function DogShepherd() {
  const { session } = useSession();
  useAdminAway(session, "/admin/dog-shepherd");
  const { t, lang } = useLang();
  const [dog, setDog] = useState<DogKind>("border_collie");
  const [map, setMap] = useState(MAPS[0].id);
  const [mode, setMode] = useState<Mode>("facile");
  const [run, setRun] = useState<Run | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  /** écran de choix en 3 étapes : 0 = solo ou multi, 1 = chien et mode, 2 = carte (puis Jouer) */
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [mine, setMine] = useState<Mine | null>(null);

  const loadMine = useCallback(() => {
    api<{ mine: Mine | null }>("/api/dog-shepherd/ranking").then((d) => setMine(d.mine), () => {});
  }, []);
  useEffect(() => {
    if (session?.student?.id) loadMine();
  }, [session?.student?.id, loadMine]);

  // derniers choix retenus
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
      if (DOGS.some((d) => d.id === p.dog)) setDog(p.dog);
      const m: Mode = ALL_MODES.includes(p.mode) ? p.mode : "facile";
      setMode(m);
      setMap(mapsFor(m).some((x) => x.id === p.map) ? p.map : mapsFor(m)[0].id);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ dog, map, mode }));
    } catch {}
  }, [dog, map, mode]);

  async function start() {
    setErr(null);
    setResult(null);
    landscape(true); // dans le clic, avant toute attente : le navigateur ne l'accepte que pendant un geste du joueur
    try {
      setRun(await api<Run>("/api/dog-shepherd/start", { body: { map, mode, dog } }));
    } catch (e) {
      landscape(false);
      setErr((e as Error).message);
    }
  }

  async function finish(r: PlayResult) {
    if (!run) return;
    setChecking(true);
    try {
      setResult(await api<Result>("/api/dog-shepherd/finish", { body: { runId: run.runId, log: r.log } }));
      loadMine();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setChecking(false);
      setRun(null);
      landscape(false);
    }
  }

  if (run && !checking)
    return (
      <main className="ds-page ds-playing">
        <Play {...run} mapId={run.map} onEnd={finish} onQuit={() => {
            setRun(null);
            landscape(false);
          }} />
      </main>
    );

  const contest = mode === "concours";
  const done: Record<string, number> = (isClassic(mode) && mine?.[mode]) || {};
  const doneCount = MAPS.filter((m) => done[m.id] !== undefined).length;
  const maps = mapsFor(mode);
  // carte d'un autre mode encore choisie : la première de ce mode
  const pick = (m: Mode) => {
    setMode(m);
    if (!mapsFor(m).some((x) => x.id === map)) setMap(mapsFor(m)[0].id);
  };

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container ds-page">
        <section className="center">
          <h1 style={{ marginBottom: 4 }}>🐕 Dog Shepherd</h1>
          <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
            <button className="btn ghost small" aria-expanded={rules} onClick={() => setRules((r) => !r)}>📜 {rules ? t("Cacher les règles", "Hide the rules") : t("Voir les règles", "See the rules")}</button>
            <Link href="/classement" className="btn ghost small">🏆 {t("Classement", "Leaderboard")}</Link>
          </div>
        </section>

        {rules && <Rules />}
        {checking && <div className="notice center pulse">{t("Vérification de ta partie…", "Checking your game…")}</div>}
        {err && <div className="error">{err}</div>}
        {result && <ResultCard result={result} onAgain={start} />}

        {stage === 0 ? (
        <section className="card stack">
          <h2 className="ds-step">1. {t("Seul ou à plusieurs ?", "Alone or with others?")}</h2>
          <div className="ds-choices ds-players">
            <button className="ds-choice ds-mode" onClick={() => setStage(1)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/dog-shepherd/modes/solo.webp" alt="" className="ds-modeimg" />
              <b className="ds-dogname">{t("Solo", "Solo")}</b>
              <span className="small muted">{t("Toi et ton chien", "You and your dog")}</span>
            </button>
            <button className="ds-choice ds-mode ds-soon" disabled aria-disabled="true">
              <span className="ds-soonart">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/dog-shepherd/modes/multi.webp" alt="" className="ds-modeimg" />
                <span className="soon-stamp">{t("Bientôt", "Soon")}</span>
              </span>
              <b className="ds-dogname">{t("Multijoueur", "Multiplayer")}</b>
              <span className="small muted">{t("Pas encore disponible", "Not available yet")}</span>
            </button>
          </div>
        </section>
        ) : stage === 1 ? (
        <section className="card stack">
          <h2 className="ds-step">2. {t("Ton chien", "Your dog")}</h2>
          <div className="ds-choices">
            {DOGS.map((d) => (
              <button key={d.id} className={`ds-choice ${dog === d.id ? "active" : ""}`} aria-pressed={dog === d.id} onClick={() => setDog(d.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/sprites/${d.id}/est_arret.webp`} alt="" className="ds-dog" />
                <b className="ds-dogname">{d.name}</b>
              </button>
            ))}
          </div>

          <h2 className="ds-step">3. {t("Le mode", "The mode")}</h2>
          <div className="ds-choices ds-modes4">
            {ALL_MODES.map((m) => {
              const n = mine && isClassic(m) ? MAPS.filter((x) => mine[m][x.id] !== undefined).length : null;
              return (
                <button key={m} className={`ds-choice ds-mode ${mode === m ? "active" : ""}`} aria-pressed={mode === m} onClick={() => pick(m)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/dog-shepherd/modes/${m}.webp`} alt="" className="ds-modeimg" />
                  <b className="ds-dogname">{MODE_INFO[m][lang]}</b>
                  {n !== null && <span className={`ds-progress ${n === MAPS.length ? "full" : ""}`}>{n === MAPS.length ? "✓ " : ""}{n}/{MAPS.length} {t("cartes", "maps")}</span>}
                </button>
              );
            })}
          </div>

          <div className="ds-nav">
            <button className="btn ghost" onClick={() => setStage(0)}>← {t("Retour", "Back")}</button>
            <button className="btn" onClick={() => setStage(2)}>{t("Suivant", "Next")} →</button>
          </div>
        </section>
        ) : (
        <section className="card stack">
          <div className="row between">
            <h2 className="ds-step">4. {t("La carte", "The map")} <span className="small muted">· {DOGS.find((d) => d.id === dog)?.name} · {MODE_INFO[mode][lang]}</span></h2>
          </div>
          {contest && (
            <p className="small muted" style={{ margin: 0 }}>
              {t(
                `Fais passer les brebis par les obstacles dans l'ordre (1, 2 derrière le berger, 3, 4) : 1 point par brebis et par obstacle (une seule fois). Dès qu'une brebis passe, il reste ${CONTEST.window} s aux autres, puis l'obstacle devient bleu (tout de suite si les 5 sont passées).`,
                `Get the sheep through the obstacles in order (1, 2 behind the shepherd, 3, 4): 1 point per sheep and per obstacle (only once). Once a sheep is through, the others have ${CONTEST.window} s, then the obstacle turns blue (right away if all 5 are through).`,
              )}
            </p>
          )}
          {mine && !contest && (
            <p className="small muted" style={{ margin: 0 }}>
              {doneCount === MAPS.length
                ? t(`Tu as réussi les ${MAPS.length} cartes en ${MODE_INFO[mode].fr.toLowerCase()} : tu es au classement ! Améliore tes temps pour monter.`, `You completed all ${MAPS.length} maps in ${MODE_INFO[mode].en.toLowerCase()} mode: you are on the leaderboard! Improve your times to climb.`)
                : t(`Réussis les ${MAPS.length} cartes sans perdre de brebis pour entrer au classement ${MODE_INFO[mode].fr.toLowerCase()} (${doneCount}/${MAPS.length}).`, `Complete all ${MAPS.length} maps without losing a sheep to get on the ${MODE_INFO[mode].en.toLowerCase()} leaderboard (${doneCount}/${MAPS.length}).`)}
            </p>
          )}
          <div className="ds-maps">
            {maps.map((m) => (
              <button key={m.id} className={`ds-map ${map === m.id ? "active" : ""}`} aria-pressed={map === m.id} onClick={() => setMap(m.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/cartes/${m.id}/terrain.webp`} alt="" loading="lazy" />
                {done[m.id] !== undefined && <span className="ds-done" title={t("Réussie : ton meilleur temps", "Done: your best time")}>✓ {formatTime(done[m.id])}</span>}
                <span>{m.name[lang]}</span>
              </button>
            ))}
          </div>

          <div className="ds-nav">
            <button className="btn ghost" onClick={() => setStage(1)}>← {t("Retour", "Back")}</button>
            <button className="btn" onClick={start} disabled={checking}>▶ {t("Jouer", "Play")}</button>
          </div>
          {session && !session.student?.id && (
            <p className="small muted center" style={{ margin: 0 }}>{t("Invité : tu peux jouer, mais seuls les élèves inscrits entrent au classement.", "Guest: you can play, but only registered students get on the leaderboard.")}</p>
          )}
        </section>
        )}
      </main>
    </>
  );
}

function ContestResult({ result: r, onAgain }: { result: Result; onAgain: () => void }) {
  const { t } = useLang();
  const max = MODE_INFO.concours.sheep * 4;
  const score = r.score ?? 0;
  return (
    <section className={`card stack center ds-result ${score === max ? "win" : ""}`}>
      <h2 style={{ margin: 0 }}>{score === max ? t("🏆 Parcours parfait !", "🏆 Perfect run!") : t("🚩 Concours terminé", "🚩 Contest over")}</h2>
      <div className="ds-result-stats">
        <span>⭐ <b>{score}/{max}</b></span>
        <span>⏱ <b>{formatTime(r.ticks)}</b></span>
      </div>
      {r.registered && r.best && (
        <p style={{ margin: 0 }}>
          {r.newBest ? t("Nouveau record ! ", "New record! ") : t(`Ton record reste ${r.best.points} points en ${formatTime(r.best.ticks)}. `, `Your record is still ${r.best.points} points in ${formatTime(r.best.ticks)}. `)}
          {r.rank && t(`Tu es ${r.rank}${r.rank === 1 ? "er" : "e"} du Concours${r.points > 0 ? ` (${r.points} points)` : ""}.`, `You are #${r.rank} in the contest${r.points > 0 ? ` (${r.points} points)` : ""}.`)}
        </p>
      )}
      {!r.registered && <p className="small muted" style={{ margin: 0 }}>{t("Inscris-toi pour entrer au classement.", "Register to get on the leaderboard.")}</p>}
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="btn" onClick={onAgain}>↻ {t("Rejouer", "Play again")}</button>
      </div>
    </section>
  );
}

function ResultCard({ result: r, onAgain }: { result: Result; onAgain: () => void }) {
  const { t } = useLang();
  if (r.mode === "concours") return <ContestResult result={r} onAgain={onAgain} />;
  const mode = MODE_INFO[r.mode];
  return (
    <section className={`card stack center ds-result ${r.perfect ? "win" : ""}`}>
      <h2 style={{ margin: 0 }}>
        {r.perfect ? t("🏆 Toutes les brebis sont rentrées !", "🏆 All the sheep are home!") : r.saved > 0 ? t("🐑 Partie terminée", "🐑 Game over") : t("💀 Le troupeau est perdu…", "💀 The flock is lost…")}
      </h2>
      <div className="ds-result-stats">
        <span>⏱ <b>{formatTime(r.ticks)}</b></span>
        <span>🐑 <b>{r.saved}/{r.total}</b></span>
        {r.lost > 0 && <span>💀 <b>{r.lost}</b></span>}
      </div>
      {r.perfect && r.registered && (
        <p style={{ margin: 0 }}>
          {r.newBest ? t("Nouveau record sur cette carte ! ", "New best time on this map! ") : t(`Ton record sur cette carte reste ${formatTime(r.mapBest ?? r.ticks)}. `, `Your best on this map is still ${formatTime(r.mapBest ?? r.ticks)}. `)}
          {r.rank && r.avg !== null
            ? t(
                `Moyenne des ${r.maps} cartes : ${formatTime(r.avg)}, tu es ${r.rank}${r.rank === 1 ? "er" : "e"} en ${mode.fr.toLowerCase()}${r.points > 0 ? ` (${r.points} points)` : ""}.`,
                `Average over ${r.maps} maps: ${formatTime(r.avg)}, you are #${r.rank} in ${mode.en.toLowerCase()} mode${r.points > 0 ? ` (${r.points} points)` : ""}.`,
              )
            : t(`Cartes réussies en ${mode.fr.toLowerCase()} : ${r.done}/${r.maps}.`, `Maps done in ${mode.en.toLowerCase()} mode: ${r.done}/${r.maps}.`)}
        </p>
      )}
      {!r.perfect && <p className="small muted" style={{ margin: 0 }}>{t("Seules les parties sans aucune brebis perdue comptent pour le classement.", "Only games with no sheep lost count for the leaderboard.")}</p>}
      {r.perfect && !r.registered && <p className="small muted" style={{ margin: 0 }}>{t("Inscris-toi pour entrer au classement.", "Register to get on the leaderboard.")}</p>}
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="btn" onClick={onAgain}>↻ {t("Rejouer", "Play again")}</button>
      </div>
    </section>
  );
}

function Rules() {
  const { t } = useLang();
  return (
    <section className="card stack ds-rules">
      <h2 style={{ margin: 0 }}>📜 {t("Règles", "Rules")}</h2>
      <ul>
        <li>{t("Les brebis fuient ton chien : place-toi derrière elles pour les pousser vers l'entrée de l'enclos. Quand elles fuient, elles rejoignent les brebis proches.", "Sheep run away from your dog: get behind them to push them towards the pen's gate. When they flee, they join the nearby sheep.")}</li>
        <li>{t("Aboie (Espace ou le bouton Ouaf) : les brebis proches courent plus vite pendant un moment. Il faut attendre 2 secondes entre deux aboiements.", "Bark (Space or the Woof button): nearby sheep run faster for a moment. You must wait 2 seconds between barks.")}</li>
        <li>{t("Colle-toi à une brebis : elle accélère un court moment.", "Stick right next to a sheep: it speeds up for a moment.")}</li>
        <li>{t("Une brebis rentrée dans l'enclos y reste. La partie se termine quand toutes les brebis vivantes sont rentrées.", "A sheep in the pen stays there. The game ends when every living sheep is in the pen.")}</li>
        <li>{t("Mode normal et difficile : des mines 💣. Une brebis qui marche dessus meurt ; ton chien, lui, est sonné 3 secondes.", "Normal and hard mode: mines 💣. A sheep that steps on one dies; your dog is stunned for 3 seconds.")}</li>
        <li>{t("Mode difficile : les brebis se fatiguent ⚡. Plus elles courent, plus leur barre d'énergie baisse ; à zéro, elles s'arrêtent 3 secondes pour souffler. Au calme, elles récupèrent.", "Hard mode: sheep get tired ⚡. The more they run, the lower their stamina bar; at zero they stop for 3 seconds to catch their breath. They recover when calm.")}</li>
        <li>{t("Mode difficile : un loup 🐺 arrive chaque minute pour manger une brebis. Mets-toi entre le loup et la brebis : il s'enfuit.", "Hard mode: a wolf 🐺 comes every minute to eat a sheep. Stand between the wolf and the sheep: it runs away.")}</li>
        <li>{t(`Mode Concours : 5 brebis, pas d'enclos. Fais-les passer par les obstacles dans l'ordre : 1 (entre les barrières de droite), 2 (derrière le berger), 3 puis 4. Chaque brebis qui passe l'obstacle en cours rapporte 1 point, une seule fois par obstacle. Dès que la première est passée, les autres ont ${CONTEST.window} secondes ; ensuite l'obstacle devient bleu et ne rapporte plus rien. Si les 5 brebis sont passées avant, il devient bleu tout de suite. La partie s'arrête après le 4 ou au bout d'une minute. Classement : le plus de points, puis le plus rapide.`, `Contest mode: 5 sheep, no pen. Get them through the obstacles in order: 1 (between the right-hand fences), 2 (behind the shepherd), 3 then 4. Each sheep through the current obstacle scores 1 point, only once per obstacle. Once the first is through, the others have ${CONTEST.window} seconds; then the obstacle turns blue and scores nothing more. If all 5 sheep get through sooner, it turns blue right away. The game ends after obstacle 4 or after one minute. Leaderboard: most points, then fastest.`)}</li>
        <li>{t("Classement : dans chaque mode, il faut réussir les 7 cartes sans perdre de brebis. Ton score est la moyenne de tes meilleurs temps sur les 7 cartes ; les 10 premiers de chaque mode gagnent des points.", "Leaderboard: in each mode, complete all 7 maps without losing a sheep. Your score is the average of your best times on the 7 maps; the top 10 in each mode earn points.")}</li>
      </ul>
    </section>
  );
}

"use client";
/**
 * Dog Shepherd (solo) : choix du chien, de la carte et du mode, partie, résultat vérifié par le serveur,
 * et classement par temps (un par mode, toutes cartes confondues).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import Play, { type PlayResult } from "@/components/dogshepherd/Play";
import { api, useAdminAway, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { MAPS } from "@/lib/dogshepherd/maps";
import { DOGS, formatTime, MODE_INFO, MODES, type DogKind, type Mode } from "@/lib/dogshepherd/sim";
import { pointsFor, RANK_POINTS } from "@/lib/dogshepherd/pointsTable";
import type { AvatarConfig } from "@/lib/avatar/avatar";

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
type Result = { perfect: boolean; saved: number; lost: number; total: number; ticks: number; rank: number | null; best: number | null; newBest: boolean; points: number; registered: boolean };
type Row = { id: string; rank: number; ticks: number; map: string; dog: DogKind; points: number; name: string; classe: string; avatar: AvatarConfig | null };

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
  const [rankKey, setRankKey] = useState(0);

  // derniers choix retenus
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
      if (DOGS.some((d) => d.id === p.dog)) setDog(p.dog);
      if (MAPS.some((m) => m.id === p.map)) setMap(p.map);
      if (MODES.includes(p.mode)) setMode(p.mode);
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
      setRankKey((k) => k + 1);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setChecking(false);
      setRun(null);
      landscape(false);
    }
  }

  const name = (m: { name: { fr: string; en: string } } | { fr: string; en: string }) => ("name" in m ? m.name[lang] : m[lang]);

  if (run && !checking)
    return (
      <main className="ds-page ds-playing">
        <Play {...run} mapId={run.map} onEnd={finish} onQuit={() => {
            setRun(null);
            landscape(false);
          }} />
      </main>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container ds-page">
        <section className="center">
          <h1 style={{ marginBottom: 4 }}>🐕 Dog Shepherd</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("Ramène toutes les brebis dans l'enclos, le plus vite possible… sans en perdre une seule !", "Bring every sheep back to the pen as fast as you can… without losing a single one!")}
          </p>
        </section>

        {checking && <div className="notice center pulse">{t("Vérification de ta partie…", "Checking your game…")}</div>}
        {err && <div className="error">{err}</div>}
        {result && <ResultCard result={result} mode={mode} onAgain={start} />}

        <section className="card stack">
          <h2 className="ds-step">1. {t("Ton chien", "Your dog")}</h2>
          <div className="ds-choices">
            {DOGS.map((d) => (
              <button key={d.id} className={`ds-choice ${dog === d.id ? "active" : ""}`} aria-pressed={dog === d.id} onClick={() => setDog(d.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/sprites/${d.id}/est_arret.webp`} alt="" className="ds-dog" />
                <b className="ds-dogname">{d.name}</b>
                <span className="small muted">{d.breed[lang]}</span>
              </button>
            ))}
          </div>

          <h2 className="ds-step">2. {t("La carte", "The map")}</h2>
          <div className="ds-maps">
            {MAPS.map((m) => (
              <button key={m.id} className={`ds-map ${map === m.id ? "active" : ""}`} aria-pressed={map === m.id} onClick={() => setMap(m.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/dog-shepherd/cartes/${m.id}/terrain.webp`} alt="" loading="lazy" />
                <span>{name(m)}</span>
              </button>
            ))}
          </div>

          <h2 className="ds-step">3. {t("Le mode", "The mode")}</h2>
          <div className="ds-choices">
            {MODES.map((m) => {
              const i = MODE_INFO[m];
              return (
                <button key={m} className={`ds-choice ds-mode ${mode === m ? "active" : ""}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  <b>{name(i)}</b>
                  <span className="small">
                    🐑 {i.sheep}
                    {i.mines > 0 && <> · 💣 {i.mines} {t("mines", "mines")}</>}
                    {i.wolves && <> · 🐺 {t("loups", "wolves")}</>}
                    {i.energy && <> · ⚡ {t("fatigue", "stamina")}</>}
                  </span>
                </button>
              );
            })}
          </div>

          <button className="btn block" onClick={start} disabled={checking}>▶ {t("Jouer", "Play")}</button>
          {session && !session.student?.id && (
            <p className="small muted center" style={{ margin: 0 }}>{t("Invité : tu peux jouer, mais seuls les élèves inscrits entrent au classement.", "Guest: you can play, but only registered students get on the leaderboard.")}</p>
          )}
        </section>

        <Ranking key={rankKey} me={session?.student?.id ?? null} initial={mode} />
        <Rules />
      </main>
    </>
  );
}

function ResultCard({ result: r, mode, onAgain }: { result: Result; mode: Mode; onAgain: () => void }) {
  const { t } = useLang();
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
      {r.perfect && r.registered && r.rank && (
        <p style={{ margin: 0 }}>
          {r.newBest ? t("Nouveau record personnel ! ", "New personal best! ") : t(`Ton record reste ${formatTime(r.best ?? r.ticks)}. `, `Your best is still ${formatTime(r.best ?? r.ticks)}. `)}
          {t(`Tu es ${r.rank}${r.rank === 1 ? "er" : "e"} en ${MODE_INFO[mode].fr.toLowerCase()}`, `You are #${r.rank} in ${MODE_INFO[mode].en.toLowerCase()} mode`)}
          {r.points > 0 ? t(` : ${r.points} points au classement.`, `: ${r.points} leaderboard points.`) : t(" (points pour les 10 premiers).", " (points for the top 10).")}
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

function Ranking({ me, initial }: { me: string | null; initial: Mode }) {
  const { t, lang } = useLang();
  const [mode, setMode] = useState<Mode>(initial);
  const [data, setData] = useState<Record<Mode, Row[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<{ modes: Record<Mode, Row[]> }>("/api/dog-shepherd/ranking").then((d) => setData(d.modes), (e: Error) => setErr(e.message));
  }, []);
  const rows = data?.[mode] ?? [];
  const mine = rows.find((r) => r.id === me);
  const shown = rows.slice(0, 10);
  const mapName = (id: string) => MAPS.find((m) => m.id === id)?.name[lang] ?? id;
  return (
    <section className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🏆 {t("Classement des temps", "Best times")}</h2>
        <Link href="/classement" className="small gold">{t("Classement général →", "Overall ranking →")}</Link>
      </div>
      <div className="rank-tabs">
        {MODES.map((m) => (
          <button key={m} className={mode === m ? "active" : ""} onClick={() => setMode(m)}>{MODE_INFO[m][lang]}</button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {data && rows.length === 0 && <p className="muted">{t("Personne n'a encore de temps dans ce mode. À toi !", "Nobody has a time in this mode yet. Your turn!")}</p>}
      <ol className="ds-rank">
        {shown.map((r) => <RankLine key={r.id} r={r} me={me} mapName={mapName} />)}
        {mine && mine.rank > 10 && (
          <>
            <li className="ds-gap">…</li>
            <RankLine r={mine} me={me} mapName={mapName} />
          </>
        )}
      </ol>
      <p className="small muted" style={{ margin: 0 }}>
        {t(
          `Points des 10 premiers : ${RANK_POINTS.map((p) => pointsFor(mode, RANK_POINTS.indexOf(p) + 1)).join(", ")}. Ils suivent ta place : si on te dépasse, tu les perds.`,
          `Points for the top 10: ${RANK_POINTS.map((p) => pointsFor(mode, RANK_POINTS.indexOf(p) + 1)).join(", ")}. They follow your place: if someone beats you, you lose them.`,
        )}
      </p>
    </section>
  );
}

function RankLine({ r, me, mapName }: { r: Row; me: string | null; mapName: (id: string) => string }) {
  return (
    <li className={r.id === me ? "me" : ""}>
      <span className="pos">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
      {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐑</span>}
      <span className="who">
        {r.name}
        <span className="small muted"> · {r.classe} · {mapName(r.map)} · {DOGS.find((d) => d.id === r.dog)?.name ?? ""}</span>
      </span>
      <span className="time">{formatTime(r.ticks)}</span>
      <span className="pts">{r.points > 0 ? `${r.points} pts` : ""}</span>
    </li>
  );
}

function Rules() {
  const { t } = useLang();
  return (
    <section className="card stack ds-rules">
      <h2 style={{ margin: 0 }}>📜 {t("Règles", "Rules")}</h2>
      <ul>
        <li>{t("Les brebis fuient ton chien : place-toi derrière elles pour les pousser vers l'entrée de l'enclos.", "Sheep run away from your dog: get behind them to push them towards the pen's gate.")}</li>
        <li>{t("Aboie (Espace ou le bouton Ouaf) : les brebis proches courent plus vite pendant un moment. Il faut attendre 2 secondes entre deux aboiements.", "Bark (Space or the Woof button): nearby sheep run faster for a moment. You must wait 2 seconds between barks.")}</li>
        <li>{t("Colle-toi à une brebis : elle accélère un court moment.", "Stick right next to a sheep: it speeds up for a moment.")}</li>
        <li>{t("Une brebis rentrée dans l'enclos y reste. La partie se termine quand toutes les brebis vivantes sont rentrées.", "A sheep in the pen stays there. The game ends when every living sheep is in the pen.")}</li>
        <li>{t("Mode normal et difficile : des mines 💣. Une brebis qui marche dessus meurt ; ton chien, lui, est sonné 3 secondes.", "Normal and hard mode: mines 💣. A sheep that steps on one dies; your dog is stunned for 3 seconds.")}</li>
        <li>{t("Mode difficile : les brebis se fatiguent ⚡. Plus elles courent, plus leur barre d'énergie baisse ; à zéro, elles s'arrêtent 3 secondes pour souffler. Au calme, elles récupèrent.", "Hard mode: sheep get tired ⚡. The more they run, the lower their stamina bar; at zero they stop for 3 seconds to catch their breath. They recover when calm.")}</li>
        <li>{t("Mode difficile : un loup 🐺 arrive chaque minute pour manger une brebis. Mets-toi entre le loup et la brebis : il s'enfuit.", "Hard mode: a wolf 🐺 comes every minute to eat a sheep. Stand between the wolf and the sheep: it runs away.")}</li>
        <li>{t("Classement : ton meilleur temps dans chaque mode, seulement si aucune brebis n'est perdue. Les 10 premiers de chaque mode gagnent des points.", "Leaderboard: your best time in each mode, only if no sheep is lost. The top 10 in each mode earn points.")}</li>
      </ul>
    </section>
  );
}

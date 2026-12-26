"use client";
/**
 * Visionnage d'une partie d'échecs : lecture automatique (un coup toutes les 5 secondes, en boucle) ou coup par coup
 * (boutons, flèches ← → du clavier, ou toucher un coup dans la liste). Avancer soi-même met la lecture en pause.
 * Bilan de la partie : Stockfish note chaque coup dans le navigateur (stockfish.ts, lib/chess/review.ts, Review.tsx).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RoomView } from "@/lib/chess/logic";
import { nextPly, positions } from "@/lib/chess/positions";
import type { ReplayGame } from "@/lib/chess/replays";
import { useLang } from "@/lib/i18n";
import { isBad, KINDS, review as judge, type Review, type Side } from "@/lib/chess/review";
import Board from "./Board";
import { Comment, Graph, MatePanel, Summary } from "./Review";
import { analyse } from "./stockfish";

const EVERY = 5000;
/** suite d'un mat : un coup toutes les 2 secondes */
const MATE_EVERY = 2000;

/** `reviewNow` : le bilan se lance tout de suite ; `solo` : partie contre le robot (pas de conseils pour lui). */
export default function ReplayPlayer({ game, reviewNow, solo }: { game: ReplayGame; reviewNow?: boolean; solo?: boolean }) {
  const { t } = useLang();
  const all = useMemo(() => positions(game.moves), [game.moves]);
  const total = game.moves.length;
  // `back` : on recule, la pièce ne glisse pas
  const [{ ply, back }, setAt] = useState({ ply: 0, back: false });
  const [auto, setAuto] = useState(false);
  const [asked, ask] = useState(!!reviewNow);
  const [share, setShare] = useState(0);
  const [report, setReport] = useState<Review | null>(null);
  const [failed, fail] = useState(false);
  const [side, setSide] = useState<Side>(game.mine ?? (game.winner === "w" ? "b" : "w"));
  // mat manqué ou laissé, montré à la place de la partie : coups déjà joués, lecture en cours, recul
  const [mate, setMate] = useState<{ step: number; run: boolean; back: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!asked || report) return;
    const stop = new AbortController();
    setShare(0);
    analyse(game.moves, (s) => !stop.signal.aborted && setShare(s), stop.signal).then(
      (lines) => { if (!stop.signal.aborted) setReport(judge(game.moves, lines)); },
      (e) => { if (stop.signal.aborted) return; console.warn("bilan de la partie", e); fail(true); ask(false); },
    );
    return () => stop.abort();
  }, [asked, report, game.moves]);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setAt({ ply: nextPly(ply, total), back: false }), EVERY);
    return () => clearTimeout(timer);
  }, [auto, ply, total]);

  const go = useCallback((to: number | ((p: number) => number)) => {
    setAuto(false);
    setMate(null);
    setAt((s) => {
      const n = Math.max(0, Math.min(total, typeof to === "number" ? to : to(s.ply)));
      return n === s.ply ? s : { ply: n, back: n < s.ply };
    });
  }, [total]);

  const current = report?.moves[ply - 1], line = (mate && current?.mate) || null;
  const steps = line?.moves.length ?? 0;
  const goMate = useCallback((n: number) => setMate((s) => s && { step: Math.max(0, Math.min(steps, n)), run: false, back: n < s.step }), [steps]);
  useEffect(() => {
    if (!mate?.run || mate.step >= steps) return;
    const timer = setTimeout(() => setMate({ step: mate.step + 1, run: true, back: false }), mate.step ? MATE_EVERY : 1000);
    return () => clearTimeout(timer);
  }, [mate, steps]);
  /** la partie jusqu'au début de la suite, puis les coups du mat */
  const before = line ? ply - 1 + line.skip : 0;
  const shown = useMemo(() => (line ? positions([...game.moves.slice(0, before), ...line.moves.map((m) => m.san)]) : null), [line, before, game.moves]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      if (line && mate) goMate(mate.step + d);
      else go((p) => p + d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, goMate, line, mate]);

  function toggle() {
    setMate(null);
    // le premier coup part tout de suite, les suivants toutes les 5 secondes
    if (!auto) setAt({ ply: nextPly(ply, total), back: false });
    setAuto(!auto);
  }

  /** depuis les conseils ou « faute suivante » : va au coup et montre l'échiquier */
  function show(n: number) {
    go(n);
    top.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  const faults = report ? report.moves.flatMap((m, i) => (m.side === side && isBad(m.kind) ? [i + 1] : [])) : [];
  const nextFault = faults.find((n) => n > ply) ?? faults[0];

  const guest = t("Invité", "Guest");
  const players = [{ id: "w", name: game.white.name ?? guest }, { id: "b", name: game.black.name ?? guest }] as RoomView["players"];
  const end = ply === total;
  // la partie à ce moment, vue par un spectateur (du côté des noirs si c'étaient les siens)
  const room: RoomView = {
    id: game.id, name: "", players, me: players.find((p) => p.id === game.mine) ?? null,
    phase: end ? "end" : "play", maxPlayers: 2, autoStart: false, solo: false, host: null, hostColor: null,
    moves: game.moves.slice(0, ply), last: all[ply].last, fen: all[ply].fen,
    winner: end ? game.winner : null, reason: end ? game.reason : "", gamesPlayed: 1,
    botIn: null, elo: null, drawOffer: null, clock: null, speed: "libre", left: null,
  };

  const at = line && mate && shown ? before + mate.step : null, mated = !!mate && mate.step === steps;
  const board: RoomView = at === null || !line || !shown ? room : {
    ...room, moves: [...game.moves.slice(0, before), ...line.moves.slice(0, at - before).map((m) => m.san)], last: shown[at].last, fen: shown[at].fen,
    phase: mated ? "end" : "play", winner: mated ? ((before + steps) % 2 ? "w" : "b") : null, reason: mated ? "Échec et mat" : "",
  };

  return (
    <div className={"stack ch-viewer" + (report ? " ch-reviewed" : "")}>
      {!report && !asked && game.moves.length > 1 && (
        <div className="center">
          {failed && <div className="error" style={{ marginBottom: 10 }}>{t("Le bilan n'a pas pu se faire. Vérifie ta connexion et réessaie ; si ça continue, essaie avec un autre navigateur.", "The review couldn't be done. Check your connection and try again; if it keeps failing, try another browser.")}</div>}
          <button type="button" className="btn" onClick={() => { fail(false); ask(true); }}>📊 {failed ? t("Réessayer le bilan", "Try the review again") : t("Bilan de la partie", "Game review")}</button>
        </div>
      )}
      {!report && asked && (
        <div className="card ch-wait">
          <b role="status">📊 {t("Stockfish regarde chaque coup…", "Stockfish is checking every move…")}</b>
          <div className="ch-wait-bar" role="progressbar" aria-label={t("Avancement du bilan", "Review progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><div style={{ width: `${share * 100}%` }} /></div>
          <span className="small muted">{t("Moins d'une minute en général. Tu peux déjà revoir la partie en dessous.", "Usually less than a minute. You can already replay the game below.")}</span>
        </div>
      )}
      {report && <Summary report={report} names={[players[0].name, players[1].name]} mine={game.mine} solo={solo} side={side} setSide={setSide} show={show} />}
      <div className="ch-replay" ref={top}>
        <button type="button" className={"btn" + (auto ? " secondary" : "") + (report ? " small" : "")} onClick={toggle}>
          {auto ? `⏸ ${t("Pause", "Pause")}` : report ? "▶ Auto" : `▶ ${t("Lecture auto (5 s)", "Autoplay (5 s)")}`}
        </button>
        <div className="ch-replay-steps">
          <button type="button" className="btn secondary small" disabled={ply === 0} onClick={() => go(0)} aria-label={t("Début de la partie", "Start of the game")}>⏮</button>
          <button type="button" className="btn secondary small" disabled={ply === 0} onClick={() => go((p) => p - 1)} aria-label={t("Coup précédent", "Previous move")}>◀</button>
          <b>{ply} / {total}</b>
          <button type="button" className="btn secondary small" disabled={end} onClick={() => go((p) => p + 1)} aria-label={t("Coup suivant", "Next move")}>▶</button>
          <button type="button" className="btn secondary small" disabled={end} onClick={() => go(total)} aria-label={t("Fin de la partie", "End of the game")}>⏭</button>
        </div>
        {nextFault !== undefined && <button type="button" className="btn secondary small" onClick={() => go(nextFault)}>{t("Faute suivante", "Next mistake")} →</button>}
      </div>
      {line && mate && current ? <MatePanel line={line} played={current.san} first={before} step={mate.step} go={goMate} close={() => setMate(null)} />
        : report && <Comment move={current} name={current ? players[current.side === "w" ? 0 : 1].name : ""} mine={!!current && current.side === game.mine} onMate={() => { setAuto(false); setMate({ step: 0, run: true, back: false }); }} />}
      <Board room={board} replay={line && mate ? (mate.back || !mate.step ? "still" : "glide") : back ? "still" : "glide"} mark={current && !line ? { kind: current.kind, square: current.to, best: current.best } : null} />
      {report && <Graph report={report} ply={ply} go={go} />}
      <div className="card ch-replay-moves" aria-label={t("Coups de la partie", "Moves")}>
        {game.moves.map((m, i) => (
          <span key={i}>
            {i % 2 === 0 && <i>{1 + i / 2}.</i>}
            <button type="button" className={ply === i + 1 ? "active" : ""} aria-current={ply === i + 1 ? "step" : undefined} onClick={() => go(i + 1)}
              title={report ? t(KINDS[report.moves[i].kind].fr, KINDS[report.moves[i].kind].en) : undefined}>{m}{report && isBad(report.moves[i].kind) && <em className={"ch-sign k-" + report.moves[i].kind}>{KINDS[report.moves[i].kind].sign}</em>}</button>
          </span>
        ))}
      </div>
    </div>
  );
}

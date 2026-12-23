"use client";
/**
 * Visionnage d'une partie d'échecs : lecture automatique (un coup toutes les 5 secondes, en boucle) ou coup par coup
 * (boutons, flèches ← → du clavier, ou toucher un coup dans la liste). Avancer soi-même met la lecture en pause.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { RoomView } from "@/lib/chess/logic";
import { nextPly, positions } from "@/lib/chess/positions";
import type { ReplayGame } from "@/lib/chess/replays";
import { useLang } from "@/lib/i18n";
import Board from "./Board";

const EVERY = 5000;

export default function ReplayPlayer({ game }: { game: ReplayGame }) {
  const { t } = useLang();
  const all = useMemo(() => positions(game.moves), [game.moves]);
  const total = game.moves.length;
  // `back` : on recule, la pièce ne glisse pas
  const [{ ply, back }, setAt] = useState({ ply: 0, back: false });
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setAt({ ply: nextPly(ply, total), back: false }), EVERY);
    return () => clearTimeout(timer);
  }, [auto, ply, total]);

  const go = useCallback((to: number | ((p: number) => number)) => {
    setAuto(false);
    setAt((s) => {
      const n = Math.max(0, Math.min(total, typeof to === "number" ? to : to(s.ply)));
      return n === s.ply ? s : { ply: n, back: n < s.ply };
    });
  }, [total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      go((p) => p + (e.key === "ArrowRight" ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  function toggle() {
    // le premier coup part tout de suite, les suivants toutes les 5 secondes
    if (!auto) setAt({ ply: nextPly(ply, total), back: false });
    setAuto(!auto);
  }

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

  return (
    <div className="stack">
      <div className="ch-replay">
        <button type="button" className={"btn" + (auto ? " secondary" : "")} onClick={toggle}>
          {auto ? `⏸ ${t("Pause", "Pause")}` : `▶ ${t("Lecture auto (5 s)", "Autoplay (5 s)")}`}
        </button>
        <div className="ch-replay-steps">
          <button type="button" className="btn secondary small" disabled={ply === 0} onClick={() => go(0)} aria-label={t("Début de la partie", "Start of the game")}>⏮</button>
          <button type="button" className="btn secondary small" disabled={ply === 0} onClick={() => go((p) => p - 1)} aria-label={t("Coup précédent", "Previous move")}>◀</button>
          <b>{ply} / {total}</b>
          <button type="button" className="btn secondary small" disabled={end} onClick={() => go((p) => p + 1)} aria-label={t("Coup suivant", "Next move")}>▶</button>
          <button type="button" className="btn secondary small" disabled={end} onClick={() => go(total)} aria-label={t("Fin de la partie", "End of the game")}>⏭</button>
        </div>
      </div>
      <Board room={room} replay={back ? "still" : "glide"} />
      <div className="card ch-replay-moves" aria-label={t("Coups de la partie", "Moves")}>
        {game.moves.map((m, i) => (
          <span key={i}>
            {i % 2 === 0 && <i>{1 + i / 2}.</i>}
            <button type="button" className={ply === i + 1 ? "active" : ""} aria-current={ply === i + 1 ? "step" : undefined} onClick={() => go(i + 1)}>{m}</button>
          </span>
        ))}
      </div>
    </div>
  );
}

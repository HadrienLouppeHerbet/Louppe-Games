"use client";
import { ScreenQr } from "@/components/Qr";
import Alarm from "@/components/Alarm";
/**
 * Échecs : écran de classe, la partie en cours en grand, à projeter au tableau
 * pendant que les deux élèves jouent sur leur appareil (vue spectateur).
 * Le formateur y choisit le thème des pièces affiché au tableau (gardé dans ce navigateur, et sur son compte
 * s'il est inscrit comme élève de la classe Formateur, sinon la session le remettrait au chargement).
 */
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Board from "@/components/chess/Board";
import { rememberChessSet, useChessSet } from "@/components/chess/chessSet";
import { CHESS_SETS, isChessSet } from "@/lib/chess/sets";
import { api, usePoll, useSession, POLL } from "@/lib/client";
import type { RoomView } from "@/lib/chess/logic";
import { withoutSurname as short } from "@/lib/firstName";

export default function ChessScreen() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error } = usePoll(() => api<{ room: RoomView }>(`/api/chess/rooms/${id}?admin=1`).then((d) => d.room), POLL.screen);
  const [full, setFull] = useState(false);
  const set = useChessSet();
  const chooseSet = (v: string) => {
    if (!isChessSet(v)) return;
    rememberChessSet(v);
    if (session?.student?.id) api("/api/profil", { body: { action: "chessSet", set: v } }).catch(() => {});
  };

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  useEffect(() => {
    if (session && !session.staff) window.location.href = "/?formateur=1";
  }, [session]);

  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  if (error) return <div className="screen"><div className="error">{(error as Error).message}</div></div>;
  if (!room) return <div className="screen"><p className="muted pulse center">Chargement…</p></div>;

  return (
    <div className="screen ch-screen-page">
      <header className="screen-head">
        <h1>♟ {short(room.name)}</h1>
        <div className="row">
          {room.phase !== "lobby" && <span className="badge gold">{room.players.map((p) => short(p.name)).join(" contre ")}</span>}
          <label className="screen-set">
            Pièces{" "}
            <select value={set} onChange={(e) => chooseSet(e.target.value)}>
              {CHESS_SETS.map((s) => <option key={s.id} value={s.id}>{s.fr}</option>)}
            </select>
          </label>
          <Alarm slug="chess" id={id} />
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>

      {room.phase === "lobby" ? (
        <section className="screen-banner">
          <div className="screen-big">📱 Rejoignez la salle « {short(room.name)} » sur votre appareil</div>
          <ScreenQr slug="chess" id={room.id} />
          <div className="screen-sub">{room.players.length} / 2 joueurs{room.players.length ? " · " + room.players.map((p) => short(p.name)).join(", ") : ""}</div>
        </section>
      ) : (
        <Board key={room.gamesPlayed} room={room} screen />
      )}
    </div>
  );
}

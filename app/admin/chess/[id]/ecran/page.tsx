"use client";
/**
 * Échecs : écran de classe, la partie en cours en grand, à projeter au tableau
 * pendant que les deux élèves jouent sur leur appareil (vue spectateur).
 */
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Board from "@/components/chess/Board";
import { api, usePoll, useSession, POLL } from "@/lib/client";
import type { RoomView } from "@/lib/chess/logic";

export default function ChessScreen() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error } = usePoll(() => api<{ room: RoomView }>(`/api/chess/rooms/${id}?admin=1`).then((d) => d.room), POLL.screen);
  const [full, setFull] = useState(false);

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
    <div className="screen">
      <header className="screen-head">
        <h1>♟ {room.name}</h1>
        <div className="row">
          {room.phase !== "lobby" && <span className="badge gold">{room.players.map((p) => p.name).join(" contre ")}</span>}
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>

      {room.phase === "lobby" ? (
        <section className="screen-banner">
          <div className="screen-big">📱 Rejoignez la salle « {room.name} » sur votre appareil</div>
          <div className="screen-sub">{room.players.length} / 2 joueurs{room.players.length ? " · " + room.players.map((p) => p.name).join(", ") : ""}</div>
        </section>
      ) : (
        <Board key={room.gamesPlayed} room={room} screen />
      )}
    </div>
  );
}

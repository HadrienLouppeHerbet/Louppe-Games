"use client";
import { ScreenQr } from "@/components/Qr";
/**
 * Écran de classe : la partie en cours, en grand, à projeter au tableau.
 * Vue « spectateur » : les cartes ne sont visibles qu'une fois révélées.
 */
import { useParams } from "next/navigation";
import { StepTimer } from "@/components/StepTimer";
import { useEffect, useState } from "react";
import { Countdown } from "@/components/common";
import TrainStage from "@/components/train/Stage";
import { Avatar, LootTokens, nameOf, PlayOrder, WaitingWagon } from "@/components/train/Train";
import { api, usePoll, useSession, POLL } from "@/lib/client";
import { LangProvider } from "@/lib/i18n";
import type { RoomView } from "@/lib/train/logic";

export default function ClassScreen() {
  return (
    <LangProvider forced="fr">
      <Screen />
    </LangProvider>
  );
}

function Screen() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data: room, error } = usePoll(() => api<{ room: RoomView }>(`/api/train/rooms/${id}?screen=1`).then((d) => d.room), POLL.screen);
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

  const player = (pid: string | undefined | null) => room.players.find((p) => p.id === pid);
  const compact = room.phase === "planning" || room.phase === "resolving";

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>🤠 {room.name}</h1>
        <div className="row">
          {room.level === "4e" && <span className="badge">💬 Niveau 4e</span>}
          {room.phase !== "lobby" && room.phase !== "end" && <span className="badge gold">Manche {room.round}</span>}
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>

      {(room.phase === "planning" || room.phase === "resolving") && (
        <StepTimer slug="train" timer={room.timer} serverNow={room.serverNow} speed={room.speed} lobby={false} canManage={false} act={async () => {}} />
      )}

      {room.phase !== "lobby" && (
        // train en grand (replié sur 2-3 lignes si besoin), animations ralenties pour être suivies au tableau
        <TrainStage
          room={room}
          maxScale={3}
          maxRows={3}
          speed={1.8}
          reserveHeight={compact ? 250 : 380}
          highlightId={room.phase === "resolving" ? room.turn?.playerId : null}
        />
      )}

      <section className={`screen-banner ${compact ? "compact" : ""}`}>
        {room.phase === "lobby" && (
          <>
            <div className="screen-big">📱 Rejoignez la salle « {room.name} » sur votre téléphone</div>
            <ScreenQr slug="train" id={room.id} size="min(26vh, 240px)" />
            <div className="screen-sub">{room.players.length} / {room.maxPlayers} bandits</div>
            <div style={{ width: "min(100%, 1100px)", margin: "12px auto 0" }}>
              <WaitingWagon players={room.players} />
            </div>
          </>
        )}

        {room.phase === "planning" && (
          <>
            <div className="screen-big">🃏 Programmez vos {room.planSize} cartes en secret !</div>
            <PlayOrder room={room} mini />
          </>
        )}

        {room.phase === "resolving" && (
          <>
            {room.lastPhrase && (
              <div className="screen-phrase" lang="en">
                <Avatar char={player(room.lastPhrase.playerId)?.avatar ?? "luz"} size={56} /> « {room.lastPhrase.text} »
              </div>
            )}
            {room.turn ? (
              <div className="screen-big">
                👉 <Avatar char={player(room.turn.playerId)?.avatar ?? "luz"} size={44} /> À <b>{nameOf(room, room.turn.playerId)}</b> de révéler sa carte {room.turn.pass + 1}
                {room.level === "4e" && <span className="screen-sub"> — et de dire sa phrase !</span>}
              </div>
            ) : (
              <div className="screen-big">🚃 Fin de la manche…</div>
            )}
            <PlayOrder room={room} mini turnId={room.turn?.playerId} />
          </>
        )}

        {room.phase === "roundEnd" && (
          <>
            <div className="screen-big">🪝 Le wagon {room.detached?.car ?? ""} se détache !</div>
            {room.detached && room.detached.loot > 0 && (
              <div className="screen-phrase">
                💰 Il contenait <b>&nbsp;{room.detached.loot} $&nbsp;</b>
                {room.detached.to ? <>→ <Avatar char={player(room.detached.to)?.avatar ?? "luz"} size={56} /> {nameOf(room, room.detached.to)}</> : "… perdus !"}
              </div>
            )}
            <ul className="screen-log">{room.log.slice(-4).map((l, i) => <li key={i}>{l.text}</li>)}</ul>
            <div className="screen-sub">Manche suivante dans <Countdown endsAt={room.phaseEndsAt} serverNow={room.serverNow} /></div>
          </>
        )}

        {room.phase === "end" && (
          <>
            <div className="screen-big" style={{ fontSize: "clamp(2rem, 5vw, 4.5rem)" }}>
              {room.draw ? "🏜️ Partie nulle : plus personne à bord !" : <>🏆 {room.winners.map((w) => nameOf(room, w)).join(" et ")} {room.winners.length > 1 ? "gagnent" : "gagne"} !</>}
            </div>
            <div className="screen-avatars">
              {room.winners.map((w) => <span key={w} className="screen-who"><Avatar char={player(w)?.avatar ?? "luz"} size={110} />{nameOf(room, w)}</span>)}
            </div>
          </>
        )}
      </section>

      {room.phase !== "lobby" && (
        <section className="screen-bandits">
          {room.order.map((pid) => {
            const p = player(pid)!;
            return (
              <div key={pid} className="screen-bandit" style={{ opacity: p.status === "eliminated" ? 0.4 : 1 }}>
                <Avatar char={p.avatar} size={44} />
                <div>
                  <b>{p.name}</b> {p.status === "eliminated" && "☠️"} {room.firstPlayer === pid && room.phase !== "end" && <span className="badge gold">1er</span>}
                  <div><LootTokens loot={p.loot} /></div>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

"use client";
/**
 * Écran de classe : la partie en cours, en grand, à projeter au tableau.
 * Vue « spectateur » : les cartes ne sont visibles qu'une fois révélées.
 */
import { useParams } from "next/navigation";
import Alarm from "@/components/Alarm";
import { useEffect, useState } from "react";
import { useLeft } from "@/components/party/Shell";
import { ScreenQr } from "@/components/Qr";
import { Tick, Time } from "@/components/train/icons";
import { playOrder } from "@/components/train/order";
import TrainStage from "@/components/train/Stage";
import { Avatar, brief, WaitingTrain } from "@/components/train/Train";
import StandbyNote from "@/components/Standby";
import { api, usePoll, useSession, POLL } from "@/lib/client";
import { LangProvider } from "@/lib/i18n";
import type { RoomView } from "@/lib/train/logic";
import { shortNames } from "@/lib/werewolf/story";

export default function ClassScreen() {
  return (
    <LangProvider forced="fr">
      <Screen />
    </LangProvider>
  );
}

const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} et ${a.at(-1)}` : a[0] ?? "");
function Clock({ room }: { room: RoomView }) {
  const tm = room.timer, s = useLeft(room.phase === "roundEnd" ? room.phaseEndsAt : tm?.endsAt ?? null, room.serverNow);
  const left = tm?.paused ? Math.ceil((tm.left ?? 0) / 1000) : s;
  return left === null ? null : <span className={`tw-clock ${!tm?.paused && left <= 10 && room.phase !== "roundEnd" ? "low" : ""}`} role="timer"><Time paused={tm?.paused} />{left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : left}</span>;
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

  const names = shortNames(room.players), lobby = room.phase === "lobby", first = playOrder(room).map((p) => p.id);
  return (
    <div className="screen tw-screen">
      <StandbyNote room={room} />
      <header className="screen-head">
        <h1>{room.name}{!lobby && room.phase !== "end" && <small>Manche {room.phase === "roundEnd" ? room.round - 1 : room.round}</small>}</h1>
        <div className="row">
          {room.level === "4e" && <span className="badge">Niveau 4e</span>}
          <Clock room={room} />
          <Alarm slug="train" id={id} />
          <button className="btn secondary small" onClick={toggleFull}>{full ? "↙ Quitter le plein écran" : "⛶ Plein écran"}</button>
        </div>
      </header>
      {lobby ? (
        <section className="screen-banner tw-wait">
          <div className="screen-big">📱 Rejoignez la salle « {room.name} » sur votre téléphone</div>
          <ScreenQr slug="train" id={room.id} size="min(30vh, 300px)" />
          <div className="screen-sub">{room.players.length} / {room.maxPlayers} bandits</div>
        </section>
      ) : (
        // animations ralenties pour être suivies au tableau
        <div className="tw-view"><TrainStage room={room} speed={1.8} max={2.4} big /></div>
      )}
      {lobby ? <WaitingTrain players={room.players} /> : (
        <div className="tw-low">
          <section className="tw-panel"><Message room={room} /></section>
          <ol className="tw-rows">
            {[...first, ...room.order.filter((x) => !first.includes(x))].map((pid, i) => {
              const p = room.players.find((x) => x.id === pid);
              if (!p) return null;
              const out = p.status === "eliminated", loot = p.loot.reduce((a, b) => a + b, 0);
              return <li key={pid} className={`${out ? "out" : ""} ${room.turn?.playerId === pid ? "turn" : ""} ${room.phase === "end" && room.winners.includes(pid) ? "won" : ""}`}>{!out && room.phase !== "end" && <i>{i + 1}</i>}<Avatar char={p.avatar} size={40} /><span>{names[pid]}</span>{room.phase === "planning" && p.ready && <Tick />}{loot > 0 && <b>{loot} $</b>}</li>;
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

function Message({ room }: { room: RoomView }) {
  const names = shortNames(room.players), who = (id: string) => names[id] ?? "?";
  if (room.phase === "planning") {
    const alive = playOrder(room);
    return <div className="tw-text"><h2>Programmez vos {room.planSize} cartes en secret !</h2><p>{alive.filter((p) => p.ready).length} sur {alive.length} sont prêts.</p></div>;
  }
  if (room.phase === "resolving") {
    const last = room.log.filter((l) => l.round === room.round && l.step === room.stepIndex - 1).map((l) => brief(l.text, room.players, names)).join(" ");
    return (
      <>
        {room.turn && <span className="tw-next"><Avatar char={room.players.find((p) => p.id === room.turn!.playerId)?.avatar ?? "luz"} size={90} /></span>}
        <div className="tw-text">
          <h2>{room.turn ? `À ${who(room.turn.playerId)} de révéler sa carte ${room.turn.pass + 1}${room.level === "4e" ? ", et de dire sa phrase" : ""}` : "Fin de la manche…"}</h2>
          {room.lastPhrase && <p className="tw-said" lang="en">“{room.lastPhrase.text}”</p>}
          {last && <p className="tw-before">{last}</p>}
        </div>
      </>
    );
  }
  if (room.phase === "roundEnd") {
    const d = room.detached, lost = (d?.riders ?? []).map(who);
    return (
      <div className="tw-text">
        <h2>Le wagon {d?.car ?? ""} est tombé !</h2>
        <p>{lost.length ? `${list(lost)} ${lost.length > 1 ? "tombent" : "tombe"} avec lui.` : "Il était vide."} {!!d?.loot && (d.to ? `Son butin, ${d.loot} $, va à ${who(d.to)}.` : `Son butin, ${d.loot} $, est perdu.`)}</p>
      </div>
    );
  }
  return <div className="tw-text"><h2>{room.draw ? "Plus personne à bord : partie nulle !" : `${list(room.winners.map(who))} ${room.winners.length > 1 ? "gagnent" : "gagne"} !`}</h2></div>;
}

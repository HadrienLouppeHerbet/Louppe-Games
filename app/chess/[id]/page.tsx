"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Lobby, useGameRoom } from "@/components/common";
import { HostBar } from "@/components/HostRoom";
import StudentBar from "@/components/StudentBar";
import RoomChat from "@/components/RoomChat";
import Board from "@/components/chess/Board";
import ReplayPlayer from "@/components/chess/ReplayPlayer";
import type { ReplayGame } from "@/lib/chess/replays";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/chess/logic";
import { useSession } from "@/lib/client";
import { withoutSurname } from "@/lib/firstName";

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="chess"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const {id} = useParams<{id:string}>();
  const router = useRouter();
  const {session} = useSession();
  const {room,error,act,join,forget} = useGameRoom<RoomView>("chess",id);
  const {t} = useLang();
  // bilan de la partie finie : gardé si l'hôte revient au salon, fermé dès qu'une nouvelle partie commence
  const [review,setReview] = useState<ReplayGame | null>(null);
  const playing = room?.phase === "play";
  useEffect(()=>{ if(playing) setReview(null); },[playing]);
  function openReview() {
    if(!room) return;
    const side = (pid?: string | null) => pid === room.players[0]?.id ? "w" as const : pid === room.players[1]?.id ? "b" as const : null;
    const who = (i: number) => ({name: withoutSurname(room.players[i]?.name ?? "?"), classe: ""});
    setReview({id: room.id, at: 0, white: who(0), black: who(1), winner: room.winner ? side(room.winner) : null, reason: room.reason,
      plies: room.moves.length, mine: room.me ? side(room.me.id) : null, moves: room.moves});
    window.scrollTo({top: 0});
  }
  return <>
    <StudentBar session={session} back={{href:"/chess",label:"← Échecs"}}/>
    <main className="container stack" style={{maxWidth:820}}>
      {error && <div className="error">{error.message}</div>}
      {!room && !error && <p>Chargement…</p>}
      {room && <>
        {!room.solo && room.phase !== "play" && <HostBar slug="chess" room={room} session={session} act={act} minPlayers={2}/>}
        {review && !playing ? <>
          <div className="ch-review-top"><h1>📊 {t("Bilan de la partie","Game review")}</h1>
            <button type="button" className="btn ghost small" onClick={()=>setReview(null)}>{t("← Retour à la partie","← Back to the game")}</button></div>
          <ReplayPlayer game={review} solo={room.solo} reviewNow/>
        </> : room.phase==="lobby" ? <>
          <h1>{withoutSurname(room.name)}</h1>
          <Lobby speed={room.speed} game="chess" players={room.players} host={room.host} meId={room.me?.id ?? null}
            maxPlayers={2} autoStart={room.autoStart} extra={room.host && room.hostColor && <div className="badge gold" style={{alignSelf:"center"}}>{withoutSurname(room.host)} aura les {room.hostColor==="w" ? "blancs" : "noirs"}, son adversaire les {room.hostColor==="w" ? "noirs" : "blancs"}.</div>}
            canJoin={!!session?.student} onJoin={join}
            onLeave={async()=>{await act({action:"leave"}); forget(); router.push("/chess");}}/>
        </> : <Board key={room.gamesPlayed} room={room} act={act} onReview={openReview}/>}
        {!room.solo && <RoomChat game="chess" room={room} act={act}/>}
      </>}
    </main>
  </>;
}


"use client";
import { useParams, useRouter } from "next/navigation";
import { Lobby, useGameRoom } from "@/components/common";
import { HostBar } from "@/components/HostRoom";
import StudentBar from "@/components/StudentBar";
import RoomChat from "@/components/RoomChat";
import Board from "@/components/chess/Board";
import type { RoomView } from "@/lib/chess/logic";
import { useSession } from "@/lib/client";
import { withoutSurname } from "@/lib/firstName";

export default function ChessRoom() {
  const {id} = useParams<{id:string}>();
  const router = useRouter();
  const {session} = useSession();
  const {room,error,act,join,forget} = useGameRoom<RoomView>("chess",id);
  return <>
    <StudentBar session={session} back={{href:"/chess",label:"← Échecs"}}/>
    <main className="container stack" style={{maxWidth:820}}>
      {error && <div className="error">{error.message}</div>}
      {!room && !error && <p>Chargement…</p>}
      {room && <>
        {!room.solo && room.phase !== "play" && <HostBar slug="chess" room={room} session={session} act={act} minPlayers={2}/>}
        {room.phase==="lobby" ? <>
          <h1>{withoutSurname(room.name)}</h1>
          <Lobby speed={room.speed} game="chess" players={room.players} host={room.host} meId={room.me?.id ?? null}
            maxPlayers={2} autoStart={room.autoStart} extra={room.host && room.hostColor && <div className="badge gold" style={{alignSelf:"center"}}>{withoutSurname(room.host)} aura les {room.hostColor==="w" ? "blancs" : "noirs"}, son adversaire les {room.hostColor==="w" ? "noirs" : "blancs"}.</div>}
            canJoin={!!session?.student} onJoin={join}
            onLeave={async()=>{await act({action:"leave"}); forget(); router.push("/chess");}}/>
        </> : <Board key={room.gamesPlayed} room={room} act={act}/>}
        {!room.solo && <RoomChat game="chess" room={room} act={act}/>}
      </>}
    </main>
  </>;
}


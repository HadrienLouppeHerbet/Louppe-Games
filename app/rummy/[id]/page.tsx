"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import { RummyRules } from "@/components/rummy/Cards";
import { RummyTableApp } from "@/components/rummy/TableApp";
import { RummyGameEnd, RummyRoundEnd } from "@/components/rummy/EndScreens";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { useSession } from "@/lib/client";
import type { RoomView } from "@/lib/rummy/logic";
import { useLang } from "@/lib/i18n";

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="rummy"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("rummy", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  // pendant une manche, le joueur a l'écran plein téléphone (components/rummy/TableApp.tsx)
  if (room?.me && (room.phase === "draw" || room.phase === "discard"))
    return (
      <>
        {/* barre du bas du site (téléphone), sous l'écran de jeu */}
        <StudentBar session={session} />
        <RummyTableApp room={room} act={act} />
        <RoomChat game="rummy" room={room} act={act} />
      </>
    );
  // fin de manche et fin de partie : écrans plein téléphone aussi (components/rummy/EndScreens.tsx)
  if (room?.me && (room.phase === "roundEnd" || room.phase === "end"))
    return (
      <>
        <StudentBar session={session} />
        {room.phase === "roundEnd" ? <RummyRoundEnd room={room} act={act} /> : <RummyGameEnd room={room} act={act} />}
        <RoomChat game="rummy" room={room} act={act} />
      </>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/rummy", label: t("← Tables", "← Tables") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette table n'existe plus.", "This table doesn't exist anymore.")}</h2><Link className="btn" href="/rummy">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <RulesButton><RummyRules /></RulesButton>
            </div>
            <HostBar slug="rummy" room={room} session={session} act={act} minPlayers={2} />
            {room.phase === "lobby" ? (
              <Lobby speed={room.speed}
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="rummy"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/rummy"); }}
                extra={<div className="small muted">{t(`Partie en ${room.rounds} manche${room.rounds > 1 ? "s" : ""}`, `${room.rounds}-round game`)}</div>}
              />
            ) : (
              // partie lancée sans moi : pas de vue spectateur
              <div className="card center stack">
                <h2 style={{ margin: 0 }}>{t("Cette partie a déjà commencé.", "This game has already started.")}</h2>
                <Link className="btn" href="/rummy">{t("Retour aux tables", "Back to tables")}</Link>
              </div>
            )}
            <RoomChat game="rummy" room={room} act={act} />
          </>
        )}
      </main>
    </>
  );
}

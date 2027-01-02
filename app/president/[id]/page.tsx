"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import { PresidentRules } from "@/components/president/Cards";
import { PresidentTableApp } from "@/components/president/TableApp";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { useSession } from "@/lib/client";
import { MIN_PLAYERS, type RoomView } from "@/lib/president/logic";
import { useLang } from "@/lib/i18n";

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="president"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("president", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  // partie lancée : écran plein téléphone (components/president/TableApp.tsx)
  if (room?.me && room.phase !== "lobby")
    return (
      <>
        <PresidentTableApp room={room} act={act} />
        <RoomChat game="president" room={room} act={act} />
      </>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/president", label: t("← Tables", "← Tables") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette table n'existe plus.", "This table doesn't exist anymore.")}</h2><Link className="btn" href="/president">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <RulesButton><PresidentRules /></RulesButton>
            </div>
            <HostBar slug="president" room={room} session={session} act={act} minPlayers={MIN_PLAYERS} />
            {room.phase === "lobby" ? (
              <Lobby speed={room.speed}
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="president"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/president"); }}
                extra={<div className="small muted">{t(`${room.rounds} manches${room.fill ? " · complétée par des robots" : ""}`, `${room.rounds} rounds${room.fill ? " · filled with robots" : ""}`)}</div>}
              />
            ) : (
              <div className="card center stack">
                <h2 style={{ margin: 0 }}>{t("Cette partie a déjà commencé.", "This game has already started.")}</h2>
                <Link className="btn" href="/president">{t("Retour aux tables", "Back to tables")}</Link>
              </div>
            )}
            <RoomChat game="president" room={room} act={act} />
          </>
        )}
      </main>
    </>
  );
}

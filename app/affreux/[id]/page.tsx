"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import { AffreuxRules } from "@/components/affreux/Cards";
import { AffreuxTableApp } from "@/components/affreux/TableApp";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { useSession } from "@/lib/client";
import { MIN_PLAYERS, type RoomView } from "@/lib/affreux/logic";
import { useLang } from "@/lib/i18n";

/** Un robot joue : l'écran suit chacune de ses actions. */
const robotTurn = (r: RoomView) => r.players.some((p) => p.bot && p.id === r.current);

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="affreux"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("affreux", id, robotTurn);
  const notFound = (error as { status?: number } | null)?.status === 404;

  // partie lancée : écran plein téléphone (components/affreux/TableApp.tsx)
  if (room?.me && room.phase !== "lobby")
    return (
      <>
        <AffreuxTableApp room={room} act={act} />
        <RoomChat game="affreux" room={room} act={act} />
      </>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/affreux", label: t("← Tables", "← Tables") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette table n'existe plus.", "This table doesn't exist anymore.")}</h2><Link className="btn" href="/affreux">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <RulesButton><AffreuxRules /></RulesButton>
            </div>
            <HostBar slug="affreux" room={room} session={session} act={act} minPlayers={MIN_PLAYERS} />
            {room.phase === "lobby" ? (
              <Lobby speed={room.speed}
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="affreux"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/affreux"); }}
                extra={<div className="small muted">{t(`Chacun choisira son affreux au début${room.fill ? " · table complétée par des robots" : ""}`, `Everyone picks a villain at the start${room.fill ? " · filled with robots" : ""}`)}</div>}
              />
            ) : (
              <div className="card center stack">
                <h2 style={{ margin: 0 }}>{t("Cette partie a déjà commencé.", "This game has already started.")}</h2>
                <Link className="btn" href="/affreux">{t("Retour aux tables", "Back to tables")}</Link>
              </div>
            )}
            <RoomChat game="affreux" room={room} act={act} />
          </>
        )}
      </main>
    </>
  );
}

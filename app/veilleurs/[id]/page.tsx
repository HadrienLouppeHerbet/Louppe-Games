"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import { VeilleursRules } from "@/components/veilleurs/Rules";
import { VeilleursTableApp } from "@/components/veilleurs/TableApp";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { useSession } from "@/lib/client";
import { LEVELS, MIN_PLAYERS, type RoomView } from "@/lib/veilleurs/logic";
import { useLang } from "@/lib/i18n";

/** Un robot joue : l'écran suit chacune de ses actions. */
const robotTurn = (r: RoomView) => r.players.some((p) => p.bot && p.id === r.current);

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="veilleurs"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t, lang } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("veilleurs", id, robotTurn);
  const notFound = (error as { status?: number } | null)?.status === 404;

  // partie lancée : écran plein téléphone (components/veilleurs/TableApp.tsx)
  if (room?.me && room.phase !== "lobby")
    return (
      <>
        <VeilleursTableApp room={room} act={act} />
        <RoomChat game="veilleurs" room={room} act={act} />
      </>
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/veilleurs", label: t("← Tables", "← Tables") }} />
      <main className="container stack" style={{ maxWidth: 1100 }}>
        {notFound && <div className="card center"><h2>{t("Cette table n'existe plus.", "This table doesn't exist anymore.")}</h2><Link className="btn" href="/veilleurs">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <RulesButton><VeilleursRules /></RulesButton>
            </div>
            <HostBar slug="veilleurs" room={room} session={session} act={act} minPlayers={MIN_PLAYERS} />
            {room.phase === "lobby" ? (
              <Lobby speed={room.speed}
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="veilleurs"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/veilleurs"); }}
                extra={<div className="small muted">{LEVELS[room.level].e} {LEVELS[room.level].name[lang === "fr" ? 0 : 1]} · {t(`tous dans la même équipe${room.fill ? " · table complétée par des robots" : ""}`, `everyone on the same team${room.fill ? " · filled with robots" : ""}`)}</div>}
              />
            ) : (
              <div className="card center stack">
                <h2 style={{ margin: 0 }}>{t("Cette partie a déjà commencé.", "This game has already started.")}</h2>
                <Link className="btn" href="/veilleurs">{t("Retour aux tables", "Back to tables")}</Link>
              </div>
            )}
            <RoomChat game="veilleurs" room={room} act={act} />
          </>
        )}
      </main>
    </>
  );
}

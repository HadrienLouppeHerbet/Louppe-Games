"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SoundButton, useGameSounds } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import { Lobby, Modal } from "@/components/common";
import { amHost, HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import ImposterTools, { Ranking, Rules } from "@/components/imposter/Tools";
import { History } from "@/components/imposter/Board";
import Play from "@/components/imposter/Play";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds, POLL } from "@/lib/client";
import { MIN_PLAYERS, type RoomView } from "@/lib/imposter/logic";
import { useLang } from "@/lib/i18n";

export default function Page() {
  return (
    <Suspense>
      <GameScreen />
    </Suspense>
  );
}

function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const tv = useSearchParams().get("tv") === "1";
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);

  useEffect(() => setCreds(tv ? null : loadCreds("imposter", id)), [id, tv]);

  const url = `/api/imposter/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data: room, error, setData } = usePoll(
    creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room),
    POLL.play,
  );

  useGameSounds("imposter", room);

  // Identifiants plus valables (retiré de la salle…)
  useEffect(() => {
    if (room && creds && !room.me) {
      saveCreds("imposter", id, null);
      setCreds(null);
    }
  }, [room, creds, id]);

  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: RoomView }>(`/api/imposter/rooms/${id}/action`, {
      body: { ...body, pid: creds?.pid, token: creds?.token },
    });
    setData(res.room);
  }

  async function join() {
    const res = await api<{ pid: string; token: string }>(`/api/imposter/rooms/${id}/action`, { body: { action: "join" } });
    const c = { pid: res.pid, token: res.token };
    saveCreds("imposter", id, c);
    setCreds(c);
  }

  const [panel, setPanel] = useState<"rules" | "rank" | "past" | "host" | null>(null);
  const notFound = (error as { status?: number } | null)?.status === 404;
  const guest = !session?.student?.id && !session?.staff;

  if (room && room.phase !== "lobby" && !notFound) {
    const score = room.players.find((p) => p.id === room.me?.id)?.score;
    return (
      <div className={`pt-app pt-imposter ${tv ? "im-tv" : ""}`}>
        <header className="pt-top">
          {!tv && <Link className="pt-back" href="/imposter" aria-label={t("Retour aux salles", "Back to rooms")}>‹</Link>}
          <h1><span>{room.phase === "end" ? t("Fin", "The end") : t(`Manche ${room.round}`, `Round ${room.round}`)}</span><small>{room.name}</small>{score !== undefined && <small>{score} {t(`point${score > 1 ? "s" : ""}`, `point${score === 1 ? "" : "s"}`)}</small>}</h1>
          {!tv && <RoomChat game="imposter" room={room} act={act} />}
          {room.me && !tv && <SoundButton className="pt-ico" />}
          {!tv && <button className="pt-ico" onClick={() => setPanel("rules")} aria-label={t("Règles et classement", "Rules and leaderboard")}>?</button>}
          {!tv && amHost(room, session) && <button className="pt-ico" onClick={() => setPanel("host")} aria-label={t("Gérer la salle", "Manage the room")}>⚙</button>}
        </header>
        <main className="im-main">
          {error && <div className="pt-err">{t("Problème de connexion", "Connection problem")}</div>}
          <Play room={room} act={act} tv={tv} onPast={() => setPanel("past")} />
        </main>
        {panel === "past" && <Modal title={t("Indices des manches", "Clues so far")} onClose={() => setPanel(null)}><History room={room} bare /></Modal>}
        {panel === "host" && <Modal title={t("Ma salle", "My room")} onClose={() => setPanel(null)}>{hostBar(room)}</Modal>}
        {(panel === "rules" || panel === "rank") && (
          <Modal title={panel === "rules" ? t("Règles du jeu", "Game rules") : t("Classement", "Leaderboard")} onClose={() => setPanel(null)}>
            <button className="btn ghost small" onClick={() => setPanel(panel === "rules" ? "rank" : "rules")}>{panel === "rules" ? t("Voir le classement", "See the leaderboard") : t("Voir les règles", "See the rules")}</button>
            {panel === "rules" ? <Rules /> : <Ranking room={room} myName={room.me?.name ?? session?.student?.name} roomOnly={guest} />}
            {panel === "rules" && room.french && <p className="notice small">{t("Dans cette salle créée par un élève, le mot secret et les indices sont en français.", "In this room created by a student, the secret word and the clues are in French.")}</p>}
          </Modal>
        )}
      </div>
    );
  }

  function hostBar(r: RoomView) {
    return (
      <HostBar slug="imposter" room={r} session={session} act={act} minPlayers={MIN_PLAYERS} buttons={[
        { action: "skip", label: t("⏭ Passer le tour", "⏭ Skip turn"), show: r.phase === "clues" },
        { action: "forceVote", label: t("🗳 Clore le vote", "🗳 Close the vote"), show: r.phase === "voting" },
      ]} />
    );
  }

  return (
    <div className={tv ? "tv" : ""}>
      {tv ? null : <StudentBar session={session} back={{ href: "/imposter", label: t("← Salles", "← Rooms") }} />}
      <main className="container stack" style={tv ? { paddingTop: 24 } : undefined}>
        {notFound && (
          <div className="card center">
            <h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2>
            <Link className="btn" href="/imposter">{t("Retour aux salles", "Back to rooms")}</Link>
          </div>
        )}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0 }}>{room.name}</h1>
              <div className="row">
                {room.me && <span className="badge gold">⭐ {room.players.find((p) => p.id === room.me!.id)?.score ?? 0} pts</span>}
                {room.me && !tv && <SoundButton />}
                <ImposterTools room={room} myName={room.me?.name ?? session?.student?.name} roomOnly={!session?.student?.id && !session?.staff} />
              </div>
            </div>
            {!tv && <RoomChat game="imposter" room={room} act={act} />}
            {!tv && hostBar(room)}
            <Lobby
                game="imposter"
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!tv && !!session?.student}
                onJoin={join}
                onLeave={async () => {
                  await act({ action: "leave" });
                  saveCreds("imposter", id, null);
                  router.push("/imposter");
                }}
                extra={room.imposters > 1 ? <div className="badge red" style={{ alignSelf: "center" }}>🕵️ {t(`${room.imposters} imposteurs dans cette partie`, `${room.imposters} imposters in this game`)}</div> : undefined}
              />
          </>
        )}
      </main>
    </div>
  );
}

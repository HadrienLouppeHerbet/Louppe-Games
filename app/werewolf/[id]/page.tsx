"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SoundButton, useGameSounds } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import { Lobby, Modal } from "@/components/common";
import { amHost, HostBar } from "@/components/HostRoom";
import { InviteQr } from "@/components/Qr";
import RoomChat from "@/components/RoomChat";
import GmConsole from "@/components/werewolf/GmConsole";
import { RoleArt, RolesHelp, Story } from "@/components/werewolf/Parts";
import Player from "@/components/werewolf/Player";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds, POLL } from "@/lib/client";
import { ROLES, type RoomView } from "@/lib/werewolf/logic";
import { withoutSurname } from "@/lib/firstName";
import { useLang } from "@/lib/i18n";

export default function WerewolfGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds("werewolf", id)), [id]);

  const [panel, setPanel] = useState<"help" | "host" | null>(null);

  const url = `/api/werewolf/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data: room, error, setData } = usePoll(creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room), POLL.play);

  useGameSounds("werewolf", room);

  // identifiants plus valables (retiré de la salle…)
  useEffect(() => {
    if (room && creds && !room.me && !room.isGm) {
      saveCreds("werewolf", id, null);
      setCreds(null);
    }
  }, [room, creds, id]);

  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: RoomView }>(`/api/werewolf/rooms/${id}/action`, { body: { ...body, pid: creds?.pid, token: creds?.token } });
    setData(res.room);
  }

  const notFound = (error as { status?: number } | null)?.status === 404;

  if (room && room.phase !== "lobby" && !notFound) {
    const boss = amHost(room, session);
    const title = room.phase === "end" ? t("Fin", "The end") : room.phase === "night" ? t(`Nuit ${room.round}`, `Night ${room.round}`) : t(`Jour ${room.round}`, `Day ${room.round}`);
    return (
      <div className="pt-app pt-werewolf">
        <header className="pt-top">
          <Link className="pt-back" href="/werewolf" aria-label={t("Retour aux villages", "Back to villages")}>‹</Link>
          <h1><span>{title}</span><small>{room.name}{room.isGm ? ` · ${t("tu es le maître du jeu", "you are the game master")}` : room.gmName ? ` · ${t("maître du jeu", "game master")} : ${withoutSurname(room.gmName)}` : ""}</small></h1>
          <RoomChat game="werewolf" room={room} act={act} />
          {(room.me || room.isGm) && <SoundButton className="pt-ico" />}
          <button className="pt-ico" onClick={() => setPanel("help")} aria-label={t("Rôles et histoire de la partie", "Roles and story of the game")}>?</button>
          {boss && <button className="pt-ico" onClick={() => setPanel("host")} aria-label={t("Gérer la salle", "Manage the room")}>⚙</button>}
        </header>
        <main className="lg-main">
          {error && <div className="pt-err">{t("Problème de connexion", "Connection problem")}</div>}
          {room.isGm ? <GmConsole room={room} act={act} /> : <Player room={room} act={act} />}
        </main>
        {panel === "help" && <Modal title={t("Les rôles", "The roles")} onClose={() => setPanel(null)}><RolesHelp room={room} /><h3 style={{ margin: 0 }}>{t("Depuis le début", "So far")}</h3><Story room={room} /></Modal>}
        {panel === "host" && <Modal title={t("Ma salle", "My room")} onClose={() => setPanel(null)}><HostBar slug="werewolf" room={room} session={session} act={act} minPlayers={5} /></Modal>}
      </div>
    );
  }

  return (
    <div>
      <StudentBar session={session} back={{ href: "/werewolf", label: t("← Villages", "← Villages") }} />
      <main className="container stack">
        {notFound && (
          <div className="card center">
            <h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2>
            <Link className="btn" href="/werewolf">{t("Retour", "Back")}</Link>
          </div>
        )}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <div className="row">
              {room.isGm ? <span className="badge gold">🎩 {t("Maître du jeu", "Game master")}</span> : room.gmName ? <span className="badge">{t("MJ", "GM")} : {room.gmName}</span> : null}
              {(room.me || room.isGm) && <SoundButton />}
              </div>
            </div>
            <RoomChat game="werewolf" room={room} act={act} />
            <HostBar slug="werewolf" room={room} session={session} act={act} minPlayers={5} />
            {room.isGm ? (
              <>
                {room.players.length < room.maxPlayers && <div className="center"><InviteQr slug="werewolf" id={room.id} className="btn" /></div>}
                <GmConsole room={room} act={act} />
                <LeaveButton act={act} onLeft={() => { saveCreds("werewolf", id, null); router.push("/werewolf"); }} />
              </>
            ) : (
              <Waiting room={room} act={act} onLeft={() => { saveCreds("werewolf", id, null); router.push("/werewolf"); }} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function LeaveButton({ act, onLeft }: { act: (b: Record<string, unknown>) => Promise<void>; onLeft: () => void }) {
  const { t } = useLang();
  return (
    <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={async () => { await act({ action: "leave" }); onLeft(); }}>
      {t("Quitter la salle", "Leave the room")}
    </button>
  );
}

function Waiting({ room, act, onLeft }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; onLeft: () => void }) {
  const { t } = useLang();
  // même salle d'attente que les autres jeux : la table, les joueurs assis autour
  return (
    <Lobby
      game="werewolf"
      players={room.players}
      maxPlayers={room.maxPlayers}
      autoStart={room.autoStart}
      host={room.host}
      meId={room.me?.id ?? null}
      canJoin={false}
      onJoin={async () => {}}
      onLeave={async () => { await act({ action: "leave" }); onLeft(); }}
      extra={
        <div className="small muted">
          {room.hasGm ? t(`Maître du jeu : ${room.gmName}`, `Game master: ${room.gmName}`) : t("Pas encore de maître du jeu", "No game master yet")}
          <div className="lg-cast" role="img" aria-label={room.composition.map((r) => ROLES[r].name).join(", ")}>{room.composition.map((r, i) => <RoleArt key={i} role={r} />)}</div>
        </div>
      }
    />
  );
}

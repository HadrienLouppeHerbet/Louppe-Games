"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SoundButton, useGameSounds } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import { Lobby, RestartIn } from "@/components/common";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import GmConsole from "@/components/werewolf/GmConsole";
import { DeathNews, Graveyard, nameOf, RoleCard, roleLabel, roleName, VoteBoard, Winner } from "@/components/werewolf/Parts";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds, POLL } from "@/lib/client";
import { ROLES, type RoomView } from "@/lib/werewolf/logic";
import { useLang } from "@/lib/i18n";
import { Who } from "@/components/AvatarView";

export default function WerewolfGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds("werewolf", id)), [id]);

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
  const night = room?.phase === "night" && !room.isGm;

  return (
    <div className={night ? "night-mode" : ""}>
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
                <GmConsole room={room} act={act} />
                {room.phase === "lobby" && <LeaveButton act={act} onLeft={() => { saveCreds("werewolf", id, null); router.push("/werewolf"); }} />}
              </>
            ) : (
              <PlayerScreen room={room} act={act} onLeft={() => { saveCreds("werewolf", id, null); router.push("/werewolf"); }} />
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

function PlayerScreen({ room, act, onLeft }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; onLeft: () => void }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const me = room.me;

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (room.phase === "lobby") {
    // même salle d'attente que les autres jeux : la table, les joueurs assis autour
    return (
      <Lobby
        game="werewolf"
        players={room.players}
        maxPlayers={room.maxPlayers}
        autoStart={room.autoStart}
        host={room.host}
        meId={me?.id ?? null}
        canJoin={false}
        onJoin={async () => {}}
        onLeave={async () => { await act({ action: "leave" }); onLeft(); }}
        extra={
          <div className="small muted">
            {room.hasGm ? t(`Maître du jeu : ${room.gmName}`, `Game master: ${room.gmName}`) : t("Pas encore de maître du jeu", "No game master yet")}
            {" · "}{t("Rôles en jeu", "Roles in play")} : {room.composition.map((r) => ROLES[r].emoji).join(" ")}
          </div>
        }
      />
    );
  }

  const wolves = me?.role === "wolf" ? room.players.filter((p) => p.role === "wolf" && p.id !== me.id) : [];
  const lastVision = room.visions[room.visions.length - 1];

  return (
    <>
      {room.phase === "end" && <Winner room={room} />}
      {room.phase === "end" && <RestartIn at={room.restartAt} serverNow={room.serverNow} />}
      {me?.role && <RoleCard role={me.role} dead={!me.alive} />}
      {me && !me.alive && room.phase !== "end" && <div className="notice center">💀 {t("Tu es mort·e. Reste silencieux·se et regarde la suite…", "You are dead. Stay silent and watch what happens…")} 🤫</div>}
      {!me && <div className="notice">{t("Tu regardes ce village en spectateur.", "You are watching this village as a spectator.")}</div>}

      {wolves.length > 0 && room.phase !== "end" && (
        <div className="notice">🐺 {t("Ta meute", "Your pack")} : <b>{wolves.map((w) => w.name).join(", ")}</b></div>
      )}

      {room.phase === "night" && (
        <div className="card center stack night-card">
          <div style={{ fontSize: "3.5rem" }}>🌙</div>
          <div className="big-result">{t("C'est la nuit…", "It's night time…")}</div>
          <p style={{ margin: 0 }}>{t("Ferme les yeux et attends que le maître du jeu t'appelle.", "Close your eyes and wait for the game master to call you.")}</p>
          {room.witchInfo && (
            <div className="notice">🧪 {t("La victime des loups cette nuit", "The werewolves' victim tonight")} : <b>{room.witchInfo.victim ? nameOf(room, room.witchInfo.victim) : t("personne", "nobody")}</b>. {t("Montre ton choix au MJ.", "Show your choice to the GM.")}</div>
          )}
        </div>
      )}

      {me?.role === "seer" && lastVision && room.phase !== "end" && (
        <div className="card center">
          <div className="small muted">🔮 {t(`Ta vision de la nuit ${lastVision.round}`, `Your vision from night ${lastVision.round}`)}</div>
          <div className="big-result">{nameOf(room, lastVision.target)} {t("est", "is")} {roleLabel(lastVision.role, lang)}</div>
          {room.visions.length > 1 && (
            <div className="small muted">
              {t("Avant", "Before")} : {room.visions.slice(0, -1).map((v) => `${nameOf(room, v.target)} (${roleName(v.role, lang)})`).join(", ")}
            </div>
          )}
        </div>
      )}

      {(room.phase === "day" || room.phase === "hunter") && <DeathNews room={room} />}

      {room.phase === "hunter" && (
        <div className="card center">
          🏹 <b>{nameOf(room, room.hunterPending)}</b> {t("était le Chasseur !", "was the Hunter!")}{" "}
          {me?.id === room.hunterPending
            ? t("Désigne au maître du jeu le joueur que tu emportes avec toi.", "Point to the player you take down with you.")
            : t("Il va emporter quelqu'un avec lui…", "They will take someone down with them…")}
        </div>
      )}

      {room.phase === "day" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗳️ {t("Qui est un loup-garou ?", "Who is a werewolf?")}</h2>
          {me?.alive ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{room.myVote ? t("Vote enregistré. Tu peux changer d'avis tant que le MJ n'a pas tranché.", "Vote saved. You can change your mind until the GM decides.") : t("Débattez, puis vote pour éliminer un joueur.", "Discuss, then vote to eliminate a player.")}</p>
              <div className="vote-grid">
                {room.players.filter((p) => p.alive && p.id !== me.id).map((p) => (
                  <button key={p.id} className={`vote-btn ${room.myVote === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "vote", target: p.id })}>
                    <Who p={p} />
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <VoteBoard room={room} />
          {err && <div className="error">{err}</div>}
        </div>
      )}

      {room.phase !== "end" && (
        <div className="card">
          <h3>{t("Villageois", "Villagers")}</h3>
          <div className="players">
            {room.players.map((p) => (
              <span key={p.id} className={`chip ${me?.id === p.id ? "me" : ""} ${p.alive ? "" : "out"}`}>
                <Who p={p} /> {p.role && p.id !== me?.id ? ROLES[p.role].emoji : ""}
              </span>
            ))}
          </div>
        </div>
      )}
      <Graveyard room={room} />
    </>
  );
}

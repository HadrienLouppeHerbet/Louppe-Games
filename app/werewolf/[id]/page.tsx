"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import GmConsole from "@/components/werewolf/GmConsole";
import { DeathNews, Graveyard, nameOf, RoleCard, roleLabel, VoteBoard, Winner } from "@/components/werewolf/Parts";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds } from "@/lib/client";
import { ROLES, type RoomView } from "@/lib/werewolf/logic";

export default function WerewolfGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds("werewolf", id)), [id]);

  const url = `/api/werewolf/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data: room, error, setData } = usePoll(creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room), 1500);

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
      <StudentBar session={session} back={{ href: "/werewolf", label: "← Villages" }} />
      <main className="container stack">
        {notFound && (
          <div className="card center">
            <h2>Cette salle n'existe plus.</h2>
            <Link className="btn" href="/werewolf">Retour</Link>
          </div>
        )}
        {error && !notFound && <div className="error">Problème de connexion : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Chargement…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              {room.isGm ? <span className="badge gold">🎩 Maître du jeu</span> : room.gmName ? <span className="badge">MJ : {room.gmName}</span> : null}
            </div>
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
  return (
    <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={async () => { await act({ action: "leave" }); onLeft(); }}>
      Quitter la salle
    </button>
  );
}

function PlayerScreen({ room, act, onLeft }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; onLeft: () => void }) {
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
    return (
      <div className="card stack center">
        <div className="big-result">{room.players.length} / {room.maxPlayers}</div>
        <p className="muted pulse" style={{ margin: 0 }}>
          {room.hasGm ? `Maître du jeu : ${room.gmName}. ` : "Pas encore de maître du jeu. "}
          {room.autoStart ? "La partie démarre quand le village est complet." : "Le formateur lancera la partie."}
        </p>
        <div className="players" style={{ justifyContent: "center" }}>
          {room.players.map((p) => <span key={p.id} className={`chip ${me?.id === p.id ? "me" : ""}`}>{p.name}</span>)}
        </div>
        <div className="small muted">Rôles en jeu : {room.composition.map((r) => ROLES[r].emoji).join(" ")}</div>
        {me && <LeaveButton act={act} onLeft={onLeft} />}
      </div>
    );
  }

  const wolves = me?.role === "wolf" ? room.players.filter((p) => p.role === "wolf" && p.id !== me.id) : [];
  const lastVision = room.visions[room.visions.length - 1];

  return (
    <>
      {room.phase === "end" && <Winner room={room} />}
      {me?.role && <RoleCard role={me.role} dead={!me.alive} />}
      {me && !me.alive && room.phase !== "end" && <div className="notice center">💀 Tu es mort·e. Reste silencieux·se et regarde la suite… 🤫</div>}
      {!me && <div className="notice">Tu regardes ce village en spectateur.</div>}

      {wolves.length > 0 && room.phase !== "end" && (
        <div className="notice">🐺 Ta meute : <b>{wolves.map((w) => w.name).join(", ")}</b></div>
      )}

      {room.phase === "night" && (
        <div className="card center stack night-card">
          <div style={{ fontSize: "3.5rem" }}>🌙</div>
          <div className="big-result">C'est la nuit…</div>
          <p style={{ margin: 0 }}>Ferme les yeux et attends que le maître du jeu t'appelle.</p>
          {room.witchInfo && (
            <div className="notice">🧪 La victime des loups cette nuit : <b>{room.witchInfo.victim ? nameOf(room, room.witchInfo.victim) : "personne"}</b>. Montre ton choix au MJ.</div>
          )}
        </div>
      )}

      {me?.role === "seer" && lastVision && room.phase !== "end" && (
        <div className="card center">
          <div className="small muted">🔮 Ta vision de la nuit {lastVision.round}</div>
          <div className="big-result">{nameOf(room, lastVision.target)} est {roleLabel(lastVision.role)}</div>
          {room.visions.length > 1 && (
            <div className="small muted">
              Avant : {room.visions.slice(0, -1).map((v) => `${nameOf(room, v.target)} (${ROLES[v.role].name})`).join(", ")}
            </div>
          )}
        </div>
      )}

      {(room.phase === "day" || room.phase === "hunter") && <DeathNews room={room} />}

      {room.phase === "hunter" && (
        <div className="card center">
          🏹 <b>{nameOf(room, room.hunterPending)}</b> était le Chasseur ! {me?.id === room.hunterPending ? "Désigne au maître du jeu le joueur que tu emportes avec toi." : "Il va emporter quelqu'un avec lui…"}
        </div>
      )}

      {room.phase === "day" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗳️ Qui est un loup-garou ?</h2>
          {me?.alive ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{room.myVote ? "Vote enregistré. Tu peux changer d'avis tant que le MJ n'a pas tranché." : "Débattez, puis vote pour éliminer un joueur."}</p>
              <div className="vote-grid">
                {room.players.filter((p) => p.alive && p.id !== me.id).map((p) => (
                  <button key={p.id} className={`vote-btn ${room.myVote === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "vote", target: p.id })}>
                    {p.name}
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
          <h3>Villageois</h3>
          <div className="players">
            {room.players.map((p) => (
              <span key={p.id} className={`chip ${me?.id === p.id ? "me" : ""} ${p.alive ? "" : "out"}`}>
                {p.name} {p.role && p.id !== me?.id ? ROLES[p.role].emoji : ""}
              </span>
            ))}
          </div>
        </div>
      )}
      <Graveyard room={room} />
    </>
  );
}

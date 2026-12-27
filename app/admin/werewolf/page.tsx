"use client";
import { useState } from "react";
import { ChatLog } from "@/components/RoomChat";
import AdminGate from "@/components/AdminGate";
import { InviteQr } from "@/components/Qr";
import GmConsole from "@/components/werewolf/GmConsole";
import { nameOf } from "@/components/werewolf/Parts";
import { api, usePoll, POLL } from "@/lib/client";
import Liveness, { ByLiveness, isAsleep } from "@/components/admin/Liveness";
import { composition, defaultWolves, MAX_PLAYERS, MIN_PLAYERS, ROLES, type RoomSummary, type RoomView } from "@/lib/werewolf/logic";

export default function AdminWerewolf() {
  return (
    <AdminGate>
      <Manager />
    </AdminGate>
  );
}

const PHASE: Record<string, string> = { lobby: "En attente", night: "Nuit", day: "Jour", hunter: "Chasseur", end: "Terminée" };

function Manager() {
  const rooms = usePoll(() => api<{ rooms: RoomView[] }>("/api/werewolf/rooms?admin=1").then((d) => d.rooms), POLL.admin);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <h1 style={{ margin: 0 }}>🐺 Loup-Garou</h1>
      <div className="split">
        <CreateRooms onCreated={rooms.refresh} />
        <div className="stack">
          {rooms.data?.length === 0 && <div className="card muted center">Aucun village. Crée-en à gauche.</div>}
          <ByLiveness rooms={rooms.data ?? []} word="village" masc wrap={(c) => <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>{c}</div>} render={(r) => {
              const alive = r.players.filter((p) => p.alive);
              return (
                <div key={r.id} className={`card stack ${selected === r.id ? "selected-card" : ""} ${isAsleep(r) ? "room-asleep" : ""}`} style={{ padding: 16, cursor: "pointer" }} onClick={() => setSelected(r.id)}>
                  <div className="row between">
                    <b>{r.name}</b>
                    <span className={`badge ${r.phase === "lobby" ? "gold" : r.phase === "end" ? (r.winner === "wolves" ? "red" : "green") : "green"}`}>
                      {r.phase === "end" ? (r.winner === "wolves" ? "Loups gagnants" : "Village gagnant") : PHASE[r.phase]}
                      {r.round && r.phase !== "lobby" && r.phase !== "end" ? ` ${r.round}` : ""}
                    </span>
                  </div>
                  <Liveness idleMs={(r as { idleMs?: number | null }).idleMs} />
                  <div className="small">🎩 {r.gmName ?? <span className="muted">pas de MJ (tu peux mener la partie)</span>}</div>
                  <div className="small muted">
                    {r.phase === "lobby"
                      ? `${r.players.length}/${r.maxPlayers} joueurs`
                      : `${alive.length} en vie · 🐺 ${alive.filter((p) => p.role === "wolf").length} loup(s)`}
                  </div>
                </div>
              );
            }} />
          {selected && <RoomPanel key={selected} id={selected} onDeleted={() => { setSelected(null); rooms.refresh(); }} />}
        </div>
      </div>
    </>
  );
}

function CreateRooms({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [count, setCount] = useState(1);
  const [maxPlayers, setMax] = useState(8);
  const [wolves, setWolves] = useState<string>("");
  const [roles, setRoles] = useState({ seer: true, witch: true, hunter: true, girl: false });
  const [autoStart, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const config = { wolves: wolves === "" ? null : Number(wolves), ...roles };
  const preview = composition(maxPlayers, config);
  const maxWolves = Math.floor((maxPlayers - 1) / 2);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setDone(null);
    setBusy(true);
    try {
      const res = await api<{ rooms: RoomSummary[] }>("/api/werewolf/rooms", { body: { name, count, maxPlayers, autoStart, config } });
      setDone(`Créé : ${res.rooms.map((r) => r.name).join(", ")}`);
      setName("");
      onCreated();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={create}>
      <h2>Nouveaux villages</h2>
      <div className="field">
        <label>Nombre de villages ({count})</label>
        <input type="range" min={1} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} />
      </div>
      <div className="field">
        <label>{count > 1 ? "Nom de base" : "Nom du village"}</label>
        <input value={name} maxLength={30} placeholder="Village" onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label>Joueurs par village ({maxPlayers}, + le MJ)</label>
        <input type="range" min={MIN_PLAYERS} max={MAX_PLAYERS} value={maxPlayers} onChange={(e) => { setMax(Number(e.target.value)); setWolves(""); }} />
      </div>
      <div className="field">
        <label>Loups-garous</label>
        <select value={wolves} onChange={(e) => setWolves(e.target.value)}>
          <option value="">Automatique ({defaultWolves(maxPlayers)})</option>
          {Array.from({ length: maxWolves }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div className="field">
        <label>Rôles spéciaux</label>
        {(["seer", "witch", "hunter", "girl"] as const).map((k) => (
          <label key={k} className="check" style={{ marginBottom: 6 }}>
            <input type="checkbox" checked={roles[k]} onChange={(e) => setRoles({ ...roles, [k]: e.target.checked })} />
            {ROLES[k].emoji} {ROLES[k].name}
          </label>
        ))}
      </div>
      <p className="small muted">
        Avec {maxPlayers} joueurs : {Object.entries(preview.reduce<Record<string, number>>((a, r) => ({ ...a, [r]: (a[r] ?? 0) + 1 }), {}))
          .map(([r, n]) => `${n} ${ROLES[r as keyof typeof ROLES].emoji}`).join(" · ")}
      </p>
      <label className="check">
        <input type="checkbox" checked={autoStart} onChange={(e) => setAuto(e.target.checked)} /> Lancer quand le village est complet et qu'un MJ est là
      </label>
      {err && <div className="error" style={{ marginTop: 12 }}>{err}</div>}
      {done && <div className="notice small" style={{ marginTop: 12 }}>{done}</div>}
      <button className="btn block" style={{ marginTop: 16 }} disabled={busy}>{count > 1 ? `Créer ${count} villages` : "Créer le village"}</button>
    </form>
  );
}

function RoomPanel({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { data: room, error, setData } = usePoll(() => api<{ room: RoomView }>(`/api/werewolf/rooms/${id}?admin=1`).then((d) => d.room), POLL.adminRoom);
  const [confirm, setConfirm] = useState(false);

  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: RoomView }>(`/api/werewolf/rooms/${id}/action`, { body });
    setData(res.room);
  }

  if (error) return <div className="error">{error.message}</div>;
  if (!room) return <div className="card muted pulse">Chargement…</div>;

  return (
    <div className="stack">
      <div className="card row between">
        <div>
          <h2 style={{ margin: 0 }}>{room.name}</h2>
          <div className="small muted">
            {room.gmName ? <>🎩 MJ : {room.gmName}{room.phase !== "lobby" && " — tu peux aussi agir à sa place ci-dessous."}</> : "Pas de MJ élève : c'est toi qui mènes la partie avec les boutons ci-dessous."}
          </div>
        </div>
        <div className="row">
          {room.phase === "lobby" && <InviteQr slug="werewolf" id={room.id} />}
          {room.gmId && (
            <button className="btn ghost small" onClick={() => act({ action: "kick", target: room.gmId }).catch(() => {})}>
              Retirer le MJ
            </button>
          )}
          {confirm ? (
            <>
              <button className="btn danger small" onClick={async () => { await api(`/api/werewolf/rooms/${id}`, { method: "DELETE" }); onDeleted(); }}>Confirmer</button>
              <button className="btn ghost small" onClick={() => setConfirm(false)}>Annuler</button>
            </>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirm(true)}>🗑 Supprimer</button>
          )}
        </div>
      </div>
      {room.phase === "lobby" ? <GmConsole room={room} act={act} teacher /> : <div className="lg-frame pt-werewolf"><GmConsole room={room} act={act} teacher /></div>}
      {room.lastDeaths.length > 0 && room.phase === "night" && (
        <p className="small muted">Dernières victimes : {room.lastDeaths.map((d) => nameOf(room, d)).join(", ")}</p>
      )}
      <ChatLog chat={room.chat} act={(b) => act(b)} />
    </div>
  );
}

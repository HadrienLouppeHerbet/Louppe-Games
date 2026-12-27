"use client";
import { useState } from "react";
import AdminGate from "@/components/AdminGate";
import { api, usePoll, POLL } from "@/lib/client";
import { Who } from "@/components/AvatarView";
import { ChatLog } from "@/components/RoomChat";
import StandbyNote from "@/components/Standby";
import Liveness, { ByLiveness, isAsleep } from "@/components/admin/Liveness";
import { TempoPick } from "@/components/Tempo";
import { InviteQr } from "@/components/Qr";
import { TEMPO, tempoDef, type Speed } from "@/lib/timer";
import type { ChatMessage } from "@/lib/chat";

type BaseView = { id: string; name: string; phase: string; maxPlayers: number; players: { id: string; name: string }[] };

export type AdminDef<V extends BaseView, S> = {
  slug: string;
  title: string;
  /** lien ou bouton à côté du titre */
  tools?: React.ReactNode;
  roomWord: string; // « salle », « table »…
  minPlayers: number;
  maxPlayers: number;
  defaultPlayers: number;
  defaults: S;
  /** champs propres au jeu dans le formulaire de création */
  fields: (s: S, set: (s: S) => void) => React.ReactNode;
  /** résumé d'une salle (vue d'ensemble) */
  summary: (r: V) => React.ReactNode;
  phaseLabel: (r: V) => string;
  /** contenu du panneau de pilotage (plateau, joueurs…) */
  panel: (r: V, act: (b: Record<string, unknown>) => Promise<void>, busy: boolean) => React.ReactNode;
};

export default function SimpleAdmin<V extends BaseView, S extends Record<string, unknown>>({ def }: { def: AdminDef<V, S> }) {
  return (
    <AdminGate>
      <Manager def={def} />
    </AdminGate>
  );
}

function Manager<V extends BaseView, S extends Record<string, unknown>>({ def }: { def: AdminDef<V, S> }) {
  const rooms = usePoll(() => api<{ rooms: V[] }>(`/api/${def.slug}/rooms?admin=1`).then((d) => d.rooms), POLL.admin);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <div className="row between"><h1 style={{ margin: 0 }}>{def.title}</h1>{def.tools}</div>
      <div className="split">
        <CreateForm def={def} onCreated={rooms.refresh} />
        <div className="stack">
          {rooms.data?.length === 0 && <div className="card muted center">Aucune {def.roomWord} pour l'instant.</div>}
          <ByLiveness rooms={rooms.data ?? []} word={def.roomWord} wrap={(c) => <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>{c}</div>} render={(r) => (
              <div key={r.id} className={`card stack ${selected === r.id ? "selected-card" : ""} ${isAsleep(r) ? "room-asleep" : ""}`} style={{ padding: 16, cursor: "pointer" }} onClick={() => setSelected(r.id)}>
                <div className="row between">
                  <b>{r.name}</b>
                  <span className={`badge ${r.phase === "lobby" ? "gold" : "green"}`}>{def.phaseLabel(r)}</span>
                </div>
                <Liveness idleMs={(r as { idleMs?: number | null }).idleMs} />
                <div className="small muted">{def.summary(r)}</div>
                <div className="players">{r.players.map((p) => <span key={p.id} className="chip small" style={{ padding: "3px 8px" }}><Who p={p} /></span>)}</div>
              </div>
            )} />
          {selected && <Panel key={selected} def={def} id={selected} onDeleted={() => { setSelected(null); rooms.refresh(); }} />}
        </div>
      </div>
    </>
  );
}

function CreateForm<V extends BaseView, S extends Record<string, unknown>>({ def, onCreated }: { def: AdminDef<V, S>; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [count, setCount] = useState(1);
  const [maxPlayers, setMax] = useState(def.defaultPlayers);
  const [autoStart, setAuto] = useState(true);
  const [extra, setExtra] = useState<S>(def.defaults);
  // Rural Empire garde le tempo dans ses propres réglages (il change la durée affichée)
  const tempo = !!TEMPO[def.slug] && !("speed" in def.defaults);
  const [speed, setSpeed] = useState<Speed>(tempoDef(def.slug));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setDone(null);
    setBusy(true);
    try {
      const res = await api<{ rooms: { name: string }[] }>(`/api/${def.slug}/rooms`, { body: { name, count, maxPlayers, autoStart, ...(tempo ? { speed } : {}), ...extra } });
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
      <h2>Nouvelles {def.roomWord}s</h2>
      <div className="field">
        <label>Nombre de {def.roomWord}s ({count})</label>
        <input type="range" min={1} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} />
      </div>
      <div className="field">
        <label>{count > 1 ? "Nom de base" : "Nom"}</label>
        <input value={name} maxLength={30} placeholder="(automatique)" onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label>Joueurs ({maxPlayers})</label>
        <input type="range" min={def.minPlayers} max={def.maxPlayers} value={maxPlayers} onChange={(e) => setMax(Number(e.target.value))} />
      </div>
      {def.fields(extra, setExtra)}
      {tempo && <div className="field"><TempoPick slug={def.slug} value={speed} onChange={setSpeed} /></div>}
      <div className="field">
        <label className="check">
          <input type="checkbox" checked={autoStart} onChange={(e) => setAuto(e.target.checked)} /> Lancer quand la {def.roomWord} est complète
        </label>
      </div>
      {err && <div className="error" style={{ marginTop: 12 }}>{err}</div>}
      {done && <div className="notice small" style={{ marginTop: 12 }}>{done}</div>}
      <button className="btn block" style={{ marginTop: 16 }} disabled={busy}>Créer</button>
    </form>
  );
}

function Panel<V extends BaseView, S>({ def, id, onDeleted }: { def: AdminDef<V, S>; id: string; onDeleted: () => void }) {
  const { data: room, error, setData } = usePoll(() => api<{ room: V }>(`/api/${def.slug}/rooms/${id}?admin=1`).then((d) => d.room), POLL.adminRoom);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function act(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ room: V }>(`/api/${def.slug}/rooms/${id}/action`, { body });
      setData(res.room);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="error">{error.message}</div>;
  if (!room) return <div className="card muted pulse">Chargement…</div>;
  return (
    <div className="stack">
      <div className="card stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{room.name}</h2>
          <span className="badge gold">{def.phaseLabel(room)}</span>
        </div>
        <div className="row">
          {(room.phase === "lobby" || room.phase === "end") && (
            <button className="btn" disabled={busy || room.players.length < def.minPlayers} onClick={() => act({ action: "start" })}>
              ▶ {room.phase === "end" ? "Rejouer" : "Lancer la partie"}
            </button>
          )}
          {room.phase === "lobby" && <InviteQr slug={def.slug} id={room.id} className="btn secondary" />}
          {room.phase !== "lobby" && <button className="btn ghost" disabled={busy} onClick={() => act({ action: "lobby" })}>↩ Retour au salon</button>}
          {confirm ? (
            <>
              <button className="btn danger" onClick={async () => { await api(`/api/${def.slug}/rooms/${id}`, { method: "DELETE" }); onDeleted(); }}>Confirmer la suppression</button>
              <button className="btn ghost" onClick={() => setConfirm(false)}>Annuler</button>
            </>
          ) : (
            <button className="btn ghost" onClick={() => setConfirm(true)}>🗑 Supprimer</button>
          )}
        </div>
        {room.phase === "lobby" && room.players.length < def.minPlayers && <p className="small muted" style={{ margin: 0 }}>Il faut au moins {def.minPlayers} joueurs.</p>}
        <StandbyNote room={room} inline />
        {err && <div className="error">{err}</div>}
        <div>
          {room.players.map((p) => (
            <div key={p.id} className="row between" style={{ padding: "5px 0", borderBottom: "1px solid var(--navy-600)" }}>
              <b><Who p={p} /></b>
              <button className="btn ghost small" disabled={busy} onClick={() => act({ action: "kick", target: p.id })}>
                {room.phase === "lobby" || room.phase === "end" ? "Retirer" : "Exclure"}
              </button>
            </div>
          ))}
        </div>
      </div>
      {def.panel(room, act, busy)}
      <ChatLog chat={(room as { chat?: ChatMessage[] | null }).chat} act={act} busy={busy} />
    </div>
  );
}

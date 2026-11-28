"use client";
import { useState } from "react";
import AdminGate from "@/components/AdminGate";
import { EndPanel, History, nameOf, OrderPanel, RevealPanel, Tally } from "@/components/imposter/Board";
import { api, usePoll } from "@/lib/client";
import { MAX_PLAYERS, MIN_PLAYERS, type RoomSummary, type RoomView } from "@/lib/imposter/logic";
import { BUILTIN_WORDS, CATEGORIES } from "@/lib/imposter/words";

export default function AdminImposter() {
  return (
    <AdminGate>
      <Manager />
    </AdminGate>
  );
}

const PHASE_FR: Record<string, string> = {
  lobby: "En attente",
  clues: "Indices",
  voting: "Vote",
  reveal: "Résultat",
  end: "Terminée",
};

function Manager() {
  const rooms = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/imposter/rooms").then((d) => d.rooms), 2500);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <h1>🕵️ The Imposter — salles</h1>
      <div className="split">
        <div className="stack">
          <CreateRoom onCreated={(id) => { rooms.refresh(); setSelected(id); }} />
          <div className="card">
            <h2>Salles ouvertes</h2>
            {rooms.data?.length === 0 && <p className="muted">Aucune salle pour l'instant.</p>}
            {rooms.data?.map((r) => (
              <div key={r.id} className={`room-item ${selected === r.id ? "selected" : ""}`} style={{ cursor: "pointer" }} onClick={() => setSelected(r.id)}>
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">{r.players}/{r.maxPlayers} joueurs</div>
                </div>
                <span className={`badge ${r.phase === "lobby" ? "gold" : r.phase === "end" ? "" : "green"}`}>{PHASE_FR[r.phase]}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          {selected ? (
            <RoomPanel key={selected} id={selected} onDeleted={() => { setSelected(null); rooms.refresh(); }} />
          ) : (
            <div className="card muted center">Sélectionne ou crée une salle pour la piloter.</div>
          )}
        </div>
      </div>
    </>
  );
}

function CreateRoom({ onCreated }: { onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [maxPlayers, setMax] = useState(6);
  const [autoStart, setAuto] = useState(true);
  const [clueMode, setClue] = useState<"written" | "oral">("written");
  const [imposterMode, setImp] = useState<"nothing" | "category" | "decoy">("nothing");
  const [words, setWords] = useState("");
  const [showWords, setShowWords] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ room: RoomSummary }>("/api/imposter/rooms", {
        body: { name, maxPlayers, autoStart, clueMode, imposterMode, words },
      });
      setName("");
      onCreated(res.room.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={create}>
      <h2>Nouvelle salle</h2>
      <div className="field">
        <label>Nom de la salle</label>
        <input value={name} maxLength={40} placeholder="ex. Groupe A" onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label>Nombre de places ({maxPlayers})</label>
        <input type="range" min={MIN_PLAYERS} max={MAX_PLAYERS} value={maxPlayers} onChange={(e) => setMax(Number(e.target.value))} style={{ padding: 0 }} />
      </div>
      <div className="field">
        <label>Indices</label>
        <select value={clueMode} onChange={(e) => setClue(e.target.value as "written" | "oral")}>
          <option value="written">Écrits dans l'appli</option>
          <option value="oral">À l'oral (l'élève valide son tour)</option>
        </select>
      </div>
      <div className="field">
        <label>Ce que reçoit l'imposteur</label>
        <select value={imposterMode} onChange={(e) => setImp(e.target.value as typeof imposterMode)}>
          <option value="nothing">Rien (il sait qu'il est l'imposteur)</option>
          <option value="category">La catégorie du mot (il sait qu'il est l'imposteur)</option>
          <option value="decoy">Un mot proche (il ne sait pas qu'il est l'imposteur)</option>
        </select>
      </div>
      <div className="field">
        <label className="check">
          <input type="checkbox" checked={autoStart} onChange={(e) => setAuto(e.target.checked)} />
          Lancer automatiquement quand la salle est pleine
        </label>
      </div>
      <div className="field">
        <button type="button" className="btn ghost small" onClick={() => setShowWords(!showWords)}>
          {showWords ? "▾" : "▸"} Liste de mots personnalisée {words.trim() ? `(${words.trim().split("\n").length})` : "(optionnel)"}
        </button>
        {showWords && (
          <div style={{ marginTop: 10 }}>
            <textarea rows={6} value={words} onChange={(e) => setWords(e.target.value)} placeholder={"Un mot par ligne :\nmot\nmot ; mot proche ; catégorie\n\nex.\nlibrary ; bookshop ; Places"} />
            <p className="small muted">
              Vide = liste intégrée ({BUILTIN_WORDS.length} mots : {CATEGORIES.join(", ")}).
            </p>
          </div>
        )}
      </div>
      {err && <div className="error" style={{ marginTop: 12 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 16 }} disabled={busy}>{busy ? "Création…" : "Créer la salle"}</button>
    </form>
  );
}

function RoomPanel({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { data: room, error, setData } = usePoll(
    () => api<{ room: RoomView }>(`/api/imposter/rooms/${id}?admin=1`).then((d) => d.room),
    1500,
  );
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function act(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ room: RoomView }>(`/api/imposter/rooms/${id}/action`, { body });
      setData(res.room);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    await api(`/api/imposter/rooms/${id}`, { method: "DELETE" });
    onDeleted();
  }

  if (error) return <div className="error">{error.message}</div>;
  if (!room) return <div className="card muted pulse">Chargement…</div>;

  const link = typeof window !== "undefined" ? `${window.location.origin}/imposter/${room.id}` : "";
  const imposter = room.reveal?.imposterId;

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{room.name}</h2>
          <span className="badge gold">{PHASE_FR[room.phase]}{room.round ? ` · manche ${room.round}` : ""}</span>
        </div>
        <div className="small muted">
          Lien direct : <a href={link} target="_blank" rel="noreferrer">{link}</a> ·{" "}
          <a href={`/imposter/${room.id}?tv=1`} target="_blank" rel="noreferrer">Vue projection 📺</a>
        </div>

        {room.reveal?.word && (
          <div className="notice">
            Mot : <b className="gold">{room.reveal.word}</b>
            {room.reveal.decoy && <> · mot de l'imposteur : <b className="gold">{room.reveal.decoy}</b></>}
            {room.reveal.category && <> · catégorie : {room.reveal.category}</>}
            <br />
            Imposteur : <b style={{ color: "var(--red)" }}>{nameOf(room, imposter)}</b>
          </div>
        )}

        <div className="row">
          {(room.phase === "lobby" || room.phase === "end") && (
            <button className="btn" disabled={busy || room.players.length < MIN_PLAYERS} onClick={() => act({ action: "start" })}>
              ▶ {room.phase === "end" ? "Rejouer (nouveau mot)" : "Lancer la partie"}
            </button>
          )}
          {room.phase === "clues" && <button className="btn secondary" disabled={busy} onClick={() => act({ action: "skip" })}>⏭ Passer le tour de {nameOf(room, room.currentSpeaker)}</button>}
          {room.phase === "voting" && <button className="btn secondary" disabled={busy} onClick={() => act({ action: "forceVote" })}>⚖️ Clore le vote maintenant</button>}
          {room.phase === "reveal" && <button className="btn secondary" disabled={busy} onClick={() => act({ action: "nextRound" })}>⏩ Manche suivante</button>}
          {room.phase !== "lobby" && <button className="btn ghost" disabled={busy} onClick={() => act({ action: "lobby" })}>↩ Retour au salon</button>}
          {confirmDelete ? (
            <>
              <button className="btn danger" onClick={remove}>Confirmer la suppression</button>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Annuler</button>
            </>
          ) : (
            <button className="btn ghost" onClick={() => setConfirmDelete(true)}>🗑 Supprimer</button>
          )}
        </div>
        {room.phase === "lobby" && room.players.length < MIN_PLAYERS && (
          <p className="small muted" style={{ margin: 0 }}>Il faut au moins {MIN_PLAYERS} joueurs pour lancer.</p>
        )}
        {err && <div className="error">{err}</div>}
      </div>

      <div className="card">
        <h3>Joueurs ({room.players.length}/{room.maxPlayers})</h3>
        {room.players.length === 0 && <p className="muted small">Personne n'a encore rejoint.</p>}
        {room.players.map((p) => (
          <div key={p.id} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--navy-600)" }}>
            <span className={!p.alive ? "muted" : ""} style={{ fontWeight: 700, textDecoration: p.alive ? "none" : "line-through" }}>
              {p.name} {p.id === imposter && <span className="badge red">imposteur</span>}{" "}
              {room.phase === "voting" && p.alive && (p.voted ? "✅" : "⏳")}
            </span>
            {p.alive && (
              <button className="btn ghost small" disabled={busy} onClick={() => act({ action: "kick", target: p.id })}>
                {room.phase === "lobby" || room.phase === "end" ? "Retirer" : "Éliminer"}
              </button>
            )}
          </div>
        ))}
      </div>

      {room.phase === "clues" && <div className="card"><h3>Ordre de passage</h3><OrderPanel room={room} /></div>}
      {room.phase === "voting" && (
        <div className="card">
          <h3>Votes en cours</h3>
          <Tally room={room} votes={room.admin?.votes ?? {}} />
        </div>
      )}
      {room.phase === "reveal" && <RevealPanel room={room} />}
      {room.phase === "end" && <EndPanel room={room} />}
      <History room={room} />
    </div>
  );
}

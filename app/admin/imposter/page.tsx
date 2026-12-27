"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ChatLog } from "@/components/RoomChat";
import AdminGate from "@/components/AdminGate";
import { InviteQr } from "@/components/Qr";
import ImposterTools from "@/components/imposter/Tools";
import { History, nameOf } from "@/components/imposter/Board";
import { EndNote, marksOf, RevealNote } from "@/components/imposter/Play";
import Stage from "@/components/imposter/Stage";
import { api, usePoll, POLL } from "@/lib/client";
import Liveness, { ByLiveness, isAsleep } from "@/components/admin/Liveness";
import { MAX_IMPOSTERS, MAX_PLAYERS, maxImpostersFor, MIN_PLAYERS, minPlayersFor, NO_LIMIT, seats, unlimited, type RoomSummary, type RoomView } from "@/lib/imposter/logic";
import type { Preset } from "@/lib/imposter/presets";
import { BUILTIN_WORDS, CATEGORIES, STUDENT_CATEGORIES } from "@/lib/imposter/words";
import { Who } from "@/components/AvatarView";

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
  const rooms = usePoll(() => api<{ rooms: RoomView[] }>("/api/imposter/rooms?admin=1").then((d) => d.rooms), POLL.admin);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "detail">("overview");

  const open = (id: string) => {
    setSelected(id);
    setTab("detail");
  };

  return (
    <div className="stack admin-wide">
      <div className="row between">
        <div className="row">
          <h1 style={{ margin: 0 }}>🕵️ L'Imposteur</h1>
          <ImposterTools myName={null} />
        </div>
        <div className="row">
          <button className={`btn small ${tab === "overview" ? "" : "ghost"}`} onClick={() => setTab("overview")}>Vue d'ensemble</button>
          <button className={`btn small ${tab === "detail" ? "" : "ghost"}`} onClick={() => setTab("detail")}>Pilotage d'une salle</button>
        </div>
      </div>

      {tab === "overview" ? (
        <div className="split imp-split">
          <CreateRoom onCreated={() => rooms.refresh()} />
          <Overview rooms={rooms.data} onOpen={open} onChanged={rooms.refresh} />
        </div>
      ) : (
        <div className="split">
          <div className="card">
            <h2>Salles</h2>
            {rooms.data?.length === 0 && <p className="muted">Aucune salle pour l'instant.</p>}
            <ByLiveness rooms={rooms.data ?? []} wrap={(c) => <>{c}</>} render={(r) => (
              <div key={r.id} className={`room-item ${selected === r.id ? "selected" : ""} ${isAsleep(r) ? "room-asleep" : ""}`} style={{ cursor: "pointer" }} onClick={() => setSelected(r.id)}>
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">{seats(r.players.length, r.maxPlayers)} joueurs</div>
                  <Liveness idleMs={(r as { idleMs?: number | null }).idleMs} />
                </div>
                <PhaseBadge room={r} />
              </div>
            )} />
          </div>
          <div>
            {selected ? (
              <RoomPanel key={selected} id={selected} onDeleted={() => { setSelected(null); setTab("overview"); rooms.refresh(); }} />
            ) : (
              <div className="card muted center">Sélectionne une salle pour la piloter.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseBadge({ room }: { room: RoomView }) {
  const cls = room.phase === "lobby" ? "gold" : room.phase === "end" ? (room.winner === "crew" ? "green" : "red") : "green";
  const label =
    room.phase === "end" ? (room.winner === "crew" ? "Joueurs gagnants" : "Imposteur gagnant") : PHASE_FR[room.phase];
  return <span className={`badge ${cls}`}>{label}{room.round && room.phase !== "lobby" && room.phase !== "end" ? ` · M${room.round}` : ""}</span>;
}

/** Every room on one screen, with the secret info and quick actions. */
function Overview({ rooms, onOpen, onChanged }: { rooms: RoomView[] | null; onOpen: (id: string) => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!rooms) return <div className="card muted pulse">Chargement…</div>;
  if (rooms.length === 0) return <div className="card muted center">Aucune salle. Crée-en à gauche (tu peux en créer plusieurs d'un coup).</div>;

  const startable = rooms.filter((r) => (r.phase === "lobby" || r.phase === "end") && r.players.length >= MIN_PLAYERS);
  const waiting = rooms.filter((r) => r.phase === "lobby");
  const totalPlayers = rooms.reduce((n, r) => n + r.players.length, 0);

  async function startAll() {
    setBusy(true);
    setMsg(null);
    const res = await Promise.allSettled(
      startable.map((r) => api(`/api/imposter/rooms/${r.id}/action`, { body: { action: "start" } })),
    );
    const failed = res.filter((x) => x.status === "rejected").length;
    setMsg(`${res.length - failed} partie(s) lancée(s)${failed ? `, ${failed} échec(s)` : ""}.`);
    setBusy(false);
    onChanged();
  }

  return (
    <div className="stack">
      <div className="card row between">
        <div className="small muted">
          {rooms.length} salle(s) · {totalPlayers} élève(s) connecté(s) · {waiting.length} en attente
        </div>
        <button className="btn small" disabled={busy || startable.length === 0} onClick={startAll}>
          ▶ Lancer / relancer tout ({startable.length})
        </button>
      </div>
      {msg && <div className="notice small">{msg}</div>}
      <ByLiveness rooms={rooms} wrap={(c) => <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>{c}</div>} render={(r) => <OverviewCard key={r.id} room={r} onOpen={() => onOpen(r.id)} />} />
    </div>
  );
}

function OverviewCard({ room, onOpen }: { room: RoomView; onOpen: () => void }) {
  const alive = room.players.filter((p) => p.alive);
  const voted = room.players.filter((p) => p.voted).length;
  const imposters = room.reveal?.imposterIds ?? [];
  let status: React.ReactNode = null;
  if (room.phase === "lobby") status = <>{seats(room.players.length, room.maxPlayers)} joueurs{room.players.length < MIN_PLAYERS ? ` (min. ${MIN_PLAYERS})` : ""}</>;
  else if (room.phase === "clues") status = <>Au tour de <b>{nameOf(room, room.currentSpeaker)}</b></>;
  else if (room.phase === "voting") status = <>Votes : {voted}/{alive.length}</>;
  else if (room.phase === "reveal") status = <>Résultat du vote affiché</>;
  else if (room.phase === "end") status = <>{room.endReason}</>;

  return (
    <div className="card stack" style={{ cursor: "pointer", padding: 16 }} onClick={onOpen}>
      <div className="row between">
        <b>{room.name}</b>
        <PhaseBadge room={room} />
      </div>
      {room.presetName && <div className="small muted">⚙️ {room.presetName}</div>}
      {room.imposters > 1 && <div className="small muted">🕵️ {room.imposters} imposteurs</div>}
      {room.reveal?.word && (
        <div className="small">
          Mot :<b className="gold">{room.reveal.word}</b>
          {room.reveal.decoy && <> / <span className="gold">{room.reveal.decoy}</span></>}
          <br />
          {imposters.length > 1 ? "Imposteurs" : "Imposteur"} : <b style={{ color: "var(--red)" }}>{imposters.map((i) => nameOf(room, i)).join(", ")}</b>
        </div>
      )}
      <div className="small muted">{status}</div>
      <div className="players">
        {room.players.map((p) => (
          <span key={p.id} className={`chip small ${!p.alive ? "out" : ""} ${room.currentSpeaker === p.id ? "speaking" : ""}`} style={{ padding: "3px 8px" }}>
            <Who p={p} />
          </span>
        ))}
      </div>
    </div>
  );
}

type Settings = {
  maxPlayers: number;
  autoStart: boolean;
  clueMode: "written" | "oral";
  englishOnly: boolean;
  imposterMode: "nothing" | "category" | "decoy";
  imposterCount: number;
  words: string;
  /** catégories de la liste intégrée (vide : toutes) ; ignorées si une liste de mots est saisie */
  categories: string[];
};

const DEFAULTS: Settings = { maxPlayers: 6, autoStart: true, clueMode: "written", englishOnly: false, imposterMode: "nothing", imposterCount: 1, words: "", categories: [] };
const sameCats = (a: string[], b: string[]) => a.length === b.length && a.every((c) => b.includes(c));

const countWords = (w: string) => w.split("\n").filter((l) => l.trim()).length;

function CreateRoom({ onCreated }: { onCreated: () => void }) {
  const presets = usePoll(() => api<{ presets: Preset[] }>("/api/imposter/presets").then((d) => d.presets), 60000);
  const [presetId, setPresetId] = useState<string>("");
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [name, setName] = useState("");
  const [count, setCount] = useState(1);
  const [showWords, setShowWords] = useState(false);
  const [saveAs, setSaveAs] = useState<string | null>(null); // nom de la nouvelle config en cours de saisie
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preset = presets.data?.find((p) => p.id === presetId) ?? null;
  const modified =
    !!preset &&
    (preset.maxPlayers !== s.maxPlayers ||
      preset.autoStart !== s.autoStart ||
      preset.clueMode !== s.clueMode ||
      !!preset.englishOnly !== s.englishOnly ||
      preset.imposterMode !== s.imposterMode ||
      (preset.imposterCount ?? 1) !== s.imposterCount ||
      preset.words.trim() !== s.words.trim() ||
      !sameCats(preset.categories ?? [], s.categories));

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
  const toggleCat = (id: string) => set("categories", s.categories.includes(id) ? s.categories.filter((c) => c !== id) : [...s.categories, id]);
  const ownList = countWords(s.words) > 0;

  function choose(id: string) {
    setPresetId(id);
    setErr(null);
    setDone(null);
    setConfirmDel(false);
    setSaveAs(null);
    const p = presets.data?.find((x) => x.id === id);
    setS(p ? { maxPlayers: p.maxPlayers, autoStart: p.autoStart, clueMode: p.clueMode, englishOnly: !!p.englishOnly, imposterMode: p.imposterMode, imposterCount: p.imposterCount ?? 1, words: p.words, categories: p.categories ?? [] } : DEFAULTS);
  }

  async function run(fn: () => Promise<void>) {
    setErr(null);
    setDone(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await api<{ rooms: RoomSummary[] }>("/api/imposter/rooms", {
        body: { name, count, ...s, presetName: preset && !modified ? preset.name : null },
      });
      setName("");
      setDone(`Créé : ${res.rooms.map((r) => r.name).join(", ")}`);
      onCreated();
    });
  };

  const savePreset = (asNew: boolean) =>
    run(async () => {
      const body = asNew ? { name: saveAs, ...s } : { id: preset!.id, name: preset!.name, ...s };
      const res = await api<{ preset: Preset }>("/api/imposter/presets", { body });
      await presets.refresh();
      setPresetId(res.preset.id);
      setS((x) => ({ ...x, words: res.preset.words }));
      setSaveAs(null);
      setDone(asNew ? `Configuration « ${res.preset.name} » enregistrée.` : `Configuration « ${res.preset.name} » mise à jour.`);
    });

  const removePreset = () =>
    run(async () => {
      await api(`/api/imposter/presets?id=${presetId}`, { method: "DELETE" });
      await presets.refresh();
      setDone(`Configuration « ${preset?.name} » supprimée.`);
      setConfirmDel(false);
      setPresetId("");
    });

  return (
    <form className="card" onSubmit={create}>
      <div className="imp-head">
        <h2 style={{ margin: 0 }}>Nouvelles salles</h2>
        <select aria-label="Configuration" value={presetId} onChange={(e) => choose(e.target.value)}>
          <option value="">Réglages manuels</option>
          {presets.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {countWords(p.words) || "mots intégrés"}{countWords(p.words) ? " mots" : ""}
            </option>
          ))}
        </select>
      </div>
      {preset && modified && <p className="small gold" style={{ margin: "4px 0 0" }}>Réglages modifiés par rapport à « {preset.name} ».</p>}

      <div className="imp-grid">
        <div className="field">
          <label>Nombre de salles ({count})</label>
          <input type="range" min={1} max={10} value={count} onChange={(e) => setCount(Number(e.target.value))} style={{ padding: 0 }} />
        </div>
        <div className="field">
          <label>{count > 1 ? "Nom de base" : "Nom de la salle"}</label>
          <input value={name} maxLength={30} placeholder="Groupe" onChange={(e) => setName(e.target.value)} />
          {count > 1 && <p className="small muted imp-hint">Numérotées : {name.trim() || "Groupe"} 1, {name.trim() || "Groupe"} 2…</p>}
        </div>
        <div className="field">
          <label>Places par salle ({unlimited(s.maxPlayers) ? "sans limite" : s.maxPlayers})</label>
          {!unlimited(s.maxPlayers) && <input type="range" min={MIN_PLAYERS} max={MAX_PLAYERS} value={s.maxPlayers} onChange={(e) => {
            const n = Number(e.target.value);
            setS((x) => ({ ...x, maxPlayers: n, imposterCount: Math.min(x.imposterCount, maxImpostersFor(n)) }));
          }} style={{ padding: 0 }} />}
          <label className="check">
            <input type="checkbox" checked={unlimited(s.maxPlayers)} onChange={(e) => setS((x) => ({ ...x, maxPlayers: e.target.checked ? NO_LIMIT : 6, autoStart: !e.target.checked && x.autoStart }))} />
            Sans limite (toute la classe)
          </label>
          <label className="check">
            <input type="checkbox" checked={s.autoStart && !unlimited(s.maxPlayers)} disabled={unlimited(s.maxPlayers)} onChange={(e) => set("autoStart", e.target.checked)} />
            Lancer quand la salle est pleine
          </label>
          {unlimited(s.maxPlayers) && <p className="small muted imp-hint">Vous lancez la partie vous-même. Pensez à plusieurs imposteurs si le groupe est grand.</p>}
        </div>
        <div className="field">
          <label>Nombre d'imposteurs</label>
          <select value={s.imposterCount} onChange={(e) => set("imposterCount", Number(e.target.value))}>
            {Array.from({ length: MAX_IMPOSTERS }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k} disabled={k > maxImpostersFor(s.maxPlayers)}>
                {k} imposteur{k > 1 ? "s" : ""}{k > maxImpostersFor(s.maxPlayers) ? (minPlayersFor(k) > MAX_PLAYERS ? ` (salle sans limite, ${minPlayersFor(k)} joueurs minimum)` : ` (${minPlayersFor(k)} places minimum)`) : ""}
              </option>
            ))}
          </select>
          {s.imposterCount > 1 && <p className="small muted imp-hint">Ils ne savent pas qui sont les autres. S'il manque des joueurs, il y en aura moins.</p>}
        </div>
        <div className="field">
          <label>Indices</label>
          <select value={s.clueMode} onChange={(e) => set("clueMode", e.target.value as Settings["clueMode"])}>
            <option value="written">Écrits dans l'appli</option>
            <option value="oral">À l'oral (l'élève valide son tour)</option>
          </select>
          {s.clueMode === "written" && (
            <label className="check">
              <input type="checkbox" checked={s.englishOnly} onChange={(e) => set("englishOnly", e.target.checked)} />
              En anglais uniquement
            </label>
          )}
        </div>
        <div className="field">
          <label>Ce que reçoit l'imposteur</label>
          <select value={s.imposterMode} onChange={(e) => set("imposterMode", e.target.value as Settings["imposterMode"])}>
            <option value="nothing">Rien (il sait qu'il est l'imposteur)</option>
            <option value="category">La catégorie du mot (il sait qu'il est l'imposteur)</option>
            <option value="decoy">Un mot proche (il ne sait pas qu'il est l'imposteur)</option>
          </select>
        </div>
      </div>
      <div className="field" style={{ marginTop: 12 }}>
        <label>Catégories de mots {ownList && <span className="small gold">· remplacées par ta liste de mots</span>}</label>
        <div className="imp-cats" role="group" aria-label="Catégories de mots">
          <button type="button" aria-pressed={s.categories.length === 0} className={s.categories.length === 0 ? "active" : ""} disabled={ownList} onClick={() => set("categories", [])}>🎲 Toutes</button>
          {STUDENT_CATEGORIES.map((c) => (
            <button key={c.id} type="button" aria-pressed={s.categories.includes(c.id)} className={s.categories.includes(c.id) ? "active" : ""} disabled={ownList} onClick={() => toggleCat(c.id)}>{c.fr}</button>
          ))}
          <button type="button" className={`imp-own ${ownList ? "active" : ""}`} onClick={() => setShowWords(true)}>
            📝 Ma liste {ownList ? `(${countWords(s.words)})` : "…"}
          </button>
        </div>
      </div>
      {showWords && createPortal(
        <div className="modal" onClick={() => setShowWords(false)}>
          <div className="card modal-box stack" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h2 style={{ margin: 0 }}>Liste de mots</h2>
              <button type="button" className="btn ghost small" onClick={() => setShowWords(false)}>Fermer</button>
            </div>
            <textarea rows={14} autoFocus value={s.words} onChange={(e) => set("words", e.target.value)} placeholder={"Un mot par ligne :\nmot\nmot ; mot proche ; catégorie\n\nex.\nlibrary ; bookshop ; Places"} />
            <p className="small muted" style={{ margin: 0 }}>
              Format : <code>mot ; mot proche ; catégorie</code> (le mot proche et la catégorie sont facultatifs).
              Vide = liste intégrée ({BUILTIN_WORDS.length} mots : {CATEGORIES.join(", ")}).
            </p>
            <button type="button" className="btn" onClick={() => setShowWords(false)}>Valider</button>
          </div>
        </div>,
        document.body,
      )}

      {err && <div className="error" style={{ marginTop: 12 }}>{err}</div>}
      {done && <div className="notice small" style={{ marginTop: 12 }}>{done}</div>}
      <div className="imp-foot">
      <button className="btn block" disabled={busy}>
        {busy ? "…" : count > 1 ? `Créer ${count} salles` : "Créer la salle"}
      </button>

      {/* Gestion des configurations */}
      <div className="stack">
        {saveAs !== null ? (
          <div className="row">
            <input style={{ flex: 1, minWidth: 160 }} autoFocus value={saveAs} maxLength={50} placeholder="ex. Imposteur 1re Commerce" onChange={(e) => setSaveAs(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (saveAs.trim()) savePreset(true); } }} />
            <button type="button" className="btn small" disabled={busy || !saveAs.trim()} onClick={() => savePreset(true)}>Enregistrer</button>
            <button type="button" className="btn ghost small" onClick={() => setSaveAs(null)}>Annuler</button>
          </div>
        ) : (
          <div className="row">
            {preset && modified && (
              <button type="button" className="btn secondary small" disabled={busy} onClick={() => savePreset(false)}>💾 Mettre à jour « {preset.name} »</button>
            )}
            <button type="button" className="btn ghost small" onClick={() => setSaveAs(preset ? `${preset.name} (copie)` : "")}>
              ＋ Enregistrer comme nouvelle configuration
            </button>
            {preset &&
              (confirmDel ? (
                <>
                  <button type="button" className="btn danger small" disabled={busy} onClick={removePreset}>Confirmer la suppression</button>
                  <button type="button" className="btn ghost small" onClick={() => setConfirmDel(false)}>Annuler</button>
                </>
              ) : (
                <button type="button" className="btn ghost small" onClick={() => setConfirmDel(true)}>🗑 Supprimer « {preset.name} »</button>
              ))}
          </div>
        )}
      </div>
      </div>
    </form>
  );
}


function RoomPanel({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { data: room, error, setData } = usePoll(
    () => api<{ room: RoomView }>(`/api/imposter/rooms/${id}?admin=1`).then((d) => d.room),
    POLL.adminRoom,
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
  const imposters = room.reveal?.imposterIds ?? [];

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{room.name}</h2>
          <span className="badge gold">{PHASE_FR[room.phase]}{room.round ? ` · manche ${room.round}` : ""}</span>
        </div>
        <div className="small muted">
          {room.presetName && <>⚙️ {room.presetName} · </>}
          🕵️ {room.imposters} imposteur{room.imposters > 1 ? "s" : ""} · 
          Lien direct : <a href={link} target="_blank" rel="noreferrer">{link}</a> ·{" "}
          <a href={`/imposter/${room.id}?tv=1`} target="_blank" rel="noreferrer">Vue projection 📺</a>
        </div>

        {room.reveal?.word && (
          <div className="notice">
            Mot : <b className="gold">{room.reveal.word}</b>
            {room.reveal.decoy && <> · mot de l'imposteur : <b className="gold">{room.reveal.decoy}</b></>}
            {room.reveal.category && <> · catégorie : {room.reveal.category}</>}
            <br />
            {imposters.length > 1 ? "Imposteurs" : "Imposteur"} : <b style={{ color: "var(--red)" }}>{imposters.map((i) => nameOf(room, i)).join(", ")}</b>
          </div>
        )}

        <div className="row">
          {(room.phase === "lobby" || room.phase === "end") && (
            <button className="btn" disabled={busy || room.players.length < MIN_PLAYERS} onClick={() => act({ action: "start" })}>
              ▶ {room.phase === "end" ? "Rejouer (nouveau mot)" : "Lancer la partie"}
            </button>
          )}
          {room.phase === "lobby" && <InviteQr slug="imposter" id={room.id} className="btn secondary" />}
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
          {room.players.some((p) => p.score > 0) && (
            <button className="btn ghost" disabled={busy} onClick={() => act({ action: "resetScores" })}>⭐ Points à zéro</button>
          )}
        </div>
        {room.phase === "lobby" && room.players.length < MIN_PLAYERS && (
          <p className="small muted" style={{ margin: 0 }}>Il faut au moins {MIN_PLAYERS} joueurs pour lancer.</p>
        )}
        {err && <div className="error">{err}</div>}
      </div>

      <div className="card">
        <h3>Joueurs ({seats(room.players.length, room.maxPlayers)})</h3>
        {room.players.length === 0 && <p className="muted small">Personne n'a encore rejoint.</p>}
        {room.players.map((p) => (
          <div key={p.id} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--navy-600)" }}>
            <span className={!p.alive ? "muted" : ""} style={{ fontWeight: 700, textDecoration: p.alive ? "none" : "line-through" }}>
              <Who p={p} /> <span className="badge gold">⭐ {p.score}</span> {imposters.includes(p.id) && <span className="badge red">imposteur</span>}{" "}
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

      {room.phase !== "lobby" && (
        <div className="im-frame pt-imposter">
          <Stage room={room} marks={marksOf(room, room.admin?.votes)} />
          {(room.phase === "reveal" || room.phase === "end") && (
            <div className="im-dock solo"><div className="im-panel">{room.phase === "end" ? <EndNote room={room} /> : <RevealNote room={room} />}</div></div>
          )}
        </div>
      )}
      <History room={room} />
      <ChatLog chat={room.chat} act={act} />
    </div>
  );
}

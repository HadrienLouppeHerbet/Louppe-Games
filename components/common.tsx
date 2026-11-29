"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import { api, loadCreds, saveCreds, usePoll, useSession } from "@/lib/client";

type Summary = { id: string; name: string; players: number; maxPlayers: number; phase: string };

/** Fenêtre modale simple (Échap / clic dehors pour fermer). */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card stack modal-box">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn ghost small" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function RulesButton({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}>📜 Règles</button>
      {open && <Modal title="📜 Règles du jeu" onClose={() => setOpen(false)}><div className="rules">{children}</div></Modal>}
    </>
  );
}

/** Page « liste des salles » d'un jeu. */
export function RoomList({ slug, title, intro, rules, waitingLabel = "en attente" }: { slug: string; title: React.ReactNode; intro: React.ReactNode; rules: React.ReactNode; waitingLabel?: string }) {
  const router = useRouter();
  const { session } = useSession();
  const { data, error } = usePoll(() => api<{ rooms: Summary[] }>(`/api/${slug}/rooms`), 3000);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function join(room: Summary) {
    setErr(null);
    setBusy(room.id);
    try {
      const res = await api<{ pid: string; token: string }>(`/api/${slug}/rooms/${room.id}/action`, { body: { action: "join" } });
      saveCreds(slug, room.id, { pid: res.pid, token: res.token });
      router.push(`/${slug}/${room.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }

  const rooms = data?.rooms ?? [];
  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: "← Jeux" }} />
      <main className="container narrow stack">
        <div className="center">
          <h1>{title}</h1>
          <p className="muted" style={{ margin: "0 0 10px" }}>{intro}</p>
          <RulesButton>{rules}</RulesButton>
        </div>
        {err && <div className="error">{err}</div>}
        <div className="card">
          <h2>Salles</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">Chargement…</p>}
          {data && rooms.length === 0 && <p className="muted">Aucune salle n'est ouverte pour l'instant. Attends ton formateur !</p>}
          {rooms.map((r) => {
            const mine = !!loadCreds(slug, r.id);
            const full = r.players >= r.maxPlayers;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">
                    {r.players}/{r.maxPlayers} joueurs · {r.phase === "lobby" ? (full ? "complète" : waitingLabel) : r.phase === "end" ? "terminée" : "en cours"}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/${slug}/${r.id}`)}>Revenir</button>
                ) : (
                  <button className="btn small" disabled={!open || busy !== null} onClick={() => join(r)}>
                    {busy === r.id ? "…" : open ? "Rejoindre" : full && r.phase === "lobby" ? "Complète" : "En cours"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </>
  );
}

/** Hook commun d'un écran de partie : identifiants, polling, actions. */
export function useGameRoom<V extends { me: unknown }>(slug: string, id: string) {
  const [creds, setCreds] = useState<{ pid: string; token: string } | null | undefined>(undefined);
  useEffect(() => setCreds(loadCreds(slug, id)), [slug, id]);
  const url = `/api/${slug}/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const poll = usePoll(creds === undefined ? null : () => api<{ room: V }>(url).then((d) => d.room), 1200);
  useEffect(() => {
    if (poll.data && creds && !poll.data.me) {
      saveCreds(slug, id, null);
      setCreds(null);
    }
  }, [poll.data, creds, slug, id]);
  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: V }>(`/api/${slug}/rooms/${id}/action`, { body: { ...body, pid: creds?.pid, token: creds?.token } });
    poll.setData(res.room);
  }
  async function join() {
    const res = await api<{ pid: string; token: string }>(`/api/${slug}/rooms/${id}/action`, { body: { action: "join" } });
    const c = { pid: res.pid, token: res.token };
    saveCreds(slug, id, c);
    setCreds(c);
  }
  return { room: poll.data, error: poll.error, act, join, forget: () => saveCreds(slug, id, null) };
}

/** Compte à rebours à partir d'une échéance serveur. */
export function Countdown({ endsAt, serverNow }: { endsAt: number | null; serverNow: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!endsAt) return null;
  const offset = serverNow - Date.now();
  return <>{Math.max(0, Math.ceil((endsAt - (now + offset)) / 1000))} s</>;
}

/** Salon commun : joueurs présents, rejoindre / quitter. */
export function Lobby({ players, maxPlayers, autoStart, meId, canJoin, onJoin, onLeave, extra }: {
  players: { id: string; name: string }[]; maxPlayers: number; autoStart: boolean; meId: string | null;
  canJoin: boolean; onJoin: () => Promise<void>; onLeave: () => Promise<void>; extra?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const full = players.length >= maxPlayers;
  return (
    <div className="card stack center">
      <div className="big-result">{players.length} / {maxPlayers}</div>
      <p className="muted pulse" style={{ margin: 0 }}>
        {full ? "La salle est complète — le formateur va lancer la partie…" : autoStart ? "En attente des joueurs… La partie démarre quand la salle est complète." : "En attente des joueurs… Le formateur lancera la partie."}
      </p>
      <div className="players" style={{ justifyContent: "center" }}>
        {players.map((p) => <span key={p.id} className={`chip ${meId === p.id ? "me" : ""}`}>{p.name}</span>)}
      </div>
      {extra}
      {meId ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onLeave)}>Quitter la salle</button>
      ) : canJoin && !full ? (
        <button className="btn" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onJoin)}>Rejoindre cette salle</button>
      ) : null}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

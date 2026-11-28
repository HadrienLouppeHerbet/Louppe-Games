"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import StudentBar from "@/components/StudentBar";
import { api, loadCreds, saveCreds, usePoll, useSession } from "@/lib/client";
import type { RoomSummary } from "@/lib/werewolf/logic";

type JoinRes = { askGm?: boolean; pid?: string; token?: string };

export default function WerewolfRooms() {
  const router = useRouter();
  const { session } = useSession();
  const { data, error } = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/werewolf/rooms"), 3000);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<RoomSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function join(room: RoomSummary, wantGm?: boolean) {
    setErr(null);
    setBusy(room.id);
    try {
      const res = await api<JoinRes>(`/api/werewolf/rooms/${room.id}/action`, { body: { action: "join", wantGm } });
      if (res.askGm) {
        setAsk(room);
        setBusy(null);
        return;
      }
      saveCreds("werewolf", room.id, { pid: res.pid!, token: res.token! });
      router.push(`/werewolf/${room.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setAsk(null);
      setBusy(null);
    }
  }

  const rooms = data?.rooms ?? [];

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: "← Jeux" }} />
      <main className="container narrow stack">
        <div className="center">
          <h1>🐺 Loup-Garou</h1>
          <p className="muted" style={{ margin: 0 }}>
            La nuit, les loups-garous dévorent un villageois. Le jour, le village vote pour démasquer les loups. Qui survivra ?
          </p>
        </div>
        {err && <div className="error">{err}</div>}
        <div className="card">
          <h2>Villages</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">Chargement…</p>}
          {data && rooms.length === 0 && <p className="muted">Aucune salle n'est ouverte pour l'instant. Attends ton formateur !</p>}
          {rooms.map((r) => {
            const mine = !!loadCreds("werewolf", r.id);
            const full = r.players >= r.maxPlayers && r.hasGm;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">
                    {r.players}/{r.maxPlayers} joueurs · {r.hasGm ? "MJ présent" : "pas encore de MJ"} ·{" "}
                    {r.phase === "lobby" ? (full ? "complète" : "en attente") : r.phase === "end" ? "terminée" : "en cours"}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/werewolf/${r.id}`)}>Revenir</button>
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

      {ask && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="gm-q">
          <div className="card stack center" style={{ maxWidth: 420, width: "100%" }}>
            <div style={{ fontSize: "3rem" }}>🎩</div>
            <h2 id="gm-q" style={{ margin: 0 }}>Es-tu le maître du jeu ?</h2>
            <p className="muted" style={{ margin: 0 }}>
              Le maître du jeu ne joue pas : il raconte l'histoire, réveille les rôles la nuit et anime le vote. Il n'y en a qu'un par village.
            </p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn" disabled={busy !== null} onClick={() => join(ask, true)}>Oui, je suis le MJ</button>
              <button className="btn secondary" disabled={busy !== null} onClick={() => join(ask, false)}>Non, je joue</button>
            </div>
            <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={() => setAsk(null)}>Annuler</button>
          </div>
        </div>
      )}
    </>
  );
}

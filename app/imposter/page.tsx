"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import StudentBar from "@/components/StudentBar";
import ImposterTools from "@/components/imposter/Tools";
import { api, loadCreds, saveCreds, usePoll, useSession } from "@/lib/client";
import type { RoomSummary } from "@/lib/imposter/logic";

export default function ImposterRooms() {
  const router = useRouter();
  const { session } = useSession();
  const { data, error } = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/imposter/rooms"), 3000);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function join(room: RoomSummary) {
    setErr(null);
    setBusy(room.id);
    try {
      const res = await api<{ pid: string; token: string }>(`/api/imposter/rooms/${room.id}/action`, {
        body: { action: "join" },
      });
      saveCreds("imposter", room.id, { pid: res.pid, token: res.token });
      router.push(`/imposter/${room.id}`);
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
          <h1>🕵️ L'Imposteur</h1>
          <p className="muted">
            Tout le monde reçoit le même mot secret en anglais… sauf l'imposteur. Donnez des indices <b>en anglais</b> et
            démasquez-le !
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <ImposterTools myName={session?.student?.name} />
          </div>
        </div>

        {err && <div className="error">{err}</div>}

        <div className="card">
          <h2>Salles</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">Chargement…</p>}
          {data && rooms.length === 0 && <p className="muted">Aucune salle n'est ouverte pour l'instant. Attends ton formateur !</p>}
          {rooms.map((r) => {
            const mine = !!loadCreds("imposter", r.id);
            const full = r.players >= r.maxPlayers;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">
                    {r.players}/{r.maxPlayers} joueurs ·{" "}
                    {r.phase === "lobby" ? (full ? "complète" : "en attente") : r.phase === "end" ? "terminée" : "en cours"}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/imposter/${r.id}`)}>Revenir</button>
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

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import TopBar from "@/components/TopBar";
import { api, lastName, loadCreds, rememberName, saveCreds, usePoll } from "@/lib/client";
import type { RoomSummary } from "@/lib/imposter/logic";

export default function ImposterLobby() {
  const router = useRouter();
  const { data, error } = usePoll(() => api<{ rooms: RoomSummary[] }>("/api/imposter/rooms"), 3000);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => setName(lastName()), []);

  async function join(room: RoomSummary) {
    setErr(null);
    if (loadCreds("imposter", room.id)) return router.push(`/imposter/${room.id}`);
    if (name.trim().length < 2) return setErr("Enter your nickname first (at least 2 characters).");
    setBusy(room.id);
    try {
      const res = await api<{ pid: string; token: string }>(`/api/imposter/rooms/${room.id}/action`, {
        body: { action: "join", name },
      });
      rememberName(name.trim());
      saveCreds("imposter", room.id, { pid: res.pid, token: res.token, name: name.trim() });
      router.push(`/imposter/${room.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }

  const rooms = data?.rooms ?? [];

  return (
    <>
      <TopBar right={<Link className="btn ghost small" href="/">← Games</Link>} />
      <main className="container narrow stack">
        <div className="center">
          <h1>🕵️ The Imposter</h1>
          <p className="muted">Everyone gets the same secret word… except the imposter. Give clues in English and find them!</p>
        </div>

        <div className="card">
          <label htmlFor="nick">Your nickname</label>
          <input
            id="nick"
            value={name}
            maxLength={20}
            placeholder="e.g. Alex"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {err && <div className="error">{err}</div>}

        <div className="card">
          <h2>Rooms</h2>
          {error && <div className="error">{error.message}</div>}
          {!data && !error && <p className="muted pulse">Loading…</p>}
          {data && rooms.length === 0 && <p className="muted">No room is open yet. Wait for your teacher!</p>}
          {rooms.map((r) => {
            const mine = typeof window !== "undefined" && !!loadCreds("imposter", r.id);
            const full = r.players >= r.maxPlayers;
            const open = r.phase === "lobby" && !full;
            return (
              <div key={r.id} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>{r.name}</div>
                  <div className="small muted">
                    {r.players}/{r.maxPlayers} players ·{" "}
                    {r.phase === "lobby" ? (full ? "full" : "waiting") : r.phase === "end" ? "finished" : "in game"}
                  </div>
                </div>
                {mine ? (
                  <button className="btn small" onClick={() => router.push(`/imposter/${r.id}`)}>Back to game</button>
                ) : (
                  <button className="btn small" disabled={!open || busy !== null} onClick={() => join(r)}>
                    {busy === r.id ? "Joining…" : open ? "Join" : full && r.phase === "lobby" ? "Full" : "Started"}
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

"use client";
/**
 * Archive des tchats (formateur) : un onglet par jeu, puis les jours (le plus récent en premier), puis les salles
 * de ce jour-là avec toutes leurs discussions. Données : lib/chatArchive.ts.
 */
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { api } from "@/lib/client";
import { PLAYED_GAMES } from "@/lib/games";
import type { ArchivedRoom, ChatIndex } from "@/lib/chatArchive";
import "./tchats.css";

const gameName = (slug: string) => PLAYED_GAMES.find((g) => g.slug === slug)?.name ?? slug;
const dayLabel = (day: string) => {
  const s = new Date(day + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const hour = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

export default function AdminChats() {
  return (
    <AdminGate adminOnly>
      <Chats />
    </AdminGate>
  );
}

function Chats() {
  const [index, setIndex] = useState<ChatIndex | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [game, setGame] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [rooms, setRooms] = useState<ArchivedRoom[] | null>(null);

  useEffect(() => {
    api<{ index: ChatIndex }>("/api/admin/chats").then((d) => setIndex(d.index), (e: Error) => setErr(e.message));
  }, []);

  // jeux dans l'ordre du site, seulement ceux qui ont des discussions
  const games = index ? [...PLAYED_GAMES.map((g) => g.slug), ...Object.keys(index)].filter((g, i, a) => a.indexOf(g) === i && index[g]) : [];
  const g = game && index?.[game] ? game : games[0] ?? null;
  const days = g && index ? Object.keys(index[g]).sort().reverse() : [];
  const d = day && days.includes(day) ? day : days[0] ?? null;

  useEffect(() => {
    setRooms(null);
    if (!g || !d) return;
    let alive = true;
    api<{ rooms: ArchivedRoom[] }>(`/api/admin/chats?game=${encodeURIComponent(g)}&day=${d}`).then((r) => alive && setRooms(r.rooms), (e: Error) => setErr(e.message));
    return () => { alive = false; };
  }, [g, d]);

  return (
    <div className="stack tc">
      <h1 style={{ margin: 0 }}>💬 Archive des tchats</h1>
      <p className="small muted" style={{ margin: 0 }}>Tous les messages envoyés dans les salles, rangés par jeu, par jour puis par salle. Archive commencée le 13 décembre 2026 : les discussions d'avant n'ont pas été gardées. Chaque conversation est supprimée automatiquement 30 jours après son dernier message.</p>
      {err && <div className="error">{err}</div>}
      {!index && !err && <p className="muted pulse">Chargement…</p>}
      {index && games.length === 0 && <div className="card muted center">Aucune discussion archivée pour l'instant.</div>}
      {g && (
        <>
          <div className="tc-tabs">
            {games.map((s) => (
              <button key={s} className={`btn small ${s === g ? "" : "ghost"}`} onClick={() => { setGame(s); setDay(null); }}>
                {gameName(s)} <span className="tc-count">{Object.keys(index![s]).length} j</span>
              </button>
            ))}
          </div>
          <div className="tc-split">
            <nav className="card tc-days">
              {days.map((x) => (
                <button key={x} className={`tc-day ${x === d ? "on" : ""}`} onClick={() => setDay(x)}>
                  <span>{dayLabel(x)}</span>
                  <span className="small muted">{index![g][x]} salle{index![g][x] > 1 ? "s" : ""}</span>
                </button>
              ))}
            </nav>
            <div className="stack">
              {d && <h2 style={{ margin: 0 }}>{gameName(g)} · {dayLabel(d)}</h2>}
              {!rooms && <p className="muted pulse">Chargement…</p>}
              {rooms?.length === 0 && <div className="card muted">Aucun message ce jour-là.</div>}
              {rooms?.map((r) => (
                <section key={r.roomId} className="card tc-room">
                  <div className="row between">
                    <h3 style={{ margin: 0 }}>{r.room}</h3>
                    <span className="small muted">{r.messages.length} message{r.messages.length > 1 ? "s" : ""} · {hour(r.messages[0].at)} → {hour(r.messages[r.messages.length - 1].at)}</span>
                  </div>
                  <ul className="tc-msgs">
                    {r.messages.map((m, i) => (
                      <li key={i}>
                        <span className="tc-time">{hour(m.at)}</span>
                        <b>{m.name}</b>
                        <span className="tc-text">{m.text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

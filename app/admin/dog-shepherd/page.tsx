"use client";
/**
 * Espace formateur de Dog Shepherd (jeu solo) : classement de chaque mode (moyenne des 7 cartes),
 * temps carte par carte (on peut en retirer un : triche, erreur), et les élèves pas encore classés.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api, useSession } from "@/lib/client";
import { CONTEST_MAPS, MAPS } from "@/lib/dogshepherd/maps";
import { formatTime, MODE_INFO, MODES, type ClassicMode, type Mode } from "@/lib/dogshepherd/sim";
import "@/app/dog-shepherd/dog.css";

type Who = { name: string; classe: string; avatar: AvatarConfig | null };
type Row = Who & { id: string; rank: number; avg: number; points: number; maps: Record<string, number> };
type Pending = Who & { id: string; done: number };
type ContestRow = Who & { id: string; rank: number; score: number; ticks: number; points: number };
type Data = { modes: Record<ClassicMode, Row[]>; contest: Record<string, ContestRow[]>; pending: Record<ClassicMode, Pending[]> | null };

export default function AdminDogShepherd() {
  return (
    <AdminGate>
      <Rankings />
    </AdminGate>
  );
}

function Rankings() {
  const { session } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = () => api<Data>("/api/dog-shepherd/ranking").then(setData, (e: Error) => setErr(e.message));
  useEffect(() => {
    load();
    const h = setInterval(load, 15000);
    return () => clearInterval(h);
  }, []);

  async function remove(mode: Mode, id: string, map: string) {
    setErr(null);
    try {
      await api("/api/dog-shepherd/ranking", { body: { mode, id, map } });
      setConfirm(null);
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="stack admin-wide ds-page">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🐕 Dog Shepherd</h1>
          <p className="muted" style={{ margin: 0 }}>
            Jeu solo. Un classement par mode : la moyenne des meilleurs temps de l&apos;élève sur les {MAPS.length} cartes (parties sans brebis perdue) ;
            un élève n&apos;est classé qu&apos;une fois les {MAPS.length} cartes réussies. Les 10 premiers de chaque mode gagnent des points (normal 500 → 50, facile la moitié, difficile × 1,5).
            Concours : un classement par carte, sur la meilleure partie de l&apos;élève (le plus de points, puis le plus rapide), points comme en normal.
          </p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse center">Chargement…</p>}
      {data && (
        <div className="class-grid">
          {MODES.map((mode) => (
            <section key={mode} className="card stack">
              <h2 style={{ margin: 0 }}>
                {MODE_INFO[mode].fr} <span className="badge">{data.modes[mode].length} classé{data.modes[mode].length > 1 ? "s" : ""}</span>
              </h2>
              {data.modes[mode].length === 0 && <p className="small muted" style={{ margin: 0 }}>Personne n&apos;a encore réussi les {MAPS.length} cartes.</p>}
              <ol className="ds-rank">
                {data.modes[mode].map((r) => {
                  const key = `${mode}:${r.id}`;
                  return (
                    <li key={r.id} style={{ flexWrap: "wrap" }}>
                      <span className="pos">{r.rank}</span>
                      {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐑</span>}
                      <button className="who" style={{ all: "unset", cursor: "pointer", flex: 1, minWidth: 0 }} onClick={() => setOpen(open === key ? null : key)} title="Voir ses temps carte par carte">
                        {open === key ? "▾" : "▸"} {r.name}
                        <span className="small muted"> · {r.classe}</span>
                      </button>
                      <span className="time">{formatTime(r.avg)}</span>
                      <span className="pts">{r.points > 0 ? `${r.points} pts` : ""}</span>
                      {open === key && (
                        <div className="ds-mine-maps" style={{ width: "100%" }}>
                          {MAPS.map((m) => (
                            <span key={m.id} className="ok">
                              <b>{m.name.fr}</b> {formatTime(r.maps[m.id])}
                              {session?.admin &&
                                (confirm === `${key}:${m.id}` ? (
                                  <>
                                    {" "}<button className="btn danger small" onClick={() => remove(mode, r.id, m.id)}>Retirer</button>
                                    <button className="btn ghost small" onClick={() => setConfirm(null)}>Annuler</button>
                                  </>
                                ) : (
                                  <button className="btn ghost small" style={{ padding: "0 6px", marginLeft: 4 }} title="Retirer ce temps (l'élève devra refaire cette carte)" onClick={() => setConfirm(`${key}:${m.id}`)}>🗑</button>
                                ))}
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              {!!data.pending?.[mode]?.length && (
                <details>
                  <summary className="small muted">En cours ({data.pending[mode].length} élève{data.pending[mode].length > 1 ? "s" : ""} pas encore classé{data.pending[mode].length > 1 ? "s" : ""})</summary>
                  <ul className="ds-rank">
                    {data.pending[mode].map((p) => (
                      <li key={p.id}>
                        <span className="who">{p.name}<span className="small muted"> · {p.classe}</span></span>
                        <span className="time">{p.done}/{MAPS.length}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          ))}
          {CONTEST_MAPS.map((m) => {
            const rows = data.contest?.[m.id] ?? [];
            return (
              <section key={m.id} className="card stack">
                <h2 style={{ margin: 0 }}>
                  Concours · {m.name.fr} <span className="badge">{rows.length} joueur{rows.length > 1 ? "s" : ""}</span>
                </h2>
                {rows.length === 0 && <p className="small muted" style={{ margin: 0 }}>Personne n&apos;a encore joué ce concours.</p>}
                <ol className="ds-rank">
                  {rows.map((r) => {
                    const key = `concours:${r.id}:${m.id}`;
                    return (
                      <li key={r.id}>
                        <span className="pos">{r.rank}</span>
                        {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐑</span>}
                        <span className="who">{r.name}<span className="small muted"> · {r.classe}</span></span>
                        <span className="score">⭐ {r.score}</span>
                        <span className="time">{formatTime(r.ticks)}</span>
                        <span className="pts">{r.points > 0 ? `${r.points} pts` : ""}</span>
                        {session?.admin &&
                          (confirm === key ? (
                            <>
                              <button className="btn danger small" onClick={() => remove("concours", r.id, m.id)}>Retirer</button>
                              <button className="btn ghost small" onClick={() => setConfirm(null)}>Annuler</button>
                            </>
                          ) : (
                            <button className="btn ghost small" style={{ padding: "0 6px" }} title="Retirer ce score" onClick={() => setConfirm(key)}>🗑</button>
                          ))}
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";
/** Espace formateur de Dog Shepherd (jeu solo) : les classements par temps, et retirer un temps (triche, erreur). */
import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api, useSession } from "@/lib/client";
import { MAPS } from "@/lib/dogshepherd/maps";
import { DOGS, formatTime, MODE_INFO, MODES, type Mode } from "@/lib/dogshepherd/sim";
import "@/app/dog-shepherd/dog.css";

type Row = { id: string; rank: number; ticks: number; map: string; dog: string; at: number; points: number; name: string; classe: string; avatar: AvatarConfig | null };

export default function AdminDogShepherd() {
  return (
    <AdminGate>
      <Rankings />
    </AdminGate>
  );
}

function Rankings() {
  const { session } = useSession();
  const [data, setData] = useState<Record<Mode, Row[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = () => api<{ modes: Record<Mode, Row[]> }>("/api/dog-shepherd/ranking").then((d) => setData(d.modes), (e: Error) => setErr(e.message));
  useEffect(() => {
    load();
    const h = setInterval(load, 15000);
    return () => clearInterval(h);
  }, []);

  async function remove(mode: Mode, id: string) {
    setErr(null);
    try {
      await api("/api/dog-shepherd/ranking", { body: { mode, id } });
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
            Jeu solo : chaque élève joue de son côté. Classement par temps, un par mode, toutes cartes confondues ; seules les parties sans brebis perdue comptent.
            Les 10 premiers de chaque mode gagnent des points (normal 500 → 50, facile la moitié, difficile × 1,5).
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
                {MODE_INFO[mode].fr} <span className="badge">{data[mode].length} élève{data[mode].length > 1 ? "s" : ""}</span>
              </h2>
              {data[mode].length === 0 && <p className="small muted" style={{ margin: 0 }}>Aucun temps pour l&apos;instant.</p>}
              <ol className="ds-rank">
                {data[mode].map((r) => (
                  <li key={r.id}>
                    <span className="pos">{r.rank}</span>
                    {r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐑</span>}
                    <span className="who" title={`${MAPS.find((m) => m.id === r.map)?.name.fr ?? r.map} · ${DOGS.find((d) => d.id === r.dog)?.name ?? r.dog} · ${new Date(r.at).toLocaleString("fr-FR")}`}>
                      {r.name}
                      <span className="small muted"> · {r.classe} · {MAPS.find((m) => m.id === r.map)?.name.fr ?? r.map}</span>
                    </span>
                    <span className="time">{formatTime(r.ticks)}</span>
                    <span className="pts">{r.points > 0 ? `${r.points} pts` : ""}</span>
                    {session?.admin &&
                      (confirm === `${mode}:${r.id}` ? (
                        <>
                          <button className="btn danger small" onClick={() => remove(mode, r.id)}>Retirer</button>
                          <button className="btn ghost small" onClick={() => setConfirm(null)}>Annuler</button>
                        </>
                      ) : (
                        <button className="btn ghost small" title="Retirer ce temps du classement" onClick={() => setConfirm(`${mode}:${r.id}`)}>🗑</button>
                      ))}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

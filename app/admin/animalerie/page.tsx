"use client";
/** Espace formateur de Ma petite animalerie : où en est chaque élève (sa partie la plus avancée). */
import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api } from "@/lib/client";
import "@/app/dog-shepherd/dog.css";

type Row = { id: string; name: string; classe: string; avatar: AvatarConfig | null; progress: number; served: number; minutes: number; at: number };

function Board() {
  const [rows, setRows] = useState<Row[] | null>(null), [err, setErr] = useState("");
  useEffect(() => { api<{ rows: Row[] }>("/api/animalerie?tous=1").then((r) => setRows(r.rows), (e: Error) => setErr(e.message)); }, []);
  return (
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>🐾 Ma petite animalerie</h1>
          <p className="muted" style={{ margin: 0 }}>Jeu solo : chaque élève inscrit a 3 parties, enregistrées toutes seules. Pas de points ni de classement général.</p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      <section className="card stack">
        <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Avancement des boutiques</h2>
        {err && <div className="error">{err}</div>}
        {!rows && !err && <p className="muted pulse">Chargement…</p>}
        {rows && !rows.length && <p className="muted" style={{ margin: 0 }}>Aucune partie enregistrée pour l&apos;instant.</p>}
        <ol className="ds-rank">{rows?.map((r, i) => (
          <li key={r.id}><span className="pos">{i + 1}</span>{r.avatar ? <AvatarView avatar={r.avatar} size={30} crop="tete" /> : <span className="ds-noav">🐾</span>}
            <span className="who">{r.name}<span className="small muted"> · {r.classe} · {r.served} client{r.served > 1 ? "s" : ""} · {r.minutes} min de jeu · {new Date(r.at).toLocaleDateString("fr-FR")}</span></span>
            <span className="time">{r.progress} %</span></li>))}</ol>
      </section>
    </div>
  );
}
export default function AdminAnimalerie() {
  return <AdminGate><Board /></AdminGate>;
}

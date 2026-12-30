"use client";
/** Espace formateur : les avis des élèves, jeu par jeu, et leurs idées de nouveaux jeux. */
import Link from "next/link";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { QUESTIONS, type Avis } from "@/lib/avisForm";
import { api } from "@/lib/client";
import { PLAYED_GAMES } from "@/lib/games";

type Row = Avis & { by: string; name: string; at: number };
type Data = { games: { slug: string; avis: Row[] }[]; ideas: { id: string; name: string; text: string; at: number }[] };
const day = (at: number) => new Date(at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export default function AdminAvis() {
  return <AdminGate adminOnly><List /></AdminGate>;
}

function List() {
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState(""), [sure, setSure] = useState<string | null>(null);
  useEffect(() => { api<Data>("/api/admin/avis").then(setData, (e: Error) => setErr(e.message)); }, []);
  const remove = (body: Record<string, string>) => api<Data>("/api/admin/avis", { body }).then((d) => { setData(d); setSure(null); }, (e: Error) => setErr(e.message));
  const line = (key: string, text: string, name: string, at: number, body: Record<string, string>) => (
    <li key={key}>
      <span>{text}<small className="muted">{name}, {day(at)}</small></span>
      {sure === key ? <><button className="btn danger small" onClick={() => remove(body)}>Supprimer ?</button><button className="btn ghost small" onClick={() => setSure(null)}>Non</button></>
        : <button className="btn ghost small" aria-label={`Supprimer : ${text}`} onClick={() => setSure(key)}>🗑</button>}
    </li>
  );
  return (
    <div className="stack admin-wide">
      <section className="row between">
        <div>
          <h1 style={{ margin: 0 }}>💬 Avis des élèves</h1>
          <p className="muted" style={{ margin: 0 }}>Un avis par élève inscrit et par jeu. Les élèves ne voient pas ceux des autres.</p>
        </div>
        <Link href="/admin" className="btn ghost small">← Mes jeux</Link>
      </section>
      {err && <div className="error">{err}</div>}
      {!data && !err && <p className="muted pulse">Chargement…</p>}
      {data && (
        <>
          <section className="card">
            <h2>💡 Idées de nouveaux jeux</h2>
            {data.ideas.length ? <ul className="ava-list">{data.ideas.map((x) => line(x.id, x.text, x.name, x.at, { idea: x.id }))}</ul> : <p className="muted">Aucune idée pour l'instant.</p>}
          </section>
          {!data.games.length && <section className="card"><p className="muted">Aucun avis sur un jeu pour l'instant.</p></section>}
          <div className="ava-games">
            {data.games.map(({ slug, avis }) => {
              const g = PLAYED_GAMES.find((x) => x.slug === slug)!, notes = avis.filter((a) => a.idee);
              return (
                <section key={slug} className="card">
                  <h2>{g.emoji} {g.name} <small className="muted">{avis.length} avis</small></h2>
                  {QUESTIONS.map((q) => (
                    <p key={q.key} className="ava-q"><b>{q.fr}</b>{q.choices.map((c) => <span key={c.id}>{c.emoji} {c.fr} <b>{avis.filter((a) => a[q.key] === c.id).length}</b></span>)}</p>
                  ))}
                  {notes.length > 0 && <ul className="ava-list">{notes.map((a) => line(slug + a.by, a.idee!, a.name, a.at, { slug, by: a.by }))}</ul>}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

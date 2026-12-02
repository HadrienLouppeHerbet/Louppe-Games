"use client";
import Link from "next/link";
import { useState } from "react";
import { api, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/**
 * Formateur connecté, sur la liste des salles d'un jeu : il peut créer une salle
 * (page de gestion du jeu) et, après avoir choisi un nom de joueur, rejoindre une partie.
 */
export default function TeacherPanel({ slug, session, reload }: { slug: string; session: Session | null; reload: () => unknown }) {
  const { t } = useLang();
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!session?.staff) return null;

  async function setName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/session/eleve", { body: { prenom, nom } });
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🎓 {t("Mode formateur", "Teacher mode")}</h2>
        <Link className="btn small" href={`/admin/${slug}`}>➕ {t("Créer une salle", "Create a room")}</Link>
      </div>
      {session.student ? (
        <p className="small muted" style={{ margin: 0 }}>{t(`Tu rejoins les parties sous le nom « ${session.student.name} ».`, `You join games as "${session.student.name}".`)}</p>
      ) : (
        <form className="stack" onSubmit={setName}>
          <p className="small muted" style={{ margin: 0 }}>{t("Pour rejoindre une partie, choisis ton nom de joueur :", "To join a game, choose your player name:")}</p>
          <div className="row">
            <input style={{ flex: 1, minWidth: 120 }} value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder={t("Prénom", "First name")} />
            <input style={{ flex: 1, minWidth: 120 }} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t("Nom", "Last name")} />
            <button className="btn small" disabled={busy || !prenom.trim() || !nom.trim()}>{t("Valider", "OK")}</button>
          </div>
          {err && <div className="error">{err}</div>}
        </form>
      )}
    </div>
  );
}

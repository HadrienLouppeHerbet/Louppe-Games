"use client";
import Link from "next/link";
import type { Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/**
 * Élève de la classe Formateur, sur la liste des salles d'un jeu : lien vers la gestion du jeu.
 * (Le compte admin, lui, ne voit pas les pages joueur : useAdminAway le renvoie vers l'espace admin.)
 */
export default function TeacherPanel({ slug, session }: { slug: string; session: Session | null; reload?: () => unknown }) {
  const { t } = useLang();
  if (!session?.staff) return null;
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🎓 {t("Mode formateur", "Teacher mode")}</h2>
        <Link className="btn small" href={`/admin/${slug}`}>➕ {t("Gérer les salles", "Manage rooms")}</Link>
      </div>
    </div>
  );
}

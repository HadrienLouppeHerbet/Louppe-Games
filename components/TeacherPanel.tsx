"use client";
import Link from "next/link";
import type { Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/**
 * Formateur connecté (compte admin), sur la liste des salles d'un jeu : il gère les salles
 * depuis la page de gestion du jeu. Le compte admin ne joue pas : pour jouer, on se connecte
 * avec son compte joueur (les deux sessions sont séparées).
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
      {!session.student && (
        <p className="small muted" style={{ margin: 0 }}>
          {t("Tu es connecté avec le compte admin, qui ne joue pas. Pour jouer, déconnecte-toi et connecte-toi avec ton compte joueur.", "You are logged in with the admin account, which doesn't play. To play, log out and log in with your player account.")}
        </p>
      )}
    </div>
  );
}

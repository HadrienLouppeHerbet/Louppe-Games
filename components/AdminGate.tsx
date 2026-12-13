"use client";
import Link from "next/link";
import { useEffect } from "react";
import TopBar from "@/components/TopBar";
import { logout, useSession } from "@/lib/client";
import { LangProvider } from "@/lib/i18n";

/**
 * Réservé au formateur : sinon renvoie vers la page de connexion. L'espace formateur reste en français.
 * Les élèves de la classe Formateur ont accès aux pages des jeux (créer et piloter les salles), pas aux classes ni à la sécurité (adminOnly).
 */
export default function AdminGate({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  return (
    <LangProvider forced="fr">
      <Gate adminOnly={adminOnly}>{children}</Gate>
    </LangProvider>
  );
}

function Gate({ children, adminOnly }: { children: React.ReactNode; adminOnly: boolean }) {
  const { session, error } = useSession();
  const allowed = !!session && (session.admin || (!adminOnly && session.staff));

  useEffect(() => {
    if (session && !allowed) window.location.href = session.staff ? "/admin" : "/?formateur=1";
  }, [session, allowed]);

  return (
    <>
      <TopBar
        home="/admin"
        right={
          allowed && (
            <>
              <Link className="btn ghost small" href="/admin">Jeux</Link>
              {session.admin && <Link className="btn ghost small" href="/admin/stats">Tableau de bord</Link>}
              {session.admin && <Link className="btn ghost small" href="/admin/classes">Classes</Link>}
              {session.admin && <Link className="btn ghost small" href="/admin/tchats">Tchats</Link>}
              {session.admin && <Link className="btn ghost small" href="/admin/securite">Sécurité</Link>}
              {session.admin && <button className="btn secondary small" onClick={() => logout("formateur")}>Déconnexion</button>}
            </>
          )
        }
      />
      <main className="container stack" style={{ maxWidth: 1240 }}>
        {session?.memoryStore && session.production && (
          <div className="error">
            ⚠️ Aucune base Redis n'est connectée : les parties ne fonctionneront pas correctement en ligne. Ajoute
            l'intégration « Upstash for Redis » dans ton projet Vercel, puis redéploie.
          </div>
        )}
        {error && <div className="error">{error}</div>}
        {!session && !error && <p className="muted pulse center">Chargement…</p>}
        {allowed && children}
      </main>
    </>
  );
}

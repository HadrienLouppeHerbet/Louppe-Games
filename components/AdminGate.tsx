"use client";
import Link from "next/link";
import { useEffect } from "react";
import TopBar from "@/components/TopBar";
import { logout, useSession } from "@/lib/client";
import { LangProvider } from "@/lib/i18n";

/** Réservé au formateur : sinon renvoie vers la page de connexion. L'espace formateur reste en français. */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  return (
    <LangProvider forced="fr">
      <Gate>{children}</Gate>
    </LangProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { session, error } = useSession();

  useEffect(() => {
    if (session && !session.admin) window.location.href = "/?formateur=1";
  }, [session]);

  return (
    <>
      <TopBar
        home="/admin"
        right={
          session?.admin && (
            <>
              <Link className="btn ghost small" href="/admin">Jeux</Link>
              <Link className="btn ghost small" href="/admin/classes">Classes</Link>
              <Link className="btn ghost small" href="/admin/securite">Sécurité</Link>
              <Link className="btn ghost small" href="/jeux" title="Rejoindre les parties comme un joueur">🎮 Jouer</Link>
              <button className="btn secondary small" onClick={() => logout("formateur")}>Déconnexion</button>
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
        {session?.admin && children}
      </main>
    </>
  );
}

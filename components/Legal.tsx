import Link from "next/link";
import TopBar from "@/components/TopBar";
import { isTodo, LEGAL, missingLegal } from "@/lib/legal";

/** Affiche une valeur de lib/legal.ts, surlignée si elle reste à compléter. */
export function V({ v }: { v: string }) {
  return isTodo(v) ? <mark className="legal-todo">[{v}]</mark> : <>{v}</>;
}

/** Liens bas de page vers les pages légales. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav className={`legal-links small ${className}`} aria-label="Informations légales">
      <Link href="/mentions-legales">Mentions légales</Link>
      <span aria-hidden="true">·</span>
      <Link href="/confidentialite">Données personnelles (RGPD)</Link>
    </nav>
  );
}

/** Mise en page commune des pages légales (en français, langue de référence). */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const missing = missingLegal();
  return (
    <>
      <TopBar right={<Link className="btn ghost small" href="/">← Accueil</Link>} />
      <main className="container stack" style={{ maxWidth: 820 }}>
        <h1>{title}</h1>
        {missing.length > 0 && (
          <p className="notice small">
            ⚠️ Certaines informations sont encore à compléter (dans <code>lib/legal.ts</code>) : elles apparaissent entre crochets sur cette page.
          </p>
        )}
        <div className="card legal">{children}</div>
        <p className="small muted center">Dernière mise à jour : {LEGAL.updated}</p>
        <LegalLinks className="center" />
      </main>
    </>
  );
}

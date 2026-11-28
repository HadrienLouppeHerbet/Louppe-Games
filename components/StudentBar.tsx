"use client";
import Link from "next/link";
import TopBar from "@/components/TopBar";
import { logout, type Session } from "@/lib/client";

/** Barre du haut côté élève : nom + déconnexion. */
export default function StudentBar({ session, back }: { session: Session | null; back?: { href: string; label: string } }) {
  return (
    <TopBar
      home="/jeux"
      right={
        <>
          {back && <Link className="btn ghost small" href={back.href}>{back.label}</Link>}
          {session?.student && <span className="badge gold">{session.student.name}</span>}
          {session?.student && (
            <button className="btn secondary small" onClick={() => logout("eleve")}>Déconnexion</button>
          )}
          {!session?.student && session?.admin && <Link className="btn secondary small" href="/admin">Espace formateur</Link>}
        </>
      }
    />
  );
}

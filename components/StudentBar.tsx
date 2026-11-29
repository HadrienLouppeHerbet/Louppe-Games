"use client";
import Link from "next/link";
import TopBar from "@/components/TopBar";
import { logout, type Session } from "@/lib/client";
import { LangSwitch, useLang } from "@/lib/i18n";

/** Barre du haut côté élève : nom + déconnexion. */
export default function StudentBar({ session, back }: { session: Session | null; back?: { href: string; label: string } }) {
  const { t } = useLang();
  return (
    <TopBar
      home="/jeux"
      right={
        <>
          {back && <Link className="btn ghost small" href={back.href}>{back.label}</Link>}
          {session?.student && <span className="badge gold">{session.student.name}</span>}
          {session?.student && (
            <button className="btn secondary small" onClick={() => logout("eleve")}>{t("Déconnexion", "Log out")}</button>
          )}
          {!session?.student && session?.admin && <Link className="btn secondary small" href="/admin">{t("Espace formateur", "Teacher area")}</Link>}
          <LangSwitch />
        </>
      }
    />
  );
}

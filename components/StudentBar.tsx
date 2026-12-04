"use client";
import Link from "next/link";
import AvatarView from "@/components/AvatarView";
import TopBar from "@/components/TopBar";
import { logout, type Session } from "@/lib/client";
import { LangSwitch, useLang } from "@/lib/i18n";

/** Barre du haut côté élève : retour, profil, espace formateur, langue, déconnexion (dans le menu ☰ sur téléphone). */
export default function StudentBar({ session, back }: { session: Session | null; back?: { href: string; label: string } }) {
  const { t } = useLang();
  return (
    <TopBar
      home="/jeux"
      profile={
        session?.student?.id
          ? { href: "/profil", icon: session.student.avatar ? <AvatarView avatar={session.student.avatar} size={26} crop="tete" /> : undefined }
          : undefined
      }
      right={
        <>
          {back && <Link className="btn ghost small" href={back.href}>{back.label}</Link>}
          {session?.student?.id ? (
            <Link className="badge gold me-avatar" href="/profil" title={t("Mon avatar", "My avatar")}>
              {session.student.avatar ? <AvatarView avatar={session.student.avatar} size={26} crop="tete" /> : "🎨"} {session.student.name}
            </Link>
          ) : (
            session?.student && <span className="badge gold">{session.student.name}</span>
          )}
          <Link className="btn ghost small" href="/classement" title={t("Classement", "Leaderboard")}>🏆 {t("Classement", "Leaderboard")}</Link>
          {session?.staff && <Link className="btn secondary small" href="/admin">{t("Espace formateur", "Teacher area")}</Link>}
          <LangSwitch />
          {session?.student && (
            <button className="btn secondary small" onClick={() => logout("eleve")}>{t("Déconnexion", "Log out")}</button>
          )}
        </>
      }
    />
  );
}

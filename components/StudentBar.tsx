"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AvatarView from "@/components/AvatarView";
import TopBar from "@/components/TopBar";
import { logout, type Session } from "@/lib/client";
import { FlagEn, FlagFr, LangSwitch, useLang } from "@/lib/i18n";

/**
 * Barre côté élève.
 * - Ordinateur : en haut, retour, profil, classement, espace formateur, langue, déconnexion.
 * - Téléphone : une barre en bas avec Accueil (le logo), Profil, Classement, (Formateur), Langue et Déconnexion ;
 *   le lien de retour vers une liste de salles reste en haut.
 */
export default function StudentBar({ session, back }: { session: Session | null; back?: { href: string; label: string } }) {
  const { t, lang, setLang, forced } = useLang();
  const pathname = usePathname();
  const cls = (href: string) => (pathname === href ? "active" : "");
  const cur = (href: string) => (pathname === href ? ("page" as const) : undefined);

  const mobileBar = (
    <>
      <Link href="/jeux" className={cls("/jeux")} aria-current={cur("/jeux")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="mbar-logo" src="/icone.png" alt="" />
        {t("Accueil", "Home")}
      </Link>
      {session?.student?.id && (
        <Link href="/profil" className={cls("/profil")} aria-current={cur("/profil")}>
          {session.student.avatar ? (
            <span className="mbar-avatar"><AvatarView avatar={session.student.avatar} size={26} crop="tete" /></span>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
          )}
          {t("Profil", "Profile")}
        </Link>
      )}
      <Link href="/classement" className={cls("/classement")} aria-current={cur("/classement")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></svg>
        {t("Classement", "Ranking")}
      </Link>
      {session?.admin && (
        <Link href="/admin">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9l9-5 9 5-9 5z" /><path d="M7 11v5c3 2 7 2 10 0v-5" /></svg>
          {t("Formateur", "Teacher")}
        </Link>
      )}
      {!forced && (
        <button
          type="button"
          onClick={() => setLang(lang === "fr" ? "en" : "fr")}
          aria-label={lang === "fr" ? "Passer en anglais" : "Switch to French"}
          title={lang === "fr" ? "Passer en anglais" : "Switch to French"}
        >
          <span className="mbar-flag">{lang === "fr" ? <FlagFr /> : <FlagEn />}</span>
          {lang === "fr" ? "Français" : "English"}
        </button>
      )}
      {(session?.student || session?.admin) && (
        <button type="button" onClick={() => logout(session.admin ? "formateur" : "eleve")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4" /><path d="M6 12h10" /></svg>
          {t("Déco", "Log out")}
        </button>
      )}
    </>
  );

  return (
    <TopBar
      home="/jeux"
      mobileBar={mobileBar}
      mobileTop={back && back.href !== "/jeux" ? <Link className="btn ghost small" href={back.href}>{back.label}</Link> : null}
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
          {session?.admin && <Link className="btn secondary small" href="/admin">{t("Espace formateur", "Teacher area")}</Link>}
          <LangSwitch />
          {(session?.student || session?.admin) && (
            <button className="btn secondary small" onClick={() => logout(session.admin ? "formateur" : "eleve")}>{t("Déconnexion", "Log out")}</button>
          )}
        </>
      }
    />
  );
}

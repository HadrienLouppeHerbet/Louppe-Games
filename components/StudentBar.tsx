"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AvisButton from "@/components/Avis";
import { Icon } from "@/components/Library";
import TopBar from "@/components/TopBar";
import { logout, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/**
 * Barre côté élève : Jeux, Classement (inscrits seulement), Profil, Avis (inscrits), Quitter ; en bas de l'écran sur téléphone.
 * Le lien de retour vers une liste de salles reste en haut. La langue se choisit sur le profil.
 */
export default function StudentBar({ session, back }: { session: Session | null; back?: { href: string; label: string } }) {
  const { t } = useLang();
  const pathname = usePathname();
  const on = (href: string) => ({ className: pathname === href ? "active" : "", "aria-current": pathname === href ? ("page" as const) : undefined });
  const links = (
    <>
      <Link href="/jeux" {...on("/jeux")}><Icon n="jeux" /><span>{t("Jeux", "Games")}</span></Link>
      {(session?.student?.id || session?.admin) && <Link href="/classement" {...on("/classement")}><Icon n="rang" /><span>{t("Classement", "Ranking")}</span></Link>}
      {session?.student && <Link href="/profil" {...on("/profil")}><Icon n="moi" /><span>{t("Profil", "Profile")}</span></Link>}
      {session?.student?.id && <AvisButton />}
      {session?.admin && <Link href="/admin"><Icon n="formateur" /><span>{t("Formateur", "Teacher")}</span></Link>}
      {(session?.student || session?.admin) && (
        <button type="button" onClick={() => logout(session.admin ? "formateur" : "eleve")}><Icon n="sortir" /><span>{t("Quitter", "Log out")}</span></button>
      )}
    </>
  );
  const away = back && back.href !== "/jeux" ? <Link className="btn ghost small" href={back.href}>{back.label}</Link> : null;
  return <TopBar home="/jeux" mobileBar={links} mobileTop={away} right={<>{away}<nav className="nv" aria-label={t("Navigation", "Navigation")}>{links}</nav></>} />;
}

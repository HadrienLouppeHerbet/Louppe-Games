"use client";
/**
 * Barre du haut. Sur téléphone, les liens (profil, retour, espace formateur, langue, déconnexion) sont rangés
 * dans un menu caché ; une barre fixée en bas de l'écran donne trois boutons : Accueil (le logo), Profil et Menu
 * (qui ouvre et ferme ce menu). Sur téléphone, le logo « Louppe Games » du haut disparaît alors.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";

export default function TopBar({
  right,
  home = "/",
  profile,
}: {
  right?: React.ReactNode;
  home?: string;
  /** bouton Profil de la barre du bas (téléphone) ; `icon` : la tête de l'avatar */
  profile?: { href: string; icon?: React.ReactNode };
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();
  // une autre page : le menu se referme
  useEffect(() => setOpen(false), [pathname]);
  // clic en dehors ou Échap : le menu se referme
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header ref={ref} className={`topbar ${open ? "menu-open" : ""}`}>
      <Link href={home} className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone.png" alt="" />
        <span>
          Louppe <b>Games</b>
        </span>
      </Link>
      <div id="topbar-menu" className="row topbar-menu">{right}</div>
      {right && (
        <nav className="mbar" aria-label={t("Navigation", "Navigation")}>
          <Link href={home} className={pathname === home ? "active" : ""} aria-current={pathname === home ? "page" : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="mbar-logo" src="/icone.png" alt="" />
            {t("Accueil", "Home")}
          </Link>
          {profile && (
            <Link href={profile.href} className={pathname === profile.href ? "active" : ""} aria-current={pathname === profile.href ? "page" : undefined}>
              {profile.icon ? <span className="mbar-avatar">{profile.icon}</span> : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
              )}
              {t("Profil", "Profile")}
            </Link>
          )}
          <button className={open ? "active" : ""} aria-expanded={open} aria-controls="topbar-menu" onClick={() => setOpen(!open)}>
            {open ? (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            )}
            {t("Menu", "Menu")}
          </button>
        </nav>
      )}
    </header>
  );
}

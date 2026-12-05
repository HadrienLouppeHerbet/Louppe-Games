"use client";
/**
 * Barre du haut. Sur téléphone, une barre fixée en bas de l'écran la remplace :
 * - `mobileBar` donné (côté élève) : ses boutons, sans menu ;
 * - sinon (espace formateur, pages légales) : Accueil (le logo) et Menu, qui ouvre et ferme les liens de `right`.
 * Sur téléphone, le logo « Louppe Games » du haut disparaît alors ; `mobileTop` reste affiché en haut (lien de retour).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";

export default function TopBar({
  right,
  home = "/",
  mobileBar,
  mobileTop,
}: {
  right?: React.ReactNode;
  home?: string;
  /** boutons de la barre du bas (téléphone) */
  mobileBar?: React.ReactNode;
  /** affiché en haut sur téléphone (ex. retour vers la liste des salles) */
  mobileTop?: React.ReactNode;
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
    <header ref={ref} className={`topbar ${open ? "menu-open" : ""} ${mobileBar ? "has-mobile-bar" : ""}`}>
      <Link href={home} className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone.png" alt="" />
        <span>
          Louppe <b>Games</b>
        </span>
      </Link>
      {mobileTop && <div className="mtop">{mobileTop}</div>}
      <div id="topbar-menu" className="row topbar-menu">{right}</div>
      {mobileBar ? (
        <nav className="mbar" aria-label={t("Navigation", "Navigation")}>{mobileBar}</nav>
      ) : (
        right && (
          <nav className="mbar" aria-label={t("Navigation", "Navigation")}>
            <Link href={home} className={pathname === home ? "active" : ""} aria-current={pathname === home ? "page" : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="mbar-logo" src="/icone.png" alt="" />
              {t("Accueil", "Home")}
            </Link>
            <button className={open ? "active" : ""} aria-expanded={open} aria-controls="topbar-menu" onClick={() => setOpen(!open)}>
              {open ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              )}
              {t("Menu", "Menu")}
            </button>
          </nav>
        )
      )}
    </header>
  );
}

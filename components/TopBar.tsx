"use client";
/**
 * Barre du haut. Sur téléphone, les liens (profil, retour, espace formateur, langue, déconnexion) sont rangés
 * dans un menu caché qu'on ouvre et ferme avec le bouton ☰.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export default function TopBar({ right, home = "/" }: { right?: React.ReactNode; home?: string }) {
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
      {right && (
        <button className="menu-toggle" aria-expanded={open} aria-controls="topbar-menu" aria-label="Menu" onClick={() => setOpen(!open)}>
          {open ? "✕" : "☰"}
        </button>
      )}
      <div id="topbar-menu" className="row topbar-menu">{right}</div>
    </header>
  );
}

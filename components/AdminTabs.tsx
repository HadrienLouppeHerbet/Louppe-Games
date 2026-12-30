"use client";
/** Onglets du tableau de bord : toutes les pages de chiffres du formateur, l'une à côté de l'autre. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/client";

const TABS = [
  { href: "/admin/stats", emoji: "📊", name: "Vue d'ensemble" }, { href: "/admin/joueurs", emoji: "👤", name: "Stats par joueur" }, { href: "/admin/jeux", emoji: "🎮", name: "Stats par jeu" },
  { href: "/admin/avis", emoji: "💬", name: "Avis" }, { href: "/admin/classement", emoji: "🏆", name: "Classement" },
];

export default function AdminTabs() {
  const path = usePathname(), { session } = useSession();
  // la classe Formateur ne voit que le classement
  if (!session?.admin) return null;
  return (
    <nav className="adm-tabs" aria-label="Tableau de bord">
      {TABS.map((t) => <Link key={t.href} href={t.href} className={path === t.href ? "on" : ""} aria-current={path === t.href ? "page" : undefined}><span aria-hidden>{t.emoji}</span> {t.name}</Link>)}
    </nav>
  );
}

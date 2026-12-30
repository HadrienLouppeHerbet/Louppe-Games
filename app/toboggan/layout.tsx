import { redirect } from "next/navigation";
import { isStaff } from "@/lib/auth";
import { isSoon } from "@/lib/games";
import "./toboggan.css";

export const metadata = { title: "Splash Toboggan · Louppe Games" };

/** Tant que le jeu est « Bientôt disponible », seul le formateur peut l'ouvrir sur le site en ligne. */
export default async function TobogganLayout({ children }: { children: React.ReactNode }) {
  if (isSoon("toboggan") && process.env.NODE_ENV === "production" && !(await isStaff())) redirect("/jeux");
  return children;
}

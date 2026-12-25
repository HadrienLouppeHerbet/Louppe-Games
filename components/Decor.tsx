import { THEMES } from "@/lib/themes";

/** Décor du thème, fixe derrière toutes les pages (voilé hors des pages de la ludothèque : app/themes.css). */
export default function Decor() {
  return <div className="decor" aria-hidden="true" />;
}

/** Avant le premier affichage : remet le thème de la dernière visite (évite de voir passer le thème par défaut). */
export function ThemeScript() {
  const ids = JSON.stringify(THEMES.map((t) => t.id));
  return <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("lg:theme");if(${ids}.indexOf(t)>=0)document.documentElement.dataset.theme=t}catch(e){}` }} />;
}

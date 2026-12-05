import "../dossier.css";

/** Dans une partie (salle d’attente comprise), L’Imposteur prend le style « Dossier secret ». */
export default function ImposterLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-dossier">{children}</div>;
}

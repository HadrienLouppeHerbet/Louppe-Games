import "./dossier.css";

/** Toutes les pages élèves de L'Imposteur portent le style « Dossier secret ». */
export default function ImposterLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-dossier">{children}</div>;
}

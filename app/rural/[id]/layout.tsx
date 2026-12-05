import "@/app/rural/rural.css";
import "@/app/rural/student.css";

/** Dans une partie (salle d’attente comprise), Rural Empire prend le style « campagne ». */
export default function RuralLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-rural">{children}</div>;
}

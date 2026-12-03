import "@/app/rural/rural.css";
import "@/app/rural/student.css";

/** Toutes les pages élèves de Rural Empire portent le style « campagne ». */
export default function RuralLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-rural">{children}</div>;
}

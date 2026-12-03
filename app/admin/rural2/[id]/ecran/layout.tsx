import "@/app/rural/rural.css";

/** L'écran projeté de Rural Empire prend aussi le style « campagne ». */
export default function RuralScreenLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-rural">{children}</div>;
}

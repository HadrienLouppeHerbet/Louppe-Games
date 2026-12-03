import { Fredoka } from "next/font/google";
import "@/app/rural/rural.css";
import "@/app/rural/student.css";

const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-fredoka", display: "swap" });

/** Toutes les pages élèves de Rural Empire portent le style « campagne ». */
export default function RuralLayout({ children }: { children: React.ReactNode }) {
  return <div className={`theme-rural ${fredoka.variable}`}>{children}</div>;
}

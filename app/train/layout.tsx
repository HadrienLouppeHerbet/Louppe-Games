import "./sunset.css";

/** Toutes les pages élèves du Dernier Wagon portent le style « Coucher de soleil ». */
export default function TrainLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-sunset">{children}</div>;
}

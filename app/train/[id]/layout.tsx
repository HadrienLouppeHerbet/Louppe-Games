import "../sunset.css";

/** Dans une partie (salle d’attente comprise), le Dernier Wagon prend le style « Coucher de soleil ». */
export default function TrainLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-sunset">{children}</div>;
}

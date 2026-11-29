import "@/app/train/sunset.css";

/** L'écran de classe du Dernier Wagon prend aussi le style « Coucher de soleil ». */
export default function TrainScreenLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-sunset">{children}</div>;
}

"use client";
/** Grand Prix de la ferme : seul (/kart/solo) ou à plusieurs (/kart/multi). */
import Link from "next/link";
import { GameBar } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import KartRules from "@/components/kart/Rules";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

export default function KartPage() {
  const { t } = useLang(), { session } = useSession();
  return (
    <><StudentBar session={session} />
    <main className="container kt-menu">
      <GameBar slug="kart" session={session} rules={<KartRules />} />
      <h2 className="kt-ask">{t("Seul ou à plusieurs ?", "Alone or with others?")}</h2>
      <div className="kt-modes">
        <Link href="/kart/solo"><img src="/kart/solo.webp" alt="" /><b>{t("Seul", "Solo")}</b><small>{t("3 tours contre 5 robots, et ton record à battre", "3 laps against 5 robots, and your record to beat")}</small></Link>
        <Link href="/kart/multi"><img src="/kart/multi.webp" alt="" /><b>{t("À plusieurs", "With friends")}</b><small>{t("De 2 à 6 joueurs, chacun sur son appareil", "2 to 6 players, each on their own device")}</small></Link>
      </div>
    </main></>
  );
}

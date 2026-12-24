"use client";
/** Course des engins de ferme : choix du circuit, de l'engin et du niveau ; à plusieurs : /kart/multi. */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { GameBar } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import { CarPick, CircuitPick, LevelPick } from "@/components/kart/Picks";
import KartRules from "@/components/kart/Rules";
import KartTimes from "@/components/kart/Times";
import { landscape } from "@/components/dogshepherd/landscape";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import type { Level } from "@/lib/kart/race";
import type { VehicleId } from "@/lib/kart/sim";
import { TRACKS, type TrackDef } from "@/lib/kart/track";

const Race = dynamic(() => import("@/components/kart/Race"), { ssr: false, loading: () => <div className="kt-game kt-load">🚜</div> });

export default function KartPage() {
  const { t } = useLang(), { session } = useSession();
  const [car, setCar] = useState<VehicleId>("tractor"), [level, setLevel] = useState<Level>("normal"), [play, setPlay] = useState(false), [circuit, setCircuit] = useState<TrackDef>(TRACKS[0]);
  if (play) return <Race circuit={circuit} car={car} level={level} onQuit={() => { landscape(false); setPlay(false); }} />;
  return (
    <><StudentBar session={session} />
    <main className="container kt-menu">
      <GameBar slug="kart" session={session} rules={<KartRules />} />
      <Link className="kt-multi" href="/kart/multi"><span>👥</span><b>{t("Courir à plusieurs", "Race with friends")}</b><small>{t("De 2 à 6 joueurs, chacun sur son appareil", "2 to 6 players, each on their own device")}</small></Link>
      <p>{t("Ou seul : 3 tours contre 5 robots. Choisis ton circuit et ton engin.", "Or alone: 3 laps against 5 robots. Pick your track and your vehicle.")}</p>
      <CircuitPick value={circuit.id} onPick={(id) => setCircuit(TRACKS.find((x) => x.id === id)!)} />
      <CarPick value={car} onPick={setCar} />
      <LevelPick value={level} onPick={setLevel} />
      <button className="btn kt-go" onClick={() => { landscape(true); setPlay(true); }}>▶ {t("Départ", "Start")}</button>
      <KartTimes circuit={circuit.id} />
    </main></>
  );
}

"use client";

import { useState } from "react";
import PilotPicker from "@/components/mega-splinter/PilotPicker";
import { useSession } from "@/lib/client";
import Race from "@/components/mega-splinter/Race";
import StudentBar from "@/components/StudentBar";
import { createSolo, view } from "@/lib/mega-splinter/logic";
import { RoomList } from "@/components/common";
import { useLang } from "@/lib/i18n";
import { MAX_PLAYERS, MIN_PLAYERS, SLUG, type Character } from "@/lib/mega-splinter/track";

export default function MegaSplinterRooms() {
  const { t } = useLang();
  const { session } = useSession();
  const [solo, setSolo] = useState<ReturnType<typeof createSolo> | null>(null);
  if (solo) return <>
    <StudentBar session={session} back={{ href: `/${SLUG}`, label: t("← Salles", "← Rooms") }} />
    <main className="container stack" style={{ maxWidth: 1000 }}>
      <div className="row between">
        <h1>Mega Splinter</h1>
        <button className="btn secondary" onClick={() => setSolo(null)}>{t("Retour aux salles", "Back to rooms")}</button>
      </div>
      <Race key={solo.room.id} initial={view(solo.room, solo.me.id)} localRoom={solo.room}
        onReplay={async () => setSolo(createSolo(solo.me.name, solo.room.maxPlayers - 1, solo.me.character))} />
    </main>
  </>;
  return <RoomList slug={SLUG} title="Mega Splinter" solo={<Solo onStart={setSolo} />} hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4 }}
    rules={t("Cours sur un circuit à deux étages, saute et utilise ton grappin. Reste dans le champ de la caméra jusqu’au bout !", "Race on a two-level circuit, jump and use your grapple. Stay in camera view to survive!")} />;
}

function Solo({ onStart }: { onStart: (game: ReturnType<typeof createSolo>) => void }) {
  const { t } = useLang();
  const { session } = useSession();
  const [character, setCharacter] = useState<Character>("surge");
  const [bots, setBots] = useState(2);
  const [error, setError] = useState("");

  function run() {
    try {
      onStart(createSolo(session?.student?.name ?? t("Toi", "You"), bots, character));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return <section className="card stack">
    <h2>{t("Courir contre des bots", "Race against bots")}</h2>
    <PilotPicker value={character} onChange={setCharacter} />
    <label className="field">
      {t("Adversaires", "Opponents")}
      <select value={bots} onChange={(e) => setBots(Number(e.target.value))}>
        {Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
      </select>
    </label>
    {error && <p className="error">{error}</p>}
    <button className="btn" onClick={run}>
      {t("Lancer la course solo", "Start solo race")}
    </button>
  </section>;
}

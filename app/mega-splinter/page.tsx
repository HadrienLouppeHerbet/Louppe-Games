"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import PilotPicker from "@/components/mega-splinter/PilotPicker";
import { api, saveCreds, useSession } from "@/lib/client";
import { RoomList } from "@/components/common";
import { useLang } from "@/lib/i18n";
import { MAX_PLAYERS, MIN_PLAYERS, SLUG, type Character } from "@/lib/mega-splinter/track";

export default function MegaSplinterRooms() {
  const { t } = useLang();
  return <RoomList slug={SLUG} title="Mega Splinter" solo={<Solo />} hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4 }}
    rules={t("Cours sur un circuit à deux étages, saute et utilise ton grappin. Reste dans le champ de la caméra jusqu’au bout !", "Race on a two-level circuit, jump and use your grapple. Stay in camera view to survive!")} />;
}

function Solo() {
  const { t } = useLang();
  const router = useRouter();
  const { session } = useSession();
  const [character, setCharacter] = useState<Character>("surge");
  const [bots, setBots] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const { id, pid, token } = await api<{ id: string; pid: string; token: string }>(`/api/${SLUG}/solo`, { body: { bots, character } });
      saveCreds(SLUG, id, { pid, token });
      router.push(`/${SLUG}/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return <section className="card stack">
    <h2>{t("Courir contre des bots", "Race against bots")}</h2>
    <PilotPicker value={character} onChange={setCharacter} disabled={busy} />
    <label className="field">
      {t("Adversaires", "Opponents")}
      <select value={bots} onChange={(e) => setBots(Number(e.target.value))} disabled={busy}>
        {Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
      </select>
    </label>
    {error && <p className="error">{error}</p>}
    <button className="btn" disabled={busy || !session?.student} onClick={run}>
      {busy ? "…" : t("Lancer la course solo", "Start solo race")}
    </button>
    {!session?.student && <p>{t("Connecte-toi comme joueur pour lancer la course.", "Sign in as a player to start the race.")}</p>}
  </section>;
}

"use client";
import { PartyRoom } from "@/components/party/Shell";
import Play, { PetitBacRules, useCat } from "@/components/petitbac/Play";
import { useLang } from "@/lib/i18n";
import { MIN_PLAYERS, type RoomView } from "@/lib/petitbac/logic";

export default function PetitBacGame() {
  const { t } = useLang(), cat = useCat();
  return (
    <PartyRoom<RoomView> slug="petitbac" min={MIN_PLAYERS} rules={<PetitBacRules />} quick={(r) => r.phase === "vote" || !!(r.phase === "write" && r.stopBy)} quiet={(r) => r.phase === "write"}
      info={(r) => r.phase === "lobby" ? `${t(`${r.rounds} lettres`, `${r.rounds} letters`)} · ${r.cats.map((c) => cat(c).name).join(", ")}` : r.phase === "end" ? t("Terminé", "Finished") : t(`Lettre ${r.round} sur ${r.rounds}`, `Letter ${r.round} of ${r.rounds}`)}
      buttons={() => [{ action: "skip", label: `⏭ ${t("Étape suivante", "Next step")}` }, { action: "stop", label: `🏁 ${t("Finir la partie", "End the game")}` }]}
      play={(r, act, host) => <Play room={r} act={act} host={host} />} />
  );
}

"use client";
import Play, { CodesRules, TeamPick } from "@/components/codes/Play";
import { PartyRoom } from "@/components/party/Shell";
import { MIN_PLAYERS, type RoomView } from "@/lib/codes/logic";
import { useLang } from "@/lib/i18n";
import { CODE_PACKS } from "@/lib/party/words";

export default function CodesGame() {
  const { t } = useLang();
  return (
    <PartyRoom<RoomView> slug="codes" min={MIN_PLAYERS} rules={<CodesRules />} quick={(r) => r.phase === "guess" || r.phase === "clue"} quiet={(r) => r.phase === "guess" || r.phase === "clue"}
      info={(r) => r.phase === "end" ? t("Terminé", "Finished") : [...r.packs.map((p) => t(CODE_PACKS[p].fr, CODE_PACKS[p].en)), ...(r.customCount ? [t(`${r.customCount} mots ajoutés`, `${r.customCount} added words`)] : [])].join(", ")}
      buttons={() => [{ action: "skip", label: `⏭ ${t("Passer ce tour", "Skip this turn")}` }]} lobby={(r, act) => <TeamPick room={r} act={act} />} play={(r, act) => <Play room={r} act={act} />} />
  );
}

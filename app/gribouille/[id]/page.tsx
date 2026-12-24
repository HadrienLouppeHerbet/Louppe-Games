"use client";
import Play, { GribouilleRules } from "@/components/gribouille/Play";
import { PartyRoom } from "@/components/party/Shell";
import { MIN_PLAYERS, type RoomView } from "@/lib/gribouille/logic";
import { useLang } from "@/lib/i18n";

export default function GribouilleGame() {
  const { t } = useLang();
  return (
    <PartyRoom<RoomView> slug="gribouille" min={MIN_PLAYERS} rules={<GribouilleRules />} quick={(r) => r.phase !== "lobby" && r.phase !== "end"} quiet={(r) => r.phase === "draw" || r.phase === "pick"}
      info={(r) => r.phase === "lobby" ? (r.rounds ? t(`Chacun dessine ${r.rounds} fois`, `Everyone draws ${r.rounds} time${r.rounds > 1 ? "s" : ""}`) : t("10 dessins", "10 drawings")) : r.phase === "end" ? t("Terminé", "Finished") : t(`Dessin ${r.turn} sur ${r.turns}`, `Drawing ${r.turn} of ${r.turns}`)}
      buttons={(r) => [{ action: "wipe", label: `🧽 ${t("Effacer le dessin", "Erase the drawing")}`, show: r.phase === "draw" }, { action: "skip", label: `⏭ ${t("Passer ce tour", "Skip this turn")}` }, { action: "stop", label: `🏁 ${t("Finir la partie", "End the game")}` }]}
      play={(r, act) => <Play room={r} act={act} />} />
  );
}

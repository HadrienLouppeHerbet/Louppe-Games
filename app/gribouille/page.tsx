"use client";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { GribouilleRules } from "@/components/gribouille/Play";
import { Choice, WordPick, type Words } from "@/components/party/Words";
import { DEFAULT_ROUNDS, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/gribouille/logic";
import { useLang } from "@/lib/i18n";
import { PACKS } from "@/lib/party/words";

export default function GribouilleRooms() {
  const { t } = useLang();
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS), [words, setWords] = useState<Words>({ packs: ["facile"], custom: "" });
  // environ 1 min 10 par dessin (choix, dessin, résultat)
  const min = (n: number) => `~${Math.max(1, Math.round(n * 1.2))} min`;
  return (
    <RoomList slug="gribouille" rules={<GribouilleRules />} hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 8, extra: (n) => ({
      node: (<>
        <div className="rl-label">{t("Chacun dessine", "Everyone draws")}</div>
        <Choice label={t("Durée", "Length")} value={rounds} set={setRounds} options={[[1, t("1 fois", "once"), min(n)], [2, t("2 fois", "twice"), min(2 * n)], [3, t("3 fois", "3 times"), min(3 * n)], [0, t("10 dessins", "10 drawings"), min(10)]]} />
        <WordPick all={PACKS} value={words} set={setWords} min={10} />
      </>), body: { rounds, ...words } }) }} />
  );
}

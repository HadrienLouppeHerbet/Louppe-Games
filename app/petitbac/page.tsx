"use client";
import { useState } from "react";
import { RoomList } from "@/components/common";
import { Choice } from "@/components/party/Words";
import { CatPick } from "@/components/petitbac/CatPick";
import { PetitBacRules } from "@/components/petitbac/Play";
import { useLang } from "@/lib/i18n";
import { DEFAULT_CATS, DEFAULT_ROUNDS, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/petitbac/logic";

export default function PetitBacRooms() {
  const { t } = useLang();
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS), [cats, setCats] = useState<{ cats: string[]; custom: string }>({ cats: DEFAULT_CATS, custom: "" });
  return (
    <RoomList slug="petitbac" rules={<PetitBacRules />} hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 6, extra: () => ({
      node: (<>
        <div className="rl-label">{t("Nombre de lettres", "Number of letters")}</div>
        <Choice label={t("Nombre de lettres", "Number of letters")} value={rounds} set={setRounds} options={[[2, "2", "~7 min"], [4, "4", "~14 min"], [6, "6", "~20 min"], [8, "8", "~27 min"]]} />
        <CatPick value={cats} set={setCats} />
      </>), body: { rounds, ...cats } }) }} />
  );
}

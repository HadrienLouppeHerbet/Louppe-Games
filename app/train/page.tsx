"use client";
import { RoomList } from "@/components/common";
import { TrainRules } from "@/components/train/Train";
import { useLang } from "@/lib/i18n";

export default function TrainRooms() {
  const { t } = useLang();
  return (
    <RoomList
      hosting={{ min: 3, max: 20, def: 5, timed: true }}
      slug="train"
      title={`🤠 ${t("Le Dernier Wagon", "The Last Car")}`}
      intro={t("Programme tes actions en secret, tire sur les autres bandits et reste à bord : à chaque manche, le dernier wagon se détache !", "Secretly program your actions, shoot the other bandits and stay on board: every round, the last car comes loose!")}
      rules={<TrainRules />}
    />
  );
}

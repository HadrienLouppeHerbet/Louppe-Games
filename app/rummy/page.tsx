"use client";
import { RoomList } from "@/components/common";
import { RummyRules } from "@/components/rummy/Cards";
import { useLang } from "@/lib/i18n";

export default function RummyRooms() {
  const { t } = useLang();
  return (
    <RoomList
      slug="rummy"
      title={`👑 ${t("Rami Royal", "Royal Rummy")}`}
      intro={t("Forme des groupes et des suites, méfie-toi du joker qui change à chaque manche, et finis avec le moins de points !", "Make sets and runs, watch out for the wild card that changes every round, and finish with the fewest points!")}
      rules={<RummyRules />}
    />
  );
}

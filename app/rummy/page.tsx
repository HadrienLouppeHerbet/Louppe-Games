"use client";
import { RoomList } from "@/components/common";
import { RummyRules } from "@/components/rummy/Cards";

export default function RummyRooms() {
  return (
    <RoomList
      slug="rummy"
      title="👑 Rami Royal"
      intro="Forme des groupes et des suites, méfie-toi du joker qui change à chaque manche, et finis avec le moins de points !"
      rules={<RummyRules />}
    />
  );
}

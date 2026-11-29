"use client";
import { RoomList } from "@/components/common";
import { TrainRules } from "@/components/train/Train";

export default function TrainRooms() {
  return (
    <RoomList
      slug="train"
      title="🤠 Le Dernier Wagon"
      intro="Programme tes actions en secret, tire sur les autres bandits et reste à bord : à chaque manche, le dernier wagon se détache !"
      rules={<TrainRules />}
    />
  );
}

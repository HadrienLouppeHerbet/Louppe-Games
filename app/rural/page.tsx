"use client";
import { RoomList } from "@/components/common";
import { RuralRules } from "@/components/rural/Rural";

export default function RuralRooms() {
  return (
    <RoomList
      slug="rural"
      title="🚜 Rural Empire"
      intro="En équipe, dirigez une commune rurale : construisez, attirez des habitants et trouvez le bon équilibre entre économie, services et environnement."
      rules={<RuralRules />}
    />
  );
}

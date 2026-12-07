"use client";

import { RoomList } from "@/components/common";
import { useLang } from "@/lib/i18n";
import { MAX_PLAYERS, MIN_PLAYERS, SLUG } from "@/lib/mega-splinter/track";

export default function MegaSplinterRooms() {
  const { t } = useLang();
  return <RoomList slug={SLUG} title="Mega Splinter" hosting={{ min: MIN_PLAYERS, max: MAX_PLAYERS, def: 4 }}
    rules={t("Cours sur un circuit à deux étages, saute et utilise ton grappin. Reste dans le champ de la caméra jusqu’au bout !", "Race on a two-level circuit, jump and use your grapple. Stay in camera view to survive!")} />;
}

"use client";
import { RoomList } from "@/components/common";
import ImposterTools from "@/components/imposter/Tools";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

export default function ImposterRooms() {
  const { t } = useLang();
  const { session } = useSession();
  return (
    <RoomList
      hosting={{ min: 4, max: 8, def: 6 }}
      slug="imposter"
      title={`🕵️ ${t("L'Imposteur", "The Imposter")}`}
      intro={t(
        "Tout le monde reçoit le même mot secret en anglais… sauf l'imposteur. Donnez des indices en anglais et démasquez-le !",
        "Everyone gets the same secret word in English… except the imposter. Give clues in English and unmask them!",
      )}
      tools={<ImposterTools myName={session?.student?.name} />}
    />
  );
}

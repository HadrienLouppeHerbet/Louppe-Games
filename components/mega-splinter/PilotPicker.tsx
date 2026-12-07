import { useLang } from "@/lib/i18n";
import { CHARACTERS, type Character } from "@/lib/mega-splinter/track";

export default function PilotPicker({ value, onChange, disabled }: {
  value: Character | null | undefined;
  onChange: (character: Character) => void;
  disabled?: boolean;
}) {
  const { t } = useLang();
  return <div className="row" role="group" aria-label={t("Personnage", "Character")}>
    {(Object.keys(CHARACTERS) as Character[]).map((id) => (
      <button type="button" key={id} disabled={disabled} className={value === id ? "btn" : "btn secondary"}
        aria-pressed={value === id} onClick={() => onChange(id)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/games/mega-splinter/pilots/${id}-portrait.png`} alt="" width={44} height={44} />
        {CHARACTERS[id].name}
      </button>
    ))}
  </div>;
}

"use client";
/** Tempo d'une salle (lib/timer.ts) : choisi à la création, puis verrouillé. */
import { SPEEDS, tempoIds, tempoText, type Speed } from "@/lib/timer";
import { useLang } from "@/lib/i18n";

export function TempoPick({ slug, value, onChange }: { slug: string; value: Speed; onChange: (v: Speed) => void }) {
  const { t } = useLang();
  return (
    <div className="tempo">
      <div className="rl-label">⏱ {t("Tempo", "Pace")} <small>🔒 {t("ne change plus après", "locked once created")}</small></div>
      <div className="rl-duo rl-modes" role="radiogroup" aria-label={t("Tempo", "Pace")}>
        {tempoIds(slug).map((s) => {
          const [fr, en] = tempoText(slug, s);
          return <button key={s} type="button" role="radio" aria-checked={value === s} className={value === s ? "active" : ""} onClick={() => onChange(s)}>{t(SPEEDS[s].label, SPEEDS[s].en)}{fr && <small>{t(fr, en)}</small>}</button>;
        })}
      </div>
    </div>
  );
}

/** Rappel dans la salle d'attente. */
export function TempoBadge({ slug, speed }: { slug: string; speed: Speed }) {
  const { t } = useLang();
  const [fr, en] = tempoText(slug, speed);
  return <div className="small muted center">🔒 {t("Tempo", "Pace")} : <b>{t(SPEEDS[speed].label, SPEEDS[speed].en)}</b>{fr && ` · ${t(fr, en)}`}</div>;
}

"use client";
/**
 * Chrono des étapes (Rural Empire, Le Dernier Wagon) : temps restant pour tous ; pour l'hôte de la salle
 * (ou le formateur) : pause, + 30 s, passer l'étape et rythme (lent, normal, rapide).
 */
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { SPEED_IDS, SPEEDS, type Speed, type TimerView } from "@/lib/timer";

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function SpeedSelect({ value, onChange, disabled }: { value: Speed; onChange: (v: Speed) => void; disabled?: boolean }) {
  const { t } = useLang();
  return (
    <label className="row small" style={{ gap: 6 }}>
      ⏱ {t("Rythme du chrono", "Timer pace")}
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Speed)}>
        {SPEED_IDS.map((s) => <option key={s} value={s}>{t(SPEEDS[s].label, SPEEDS[s].en)}</option>)}
      </select>
    </label>
  );
}

export function StepTimer({ timer, serverNow, speed, lobby, canManage, act, skipLabel }: {
  timer: TimerView;
  serverNow: number;
  speed: Speed;
  /** salle d'attente : seulement le choix du rythme */
  lobby: boolean;
  canManage: boolean;
  act: (b: Record<string, unknown>) => Promise<void>;
  skipLabel?: string;
}) {
  const { t } = useLang();
  const [now, setNow] = useState(Date.now());
  const [offset] = useState(() => serverNow - Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  async function run(b: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(b);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (lobby) {
    if (!canManage) return <div className="small muted center">⏱ {t("Chrono des étapes", "Step timer")} : {t(SPEEDS[speed].label, SPEEDS[speed].en)}</div>;
    return (
      <div className="card row between" style={{ padding: 12 }}>
        <SpeedSelect value={speed} disabled={busy} onChange={(v) => run({ action: "speed", speed: v })} />
        <span className="small muted">{t("Chaque étape a un temps limité ; à la fin, on passe à la suivante.", "Each step is timed; when time is up, the next one starts.")}</span>
        {err && <div className="error">{err}</div>}
      </div>
    );
  }
  if (!timer) return null;
  const left = timer.endsAt !== null ? timer.endsAt - (now + offset) : timer.left ?? 0;
  const ratio = Math.max(0, Math.min(1, left / timer.total));
  const urgent = !timer.paused && left <= 10_000;
  return (
    <div className={`card stack step-timer ${urgent ? "urgent" : ""}`} style={{ padding: 10, gap: 6 }}>
      <div className="row between">
        <b style={{ fontSize: "1.3rem", fontVariantNumeric: "tabular-nums" }}>
          {timer.paused ? "⏸" : "⏱"} {mmss(left)} {timer.paused && <span className="small muted">({t("en pause", "paused")})</span>}
        </b>
        {canManage && (
          <span className="row" style={{ gap: 4 }}>
            {timer.paused ? (
              <button className="btn small" disabled={busy} onClick={() => run({ action: "timerResume" })}>▶ {t("Reprendre", "Resume")}</button>
            ) : (
              <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "timerPause" })}>⏸ {t("Pause", "Pause")}</button>
            )}
            <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "timerAdd" })}>+30 s</button>
            <button className="btn secondary small" disabled={busy} onClick={() => run({ action: "timerSkip" })}>⏭ {skipLabel ?? t("Étape suivante", "Next step")}</button>
            <SpeedSelect value={speed} disabled={busy} onChange={(v) => run({ action: "speed", speed: v })} />
          </span>
        )}
      </div>
      <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,.15)", overflow: "hidden" }}>
        <div style={{ width: `${ratio * 100}%`, height: "100%", background: urgent ? "var(--holly)" : "var(--glow)", transition: "width .25s linear" }} />
      </div>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

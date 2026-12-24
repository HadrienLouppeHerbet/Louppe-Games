"use client";
/** Grand Prix de la ferme : choix du circuit, de l'engin et de la force des robots (seul et à plusieurs). */
import { useEffect, useMemo, useState } from "react";
import { useLang } from "@/lib/i18n";
import { LEVEL_NAMES, LEVELS, type Level } from "@/lib/kart/race";
import { VEHICLE_IDS, VEHICLES, type VehicleId } from "@/lib/kart/sim";
import { buildTrack, TRACKS, type TrackDef } from "@/lib/kart/track";

const PAINT: Record<VehicleId, [number, number]> = { tractor: [0xe53935, 0x1e88e5], quad: [0xfb8c00, 0x43a047], pickup: [0x1e88e5, 0xfdd835], harvester: [0x43a047, 0xe53935], sled: [0x8e24aa, 0xfdd835] };
export const EMOJI: Record<VehicleId, string> = { tractor: "🚜", quad: "🏍️", pickup: "🚚", harvester: "🌾", sled: "🐕" };

const DIFF: Record<string, number> = { ferme: 1, neige: 2, foret: 3, ecole: 2 };
/** Le plan du circuit, dessiné d'après le vrai tracé. */
function Plan({ def }: { def: TrackDef }) {
  const { d, view, start } = useMemo(() => {
    const p = buildTrack(def).samples.map((s) => [-s.x, -s.z]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = Math.min(...xs) - 16, y = Math.min(...ys) - 16;
    return { d: "M" + p.map((q) => q.map((v) => v.toFixed(0)).join(" ")).join("L") + "Z", view: `${x} ${y} ${Math.max(...xs) - x + 16} ${Math.max(...ys) - y + 16}`, start: p[0] };
  }, [def]);
  return <svg viewBox={view} aria-hidden><path d={d} className="edge" /><path d={d} className="road" /><circle cx={start[0]} cy={start[1]} r="11" /></svg>;
}

export function CircuitPick({ value, onPick, locked }: { value: string; onPick: (id: string) => void; locked?: boolean }) {
  const { t, lang } = useLang();
  return <div className="kt-tracks">{[...TRACKS].sort((a, b) => DIFF[a.id] - DIFF[b.id]).map((d) => (
    <button key={d.id} disabled={locked} className={`kt-${d.theme} ${d.id === value ? "on" : ""}`} aria-pressed={d.id === value} onClick={() => onPick(d.id)}><span className="kt-scene"><img src={`/kart/${d.id}.webp`} alt="" /><Plan def={d} /></span><b>{d.name[lang === "en" ? 1 : 0]}</b><small aria-label={t(`Difficulté ${DIFF[d.id]} sur 3`, `Difficulty ${DIFF[d.id]} of 3`)}>{"★".repeat(DIFF[d.id])}{"☆".repeat(3 - DIFF[d.id])}</small></button>))}</div>;
}

export function CarPick({ value, onPick }: { value: VehicleId; onPick: (v: VehicleId) => void }) {
  const { t, lang } = useLang(), [photos, setPhotos] = useState<Partial<Record<VehicleId, string>>>({});
  useEffect(() => { import("@/components/kart/vehicles").then((m) => setPhotos(m.portraits(VEHICLE_IDS, PAINT))).catch(() => {}); }, []);
  const bar = (label: string, v: number) => <span className="kt-bar"><small>{label}</small><i><em style={{ width: `${v * 100}%` }} /></i></span>;
  const stats = (v: VehicleId) => { const s = VEHICLES[v]; return <span className="kt-stats">{bar(t("Vitesse", "Speed"), (s.top - 25.2) / 1.7)}{bar(t("Départ", "Pick-up"), s.accel / 18)}{bar(t("Virages", "Turning"), (s.turn - 1) / 1.05)}</span>; };
  return <>
    <div className="kt-cars">{VEHICLE_IDS.map((v) => (
      <button key={v} className={v === value ? "on" : ""} aria-pressed={v === value} onClick={() => onPick(v)}>
        {photos[v] ? <img className="kt-photo" src={photos[v]} alt="" /> : <span className="kt-emoji">{EMOJI[v]}</span>}<b>{VEHICLES[v].name[lang === "en" ? 1 : 0]}</b>
        {stats(v)}
      </button>))}</div>
    <div className="kt-mine">{stats(value)}</div>
  </>;
}

export function LevelPick({ value, onPick }: { value: Level; onPick: (l: Level) => void }) {
  const { lang } = useLang();
  return <div className="kt-levels">{(Object.keys(LEVELS) as Level[]).map((k) => <button key={k} className={k === value ? "on" : ""} aria-pressed={k === value} onClick={() => onPick(k)}>{LEVEL_NAMES[k][lang === "en" ? 1 : 0]}</button>)}</div>;
}

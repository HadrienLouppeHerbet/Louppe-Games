"use client";
/** Course des engins de ferme : choix du circuit, de l'engin et du niveau. */
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { GameBar } from "@/components/common";
import StudentBar from "@/components/StudentBar";
import KartRules from "@/components/kart/Rules";
import KartTimes from "@/components/kart/Times";
import { useSession } from "@/lib/client";
import { LEVEL_NAMES, LEVELS, type Level } from "@/lib/kart/race";
import { landscape } from "@/components/dogshepherd/landscape";
import { useLang } from "@/lib/i18n";
import { VEHICLE_IDS, VEHICLES, type VehicleId } from "@/lib/kart/sim";
import { buildTrack, TRACKS, type TrackDef } from "@/lib/kart/track";

const Race = dynamic(() => import("@/components/kart/Race"), { ssr: false, loading: () => <div className="kt-game kt-load">🚜</div> });
const PAINT: Record<VehicleId, [number, number]> = { tractor: [0xe53935, 0x1e88e5], quad: [0xfb8c00, 0x43a047], pickup: [0x1e88e5, 0xfdd835], harvester: [0x43a047, 0xe53935] };
const EMOJI: Record<VehicleId, string> = { tractor: "🚜", quad: "🏍️", pickup: "🚚", harvester: "🌾" };

const DIFF: Record<string, number> = { ferme: 1, neige: 2, foret: 3, ecole: 2 };
/** Le plan du circuit, dessiné d'après le vrai tracé. */
function Plan({ def }: { def: TrackDef }) {
  const { d, view, start } = useMemo(() => {
    const p = buildTrack(def).samples.map((s) => [-s.x, -s.z]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = Math.min(...xs) - 16, y = Math.min(...ys) - 16;
    return { d: "M" + p.map((q) => q.map((v) => v.toFixed(0)).join(" ")).join("L") + "Z", view: `${x} ${y} ${Math.max(...xs) - x + 16} ${Math.max(...ys) - y + 16}`, start: p[0] };
  }, [def]);
  return <svg viewBox={view} aria-hidden><path d={d} className="edge" /><path d={d} className="road" /><circle cx={start[0]} cy={start[1]} r="11" /></svg>;
}

export default function KartPage() {
  const { t, lang } = useLang(), { session } = useSession();
  const [car, setCar] = useState<VehicleId>("tractor"), [level, setLevel] = useState<Level>("normal"), [play, setPlay] = useState(false), [circuit, setCircuit] = useState<TrackDef>(TRACKS[0]);
  const [photos, setPhotos] = useState<Partial<Record<VehicleId, string>>>({});
  useEffect(() => { import("@/components/kart/vehicles").then((m) => setPhotos(m.portraits(VEHICLE_IDS, PAINT))).catch(() => {}); }, []);
  if (play) return <Race circuit={circuit} car={car} level={level} onQuit={() => { landscape(false); setPlay(false); }} />;
  const bar = (label: string, v: number) => <span className="kt-bar"><small>{label}</small><i><em style={{ width: `${v * 100}%` }} /></i></span>;
  const stats = (v: VehicleId) => { const s = VEHICLES[v]; return <span className="kt-stats">{bar(t("Vitesse", "Speed"), (s.top - 25.2) / 1.7)}{bar(t("Départ", "Pick-up"), s.accel / 18)}{bar(t("Virages", "Turning"), (s.turn - 1) / 1.05)}</span>; };
  return (
    <><StudentBar session={session} />
    <main className="container kt-menu">
      <GameBar slug="kart" session={session} rules={<KartRules />} />
      <p>{t("3 tours contre 5 robots. Choisis ton circuit et ton engin.", "3 laps against 5 robots. Pick your track and your vehicle.")}</p>
      <div className="kt-tracks">{[...TRACKS].sort((a, b) => DIFF[a.id] - DIFF[b.id]).map((d) => (
        <button key={d.id} className={`kt-${d.theme} ${d === circuit ? "on" : ""}`} aria-pressed={d === circuit} onClick={() => setCircuit(d)}><span className="kt-scene"><img src={`/kart/${d.id}.webp`} alt="" /><Plan def={d} /></span><b>{d.name[lang === "en" ? 1 : 0]}</b><small aria-label={t(`Difficulté ${DIFF[d.id]} sur 3`, `Difficulty ${DIFF[d.id]} of 3`)}>{"★".repeat(DIFF[d.id])}{"☆".repeat(3 - DIFF[d.id])}</small></button>))}</div>
      <div className="kt-cars">{VEHICLE_IDS.map((v) => { const s = VEHICLES[v]; return (
        <button key={v} className={v === car ? "on" : ""} aria-pressed={v === car} onClick={() => setCar(v)}>
          {photos[v] ? <img className="kt-photo" src={photos[v]} alt="" /> : <span className="kt-emoji">{EMOJI[v]}</span>}<b>{s.name[lang === "en" ? 1 : 0]}</b>
          {stats(v)}
        </button>); })}</div>
      <div className="kt-mine">{stats(car)}</div>
      <div className="kt-levels">{(Object.keys(LEVELS) as Level[]).map((k) => <button key={k} className={k === level ? "on" : ""} aria-pressed={k === level} onClick={() => setLevel(k)}>{LEVEL_NAMES[k][lang === "en" ? 1 : 0]}</button>)}</div>
      <button className="btn kt-go" onClick={() => { landscape(true); setPlay(true); }}>▶ {t("Départ", "Start")}</button>
      <KartTimes circuit={circuit.id} />
    </main></>
  );
}

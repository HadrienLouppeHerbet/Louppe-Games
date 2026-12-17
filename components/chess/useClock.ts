"use client";
/**
 * Temps de chaque joueur (lib/chess/clock.ts), qui avance chaque seconde entre deux réponses du serveur :
 * le joueur qui a la main gagne du temps, compté « sur la page » s'il y était au dernier passage.
 */
import { useEffect, useState } from "react";
import type { RoomView } from "@/lib/chess/logic";

export type Time = { total: number; here: number; away: number; on: boolean };

export function useClock(room: RoomView, activeId?: string) {
  const [got, setGot] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => setGot(Date.now()), [room]);
  const running = room.phase === "play" && !!room.clock;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return (id?: string): Time | null => {
    const c = id ? room.clock?.[id] : undefined;
    if (!c) return null;
    const live = running && id === activeId ? Math.max(0, Date.now() - got) : 0;
    const total = c.total + live, here = Math.min(total, c.here + (c.on ? live : 0));
    return { total, here, away: total - here, on: c.on };
  };
}

/** 45 s · 3 min 05 · 1 h 12 */
export function fmt(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, "0")}`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

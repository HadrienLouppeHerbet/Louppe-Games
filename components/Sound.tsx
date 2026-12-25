"use client";
/** Sons des jeux : bouton 🔊 / 🔇 (un seul réglage pour tout le site, gardé sur l'appareil) et sons des jeux à salles. */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { cuesFor } from "@/lib/sound/cues";
import { listen, play, setSound, soundOn, watchSound } from "@/lib/sound/engine";
import { useLang } from "@/lib/i18n";

export function SoundButton({ className = "btn ghost small", label = false, style }: { className?: string; label?: boolean; style?: React.CSSProperties }) {
  const { t } = useLang();
  const on = useSyncExternalStore(watchSound, soundOn, () => true);
  useEffect(listen, []);
  return (
    <button type="button" className={className} style={style} aria-pressed={on} aria-label={t("Sons", "Sounds")} title={on ? t("Couper les sons", "Turn sounds off") : t("Mettre les sons", "Turn sounds on")}
      onClick={(e) => { e.currentTarget.blur(); setSound(!on); if (!on) play(["pop"]); }}>
      {on ? "🔊" : "🔇"}{label && ` ${t("Sons", "Sounds")}`}
    </button>
  );
}

/** Sons d'un jeu à salles, d'après les changements reçus ; seulement pour ceux qui jouent. */
export function useGameSounds(slug: string, room: unknown) {
  const last = useRef<unknown>(null);
  useEffect(listen, []);
  useEffect(() => {
    const a = last.current, b = room as { me?: unknown; isGm?: boolean } | null;
    last.current = room;
    if (a && b && (b.me || b.isGm)) play(cuesFor(slug, a as never, b as never));
  }, [slug, room]);
}

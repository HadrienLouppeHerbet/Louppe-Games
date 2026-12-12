"use client";
/**
 * Dog Shepherd sur téléphone : droitier ou gaucher. Le déplacement se fait là où on pose le doigt,
 * seul le bouton Ouaf change de côté (droite pour un droitier, gauche pour un gaucher).
 * Choix gardé sur l'appareil, proposé dans les réglages de la partie (solo et à plusieurs) sur écran tactile.
 */
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";

export type Hand = "right" | "left";
const KEY = "ds-hand";

export function savedHand(): Hand {
  try {
    return localStorage.getItem(KEY) === "left" ? "left" : "right";
  } catch {
    return "right";
  }
}

/** Main choisie (lue après le premier rendu, pour ne pas différer du rendu serveur). */
export function useHand() {
  const [hand, setHand] = useState<Hand>("right");
  useEffect(() => setHand(savedHand()), []);
  const pick = (h: Hand) => {
    setHand(h);
    try {
      localStorage.setItem(KEY, h);
    } catch {}
  };
  return [hand, pick] as const;
}

/** Choix droitier / gaucher, affiché seulement sur écran tactile. */
export function HandChoice() {
  const { t } = useLang();
  const [hand, pick] = useHand();
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(!!window.matchMedia?.("(pointer: coarse)").matches), []);
  if (!touch) return null;
  return (
    <div className="ds-hand">
      <span className="small muted">{t("Sur téléphone, bouton Ouaf :", "On phone, Woof button:")}</span>
      {(["right", "left"] as const).map((h) => (
        <button key={h} className={`btn small ${hand === h ? "" : "ghost"}`} aria-pressed={hand === h} onClick={() => pick(h)}>
          {h === "right" ? t("✋ Droitier (à droite)", "✋ Right-handed (right)") : t("🤚 Gaucher (à gauche)", "🤚 Left-handed (left)")}
        </button>
      ))}
    </div>
  );
}

"use client";
import { useId } from "react";
import { AV_H, AV_W, DRAW_ORDER, FACE_HOLE, partUrl, placement, type AvatarConfig } from "@/lib/avatar/avatar";

/** Dessine un avatar personnalisé (SVG, net à toutes les tailles). `crop="tete"` : seulement la tête, pour les petites pastilles. */
export default function AvatarView({ avatar, size = 160, crop, className }: { avatar: AvatarConfig; size?: number; crop?: "tete"; className?: string }) {
  const uid = useId().replace(/:/g, "");
  // vue complète recadrée sur le personnage (les bords de la zone de dessin sont vides)
  const view = crop === "tete" ? "38 56 124 124" : "12 12 176 246";
  const ratio = crop === "tete" ? 1 : 246 / 176;
  const layers = DRAW_ORDER.map((slot) => {
    const real = slot === "frange" ? "cheveux" : slot;
    const key = avatar[real];
    if (!key) return null;
    const p = placement(real, key);
    if (!p) return null;
    return (
      <image
        key={slot}
        href={partUrl(key)}
        x={p.x}
        y={p.y}
        width={p.w}
        height={p.h}
        preserveAspectRatio="none"
        mask={slot === "frange" ? `url(#fr-${uid})` : undefined}
      />
    );
  });
  return (
    <svg className={className} viewBox={view} width={size} height={size * ratio} role="img" aria-label="avatar">
      <defs>
        <mask id={`fr-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={AV_W} height={AV_H}>
          <rect width={AV_W} height={AV_H} fill="#fff" />
          <ellipse cx={FACE_HOLE.cx} cy={FACE_HOLE.cy} rx={FACE_HOLE.rx} ry={FACE_HOLE.ry} fill="#000" />
        </mask>
      </defs>
      {layers}
    </svg>
  );
}

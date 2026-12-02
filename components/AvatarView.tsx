"use client";
import type { CSSProperties } from "react";
import { assetUrl, AV_SIZE, layersOf, type AvatarConfig, type DrawLayer } from "@/lib/avatar/avatar";
import { IDENTITY, type Transform } from "@/lib/avatar/transforms";

export type View = readonly [x: number, y: number, side: number];

/** Zones affichées du canevas 512 × 512 : [x, y, côté]. Les PNG restent entiers, seul le cadre change. */
export const VIEWS = { full: [0, 0, AV_SIZE], tete: [113, 20, 286] } as const satisfies Record<string, View>;

export type StackLayer = Omit<DrawLayer, "layer">;

const pc = (n: number) => `${n * 100}%`;
/** Rectangle occupé par un PNG 512 × 512 transformé, relatif au rectangle `within` (en pourcentages). */
const rect = (t: Transform, within: Transform = IDENTITY): CSSProperties => ({
  left: pc((t.dx - within.dx) / (AV_SIZE * within.sx)),
  top: pc((t.dy - within.dy) / (AV_SIZE * within.sy)),
  width: pc(t.sx / within.sx),
  height: pc(t.sy / within.sy),
});

/** Un calque : l'image posée avec sa transformation ; s'il a un masque, l'image est placée dans un bloc à la position du masque. */
function Layer({ l }: { l: StackLayer }) {
  const t = l.transform ?? IDENTITY;
  if (!l.mask) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={assetUrl(l.src)} alt="" draggable={false} loading="lazy" style={rect(t)} />;
  }
  const m = l.maskTransform ?? IDENTITY;
  const url = `url(${assetUrl(l.mask)})`;
  const maskStyle: CSSProperties = {
    position: "absolute", ...rect(m),
    WebkitMaskImage: url, maskImage: url, WebkitMaskSize: "100% 100%", maskSize: "100% 100%",
    WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", maskMode: "alpha",
  };
  return (
    <div style={maskStyle}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={assetUrl(l.src)} alt="" draggable={false} loading="lazy" style={rect(t, m)} />
    </div>
  );
}

/**
 * Empile des PNG 512 × 512 (chacun avec son recalage V3.2), sans les déformer, et n'affiche que le carré `view` du canevas.
 * Tout est en pourcentages : le bloc prend la taille qu'on lui donne (nombre de px ou valeur CSS).
 * Même règle que l'export PNG (lib/avatar/render.ts).
 */
export function LayerStack({ layers, view = VIEWS.full, size = "100%", className }: { layers: StackLayer[]; view?: View; size?: number | string; className?: string }) {
  const [x, y, w] = view;
  const pct = (n: number) => `${(n / w) * 100}%`;
  return (
    <div className={`avatar-view ${className ?? ""}`} style={{ width: size }}>
      <div style={{ position: "absolute", left: pct(-x), top: pct(-y), width: pct(AV_SIZE), height: pct(AV_SIZE) }}>
        {layers.map((l, i) => (
          <Layer key={i + l.src} l={l} />
        ))}
      </div>
    </div>
  );
}

/**
 * Dessine un avatar : les calques du pack dans l'ordre du manifeste.
 * `crop="tete"` : seulement la tête, pour les petites pastilles (lobby, barre du haut…).
 */
export default function AvatarView({ avatar, size = 160, crop, className }: { avatar: AvatarConfig; size?: number | string; crop?: "tete"; className?: string }) {
  return (
    <span role="img" aria-label="avatar" style={{ display: "inline-block", lineHeight: 0, verticalAlign: "middle" }}>
      <LayerStack layers={layersOf(avatar)} view={VIEWS[crop ?? "full"]} size={size} className={className} />
    </span>
  );
}

/** Nom d'un joueur précédé de la tête de son avatar (si l'élève en a un) — utilisé dans tous les jeux. */
export function Who({ p, size = 22 }: { p: { name: string; look?: AvatarConfig | null }; size?: number }) {
  return (
    <span className="who-av">
      {p.look && <AvatarView avatar={p.look} size={size} crop="tete" className="head-mini" />}
      {p.name}
    </span>
  );
}

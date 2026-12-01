"use client";
import { assetUrl, AV_SIZE, layersOf, type AvatarConfig } from "@/lib/avatar/avatar";

export type View = readonly [x: number, y: number, side: number];

/** Zones affichées du canevas 512 × 512 : [x, y, côté]. Les PNG restent entiers, seul le cadre change. */
export const VIEWS = { full: [0, 0, AV_SIZE], tete: [113, 20, 286] } as const satisfies Record<string, View>;

/**
 * Empile des PNG 512 × 512 en (0,0), sans les déformer, et n'affiche que le carré `view` du canevas.
 * Tout est en pourcentages : le bloc prend la taille qu'on lui donne (nombre de px ou valeur CSS).
 */
export function LayerStack({ layers, view = VIEWS.full, size = "100%", className }: { layers: { src: string; mask?: string }[]; view?: View; size?: number | string; className?: string }) {
  const [x, y, w] = view;
  const pct = (n: number) => `${(n / w) * 100}%`;
  return (
    <div className={`avatar-view ${className ?? ""}`} style={{ width: size }}>
      <div style={{ position: "absolute", left: pct(-x), top: pct(-y), width: pct(AV_SIZE), height: pct(AV_SIZE) }}>
        {layers.map((l, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i + l.src}
            src={assetUrl(l.src)}
            alt=""
            draggable={false}
            loading="lazy"
            style={l.mask ? { WebkitMaskImage: `url(${assetUrl(l.mask)})`, maskImage: `url(${assetUrl(l.mask)})`, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" } : undefined}
          />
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

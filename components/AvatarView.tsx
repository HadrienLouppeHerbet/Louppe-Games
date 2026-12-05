"use client";
import { ANCHOR, assetUrl, CANVAS, cleanAvatar, DEFAULT_AVATAR, fitFor, avatarLabel, type AvatarConfig } from "@/lib/avatar/avatar";

export type View = readonly [x: number, y: number, side: number];

/** Zones affichées du canevas d'origine (1024 × 1024) : [x, y, côté]. `tete` : la tête et son accessoire. */
export const VIEWS = { full: [0, 0, CANVAS], tete: [167, -30, 690] } as const satisfies Record<string, View>;

const pc = (n: number) => `${n * 100}%`;

/**
 * Dessine un avatar (animal + accessoire de tête). Tout est en pourcentages : le bloc prend la taille qu'on lui donne.
 * `crop="tete"` : seulement la tête, pour les petites pastilles (lobby, barre du bas…).
 * Un avatar invalide (ancien format encore dans une salle en cours) est remplacé par l'avatar par défaut.
 */
export default function AvatarView({ avatar, size = 160, crop, className }: { avatar: AvatarConfig; size?: number | string; crop?: "tete"; className?: string }) {
  const av = cleanAvatar(avatar) ?? DEFAULT_AVATAR;
  const [x, y, side] = VIEWS[crop ?? "full"];
  const fit = av.hat ? fitFor(av.animal, av.hat) : null;
  return (
    <span role="img" aria-label={avatarLabel(av)} style={{ display: "inline-block", lineHeight: 0, verticalAlign: "middle", width: size, maxWidth: "100%" }}>
      <span className={`avatar-view ${className ?? ""}`} style={{ width: "100%" }}>
        <span style={{ position: "absolute", left: pc(-x / side), top: pc(-y / side), width: pc(CANVAS / side), height: pc(CANVAS / side) }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl("animaux", av.animal)} alt="" draggable={false} loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
          {av.hat && fit && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={assetUrl("accessoires", av.hat)}
              alt=""
              draggable={false}
              loading="lazy"
              style={{
                position: "absolute", inset: 0, width: "100%", height: "100%",
                transformOrigin: `${pc(ANCHOR.x / CANVAS)} ${pc(ANCHOR.y / CANVAS)}`,
                transform: `translate(${pc(fit.dx / CANVAS)}, ${pc(fit.dy / CANVAS)}) scale(${fit.scale})`,
              }}
            />
          )}
        </span>
      </span>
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

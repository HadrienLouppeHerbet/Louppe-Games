/**
 * Tag-Tag, cartes à calques (MFR, zone d'activités) : dessin de la vue d'un joueur.
 * `layeredRenderer(carte, plan, dossier)` : les données de carte.json, la carte du moteur (buildingsMap) et le dossier des images.
 *
 * - Dehors : le sol, les bâtiments fermés (toits), puis objets et joueurs triés par profondeur (pieds / base).
 *   À l'intérieur : seulement le plancher, les murs et le mobilier du niveau, la cour est masquée.
 * - Un joueur caché derrière un objet garde le haut de sa silhouette visible (20 %), sans nom ni halo ;
 *   son propre personnage est redessiné en entier, en transparence (on se voit toujours).
 *   Les arbres sont en deux images : le tronc, puis le feuillage, à demi effacé quand un joueur passe dessous.
 * - À l'intérieur, les espaces hors de vue (derrière les murs, depuis les pieds du joueur) sont assombris.
 * - Mini-carte : le plan du niveau actif, sa propre position et les portes ; jamais les autres joueurs.
 * Le serveur n'envoie que les joueurs visibles : ceux qu'on ne voit pas ne sont simplement pas dans `seen`.
 */
import type { View } from "@/lib/tagtag/game";
import type { BuildingsMap, Carte, CarteObject } from "@/lib/tagtag/maps/buildings";
import { MFR_MAP } from "@/lib/tagtag/maps/mfr";
import { MFR } from "@/lib/tagtag/maps/mfrData";
import { ZONE_MAP } from "@/lib/tagtag/maps/zone";
import { ZONE } from "@/lib/tagtag/maps/zoneData";
import { BODY, runners } from "./persos";

const SPAN = 300; // carte visible sur le plus petit côté de l'écran (unités) : même surface en portrait et en paysage
type Obj = CarteObject;
/** arbre en deux images : tronc (dessiné à sa profondeur) et feuillage (transparent quand un joueur passe dessous) */
type Tree = Obj & { trunkAsset: string; foliageAsset: string; crownBottom: number };
const isTree = (o: Obj): o is Tree => "foliageAsset" in o;
/** opacité du feuillage au-dessus d'un joueur */
const FADED = 0.3;

function load(src: string) {
  const im = new Image();
  im.decoding = "async";
  im.src = src;
  return im;
}
const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;

type Seg = [number, number, number, number];
/** Segments des murs (bords des rectangles), pour le polygone de visibilité. */
const edges = (walls: readonly (readonly number[])[]): Seg[] =>
  walls.flatMap(([x, y, w, h]) => [
    [x, y, x + w, y],
    [x + w, y, x + w, y + h],
    [x + w, y + h, x, y + h],
    [x, y + h, x, y],
  ]);

/** Polygone de ce que l'on voit depuis (px, py) à l'intérieur : rayons vers les coins des murs. */
function sight(SEGS: Seg[], px: number, py: number, box: [number, number, number, number]) {
  const [bx, by, bw, bh] = box;
  const segs = [
    ...SEGS.filter(([x0, y0, x1, y1]) => Math.max(x0, x1) >= bx && Math.min(x0, x1) <= bx + bw && Math.max(y0, y1) >= by && Math.min(y0, y1) <= by + bh),
    [bx, by, bx + bw, by],
    [bx + bw, by, bx + bw, by + bh],
    [bx + bw, by + bh, bx, by + bh],
    [bx, by + bh, bx, by],
  ] as [number, number, number, number][];
  const angles: number[] = [];
  for (const [x0, y0, x1, y1] of segs)
    for (const [x, y] of [
      [x0, y0],
      [x1, y1],
    ]) {
      const a = Math.atan2(y - py, x - px);
      angles.push(a - 1e-4, a, a + 1e-4);
    }
  angles.sort((a, b) => a - b);
  const pts: [number, number][] = [];
  for (const a of angles) {
    const dx = Math.cos(a),
      dy = Math.sin(a);
    let best = Infinity;
    for (const [x0, y0, x1, y1] of segs) {
      const sx = x1 - x0,
        sy = y1 - y0;
      const den = dx * sy - dy * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((x0 - px) * sy - (y0 - py) * sx) / den,
        u = ((x0 - px) * dy - (y0 - py) * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    }
    if (best < Infinity) pts.push([px + dx * best, py + dy * best]);
  }
  return pts;
}

export const mfrRenderer = (canvas: HTMLCanvasElement) => layeredRenderer(MFR, MFR_MAP, "/tag-tag/mfr/")(canvas);
export const zoneRenderer = (canvas: HTMLCanvasElement) => layeredRenderer(ZONE, ZONE_MAP, "/tag-tag/zone/")(canvas);

const layeredRenderer = (CARTE: Carte, M: BuildingsMap, BASE: string) => (canvas: HTMLCanvasElement) => {
  const S = CARTE.size;
  const HERO = CARTE.player; // hauteur d'un personnage (unités)
  const segsOf = new Map(M.zones.map((z) => [z.id, edges(M.wallsOf(z.id))]));
  const c = canvas.getContext("2d")!;
  const layers = { sol: load(BASE + "sol.webp"), toits: load(BASE + "toits.webp"), plancher: load(BASE + "plancher.webp"), murs: load(BASE + "murs.webp") };
  const mini = { out: load(BASE + "mini-ext.webp"), in: load(BASE + "mini-int.webp") };
  const assets = new Map<string, HTMLImageElement>();
  for (const o of CARTE.objects as Obj[])
    for (const a of isTree(o) ? [o.trunkAsset, o.foliageAsset] : [o.asset]) if (!assets.has(a)) assets.set(a, load(BASE + a + ".webp"));
  const fade = new Map<Obj, number>(); // opacité affichée du feuillage, qui varie en douceur
  const draw = runners();
  const pos = new Map<number, { x: number; y: number; j: number; seen: number }>();
  let zone = "",
    flash = 0;

  /** `watch` : écran de classe du formateur, le joueur suivi porte son prénom (pas « TOI ») */
  return (r: View, id: number, time: number, now: number, en: boolean, watch = false) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    c.imageSmoothingQuality = "high";
    const names = new Map(r.players.map((p) => [p.n, p.name]));
    const dressOf = new Map(r.players.map((p) => [p.n, p]));
    const NONE = { g: 0, c: 0 };
    // positions lissées ; un joueur qui vient de franchir un passage (ou qui réapparaît) n'est pas lissé
    const ps = r.seen.map((s) => {
      let q = pos.get(s.n);
      if (!q || q.j !== s.j || time - q.seen > 300) q = { x: s.x, y: s.y, j: s.j, seen: time };
      const speed = Math.hypot(s.x - q.x, s.y - q.y);
      const dx = s.x - q.x,
        dy = s.y - q.y;
      q.x += dx * 0.42;
      q.y += dy * 0.42;
      q.seen = time;
      pos.set(s.n, q);
      return { n: s.n, z: s.z, x: q.x, y: q.y, dx, dy, speed, name: names.get(s.n) ?? "" };
    });
    // joueurs qui ne sont plus visibles : on oublie leur ancienne position
    for (const n of [...pos.keys()]) if (!r.seen.some((s) => s.n === n)) pos.delete(n);
    const me = ps.find((p) => p.n === id);
    if (!me) return;
    const inside = me.z !== M.outside;
    if (me.z !== zone) {
      if (zone) flash = time + 1400;
      zone = me.z;
    }

    const k = Math.min(w, h) / SPAN,
      vw = w / k,
      vh = h / k;
    const cx = S > vw ? Math.max(Math.min(me.x, S - vw / 2), vw / 2) : S / 2,
      cy = S > vh ? Math.max(Math.min(me.y - HERO / 2, S - vh / 2), vh / 2) : S / 2;
    const box: [number, number, number, number] = [cx - vw / 2, cy - vh / 2, vw, vh];
    c.fillStyle = inside ? "#0d1a29" : "#2f5131";
    c.fillRect(0, 0, w, h);
    c.save();
    c.scale(k, k);
    c.translate(-box[0], -box[1]);
    const layer = (im: HTMLImageElement) => ready(im) && c.drawImage(im, 0, 0, S, S);
    if (inside) {
      layer(layers.plancher);
      layer(layers.murs);
    } else {
      layer(layers.sol);
      layer(layers.toits);
    }

    // objets et joueurs triés par profondeur
    const near = (o: Obj) => M.objectZone(o) === me.z && o.x + o.w / 2 > box[0] && o.x - o.w / 2 < box[0] + vw && o.y > box[1] && o.y - o.h < box[1] + vh + o.h;
    type Item = { y: number; obj?: Obj; p?: (typeof ps)[number] };
    const items: Item[] = [...(CARTE.objects as Obj[]).filter(near).map((o) => ({ y: o.base, obj: o })), ...ps.map((p) => ({ y: p.y, p }))].sort((a, b) => a.y - b.y);
    // la silhouette fait la hauteur d'un personnage (HERO), pieds sur la position
    const sprite = (p: (typeof ps)[number]) => {
      if (!draw(c, p.n, dressOf.get(p.n) ?? NONE, p.n === r.cat, p.x, p.y, HERO / BODY, p.dx, p.dy, p.speed > 0.3, time)) {
        c.fillStyle = "#20344a";
        c.beginPath();
        c.arc(p.x, p.y - HERO / 2, HERO / 3, 0, Math.PI * 2);
        c.fill();
      }
    };
    const rect = (p: { x: number; y: number }) => [p.x - HERO / 2, p.y - HERO, HERO, HERO] as const;
    const covered = new Set<number>();
    for (const it of items) {
      if (it.obj) {
        const o = it.obj;
        c.fillStyle = "#192e3938";
        c.beginPath();
        c.ellipse(o.x + 2, o.base - 3, o.footW * 0.55, o.footH * 0.38, 0, 0, Math.PI * 2);
        c.fill();
        if (isTree(o)) {
          // tronc à sa place, puis feuillage : à demi effacé si un joueur est dessous ou derrière
          const trunk = assets.get(o.trunkAsset)!,
            leaves = assets.get(o.foliageAsset)!;
          if (ready(trunk)) c.drawImage(trunk, o.x - o.w / 2, o.y - o.h, o.w, o.h);
          const crown = o.base - o.crownBottom;
          const under = ps.some((p) => {
            const [x, y, rw, rh] = rect(p);
            return x < o.x + o.w / 2 && x + rw > o.x - o.w / 2 && y < crown && y + rh > o.y - o.h && p.y < o.base + HERO * 0.4;
          });
          const a = (fade.get(o) ?? 1) + ((under ? FADED : 1) - (fade.get(o) ?? 1)) * 0.25;
          fade.set(o, a);
          if (ready(leaves)) {
            c.globalAlpha = a;
            c.drawImage(leaves, o.x - o.w / 2, o.y - o.h, o.w, o.h);
            c.globalAlpha = 1;
          }
          continue;
        }
        const im = assets.get(o.asset)!;
        if (ready(im)) c.drawImage(im, o.x - o.w / 2, o.y - o.h, o.w, o.h);
        // ce décor passe devant un joueur déjà dessiné ?
        for (const p of ps)
          if (p.y < o.base) {
            const [x, y, rw, rh] = rect(p);
            if (x < o.x + o.w / 2 && x + rw > o.x - o.w / 2 && y < o.y && y + rh > o.y - o.h) covered.add(p.n);
          }
      } else if (it.p) {
        const p = it.p,
          cat = p.n === r.cat;
        c.fillStyle = "#152a4266";
        c.beginPath();
        c.ellipse(p.x, p.y - 1, 11, 4, 0, 0, Math.PI * 2);
        c.fill();
        if (cat || p.n === id) {
          c.strokeStyle = cat ? "#ef413c" : "#1d7fe6";
          c.lineWidth = 2.5;
          c.beginPath();
          c.ellipse(p.x, p.y - 1, 13, 5, 0, 0, Math.PI * 2);
          c.stroke();
        }
        sprite(p);
      }
    }
    // joueur caché derrière un décor : soi-même en transparence (on se voit toujours) ;
    // les autres gardent le haut (20 %) de la silhouette visible (cachettes), une seule fois
    for (const p of ps)
      if (covered.has(p.n) && p.n === id) {
        c.globalAlpha = 0.55;
        sprite(p);
        c.globalAlpha = 1;
      } else if (covered.has(p.n)) {
        const [x, y, rw] = rect(p);
        c.save();
        c.beginPath();
        c.rect(x - 4, y - 4, rw + 8, HERO * 0.2 + 4);
        c.clip();
        sprite(p);
        c.restore();
      }

    // intérieur : ce qui est hors de vue est assombri (pas un disque : les cloisons coupent la vue)
    if (inside) {
      const poly = sight(segsOf.get(me.z) ?? [], me.x, me.y, box);
      c.beginPath();
      c.rect(box[0] - 2, box[1] - 2, vw + 4, vh + 4);
      if (poly.length > 2) {
        c.moveTo(poly[0][0], poly[0][1]);
        for (const [x, y] of poly.slice(1)) c.lineTo(x, y);
        c.closePath();
      }
      c.fillStyle = "rgba(6, 14, 26, 0.62)";
      c.fill("evenodd");
    }

    // noms : seulement pour les joueurs entièrement visibles (un nom trahirait une cachette)
    c.font = "900 7px system-ui";
    c.textAlign = "center";
    for (const p of ps) {
      if (covered.has(p.n) && p.n !== id) continue;
      const cat = p.n === r.cat,
        self = p.n === id;
      const label = (cat ? (en ? "IT · " : "CHAT · ") : "") + (self && !watch ? (en ? "YOU" : "TOI") : p.name.split(" ")[0].slice(0, 11));
      const lw = c.measureText(label).width + 8,
        ly = p.y - HERO - 10;
      c.fillStyle = cat ? "#ef413c" : self ? "#1365bc" : "#20344a";
      c.beginPath();
      c.roundRect(p.x - lw / 2, ly - 6, lw, 11, 5);
      c.fill();
      c.fillStyle = "white";
      c.fillText(label, p.x, ly + 2.5);
      if (cat && r.lock > now) {
        c.strokeStyle = "#fff";
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(p.x, p.y - HERO / 2, HERO * 0.55, 0, (Math.PI * 2 * (r.lock - now)) / 1450);
        c.stroke();
      }
    }
    c.restore();

    // niveau atteint (bref)
    if (time < flash) {
      const z = M.zones.find((x) => x.id === me.z);
      const text = (en ? z?.name.en : z?.name.fr) ?? "";
      c.globalAlpha = Math.min(1, (flash - time) / 400);
      c.font = "900 18px system-ui";
      c.textAlign = "center";
      const tw = c.measureText(text).width + 30;
      c.fillStyle = "#112940f0";
      c.beginPath();
      c.roundRect(w / 2 - tw / 2, h * 0.2, tw, 34, 17);
      c.fill();
      c.fillStyle = "#ffe698";
      c.fillText(text, w / 2, h * 0.2 + 23);
      c.globalAlpha = 1;
    }

    // mini-carte : plan du niveau actif, sa propre position et les portes
    const size = Math.min(w, h) * 0.31,
      z = size / S,
      mx = w - size - 18,
      my = h - size - 30;
    c.save();
    c.translate(mx, my);
    c.globalAlpha = 0.5; // mini-carte à demi transparente : on voit le jeu dessous
    c.fillStyle = "#16333ee6";
    c.beginPath();
    c.roundRect(-6, -6, size + 12, size + 12, 12);
    c.fill();
    const plan = inside ? mini.in : mini.out;
    if (ready(plan)) c.drawImage(plan, 0, 0, size, size);
    for (const g of M.portals) {
      c.fillStyle = "#74ffe6";
      c.beginPath();
      c.arc(g.a.x * z, g.a.y * z, 3, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = "white";
    c.lineWidth = 1;
    c.strokeRect(box[0] * z, box[1] * z, vw * z, vh * z);
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(me.x * z, me.y * z, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = me.n === r.cat ? "#f33732" : "#1266ff";
    c.beginPath();
    c.arc(me.x * z, me.y * z, 4, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    // lieu actuel, au-dessus de la mini-carte
    const place = M.placeAt(me.z, me.x, me.y) ?? M.zones[0].name[en ? "en" : "fr"];
    c.font = "900 13px system-ui";
    c.textAlign = "left";
    const pw = c.measureText(place).width + 18;
    c.fillStyle = "#112940e6";
    c.beginPath();
    c.roundRect(-6, -40, pw, 26, 13);
    c.fill();
    c.fillStyle = "#fff8df";
    c.fillText(place, 3, -22);
    c.restore();
  };
}

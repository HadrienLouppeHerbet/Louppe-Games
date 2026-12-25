/**
 * Autour du feu : où poser les joueurs dans un cadre de W × H pixels, le feu au milieu.
 * Des rangées, celles à hauteur du feu restant libres au centre ; on garde la plus grande taille où tout le monde tient.
 */
export type Seat = { x: number; y: number; /** taille du perso */ b: number; /** largeur réservée */ w: number };
/** `compact` : foule sur petit écran, seulement les têtes, votes et rôle en pastille. */
export type Ring = { seats: Seat[]; h: number; compact: boolean };
/** Grand écran : panneaux posés dans les coins du bas (largeur et hauteur à laisser libres). */
export type Corners = { w: number; h: number };

export const sizes = (big: boolean, compact = false) => (compact ? { label: big ? 34 : 24, votes: 0, name: big ? 96 : 74, max: 150, hole: { w: 118, h: 90 } } : big ? { label: 34, votes: 42, name: 104, max: 260, hole: { w: 270, h: 150 } } : { label: 24, votes: 27, name: 78, max: 185, hole: { w: 118, h: 90 } });

/** en dessous de COMPACT pixels, on ne montre que les têtes ; jamais plus petit que SMALLEST */
const COMPACT = 58, SMALLEST = 42;

function rows(n: number, W: number, H: number, u: number, big: boolean, compact: boolean, corners: Corners) {
  const { label, votes, name, hole } = sizes(big, compact);
  const b = u - label - votes, w = Math.max(b * 0.95, name), R = Math.floor(H / u);
  if (b < SMALLEST || !R) return null;
  const step = H / R;
  const list = Array.from({ length: R }, (_, i) => {
    const y = (i + 0.5) * step, free = W - 8 - (y + u / 2 > H - corners.h ? 2 * corners.w : 0);
    const mid = Math.abs(y - H / 2) < (hole.h + b) / 2;
    return { y, free, mid, k: 0, cap: Math.max(0, mid ? 2 * Math.floor((free - hole.w) / 2 / w) : Math.floor(free / w)) };
  });
  for (let left = n; left > 0; ) {
    let best = null, inc = 1, score = Infinity;
    for (const r of [...list].reverse()) {
      const add = r.mid && left > 1 ? 2 : 1, s = (r.k + add) / (r.mid ? 1.9 : 1.5) + (r.mid && add === 1 ? 99 : 0); // un seul côté du feu : en dernier recours
      if (r.k + add <= r.cap && s < score - 1e-9) { best = r; inc = add; score = s; }
    }
    if (!best) return null;
    best.k += inc;
    left -= inc;
  }
  return { list, b, w };
}

type Plan = NonNullable<ReturnType<typeof rows>>;

function place({ list, b, w }: Plan, W: number, h: number, big: boolean, compact: boolean, bend: number): Seat[] {
  const { hole } = sizes(big, compact), cx = W / 2, seats: Seat[] = [];
  const gap = (r: { free: number; k: number }) => Math.min(r.free / r.k, w * (big ? 1.8 : 1.45));
  const widest = Math.max(0, ...list.filter((r) => !r.mid && r.k).map((r) => (gap(r) * (r.k - 1)) / 2));
  list.forEach((r, i) => {
    if (!r.mid) {
      // première et dernière rangées un peu courbées, pour faire cercle
      const curve = i === 0 ? bend : i === list.length - 1 ? -bend : 0;
      for (let j = 0; j < r.k; j++) {
        const x = cx + (j - (r.k - 1) / 2) * gap(r);
        seats.push({ x, y: r.y + curve * ((x - cx) / cx) ** 2, b, w });
      }
      return;
    }
    for (const side of [-1, 1]) {
      const k = side < 0 ? Math.ceil(r.k / 2) : Math.floor(r.k / 2), inner = (hole.w + w) / 2, limit = (r.free - w) / 2;
      const outer = Math.min(limit, Math.max(inner + (k - 1) * w, widest + w * 0.6)), sp = k > 1 ? Math.min((outer - inner) / (k - 1), w * 1.8) : 0;
      for (let j = 0; j < k; j++) seats.push({ x: cx + side * (outer - j * sp), y: r.y, b, w });
    }
  });
  return seats;
}

export function ring(n: number, W: number, H: number, big = false, corners: Corners = { w: 0, h: 0 }): Ring {
  // trop petit pour tout le monde : on agrandit le cadre, la page défile
  for (let h = Math.max(H, 120); ; h = Math.ceil(h * 1.1)) {
    const fits = (compact: boolean) => {
      const plans: Plan[] = [];
      for (let u = sizes(big, compact).max; u >= 60; u -= 3) { const p = rows(n, W, h, u, big, compact, corners); if (p) plans.push(p); }
      return plans;
    };
    let plans = fits(false);
    const compact = !plans.length || plans[0].b < COMPACT;
    if (compact) plans = fits(true);
    if (!plans.length) continue;
    const { label, votes } = sizes(big, compact);
    // trois rangées ou plus font un vrai cercle : on les préfère si les persos n'y perdent pas trop
    const round = plans.find((p) => p.list.length > 2), plan = round && round.b >= plans[0].b * 0.65 ? round : plans[0];
    const u = plan.b + label + votes, cx = W / 2;
    const clash = (s: Seat[]) => s.some((a, i) => s.slice(i + 1).some((c) => Math.abs(a.x - c.x) < a.w - 0.5 && Math.abs(a.y - c.y) < u - 0.5));
    const seats = [big ? u * 0.35 : 0, big ? u * 0.15 : 0, 0].map((bend) => place(plan, W, h, big, compact, bend)).find((s, i) => i === 2 || !clash(s))!;
    // le premier devant, au milieu ; les autres à la suite, dans le sens des aiguilles d'une montre
    const angle = (s: Seat) => (Math.atan2(cx - s.x, s.y - h / 2) + 2 * Math.PI + 1e-6) % (2 * Math.PI);
    const front = seats.reduce((a, s) => (s.y - Math.abs(s.x - cx) / 4 > a.y - Math.abs(a.x - cx) / 4 + 1e-6 ? s : a));
    seats.sort((a, s) => angle(a) - angle(s));
    const at = seats.indexOf(front);
    return { seats: [...seats.slice(at), ...seats.slice(0, at)], h, compact };
  }
}

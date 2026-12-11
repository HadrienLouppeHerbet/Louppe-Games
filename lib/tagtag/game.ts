export const animals = [
  "renard",
  "lapin",
  "ours",
  "panda",
  "border-collie",
  "koala",
  "tigre",
  "mouton",
  "cochon",
  "loup",
  "vache",
  "lion",
  "raton-laveur",
  "chouette",
  "souris",
  "manchot",
];
export const W = 1560,
  H = 1740,
  R = 17;
export type Block = { x: number; y: number; w: number; h: number; k: string };
export const blocks: Block[] = [];
// Quartiers en miroir, place centrale et quatre chemins traversants
for (const sx of [1, -1])
  for (const sy of [1, -1]) {
    for (const [x, y, w, h, k] of [
      [120, 160, 165, 104, "barn"],
      [450, 175, 170, 54, "hedge"],
      [170, 420, 60, 165, "hedge"],
      [345, 346, 75, 70, "tree"],
      [565, 410, 85, 80, "tree"],
      [368, 582, 165, 110, "pond"],
      [80, 735, 160, 56, "hay"],
      [641, 681, 56, 108, "hay"],
    ] as const)
      blocks.push({ x: sx > 0 ? x : W - x - w, y: sy > 0 ? y : H - y - h, w, h, k });
  }
blocks.push({ x: 714, y: 804, w: 132, h: 132, k: "pond" });
export type Player = { n: number; name: string; x: number; y: number; pts: number; away: number };
export type Room = {
  code: string;
  cap: number;
  rounds: number;
  seconds: number;
  phase: "wait" | "ready" | "play" | "break" | "end";
  round: number;
  cat: number;
  until: number;
  lock: number;
  players: Player[];
  first: number;
};
export type Input = { x: number; y: number; at: number };
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b));
export function move(p: Player, dx: number, dy: number) {
  for (const axis of ["x", "y"] as const) {
    const delta = axis === "x" ? dx : dy;
    p[axis] = clamp(p[axis] + delta, R, (axis === "x" ? W : H) - R);
    for (const b of blocks)
      if (p.x > b.x - R && p.x < b.x + b.w + R && p.y > b.y - R && p.y < b.y + b.h + R)
        p[axis] = b[axis] + (delta > 0 ? -R : (axis === "x" ? b.w : b.h) + R);
  }
}
export function ready(r: Room, now: number) {
  r.round++;
  r.phase = "ready";
  r.until = now + 3000;
  r.lock = 0;
  const ps = r.players;
  r.cat = ps[(r.first + r.round - 1) % ps.length].n;
  ps.forEach((p, i) => {
    const a = (2 * Math.PI * i) / ps.length;
    p.x = W / 2 + 285 * Math.cos(a);
    p.y = H / 2 + 285 * Math.sin(a);
    for (
      let j = 0;
      j < 20 &&
      blocks.some((b) => p.x > b.x - 25 && p.x < b.x + b.w + 25 && p.y > b.y - 25 && p.y < b.y + b.h + 25);
      j++
    )
      p.y += p.y < H / 2 ? 15 : -15;
  });
}
export function step(r: Room, inputs: Map<number, Input>, now: number, dt: number) {
  if (r.phase === "wait" || r.phase === "end") return;
  if (now >= r.until) {
    if (r.phase === "break") ready(r, now);
    else if (r.phase === "ready") {
      r.phase = "play";
      r.until = now + r.seconds * 1000;
    } else {
      for (const p of r.players) if (p.n !== r.cat && !p.away) p.pts++;
      r.phase = r.round === r.rounds ? "end" : "break";
      r.until = now + 4000;
    }
    return;
  }
  if (r.phase !== "play") return;
  const cat = r.players.find((p) => p.n === r.cat)!;
  for (const p of r.players) {
    const v = inputs.get(p.n);
    if (!v || p.away || now - v.at > 400) continue;
    const d = (dt * (p === cat ? (now < r.lock ? 85 : 264) : 240)) / Math.max(1, Math.hypot(v.x, v.y));
    move(p, d * v.x, d * v.y);
  }
  if (now < r.lock || cat.away) return;
  let nearest = 46,
    target = cat;
  for (const p of r.players)
    if (p !== cat && !p.away) {
      const d = Math.hypot(p.x - cat.x, p.y - cat.y);
      if (d < nearest) {
        nearest = d;
        target = p;
      }
    }
  if (target !== cat) {
    r.cat = target.n;
    r.lock = now + 1450;
  }
}

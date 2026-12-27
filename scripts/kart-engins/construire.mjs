// node scripts/kart-engins/construire.mjs : range les pièces, calcule l'ombre des recoins, écrit components/kart/sculpted.ts
import { writeFileSync } from "node:fs";
import { ENGINS } from "./engins.mjs";
/** couleurs du joueur, matières opaques, puis matières transparentes */
const ROLES = ["paint", "trim", "cap", "fur", "muzzle", "dark", "rubber", "lug", "chrome", "steel", "iron", "carbon", "hub", "lamp", "red", "orange", "gold", "yellow", "bus", "ruler", "timber", "cream", "white", "blue", "green", "teal", "purple", "eraser", "pink", "canvas", "seat", "leather", "skin", "hair", "jean", "ink", "grey", "tan", "brown", "glass", "clearBlue", "clearGreen", "clearOrange"], CLEAR = ROLES.indexOf("glass");
/** dessins posés sur les engins : largeur et hauteur dans l'image commune (dessinés par components/kart/decals.ts) */
const SIZES = { cm: [1000, 96], cmBlanc: [780, 156], degres: [560, 280], mfrBlanc: [248, 96], mfrVert: [248, 96], mfrHb: [328, 100], scolaire: [450, 80], transport: [440, 83], elevage: [506, 100], enfants: [210, 190], patte: [110, 110], graphique: [203, 140], cahier: [150, 195] };
const W = 1024, MARKS = {}, rows = []; for (const [key, [w, h]] of Object.entries(SIZES).sort((a, b) => b[1][1] - a[1][1])) { let r = rows.find((q) => q.x + w <= W && h <= q.h); if (!r) { const l = rows.at(-1); rows.push((r = { x: 0, y: l ? l.y + l.h + 4 : 0, h })); if (r.y + h > W) throw new Error("trop de dessins"); } MARKS[key] = [r.x, r.y, w, h]; r.x += w + 4; }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** ombre des recoins : rayons tirés autour de chaque point, dans une grille */
function occlusion(tris, verts, floor) {
  const C = 0.16, grid = new Map(), key = (a, b, c) => (a + 60) * 16384 + (b + 60) * 128 + c + 60; // cellules de 16 cm
  tris.forEach((t, i) => { const lo = [0, 1, 2].map((k) => Math.floor(Math.min(...t.p.map((q) => q[k])) / C)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(...t.p.map((q) => q[k])) / C)); for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = key(a, b, c), g = grid.get(k); if (g) g.push(i); else grid.set(k, [i]); } });
  const REACH = 0.7, dirs = Array.from({ length: 40 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const hit = (o, d) => { let seen = -1; for (let s = 0; s < REACH; s += C * 0.5) { const k = key(Math.floor((o[0] + d[0] * s) / C), Math.floor((o[1] + d[1] * s) / C), Math.floor((o[2] + d[2] * s) / C)); if (seen === k) continue; seen = k; for (const i of grid.get(k) ?? []) { const [A, B, Q] = tris[i].p, e1 = sub(B, A), e2 = sub(Q, A), h = cross(d, e2), a = dot(e1, h); if (Math.abs(a) < 1e-9) continue; const f = 1 / a, u = sub(o, A), U = f * dot(u, h); if (U < 0 || U > 1) continue; const q = cross(u, e1), V = f * dot(d, q); if (V < 0 || U + V > 1) continue; const t = f * dot(e2, q); if (t > 0.004 && t < REACH) return t; } } return 0; };
  return verts.map(({ p, n }) => { const o = [0, 1, 2].map((k) => p[k] + n[k] * 0.015); let s = 0, w = 0; for (const d of dirs) { const c = dot(d, n); if (c < 0.08) continue; w += c; let t = hit(o, d); if (floor && d[1] < -0.05) { const g = o[1] / -d[1]; if (g < REACH && (!t || g < t)) t = Math.max(g, 0.01); } if (t) s += c * (1 - (t / REACH) ** 2 * 0.8); } return Math.max(0.16, 1 - (s / w) * 0.88); });
}
const out = {}; let sum = 0;
for (const [name, build] of Object.entries(ENGINS)) {
  const kit = build(), tris = [];
  for (const { geo, role, fine } of kit.parts) {
    const id = ROLES.indexOf(role); if (id < 0) throw new Error("rôle inconnu : " + role);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position.array, N = g.attributes.normal.array, part = []; let volume = 0; const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < P.length; i += 9) { const p = [0, 3, 6].map((k) => [P[i + k], P[i + k + 1], P[i + k + 2]]), n = [0, 3, 6].map((k) => [N[i + k], N[i + k + 1], N[i + k + 2]]), c = cross(sub(p[1], p[0]), sub(p[2], p[0])); if (Math.hypot(...c) < 1e-7) continue; volume += dot(p[0], cross(p[1], p[2])); for (const q of p) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
      // facette et normales doivent regarder du même côté
      if (dot(c, n[0]) + dot(c, n[1]) + dot(c, n[2]) < 0) { [p[1], p[2]] = [p[2], p[1]]; [n[1], n[2]] = [n[2], n[1]]; } part.push({ p, n, role: id }); }
    const diag = Math.hypot(...sub(hi, lo)); for (const t of part) t.big = !fine && diag > 0.42; tris.push(...part);
  }
  tris.sort((a, b) => b.big - a.big); const far = tris.filter((t) => t.big && t.role < CLEAR).length * 3, verts = [], index = new Map(), groups = [[], []];
  for (const t of tris) t.p.forEach((p, i) => { const l = Math.hypot(...t.n[i]) || 1, n = t.n[i].map((v) => v / l), k = [t.role, ...p.map((v) => Math.round(v * 3000)), ...n.map((v) => Math.round(v * 24))].join(); let at = index.get(k); if (at === undefined) { at = verts.length; index.set(k, at); verts.push({ p, n, role: t.role }); } groups[t.role < CLEAR ? 0 : 1].push(at); });
  const V = verts.length, ao = occlusion(tris.filter((t) => t.role < CLEAR), verts, !/roue|chien|queue/.test(name)), span = Math.max(...verts.flatMap((v) => v.p.map(Math.abs))) * 1.0001; if (V > 65535) throw new Error(name + " trop lourd");
  const buf = Buffer.alloc(V * 11 + (V % 2) + (groups[0].length + groups[1].length) * 2); let o = 0; for (const v of verts) for (const c of v.p) { buf.writeInt16LE(Math.round((c / span) * 32767), o); o += 2; } for (const v of verts) for (const c of v.n) buf.writeInt8(Math.round(c * 127), o++); for (const v of verts) buf.writeUInt8(v.role, o++); for (const a of ao) buf.writeUInt8(Math.round(a * 255), o++);
  o += o % 2; for (const g of groups) for (const i of g) { buf.writeUInt16LE(i, o); o += 2; }
  for (const [key] of kit.marks) if (key !== "ecran" && !MARKS[key]) throw new Error("dessin inconnu : " + key);
  out[name] = { v: V, solid: groups[0].length, glass: groups[1].length, far, span: +span.toFixed(5), data: buf.toString("base64"), ...(kit.marks.length ? { marks: kit.marks.map(([key, ...a]) => [key, ...a.map((v) => +v.toFixed(3))]) } : {}) }; sum += buf.length; console.log(name.padEnd(10), V, "points", tris.length, "triangles, de loin", far / 3, (buf.length / 1024).toFixed(0) + " ko");
}
console.log("en tout", (sum / 1024).toFixed(0) + " ko");
writeFileSync(new URL("../../components/kart/sculpted.ts", import.meta.url), `/**\n * Course des engins : les modèles 3D (formes : scripts/kart-engins). Fichier fabriqué, ne pas modifier à la main.\n * Par modèle : positions (16 bits), normales (8 bits), rôle de couleur, ombre des recoins, puis triangles opaques et transparents.\n */\nexport const ROLES = ${JSON.stringify(ROLES)} as const;\n/** place de chaque dessin dans l'image commune : x, y, largeur, hauteur */\nexport const MARKS: Record<string, [number, number, number, number]> = ${JSON.stringify(MARKS)};\n/** \`marks\` : dessins posés dessus (nom, part utilisée en largeur, quatre coins) */\nexport type Sculpt = { v: number; solid: number; glass: number; /** premiers points des triangles : grandes pièces, assez pour un engin lointain */ far: number; span: number; data: string; marks?: (string | number)[][] };\nexport const SCULPTED: Record<string, Sculpt> = ${JSON.stringify(out)};\n`);

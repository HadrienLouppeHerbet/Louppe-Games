// Les huit engins, sur le thème de l'école et des chiens, la roue, le chien d'attelage et la queue du kart toutou.
// Rôles « paint » (carrosserie), « trim » et « cap » : couleurs du joueur. Les autres sont dans components/kart/vehicles.ts.
import * as THREE from "three";
import { ball, cone, drum, fender, HALF, hex, Kit, lathe, loft, pipe, protractor, rbox, rough, side, square, TAU, torus } from "./formes.mjs";

const bumper = (k, z, w, a, b, y0, y1, e = 4) => k.add(loft([[-w, a, y0, y1, e], [0, b, y0, y1, e], [w, a, y0, y1, e]], { cap: 0.05, n: 12, per: 2 }).rotateY(HALF), "carbon", 0, 0, z);
const axle = (k, y, z, l = 1.3, r = 0.06) => k.add(drum(r, l).rotateZ(HALF), "steel", 0, y, z);

function geometrie() {
  const k = new Kit(); axle(k, 0.44, -0.86); axle(k, 0.36, 0.98);
  for (const s of [1, -1]) k.ruler(2.5, 0.24, s * 0.46, 0.44, 0.05, { edge: true });
  k.add(rbox(0.9, 0.05, 2.3, 0.02), "carbon", 0, 0.34, 0.05); bumper(k, 1.44, 0.72, 0.2, 0.34, 0.2, 0.32, 3); k.two(rbox(0.26, 0.2, 0.9, 0.07), "carbon", 0.66, 0.36, 0);
  // nez : rapporteur ; aileron : une règle sur deux équerres
  k.at(0, 0.52, 0.86, HALF + 0.16, 0, 0, () => { k.add(protractor(0.74, 0.07), "clearBlue"); k.mark("degres", 1.48, 0.74, 0, 0.37, -0.042, 0, Math.PI, 0, [1, 0]); });
  for (const s of [1, -1]) k.add(square(0.86, 0.96, 0.06), "clearGreen", s * 0.5, 0.52, -1.28);
  k.ruler(1.7, 0.34, 0, 1.5, -1.24, { ry: HALF, role: "paint", key: "cmBlanc", th: 0.05 }); k.mark("mfrBlanc", 0.5, 0.05, 0, 1.5, -1.415, 0, Math.PI);
  // siège gomme, volant rapporteur, pots crayons
  k.add(rbox(0.56, 0.18, 0.56, 0.06), "white", 0, 0.5, -0.42); k.add(rbox(0.56, 0.44, 0.2, 0.07), "eraser", 0, 0.76, -0.74, -0.14); k.add(rbox(0.56, 0.24, 0.2, 0.07), "blue", 0, 1.05, -0.782, -0.14);
  k.at(0, 0.98, 0.16, -0.75, 0, 0, () => { for (const r of [0, Math.PI]) k.add(protractor(0.21, 0.03), "clearOrange", 0, 0, 0, 0, 0, r); }); k.add(drum(0.028, 0.6), "steel", 0, 0.75, 0.34, 0.8);
  k.driver(0, 0.58, -0.4, { head: 1.08, k: 0.92, hands: [0.17, 1.01, 0.12] });
  [["yellow", 0.6], ["green", 0.74]].forEach(([c, x], i) => { for (const s of [1, -1]) k.pencil(1.15, 0.062, c, s * x, 0.62 + i * 0.07, -0.18, -0.1, Math.PI); });
  k.lamp(0.5, 0.33, 1.58, 0.075); k.two(ball(0.05, 1, 1, 0.5), "red", 0.5, 0.6, -1.33); return k;
}

function minibus() {
  const k = new Kit(); k.add(rbox(1.0, 0.2, 3.3, 0.05), "iron", 0, 0.42, 0);
  k.add(side([[-1.78, 0.4, 0.06], [-1.82, 1.2, 0.05], [1.3, 1.2, 0.04], [1.72, 1.0, 0.16], [1.86, 0.74, 0.12], [1.84, 0.4, 0.08], { arch: [1.18, 0.42, 0.5] }, { arch: [-1.08, 0.42, 0.5] }].reverse(), 1.6, 0.09), "bus");
  k.add(side([[-1.8, 1.16, 0.04], [-1.74, 1.98, 0.14], [0.7, 1.98, 0.3], [1.44, 1.14, 0.05]].reverse(), 1.54, 0.08, 0.07, 1.2), "glass");
  k.add(loft([[-1.68, 1.36, 1.9, 2.02, 5, 0.93], [-0.4, 1.4, 1.92, 2.08, 5, 0.92], [0.62, 1.34, 1.9, 2.02, 5, 0.92]], { cap: 0.07 }), "paint");
  const hw = (y) => 0.77 * (1 - 0.07 * Math.max(0, y - 1.2)) - 0.015, post = (a, r, m) => k.rails(a.map(([z, y]) => [hw(y), y, z]), r, m);
  post([[1.42, 1.16], [1.04, 1.58], [0.66, 1.94]], 0.042, "dark"); for (const z of [0.42, -0.34, -1.08]) post([[z, 1.18], [z, 1.94]], 0.034, "dark"); post([[-1.74, 1.18], [-1.73, 1.55], [-1.67, 1.94]], 0.075, "bus"); post([[1.4, 1.19], [-1.76, 1.19]], 0.024, "dark");
  for (const s of [1, -1]) { k.add(rbox(0.03, 0.3, 1.5, 0.005), "paint", s * 0.795, 0.86, 0.02); k.mark("mfrBlanc", 0.66, 0.26, s * 0.815, 0.86, 0.36, 0, s * HALF); k.mark("transport", 0.74, 0.14, s * 0.815, 0.86, -0.36, 0, s * HALF); k.add(rbox(0.03, 0.04, 0.17), "dark", s * 0.81, 1.08, 0.5); k.add(rbox(0.024, 0.03, 1.2), "dark", s * 0.804, 1.1, -0.9); }
  k.two(rbox(0.09, 0.1, 1.2, 0.03), "carbon", 0.79, 0.4, 0.05); for (const z of [1.18, -1.08]) k.two(fender(0.52, 0.1, -3, 183, 0.06, 0.01), "carbon", 0.78, 0.42, z);
  // afficheur, calandre, pare-chocs
  k.add(rbox(0.98, 0.2, 0.12, 0.04), "dark", 0, 2.1, 0.56); k.mark("scolaire", 0.9, 0.16, 0, 2.1, 0.626); k.mark("scolaire", 0.9, 0.16, 0, 2.1, 0.494, 0, Math.PI); k.add(rbox(0.96, 0.15, 0.06, 0.03), "dark", 0, 0.84, 1.85); k.add(rbox(0.9, 0.024, 0.03), "chrome", 0, 0.84, 1.885); k.lamp(0.6, 0.88, 1.83, 0.115); bumper(k, 1.8, 0.78, 0.2, 0.28, 0.36, 0.64); bumper(k, -1.8, 0.78, 0.16, 0.2, 0.36, 0.58);
  k.rails([[0.72, 1.34, 1.24], [0.92, 1.4, 1.32]], 0.022, "dark"); k.two(rbox(0.1, 0.24, 0.07, 0.035), "dark", 0.96, 1.42, 1.33); k.rails([[0.56, 2.04, 0.3], [0.56, 2.12, 0.1], [0.56, 2.12, -1.3], [0.56, 2.04, -1.5]], 0.024, "dark"); k.two(rbox(0.1, 0.4, 0.06, 0.03), "red", 0.7, 0.98, -1.81);
  k.add(rbox(0.52, 0.44, 0.03, 0.03), "yellow", 0, 0.9, -1.835); k.mark("enfants", 0.42, 0.38, 0, 0.9, -1.856, 0, Math.PI); k.add(rbox(0.92, 0.1, 0.03), "paint", 0, 0.65, -1.825); 
  k.add(rbox(0.42, 0.7, 0.14, 0.05), "seat", 0, 1.2, 0.3); k.volant(0, 1.36, 0.88, 0.17, -0.6); k.driver(0, 1.02, 0.48, { head: 0.92, k: 0.84, hands: [0.15, 1.38, 0.84], legs: false });
  [[-0.36, -0.36, "blue"], [0.36, -0.36, "green"], [-0.36, -1.08, "orange"], [0.36, -1.08, "purple"]].forEach(([x, z, c]) => rough(0.6, () => k.driver(x, 0.96, z, { shirt: c, cap: null, head: 0.95, k: 0.8, legs: false, plain: true }))); return k;
}

function crayon() {
  const k = new Kit(); axle(k, 0.52, -0.98, 1.4, 0.07); axle(k, 0.34, 1.02, 1.2, 0.055); k.rails([[0.2, 0.55, 1.05], [0.4, 0.42, 1.02]], 0.04, "steel");
  // corps : un grand crayon ; pointe devant, gomme derrière
  k.at(0, 0.76, 0.05, 0.05, 0, 0, () => { const r = 0.43; k.add(hex(r, r, 2), "paint", 0, 0, -0.05); k.add(cone(r * 0.27, r * 0.97, 0.72, 20), "timber", 0, 0, 1.31); k.add(cone(0.012, r * 0.275, 0.27, 12), "ink", 0, 0, 1.8); k.add(drum(r * 1.03, 0.42, 0.02).rotateX(HALF), "chrome", 0, 0, -1.24); for (const z of [-1.1, -1.38]) k.add(torus(r * 1.03, 0.025, 22), "steel", 0, 0, z); k.add(drum(r * 0.97, 0.4, 0.12).rotateX(HALF), "pink", 0, 0, -1.62); for (const s of [1, -1]) k.mark("mfrHb", 0.82, 0.25, s * 0.376, 0, 0.42, 0, s * HALF); });
  // poste de pilotage, et taille-crayon en aileron
  k.add(loft([[-0.62, 0.5, 1.06, 1.24, 3], [-0.2, 0.56, 1.06, 1.22, 3], [0.2, 0.5, 1.06, 1.2, 3]], { cap: 0.06, n: 14, per: 2 }), "dark"); k.add(rbox(0.46, 0.44, 0.12, 0.05), "trim", 0, 1.38, -0.62, -0.15);
  k.add(side([[0.28, 1.1, 0.03], [0.12, 1.42, 0.03], [0.09, 1.42, 0.01], [0.24, 1.1, 0.03]].reverse(), 0.54, 0.01), "glass"); k.volant(0, 1.42, 0.02, 0.15, -0.7); k.driver(0, 1.17, -0.4, { head: 1.05, k: 0.88, hands: [0.13, 1.44, -0.01], legs: false });
  k.rails([[0.26, 1.05, -1.1], [0.28, 1.4, -1.28], [0.28, 1.62, -1.34]], 0.03, "steel"); k.at(0, 1.72, -1.34, -0.1, 0, 0, () => { k.add(rbox(0.9, 0.26, 0.5, 0.05), "trim"); k.two(rbox(0.05, 0.42, 0.62, 0.02), "carbon", 0.49, 0, 0); k.add(rbox(0.62, 0.025, 0.3, 0.01), "chrome", 0, 0.142, 0); for (const x of [0.18, -0.18]) k.add(drum(0.05, 0.03, 0.01), "steel", x, 0.165, 0); k.add(drum(0.1, 0.03, 0.005).rotateX(HALF), "ink", 0, 0, -0.25); });
  k.add(rbox(1.5, 0.045, 0.34, 0.015), "carbon", 0, 0.2, 1.62); k.two(rbox(0.04, 0.2, 0.4, 0.015), "carbon", 0.75, 0.27, 1.62); k.rails([[0.2, 0.2, 1.6], [0.2, 0.5, 1.4]], 0.03, "carbon"); k.two(loft([[-0.75, 0.24, 0.42, 0.72, 3.5], [0, 0.34, 0.4, 0.8, 3.5], [0.45, 0.22, 0.44, 0.7, 3.5]], { cap: 0.08, n: 14, per: 3 }), "carbon", 0.48, 0, -0.3);
  k.rails([[0.36, 0.55, -0.2], [0.42, 0.5, -0.6], [0.46, 0.62, -1.7]], 0.05, "chrome"); k.lamp(0.6, 0.27, 1.8, 0.07); k.two(ball(0.05, 1, 1, 0.5), "red", 0.32, 1.72, -1.6); return k;
}

function cartable() {
  const k = new Kit(); k.add(rbox(1.1, 0.16, 2.1, 0.05), "iron", 0, 0.42, 0); axle(k, 0.42, 0.86); axle(k, 0.42, -0.82);
  // le sac : ouvert en haut, rabat et boucles devant
  k.add(rbox(1.3, 0.72, 2.1, 0.17), "paint", 0, 0.84, 0); k.add(rbox(1.04, 0.04, 0.98, 0.02), "ink", 0, 1.19, -0.14); k.add(rbox(1.2, 0.46, 0.2, 0.09), "paint", 0, 1.3, -0.72);
  k.add(loft([[0.34, 1.16, 1.14, 1.26, 4], [0.86, 1.2, 1.1, 1.26, 4], [1.08, 1.2, 0.98, 1.16, 4]], { cap: 0.05, per: 3 }), "canvas"); k.add(rbox(1.2, 0.46, 0.08, 0.035), "canvas", 0, 0.96, 1.08); k.two(rbox(0.13, 0.5, 0.05, 0.02), "trim", 0.34, 0.84, 1.12); k.two(rbox(0.21, 0.16, 0.05, 0.03), "dark", 0.34, 0.72, 1.145); k.two(rbox(0.09, 0.05, 0.03), "canvas", 0.34, 0.72, 1.175); k.add(rbox(0.42, 0.18, 0.03), "trim", 0, 0.98, 1.126); k.mark("mfrBlanc", 0.38, 0.15, 0, 0.98, 1.145);
  for (const s of [1, -1]) { k.add(rbox(0.09, 0.44, 0.9, 0.05), "canvas", s * 0.68, 0.78, 0); k.add(rbox(0.05, 0.13, 0.94, 0.03), "paint", s * 0.735, 0.97, 0); k.add(rbox(0.03, 0.09, 0.09), "dark", s * 0.765, 0.92, 0); k.add(pipe([[s * 0.645, 1.12, -0.95], [s * 0.66, 1.13, 0], [s * 0.645, 1.12, 0.95]], 0.018), "chrome"); k.add(rbox(0.026, 0.05, 0.86), "white", s * 0.724, 0.8, 0); }
  k.add(rbox(0.96, 0.44, 0.1, 0.05), "canvas", 0, 0.72, -1.07); k.add(rbox(1.0, 0.13, 0.06, 0.03), "trim", 0, 0.92, -1.11); k.mark("mfrBlanc", 0.44, 0.17, 0, 0.74, -1.126, 0, Math.PI); k.add(rbox(0.8, 0.05, 0.03), "white", 0, 0.58, -1.12);
  k.add(pipe([[-0.24, 1.5, -0.8], [-0.2, 1.72, -0.84], [0.2, 1.72, -0.84], [0.24, 1.5, -0.8]], 0.05), "canvas"); k.rails([[0.36, 1.4, -0.84], [0.44, 1.1, -1.18], [0.36, 0.6, -1.12]], 0.055, "trim");
  // ce qui dépasse
  const up = [-0.52, -0.38, 0.4]; ["blue", "green", "yellow"].forEach((c, i) => k.pencil(0.95, 0.055, c, up[i], 1.6 + (i % 2) * 0.1, -0.68, -HALF + 0.05, (i - 1) * 0.1)); k.ruler(1.05, 0.15, 0.55, 1.64, -0.7, { rx: -HALF + 0.06, u: [0, 0.52] });
  k.add(rbox(0.5, 0.42, 0.1, 0.05), "trim", 0, 1.36, -0.56, -0.1); k.volant(0, 1.5, 0.12, 0.17, -0.75); k.driver(0, 1.08, -0.3, { head: 1.08, k: 0.92, hands: [0.15, 1.52, 0.08], legs: false }); for (const z of [0.86, -0.82]) k.two(fender(0.5, 0.36, 12, 168, 0.05, 0.05), "canvas", 0.82, 0.42, z);
  k.lamp(0.46, 1.06, 1.15, 0.085); k.add(drum(0.1, 0.5, 0.04), "teal", -0.8, 1.12, -0.36); k.add(drum(0.06, 0.09, 0.02), "dark", -0.8, 1.4, -0.36); bumper(k, 1.2, 0.72, 0.18, 0.26, 0.32, 0.54); bumper(k, -1.14, 0.6, 0.12, 0.16, 0.34, 0.48); k.two(ball(0.06, 1, 1, 0.5), "red", 0.52, 1.0, -1.08); return k;
}

function bureau() {
  const k = new Kit(); axle(k, 0.44, -0.92, 1.3, 0.055); axle(k, 0.34, 1.0, 1.2, 0.055);
  k.rails([[0.42, 0.42, 1.12], [0.46, 0.44, 0.5], [0.46, 0.46, -0.5], [0.46, 0.5, -1.15]], 0.05, "iron"); k.rails([[0.46, 0.44, 1.02], [0.5, 0.75, 0.86], [0.5, 1.0, 0.78]], 0.045, "iron"); k.rails([[0.46, 0.45, 0.3], [0.5, 0.7, 0.36], [0.5, 1.0, 0.42]], 0.045, "iron"); for (const z of [1.08, 0.2, -1.1]) k.add(pipe([[-0.45, 0.44, z], [0.45, 0.44, z]], 0.045), "iron"); k.add(rbox(0.86, 0.04, 1.3, 0.02), "carbon", 0, 0.49, 0.2);
  // table : ordinateur, cahier, crayon
  k.at(0, 1.04, 0.62, -0.14, 0, 0, () => { k.add(rbox(1.24, 0.2, 0.84, 0.03), "paint"); k.add(rbox(1.34, 0.055, 0.92, 0.025), "white", 0, 0.125, 0); k.add(rbox(0.5, 0.03, 0.36, 0.015), "dark", 0.32, 0.17, 0.02, 0, -0.1); k.mark("graphique", 0.45, 0.31, 0.32, 0.19, 0.02, -HALF, 0, Math.PI - 0.1); k.pencil(0.55, 0.028, "eraser", -0.12, 0.18, 0.36, 0, HALF); k.add(rbox(0.36, 0.024, 0.46), "white", -0.4, 0.165, 0.02, 0, 0.12); k.mark("cahier", 0.33, 0.43, -0.4, 0.182, 0.02, -HALF, 0, Math.PI + 0.12); });
  k.volant(0, 1.33, 0.2, 0.18, -0.8); k.add(rbox(0.54, 0.07, 0.5, 0.035), "paint", 0, 0.92, -0.38); k.rails([[0.22, 0.46, -0.1], [0.22, 0.9, -0.18], [0.22, 0.9, -0.55], [0.22, 1.1, -0.66], [0.22, 1.42, -0.72]], 0.032, "iron"); k.add(rbox(0.54, 0.42, 0.06, 0.03), "paint", 0, 1.28, -0.68, -0.12); k.driver(0, 0.98, -0.36, { head: 1.06, k: 0.92, hands: [0.16, 1.36, 0.16] });
  // grand écran à l'arrière : le jeu y écrit le prénom, le tour et la place
  k.rails([[0.4, 0.5, -1.1], [0.44, 1.0, -1.15], [0.44, 1.5, -1.12]], 0.04, "iron"); k.at(0, 1.5, -1.12, 0.06, 0, 0, () => { k.add(rbox(1.56, 0.94, 0.07, 0.03), "paint"); k.add(rbox(1.48, 0.86, 0.09, 0.03), "dark", 0, 0, -0.005); k.mark("ecran", 1.42, 0.79, 0, 0, -0.054, 0, Math.PI); });
  k.add(rbox(1.2, 0.05, 0.12, 0.02), "carbon", 0, 1.0, -1.14); k.lamp(0.36, 0.6, 1.14, 0.085); bumper(k, 1.3, 0.5, 0.14, 0.22, 0.34, 0.5); k.two(ball(0.06, 1, 1, 0.5), "red", 0.6, 0.93, -1.16); return k;
}

/** le traîneau seul : les quatre chiens sont ajoutés par le jeu, qui les fait galoper */
function traineau() {
  const k = new Kit(), Z = -1.15, N = 18;
  for (const s of [1, -1]) {
    // patin : règle souple recourbée
    const c = new THREE.CatmullRomCurve3([[0.09, -1.15], [0.07, -0.6], [0.07, 0.35], [0.13, 0.72], [0.34, 0.94], [0.58, 0.96]].map(([y, z]) => new THREE.Vector3(0, y, z)), false, "catmullrom", 0.4), f = c.getSpacedPoints(N), w = 0.075, th = 0.022, ring = f.map((q, i) => { const a = f[Math.max(0, i - 1)], b = f[Math.min(N, i + 1)], l = Math.hypot(b.z - a.z, b.y - a.y), ny = (b.z - a.z) / l, nz = -(b.y - a.y) / l, X = s * 0.42; return [[-w, th], [w, th], [w, -th], [-w, -th]].map(([x, h]) => [X + x, q.y + ny * h, Z + q.z + nz * h]); }), p = [], face = (a, b, d, e) => p.push(...a, ...b, ...d, ...a, ...d, ...e);
    for (let i = 0; i < N; i++) { const A = ring[i], B = ring[i + 1]; for (let j = 0; j < 4; j++) face(A[j], B[j], B[(j + 1) % 4], A[(j + 1) % 4]); const lift = (v) => [v[0], v[1] + 0.003, v[2]]; k.quad("cm", [i / N, (i + 1) / N], [lift(A[0]), lift(B[0]), lift(B[1]), lift(A[1])]); }
    face(ring[0][3], ring[0][0], ring[0][1], ring[0][2]); face(ring[N][0], ring[N][3], ring[N][2], ring[N][1]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, "ruler");
    ["eraser", "blue", "green"].forEach((c, i) => k.pencil(0.52, 0.038, c, s * 0.41, 0.3, Z - 0.7 + i * 0.55, -HALF, 0, 0, false)); k.add(square(0.62, 0.95, 0.045), "clearGreen", s * 0.4, 0.44, Z - 0.78);
  }
  for (let i = 0; i < 5; i++) k.add(rbox(0.14, 0.04, 1.62, 0.015), i % 2 ? "hub" : "carbon", -0.32 + i * 0.16, 0.44, Z + 0.02); for (const z of [-0.6, 0.6]) k.add(rbox(0.9, 0.05, 0.08, 0.02), "carbon", 0, 0.4, Z + z); k.add(pipe([[-0.42, 0.58, Z + 0.95], [-0.25, 0.6, Z + 1.06], [0.25, 0.6, Z + 1.06], [0.42, 0.58, Z + 0.95]], 0.035), "hub"); k.ruler(1.02, 0.13, 0, 1.36, Z - 0.75, { ry: HALF, role: "paint", key: "cmBlanc" });
  // chargement : livres et cartable
  k.book(-0.05, 0.54, Z + 0.42, 0.62, 0.13, 0.46, "blue"); k.book(0, 0.67, Z + 0.42, 0.56, 0.12, 0.42, "eraser", 0.2); k.book(-0.02, 0.785, Z + 0.42, 0.5, 0.1, 0.38, "green", -0.12); k.add(rbox(0.7, 0.54, 0.38, 0.09), "paint", 0, 0.74, Z - 0.1); k.add(rbox(0.72, 0.26, 0.42, 0.09), "canvas", 0, 0.92, Z - 0.1); k.two(rbox(0.07, 0.1, 0.03), "trim", 0.18, 0.74, Z + 0.1); k.add(rbox(0.36, 0.2, 0.03), "trim", 0, 0.68, Z - 0.296); k.mark("mfrBlanc", 0.32, 0.13, 0, 0.68, Z - 0.316, 0, Math.PI);
  k.driver(0, 1.0, Z - 1.02, { head: 1.05, k: 0.98, stand: true, hands: [0.3, 1.4, Z - 0.76] }); k.two(rbox(0.16, 0.05, 0.4, 0.02), "carbon", 0.3, 0.17, Z - 0.98); k.add(rbox(0.8, 0.05, 0.3, 0.02), "carbon", 0, 0.21, Z - 1.0); return k;
}

function canin() {
  const k = new Kit(); k.add(rbox(1.0, 0.2, 3.5, 0.05), "iron", 0, 0.58, 0); for (const z of [1.3, -1.2]) axle(k, 0.54, z, 1.3, 0.09);
  // caisse d'une pièce, passages de roue découpés
  k.add(side([[-2.0, 0.66, 0.05], [-2.04, 1.26, 0.05], [-0.62, 1.28, 0.02], [0.62, 1.3, 0.1], [1.72, 1.2, 0.16], [1.98, 1.02, 0.1], [1.98, 0.66, 0.08], [1.9, 0.6, 0.02], { arch: [1.3, 0.6, 0.62] }, [0.6, 0.58, 0.02], [-0.5, 0.58, 0.02], { arch: [-1.2, 0.6, 0.62] }, [-1.92, 0.62, 0.02]].reverse(), 1.72, 0.07, 0.06, 0.95), "paint");
  k.add(loft([[0.66, 1.16, 1.2, 1.34, 3.4, 0.9], [1.2, 1.08, 1.18, 1.3, 3.2, 0.88], [1.66, 0.96, 1.12, 1.22, 3, 0.86]], { cap: 0.06, per: 3 }), "paint");
  for (const z of [1.3, -1.2]) k.two(fender(0.665, 0.16, -4, 184, 0.09, 0.01), "canvas", 0.83, 0.6, z); k.two(rbox(0.12, 0.09, 1.2, 0.03), "canvas", 0.86, 0.6, 0.05); k.rails([[0.92, 0.46, 0.6], [0.95, 0.42, 0.4], [0.95, 0.42, -0.3], [0.92, 0.46, -0.5]], 0.04, "steel");
  // cabine
  k.add(side([[-0.62, 1.24, 0.04], [-0.52, 1.8, 0.12], [0.1, 1.84, 0.16], [0.72, 1.26, 0.04]].reverse(), 1.56, 0.06, 0.24, 1.25), "glass"); k.add(loft([[-0.58, 1.26, 1.76, 1.84, 4, 0.94], [-0.2, 1.32, 1.78, 1.9, 4, 0.9], [0.18, 1.24, 1.76, 1.85, 4, 0.94]], { cap: 0.05, per: 3 }), "paint");
  const hw = (y) => 0.78 * (1 - 0.24 * Math.max(0, y - 1.25)) - 0.02, post = (a, r, m) => k.rails(a.map(([z, y]) => [hw(y), y, z]), r, m); post([[0.7, 1.28], [0.42, 1.55], [0.14, 1.82]], 0.036, "paint"); post([[-0.6, 1.26], [-0.56, 1.55], [-0.5, 1.82]], 0.05, "paint"); post([[-0.02, 1.28], [-0.06, 1.84]], 0.026, "dark");
  for (const z of [-0.58, 0.62]) k.two(rbox(0.024, 0.56, 0.016), "ink", 0.848, 0.94, z); k.two(rbox(0.035, 0.045, 0.19), "dark", 0.86, 1.12, -0.38); k.two(rbox(0.1, 0.15, 0.2, 0.05), "paint", 0.92, 1.38, 0.52);
  // face avant
  k.add(rbox(1.02, 0.26, 0.08, 0.04), "dark", 0, 0.97, 1.96); for (let i = 0; i < 3; i++) k.add(rbox(0.92, 0.028, 0.04), "steel", 0, 0.9 + i * 0.07, 2.0); k.add(rbox(0.2, 0.1, 0.05, 0.03), "chrome", 0, 0.97, 2.02); k.two(rbox(0.3, 0.12, 0.1, 0.035), "lamp", 0.63, 1.03, 1.94, 0, 0.28);
  bumper(k, 1.98, 0.8, 0.2, 0.26, 0.54, 0.78); k.rails([[0.4, 0.62, 2.1], [0.4, 1.02, 2.16], [0.36, 1.2, 2.12], [0, 1.22, 2.13]], 0.034, "dark"); k.two(drum(0.065, 0.05).rotateX(HALF), "lamp", 0.58, 0.68, 2.1); k.add(rbox(1.62, 0.14, 0.14, 0.05), "steel", 0, 0.62, -2.06); k.two(rbox(0.13, 0.36, 0.06, 0.03), "red", 0.73, 1.03, -2.03);
  k.two(rbox(0.46, 0.6, 0.14, 0.06), "seat", 0.32, 1.28, -0.42, -0.12); k.volant(0, 1.32, 0.3, 0.15, -0.5); k.driver(0, 0.94, -0.18, { head: 0.86, k: 0.84, hands: [0.13, 1.35, 0.27], legs: false });
  // caisse de transport : deux cages ouvertes derrière, une fenêtre de chaque côté
  const y0 = 1.3, H = 0.95, z0 = -1.99, z1 = -0.7, zc = (z0 + z1) / 2, L = z1 - z0; k.add(rbox(1.56, 0.06, L, 0.02), "hub", 0, y0, zc); k.add(rbox(1.62, 0.09, L + 0.06, 0.04), "white", 0, y0 + H, zc); k.add(rbox(1.5, H, 0.05, 0.02), "white", 0, y0 + H / 2, z1); k.add(rbox(0.05, H, L, 0.02), "hub", 0, y0 + H / 2, zc);
  for (const s of [1, -1]) {
    const X = s * 0.75; k.add(rbox(0.05, 0.36, L, 0.02), "white", X, y0 + 0.19, zc); k.add(rbox(0.05, 0.14, L, 0.02), "white", X, y0 + H - 0.08, zc); k.add(rbox(0.05, H, 0.36, 0.02), "white", X, y0 + H / 2, z0 + 0.18); k.add(rbox(0.05, H, 0.3, 0.02), "white", X, y0 + H / 2, z1 - 0.15); for (let i = 0; i < 4; i++) k.add(drum(0.016, 0.46), "steel", X, y0 + 0.59, z0 + 0.46 + i * 0.14);
    k.mark("patte", 0.26, 0.26, X + s * 0.03, y0 + 0.2, zc + s * 0.4, 0, s * HALF); k.mark("mfrVert", 0.6, 0.23, X + s * 0.03, y0 + 0.2, zc - s * 0.14, 0, s * HALF); k.mark("elevage", 0.86, 0.17, s * 0.866, 0.92, 0.02, 0, s * HALF);
    const cx = s * 0.375; for (const y of [0.08, H - 0.08]) k.add(rbox(0.7, 0.07, 0.05, 0.02), "hub", cx, y0 + y, z0); for (const q of [-0.33, 0.33]) k.add(rbox(0.06, H - 0.1, 0.05, 0.02), "hub", cx + q, y0 + H / 2, z0); for (let i = -2; i <= 2; i++) k.add(drum(0.015, H - 0.2), "steel", cx + i * 0.11, y0 + H / 2, z0); k.add(rbox(0.05, 0.12, 0.05), "orange", s * 0.08, y0 + 0.46, z0 - 0.03);
  }
  rough(0.62, () => { k.dog(0.37, y0 + 0.03, -1.66, { coat: "grey", pose: "sit", s: 0.78, ry: Math.PI }); k.dog(-0.37, y0 + 0.03, -1.66, { coat: "tan", ears: "flop", pose: "sit", s: 0.78, collar: "blue", ry: Math.PI }); });
  k.add(rbox(0.9, 0.05, 0.14, 0.02), "carbon", 0, 1.96, -0.3); k.two(rbox(0.36, 0.07, 0.05, 0.02), "lamp", 0.24, 1.96, -0.22); k.two(rbox(0.2, 0.05, 0.06, 0.02), "orange", 0.6, y0 + H + 0.06, z0 + 0.06); k.mark("mfrBlanc", 0.6, 0.23, 0, 1.0, -2.05, 0, Math.PI); return k;
}

function toutou() {
  const k = new Kit(); k.add(rbox(1.0, 0.2, 2.5, 0.06), "iron", 0, 0.45, 0); axle(k, 0.44, 0.98); axle(k, 0.44, -0.86);
  // corps rond, museau en capot
  k.add(loft([[-1.22, 1.02, 0.48, 1.06, 2.8], [-0.7, 1.34, 0.46, 1.16, 3], [0, 1.36, 0.46, 1.14, 3], [0.55, 1.3, 0.46, 1.2, 2.8]], { cap: 0.17, n: 24 }), "tan"); k.add(loft([[0.3, 1.24, 0.56, 1.36, 2.5], [0.75, 1.22, 0.52, 1.36, 2.4], [1.08, 1.04, 0.52, 1.18, 2.3]], { cap: 0.2, n: 24 }), "tan"); k.add(loft([[0.95, 0.8, 0.5, 1.02, 2.3], [1.35, 0.76, 0.5, 0.98, 2.3], [1.58, 0.62, 0.54, 0.94, 2.2]], { cap: 0.13 }), "muzzle");
  k.add(ball(0.17, 1.2, 0.85, 0.8), "ink", 0, 0.98, 1.68); k.add(pipe([[-0.32, 0.7, 1.58], [-0.17, 0.63, 1.7], [0, 0.74, 1.725], [0.17, 0.63, 1.7], [0.32, 0.7, 1.58]], 0.024, 12), "brown"); k.add(pipe([[0, 0.74, 1.725], [0, 0.88, 1.71]], 0.02), "brown"); k.add(ball(0.13, 0.9, 1.2, 0.3), "pink", 0, 0.56, 1.69, 0.25); k.add(loft([[0.42, 0.3, 1.3, 1.385, 2.2], [0.8, 0.3, 1.28, 1.38, 2.2], [1.1, 0.22, 1.1, 1.2, 2.2]], { cap: 0.05, n: 14 }), "muzzle");
  for (const s of [1, -1]) {
    k.add(ball(0.155, 1, 1.12, 0.62), "white", s * 0.33, 1.2, 1.1, -0.35); k.add(ball(0.09, 1, 1.15, 0.5), "ink", s * 0.31, 1.2, 1.185, -0.35); k.add(ball(0.028), "lamp", s * 0.28, 1.25, 1.232); k.add(pipe([[s * 0.2, 1.42, 1.08], [s * 0.34, 1.46, 1.04], [s * 0.48, 1.39, 1.0]], 0.032), "brown");
    k.add(ball(0.3, 0.33, 1.3, 0.8), "brown", s * 0.74, 1.28, 0.52, 0.1, 0, s * 0.3); for (const z of [0.98, -0.86]) k.add(fender(0.53, 0.42, 6, 174, 0.07, 0.1), "paint", s * 0.76, 0.44, z);
  }
  k.add(ball(0.33, 0.24, 0.9, 1.15), "brown", 0.62, 0.92, -0.32); k.add(ball(0.26, 0.24, 0.9, 1.15), "brown", -0.635, 0.9, -0.5);
  // habitacle, collier
  k.add(rbox(0.8, 0.06, 0.86, 0.04), "ink", 0, 1.14, -0.3); k.add(side([[0.42, 1.3, 0.03], [0.2, 1.72, 0.05], [0.16, 1.72, 0.02], [0.36, 1.3, 0.03]].reverse(), 0.98, 0.015), "glass"); k.add(pipe([[-0.5, 1.28, 0.4], [-0.47, 1.7, 0.2], [0, 1.75, 0.17], [0.47, 1.7, 0.2], [0.5, 1.28, 0.4]], 0.03), "chrome"); k.add(rbox(0.66, 0.5, 0.14, 0.06), "paint", 0, 1.32, -0.68, -0.12); k.add(rbox(0.6, 0.12, 0.46, 0.05), "paint", 0, 1.14, -0.4); k.volant(0, 1.42, 0.08, 0.17, -0.65); k.driver(0, 1.12, -0.36, { head: 1.05, k: 0.9, hands: [0.15, 1.45, 0.05], legs: false });
  k.add(rbox(0.66, 0.26, 0.05, 0.02), "trim", 0, 0.76, -1.41); k.mark("mfrBlanc", 0.56, 0.21, 0, 0.76, -1.439, 0, Math.PI); k.two(ball(0.065, 1, 1, 0.5), "red", 0.42, 0.82, -1.36); k.two(rbox(0.1, 0.12, 1.2, 0.04), "carbon", 0.72, 0.44, 0.06); return k;
}
/** la queue remue : son origine est la base, posée en (0 ; 0,98 ; −1,25) */
function queue() { const k = new Kit(); k.add(pipe([[0, 0, 0], [0, 0.22, -0.25], [0, 0.54, -0.33], [0, 0.76, -0.19]], 0.085, 10), "tan"); k.add(ball(0.125), "muzzle", 0, 0.8, -0.15); return k; }
function chien() { const k = new Kit(); rough(0.75, () => k.dog(0, 0, 0, { eye: "blue" })); k.add(torus(0.2, 0.025, 14).scale(0.92, 1.05, 1), "red", 0, 0.56, 0.08); return k; }

/** roue droite (l'extérieur vers +x), rayon 0,44, largeur 0,4 : pneu à blocs, jante alu à six doubles branches, liseré à la couleur du joueur */
function roue() {
  const k = new Kit(), R = 0.44, h = 0.2, rim = 0.285, turn = (g) => g.rotateZ(-HALF);
  k.add(turn(lathe([[rim, -h * 0.8], [rim + 0.06, -h], [R * 0.92, -h * 0.94], [R * 0.965, -h * 0.7], [R * 0.965, h * 0.7], [R * 0.92, h * 0.94], [rim + 0.06, h], [rim, h * 0.8]], 28, 0.9)), "rubber");
  for (let row = -1; row <= 1; row++) for (let i = 0; i < 18; i++) { const a = ((i + (row ? 0.5 : 0)) / 18) * TAU; k.at(0, 0, 0, a, 0, 0, () => k.add(new THREE.BoxGeometry(0.115, 0.03, 0.105), "lug", row * 0.127, R * 0.972, 0, 0, row * 0.14, 0, true)); }
  k.add(turn(lathe([[0.0001, -h * 0.62], [rim, -h * 0.62]], 20)).scale(1, 1, 1), "iron"); k.add(turn(lathe([[0.0001, h * 0.18], [rim * 1.01, h * 0.18]], 20)), "ink");
  k.add(turn(lathe([[rim * 1.03, h * 0.7], [rim * 1.05, h * 1.0], [rim * 0.97, h * 1.02], [rim * 0.93, h * 0.9]], 26)), "paint"); k.add(turn(lathe([[rim * 0.95, h * 0.95], [rim * 0.86, h * 0.88], [rim * 0.84, h * 0.2]], 26)), "hub");
  for (let i = 0; i < 6; i++) k.at(0, 0, 0, (i / 6) * TAU, 0, 0, () => { for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(0.05, rim * 0.76, rim * 0.14), "hub", h * 0.62, rim * 0.52, s * rim * 0.13, s * 0.16, 0, 0.08); });
  k.add(drum(rim * 0.27, 0.09, 0.02, 14).rotateZ(HALF), "hub", h * 0.62); k.add(drum(rim * 0.14, 0.12, 0.01, 10).rotateZ(HALF), "paint", h * 0.64); return k;
}
export const ENGINS = { geometrie, minibus, crayon, cartable, bureau, traineau, canin, toutou, queue, chien, roue };

import { P, Model, box, tilt, cyl, ball, egg, tube, curve, side, fender, lathe, both, f } from "./lib.mjs";
const D = Math.PI / 180;

/** phare : cuvelage chromé, verre bombé */
const lamp = (m, x, y, z, r) => m.add("chrome", lathe([[0, -0.1], [r * 0.7, -0.1], [r * 1.2, 0], [r * 1.24, 0.05], [r * 1.02, 0.06], [r * 0.98, 0.02], [0, 0.02]], 0, 0, 0, 18).replace("rot(0,90,0)", "rot(90,0,0)").replace(`move${P(0, 0, 0)}`, `move${P(x, y, z)}`)).add("lamp", egg(r, r, r * 0.45, x, y, z + 0.03, 10));
const stop = (m, x, y, z, r = 0.08) => m.add("chrome", cyl("z", r * 1.25, 0.05, x, y, z, 14, 0.012)).add("red", egg(r, r, r * 0.5, x, y, z - 0.025, 12));
const plate = (m, y, z) => m.add("cream", box(0.56, 0.2, 0.05, 0, y, z, 0.02)).add("dark", box(0.36, 0.07, 0.03, 0, y, z - 0.02, 0.01, 1));
const wheelRing = (m, y, z, r = 0.27) => { const a = 0.9; m.add("dark", `torus(${f(r)},0.036,segs=22,rings=8) | rot(${f(a * 57.3 - 90)},0,0) | rot(90,0,0) | rot(${f(-0.0)},0,0) | move${P(0, y, z)}`).add("chrome", egg(0.06, 0.06, 0.05, 0, y, z, 10)); for (const t of [90, 210, 330]) { const c = Math.cos(t * D) * r, s = Math.sin(t * D) * r; m.add("dark", tube([[0, y, z], [c, y + s * Math.cos(-a), z - s * Math.sin(a)]], 0.02)); } m.add("dark", tube([[0, y - 0.02, z + 0.02], [0, y - 0.36, z + 0.3]], 0.035)); };

/** Le conducteur : buste et bras d'un seul tenant, casquette à visière, visage. `grip` : mains (hauteur, avant) */
export function driver(m, y, z, grip, wide = 0.24, legs = "assis") {
  const torso = m.tmp(egg(0.33, 0.4, 0.25, 0, y + 0.24, z, 18)), chest = m.tmp(egg(0.29, 0.2, 0.22, 0, y + 0.46, z, 16));
  let body = `${torso} | smooth_add(${chest}, 0.12)`;
  for (const s of [-1, 1]) { const el = [s * (wide + 0.17), y + 0.14, (z + grip[1]) / 2 + 0.02]; const a = m.tmp(`tube([${[[s * 0.24, y + 0.47, z + 0.02], el].map((p) => P(...p)).join(",")}], r=0.105)`), b = m.tmp(`tube([${[el, [s * wide, grip[0], grip[1] - 0.06]].map((p) => P(...p)).join(",")}], r=0.085)`), j = m.tmp(ball(0.1, ...el, 12)); body += ` | smooth_add(${a}, 0.07) | smooth_add(${j}, 0.05) | smooth_add(${b}, 0.05)`; }
  m.add("cap", `${body} | decimate(ratio=0.3)`);
  // salopette : plastron et bretelles
  m.add("jean", tilt(box(0.36, 0.36, 0.07, 0, y + 0.16, z + 0.235, 0.03), -0.12, 0, y + 0.16, z + 0.235)); both((s) => m.add("jean", curve([[s * 0.14, y + 0.32, z + 0.25], [s * 0.16, y + 0.6, z + 0.24], [s * 0.15, y + 0.66, z], [s * 0.14, y + 0.4, z - 0.24]], 0.032, 8)).add("gold", ball(0.03, s * 0.14, y + 0.3, z + 0.27, 8)));
  both((s) => { const h = m.tmp(ball(0.1, s * wide, grip[0], grip[1] - 0.02, 12)), t = m.tmp(egg(0.045, 0.045, 0.08, s * (wide - 0.06), grip[0] + 0.06, grip[1] + 0.01, 10)); m.add("cream", `${h} | smooth_add(${t}, 0.05) | decimate(ratio=0.35)`).add("cream", `torus(0.08,0.028,segs=12,rings=6) | rot(60,0,0) | move${P(s * (wide + 0.02), grip[0] - 0.01, grip[1] - 0.1)}`); return 0; });
  // tête : visage rond, joues, oreilles, nez, yeux brillants, sourire
  const H = y + 0.86, head = m.tmp(egg(0.35, 0.34, 0.33, 0, H, z, 20)), jaw = m.tmp(egg(0.27, 0.2, 0.25, 0, H - 0.14, z + 0.07, 16)), nose = m.tmp(ball(0.07, 0, H - 0.05, z + 0.34, 10)), ears = both((s) => m.tmp(egg(0.06, 0.09, 0.05, s * 0.34, H - 0.03, z, 10)));
  m.add("skin", `${head} | smooth_add(${jaw}, 0.1) | smooth_add(${nose}, 0.05) | smooth_add(${ears[0]}, 0.04) | smooth_add(${ears[1]}, 0.04) | decimate(ratio=0.35)`);
  both((s) => m.add("white", egg(0.068, 0.085, 0.035, s * 0.125, H + 0.05, z + 0.305, 12)).add("ink", egg(0.04, 0.055, 0.025, s * 0.118, H + 0.05, z + 0.332, 10)).add("white", ball(0.013, s * 0.118 + 0.014, H + 0.075, z + 0.354, 6)).add("blush", egg(0.055, 0.036, 0.02, s * 0.2, H - 0.07, z + 0.3, 8)));
  m.add("ink", curve([[-0.09, H - 0.15, z + 0.33], [-0.03, H - 0.2, z + 0.352], [0.03, H - 0.2, z + 0.352], [0.09, H - 0.15, z + 0.33]], 0.013, 6));
  // casquette
  m.add("cap", `sphere(1,segs=22,rings=14) | scale(0.385,0.375,0.33) | cut(box(2,2,1,at=(0,0,-0.5))) | move${P(0, H + 0.1, z - 0.01)}`);
  m.add("cap", `cyl(0.27,0.04,segs=22) | scale(1.05,1.25,1) | bevel(sharp,0.015,segs=2) | rot(-9,0,0) | move${P(0, H + 0.125, z + 0.27)}`).add("cream", ball(0.045, 0, H + 0.43, z - 0.01, 10)).add("cream", egg(0.13, 0.1, 0.03, 0, H + 0.26, z + 0.31, 12)).add("hair", egg(0.33, 0.16, 0.18, 0, H - 0.02, z - 0.19, 14));
  if (legs === "assis") both((s) => { const a = m.tmp(`tube([${[[s * 0.15, y - 0.02, z + 0.05], [s * 0.2, y - 0.03, z + 0.46]].map((p) => P(...p)).join(",")}], r=0.125)`), b = m.tmp(`tube([${[[s * 0.2, y - 0.03, z + 0.46], [s * 0.21, y - 0.36, z + 0.6]].map((p) => P(...p)).join(",")}], r=0.1)`); m.add("jean", `${a} | smooth_add(${b}, 0.08) | decimate(ratio=0.3)`).add("boot", egg(0.095, 0.085, 0.16, s * 0.21, y - 0.39, z + 0.66, 12)); });
}

export function tractor() {
  const m = new Model("tractor");
  // capot : museau plongeant, joues creusées, ouïes
  const hood = m.tmp(side([[0.08, 0.98], [0.08, 1.74], [0.9, 1.72], [1.62, 1.58], [1.9, 1.36], [1.93, 0.98]], 0.88, 0, 0.16, 0.11, 3)), slots = m.tmp(`[${[0, 1, 2, 3].flatMap((i) => both((s) => `box(0.12,0.1,0.3) | rot(-14,0,0) | move${P(s * 0.45, 1.36, 0.5 + i * 0.19)}`)).join(",")}]`), mouth = m.tmp(box(0.58, 0.3, 0.3, 0, 1.16, 1.96, 0.05));
  m.add("paint", `${hood} | cut(${slots}) | cut(${mouth})`).add("dark", box(0.78, 0.2, 0.86, 0, 1.36, 0.78, 0.02, 1)).add("dark", box(0.6, 0.32, 0.06, 0, 1.16, 1.83, 0.02, 1));
  for (let i = 0; i < 7; i++) m.add("chrome", box(0.035, 0.29, 0.05, -0.24 + i * 0.08, 1.16, 1.89, 0.012, 1));
  both((s) => { m.add("trim", side([[0.12, 1.55], [0.12, 1.62], [1.5, 1.52], [1.66, 1.42]], 0.03, s * 0.44, 0.02, 0.01, 1)); lamp(m, s * 0.31, 1.44, 1.82, 0.1); });
  m.add("chrome", tube([[0, 1.74, 0.2], [0, 1.74, 0.88], [0, 1.62, 1.55]], 0.022)).add("gold", ball(0.05, 0, 1.6, 1.66, 10));
  // moteur, châssis, essieu
  m.add("dark", side([[-1.3, 0.62], [-1.3, 1.02], [1.8, 1.0], [1.8, 0.7], [1.3, 0.6]], 0.56, 0, 0.08, 0.04)).add("steel", box(0.66, 0.34, 0.8, 0, 0.94, 0.7, 0.07)).add("steel", cyl("x", 0.13, 0.76, 0, 0.92, 0.42, 16, 0.02)).add("steel", cyl("x", 0.1, 0.76, 0, 0.94, 0.98, 14, 0.02)).add("dark", box(1.2, 0.14, 0.18, 0, 0.6, 1.28, 0.05)).add("dark", cyl("x", 0.16, 1.7, 0, 0.92, -0.68, 16));
  both((s) => m.add("chrome", tube([[s * 0.5, 0.62, 1.28], [s * 0.7, 0.55, 1.28]], 0.07)).add("steel", tube([[s * 0.2, 0.72, 0.7], [s * 0.62, 0.62, 1.2]], 0.035)));
  // plancher, marchepieds, réservoir, ailes évasées
  m.add("paint", side([[-1.16, 0.96], [-1.22, 1.34], [-0.2, 1.34], [0.12, 1.12], [0.12, 0.96]], 0.84, 0, 0.08, 0.05));
  both((s) => { m.add("paint", fender(-0.68, 0.92, 1.0, 14, 176, 0.62, s * 0.98, 0.1, 0.045, 18)).add("trim", fender(-0.68, 0.92, 1.098, 20, 170, 0.12, s * 0.98, 0.022, 0.01, 18)).add("paint", side([[-1.4, 1.2], [-1.3, 1.62], [-0.9, 1.9], [-0.45, 1.9], [-0.05, 1.62], [0.1, 1.2]], 0.07, s * 0.7, 0.12, 0.025));
    m.add("dark", box(0.3, 0.05, 0.42, s * 0.62, 0.66, 0.38, 0.02)).add("dark", tube([[s * 0.5, 1.0, 0.24], [s * 0.72, 0.68, 0.24]], 0.025)).add("dark", tube([[s * 0.5, 1.0, 0.52], [s * 0.72, 0.68, 0.52]], 0.025)); stop(m, s * 1.02, 1.72, -1.42, 0.08);
    // montants et rétroviseurs
    m.add("dark", tube([[s * 0.62, 1.5, -1.12], [s * 0.6, 2.96, -1.02]], 0.05)).add("dark", tube([[s * 0.5, 1.6, 0.14], [s * 0.57, 2.96, 0.02]], 0.045)).add("dark", tube([[s * 0.55, 2.36, 0.08], [s * 0.86, 2.42, 0.16]], 0.02)).add("dark", box(0.2, 0.26, 0.06, s * 0.92, 2.44, 0.18, 0.05)).add("chrome", box(0.15, 0.2, 0.02, s * 0.92, 2.44, 0.146, 0.01, 1)); });
  // toit bombé avec gouttière, gyrophare, phares de travail
  m.add("paint", `box(1.62,1.62,0.2) | bevel(vertical,0.22,segs=4) | bevel(top_rim,0.12,segs=3) | bevel(bottom_rim,0.04,segs=1) | move${P(0, 3.06, -0.5)}`).add("trim", `box(1.18,1.18,0.06) | bevel(vertical,0.14,segs=3) | bevel(top_rim,0.03,segs=2) | move${P(0, 3.17, -0.5)}`).add("chrome", cyl("y", 0.11, 0.06, 0.5, 3.17, -0.98, 14, 0.01)).add("orange", egg(0.095, 0.13, 0.095, 0.5, 3.23, -0.98, 14));
  both((s) => { lamp(m, s * 0.48, 3.0, 0.32, 0.07); m.add("dark", tube([[s * 0.44, 1.38, -1.26], [s * 0.44, 0.8, -1.52]], 0.045)); });
  m.add("dark", tube([[-0.62, 2.9, -1.02], [0.62, 2.9, -1.02]], 0.035)).add("glass", box(1.0, 1.26, 0.02, 0, 2.3, 0.08, 0.005, 1));
  // pot d'échappement coudé et chromé
  m.add("chrome", tube([[0.3, 1.6, 1.25], [0.3, 2.34, 1.25], [0.3, 2.44, 1.18]], 0.05)).add("steel", cyl("y", 0.085, 0.42, 0.3, 1.98, 1.25, 16, 0.03)).add("chrome", cyl("y", 0.055, 0.1, -0.28, 1.76, 1.05, 12, 0.01)).add("dark", egg(0.09, 0.06, 0.09, -0.28, 1.84, 1.05, 12));
  // siège à ressort, attelage
  m.add("seat", tilt(box(0.62, 0.62, 0.15, 0, 1.72, -0.99, 0.07, 3), 0.14, 0, 1.72, -0.99)).add("seat", box(0.62, 0.15, 0.6, 0, 1.43, -0.68, 0.07, 3)).add("dark", box(0.3, 0.12, 0.42, 0, 0.74, -1.42, 0.04)).add("steel", tube([[0, 0.8, -1.56], [0, 0.98, -1.56]], 0.035));
  plate(m, 1.12, -1.25); wheelRing(m, 1.92, -0.1); driver(m, 1.55, -0.62, [1.94, -0.12]);
  return m;
}

export function quad() {
  const m = new Model("quad");
  // carénage avant sculpté : nez, prise d'air, garde-boue tirés d'une seule masse
  const nose = m.tmp(side([[0.2, 0.92], [0.24, 1.34], [0.62, 1.42], [1.2, 1.24], [1.56, 1.0], [1.5, 0.84]], 0.56, 0, 0.14, 0.12, 3)), air = m.tmp(box(0.3, 0.13, 0.3, 0, 0.98, 1.56, 0.04));
  m.add("paint", `${nose} | cut(${air})`).add("dark", box(0.32, 0.15, 0.05, 0, 0.98, 1.42, 0.02, 1)).add("trim", side([[0.4, 1.38], [0.42, 1.43], [0.68, 1.44], [1.18, 1.28], [1.32, 1.18], [1.2, 1.2]], 0.16, 0, 0.02, 0.015, 1));
  both((s) => { m.add("paint", fender(0.86, 0.5, 0.62, 2, 158, 0.56, s * 0.7, 0.09, 0.04, 16)).add("paint", fender(-0.88, 0.54, 0.66, 24, 182, 0.6, s * 0.7, 0.09, 0.04, 16)).add("trim", fender(0.86, 0.5, 0.706, 12, 148, 0.1, s * 0.86, 0.02, 0.008, 14)).add("trim", fender(-0.88, 0.54, 0.746, 32, 172, 0.1, s * 0.88, 0.02, 0.008, 14)); lamp(m, s * 0.19, 1.16, 1.4, 0.095); stop(m, s * 0.3, 1.08, -1.44, 0.065);
    // repose-pieds, protège-mains, triangles et amortisseurs
    m.add("dark", box(0.3, 0.06, 0.66, s * 0.46, 0.5, 0.02, 0.025)).add("steel", tube([[s * 0.2, 0.55, 0.7], [s * 0.6, 0.5, 0.86]], 0.035)).add("steel", tube([[s * 0.2, 0.55, 1.0], [s * 0.6, 0.5, 0.88]], 0.035)).add("gold", tube([[s * 0.24, 1.02, 0.8], [s * 0.5, 0.56, 0.86]], 0.03)); for (let i = 0; i < 4; i++) m.add("red", `torus(0.05,0.016,segs=10,rings=5) | rot(0,${f(s * 29)},0) | move${P(s * (0.29 + i * 0.045), 0.93 - i * 0.08, 0.81 + i * 0.01)}`);
    m.add("dark", curve([[s * 0.06, 1.42, 0.5], [s * 0.2, 1.62, 0.48], [s * 0.4, 1.64, 0.38], [s * 0.6, 1.63, 0.32]], 0.036, 8)).add("rubber", tube([[s * 0.42, 1.635, 0.375], [s * 0.6, 1.63, 0.32]], 0.055)).add("trim", curve([[s * 0.6, 1.63, 0.34], [s * 0.62, 1.64, 0.5], [s * 0.4, 1.64, 0.54]], 0.03, 7)); });
  // pare-buffle, porte-bagages
  m.add("chrome", curve([[-0.32, 0.66, 1.42], [-0.36, 1.12, 1.9], [0.36, 1.12, 1.9], [0.32, 0.66, 1.42]], 0.036, 14)).add("chrome", tube([[-0.24, 0.86, 1.68], [0.24, 0.86, 1.68]], 0.03));
  both((s) => m.add("chrome", tube([[s * 0.42, 1.3, -0.72], [s * 0.42, 1.3, -1.42]], 0.028)).add("chrome", tube([[s * 0.42, 1.3, -1.36], [s * 0.36, 1.08, -1.24]], 0.024))); for (let i = 0; i < 4; i++) m.add("chrome", tube([[-0.42, 1.3, -0.76 - i * 0.21], [0.42, 1.3, -0.76 - i * 0.21]], 0.022));
  // cadre, moteur à ailettes, échappement
  m.add("paint", side([[-1.42, 0.96], [-1.46, 1.14], [-0.7, 1.14], [0.35, 1.16], [0.35, 0.86], [-0.8, 0.84]], 0.5, 0, 0.08, 0.05)).add("dark", box(0.42, 0.3, 1.5, 0, 0.62, 0, 0.08)); for (let i = 0; i < 5; i++) m.add("steel", box(0.6, 0.035, 0.4, 0, 0.6 + i * 0.065, 0.12, 0.012, 1));
  m.add("dark", cyl("x", 0.09, 1.2, 0, 0.52, -0.88, 12)).add("dark", cyl("x", 0.07, 1.2, 0, 0.5, 0.88, 12)).add("chrome", curve([[0.3, 0.7, 0.2], [0.42, 0.6, -0.3], [0.4, 0.8, -0.7]], 0.045, 8)).add("steel", `cyl(0.1,0.62,segs=16,axis=y) | bevel(sharp,0.03,segs=2) | rot(-8,0,0) | move${P(0.4, 0.84, -1.12)}`).add("dark", cyl("z", 0.05, 0.05, 0.4, 0.885, -1.44, 12));
  // selle à deux bosses
  const s1 = m.tmp(egg(0.27, 0.13, 0.42, 0, 1.24, -0.3, 18)), s2 = m.tmp(egg(0.25, 0.15, 0.24, 0, 1.28, -0.66, 16)); m.add("seat", `${s1} | smooth_add(${s2}, 0.1) | decimate(ratio=0.4)`);
  m.add("dark", tube([[0, 1.24, 0.62], [0, 1.6, 0.46]], 0.05)).add("dark", box(0.2, 0.12, 0.1, 0, 1.68, 0.48, 0.04)).add("screen", box(0.15, 0.08, 0.02, 0, 1.69, 0.425, 0.01, 1));
  plate(m, 0.92, -1.47); driver(m, 1.42, -0.35, [1.66, 0.34], 0.5);
  return m;
}

export function pickup() {
  const m = new Model("pickup");
  // vieille camionnette ronde : capot bombé, calandre haute, ailes galbées
  const hood = m.tmp(side([[0.4, 0.56], [0.42, 1.24], [0.95, 1.3], [1.6, 1.2], [1.86, 0.98], [1.88, 0.56]], 1.16, 0, 0.2, 0.18, 4)), grille = m.tmp(box(0.66, 0.42, 0.3, 0, 0.88, 1.92, 0.09)); m.add("paint", `${hood} | cut(${grille})`).add("dark", box(0.68, 0.44, 0.05, 0, 0.88, 1.79, 0.02, 1)); for (let i = 0; i < 5; i++) m.add("chrome", box(0.62, 0.035, 0.06, 0, 0.73 + i * 0.075, 1.86, 0.014, 1));
  m.add("chrome", tube([[0, 1.3, 0.5], [0, 1.31, 1.0], [0, 1.22, 1.55]], 0.024)).add("chrome", egg(0.05, 0.05, 0.12, 0, 1.24, 1.66, 10));
  both((s) => {
    const a = m.tmp(fender(1.2, 0.48, 0.55, 0, 186, 0.42, s * 0.74, 0.12, 0.05, 18)), b = m.tmp(fender(-1.2, 0.48, 0.55, -4, 184, 0.42, s * 0.78, 0.12, 0.05, 18)); m.add("paint", a).add("paint", b).add("trim", fender(1.2, 0.48, 0.668, 14, 172, 0.06, s * 0.88, 0.02, 0.008, 14)).add("trim", fender(-1.2, 0.48, 0.668, 14, 172, 0.06, s * 0.92, 0.02, 0.008, 14));
    lamp(m, s * 0.66, 1.06, 1.76, 0.15); stop(m, s * 0.68, 0.98, -2.0, 0.075);
    // porte, poignée, marchepied, rétroviseur
    m.add("paint", side([[-0.5, 0.52], [-0.52, 1.18], [-0.3, 1.24], [0.4, 1.24], [0.52, 1.12], [0.52, 0.52]], 0.14, s * 0.72, 0.1, 0.045, 3)).add("chrome", box(0.04, 0.045, 0.18, s * 0.81, 1.06, -0.24, 0.018)).add("wood", box(0.24, 0.05, 1.2, s * 0.86, 0.4, 0, 0.02)).add("chrome", tube([[s * 0.76, 1.24, 0.42], [s * 0.96, 1.38, 0.44]], 0.018)).add("chrome", cyl("z", 0.095, 0.04, s * 0.98, 1.42, 0.44, 16, 0.012));
    // benne à ridelles de bois
    m.add("paint", box(0.09, 0.42, 1.5, s * 0.72, 0.98, -1.2, 0.035)); for (let i = 0; i < 2; i++) m.add("wood", box(0.05, 0.13, 1.46, s * 0.74, 1.3 + i * 0.17, -1.2, 0.018)); for (const z of [-0.58, -1.2, -1.82]) m.add("wood", box(0.08, 0.5, 0.08, s * 0.71, 1.34, z, 0.018));
    m.add("chrome", tube([[s * 0.68, 1.22, 0.62], [s * 0.6, 1.84, 0.36]], 0.032)); });
  m.add("paint", box(1.4, 0.12, 1.5, 0, 0.74, -1.2, 0.03)).add("paint", box(1.36, 0.44, 0.09, 0, 0.98, -1.95, 0.035)).add("paint", box(1.36, 0.7, 0.1, 0, 1.1, -0.48, 0.04)).add("wood", box(1.4, 0.13, 0.05, 0, 1.3, -1.95, 0.018)).add("wood", box(1.4, 0.13, 0.05, 0, 1.47, -1.95, 0.018)).add("dark", box(1.2, 0.2, 3.4, 0, 0.5, -0.1, 0.05)).add("dark", box(1.3, 0.1, 1.0, 0, 0.66, 0.02, 0.03));
  // pare-chocs ronds, arceau, projecteurs, pare-brise
  m.add("chrome", curve([[-0.98, 0.5, 1.66], [-0.86, 0.5, 2.16], [0.86, 0.5, 2.16], [0.98, 0.5, 1.66]], 0.08, 14)).add("chrome", tube([[-0.8, 0.52, -2.08], [0.8, 0.52, -2.08]], 0.075)); both((s) => m.add("chrome", tube([[s * 0.3, 0.4, 2.05], [s * 0.3, 0.72, 2.05]], 0.05)));
  m.add("chrome", curve([[-0.64, 1.3, -0.5], [-0.62, 2.3, -0.52], [0.62, 2.3, -0.52], [0.64, 1.3, -0.5]], 0.05, 16)); for (const x of [-0.26, 0.26]) lamp(m, x, 2.14, -0.42, 0.09);
  m.add("chrome", tube([[-0.6, 1.84, 0.36], [0.6, 1.84, 0.36]], 0.032)).add("glass", tilt(box(1.2, 0.64, 0.02, 0, 1.53, 0.49, 0.005, 1), -0.39, 0, 1.53, 0.49));
  // foin, siège
  m.add("hay", cyl("x", 0.5, 1.2, 0, 1.34, -1.24, 24, 0.07)); both((s) => m.add("rope", `torus(0.505,0.022,segs=24,rings=6) | rot(0,90,0) | move${P(s * 0.34, 1.34, -1.24)}`).add("straw", `torus(0.3,0.03,segs=18,rings=5) | rot(0,90,0) | move${P(s * 0.6, 1.34, -1.24)}`));
  m.add("seat", box(1.22, 0.5, 0.16, 0, 1.24, -0.36, 0.07, 3)).add("seat", box(1.22, 0.16, 0.5, 0, 0.94, -0.12, 0.07, 3)); plate(m, 0.84, -2.02);
  wheelRing(m, 1.42, 0.38); driver(m, 1.05, -0.08, [1.44, 0.36]);
  return m;
}

export function harvester() {
  const m = new Model("harvester");
  // caisse galbée, trémie ouverte pleine de grain, ouïes latérales
  const body = m.tmp(side([[-1.78, 0.98], [-1.86, 1.5], [-1.66, 2.1], [-1.4, 2.24], [0.26, 2.24], [0.34, 1.9], [0.34, 1.02], [-0.4, 0.86]], 1.46, 0, 0.16, 0.12, 3)), cuts = m.tmp(`[${[0, 1, 2, 3].flatMap((i) => both((s) => `box(0.12,0.62,0.055) | move${P(s * 0.73, 1.72 + i * 0.1, -1.18)}`)).join(",")}]`); m.add("paint", `${body} | cut(${cuts})`).add("dark", box(1.36, 0.46, 0.74, 0, 1.87, -1.18, 0.02, 1));
  both((s) => m.add("trim", side([[-1.8, 1.42], [-1.82, 1.54], [0.3, 1.54], [0.3, 1.42]], 0.04, s * 0.73, 0.03, 0.015, 1)).add("paint", side([[-1.42, 2.18], [-1.62, 2.62], [0.2, 2.62], [0.06, 2.18]], 0.07, s * 0.62, 0.04, 0.025)));
  m.add("paint", tilt(box(1.28, 0.5, 0.07, 0, 2.4, -1.52, 0.025), -0.42, 0, 2.4, -1.52)).add("paint", tilt(box(1.28, 0.46, 0.07, 0, 2.4, 0.13, 0.025), 0.3, 0, 2.4, 0.13));
  const g1 = m.tmp(egg(0.6, 0.26, 0.72, 0, 2.38, -0.7, 20)), g2 = m.tmp(egg(0.36, 0.26, 0.4, 0.05, 2.52, -0.62, 16)); m.add("hay", `${g1} | smooth_add(${g2}, 0.2) | decimate(ratio=0.35)`);
  // cabine vitrée arrondie
  m.add("paint", side([[0.24, 1.12], [0.24, 1.62], [1.34, 1.62], [1.42, 1.4], [1.28, 1.12]], 1.2, 0, 0.1, 0.07, 3)).add("paint", `box(1.42,1.42,0.18) | bevel(vertical,0.2,segs=4) | bevel(top_rim,0.1,segs=3) | bevel(bottom_rim,0.04,segs=1) | move${P(0, 3.1, 0.7)}`).add("trim", `box(1.0,1.0,0.06) | bevel(vertical,0.12,segs=3) | bevel(top_rim,0.03,segs=2) | move${P(0, 3.2, 0.7)}`).add("chrome", cyl("y", 0.11, 0.06, 0.42, 3.2, 0.3, 14, 0.01)).add("orange", egg(0.095, 0.13, 0.095, 0.42, 3.26, 0.3, 14));
  both((s) => { m.add("dark", tube([[s * 0.55, 1.6, 1.28], [s * 0.53, 3.02, 1.16]], 0.042)).add("dark", tube([[s * 0.55, 1.6, 0.26], [s * 0.53, 3.02, 0.3]], 0.042)).add("glass", box(0.02, 1.36, 0.84, s * 0.54, 2.34, 0.74, 0.005, 1)); lamp(m, s * 0.4, 1.42, 1.4, 0.095); lamp(m, s * 0.42, 2.98, 1.4, 0.065); stop(m, s * 0.55, 1.72, -1.86, 0.08);
    m.add("dark", tube([[s * 0.55, 2.2, 1.2], [s * 0.88, 2.3, 1.32]], 0.02)).add("dark", box(0.18, 0.28, 0.06, s * 0.94, 2.32, 1.33, 0.05)).add("chrome", box(0.13, 0.22, 0.02, s * 0.94, 2.32, 1.296, 0.01, 1)); });
  m.add("glass", tilt(box(1.0, 1.36, 0.02, 0, 2.32, 1.22, 0.005, 1), -0.08, 0, 2.32, 1.22));
  // échelle, garde-boue, vis de vidange
  for (let i = 0; i < 4; i++) m.add("steel", tube([[0.68, 0.7 + i * 0.24, 1.0], [0.68, 0.7 + i * 0.24, 1.26]], 0.022)); for (const z of [1.0, 1.26]) m.add("steel", tube([[0.68, 0.6, z], [0.66, 1.66, z]], 0.026));
  both((s) => m.add("paint", fender(0.55, 0.8, 0.88, 30, 176, 0.5, s * 0.95, 0.07, 0.03, 16)));
  m.add("yellow", tube([[-0.8, 1.7, 0.02], [-0.86, 2.2, 0.0], [-1.02, 2.84, -1.7], [-1.04, 2.7, -1.86]], 0.12)).add("steel", tube([[-0.82, 1.9, 0.01], [-0.84, 2.06, 0.0]], 0.15)).add("dark", box(0.9, 0.24, 2.6, 0, 0.8, -0.4, 0.06)).add("dark", cyl("x", 0.13, 1.6, 0, 0.8, 0.55, 14)).add("dark", cyl("x", 0.1, 1.5, 0, 0.48, -1.3, 14));
  // convoyeur et barre de coupe : tablier creusé, pointes, diviseurs profilés
  m.add("steel", side([[1.0, 0.8], [1.02, 1.2], [1.66, 0.92], [1.7, 0.44]], 0.72, 0, 0.05, 0.03)).add("paint", side([[1.52, 0.34], [1.56, 1.02], [1.7, 1.06], [1.78, 0.5], [2.5, 0.3], [2.5, 0.22], [1.7, 0.22]], 2.74, 0, 0.06, 0.03)).add("steel", cyl("x", 0.17, 2.6, 0, 0.56, 1.98, 18)); for (let i = -4; i <= 4; i++) m.add("chrome", `cone(0.035,0.006,0.3,segs=6) | rot(90,0,0) | move${P(i * 0.3, 0.26, 2.6)}`);
  both((s) => { for (let i = 0; i < 4; i++) m.add("chrome", `torus(0.21,0.018,segs=18,rings=4) | rot(0,${f(90 + s * 14)},0) | move${P(s * (0.3 + i * 0.28), 0.56, 1.98)}`); const p = m.tmp(egg(0.075, 0.3, 0.72, s * 1.42, 0.6, 2.1, 18)); m.add("paint", p).add("dark", tube([[s * 1.3, 0.95, 1.66], [s * 1.33, 0.8, 2.2]], 0.045)); });
  m.add("seat", box(0.56, 0.62, 0.14, 0, 2.0, 0.3, 0.06, 3)); plate(m, 1.25, -1.88); wheelRing(m, 2.1, 1.06); driver(m, 1.78, 0.62, [2.14, 1.05]);
  return m;
}

export function sled() {
  const m = new Model("sled");
  both((s) => {
    // patins recourbés d'un seul tenant, montants
    m.add("paint", `sweep(rect2d(0.13,0.07,r=0.025,segs=3), bezier([${[[s * 0.56, 0.05, -2.1], [s * 0.56, 0.05, -0.6], [s * 0.56, 0.02, 0.62], [s * 0.54, 0.5, 1.02], [s * 0.46, 0.84, 0.7], [s * 0.48, 0.86, 0.42]].map((p) => P(...p)).join(",")}], segs=22), up=(0,0,1))`).add("steel", box(0.09, 0.03, 2.1, s * 0.56, 0.015, -0.95, 0.01, 1));
    m.add("wood", curve([[s * 0.48, 0.86, 0.5], [s * 0.52, 0.92, 0], [s * 0.52, 0.94, -0.8], [s * 0.46, 1.2, -1.1], [s * 0.42, 1.55, -1.2]], 0.042, 12)); for (const z of [0.2, -0.35, -0.9]) m.add("wood", tube([[s * 0.56, 0.08, z], [s * 0.51, 0.92, z - 0.04]], 0.04)).add("rope", `torus(0.05,0.018,segs=10,rings=5) | move${P(s * 0.54, 0.42, z - 0.015)}`); m.add("dark", box(0.22, 0.05, 0.72, s * 0.41, 0.13, -1.6, 0.02)); });
  for (let i = 0; i < 5; i++) m.add("plank", box(0.19, 0.05, 1.56, -0.42 + i * 0.21, 0.42, -0.25, 0.02)); m.add("wood", curve([[-0.42, 1.55, -1.2], [-0.3, 1.62, -1.24], [0.3, 1.62, -1.24], [0.42, 1.55, -1.2]], 0.05, 10)).add("wood", tube([[-0.48, 0.64, 0.94], [0.48, 0.64, 0.94]], 0.045)); for (const z of [0.2, -0.9]) m.add("wood", tube([[-0.54, 0.38, z], [0.54, 0.38, z]], 0.045));
  // chargement : grosse toile gonflée, sangles, couverture roulée, lanterne
  const a = m.tmp(egg(0.44, 0.34, 0.6, 0, 0.72, -0.28, 22)), b = m.tmp(box(0.8, 0.42, 1.05, 0, 0.66, -0.28, 0.14, 3)), c = m.tmp(ball(0.24, 0.14, 0.98, -0.1, 14)); m.add("paint", `${b} | smooth_add(${a}, 0.12) | smooth_add(${c}, 0.16) | decimate(ratio=0.3)`);
  for (const z of [-0.6, 0.0]) m.add("cap", curve([[-0.44, 0.44, z], [-0.74, 1.3, z], [0.74, 1.3, z], [0.44, 0.44, z]], 0.04, 14)); m.add("cream", cyl("x", 0.17, 0.84, 0, 1.1, -0.68, 18, 0.04)); both((s) => m.add("wood", `torus(0.172,0.022,segs=16,rings=5) | rot(0,90,0) | move${P(s * 0.25, 1.1, -0.68)}`)); lamp(m, 0, 0.76, 0.96, 0.1);
  driver(m, 1.08, -1.6, [1.6, -1.2], 0.3, "debout"); both((s) => { const h = m.tmp(`tube([${[[s * 0.16, 1.12, -1.6], [s * 0.3, 0.66, -1.5]].map((p) => P(...p)).join(",")}], r=0.14)`), l = m.tmp(`tube([${[[s * 0.3, 0.66, -1.5], [s * 0.38, 0.32, -1.62]].map((p) => P(...p)).join(",")}], r=0.115)`); m.add("jean", `${h} | smooth_add(${l}, 0.1) | decimate(ratio=0.3)`).add("boot", egg(0.115, 0.12, 0.2, s * 0.39, 0.24, -1.56, 14)).add("cream", `torus(0.1,0.035,segs=14,rings=6) | move${P(s * 0.385, 0.36, -1.6)}`); });
  return m;
}

/** Chien de traîneau, sans ses pattes, autour de (0, 0). */
export function husky() {
  const m = new Model("husky"), t = (e) => m.tmp(e);
  const chest = t(egg(0.23, 0.27, 0.27, 0, 0.8, 0.24, 18)), rump = t(egg(0.2, 0.22, 0.26, 0, 0.77, -0.28, 16)), belly = t(egg(0.19, 0.19, 0.4, 0, 0.77, 0, 16)), neck = t(`tube([${P(0, 0.88, 0.32)},${P(0, 1.1, 0.46)}], r=0.17)`), head = t(egg(0.22, 0.2, 0.21, 0, 1.17, 0.5, 18));
  m.add("fur", `${belly} | smooth_add(${chest}, 0.14) | smooth_add(${rump}, 0.14) | smooth_add(${neck}, 0.12) | smooth_add(${head}, 0.09) | decimate(ratio=0.3)`);
  m.add("fur", `sweep(circle2d(0.1,segs=10), bezier([${[[0, 0.86, -0.48], [0, 1.02, -0.74], [0, 1.4, -0.66], [0, 1.38, -0.36], [0, 1.22, -0.34]].map((p) => P(...p)).join(",")}], segs=12), scales=[0.6,1.1,1.2,0.5])`).add("white", egg(0.06, 0.07, 0.08, 0, 1.23, -0.36, 10));
  // poitrail et masque blancs, museau
  const bib = t(egg(0.19, 0.27, 0.16, 0, 0.78, 0.4, 16)), bib2 = t(egg(0.15, 0.16, 0.36, 0, 0.66, 0.08, 14)); m.add("white", `${bib} | smooth_add(${bib2}, 0.1) | decimate(ratio=0.35)`);
  const mask = t(egg(0.185, 0.14, 0.13, 0, 1.12, 0.6, 16)), snout = t(egg(0.095, 0.078, 0.17, 0, 1.08, 0.73, 14)), brow = both((s) => t(egg(0.055, 0.04, 0.03, s * 0.085, 1.265, 0.66, 10))); m.add("white", `${mask} | smooth_add(${snout}, 0.07) | decimate(ratio=0.4)`).add("white", brow[0]).add("white", brow[1]);
  m.add("ink", egg(0.045, 0.036, 0.035, 0, 1.11, 0.895, 10)).add("blush", egg(0.042, 0.014, 0.08, 0, 1.0, 0.82, 8)); both((s) => m.add("fur", `cone(0.095,0.02,0.24,segs=10) | scale(1,0.6,1) | rot(${f(4)},${f(s * 9)},0) | move${P(s * 0.13, 1.4, 0.45)}`).add("blush", `cone(0.055,0.01,0.16,segs=8) | scale(1,0.35,1) | rot(4,${f(s * 9)},0) | move${P(s * 0.13, 1.38, 0.503)}`).add("eye", ball(0.036, s * 0.088, 1.185, 0.695, 10)).add("ink", ball(0.021, s * 0.09, 1.187, 0.718, 8)));
  m.add("cap", `torus(0.225,0.034,segs=20,rings=7) | scale(1,1,1.0) | rot(75,0,0) | move${P(0, 0.88, 0.28)}`).add("cap", `torus(0.225,0.028,segs=20,rings=6) | rot(90,0,0) | move${P(0, 0.77, -0.08)}`).add("cap", tube([[0, 1.05, 0.2], [0, 1.0, -0.08]], 0.026));
  return m;
}

/** Roue, axe en x : pneu à crampons en V, jante ajourée, moyeu, boulons. */
export function wheel(name, r, w, lugs, style) {
  const m = new Model(name), h = w / 2, rim = r * (style === "spoke" ? 0.66 : 0.6);
  m.add("rubber", lathe([[rim, -h * 0.8], [r * 0.78, -h], [r * 0.92, -h * 0.94], [r * 0.985, -h * 0.62], [r, 0], [r * 0.985, h * 0.62], [r * 0.92, h * 0.94], [r * 0.78, h], [rim, h * 0.8], [rim, -h * 0.8]], 0, 0, 0, 30));
  for (let i = 0; i < lugs; i++) for (const s of [-1, 1]) { const a = ((i + (s > 0 ? 0.5 : 0)) / lugs) * 360; m.add("lug", `box(${f(h * 1.02)},${f(r * 0.12)},${f(r * 0.13)}) | bevel(top_rim, ${f(r * 0.03)}, segs=1) | rot(0,0,${f(s * 28)}) | move(${f(s * h * 0.46)},0,${f(r * 1.005)}) | rot(${f(a)},0,0)`); }
  for (const s of [-1, 1]) {
    m.add("hub", lathe([[rim * 0.8, h * 0.3], [rim * 0.86, h * 0.7], [rim * 1.0, h * 0.92], [rim * 1.04, h * 0.86], [rim * 0.98, h * 0.3], [rim * 0.8, h * 0.3]], 0, 0, 0, 26, s));
    if (style === "spoke") { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.add("hub", tube([[s * h * 0.55, 0, 0], [s * h * 0.5, Math.cos(a) * rim * 0.88, Math.sin(a) * rim * 0.88]], r * 0.075)); } m.add("dark", cyl("x", rim * 0.84, 0.02, s * h * 0.2, 0, 0, 20)); }
    else m.add("hub", lathe([[0.001, h * 0.4], [rim * 0.3, h * 0.44], [rim * 0.55, h * 0.24], [rim * 0.84, h * 0.36], [rim * 0.84, h * 0.2], [0.001, h * 0.1], [0.001, h * 0.4]], 0, 0, 0, 24, s));
    m.add("chrome", egg(h * 0.3, r * 0.15, r * 0.15, s * h * 0.55, 0, 0, 14)); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; m.add("chrome", `cyl(${f(r * 0.04)},0.05,segs=6,axis=x) | move${P(s * h * (style === "spoke" ? 0.62 : 0.42), Math.cos(a) * rim * (style === "spoke" ? 0.24 : 0.46), Math.sin(a) * rim * (style === "spoke" ? 0.24 : 0.46))}`); }
  }
  return m;
}
export const all = () => [tractor(), quad(), pickup(), harvester(), sled(), husky(), wheel("wheelBig", 0.92, 0.52, 13, "dish"), wheel("wheelFront", 0.54, 0.38, 11, "dish"), wheel("wheelQuad", 0.52, 0.42, 11, "spoke"), wheel("wheelCar", 0.48, 0.32, 14, "dish")];

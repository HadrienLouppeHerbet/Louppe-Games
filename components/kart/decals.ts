/**
 * Course des engins : les dessins posés sur la carrosserie (graduations, « MFR », afficheur du minibus…), réunis dans une seule image,
 * et l'écran du bureau connecté, qui montre le prénom, le tour et la place. Places dans l'image : MARKS (sculpted.ts).
 */
import * as THREE from "three";
import { MARKS } from "./sculpted";

type Pen = CanvasRenderingContext2D;
export const SHEET = 1024;
const FONT = '"Baloo 2", system-ui, sans-serif';
const word = (s: string, color: string, size = 0.95, edge?: string) => (c: Pen, w: number, h: number) => { c.font = `800 ${h * size}px ${FONT}`; if (edge) { c.strokeStyle = edge; c.lineWidth = h * 0.12; c.lineJoin = "round"; c.strokeText(s, w / 2, h * 0.56, w * 0.94); } c.fillStyle = color; c.fillText(s, w / 2, h * 0.56, w * 0.94); };
/** graduations : centimètres numérotés, demis et millimètres */
const ticks = (n: number, color: string) => (c: Pen, w: number, h: number) => {
  const m = h * 0.14, s = (w - 2 * m) / (n * 10); c.fillStyle = color; c.font = `800 ${h * 0.44}px ${FONT}`;
  for (let i = 0; i <= n * 10; i++) c.fillRect(m + i * s - (i % 10 ? 1 : 1.75), 0, i % 10 ? 2 : 3.5, h * (i % 10 ? (i % 5 ? 0.22 : 0.33) : 0.46));
  for (let i = 0; i <= n; i++) c.fillText(String(i), m + i * 10 * s + (i ? 0 : 5), h * 0.76);
};
const DRAW: Record<string, (c: Pen, w: number, h: number) => void> = {
  cm: ticks(12, "#2a2118"), cmBlanc: ticks(8, "#ffffff"),
  degres(c, w) {
    const R = w / 2; c.translate(R, R); c.fillStyle = "#fff"; c.font = `800 ${R * 0.12}px ${FONT}`;
    for (let a = 0; a <= 180; a += 2) { c.save(); c.rotate((-a * Math.PI) / 180); c.fillRect(R * (a % 10 ? 0.935 : 0.885), a % 10 ? -1 : -1.75, R * (a % 10 ? 0.05 : 0.1), a % 10 ? 2 : 3.5); c.restore(); }
    for (let a = 10; a < 180; a += 20) { c.save(); c.rotate((-a * Math.PI) / 180); c.translate(R * 0.79, 0); c.rotate(Math.PI / 2); c.fillText(String(a), 0, 0); c.restore(); }
  },
  mfrBlanc: word("MFR", "#fff", 1.05), mfrVert: word("MFR", "#1f7a4d", 1.05), mfrHb: word("MFR HB", "#fff", 0.95, "#3a2606"), transport: word("TRANSPORT SCOLAIRE", "#fff", 0.62), scolaire: word("SCOLAIRE", "#ffb01c"), elevage: word("ÉLEVAGE CANIN", "#fff", 0.8),
  // panneau « passage d'enfants »
  enfants(c, w, h) {
    c.strokeStyle = c.fillStyle = "#15181c"; c.lineCap = "round";
    for (const [x, z] of [[0.32, 1], [0.68, 0.84]]) { const X = (d: number) => w * (x + d), Y = (v: number) => h * (1 - v * z); c.lineWidth = w * 0.075 * z; c.beginPath(); c.arc(X(0), h * (1 - 0.8 * z), w * 0.09 * z, 0, 7); c.fill(); c.beginPath(); c.moveTo(X(0), Y(0.62)); c.lineTo(X(0), Y(0.36)); c.lineTo(X(-0.09), Y(0.08)); c.moveTo(X(0), Y(0.36)); c.lineTo(X(0.09), Y(0.08)); c.moveTo(X(-0.14), Y(0.42)); c.lineTo(X(0), Y(0.58)); c.lineTo(X(0.14), Y(0.42)); c.stroke(); }
  },
  patte(c, w, h) { c.fillStyle = "#ff7a1f"; for (const [x, y, a, b, r] of [[0.5, 0.68, 0.23, 0.2, 0], [0.17, 0.44, 0.09, 0.13, -0.4], [0.38, 0.24, 0.095, 0.15, -0.1], [0.62, 0.24, 0.095, 0.15, 0.1], [0.83, 0.44, 0.09, 0.13, 0.4]]) { c.beginPath(); c.ellipse(x * w, y * h, a * w, b * h, r, 0, 7); c.fill(); } },
  graphique(c, w, h) { c.fillStyle = "#e8f4ff"; c.fillRect(0, 0, w, h); c.fillStyle = "#1f6fd6"; c.fillRect(0, 0, w, h * 0.2); c.fillStyle = "#ff7a1f"; for (let i = 0; i < 4; i++) c.fillRect(w * (0.12 + i * 0.2), h * (0.85 - i * 0.13), w * 0.13, h * (0.05 + i * 0.13)); },
  cahier(c, w, h) { c.fillStyle = "#7aa7d8"; for (let i = 1; i < 11; i++) c.fillRect(0, (i * h) / 11, w, 2); c.fillStyle = "#e05548"; c.fillRect(w * 0.2, 0, 2, h); },
};
const redraw = (texture: THREE.CanvasTexture, draw: (c: Pen) => void) => { const c = (texture.image as HTMLCanvasElement).getContext("2d")!; c.textAlign = "center"; c.textBaseline = "middle"; draw(c); texture.needsUpdate = true; };
function sheet(w: number, h: number) { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** redessine une fois la police du site chargée */
const withFont = (go: () => void) => { go(); document.fonts?.load(`800 40px ${FONT}`).then(go, () => {}); };

/** l'image commune à tous les engins */
export function marks(): THREE.CanvasTexture {
  const t = sheet(SHEET, SHEET);
  withFont(() => redraw(t, (c) => { c.clearRect(0, 0, SHEET, SHEET); for (const [key, [x, y, w, h]] of Object.entries(MARKS)) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); DRAW[key](c, w, h); c.restore(); } }));
  return t;
}

export type Panel = { texture: THREE.CanvasTexture; /** prénom, tour (« Tour 2 / 3 »), place */ write: (name: string, lap: string, place: number, en: boolean) => void };
/** écran du bureau connecté */
export function panel(): Panel {
  const W = 512, H = 284, texture = sheet(W, H); let shown = "";
  return {
    texture,
    write(name, lap, place, en) {
      const key = [name, lap, place, en].join("|"); if (key === shown) return; shown = key;
      withFont(() => key === shown && redraw(texture, (c) => {
        const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1c62c9"); g.addColorStop(1, "#0f3f8c"); c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = "#fff"; c.font = `800 92px ${FONT}`; c.fillText(name, W * 0.31, H * 0.4, W * 0.54); c.font = `700 54px ${FONT}`; c.fillText(lap, W * 0.31, H * 0.76, W * 0.54);
        c.fillStyle = "#ffc21c"; c.beginPath(); c.arc(W * 0.79, H * 0.5, H * 0.38, 0, 7); c.fill(); c.fillStyle = "#0f3f8c"; c.font = `800 150px ${FONT}`; c.fillText(String(place), W * 0.76, H * 0.55); c.font = `800 48px ${FONT}`; c.fillText(en ? ["st", "nd", "rd"][place - 1] ?? "th" : place === 1 ? "er" : "e", W * 0.875, H * 0.36);
      }));
    },
  };
}

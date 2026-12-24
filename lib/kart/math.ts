/**
 * Trigonométrie maison : seulement + − × ÷, sqrt et floor, qui donnent exactement le même résultat dans tous les navigateurs
 * et sur le serveur (Math.sin et Math.atan2, non). Le serveur peut donc rejouer une course au centième près.
 */
const PI = Math.PI, TAU = 2 * PI;
export function sin(a: number): number {
  let x = a - Math.floor(a / TAU + 0.5) * TAU;
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - (q / 156) * (1 - q / 210)))))));
}
export const cos = (a: number) => sin(a + PI / 2);
export const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y);
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x), ay = Math.abs(y), big = Math.max(ax, ay);
  if (big === 0) return 0;
  let t = Math.min(ax, ay) / big;
  for (let i = 0; i < 2; i++) t = t / (1 + Math.sqrt(1 + t * t)); // angle divisé par 4 : la série converge vite
  const q = t * t;
  let a = 4 * t * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q / 15)))))));
  if (ay > ax) a = PI / 2 - a;
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

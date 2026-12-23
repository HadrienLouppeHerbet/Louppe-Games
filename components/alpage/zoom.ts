"use client";
/**
 * Terres d'Alpage : agrandir et déplacer la carte seule (deux doigts, molette, boutons), sans toucher au reste de l'écran.
 * La position est écrite directement dans le style : pas de rendu React pendant le geste.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const MAX = 4;
/** plateau : cadre de 10,6 × 9,8 centré sur (0, 0) (viewBox de Board.tsx) */
const VB = { w: 10.6, h: 9.8 };

export function useMapZoom() {
  const layer = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const v = useRef({ z: 1, x: 0, y: 0 });

  const put = useCallback((z: number, x: number, y: number, smooth = false) => {
    const el = layer.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    z = Math.min(MAX, Math.max(1, z));
    if (z < 1.02) z = 1;
    // la carte couvre toujours toute sa zone
    x = Math.min(0, Math.max(w * (1 - z), x));
    y = Math.min(0, Math.max(h * (1 - z), y));
    v.current = { z, x, y };
    el.style.transition = smooth ? "transform .22s ease-out" : "none";
    el.style.transform = z === 1 ? "" : `translate(${x}px, ${y}px) scale(${z})`;
    setZoomed(z > 1);
  }, []);
  /** agrandit autour d'un point de la zone (px) */
  const at = useCallback((k: number, px: number, py: number, smooth = false) => {
    const { z, x, y } = v.current, n = Math.min(MAX, Math.max(1, z * k)), r = n / z;
    put(n, px - (px - x) * r, py - (py - y) * r, smooth);
  }, [put]);

  useEffect(() => {
    if (!box) return;
    const pts = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number } | null = null;
    let moved = false;
    const local = (e: { clientX: number; clientY: number }) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!pts.size) moved = false;
      pts.set(e.pointerId, local(e));
      start = local(e);
    };
    const move = (e: PointerEvent) => {
      const old = pts.get(e.pointerId);
      if (!old) return;
      const p = local(e);
      if (pts.size === 1) {
        // un petit tremblement reste un toucher
        if (!moved && start && Math.hypot(p.x - start.x, p.y - start.y) < 9) return;
        if (v.current.z > 1) {
          if (!moved) { moved = true; box.setPointerCapture(e.pointerId); }
          put(v.current.z, v.current.x + p.x - old.x, v.current.y + p.y - old.y);
        }
      } else if (pts.size === 2) {
        moved = true;
        const o = [...pts].find(([id]) => id !== e.pointerId)![1];
        const d0 = Math.hypot(old.x - o.x, old.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y);
        const c0 = { x: (old.x + o.x) / 2, y: (old.y + o.y) / 2 }, c1 = { x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 };
        if (d0 > 5) at(d1 / d0, c0.x, c0.y);
        put(v.current.z, v.current.x + c1.x - c0.x, v.current.y + c1.y - c0.y);
      }
      pts.set(e.pointerId, p);
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
    // un geste n'est pas un clic sur un emplacement
    const click = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };
    const wheel = (e: WheelEvent) => { e.preventDefault(); const p = local(e); at(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), p.x, p.y); };
    // Safari : pas de zoom de la page entière
    const stop = (e: Event) => e.preventDefault();
    const size = new ResizeObserver(() => put(v.current.z, v.current.x, v.current.y));
    size.observe(box);
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    box.addEventListener("click", click, true);
    box.addEventListener("wheel", wheel, { passive: false });
    document.addEventListener("gesturestart", stop);
    return () => {
      size.disconnect();
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      box.removeEventListener("click", click, true);
      box.removeEventListener("wheel", wheel);
      document.removeEventListener("gesturestart", stop);
    };
  }, [box, at, put]);

  return useMemo(() => ({
    layer, zoomed,
    map: { ref: setBox },
    by: (k: number) => { const el = layer.current; if (el) at(k, el.offsetWidth / 2, el.offsetHeight / 2, true); },
    reset: () => put(1, 0, 0, true),
    /** où se trouve un point du plateau à l'écran (ramené au bord de la carte s'il est caché par le zoom) */
    point: (x: number, y: number) => {
      const el = layer.current;
      if (!el || !box) return null;
      const w = el.offsetWidth, h = el.offsetHeight, k = Math.min(w / VB.w, h / VB.h), r = box.getBoundingClientRect(), s = v.current;
      const px = s.x + s.z * (w / 2 + x * k), py = s.y + s.z * (h / 2 + y * k);
      return { x: r.left + Math.min(w - 16, Math.max(16, px)), y: r.top + Math.min(h - 16, Math.max(16, py)) };
    },
  }), [zoomed, box, at, put]);
}

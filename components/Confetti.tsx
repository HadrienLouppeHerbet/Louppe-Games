"use client";
/**
 * Confettis de victoire : une explosion depuis `origin` (ex. la couronne du vainqueur), puis les confettis
 * retombent en virevoltant sur tout l'écran. Joué une fois au montage ; rien si l'élève a réduit les animations.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

const COLORS = ["#ffd56b", "#ff5a5f", "#4d96ff", "#6bcb77", "#9b5de5", "#ff9f43", "#ffffff", "#f15bb5"];

type Bit = {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; color: string; round: boolean;
  rot: number; vrot: number; tilt: number; vtilt: number; sway: number; phase: number;
};

export default function Confetti({ origin, count = 220, duration = 7000 }: { origin?: RefObject<HTMLElement | null>; count?: number; duration?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // rendu dans <body> : un parent avec flou (backdrop-filter) enfermerait le canevas « fixed » dans son cadre
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);

  useEffect(() => {
    if (!host) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // point de départ : le centre de l'élément visé, sinon le haut du milieu de l'écran
    const box = origin?.current?.getBoundingClientRect();
    const ox = box ? box.left + box.width / 2 : window.innerWidth / 2;
    const oy = box ? box.top + box.height / 2 : window.innerHeight * 0.3;
    const power = Math.min(1.4, Math.max(0.8, window.innerHeight / 700));
    const bits: Bit[] = Array.from({ length: count }, () => {
      // cône vers le haut, un peu plus large que vertical
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.25;
      const speed = (7 + Math.random() * 13) * power;
      const round = Math.random() < 0.25;
      return {
        x: ox, y: oy,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        w: round ? 7 : 6 + Math.random() * 6, h: round ? 7 : 10 + Math.random() * 8,
        color: COLORS[Math.floor(Math.random() * COLORS.length)], round,
        rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.3,
        tilt: Math.random() * Math.PI * 2, vtilt: 0.08 + Math.random() * 0.12,
        sway: 0.6 + Math.random() * 1.4, phase: Math.random() * Math.PI * 2,
      };
    });

    const start = performance.now();
    let last = start;
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.67); // en « images à 60 i/s »
      last = now;
      const t = now - start;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      // les derniers instants : les confettis s'estompent
      ctx.globalAlpha = t > duration - 1200 ? Math.max(0, (duration - t) / 1200) : 1;
      let alive = 0;
      for (const b of bits) {
        // explosion freinée par l'air, puis chute lente en balançant
        b.vx *= Math.pow(0.965, dt);
        b.vy = Math.min(b.vy * Math.pow(0.985, dt) + 0.28 * dt, 2.6 + b.sway);
        b.x += (b.vx + Math.sin(t / 380 + b.phase) * b.sway * 0.6) * dt;
        b.y += b.vy * dt;
        b.rot += b.vrot * dt;
        b.tilt += b.vtilt * dt;
        if (b.y > window.innerHeight + 20) continue;
        alive++;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        if (b.round) {
          ctx.beginPath();
          ctx.ellipse(0, 0, b.w / 2, (b.h / 2) * Math.abs(Math.cos(b.tilt)) + 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // le papier tourne sur lui-même : sa hauteur visible varie
          const h = b.h * Math.abs(Math.cos(b.tilt)) + 1;
          ctx.fillRect(-b.w / 2, -h / 2, b.w, h);
        }
        ctx.restore();
      }
      if (alive && t < duration) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
    // une seule fois, une fois le canevas dans la page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  return host ? createPortal(<canvas ref={ref} className="confetti-canvas" aria-hidden="true" />, host) : null;
}

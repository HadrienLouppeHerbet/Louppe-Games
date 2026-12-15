"use client";
/** Feu d'artifice plein écran : des fusées montent et éclatent en gerbes colorées. Rien si l'élève a réduit les animations. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const COLORS = ["#ffd56b", "#ff5a5f", "#4d96ff", "#6bcb77", "#c77dff", "#ff9f43", "#ffffff", "#f15bb5"];
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Rocket = { x: number; y: number; vx: number; vy: number; top: number; color: string };

export default function Fireworks({ duration = 9000 }: { duration?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);

  useEffect(() => {
    if (!host) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    const resize = () => {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    const launch = () => {
      const x = W * (0.15 + Math.random() * 0.7);
      const top = H * (0.12 + Math.random() * 0.3);
      rockets.push({ x, y: H + 10, vx: (Math.random() - 0.5) * 2, vy: -Math.sqrt(2 * 0.12 * (H - top)), top, color: pick() });
    };
    const burst = (r: Rocket) => {
      const n = 70 + Math.floor(Math.random() * 50);
      const power = 2.5 + Math.random() * 3 * Math.min(1.5, W / 700);
      const second = Math.random() < 0.4 ? pick() : r.color;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
        const s = power * (0.6 + Math.random() * 0.4);
        const max = 55 + Math.random() * 35;
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, color: i % 3 ? r.color : second, size: 1.6 + Math.random() * 1.4 });
      }
    };

    const start = performance.now();
    let last = start, next = 0, raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      const t = now - start;
      if (t < duration - 1800 && t >= next) { launch(); if (Math.random() < 0.35) launch(); next = t + 350 + Math.random() * 450; }
      // les traînées s'effacent peu à peu (le fond reste transparent)
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, 0.22 * dt)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 0.12 * dt;
        ctx.fillStyle = "#ffe9b0";
        ctx.beginPath(); ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2); ctx.fill();
        if (r.vy >= -0.5 || r.y <= r.top) { burst(r); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.vx *= Math.pow(0.97, dt); s.vy = s.vy * Math.pow(0.97, dt) + 0.05 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1, s.life / (s.max * 0.5));
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (t < duration || rockets.length || sparks.length) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  return host ? createPortal(<canvas ref={ref} className="ch-fireworks" aria-hidden="true" />, host) : null;
}

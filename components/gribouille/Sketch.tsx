"use client";
/** Feuille de dessin : le dessinateur trace et envoie par petits bouts, les autres voient les traits arriver. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, loadCreds } from "@/lib/client";
import { applyOp, COLORS, H, SIZES, W, type Op, type Stroke } from "@/lib/gribouille/drawing";
import { useLang } from "@/lib/i18n";

/** L'affiche scotchée sur la palissade. */
export const Paper = ({ children, className = "" }: { children?: React.ReactNode; className?: string }) => <div className={`gb-paper ${className}`}>{children}<i /><i /><i /><i /></div>;

const DOTS = [6, 12, 20, 30];
const SCALE = 1.5, SEND_MS = 350, READ_MS = 600;
const NAMES: [string, string][] = [["noir", "black"], ["blanc", "white"], ["gris", "grey"], ["rouge", "red"], ["orange", "orange"], ["jaune", "yellow"], ["vert", "green"], ["vert clair", "light green"], ["bleu", "blue"], ["bleu clair", "light blue"], ["violet", "purple"], ["rose", "pink"], ["marron", "brown"], ["beige", "beige"]];

function line(c: CanvasRenderingContext2D, s: Stroke, from = 0) {
  c.strokeStyle = COLORS[s.color]; c.lineWidth = SIZES[s.size]; c.lineCap = c.lineJoin = "round";
  c.beginPath(); c.moveTo(s.pts[from], s.pts[from + 1]);
  if (s.pts.length <= from + 2) c.lineTo(s.pts[from] + 0.01, s.pts[from + 1]);
  for (let i = from + 2; i < s.pts.length; i += 2) c.lineTo(s.pts[i], s.pts[i + 1]);
  c.stroke();
}
/** un ordre par point, pour rejouer le trait en douceur */
const explode = (o: Op): Op[] => {
  if (o[0] > 1) return [o];
  const from = o[0] === 0 ? 3 : 1, out: Op[] = [o.slice(0, from + 2)];
  for (let i = from + 2; i < o.length; i += 2) out.push([1, o[i], o[i + 1]]);
  return out;
};

export default function Sketch({ roomId, k, live = false, mine = false, className = "" }: { roomId: string; k: string; live?: boolean; mine?: boolean; className?: string }) {
  const { t } = useLang();
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ k: "", list: [] as Stroke[], n: 0, queue: [] as Op[], buf: [] as Op[], ready: false });
  const [color, setColor] = useState(0), [size, setSize] = useState(1), [err, setErr] = useState<string | null>(null);

  const all = useCallback(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    st.current.list.forEach((s) => line(c, s));
  }, []);
  const put = useCallback((o: Op) => {
    const s = st.current, c = ref.current?.getContext("2d");
    applyOp(s.list, o);
    const last = s.list[s.list.length - 1];
    if (o[0] > 1) all();
    else if (c && last) line(c, last, o[0] === 0 ? 0 : Math.max(0, last.pts.length - o.length - 1));
  }, [all]);

  // lecture (et reprise après un rechargement de page)
  useEffect(() => {
    const s = st.current;
    if (s.k !== k) Object.assign(s, { k, list: [], n: 0, queue: [], buf: [], ready: false });
    all(); setErr(null);
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      try {
        const first = !s.ready, d = await api<{ n: number; ops: Op[] }>(`/api/gribouille/rooms/${roomId}/draw?k=${k}&from=${s.n}`);
        if (stop) return;
        s.n += d.ops.length; s.ready = true;
        if (first) { d.ops.forEach((o) => applyOp(s.list, o)); all(); } else s.queue.push(...d.ops.flatMap(explode));
        if (mine || !live) return;
      } catch { if (stop) return; }
      timer = setTimeout(read, READ_MS);
    };
    if (!mine || !s.ready) read();
    let raf = 0;
    const play = () => {
      const q = s.queue;
      if (q.length) q.splice(0, q.length > 1500 ? q.length : Math.ceil(q.length / 22)).forEach(put);
      raf = requestAnimationFrame(play);
    };
    if (!mine) raf = requestAnimationFrame(play);
    return () => { stop = true; clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [roomId, k, live, mine, all, put]);

  // envoi
  useEffect(() => {
    if (!mine || !live) return;
    const s = st.current;
    let busy = false;
    const i = setInterval(async () => {
      if (busy || !s.ready || !s.buf.length) return;
      busy = true;
      const ops: Op[] = []; let size = 0;
      while (s.buf.length && ops.length < 300 && size < 2500) { const o = s.buf.shift()!; ops.push(o); size += o.length; }
      try {
        const c = loadCreds("gribouille", roomId);
        const d = await api<{ n: number }>(`/api/gribouille/rooms/${roomId}/draw`, { body: { pid: c?.pid, token: c?.token, k, base: s.n, ops } });
        if (s.k === k) s.n = d.n;
        setErr(null);
      } catch (e) {
        // coupure : on renverra ; refus du serveur : le tour est fini
        if ((e as { status?: number }).status !== 400) { if (s.k === k) s.buf.unshift(...ops); } else setErr((e as Error).message);
      } finally { busy = false; }
    }, SEND_MS);
    return () => clearInterval(i);
  }, [roomId, k, live, mine]);

  const pen = useRef(false), can = mine && live;
  const emit = (o: Op) => {
    const s = st.current, last = s.buf[s.buf.length - 1];
    put(o);
    // les points d'un même trait voyagent ensemble
    if (o[0] === 1 && last && last[0] <= 1 && last.length < 2000) last.push(o[1], o[2]); else s.buf.push([...o]);
  };
  const at = (e: { clientX: number; clientY: number }) => {
    const b = ref.current!.getBoundingClientRect(), fit = (v: number, max: number) => Math.max(-20, Math.min(max + 20, Math.round(v)));
    return [fit(((e.clientX - b.left) / b.width) * W, W), fit(((e.clientY - b.top) / b.height) * H, H)];
  };
  const down = (e: React.PointerEvent) => {
    if (!can || !st.current.ready || e.button > 0 || pen.current) return;
    e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); pen.current = true;
    emit([0, color, size, ...at(e)]);
  };
  const move = (e: React.PointerEvent) => {
    if (!can || !pen.current) return;
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const v of evs.length ? evs : [e.nativeEvent]) {
      const [x, y] = at(v), p = st.current.list[st.current.list.length - 1]?.pts;
      if (p && Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) >= 3) emit([1, x, y]);
    }
  };
  const up = () => { pen.current = false; };

  return (
    <div className={`gb-sketch ${className}`}>
      <Paper><canvas ref={ref} width={W * SCALE} height={H * SCALE} className={can ? "draw" : ""} aria-label={t("Dessin", "Drawing")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></Paper>
      {can && (
        <div className="gb-tools">
          <div className="gb-colors" role="radiogroup" aria-label={t("Couleur", "Colour")}>
            {COLORS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={color === i} aria-label={i === 1 ? t("gomme", "eraser") : t(...NAMES[i])} title={i === 1 ? t("gomme", "eraser") : t(...NAMES[i])} className={color === i ? "on" : ""} style={{ "--i": i } as React.CSSProperties} onClick={() => setColor(i)} />)}
          </div>
          <div className="gb-sizes">
            {SIZES.map((v, i) => <button key={v} type="button" aria-pressed={size === i} aria-label={t(`Épaisseur ${i + 1}`, `Size ${i + 1}`)} className={size === i ? "on" : ""} onClick={() => setSize(i)}><i style={{ width: DOTS[i], height: DOTS[i], background: color === 1 ? "#fff" : COLORS[color] }} /></button>)}
            <button type="button" aria-label={t("Annuler le dernier trait", "Undo last stroke")} onClick={() => { if (!pen.current && st.current.list.length) emit([2]); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4" /><path d="M4 9h10a5 5 0 0 1 0 10H9" /></svg></button>
            <button type="button" aria-label={t("Tout effacer", "Clear all")} onClick={() => { if (!pen.current && st.current.list.length) emit([3]); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg></button>
          </div>
        </div>
      )}
      {err && can && <div className="pt-err">{err}</div>}
    </div>
  );
}

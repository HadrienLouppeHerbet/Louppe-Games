"use client";

import { useEffect, useRef, useState } from "react";
import { api, loadCreds } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/mega-splinter/logic";
import { ANCHORS, CHARACTERS, SLUG, VIEW } from "@/lib/mega-splinter/track";

import { loadRaceArt, paintBackground, paintPilot, paintTrack, poseFor, type PilotArt } from "./art";

type Control = "left" | "right" | "jump" | "grapple";
const keys: Record<string, Control> = { ArrowLeft: "left", ArrowRight: "right", Space: "jump", ArrowUp: "jump", KeyX: "grapple" };

export default function Race({ initial, onReplay }: { initial: RoomView; onReplay?: () => Promise<void> }) {
  const { t } = useLang();
  const [room, setRoom] = useState(initial);
  const [disconnected, setDisconnected] = useState(false);
  const [replay, setReplay] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const canvas = useRef<HTMLCanvasElement>(null);
  const snapshot = useRef(initial);
  const held = useRef(new Map<string, Control>());
  const jumpPressed = useRef(false);

  function press(key: string, control: Control) {
    if (control === "jump" && !held.current.has(key)) jumpPressed.current = true;
    held.current.set(key, control);
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const control = keys[e.code];
      if (!control || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest("input,textarea,select,button")))) return;
      e.preventDefault();
      press(e.code, control);
    };
    const up = (e: KeyboardEvent) => { held.current.delete(e.code); };
    const clear = () => { held.current.clear(); jumpPressed.current = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, []);

  useEffect(() => {
    const url = `/api/${SLUG}/rooms/${initial.id}`;
    const creds = loadCreds(SLUG, initial.id);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function exchange() {
      const current = snapshot.current;
      const player = current.players.find((p) => p.id === current.me?.id);
      const active = !!creds && current.phase === "racing" && player && !player.eliminated && !document.hidden;
      if (current.phase === "end" || current.phase === "lobby") return;
      try {
        const controls = new Set(held.current.values());
        const edge = jumpPressed.current;
        if (active) jumpPressed.current = false;
        const { room: next } = active
          ? await api<{ room: RoomView }>(`${url}/action`, { body: {
            ...creds, action: "input", match: current.match, round: current.round, direction: Number(controls.has("right")) - Number(controls.has("left")),
            jump: controls.has("jump"), jumpPressed: edge, grapple: controls.has("grapple"),
          } })
          : await api<{ room: RoomView }>(url + (creds ? `?pid=${creds.pid}&token=${creds.token}` : ""));
        if (stopped) return;
        snapshot.current = next;
        setRoom(next);
        setDisconnected(false);
      } catch {
        if (!stopped) setDisconnected(true);
      }
      if (!stopped) timer = setTimeout(exchange, document.hidden ? 1000 : 140);
    }
    void exchange();
    return () => { stopped = true; clearTimeout(timer); };
  }, [initial.id]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let last = 0;
    let round = -1;
    let camera = snapshot.current.camera;
    const art = loadRaceArt();
    const poses = new Map<string, PilotArt>();
    const positions = new Map<string, { x: number; y: number }>();
    function paint(time: number) {
      if (!ctx) return;
      const state = snapshot.current;
      const smoothing = 1 - Math.exp(-Math.min(time - last, 60) / 75);
      last = time;
      const ease = (from: number, to: number) => from + (to - from) * smoothing;
      if (round !== state.round) {
        round = state.round;
        camera = state.camera;
        positions.clear();
        poses.clear();
      }
      camera = { x: ease(camera.x, state.camera.x), y: ease(camera.y, state.camera.y) };
      paintBackground(ctx, art, camera);
      ctx.save();
      ctx.translate(VIEW.width / 2 - camera.x, VIEW.height / 2 - camera.y);
      paintTrack(ctx, art);
      const racers = state.players.filter((p) => !p.eliminated);
      for (const [index, player] of racers.entries()) {
        const past = positions.get(player.id) ?? player;
        const x = ease(past.x, player.x);
        const y = ease(past.y, player.y);
        positions.set(player.id, { x, y });
        const color = player.character ? CHARACTERS[player.character].color : "#ffffff";
        const offset = (index - (racers.length - 1) / 2) * 8;
        if (player.hook !== null) {
          const anchor = ANCHORS[player.hook];
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(x + offset, y - 18);
          ctx.lineTo(anchor.x, anchor.y);
          ctx.stroke();
        }
        const pose = poseFor(player, time, poses.get(player.id));
        poses.set(player.id, pose);
        paintPilot(ctx, art, player, pose, time, x + offset, y);
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.font = "bold 13px system-ui";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#10212d";
        const label = player.name.split(" ")[0];
        const labelY = y - 50 - index * 14;
        ctx.strokeText(label, x, labelY, 110);
        ctx.fillText(label, x, labelY, 110);
      }
      ctx.restore();
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []);

  const me = room.players.find((p) => p.id === room.me?.id);
  const leader = room.players.find((p) => p.id === room.leader);
  const winner = room.players.find((p) => p.id === room.winner);
  const controls: [Control, string][] = [["left", "←"], ["right", "→"], ["jump", t("Sauter", "Jump")], ["grapple", t("Grappin", "Grapple")]];

  async function restart() {
    if (!onReplay) return;
    setReplay({ busy: true });
    try {
      await onReplay();
    } catch (error) {
      setReplay({ busy: false, error: (error as Error).message });
    }
  }

  return (
    <section className="stack">
      <div className="row between">
        <b>{t("Manche", "Round")} {room.round}</b>
        {leader && <span>{t("En tête", "Leader")} · {leader.name} · {leader.laps} {t("tour(s)", "lap(s)")}</span>}
      </div>
      <canvas ref={canvas} width={VIEW.width} height={VIEW.height} aria-label={t("Circuit Mega Splinter", "Mega Splinter track")}
        style={{ display: "block", width: "100%", borderRadius: 16, background: "#10212d" }} />
      <div aria-live="polite">
        {room.lastOut && <span>{room.lastOut} · {t("éliminé", "eliminated")} </span>}
        {room.phase === "countdown" && <b>{t("Départ dans", "Starting in")} {Math.max(1, Math.ceil((room.phaseEndsAt - room.serverNow) / 1000))}</b>}
        {room.phase === "end" && <b>{winner ? `${winner.name} ${t("remporte la course !", "wins the race!")}` : t("Course terminée", "Race finished")}</b>}
        {room.phase === "racing" && me?.eliminated && <b>{t("Tu suis la course en spectateur.", "You're spectating.")}</b>}
      </div>
      {onReplay && me && (room.phase === "end" || me.eliminated) && (
        <div className="row">
          <button type="button" className="btn" disabled={replay.busy} onClick={restart}>{t("Rejouer", "Play again")}</button>
          {replay.error && <p className="error">{replay.error}</p>}
        </div>
      )}
      {disconnected && <p className="notice">{t("Reconnexion à la course…", "Reconnecting to the race…")}</p>}
      {me && !me.eliminated && room.phase !== "end" && (
        <div className="row between">
          {controls.map(([control, label]) => (
            <button type="button" className="btn" key={control} style={{ touchAction: "none", flex: "1 0 auto", minHeight: 48 }}
              aria-label={control === "left" ? t("Gauche", "Left") : control === "right" ? t("Droite", "Right") : label}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                press(String(e.pointerId), control);
              }}
              onPointerUp={(e) => held.current.delete(String(e.pointerId))}
              onPointerCancel={(e) => held.current.delete(String(e.pointerId))}
              onLostPointerCapture={(e) => held.current.delete(String(e.pointerId))}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/games/mega-splinter/ui/${control}.png`} alt="" width={28} height={28} style={{ pointerEvents: "none" }} />
              {label}
            </button>
          ))}
        </div>
      )}
      <small className="muted">{t("Clavier · ← → pour courir, Espace pour sauter, X maintenu pour le grappin.", "Keyboard · ← → to run, Space to jump, hold X to grapple.")}</small>
    </section>
  );
}

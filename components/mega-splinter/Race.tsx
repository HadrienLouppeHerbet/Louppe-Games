"use client";

import { useEffect, useRef, useState } from "react";
import { api, loadCreds } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { advance, input, view, type Room, type RoomView } from "@/lib/mega-splinter/logic";
import { ANCHORS, CHARACTERS, SLUG, TRACK, VIEW } from "@/lib/mega-splinter/track";

import { loadRaceArt, paintBackground, paintPilot, prepareTrack, poseFor, type PilotArt } from "./art";

type Control = "left" | "right" | "jump" | "grapple";
const keys: Record<string, Control> = { ArrowLeft: "left", ArrowRight: "right", Space: "jump", ArrowUp: "jump", KeyX: "grapple" };

export default function Race({ initial, localRoom, onReplay }: { initial: RoomView; localRoom?: Room; onReplay?: () => Promise<void> }) {
  const { t } = useLang();
  const [room, setRoom] = useState(initial);
  const [countdown, setCountdown] = useState(initial.phase === "countdown" ? Math.ceil((initial.phaseEndsAt - initial.serverNow) / 1000) : null);
  const [disconnected, setDisconnected] = useState(false);
  const [replay, setReplay] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const canvas = useRef<HTMLCanvasElement>(null);
  const snapshot = useRef(initial);
  const receivedAt = useRef<number | null>(null);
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

  function commands(current: Pick<RoomView, "match" | "round">) {
    const controls = new Set(held.current.values());
    const edge = jumpPressed.current;
    jumpPressed.current = false;
    return {
      match: current.match, round: current.round, direction: Number(controls.has("right")) - Number(controls.has("left")),
      jump: controls.has("jump"), jumpPressed: edge, grapple: controls.has("grapple"),
    };
  }

  useEffect(() => {
    if (localRoom) return;
    const url = `/api/${SLUG}/rooms/${initial.id}`;
    const creds = loadCreds(SLUG, initial.id);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function exchange() {
      const current = snapshot.current;
      const player = current.players.find((p) => p.id === current.me?.id);
      const active = !!creds && current.phase === "racing" && player && !player.eliminated && !document.hidden;
      if (current.phase === "end" || current.phase === "lobby") return;
      const sentAt = performance.now();
      try {
        const { room: next } = active
          ? await api<{ room: RoomView }>(`${url}/action`, { body: {
            ...creds, action: "input", ...commands(current),
          } })
          : await api<{ room: RoomView }>(url + (creds ? `?pid=${creds.pid}&token=${creds.token}` : ""));
        if (stopped) return;
        receivedAt.current = performance.now();
        snapshot.current = next;
        setRoom(next);
        setDisconnected(false);
      } catch {
        if (!stopped) setDisconnected(true);
      }
      if (!stopped) timer = setTimeout(exchange, document.hidden ? 1000 : Math.max(0, 100 - (performance.now() - sentAt)));
    }
    void exchange();
    return () => { stopped = true; clearTimeout(timer); };
  }, [initial.id, localRoom]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let last = 0;
    let lastHud = 0;
    let previousCountdown: number | null | undefined;
    let localNow = Date.now();
    const localPilot = localRoom?.players.find((p) => p.id === initial.me?.id);
    let nextState = snapshot.current;
    let round = -1;
    let camera = snapshot.current.camera;
    const art = loadRaceArt();
    const drawTrack = prepareTrack(art);
    const poses = new Map<string, PilotArt>();
    const positions = new Map<string, { x: number; y: number }>();
    function paint(time: number) {
      if (!ctx) return;
      const elapsed = last ? Math.min(time - last, 32) : 0;
      last = time;
      if (localRoom && localPilot && !document.hidden && localRoom.phase !== "end") {
        localNow += elapsed;
        if (localRoom.phase === "racing" && !localPilot.eliminated) {
          input(localRoom, localPilot, commands(localRoom), localNow);
        }
        if (advance(localRoom, localNow)) {
          const previous = nextState;
          nextState = view(localRoom, localPilot.id, localNow);
          if (previous.phase !== nextState.phase || previous.round !== nextState.round || time - lastHud >= 100) {
            lastHud = time;
            setRoom(nextState);
          }
        }
      }
      const state = localRoom ? nextState : snapshot.current;
      if (receivedAt.current === null) receivedAt.current = time;
      const serverNow = localRoom ? localNow : state.serverNow + Math.max(0, time - receivedAt.current);
      const remaining = state.phaseEndsAt - serverNow;
      const countdownValue = state.phase === "countdown"
        ? Math.max(1, Math.min(3, Math.ceil(remaining / 1000)))
        : state.phase === "racing" && remaining > -650 ? 0 : null;
      if (countdownValue !== previousCountdown) {
        previousCountdown = countdownValue;
        setCountdown(countdownValue);
      }
      const prediction = !localRoom && state.phase === "racing"
        ? Math.min(Math.max(0, time - receivedAt.current), 110) / 1000 : 0;
      const smoothing = localRoom ? 1 : 1 - Math.exp(-elapsed / 45);
      const ease = (from: number, to: number) => from + (to - from) * smoothing;
      if (round !== state.round) {
        round = state.round;
        camera = state.camera;
        positions.clear();
        poses.clear();
      }
      const leader = state.players.find((p) => p.id === state.leader);
      camera = {
        x: ease(camera.x, state.camera.x + (leader?.vx ?? 0) * prediction),
        y: ease(camera.y, state.camera.y + (leader?.vy ?? 0) * prediction),
      };
      paintBackground(ctx, art, camera);
      ctx.save();
      ctx.translate(VIEW.width / 2 - camera.x, VIEW.height / 2 - camera.y);
      drawTrack(ctx);
      const racers = state.players.filter((p) => !p.eliminated);
      for (const [index, player] of racers.entries()) {
        const past = positions.get(player.id) ?? player;
        const projectedX = Math.min(TRACK.right, Math.max(TRACK.left, player.x + player.vx * prediction));
        const yTarget = player.y + player.vy * prediction;
        const x = ease(past.x, projectedX);
        const y = ease(past.y, yTarget);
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
  }, [initial.me?.id, localRoom]);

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
      <div style={{ position: "relative" }}>
        <canvas ref={canvas} width={VIEW.width} height={VIEW.height} aria-label={t("Circuit Mega Splinter", "Mega Splinter track")}
          style={{ display: "block", width: "100%", borderRadius: 16, background: "#10212d" }} />
        {countdown !== null && <div role="status" style={{
          position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center",
          pointerEvents: "none", background: countdown ? "#07111e80" : undefined, borderRadius: 16,
          color: countdown ? "#fff4d8" : "#62f0dc", fontWeight: 900, textShadow: "0 3px 14px #07111e",
        }}>
          {countdown > 0 && <span>{t("Départ dans", "Starting in")}</span>}
          <span style={{ fontSize: "clamp(3rem, 11vw, 8rem)", lineHeight: 1 }}>
            {countdown || t("PARTEZ !", "GO!")}
          </span>
        </div>}
      </div>
      <div aria-live="polite">
        {room.lastOut && <span>{room.lastOut} · {t("éliminé", "eliminated")} </span>}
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

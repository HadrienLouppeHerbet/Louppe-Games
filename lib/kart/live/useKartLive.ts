"use client";
/** Connexion du navigateur aux courses à plusieurs : ticket (Next.js), WebSocket, reconnexion automatique. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { LIVE_PORT } from "@/lib/dogshepherd/live/protocol";
import { RULES } from "@/lib/kart/race";
import { KART_PATH, type ClientMsg, type KartResult, type KartRoom, type KartRoomSummary, type KartStart, type Saved, type ServerMsg } from "./protocol";

type State = { status: "connecting" | "open" | "offline" | "refused"; you: { id: string; name: string } | null; rooms: KartRoomSummary[]; room: KartRoom | null; start: KartStart | null; result: KartResult | null; saved: Saved | null; error: string | null };

function liveUrl() {
  const { protocol, hostname, host, port } = window.location;
  return port === "3000" ? `ws://${hostname}:${LIVE_PORT}${KART_PATH}` : `${protocol === "https:" ? "wss" : "ws"}://${host}${KART_PATH}`;
}

export function useKartLive() {
  const [state, setState] = useState<State>({ status: "connecting", you: null, rooms: [], room: null, start: null, result: null, saved: null, error: null });
  const ws = useRef<WebSocket | null>(null), /** états de la course (20 par seconde) : directement au jeu, sans passer par React */ onSnap = useRef<((b: ArrayBuffer) => void) | null>(null);
  const send = useCallback((m: ClientMsg) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); }, []);

  useEffect(() => {
    let alive = true, retry = 0, timer: ReturnType<typeof setTimeout> | undefined, opening = false;
    const got = (m: ServerMsg) => setState((s) => {
      if (m.t === "welcome") { retry = 0; return { ...s, status: "open", you: m.you, error: null }; }
      if (m.t === "rooms") return { ...s, rooms: m.rooms };
      if (m.t === "room") { const on = m.room && m.room.status !== "lobby"; return { ...s, room: m.room, start: on ? s.start : null, result: on ? s.result : null, saved: on ? s.saved : null }; }
      // reconnexion en pleine course : c'est la même, on ne recharge pas la 3D
      if (m.t === "start") return { ...s, start: s.start?.seed === m.start.seed ? s.start : m.start, result: null, saved: s.start?.seed === m.start.seed ? s.saved : null, error: null };
      if (m.t === "over") return { ...s, result: m.result };
      if (m.t === "saved") return { ...s, saved: m.saved };
      if (m.t === "error") return { ...s, error: m.message };
      return s;
    });
    const later = () => {
      if (!alive) return;
      setState((s) => ({ ...s, status: s.status === "refused" ? "refused" : "offline" }));
      clearTimeout(timer); timer = setTimeout(open, Math.min(5000, 600 * 2 ** retry++));
    };
    const open = async () => {
      if (!alive || opening || ws.current) return;
      opening = true;
      try {
        const { ticket } = await api<{ ticket: string }>("/api/dog-shepherd/live/ticket", { method: "POST" });
        if (!alive) return;
        const sock = new WebSocket(liveUrl()); sock.binaryType = "arraybuffer"; ws.current = sock;
        sock.onopen = () => sock.send(JSON.stringify({ t: "hello", ticket, rules: RULES } satisfies ClientMsg));
        sock.onmessage = (e) => { if (e.data instanceof ArrayBuffer) onSnap.current?.(e.data); else got(JSON.parse(e.data)); };
        sock.onclose = () => { if (ws.current === sock) { ws.current = null; later(); } };
      } catch (e) {
        const code = (e as { status?: number }).status;
        if (code === 401 || code === 403) setState((s) => ({ ...s, status: "refused", error: (e as Error).message })); else later();
      } finally { opening = false; }
    };
    open();
    const wake = () => { if (document.visibilityState === "visible" && !ws.current) { retry = 0; clearTimeout(timer); open(); } };
    document.addEventListener("visibilitychange", wake); window.addEventListener("online", wake);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); window.removeEventListener("online", wake); const s = ws.current; ws.current = null; s?.close(); };
  }, []);

  return { ...state, send, onSnap, clearError: useCallback(() => setState((s) => ({ ...s, error: null })), []) };
}
export type KartLive = ReturnType<typeof useKartLive>;

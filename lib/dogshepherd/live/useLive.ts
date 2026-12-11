"use client";
/**
 * Connexion du navigateur au serveur en direct de Dog Shepherd : ticket (Next.js), WebSocket, reconnexion
 * automatique (réseau coupé, téléphone en veille, serveur redémarré), mesure du temps de réponse.
 * Les états de la partie (15 par seconde) ne passent pas par React : `onSnap` les donne directement au jeu.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { LIVE_PATH, LIVE_PORT, type ClientMsg, type LiveRoom, type LiveRoomSummary, type LiveSnap, type LiveStart, type ServerMsg } from "./protocol.ts";
import type { Game } from "../sim.ts";

export type LiveStatus = "connecting" | "open" | "offline" | "refused";

export type LiveState = {
  status: LiveStatus;
  you: { id: string; name: string } | null;
  rooms: LiveRoomSummary[];
  room: LiveRoom | null;
  start: LiveStart | null;
  over: NonNullable<Game["over"]> | null;
  error: string | null;
};

/** Adresse du serveur : en local (page sur le port 3000), `npm run live` sur le port 3001 ; en ligne, derrière Caddy. */
function liveUrl() {
  const { protocol, hostname, host, port } = window.location;
  if (port === "3000") return `ws://${hostname}:${LIVE_PORT}${LIVE_PATH}/ws`;
  return `${protocol === "https:" ? "wss" : "ws"}://${host}${LIVE_PATH}/ws`;
}

export function useLive() {
  const [state, setState] = useState<LiveState>({ status: "connecting", you: null, rooms: [], room: null, start: null, over: null, error: null });
  const ws = useRef<WebSocket | null>(null);
  /** le jeu s'abonne aux états reçus ; `lastSnap` : le dernier, pour démarrer l'affichage */
  const onSnap = useRef<((s: LiveSnap) => void) | null>(null);
  const lastSnap = useRef<LiveSnap | null>(null);
  /** temps de réponse lissé (ms) */
  const rtt = useRef(120);

  const send = useCallback((m: ClientMsg) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m));
  }, []);

  useEffect(() => {
    let alive = true;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    const onMessage = (m: ServerMsg) => {
      switch (m.t) {
        case "welcome":
          retry = 0;
          return setState((s) => ({ ...s, status: "open", you: m.you, error: null }));
        case "rooms":
          return setState((s) => ({ ...s, rooms: m.rooms }));
        case "room":
          return setState((s) => ({
            ...s, room: m.room,
            // retour à la salle d'attente : la partie précédente est oubliée
            start: m.room && m.room.status !== "lobby" ? s.start : null,
            over: m.room && m.room.status !== "lobby" ? s.over : null,
          }));
        case "start":
          lastSnap.current = null;
          return setState((s) => ({ ...s, start: m.start, over: null, error: null }));
        case "snap":
          lastSnap.current = m.snap;
          onSnap.current?.(m.snap);
          return;
        case "over":
          return setState((s) => ({ ...s, over: m.over }));
        case "pong":
          rtt.current = rtt.current * 0.7 + Math.max(0, performance.now() - m.ts) * 0.3;
          return;
        case "error":
          return setState((s) => ({ ...s, error: m.message }));
      }
    };

    const open = async () => {
      if (!alive) return;
      setState((s) => ({ ...s, status: s.status === "open" ? "offline" : s.status }));
      let ticket: string;
      try {
        ticket = (await api<{ ticket: string }>("/api/dog-shepherd/live/ticket", { method: "POST" })).ticket;
      } catch (e) {
        // pas connecté au site : inutile de réessayer
        if ((e as { status?: number }).status === 401 || (e as { status?: number }).status === 403) {
          setState((s) => ({ ...s, status: "refused", error: (e as Error).message }));
          return;
        }
        return later();
      }
      if (!alive) return;
      const sock = new WebSocket(liveUrl());
      ws.current = sock;
      sock.onopen = () => {
        sock.send(JSON.stringify({ t: "hello", ticket } satisfies ClientMsg));
        sock.send(JSON.stringify({ t: "ping", ts: performance.now() } satisfies ClientMsg));
      };
      sock.onmessage = (e) => {
        try {
          onMessage(JSON.parse(String(e.data)));
        } catch {}
      };
      sock.onclose = () => {
        if (ws.current === sock) ws.current = null;
        later();
      };
    };
    const later = () => {
      if (!alive) return;
      setState((s) => ({ ...s, status: s.status === "refused" ? "refused" : "offline" }));
      clearTimeout(timer);
      timer = setTimeout(open, Math.min(5000, 800 * 2 ** retry++));
    };

    open();
    ping = setInterval(() => {
      if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ t: "ping", ts: performance.now() } satisfies ClientMsg));
    }, 2000);
    // retour sur l'onglet (téléphone sorti de veille) : reconnexion tout de suite si besoin
    const wake = () => {
      if (document.visibilityState === "visible" && !ws.current) {
        retry = 0;
        clearTimeout(timer);
        open();
      }
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearInterval(ping);
      document.removeEventListener("visibilitychange", wake);
      ws.current?.close();
      ws.current = null;
    };
  }, []);

  const clearError = useCallback(() => setState((s) => ({ ...s, error: null })), []);
  return { ...state, send, onSnap, lastSnap, rtt, clearError };
}

export type Live = ReturnType<typeof useLive>;

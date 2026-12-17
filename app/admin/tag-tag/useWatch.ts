"use client";
/**
 * Connexion spectateur au serveur Tag-Tag (formateur) : liste des salles, ou vue du joueur suivi dans une salle.
 * Reconnexion automatique si le serveur redémarre.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { LIVE_PATH, LIVE_PORT } from "@/lib/dogshepherd/live/protocol";
import type { View } from "@/lib/tagtag/game";

export type RoomInfo = {
  code: string;
  map: string;
  phase: View["phase"];
  round: number;
  rounds: number;
  seconds: number;
  cap: number;
  /** salle créée par le formateur : c'est lui qui la lance */
  teacher: boolean;
  players: { n: number; name: string; pts: number; bot: boolean; away: boolean }[];
};
/** Étape de la partie, en clair. */
export const PHASE: Record<RoomInfo["phase"], string> = {
  wait: "Salon (en attente)",
  ready: "Départ imminent",
  play: "Manche en cours",
  break: "Entre deux manches",
  end: "Partie terminée",
};
export type WatchFrame = { room: View; me: number; now: number; stamp: number; watch: RoomInfo };

export function useTagWatch(code: string | null) {
  const socket = useRef<WebSocket | null>(null);
  const [rooms, setRooms] = useState<RoomInfo[] | null>(null);
  const [frame, setFrame] = useState<WatchFrame | null>(null);
  const [status, setStatus] = useState<"connecting" | "ok" | "offline" | "denied">("connecting");
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef(code);
  codeRef.current = code;

  const send = useCallback((m: object) => {
    setError(null);
    if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(m));
  }, []);

  useEffect(() => {
    let alive = true,
      timer = 0;
    async function connect() {
      try {
        const { ticket } = await api<{ ticket: string }>("/api/tag-tag/watch", { method: "POST" });
        if (!alive) return;
        const l = location;
        const ws = (socket.current = new WebSocket(
          (l.protocol === "https:" ? "wss://" : "ws://") + (l.port === "3000" ? l.hostname + ":" + LIVE_PORT : l.host) + LIVE_PATH + "/tag-tag",
        ));
        ws.onopen = () => ws.send(JSON.stringify({ ticket }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.watch === true) {
            setStatus("ok");
            if (codeRef.current) ws.send(JSON.stringify({ t: "watch", code: codeRef.current }));
          }
          if (m.error) setError(m.error);
          if (m.rooms) {
            setRooms(m.rooms);
            setFrame(null);
          }
          if (m.gone) {
            setGone(true);
            setFrame(null);
          }
          if (m.room) {
            setGone(false);
            setFrame({ room: m.room, me: m.me, now: m.now, stamp: performance.now(), watch: m.watch });
          }
        };
        ws.onclose = () => {
          if (!alive) return;
          setStatus("offline");
          timer = window.setTimeout(connect, 1600);
        };
      } catch {
        if (alive) {
          setStatus("denied");
          timer = window.setTimeout(connect, 5000);
        }
      }
    }
    connect();
    return () => {
      alive = false;
      clearTimeout(timer);
      socket.current?.close();
    };
  }, []);

  // salle choisie (ou retour à la liste)
  useEffect(() => {
    setGone(false);
    send({ t: "watch", code });
  }, [code, send]);

  return { rooms, frame, status, gone, error, send };
}

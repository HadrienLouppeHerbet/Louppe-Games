"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { rememberChessSet } from "@/components/chess/chessSet";
import { rememberTheme } from "@/components/theme";
import { setFor } from "@/lib/chess/sets";

/** Langue des messages d'erreur renvoyés par le serveur (mise à jour par LangProvider). */
let apiLang: "en" | "fr" = "fr";
export const setApiLang = (l: "en" | "fr") => {
  apiLang = l;
};

export async function api<T = any>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (apiLang === "en" && data.errorEn) || data.error || `Error ${res.status}`;
    throw Object.assign(new Error(msg), { status: res.status });
  }
  return data as T;
}

/**
 * Fréquences d'interrogation du serveur (ms). Chaque appel compte dans les limites Vercel
 * (requêtes, temps de calcul) et Upstash (transfert) : on ne va pas plus vite que nécessaire.
 */
export const POLL = {
  /** partie en cours */
  play: 2500,
  /** tour d'un robot qui joue en plusieurs étapes */
  bot: 1000,
  /** salle d'attente */
  wait: 4000,
  /** partie terminée */
  done: 6000,
  /** liste des salles */
  list: 5000,
  /** espace formateur : liste des salles */
  admin: 3000,
  /** espace formateur : une salle */
  adminRoom: 2500,
  /** écran de classe projeté */
  screen: 2000,
};

/** Rythme d'interrogation d'une salle selon sa phase. */
export const roomPollMs = (phase?: unknown) => (phase === "lobby" ? POLL.wait : phase === "end" ? POLL.done : POLL.play);

/**
 * Poll `fn` every `ms` milliseconds (paused while the tab is hidden).
 * Returns the latest data, the last error, and a `refresh` function.
 */
export function usePoll<T>(fn: (() => Promise<T>) | null, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const f = fnRef.current;
    if (!f) return;
    const n = ++seq.current;
    try {
      const d = await f();
      if (n === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (n === seq.current) setError(e as Error);
    }
  }, []);

  const enabled = !!fn;
  useEffect(() => {
    if (!enabled) return;
    refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, ms);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, ms, refresh]);

  return { data, error, refresh, setData };
}

export type Session = {
  student: { prenom: string; nom: string; name: string; id?: string; classe?: string; avatar?: import("@/lib/avatar/avatar").AvatarConfig | null; chessSet?: import("@/lib/chess/sets").ChessSet; theme?: import("@/lib/themes").ThemeId; favs?: string[]; mustChange?: boolean } | null;
  admin: boolean;
  /** compte formateur ou élève de la classe Formateur : crée et pilote les salles */
  staff: boolean;
  configured: boolean;
  totp: boolean;
  memoryStore: boolean;
  production: boolean;
};

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(
    () =>
      api<Session>("/api/session")
        .then((s) => {
          // thème du site : celui choisi, sinon (ou si personne n'est connecté) celui par défaut
          rememberTheme(s.student?.theme);
          // thème des pièces d'échecs : celui choisi ; par défaut, classique pour un invité
          if (s.student) rememberChessSet(setFor(s.student));
          setSession(s);
          return s;
        })
        .catch((e) => {
          setError(e.message);
          return null;
        }),
    [],
  );
  useEffect(() => {
    reload();
  }, [reload]);
  return { session, error, reload };
}

/** Le compte admin ne joue pas : sur une page joueur, il est renvoyé vers l'espace admin. */
export function useAdminAway(session: Session | null, to = "/admin") {
  useEffect(() => {
    if (session?.admin) window.location.replace(to);
  }, [session, to]);
}

export async function logout(kind: "eleve" | "formateur") {
  await api(kind === "eleve" ? "/api/session/eleve" : "/api/admin/session", { method: "DELETE" });
  window.location.href = kind === "eleve" ? "/" : "/?formateur=1";
}

export type Creds ={ pid: string; token: string; name?: string };

export const credsKey = (game: string, roomId: string) => `lg:${game}:${roomId}`;

export function loadCreds(game: string, roomId: string): Creds | null {
  try {
    const raw = localStorage.getItem(credsKey(game, roomId));
    return raw ? (JSON.parse(raw) as Creds) : null;
  } catch {
    return null;
  }
}

export function saveCreds(game: string, roomId: string, c: Creds | null) {
  try {
    if (c) localStorage.setItem(credsKey(game, roomId), JSON.stringify(c));
    else localStorage.removeItem(credsKey(game, roomId));
  } catch {}
}

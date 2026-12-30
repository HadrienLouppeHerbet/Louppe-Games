import { WebSocketServer, type WebSocket } from "ws";
import { randomInt } from "node:crypto";
import { readTicket, type TicketUser } from "../dogshepherd/live/ticket.ts";
import { dress, LOCK, ready, shorten, step, view, type Input, type Model, type Room, type Player, animals } from "./game.ts";
import { DEFAULT_MAP, MAPS } from "./maps/index.ts";
import { botInput } from "./bots.ts";
import { recordTagGame } from "./record.ts";
import { TEACHER_CAP } from "./rules.ts";

/**
 * `v` : version du navigateur (2 : garde la liste des joueurs d'un envoi à l'autre ; 3 : états courts, voir `feed`) ;
 * `got` : heure du dernier état qu'il dit avoir reçu ; `sent` : dernier envoi ; `full` : dernier état complet (`key` : pour quelle manche).
 */
type Session = { user: TicketUser; ws: WebSocket; room?: Room; p?: Player; v?: number; got?: number; sent?: number; full?: number; key?: string };
/** états complets pendant une manche (points de tous) : un par seconde, des états courts entre deux */
const FULL_MS = 1000;
/** appareil en retard de plus de LATE_MS sur les états envoyés (wifi saturé) : un envoi toutes les SLOW_MS, pour ne pas empiler */
const LATE_MS = 700, SLOW_MS = 400;
/** à partir de ce nombre de joueurs, la liste (noms, points) n'est envoyée que 4 fois par seconde ; les positions, 20 fois */
const SLIM_FROM = 13;
/** joueur déconnecté : sa place est gardée 20 s (la partie attend), 2 min dans une salle du formateur (la partie continue) */
const AWAY_MS = 20_000, AWAY_TEACHER_MS = 120_000;
/** salle du formateur : le chat déconnecté passe son rôle après ce délai ; sans aucun joueur, la salle ferme après 30 min */
const CAT_AWAY_MS = 3000, EMPTY_MS = 30 * 60_000;
const MAX_TEACHER_ROOMS = 10;
/**
 * Formateur spectateur (espace formateur, écran de classe) : il ne joue pas et ne prend pas de place.
 * Sans salle : il reçoit la liste de toutes les salles ; avec une salle, la vue du joueur suivi (`follow`),
 * exactement ce que ce joueur voit (mêmes murs, même champ de vision).
 */
type Watcher = { ws: WebSocket; code?: string; follow: number };
/** Ticket de spectateur : signé par le site pour un formateur seulement (app/api/tag-tag/watch). */
export const isWatchTicket = (u: TicketUser) => u.staff && u.id.startsWith("watch:");

/** Résumé d'une salle pour l'espace formateur. */
export const roomSummary = (r: Room) => ({
  code: r.code,
  map: r.map,
  phase: r.phase,
  round: r.round,
  rounds: r.rounds,
  seconds: r.seconds,
  cap: r.cap,
  teacher: !!r.teacher,
  players: r.players.map((p) => ({ n: p.n, name: p.name, pts: p.pts, bot: !!p.bot, away: !!p.away })),
});

/** Première place libre (0, 1, 2…). */
const freeSeat = (r: Room) => {
  let n = 0;
  while (r.players.some((p) => p.n === n)) n++;
  return n;
};
const validGame = (m: { rounds?: unknown; seconds?: unknown; map?: unknown }) =>
  [1, 3, 5, 7].includes(m.rounds as number) && [30, 60, 90, 120].includes(m.seconds as number) && (m.map === undefined || !!MAPS.get(m.map as string)?.playable);

/** Ajoute un robot à la première place libre (salon de test ou onglet « Robots »). */
function addBot(r: Room) {
  const n = freeSeat(r);
  const k = r.players.filter((p) => p.bot).length + 1;
  const bot: Player = { n, name: "Robot " + k, x: 0, y: 0, z: "", j: 0, pts: 0, away: 0, bot: true };
  r.players.push(bot);
  dress(r.players, bot, randomInt(2) as Model);
}
export function tagServer() {
  const server = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const rooms = new Map<string, Room>(),
    users = new Map<string, Session>(),
    watchers = new Set<Watcher>(),
    controls = new WeakMap<Room, Map<number, Input>>(),
    /** place du joueur → identifiant de compte, pour les points de fin de partie (jamais envoyé aux navigateurs) */
    accounts = new WeakMap<Room, Map<number, string>>(),
    /** salle du formateur sans joueur : depuis quand */
    empty = new WeakMap<Room, number>();
  const send = (ws: WebSocket, data: unknown) => {
    if (ws.readyState === 1 && ws.bufferedAmount < 64000) ws.send(JSON.stringify(data));
  };
  function leave(s: Session) {
    const r = s.room,
      p = s.p;
    if (!r || !p) return;
    controls.get(r)?.delete(p.n);
    r.players = r.players.filter((q) => q !== p);
    // l'hôte est toujours un humain (le premier de la liste) ; plus d'humain : la salle ferme
    r.players.sort((a, b) => Number(!!a.bot) - Number(!!b.bot));
    if (!r.teacher && (!r.players.length || r.players[0].bot)) rooms.delete(r.code);
    else if (r.phase !== "wait" && r.phase !== "end") {
      if (r.players.length < 2) {
        r.phase = "wait";
        r.round = 0;
        for (const q of r.players) q.pts = 0;
      } else if (r.cat === p.n) {
        r.cat = r.players.find((q) => !q.away)?.n ?? r.players[0].n;
        r.lock = Date.now() + 1450;
      }
    }
    s.room = undefined;
    s.p = undefined;
  }
  /** nouvelle salle vide, avec un code libre */
  function open(m: { cap: number; rounds: number; seconds: number; map?: string }): Room {
    let code;
    do {
      code = String(randomInt(10000, 100000));
    } while (rooms.has(code));
    const room: Room = { code, map: m.map ?? DEFAULT_MAP, cap: m.cap, rounds: m.rounds, seconds: m.seconds, players: [], phase: "wait", round: 0, cat: -1, until: 0, lock: 0, first: 0 };
    rooms.set(code, room);
    controls.set(room, new Map());
    return room;
  }
  function toLobby(r: Room) {
    r.phase = "wait";
    r.round = 0;
    for (const p of r.players) p.pts = 0;
  }
  /** Salles du formateur : il les crée, les lance, les remet en attente et les ferme depuis son espace. */
  function teach(w: Watcher, m: { t?: unknown; code?: unknown; cap?: unknown; rounds?: unknown; seconds?: unknown; map?: unknown }, now: number) {
    if (m.t === "create") {
      if (!Number.isInteger(m.cap) || (m.cap as number) < 2 || (m.cap as number) > TEACHER_CAP || !validGame(m)) return;
      if ([...rooms.values()].filter((r) => r.teacher).length >= MAX_TEACHER_ROOMS) return send(w.ws, { error: `Déjà ${MAX_TEACHER_ROOMS} salles de formateur ouvertes : ferme-en une.` });
      const room = open(m as { cap: number; rounds: number; seconds: number; map?: string });
      room.teacher = true;
      return;
    }
    const r = typeof m.code === "string" ? rooms.get(m.code) : undefined;
    if (!r?.teacher) return;
    if (m.t === "start" && (r.phase === "wait" || r.phase === "end")) {
      const here = r.players.filter((p) => !p.away);
      if (here.length < 2) return send(w.ws, { error: "Il faut au moins 2 joueurs connectés." });
      toLobby(r);
      // `ready` prend (first + manche − 1) : le premier chat est un joueur présent
      r.first = r.players.indexOf(here[randomInt(here.length)]);
      ready(r, now);
    } else if (m.t === "reset") toLobby(r);
    else if (m.t === "close") {
      for (const s of users.values())
        if (s.room === r) {
          s.room = undefined;
          s.p = undefined;
        }
      rooms.delete(r.code);
    }
  }
  /** modèle demandé par le navigateur (0 garçon, 1 fille), sinon celui de la place */
  const model = (g: unknown): Model | undefined => (g === 0 || g === 1 ? g : undefined);
  function join(s: Session, r: Room, g?: Model) {
    const n = freeSeat(r);
    s.p = { n, name: s.user.name, x: 0, y: 0, z: "", j: 0, pts: 0, away: 0 };
    r.players.push(s.p);
    dress(r.players, s.p, g);
    if (!accounts.has(r)) accounts.set(r, new Map());
    accounts.get(r)!.set(n, s.user.id);
    s.room = r;
  }
  server.on("connection", (ws) => {
    let s: Session | undefined,
      w: Watcher | undefined,
      at = Date.now(),
      count = 0,
      lastAction = 0;
    const timeout = setTimeout(() => {
      if (!s) ws.close(4003);
    }, 6000);
    ws.on("error", () => ws.terminate());
    ws.on("message", (raw) => {
      const now = Date.now();
      if (now - at >= 1000) {
        at = now;
        count = 0;
      }
      if (++count > 60) return;
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;
      if (w) {
        // spectateur : choisir une salle (null : retour à la liste), puis le joueur à suivre
        if (m.t === "watch") {
          w.code = typeof m.code === "string" && rooms.has(m.code) ? m.code : undefined;
          w.follow = -1;
          if (m.code && !w.code) send(ws, { gone: true });
        } else if (m.t === "follow" && Number.isInteger(m.n)) w.follow = m.n;
        else teach(w, m, now);
        return;
      }
      if (!s) {
        const user = readTicket(m.ticket);
        if (!user) return ws.close(4003);
        if (isWatchTicket(user)) {
          clearTimeout(timeout);
          w = { ws, follow: -1 };
          watchers.add(w);
          send(ws, { ok: true, watch: true });
          return;
        }
        s = users.get(user.id);
        if (s) {
          s.ws.close(4001);
          s.ws = ws;
          if (s.p) s.p.away = 0;
        } else {
          s = { user, ws };
          users.set(user.id, s);
        }
        s.v = m.v === 2 || m.v === 3 ? m.v : 1;
        s.got = s.key = undefined;
        send(ws, { ok: true });
        return;
      }
      if (s.ws !== ws) return;
      const r = s.room;
      if (m.t === "move") {
        if (r && s.p && Number.isFinite(m.x) && Number.isFinite(m.y) && Math.abs(m.x) <= 1 && Math.abs(m.y) <= 1)
          controls.get(r)!.set(s.p.n, { x: m.x, y: m.y, at: now, i: Number.isFinite(m.i) ? m.i : undefined });
        if (Number.isFinite(m.r) && m.r <= now) s.got = m.r;
        return;
      }
      if (now - lastAction < 100 && m.t !== "leave") return;
      lastAction = now;
      if (m.t === "leave") {
        leave(s);
        return;
      }
      if (!r) {
        if (
          m.t === "create" &&
          Number.isInteger(m.cap) &&
          m.cap >= 2 &&
          m.cap <= animals.length &&
          validGame(m)
        ) {
          const room = open(m);
          join(s, room, model(m.g));
          // onglet « Robots » : l'élève contre des robots, la partie démarre tout de suite (ni points ni historique)
          if (m.bots === m.cap - 1) {
            for (let i = 0; i < m.bots; i++) addBot(room);
            room.first = randomInt(room.cap);
            ready(room, now);
          }
        } else if (m.t === "join") {
          const room = rooms.get(m.code);
          if (room && room.phase === "wait" && room.players.length < room.cap) join(s, room, model(m.g));
          else send(ws, { error: true });
        }
      } else if (m.t === "look" && s.p && (r.phase === "wait" || r.phase === "end") && model(m.g) !== undefined) {
        // choix du personnage dans le salon (pas pendant la partie)
        dress(r.players, s.p, model(m.g));
      } else if (!r.teacher && s.p === r.players[0]) {
        if (
          m.t === "start" &&
          r.phase === "wait" &&
          r.players.length === r.cap &&
          r.players.every((p) => !p.away)
        ) {
          r.first = randomInt(r.cap);
          ready(r, now);
        }
        // robots (mode test) : l'hôte en ajoute ou en retire dans le salon
        if (m.t === "bot" && r.phase === "wait" && r.players.length < r.cap) addBot(r);
        if (m.t === "unbot" && (r.phase === "wait" || r.phase === "end")) {
          const bot = [...r.players].reverse().find((p) => p.bot);
          if (bot) {
            r.players = r.players.filter((p) => p !== bot);
            controls.get(r)?.delete(bot.n);
            if (r.phase === "end") r.phase = "wait";
          }
        }
        if (m.t === "reset" && r.phase === "end") {
          toLobby(r);
        }
      }
    });
    ws.on("close", () => {
      clearTimeout(timeout);
      if (w) watchers.delete(w);
      if (!s || s.ws !== ws) return;
      if (s.p) s.p.away = Date.now();
      else users.delete(s.user.id);
    });
  });
  /**
   * Envois à un navigateur récent (v 3) : états courts pendant la manche, 20 par seconde, 13 dans une grande salle ;
   * les élèves ne sont pas tous servis au même instant, pour étaler la charge du wifi.
   */
  function feed(s: Session, r: Room, n: number, now: number, tick: number) {
    const input = controls.get(r)?.get(n);
    const echo = input?.i === undefined ? {} : { ack: input.i, age: now - input.at };
    const key = r.code + r.phase + r.round;
    const play = r.phase === "play";
    const complete = s.key !== key || now - (s.full ?? 0) >= (play ? FULL_MS : 200);
    if (!complete && (!play || (tick + n) % (r.players.length >= SLIM_FROM ? 3 : 2))) return;
    if (play && s.got !== undefined && now - s.got > LATE_MS && now - (s.sent ?? 0) < SLOW_MS) return;
    s.sent = now;
    const v = view(r, n);
    if (complete) {
      s.full = now;
      s.key = key;
      send(s.ws, { room: v, me: n, now, ...echo });
    } else send(s.ws, { f: shorten(v), now, ...echo });
  }
  /** début de la partie en cours de chaque salle (durée, pour « Stats par jeu ») */
  const begun = new WeakMap<Room, number>();
  let last = Date.now(),
    tick = 0;
  const loop = setInterval(() => {
    const now = Date.now(),
      ms = Math.min(100, now - last);
    last = now;
    tick++;
    for (const [id, s] of users)
      if (s.p?.away && now - s.p.away > (s.room?.teacher ? AWAY_TEACHER_MS : AWAY_MS)) {
        leave(s);
        users.delete(id);
      }
    for (const r of rooms.values()) {
      if (r.teacher) {
        if (r.players.length) empty.delete(r);
        else if (!empty.has(r)) empty.set(r, now);
        else if (now - empty.get(r)! > EMPTY_MS) rooms.delete(r.code);
        // le chat a décroché : un joueur présent prend le rôle
        const cat = r.players.find((p) => p.n === r.cat);
        const here = r.players.filter((p) => !p.away);
        if (r.phase === "play" && here.length && cat?.away && now - cat.away > CAT_AWAY_MS) {
          r.cat = here[randomInt(here.length)].n;
          r.lock = now + LOCK;
        }
      }
      if (r.teacher ? r.players.every((p) => p.away) : r.players.some((p) => p.away)) {
        r.until += ms;
        r.lock += ms;
        continue;
      }
      const before = r.phase;
      if (before === "wait" || before === "end") begun.delete(r);
      else if (!begun.has(r)) begun.set(r, now);
      const inputs = controls.get(r)!;
      for (const p of r.players) if (p.bot) inputs.set(p.n, botInput(r, p, now));
      for (let i = 0; i < ms; i += 25) step(r, inputs, now, Math.min(25, ms - i) / 1000);
      // partie terminée : points du vainqueur au classement, historique des inscrits ; avec des robots, la partie ne compte pas
      if (before !== "end" && r.phase === "end" && !r.players.some((p) => p.bot)) void recordTagGame(r, new Map(accounts.get(r)), begun.has(r) ? now - begun.get(r)! : undefined).catch((e) => console.error("tag-tag", e));
    }
    for (const s of users.values()) if (s.v === 3 && s.room) feed(s, s.room, s.p!.n, now, tick);
    if (tick % 2) return;
    const list = [...rooms.values()]
      .filter((r) => r.phase === "wait" && r.players.length < r.cap)
      .sort((a, b) => Number(!!b.teacher) - Number(!!a.teacher))
      .map((r) => ({ code: r.code, map: r.map, teacher: !!r.teacher, host: r.players[0]?.name.split(" ")[0] ?? "", count: r.players.length, cap: r.cap }));
    for (const s of users.values()) {
      if (s.room) {
        if (s.v === 3) continue;
        // chacun ne reçoit que les positions des joueurs qu'il voit
        if (s.room.phase !== "play" && tick % 8) continue;
        const { players, ...rest } = view(s.room, s.p!.n);
        const slim = s.v === 2 && s.room.phase === "play" && players.length >= SLIM_FROM && tick % 10 !== 0;
        send(s.ws, { room: slim ? rest : { ...rest, players }, me: s.p!.n, now });
      } else if (tick % 12 === 0) send(s.ws, { list });
    }
    for (const v of watchers) {
      const r = v.code ? rooms.get(v.code) : undefined;
      if (v.code && !r) {
        v.code = undefined;
        send(v.ws, { gone: true });
      }
      if (!r) {
        if (tick % 12 === 0) send(v.ws, { rooms: [...rooms.values()].map(roomSummary) });
        continue;
      }
      // joueur suivi parti : le premier joueur présent
      if (!r.players.some((p) => p.n === v.follow)) v.follow = (r.players.find((p) => !p.away) ?? r.players[0]).n;
      if (tick % (r.phase === "play" ? 4 : 8) === 0) send(v.ws, { room: view(r, v.follow), me: v.follow, now, watch: roomSummary(r) });
    }
  }, 25);
  const alive = new WeakSet<WebSocket>();
  server.on("connection", (ws) => {
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
  });
  const ping = setInterval(() => {
    for (const ws of server.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, 8000);
  server.on("close", () => {
    clearInterval(loop);
    clearInterval(ping);
  });
  return server;
}

/**
 * Grand Prix de la ferme à plusieurs : salles et courses, côté serveur, sans réseau (testable).
 * server.ts branche chaque WebSocket sur une `Conn` et appelle `tick()` en boucle.
 *
 * - Salle : 2 à 6 joueurs ; l'hôte choisit le circuit et les robots, puis lance. On attend que chacun ait chargé la 3D.
 * - Course : 60 pas/s. Un joueur parti, déconnecté ou muet est remplacé par un robot ; il reprend le volant en revenant.
 * - Fin : tous les joueurs arrivés, ou 40 s après le premier. Le temps de chacun compte pour son record (record.ts), sauf si un robot a conduit pour lui.
 */
import type { TicketUser } from "../../dogshepherd/live/ticket.ts";
import { BOTS, decode, LEVELS, RULES, type Level } from "../race.ts";
import { DT, ranking, step, VEHICLE_IDS, type Input, type Race, type VehicleId } from "../sim.ts";
import { TRACKS } from "../track.ts";
import type { Arrival } from "./record.ts";
import { address, autopilot, MAX_KARTS, MIN_PLAYERS, NEUTRAL, pack, raceFrom, SNAP_EVERY, type ClientMsg, type KartResult, type KartRoom, type KartRoomSummary, type KartStart, type Saved, type ServerMsg } from "./protocol.ts";

/** salles d'élèves (hors formateurs) ouvertes en même temps */
export const MAX_STUDENT_ROOMS = 5;
const LOBBY_GRACE_MS = 30_000, EMPTY_ROOM_MS = 30_000, LOAD_MS = 15_000, QUIET_MS = 2_500, LAST_CALL_S = 40, MAX_RACE_S = 420;

export type Conn = { send: (m: ServerMsg | Uint8Array) => void; user: TicketUser | null; room: string | null };
type Seat = {
  id: string; name: string; staff: boolean; car: VehicleId; conn: Conn | null; offSince: number | null;
  ready: boolean; kart: number;
  /** un robot a conduit à sa place pendant la course ; arrivée déjà notée */
  helped: boolean; saved: boolean;
  /** commandes à venir [pas, code], commande en cours, avance de la dernière reçue, heure de la dernière */
  queue: [number, number][]; code: number; margin: number; heard: number;
};
type Room = { id: string; name: string; hostId: string; circuit: string; level: Level; bots: boolean; status: KartRoom["status"]; seats: Seat[]; race: Race | null; start: KartStart | null; result: KartResult | null; step: number; t0: number; loadUntil: number; emptySince: number | null };

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
/** « Léa MARTIN » → « Léa M. » (au-dessus des engins) */
export const shortName = (n: string) => { const p = n.trim().split(/\s+/); return (p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]).slice(0, 16); };
class LiveError extends Error {}

/** `onArrival` : enregistre le temps d'un joueur qui vient de finir (server.ts) */
type Opts = { now?: () => number; seed?: () => number; onArrival?: (a: Arrival) => Promise<Saved> };

export class KartHub {
  rooms = new Map<string, Room>();
  conns = new Set<Conn>();
  private listDirty = false;
  private opts: Opts;
  constructor(opts: Opts = {}) { this.opts = opts; }
  private now() { return this.opts.now?.() ?? performance.now(); }

  connect(send: Conn["send"]): Conn { const c: Conn = { send, user: null, room: null }; this.conns.add(c); return c; }
  disconnect(c: Conn) {
    this.conns.delete(c);
    const room = c.room ? this.rooms.get(c.room) : null, seat = room?.seats.find((s) => s.conn === c);
    if (room && seat) { seat.conn = null; seat.offSince = this.now(); this.push(room); }
  }

  handle(c: Conn, raw: unknown, user?: TicketUser | null) {
    const m = raw as ClientMsg;
    if (!m || typeof m !== "object" || typeof m.t !== "string") return;
    if (m.t === "ping") return c.send({ t: "pong", ts: Number(m.ts) || 0 });
    if (m.t === "hello") {
      if (!user) return c.send({ t: "error", message: "Connexion refusée : recharge la page." });
      if (m.rules !== RULES) return c.send({ t: "error", message: "Le jeu a été mis à jour : recharge la page (F5) pour jouer." });
      if (c.user) return;
      c.user = user;
      c.send({ t: "welcome", you: { id: user.id, name: user.name } });
      for (const room of this.rooms.values()) if (room.seats.some((s) => s.id === user.id)) return this.join(c, room.id);
      return c.send({ t: "rooms", rooms: this.summaries() });
    }
    if (!c.user) return c.send({ t: "error", message: "Pas connecté." });
    try {
      if (m.t === "in") this.input(c, m);
      else if (m.t === "create") this.create(c, m.name);
      else if (m.t === "join") this.join(c, String(m.room ?? "").toUpperCase());
      else if (m.t === "leave") this.leave(c);
      else if (m.t === "me") {
        const { room, seat } = this.seatOf(c);
        if (room.status !== "lobby") throw new LiveError("La course a déjà commencé.");
        if (!VEHICLE_IDS.includes(m.car)) throw new LiveError("Engin inconnu.");
        seat.car = m.car; this.push(room);
      } else if (m.t === "setup") {
        const room = this.hosted(c, "lobby");
        if (m.circuit !== undefined) { if (!TRACKS.some((t) => t.id === m.circuit)) throw new LiveError("Circuit inconnu."); room.circuit = m.circuit; }
        if (m.level !== undefined) { if (!Object.hasOwn(LEVELS, m.level)) throw new LiveError("Difficulté inconnue."); room.level = m.level; }
        if (m.bots !== undefined) room.bots = m.bots === true;
        this.push(room);
      } else if (m.t === "start") this.launch(this.hosted(c, "lobby"));
      else if (m.t === "ready") { const s = this.seatOf(c).seat; s.ready = true; s.heard = this.now(); }
      else if (m.t === "again") {
        const room = this.hosted(c, "over");
        room.status = "lobby"; room.race = null; room.start = null; room.result = null; room.seats = room.seats.filter((s) => s.conn);
        this.push(room);
      }
    } catch (e) { if (e instanceof LiveError) c.send({ t: "error", message: e.message }); else throw e; }
  }

  /* --- salles --- */

  private seatOf(c: Conn) {
    const room = c.room ? this.rooms.get(c.room) : undefined, seat = room?.seats.find((s) => s.conn === c);
    if (!room || !seat) throw new LiveError("Tu n'es dans aucune salle.");
    return { room, seat };
  }
  private hosted(c: Conn, status: Room["status"]) {
    const { room, seat } = this.seatOf(c);
    if (seat.id !== room.hostId) throw new LiveError("Seul l'hôte de la salle peut faire ça.");
    if (room.status !== status) throw new LiveError(status === "over" ? "La course n'est pas finie." : "La course a déjà commencé.");
    return room;
  }
  private create(c: Conn, name: unknown) {
    const u = c.user!;
    if (!u.staff && [...this.rooms.values()].filter((r) => !r.seats.find((s) => s.id === r.hostId)?.staff).length >= MAX_STUDENT_ROOMS)
      throw new LiveError(`Il y a déjà ${MAX_STUDENT_ROOMS} salles d'élèves ouvertes. Rejoins l'une d'elles ou attends qu'une se libère.`);
    this.leave(c);
    let id = "";
    do id = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(""); while (this.rooms.has(id));
    const clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    this.rooms.set(id, { id, name: clean || `Course de ${u.name.split(" ")[0]}`.slice(0, 30), hostId: u.id, circuit: TRACKS[0].id, level: "normal", bots: true, status: "lobby", seats: [], race: null, start: null, result: null, step: 0, t0: 0, loadUntil: 0, emptySince: null });
    this.join(c, id);
  }
  private join(c: Conn, id: string) {
    const room = this.rooms.get(id), u = c.user!;
    if (!room) throw new LiveError("Salle introuvable.");
    let seat = room.seats.find((s) => s.id === u.id);
    if (!seat) {
      if (room.status !== "lobby") throw new LiveError("La course a déjà commencé.");
      if (room.seats.length >= MAX_KARTS) throw new LiveError("La salle est complète.");
      const used = new Set(room.seats.map((s) => s.car));
      seat = { id: u.id, name: u.name, staff: u.staff, car: VEHICLE_IDS.find((v) => !used.has(v)) ?? "geometrie", conn: null, offSince: null, ready: false, kart: -1, helped: false, saved: false, queue: [], code: NEUTRAL, margin: 0, heard: 0 };
      if (c.room && c.room !== id) this.leave(c);
      room.seats.push(seat);
    }
    if (seat.conn && seat.conn !== c) { seat.conn.room = null; seat.conn.send({ t: "room", room: null }); seat.conn.send({ t: "error", message: "Tu as rejoint cette salle ailleurs (autre onglet ou appareil)." }); }
    seat.conn = c; seat.offSince = null; c.room = room.id; room.emptySince = null;
    this.push(room);
    if (room.start) { c.send({ t: "start", start: room.start }); if (room.result) c.send({ t: "over", result: room.result }); }
  }
  private leave(c: Conn) {
    const room = c.room ? this.rooms.get(c.room) : null, seat = room?.seats.find((s) => s.conn === c);
    c.room = null;
    if (!room || !seat) return;
    this.remove(room, seat);
    c.send({ t: "room", room: null }); c.send({ t: "rooms", rooms: this.summaries() });
  }
  private remove(room: Room, seat: Seat) {
    const id = seat.id;
    // en course : l'engin reste, conduit par un robot, mais la place n'est plus à lui
    if (room.status === "playing" || room.status === "loading") { seat.conn = null; seat.offSince = this.now(); seat.id = `parti:${seat.kart}`; }
    else room.seats = room.seats.filter((s) => s !== seat);
    if (room.hostId === id) room.hostId = (room.seats.find((s) => s.conn) ?? room.seats[0])?.id ?? id;
    if (room.seats.some((s) => !s.id.startsWith("parti:"))) this.push(room); else this.close(room);
  }
  private close(room: Room) {
    this.rooms.delete(room.id); this.listDirty = true;
    for (const s of room.seats) if (s.conn?.room === room.id) { s.conn.room = null; s.conn.send({ t: "room", room: null }); }
  }

  /* --- course --- */

  private launch(room: Room) {
    const here = room.seats.filter((s) => s.conn);
    if (here.length < MIN_PLAYERS) throw new LiveError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
    room.seats = here;
    const seed = (this.opts.seed?.() ?? Math.floor(Math.random() * 2 ** 32)) >>> 0, riders: KartStart["riders"] = [];
    // robots devant, joueurs derrière dans un ordre tiré au sort : personne n'est avantagé à chaque fois
    const extra = room.bots ? MAX_KARTS - here.length : 0;
    for (let i = 0; i < extra; i++) riders.push({ id: null, name: BOTS[i], vehicle: VEHICLE_IDS[(i + seed) % VEHICLE_IDS.length], skill: LEVELS[room.level] + (2 - i) * 0.015 });
    const order = here.map((s, i) => [s, Math.imul(seed ^ (i * 7919), 2654435761) >>> 0] as const).sort((a, b) => a[1] - b[1]);
    for (const [s] of order) { s.kart = riders.length; s.queue = []; s.code = NEUTRAL; s.margin = 0; s.ready = false; s.helped = false; s.saved = false; s.heard = this.now(); riders.push({ id: s.id, name: shortName(s.name), vehicle: s.car }); }
    room.start = { circuit: room.circuit, seed, riders };
    room.race = raceFrom(room.start); room.result = null; room.status = "loading"; room.step = 0; room.loadUntil = this.now() + LOAD_MS;
    this.push(room);
    this.broadcast(room, { t: "start", start: room.start });
  }
  private input(c: Conn, m: { n?: unknown; c?: unknown }) {
    const room = c.room ? this.rooms.get(c.room) : undefined, seat = room?.seats.find((s) => s.conn === c), n = Number(m.n), code = Number(m.c);
    if (!room || !seat || room.status !== "playing" || !Number.isInteger(n) || !Number.isInteger(code) || code < 0 || code > 35 || n > room.step + 120) return;
    seat.heard = this.now(); seat.margin = n - room.step;
    const last = seat.queue.length ? seat.queue[seat.queue.length - 1][1] : seat.code;
    if (code !== last && seat.queue.length < 60) seat.queue.push([n, code]);
  }
  private play(room: Room, now: number) {
    const r = room.race!;
    let due = Math.floor((now - room.t0) / 1000 / DT) - room.step;
    if (due > 15) { room.t0 += (due - 15) * DT * 1000; due = 15; } // serveur ralenti : on décale au lieu de tout rattraper
    for (; due > 0 && room.status === "playing"; due--) {
      room.step++;
      const inputs: Record<number, Input> = {};
      for (const s of room.seats) {
        const k = r.karts[s.kart], away = !s.conn || now - s.heard > QUIET_MS;
        if (away !== !!k.bot) { k.bot = away ? autopilot(k.id) : null; if (away) { s.queue = []; s.code = NEUTRAL; } }
        if (away && r.time > 0 && k.finish === null) s.helped = true;
        // une commande par pas : un appui bref arrivé en retard n'est pas perdu
        if (s.queue.length && s.queue[0][0] <= room.step) s.code = s.queue.shift()![1];
        while (s.queue.length > 1 && s.queue[1][0] <= room.step - 8) s.code = s.queue.shift()![1];
        inputs[s.kart] = decode(s.code);
      }
      step(r, inputs);
      for (const s of room.seats) if (!s.saved && r.karts[s.kart].finish !== null) this.arrived(room, s);
      if (room.step % SNAP_EVERY === 0) {
        const codes = r.karts.map(() => NEUTRAL); for (const s of room.seats) codes[s.kart] = s.code;
        const buf = pack(r, room.step, codes);
        for (const s of room.seats) s.conn?.send(address(buf, s.margin));
        this.finish(room);
      }
    }
  }
  private arrived(room: Room, s: Seat) {
    s.saved = true;
    if (s.id.startsWith("parti:")) return;
    const r = room.race!, k = r.karts[s.kart], cs = (v: number) => Math.round(v * 100);
    this.opts.onArrival?.({ id: s.id, circuit: room.circuit, car: s.car, time: cs(k.finish!), lap: cs(k.bestLap!), place: ranking(r).indexOf(k) + 1, karts: r.karts.length, players: room.start!.riders.filter((x) => x.id !== null).length, room: room.name, helped: s.helped })
      .then((saved) => s.conn?.send({ t: "saved", saved }), (e) => console.error("kart : temps non enregistré", e));
  }
  private finish(room: Room) {
    const r = room.race!, humans = room.seats.filter((s) => s.conn).map((s) => r.karts[s.kart]), times = room.seats.map((s) => r.karts[s.kart].finish).filter((x): x is number => x !== null), first = times.length ? Math.min(...times) : null;
    if (!(humans.length && humans.every((k) => k.finish !== null)) && !(first !== null && r.time > first + LAST_CALL_S) && r.time < MAX_RACE_S) return;
    const cs = (v: number | null) => (v === null ? null : Math.round(v * 100));
    room.result = ranking(r).map((k) => ({ kart: k.id, name: k.name, bot: room.start!.riders[k.id].id === null, time: cs(k.finish), lap: cs(k.bestLap) }));
    room.status = "over";
    room.seats = room.seats.filter((s) => !s.id.startsWith("parti:"));
    if (!room.seats.length) return this.close(room);
    this.broadcast(room, { t: "over", result: room.result });
    this.push(room);
  }

  /** À appeler toutes les 5 à 10 ms. */
  tick() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      if (room.status === "loading" && (now > room.loadUntil || room.seats.every((s) => s.ready || !s.conn))) { room.status = "playing"; room.t0 = now; for (const s of room.seats) s.heard = now; this.push(room); }
      if (room.status === "playing") this.play(room, now);
      if (room.status === "lobby" || room.status === "over") for (const s of [...room.seats]) if (!s.conn && s.offSince !== null && now - s.offSince > LOBBY_GRACE_MS) this.remove(room, s);
      if (!this.rooms.has(room.id)) continue;
      if (room.seats.some((s) => s.conn)) room.emptySince = null;
      else if (room.emptySince === null) room.emptySince = now;
      else if (now - room.emptySince > EMPTY_ROOM_MS) this.close(room);
    }
    if (this.listDirty) { this.listDirty = false; const rooms = this.summaries(); for (const c of this.conns) if (c.user && !c.room) c.send({ t: "rooms", rooms }); }
  }

  private view(r: Room): KartRoom {
    return { id: r.id, name: r.name, circuit: r.circuit, level: r.level, bots: r.bots, status: r.status, players: r.seats.filter((s) => !s.id.startsWith("parti:")).map((s) => ({ id: s.id, name: s.name, car: s.car, online: !!s.conn, host: s.id === r.hostId })) };
  }
  summaries(): KartRoomSummary[] { return [...this.rooms.values()].map((r) => { const v = this.view(r); return { ...v, players: v.players.length, host: v.players.find((p) => p.host)?.name ?? "" }; }); }
  private broadcast(room: Room, m: ServerMsg) { for (const s of room.seats) s.conn?.send(m); }
  private push(room: Room) { this.broadcast(room, { t: "room", room: this.view(room) }); this.listDirty = true; }
}

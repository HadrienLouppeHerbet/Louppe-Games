/**
 * Dog Shepherd en direct : salles et parties, côté serveur, sans réseau (testable).
 * server.ts branche chaque WebSocket sur une `Conn` et appelle `tick()` en boucle.
 *
 * - Salle : 2 à 4 joueurs (nombre choisi par l'hôte à la création), créée par un élève (l'hôte) qui choisit la carte
 *   (et la difficulté en coop) et lance la partie une fois la salle complète. On la rejoint depuis la liste des salles. En duel, chaque joueur est dans une équipe (0 ou 1), il faut les deux.
 * - Partie : le serveur la fait avancer à 30 pas/s avec la dernière commande de chaque joueur et envoie l'état
 *   tous les SNAP_EVERY pas. Un joueur qui se déconnecte en partie garde sa place (son chien s'arrête) et peut revenir.
 * - Ménage : un joueur déconnecté dans la salle d'attente la quitte au bout de 30 s ; une salle sans joueur
 *   connecté depuis 60 s est fermée.
 */
import { DUEL_MAPS, MAPS } from "../maps.ts";
import { createGame, DOGS, MODES, NO_INPUT, step, TICK_RATE, type ClassicMode, type DogKind, type Game, type GameEvent, type Input } from "../sim.ts";
import { MAX_PLAYERS, MIN_PLAYERS, snapshot, SNAP_EVERY, type ClientMsg, type LiveKind, type LiveRoom, type LiveRoomSummary, type LiveStart, type ServerMsg } from "./protocol.ts";
import type { TicketUser } from "./ticket.ts";

/** salles créées par des élèves (hors formateurs) ouvertes en même temps */
export const MAX_STUDENT_ROOMS = 5;
const LOBBY_GRACE_MS = 30_000;
const EMPTY_ROOM_MS = 60_000;
const STEP_MS = 1000 / TICK_RATE;
/** au plus tant de pas rattrapés d'un coup (serveur ralenti) */
const MAX_CATCH_UP = 5;

export type Conn = { send: (msg: ServerMsg) => void; user: TicketUser | null; room: string | null };

type Seat = { id: string; name: string; staff: boolean; dog: DogKind; team: number; conn: Conn | null; offSince: number | null; input: Input; bark: boolean };

type Room = {
  id: string;
  name: string;
  kind: LiveKind;
  size: number;
  level: ClassicMode;
  map: string;
  status: LiveRoom["status"];
  hostId: string;
  seats: Seat[];
  game: Game | null;
  start: LiveStart | null;
  /** heure du lancement (pas 0), décalée si le serveur prend du retard */
  last: number;
  events: GameEvent[];
  emptySince: number | null;
};

/** Résultat d'une partie (pour les points et l'historique, étape suivante). */
export type LiveResult = { room: string; kind: LiveKind; level: ClassicMode; map: string; players: { id: string; name: string; team: number }[]; dogs: DogKind[]; over: NonNullable<Game["over"]> };

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const mapsOf = (kind: LiveKind) => (kind === "duel" ? DUEL_MAPS : MAPS);
const clampInput = (v: unknown) => Math.max(-8, Math.min(8, Math.round(Number(v) || 0)));

export class LiveHub {
  rooms = new Map<string, Room>();
  conns = new Set<Conn>();
  private listDirty = false;
  private opts: {
    now?: () => number;
    seed?: () => number;
    /** joueurs minimum pour lancer (2 ; 1 pour les essais en local) */
    minPlayers?: number;
    onOver?: (r: LiveResult) => void;
  };

  constructor(opts: LiveHub["opts"] = {}) {
    this.opts = opts;
  }

  private now() {
    return this.opts.now?.() ?? Date.now();
  }

  /* ------------------------------ connexions ------------------------------ */

  connect(send: Conn["send"]): Conn {
    const c: Conn = { send, user: null, room: null };
    this.conns.add(c);
    return c;
  }

  disconnect(c: Conn) {
    this.conns.delete(c);
    const room = c.room ? this.rooms.get(c.room) : null;
    const seat = room?.seats.find((s) => s.conn === c);
    if (room && seat) {
      seat.conn = null;
      seat.offSince = this.now();
      seat.input = NO_INPUT;
      this.pushRoom(room);
    }
  }

  /** Message d'un navigateur (déjà décodé du JSON, pas encore vérifié). */
  handle(c: Conn, raw: unknown, user?: TicketUser | null) {
    const m = raw as ClientMsg;
    if (!m || typeof m !== "object" || typeof m.t !== "string") return;
    if (m.t === "ping") return c.send({ t: "pong", ts: Number(m.ts) || 0 });
    if (m.t === "hello") {
      if (!user) return c.send({ t: "error", message: "Connexion refusée : recharge la page." });
      c.user = user;
      c.send({ t: "welcome", you: { id: user.id, name: user.name } });
      // déjà dans une salle (page rechargée, réseau coupé) : on y revient
      for (const room of this.rooms.values()) if (room.seats.some((s) => s.id === user.id)) return this.join(c, room.id);
      c.send({ t: "rooms", rooms: this.summaries() });
      return;
    }
    if (!c.user) return c.send({ t: "error", message: "Pas connecté." });
    try {
      switch (m.t) {
        case "create":
          return this.create(c, m.kind, m.size, m.name);
        case "join":
          return this.join(c, String(m.room ?? "").toUpperCase());
        case "leave":
          return this.leave(c);
        case "me":
          return this.setMe(c, m.dog, m.team);
        case "setup":
          return this.setup(c, m.map, m.level, m.size);
        case "start":
          return this.startGame(c);
        case "again":
          return this.again(c);
        case "in":
          return this.input(c, m);
      }
    } catch (e) {
      if (e instanceof LiveError) c.send({ t: "error", message: e.message });
      else throw e;
    }
  }

  /* -------------------------------- salles -------------------------------- */

  private seatOf(c: Conn) {
    const room = c.room ? this.rooms.get(c.room) : undefined;
    const seat = room?.seats.find((s) => s.conn === c);
    if (!room || !seat) throw new LiveError("Tu n'es dans aucune salle.");
    return { room, seat };
  }

  private newId() {
    for (;;) {
      let id = "";
      for (let i = 0; i < 4; i++) id += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      if (!this.rooms.has(id)) return id;
    }
  }

  private create(c: Conn, kind: unknown, size: unknown, name: unknown) {
    if (kind !== "coop" && kind !== "duel") throw new LiveError("Jeu inconnu.");
    const n = validSize(size);
    const u = c.user!;
    if (!u.staff && [...this.rooms.values()].filter((r) => !r.seats.find((s) => s.id === r.hostId)?.staff).length >= MAX_STUDENT_ROOMS)
      throw new LiveError(`Il y a déjà ${MAX_STUDENT_ROOMS} salles d'élèves ouvertes. Rejoins l'une d'elles ou attends qu'une se libère.`);
    this.leave(c);
    const id = this.newId();
    const clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
    const room: Room = {
      id, name: clean || `Salle de ${u.name.split(" ")[0]}`.slice(0, 30), kind, size: n, level: "normal", map: mapsOf(kind)[0].id,
      status: "lobby", hostId: u.id, seats: [], game: null, start: null, last: 0, events: [], emptySince: null,
    };
    this.rooms.set(id, room);
    this.join(c, id);
  }

  private join(c: Conn, id: string) {
    const room = this.rooms.get(id);
    if (!room) throw new LiveError("Salle introuvable.");
    const u = c.user!;
    let seat = room.seats.find((s) => s.id === u.id);
    if (!seat) {
      if (room.status !== "lobby") throw new LiveError("La partie a déjà commencé.");
      if (room.seats.length >= room.size) throw new LiveError("La salle est complète.");
      if (c.room && c.room !== id) this.leave(c);
      const used = new Set(room.seats.map((s) => s.dog));
      const teams = [0, 1].map((t) => room.seats.filter((s) => s.team === t).length);
      seat = {
        id: u.id, name: u.name, staff: u.staff, dog: (DOGS.find((d) => !used.has(d.id)) ?? DOGS[0]).id,
        team: room.kind === "duel" && teams[1] < teams[0] ? 1 : 0, conn: null, offSince: null, input: NO_INPUT, bark: false,
      };
      room.seats.push(seat);
    }
    // même élève ouvert dans un autre onglet : le dernier garde la place
    if (seat.conn && seat.conn !== c) {
      seat.conn.room = null;
      seat.conn.send({ t: "room", room: null });
      seat.conn.send({ t: "error", message: "Tu as rejoint cette salle ailleurs (autre onglet ou appareil)." });
    }
    seat.conn = c;
    seat.offSince = null;
    c.room = room.id;
    room.emptySince = null;
    this.pushRoom(room);
    if (room.game && room.start) {
      c.send({ t: "start", start: room.start });
      c.send({ t: "snap", snap: snapshot(room.game, []) });
      if (room.game.over) c.send({ t: "over", over: room.game.over });
    }
  }

  private leave(c: Conn) {
    const room = c.room ? this.rooms.get(c.room) : null;
    c.room = null;
    if (!room) return;
    const seat = room.seats.find((s) => s.conn === c);
    if (seat) this.removeSeat(room, seat);
    c.send({ t: "room", room: null });
    c.send({ t: "rooms", rooms: this.summaries() });
  }

  private removeSeat(room: Room, seat: Seat) {
    if (room.status === "playing") {
      // en partie : la place reste (le chien s'arrête)
      seat.conn = null;
      seat.offSince = this.now();
      seat.input = NO_INPUT;
    } else room.seats = room.seats.filter((s) => s !== seat);
    if (room.hostId === seat.id) room.hostId = (room.seats.find((s) => s.conn) ?? room.seats[0])?.id ?? room.hostId;
    if (!room.seats.length) this.close(room);
    else this.pushRoom(room);
  }

  private close(room: Room) {
    this.rooms.delete(room.id);
    for (const s of room.seats)
      if (s.conn?.room === room.id) {
        s.conn.room = null;
        s.conn.send({ t: "room", room: null });
      }
    this.listDirty = true;
  }

  private setMe(c: Conn, dog: unknown, team: unknown) {
    const { room, seat } = this.seatOf(c);
    if (room.status !== "lobby") throw new LiveError("La partie a déjà commencé.");
    if (dog !== undefined) {
      const d = DOGS.find((x) => x.id === dog);
      if (!d) throw new LiveError("Chien inconnu.");
      seat.dog = d.id;
    }
    if (team !== undefined && room.kind === "duel") {
      if (team !== 0 && team !== 1) throw new LiveError("Équipe inconnue.");
      if (room.seats.filter((s) => s.team === team && s !== seat).length >= MAX_PLAYERS - 1) throw new LiveError("Cette équipe est complète.");
      seat.team = team;
    }
    this.pushRoom(room);
  }

  private setup(c: Conn, map: unknown, level: unknown, size?: unknown) {
    const { room, seat } = this.seatOf(c);
    if (seat.id !== room.hostId) throw new LiveError("Seul l'hôte de la salle peut faire ça.");
    if (room.status !== "lobby") throw new LiveError("La partie a déjà commencé.");
    if (map !== undefined) {
      if (!mapsOf(room.kind).some((m) => m.id === map)) throw new LiveError("Carte inconnue.");
      room.map = map as string;
    }
    if (level !== undefined) {
      if (!MODES.includes(level as ClassicMode)) throw new LiveError("Difficulté inconnue.");
      room.level = level as ClassicMode;
    }
    if (size !== undefined) {
      const n = validSize(size);
      if (n < room.seats.length) throw new LiveError("Il y a déjà plus de joueurs dans la salle.");
      room.size = n;
    }
    this.pushRoom(room);
  }

  private startGame(c: Conn) {
    const { room, seat } = this.seatOf(c);
    if (seat.id !== room.hostId) throw new LiveError("Seul l'hôte de la salle peut lancer la partie.");
    if (room.status !== "lobby") throw new LiveError("La partie a déjà commencé.");
    const min = this.opts.minPlayers ?? MIN_PLAYERS;
    if (room.seats.length < min) throw new LiveError(`Il faut au moins ${min} joueurs.`);
    if (room.seats.length < room.size) throw new LiveError(`La salle n'est pas complète (${room.seats.length}/${room.size}).`);
    if (room.seats.some((s) => !s.conn)) throw new LiveError("Un joueur n'est plus connecté.");
    if (room.kind === "duel" && [0, 1].some((t) => !room.seats.some((s) => s.team === t))) throw new LiveError("Il faut au moins un joueur dans chaque équipe.");
    const seed = (this.opts.seed?.() ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
    const start: LiveStart = {
      map: room.map, mode: room.kind === "duel" ? "duel" : room.level, seed,
      dogs: room.seats.map((s) => s.dog), teams: room.seats.map((s) => (room.kind === "duel" ? s.team : 0)), order: room.seats.map((s) => s.id),
    };
    room.game = createGame({ mapId: start.map, mode: start.mode, seed, dogs: start.dogs, teams: start.teams });
    room.start = start;
    room.status = "playing";
    room.last = this.now();
    room.events = [];
    for (const s of room.seats) {
      s.input = NO_INPUT;
      s.bark = false;
    }
    this.pushRoom(room);
    this.broadcast(room, { t: "start", start });
    this.broadcast(room, { t: "snap", snap: snapshot(room.game, []) });
  }

  private again(c: Conn) {
    const { room, seat } = this.seatOf(c);
    if (seat.id !== room.hostId) throw new LiveError("Seul l'hôte de la salle peut faire ça.");
    if (room.status !== "over") throw new LiveError("La partie n'est pas finie.");
    room.status = "lobby";
    room.game = null;
    room.start = null;
    // les joueurs partis pendant la partie quittent la salle
    room.seats = room.seats.filter((s) => s.conn);
    this.pushRoom(room);
  }

  private input(c: Conn, m: { x?: unknown; y?: unknown; b?: unknown }) {
    const room = c.room ? this.rooms.get(c.room) : undefined;
    const seat = room?.seats.find((s) => s.conn === c);
    if (!room || !seat || room.status !== "playing") return;
    seat.input = { x: clampInput(m.x), y: clampInput(m.y), bark: false };
    if (m.b === 1) seat.bark = true;
  }

  /* --------------------------------- boucle --------------------------------- */

  /** À appeler souvent (toutes les ~15 ms) : fait avancer les parties et fait le ménage. */
  tick() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      if (room.status === "playing" && room.game) this.advance(room, now);
      // ménage
      for (const s of [...room.seats])
        if (room.status === "lobby" && !s.conn && s.offSince !== null && now - s.offSince > LOBBY_GRACE_MS) this.removeSeat(room, s);
      if (!this.rooms.has(room.id)) continue;
      if (room.seats.some((s) => s.conn)) room.emptySince = null;
      else if (room.emptySince === null) room.emptySince = now;
      else if (now - room.emptySince > EMPTY_ROOM_MS) this.close(room);
    }
    if (this.listDirty) {
      this.listDirty = false;
      const msg: ServerMsg = { t: "rooms", rooms: this.summaries() };
      for (const c of this.conns) if (c.user && !c.room) c.send(msg);
    }
  }

  private advance(room: Room, now: number) {
    const g = room.game!;
    // pas dus depuis le lancement (`last` : heure du pas 0) ; serveur en retard : on décale au lieu de tout rattraper
    let n = Math.floor(((now - room.last) * TICK_RATE) / 1000) - g.tick;
    if (n <= 0) return;
    if (n > MAX_CATCH_UP) {
      room.last = now - (g.tick + MAX_CATCH_UP) * STEP_MS;
      n = MAX_CATCH_UP;
    }
    const order = room.start!.order;
    for (let k = 0; k < n && !g.over; k++) {
      const inputs = order.map((id) => {
        const s = room.seats.find((x) => x.id === id);
        if (!s) return NO_INPUT;
        const inp = { ...s.input, bark: s.bark };
        s.bark = false;
        return inp;
      });
      room.events.push(...step(g, inputs));
      if (g.tick % SNAP_EVERY === 0 || g.over) {
        this.broadcast(room, { t: "snap", snap: snapshot(g, room.events) });
        room.events = [];
      }
    }
    if (g.over) {
      room.status = "over";
      this.broadcast(room, { t: "over", over: g.over });
      this.pushRoom(room);
      this.opts.onOver?.({
        room: room.id, kind: room.kind, level: room.level, map: room.map, over: g.over, dogs: room.start!.dogs,
        players: order.map((id, i) => ({ id, name: room.seats.find((s) => s.id === id)?.name ?? "?", team: room.start!.teams[i] })),
      });
    }
  }

  /* --------------------------------- envois --------------------------------- */

  private view(room: Room): LiveRoom {
    return {
      id: room.id, name: room.name, kind: room.kind, size: room.size, level: room.level, map: room.map, status: room.status,
      players: room.seats.map((s) => ({ id: s.id, name: s.name, dog: s.dog, team: s.team, online: !!s.conn, host: s.id === room.hostId })),
    };
  }

  summaries(): LiveRoomSummary[] {
    return [...this.rooms.values()].map((r) => ({
      ...this.view(r), players: r.seats.length, host: r.seats.find((s) => s.id === r.hostId)?.name ?? "",
    }));
  }

  private broadcast(room: Room, msg: ServerMsg) {
    for (const s of room.seats) if (s.conn) s.conn.send(msg);
  }

  private pushRoom(room: Room) {
    this.broadcast(room, { t: "room", room: this.view(room) });
    this.listDirty = true;
  }
}

export class LiveError extends Error {}

/** Nombre de joueurs d'une salle : 2 à 4. */
function validSize(v: unknown) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) throw new LiveError(`Choisis de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.`);
  return n;
}

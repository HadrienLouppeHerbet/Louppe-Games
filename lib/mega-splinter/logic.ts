import { randomUUID } from "node:crypto";
import { GameError } from "../imposter/logic.ts";
import { ANCHORS, CHARACTERS, MAX_PLAYERS, MIN_PLAYERS, OBSTACLES, TRACK, VIEW, type Character } from "./track.ts";

const STEP = 1000 / 60;
const INPUT_TTL = 550;
export const BOT_SPEEDS = [355, 310, 265, 380, 240];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

type Controls = { direction: number; jump: boolean; grapple: boolean };
const neutral: Controls = { direction: 0, jump: false, grapple: false };
type Player = {
  id: string; token: string; name: string; character: Character | null; botSpeed?: number;
  eliminated: boolean; x: number; y: number; vx: number; vy: number;
  section: number; laps: number; grounded: boolean; hook: number | null;
  controls: Controls; inputAt: number; jumpQueued: boolean;
};

export type Room = {
  id: string; name: string; createdAt: number; updatedAt: number;
  maxPlayers: number; autoStart: boolean; host?: string | null; solo?: boolean;
  phase: "lobby" | "countdown" | "racing" | "end";
  phaseEndsAt: number; tickAt: number; raceAt: number;
  match: number; round: number; players: Player[]; lastOut: string | null; winner: string | null;
  camera: { x: number; y: number }; leader: string | null;
};

function spawn(): Pick<Player, "x" | "y" | "vx" | "vy" | "section" | "laps" | "grounded" | "hook" | "controls" | "inputAt" | "jumpQueued"> {
  return {
    x: TRACK.left + 80, y: TRACK.upper, vx: 0, vy: 0, section: 0,
    laps: 0, grounded: true, hook: null, controls: { ...neutral }, inputAt: 0, jumpQueued: false,
  };
}

export function createRoom(name: string, capacity: unknown, autoStart: boolean, now = Date.now()): Room {
  const count = Number(capacity);
  return {
    id: randomUUID(), name, createdAt: now, updatedAt: now,
    maxPlayers: Number.isFinite(count) ? clamp(Math.floor(count), MIN_PLAYERS, MAX_PLAYERS) : 4,
    autoStart, phase: "lobby", phaseEndsAt: 0, tickAt: now, raceAt: 0,
    match: 0, round: 0, players: [], lastOut: null, winner: null, camera: { x: TRACK.left + 80, y: TRACK.upper - 75 }, leader: null,
  };
}

export function join(room: Room, name: string) {
  if (room.solo) throw new GameError("Cette course solo est privée.");
  const existing = room.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (room.phase !== "lobby") throw new GameError("La course a déjà commencé.");
  if (room.players.length >= room.maxPlayers) throw new GameError("La salle est complète.");
  const player: Player = { id: randomUUID(), token: randomUUID(), name, character: null, eliminated: false, ...spawn() };
  room.players.push(player);
  return player;
}

export function createSolo(name: string, bots: unknown, character: unknown, now = Date.now()) {
  if (typeof character !== "string" || !Object.hasOwn(CHARACTERS, character))
    throw new GameError("Choisis un personnage.");
  const count = clamp(Math.floor(Number(bots) || 2), 1, BOT_SPEEDS.length);
  const room = createRoom(`Solo · ${name}`, count + 1, false, now);
  const me = join(room, name);
  me.character = character as Character;
  const opponents = (Object.keys(CHARACTERS) as Character[]).filter((id) => id !== character);
  for (const [index, botSpeed] of BOT_SPEEDS.slice(0, count).entries()) {
    const id = opponents[index];
    room.players.push({
      id: randomUUID(), token: randomUUID(), name: `${CHARACTERS[id].name} (Bot)`,
      character: id, botSpeed, eliminated: false, ...spawn(),
    });
  }
  room.solo = true;
  start(room, now);
  return { room, me };
}

export function replaySolo(room: Room, playerId: string, now = Date.now()) {
  const pilot = room.players.find((p) => p.id === playerId && !p.botSpeed);
  if (!room.solo || !pilot || (room.phase !== "end" && !pilot.eliminated))
    throw new GameError("La course est encore en cours.");
  lobby(room);
  start(room, now);
}

export function lobby(room: Room) {
  room.phase = "lobby";
  room.round = 0;
  room.winner = null;
  room.lastOut = null;
  room.leader = null;
  for (const player of room.players) Object.assign(player, spawn(), { eliminated: false });
}

function nextRound(room: Room, now: number) {
  room.phase = "countdown";
  room.phaseEndsAt = now + 2500;
  room.round++;
  room.leader = null;
  room.camera = { x: TRACK.left + 80, y: TRACK.upper - 75 };
  for (const player of room.players.filter((p) => !p.eliminated)) Object.assign(player, spawn());
}

export function start(room: Room, now = Date.now()) {
  if (room.phase !== "lobby" && room.phase !== "end") return;
  if (room.players.length < MIN_PLAYERS) throw new GameError("Il faut au moins deux pilotes.");
  if (room.players.some((p) => !p.character)) throw new GameError("Chaque pilote doit choisir un personnage.");
  lobby(room);
  room.match++;
  nextRound(room, now);
}

export function choose(room: Room, id: string, character: unknown, now = Date.now()) {
  if (room.phase !== "lobby" || typeof character !== "string" || !Object.hasOwn(CHARACTERS, character)) return;
  const player = room.players.find((p) => p.id === id);
  if (!player) return;
  player.character = character as Character;
  if (room.autoStart && room.players.length === room.maxPlayers && room.players.every((p) => p.character)) start(room, now);
}

function resolveElimination(room: Room, now: number) {
  const survivors = room.players.filter((p) => !p.eliminated);
  if (survivors.length <= 1) {
    room.phase = "end";
    room.winner = survivors[0]?.id ?? null;
  } else {
    nextRound(room, now);
  }
}

export function leave(room: Room, id: string, now = Date.now()) {
  const player = room.players.find((p) => p.id === id);
  if (!player) return;
  room.players = room.players.filter((p) => p.id !== id);
  if ((room.phase === "racing" || room.phase === "countdown") && !player.eliminated) {
    room.lastOut = player.name;
    resolveElimination(room, now);
  }
}

export function input(room: Room, player: Player, raw: Record<string, unknown>, now: number) {
  if (room.phase !== "racing" || raw.match !== room.match || raw.round !== room.round || player.eliminated) return;
  const jump = raw.jump === true;
  if (raw.jumpPressed === true || (jump && !player.controls.jump)) player.jumpQueued = true;
  player.controls = {
    direction: raw.direction === -1 ? -1 : raw.direction === 1 ? 1 : 0,
    jump, grapple: raw.grapple === true,
  };
  player.inputAt = now;
}

function driveBot(p: Player, now: number) {
  const direction = p.section === 2 ? -1 : 1;
  const floor = p.section === 2 ? TRACK.lower : TRACK.upper;
  const jumpDistance = 32 + Math.abs(p.vx) * 0.095;
  const needsJump = OBSTACLES.some((obstacle) => {
    if (obstacle.y !== floor) return false;
    const distance = direction === 1 ? obstacle.x - p.x : p.x - obstacle.x - obstacle.width;
    return distance >= 0 && distance < jumpDistance;
  });
  p.controls = { direction, jump: false, grapple: false };
  p.jumpQueued = p.grounded && p.y === floor && needsJump;
  p.inputAt = now;
}

function move(p: Player, now: number) {
  const dt = STEP / 1000;
  const active = now - p.inputAt <= INPUT_TTL;
  const controls = active ? p.controls : neutral;
  if (!active) p.controls = { ...neutral };

  if (p.section === 1 || p.section === 3) {
    const dropping = p.section === 1;
    p.y += (dropping ? 520 : -440) * dt;
    if (dropping && p.y >= TRACK.lower) {
      p.section = 2;
      p.y = TRACK.lower;
    } else if (!dropping && p.y <= TRACK.upper) {
      p.section = 0;
      p.y = TRACK.upper;
      p.laps++;
    }
    p.grounded = p.section === 0 || p.section === 2;
    p.jumpQueued = false;
    return;
  }

  const floor = p.section === 0 ? TRACK.upper : TRACK.lower;
  if (active && p.jumpQueued && p.grounded) {
    p.vy = -480;
    p.grounded = false;
  }
  p.jumpQueued = false;
  if (!controls.grapple) p.hook = null;
  if (controls.grapple && p.hook === null) {
    let best = 280;
    for (const [i, anchor] of ANCHORS.entries()) {
      if (anchor.y >= floor || anchor.y < floor - 250) continue;
      const distance = Math.hypot(anchor.x - p.x, anchor.y - p.y + 20);
      if (distance < best) {
        best = distance;
        p.hook = i;
      }
    }
  }

  p.vx = controls.direction ? p.vx + controls.direction * 1900 * dt : p.vx * (p.grounded ? 0.88 : 0.98);
  p.vy += 1250 * dt;
  if (p.hook !== null) {
    const anchor = ANCHORS[p.hook];
    const dx = anchor.x - p.x;
    const dy = anchor.y + 12 - p.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    p.vx += dx / distance * 1850 * dt;
    p.vy += dy / distance * 1850 * dt;
    p.vy = Math.max(-570, p.vy);
  }

  const topSpeed = p.hook === null ? p.botSpeed ?? 390 : 570;
  p.vx = clamp(p.vx, -topSpeed, topSpeed);
  const x = clamp(p.x + p.vx * dt, TRACK.left, TRACK.right);
  let y = Math.max(floor - 235, p.y + p.vy * dt);
  if (y === floor - 235 && p.vy < 0) p.vy = 0;
  let landing = floor;
  let blocked = false;
  for (const obstacle of OBSTACLES) {
    if (obstacle.y !== floor || x + 12 <= obstacle.x || x - 12 >= obstacle.x + obstacle.width) continue;
    const top = floor - obstacle.height;
    if (p.y <= top + 0.1) landing = top;
    else if (y > top) blocked = true;
  }
  if (blocked) p.vx = 0;
  else p.x = x;
  p.grounded = y >= landing;
  if (p.grounded) {
    y = landing;
    p.vy = 0;
  }
  p.y = y;

  if ((p.section === 0 && p.x >= TRACK.right) || (p.section === 2 && p.x <= TRACK.left)) {
    p.section++;
    p.y = floor;
    p.vx = 0;
    p.vy = 0;
    p.hook = null;
  }
}

function progress(p: Player) {
  const straight = TRACK.right - TRACK.left;
  const rise = TRACK.lower - TRACK.upper;
  const sections = [p.x - TRACK.left, straight + p.y - TRACK.upper, straight + rise + TRACK.right - p.x, 2 * straight + rise + TRACK.lower - p.y];
  return p.laps * 2 * (straight + rise) + sections[p.section];
}

export function advance(room: Room, now: number) {
  let changed = false;
  if (room.phase === "countdown" && now >= room.phaseEndsAt) {
    room.phase = "racing";
    room.tickAt = room.phaseEndsAt;
    room.raceAt = room.phaseEndsAt;
    changed = true;
  }
  if (room.phase !== "racing") return changed;
  // A room sleeps without clients. Resume without integrating minutes of old controls.
  room.tickAt = Math.max(room.tickAt, now - 1000);
  while (room.phase === "racing" && room.tickAt + STEP <= now) {
    room.tickAt += STEP;
    changed = true;
    const players = room.players.filter((p) => !p.eliminated);
    for (const player of players) {
      if (player.botSpeed) driveBot(player, room.tickAt);
      move(player, room.tickAt);
    }
    players.sort((a, b) => progress(b) - progress(a));
    const leader = players[0];
    if (!leader) break;
    room.leader = leader.id;
    room.camera.x += (leader.x - room.camera.x) * 0.13;
    room.camera.y += (leader.y - 65 - room.camera.y) * 0.19;
    if (room.tickAt - room.raceAt < 1600) continue;
    const outside = players.slice(1).reverse().find((p) =>
      Math.abs(p.x - room.camera.x) > VIEW.width / 2 + 12 ||
      p.y < room.camera.y - VIEW.height / 2 ||
      p.y - 32 > room.camera.y + VIEW.height / 2);
    if (outside) {
      outside.eliminated = true;
      room.lastOut = outside.name;
      resolveElimination(room, room.tickAt);
    }
  }
  return changed;
}

export function summarize(room: Room) {
  return { id: room.id, name: room.name, phase: room.phase, maxPlayers: room.maxPlayers, players: room.players.length, autoStart: room.autoStart, solo: !!room.solo };
}

export function view(room: Room, id: string | null) {
  const { players, id: roomId, name, phase, phaseEndsAt, match, round, lastOut, winner, camera, leader, maxPlayers, autoStart, host } = room;
  return {
    id: roomId, name, phase, maxPlayers, autoStart, host, solo: !!room.solo, phaseEndsAt, match, round, lastOut, winner, camera, leader, serverNow: Date.now(),
    me: players.some((p) => p.id === id) ? { id } : null,
    players: players.map(({ id, name, character, eliminated, x, y, vx, vy, grounded, hook, laps, section, botSpeed }) =>
      ({ id, name, character, eliminated, x, y, vx, vy: section === 3 ? -440 : vy, grounded, hook, laps, bot: !!botSpeed, facing: section === 2 ? -1 : 1 })),
  };
}

export type RoomView = ReturnType<typeof view>;

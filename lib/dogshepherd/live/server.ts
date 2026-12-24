/**
 * Serveur en direct de Dog Shepherd (`ds-live`) : un petit serveur Node à part, à côté de Next.js.
 * - GET  /ds-live/rooms : liste des salles (JSON) ; GET /ds-live/health : « ok ».
 * - WS   /ds-live/ws    : le jeu (messages de protocol.ts). Premier message : { t: "hello", ticket } (ticket.ts).
 *
 * Sur le VPS : service systemd `ds-live` (scripts/setup-ds-live.sh), Caddy envoie /ds-live/* sur le port 3001.
 * Compilé en JavaScript au déploiement (npm run build → .ds-live/) : le Node du VPS ne lit pas le TypeScript.
 * En local : `npm run live` (le jeu s'y connecte tout seul quand la page est servie sur le port 3000).
 */
import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { kartServer } from "../../kart/live/server.ts";
import { tagServer } from "../../tagtag/server.ts";
import { LiveHub } from "./hub.ts";
import { LIVE_PATH, LIVE_PORT, type ServerMsg } from "./protocol.ts";
import { readTicket } from "./ticket.ts";

const PORT = Number(process.env.DS_LIVE_PORT) || LIVE_PORT;
/** essais en local : DS_LIVE_MIN=1 pour lancer une partie seul */
const hub = new LiveHub({ minPlayers: Number(process.env.DS_LIVE_MIN) || undefined });

const kart = kartServer();

const http = createServer((req, res) => {
  const url = (req.url ?? "").split("?")[0];
  const json = (code: number, body: unknown) => {
    res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "GET" && url === `${LIVE_PATH}/rooms`) return json(200, { rooms: hub.summaries() });
  if (req.method === "GET" && url === `${LIVE_PATH}/health`) return json(200, { ok: true, rooms: hub.rooms.size, conns: hub.conns.size, kart: { rooms: kart.hub.rooms.size, conns: kart.hub.conns.size } });
  json(404, { error: "Introuvable." });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const tag = tagServer();
http.on("upgrade", (req, socket, head) => {
  if (req.url === `${LIVE_PATH}/tag-tag`) return tag.handleUpgrade(req, socket, head, ws => tag.emit("connection", ws));
  if (req.url === `${LIVE_PATH}/kart`) return kart.wss.handleUpgrade(req, socket, head, (ws) => kart.wss.emit("connection", ws));
  if ((req.url ?? "").split("?")[0] !== `${LIVE_PATH}/ws`) return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
});

/** au plus tant de messages par seconde et par joueur (la manette en envoie ~20) */
const MAX_MSG_PER_S = 80;

wss.on("connection", (ws: WebSocket & { alive?: boolean }) => {
  const send = (msg: ServerMsg) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };
  const conn = hub.connect(send);
  let count = 0, since = Date.now();
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));
  ws.on("message", (data) => {
    const now = Date.now();
    if (now - since > 1000) {
      since = now;
      count = 0;
    }
    if (++count > MAX_MSG_PER_S) return;
    let msg: { t?: unknown; ticket?: unknown };
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }
    try {
      hub.handle(conn, msg, msg?.t === "hello" ? readTicket(msg.ticket) : undefined);
    } catch (e) {
      console.error("ds-live :", e);
      send({ t: "error", message: "Erreur du serveur." });
    }
  });
  ws.on("close", () => hub.disconnect(conn));
});

// connexions mortes (téléphone en veille, réseau coupé) : fermées au bout de ~30 s
setInterval(() => {
  for (const ws of wss.clients as Set<WebSocket & { alive?: boolean }>) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 15_000);

// boucle du jeu : le hub fait le compte des pas à jouer (30 par seconde)
setInterval(() => {
  try {
    hub.tick();
  } catch (e) {
    console.error("ds-live :", e);
  }
}, 10);

http.listen(PORT, "127.0.0.1", () => console.log(`ds-live : port ${PORT}`));

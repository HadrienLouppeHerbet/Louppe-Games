/** Grand Prix de la ferme à plusieurs : les WebSockets de /ds-live/kart, dans le même service que Dog Shepherd et Tag-Tag. */
import { WebSocketServer, type WebSocket } from "ws";
import { readTicket } from "../../dogshepherd/live/ticket.ts";
import { KartHub } from "./hub.ts";
import { recordArrival } from "./record.ts";

const MAX_MSG_PER_S = 80;
/** octets en attente chez un joueur au réseau lent : au-delà, on saute des états au lieu de les empiler */
const MAX_WAITING = 4000;

export function kartServer() {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false }), hub = new KartHub({ onArrival: recordArrival }), alive = new WeakSet<WebSocket>();
  wss.on("connection", (ws: WebSocket) => {
    const conn = hub.connect((m) => {
      if (ws.readyState !== ws.OPEN) return;
      if (m instanceof Uint8Array) { if (ws.bufferedAmount < MAX_WAITING) ws.send(m); } else ws.send(JSON.stringify(m));
    });
    let count = 0, since = Date.now();
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
    ws.on("error", () => ws.terminate());
    ws.on("message", (data) => {
      const now = Date.now();
      if (now - since > 1000) { since = now; count = 0; }
      if (++count > MAX_MSG_PER_S) return;
      try {
        const m = JSON.parse(String(data));
        hub.handle(conn, m, m?.t === "hello" ? readTicket(m.ticket) : undefined);
      } catch (e) { if (!(e instanceof SyntaxError)) console.error("kart :", e); }
    });
    ws.on("close", () => hub.disconnect(conn));
  });
  setInterval(() => { for (const ws of wss.clients) { if (!alive.has(ws)) { ws.terminate(); continue; } alive.delete(ws); ws.ping(); } }, 15_000).unref();
  setInterval(() => { try { hub.tick(); } catch (e) { console.error("kart :", e); } }, 8).unref();
  return { wss, hub };
}

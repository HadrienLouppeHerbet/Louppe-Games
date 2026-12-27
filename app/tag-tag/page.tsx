"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { useLang } from "@/lib/i18n";
import { useSession, useAdminAway, api } from "@/lib/client";
import StudentBar from "@/components/StudentBar";
import { GameBar } from "@/components/common";
import { InviteQr, useInvited } from "@/components/Qr";
import { LIVE_PATH, LIVE_PORT } from "@/lib/dogshepherd/live/protocol";
import { expand, type View } from "@/lib/tagtag/game";
import { motion } from "@/lib/tagtag/motion";
import { DEFAULT_MAP, mapById, playableMaps } from "@/lib/tagtag/maps";
import { POINTS_PER_ROUND, PTS_PER_SECOND, SEEN_BONUS, VISION } from "@/lib/tagtag/rules";
import { coefOf } from "@/lib/gameCoef";
import { SoundButton } from "@/components/Sound";
import { listen, play } from "@/lib/sound/engine";
import { tagCues } from "@/lib/sound/live";
import { renderer } from "./draw";
import { CAT_PORTRAIT, portrait, saveModel, savedModel } from "./persos";
import { mfrRenderer, zoneRenderer } from "./drawMfr";
import "./tag.css";
/** rayon du joystick flottant (px), le même que Dog Shepherd */
const JOY_R = 55;
/** points au classement du vainqueur par manche (× coefficient de Tag-Tag, lib/gameCoef.ts) */
const PER_ROUND = POINTS_PER_ROUND * coefOf("tag-tag");

/** `ack`, `age` : dernière commande prise en compte par le serveur (lib/tagtag/motion.ts) */
type Frame = { room: View; me: number; now: number; stamp: number; ack?: number; age?: number };
type Summary = { code: string; map: string; host: string; teacher?: boolean; count: number; cap: number };
/** Choix du personnage dans le salon : garçon ou fille, dans la couleur de maillot donnée par le serveur. */
function ModelChoice({ mine, pick }: { mine?: { g: 0 | 1; c: number }; pick: (g: 0 | 1) => void }) {
  const { t } = useLang();
  if (!mine) return null;
  return (
    <div className="ttLook" role="group" aria-label={t("Ton personnage", "Your character")}>
      <span>{t("Ton personnage", "Your character")}</span>
      {([0, 1] as const).map((g) => (
        <button key={g} className={mine.g === g ? "on" : ""} aria-pressed={mine.g === g} onClick={() => mine.g !== g && pick(g)}>
          <img src={portrait({ g, c: mine.c })} alt="" />
          {g === 0 ? t("Garçon", "Boy") : t("Fille", "Girl")}
        </button>
      ))}
    </div>
  );
}

export default function Tag() {
  const { session } = useSession();
  useAdminAway(session);
  const { t, lang } = useLang();
  const socket = useRef<WebSocket | null>(null);
  const [state, set] = useState<Frame | null>(null),
    [list, rooms] = useState<Summary[]>([]),
    [status, info] = useState("connecting"),
    [err, error] = useState(false);
  const send = useCallback((m: object) => {
    if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(m));
  }, []);
  useEffect(() => {
    let alive = true,
      timer = 0;
    async function connect() {
      try {
        const { ticket } = await api<{ ticket: string }>("/api/tag-tag/ticket", { method: "POST" });
        if (!alive) return;
        const l = location;
        const ws = (socket.current = new WebSocket(
          (l.protocol === "https:" ? "wss://" : "ws://") +
            (l.port === "3000" ? l.hostname + ":" + LIVE_PORT : l.host) +
            LIVE_PATH +
            "/tag-tag",
        ));
        ws.onopen = () => ws.send(JSON.stringify({ ticket, v: 3 }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.ok) info("ok");
          if (m.error) error(true);
          if (m.list) {
            rooms(m.list);
            set(null);
          }
          if (m.room) {
            set({ ...m, stamp: performance.now() });
            error(false);
          }
          // état court pendant la manche : complété avec le dernier état complet
          if (m.f) {
            const stamp = performance.now();
            set((old) => old && { room: expand(old.room, m.f), me: old.me, now: m.now, ack: m.ack, age: m.age, stamp });
          }
        };
        ws.onclose = (e) => {
          if (!alive) return;
          if (e.code === 4001) {
            set(null);
            info("other");
            return;
          }
          info("offline");
          timer = window.setTimeout(connect, 1600);
        };
      } catch {
        if (alive) {
          info("login");
          timer = window.setTimeout(connect, 4000);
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
  useInvited(status === "ok", (code) => send({ t: "join", code, g: savedModel() }));
  const heard = useRef<Frame | null>(null);
  useEffect(listen, []);
  useEffect(() => {
    if (heard.current && state && heard.current.room.code === state.room.code) play(tagCues(heard.current, state));
    heard.current = state;
  }, [state]);
  const r = state?.room,
    me = state?.me,
    host = !r?.teacher && r?.players[0]?.n === me;
  const message =
    status === "ok"
      ? ""
      : status === "other"
        ? t("Compte ouvert ailleurs.", "Account active elsewhere.")
        : status === "login"
          ? t("Vérifie ta connexion au site.", "Check your login.")
          : t("Connexion au serveur…", "Connecting…");
  if (state && r && r.phase !== "wait" && r.phase !== "end")
    return <Arena frame={state} send={send} message={message} />;
  if (!r)
    return (
      <Launch
        session={session}
        list={list}
        message={message}
        failed={err}
        create={(o) => (error(false), send({ t: "create", ...o, g: savedModel() }))}
        join={(code) => (error(false), send({ t: "join", code, g: savedModel() }))}
      />
    );
  const end = r?.phase === "end";
  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="tt">
        <div className="ttHero">
          <div>
            <small>LOUPPE GAMES</small>
            <strong>
              TAG<span> TAG</span>
            </strong>
            {t("Échappe au chat !", "Escape the cat!")}
          </div>
          <img src="/games/tagtag.webp" alt="" />
        </div>
        {message && <p role="status">{message}</p>}
        {r && (
          <>
            <section>
              <small>{end ? t("CLASSEMENT FINAL", "FINAL SCORES") : r.teacher ? t("SALLE DU", "ROOM OF THE") : t("SALLE DE", "ROOM OF")}</small>
              <h2>
                {end
                  ? "🏆 " +
                    r.players
                      .filter((p) => p.pts === Math.max(...r.players.map((q) => q.pts)))
                      .map((p) => p.name)
                      .join(" · ")
                  : r.teacher ? t("Formateur", "Teacher") : r.players[0]?.name.split(" ")[0]}
              </h2>
              <p>
                {mapById(r.map).name[lang]} · {r.players.length}/{r.cap} {t("joueurs", "players")} · {r.rounds} × {r.seconds} s
              </p>
              <p className="small">
                {r.players.some((p) => p.bot)
                  ? t("🤖 Partie avec des robots (test) : pas de points au classement.", "🤖 Game with robots (test): no leaderboard points.")
                  : end && r.players.some((p) => p.pts !== r.players[0].pts)
                  ? t(`🏆 +${PER_ROUND * r.rounds} pts au classement pour le vainqueur (élèves inscrits)`, `🏆 +${PER_ROUND * r.rounds} leaderboard pts for the winner (registered students)`)
                  : end
                    ? t("Égalité parfaite : pas de points au classement.", "Perfect tie: no leaderboard points.")
                    : t(`Le vainqueur gagne ${PER_ROUND * r.rounds} pts au classement (${PER_ROUND} par manche).`, `The winner earns ${PER_ROUND * r.rounds} leaderboard pts (${PER_ROUND} per round).`)}
              </p>
              <ModelChoice mine={r.players.find((p) => p.n === me)} pick={(g) => (saveModel(g), send({ t: "look", g }))} />
              {[...r.players]
                .sort((a, b) => b.pts - a.pts)
                .map((p) => (
                  <div className="ttPlayer" key={p.n}>
                    <img src={portrait(p)} alt="" />
                    <b>
                      {p.name}
                      {p.n === me ? t(" (toi)", " (you)") : ""}
                    </b>
                    {p.away ? "…" : end ? p.pts + " pt" : !r.teacher && p === r.players[0] ? t("Hôte", "Host") : p.bot ? "🤖" : "✓"}
                  </div>
                ))}
              {host && r.phase === "wait" && r.players.length < r.cap && <InviteQr slug="tag-tag" id={r.code} className="ttAlt" />}
              {host && (r.phase === "wait" || r.players.some((p) => p.bot)) && (
                <div className="ttBots">
                  {r.phase === "wait" && (
                    <button className="ttAlt" disabled={r.players.length >= r.cap} onClick={() => send({ t: "bot" })}>
                      🤖 {t("Ajouter un robot", "Add a robot")}
                    </button>
                  )}
                  {r.players.some((p) => p.bot) && (
                    <button className="ttAlt" onClick={() => send({ t: "unbot" })}>
                      {t("Retirer un robot", "Remove a robot")}
                    </button>
                  )}
                </div>
              )}
              {host ? (
                <button
                  disabled={!!message || (!end && (r.players.length !== r.cap || r.players.some((p) => p.away)))}
                  onClick={() => send({ t: end ? "reset" : "start" })}
                >
                  {end ? t("Rejouer", "Play again") : t("Lancer la partie", "Start game")}
                </button>
              ) : (
                <p>{r.teacher ? t("Le formateur lance la partie…", "Your teacher starts the game…") : t("En attente de l’hôte…", "Waiting for host…")}</p>
              )}
              <button className="ttAlt" onClick={() => send({ t: "leave" })}>
                {t("Quitter la salle", "Leave room")}
              </button>
            </section>
          </>
        )}
      </main>
    </>
  );
}
type Settings = { cap: number; rounds: number; seconds: number; map: string; bots?: number };

/**
 * Accueil comme les autres jeux : onglets Rejoindre (salles ouvertes du serveur en direct, sans code à taper),
 * Créer (l'élève devient l'hôte) et Robots (l'élève contre des robots, la partie démarre tout de suite).
 */
function Launch({ session, list, message, failed, create, join }: { session: ReturnType<typeof useSession>["session"]; list: Summary[]; message: string; failed: boolean; create: (o: Settings) => void; join: (code: string) => void }) {
  const { t, lang } = useLang();
  const [picked, setTab] = useState<"join" | "create" | "solo" | null>(null);
  const tab = picked ?? (list.length ? "join" : "create");
  const [cap, size] = useState(4),
    [bots, setBots] = useState(3),
    [rounds, round] = useState(3),
    [seconds, duration] = useState(60),
    [map, pick] = useState(DEFAULT_MAP);
  const student = !!session?.student || !!session?.staff;
  const chips = (label: string, value: number, set: (n: number) => void, options: number[], unit = "") => (
    <>
      <div className="rl-label">{label}</div>
      <div className="rl-chips" role="radiogroup" aria-label={label}>
        {options.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? "active" : ""} onClick={() => set(n)}>
            {n}
            {unit}
          </button>
        ))}
      </div>
    </>
  );
  const settings = (solo: boolean) => (
    <div className="stack rl-create">
      {solo ? chips(t("Nombre de robots", "Number of robots"), bots, setBots, [1, 2, 3, 4, 5, 7]) : chips(t("Nombre de joueurs", "Number of players"), cap, size, [2, 3, 4, 5, 6, 8, 10, 12])}
      {chips(t("Manches", "Rounds"), rounds, round, [1, 3, 5, 7])}
      {chips(t("Durée d'une manche", "Round length"), seconds, duration, [30, 60, 90, 120], " s")}
      <div className="rl-label">{t("Carte", "Map")}</div>
      <div className="ttMaps" role="radiogroup" aria-label={t("Carte", "Map")}>
        {playableMaps().map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={map === m.id} className={map === m.id ? "on" : ""} onClick={() => pick(m.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/tag-tag/${m.id}/mini-ext.webp`} alt="" />
            {m.name[lang]}
          </button>
        ))}
      </div>
      {student ? (
        <button className="btn" disabled={!!message} onClick={() => create(solo ? { cap: bots + 1, bots, rounds, seconds, map } : { cap, rounds, seconds, map })}>
          {solo ? `▶ ${t("Jouer", "Play")}` : t("Créer ma salle", "Create my room")}
        </button>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{t("Connecte-toi pour jouer.", "Log in to play.")}</p>
      )}
    </div>
  );
  return (
    <>
      <StudentBar session={session} />
      <main className={`container narrow stack rl-page rl-on-${tab}`}>
        <GameBar slug="tag-tag" session={session} rules={<>
                <p>{t("Un joueur est le chat : il doit toucher un autre joueur pour lui passer le rôle. Le nouveau chat est ralenti un court instant.", "One player is the cat: touch another player to pass the role. The new cat is slowed down for a moment.")}</p>
                <p>{t(`Tant que tu n'es pas le chat, tu gagnes ${PTS_PER_SECOND} points par seconde, ×${SEEN_BONUS} quand le chat est dans ton champ de vision.`, `While you're not the cat, you earn ${PTS_PER_SECOND} points per second, ×${SEEN_BONUS} when the cat is in sight.`)}</p>
                <p>{t("On peut entrer dans les bâtiments par les portes ouvertes et se cacher derrière le décor. Le chat a une boussole qui montre le joueur le plus proche.", "You can enter buildings through the open doors and hide behind the scenery. The cat has a compass pointing to the nearest player.")}</p>
                <p>{t(`Le vainqueur gagne ${PER_ROUND} pts au classement par manche jouée (pas contre les robots).`, `The winner earns ${PER_ROUND} leaderboard pts per round played (not against robots).`)}</p>
              </>} />
        {message && <p className="muted" role="status">{message}</p>}
        {failed && <div className="error">{t("Cette salle n'est plus ouverte.", "This room is no longer open.")}</div>}
        <div className="rl-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "join"} className={tab === "join" ? "active" : ""} onClick={() => setTab("join")}>
            {t("Rejoindre", "Join")} {list.length > 0 && <span className="rl-count">{list.length}</span>}
          </button>
          <button role="tab" aria-selected={tab === "create"} className={tab === "create" ? "active" : ""} onClick={() => setTab("create")}>
            {t("Créer", "Create")}
          </button>
          <button role="tab" aria-selected={tab === "solo"} className={tab === "solo" ? "active" : ""} onClick={() => setTab("solo")}>
            {t("Robots", "Robots")}
          </button>
        </div>
        {tab === "join" && (
          <div className="card">
            {list.length === 0 && <p className="muted">{t("Aucune salle n'est ouverte pour l'instant. Crée la tienne !", "No room is open yet. Create yours!")}</p>}
            {list.map((s) => (
              <div key={s.code} className="room-item">
                <div>
                  <div style={{ fontWeight: 800 }}>
                    {mapById(s.map).name[lang]}
                    <span className="badge" style={{ marginLeft: 6 }}>
                      {s.teacher ? <>🎓 {t("Salle du formateur", "Teacher's room")}</> : <>🏠 {t("hôte", "host")} : {s.host}</>}
                    </span>
                  </div>
                  <div className="small muted">
                    {s.count}/{s.cap} {t("joueurs", "players")} · {t("en attente", "waiting")}
                  </div>
                </div>
                <button className="btn small" disabled={!!message} onClick={() => join(s.code)}>
                  {t("Rejoindre", "Join")}
                </button>
              </div>
            ))}
            {list.length === 0 && (
              <button className="btn" style={{ marginTop: 8 }} onClick={() => setTab("create")}>
                {t("Créer ma salle", "Create my room")}
              </button>
            )}
          </div>
        )}
        {tab === "create" && (
          <div className="card stack">
            <p className="small muted" style={{ margin: 0 }}>{t("Tu deviens l'hôte : tu lances la partie quand tout le monde est là.", "You become the host: you start the game when everyone is there.")}</p>
            {settings(false)}
          </div>
        )}
        {tab === "solo" && (
          <div className="card stack">
            <h2 style={{ margin: 0 }}>🤖 {t("Jouer contre les robots", "Play the robots")}</h2>
            <p className="small muted" style={{ margin: 0 }}>{t("Toi contre des robots, pour t'entraîner. Pas de points au classement.", "You against robots, to practise. No leaderboard points.")}</p>
            {settings(true)}
          </div>
        )}
      </main>
    </>
  );
}

function Arena({ frame, send, message }: { frame: Frame; send: (m: object) => void; message: string }) {
  const { lang, t } = useLang(),
    canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef(frame),
    stick = useRef({ x: 0, y: 0 }),
    [joy, setJoy] = useState<{ id: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  latest.current = frame;
  // son personnage prédit, les autres lissés (lib/tagtag/motion.ts)
  const moves = useRef<{ m: ReturnType<typeof motion>; key: string } | null>(null);
  const key = frame.room.code + frame.room.map + frame.room.round;
  useEffect(() => {
    if (moves.current?.key !== key) moves.current = { key, m: motion(mapById(frame.room.map)) };
    moves.current.m.push({ now: frame.now, stamp: frame.stamp, seen: frame.room.seen, ack: frame.ack, age: frame.age }, frame.me);
  }, [frame, key]);
  // écran tactile : joystick sous le doigt ; PC : clavier seulement, comme Dog Shepherd
  const [touch, setTouch] = useState(true);
  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);
  const { room: r, me, now } = frame;
  const cat = r.players.find((p) => p.n === r.cat),
    self = r.players.find((p) => p.n === me)!;
  // même règle que le serveur (eyesOnCat) : le chat fait partie des joueurs que je vois, à moins de VISION
  const mine = r.seen.find((p) => p.n === me),
    seenCat = r.seen.find((p) => p.n === r.cat),
    bonus = r.phase === "play" && me !== r.cat && !!mine && !!seenCat && Math.hypot(mine.x - seenCat.x, mine.y - seenCat.y) <= VISION;
  const left = Math.max(0, Math.ceil((r.until - now) / 1000));
  useEffect(() => {
    const draw = ({ mfr: mfrRenderer, zone: zoneRenderer }[latest.current.room.map] ?? renderer)(canvas.current!),
      keys = new Set<string>();
    let raf = 0;
    /** dernière commande envoyée (et prédite) */
    let sent = { x: 0, y: 0, at: 0 };
    function paint(time: number) {
      const f = latest.current,
        g = f.room;
      const now = f.now + time - f.stamp;
      const m = mapById(g.map);
      const steer =
        g.phase === "play" && now < g.until && (g.teacher || !g.players.some((p) => p.away))
          ? { x: sent.x, y: sent.y, speed: f.me !== g.cat ? m.speed : now < g.lock ? m.slow : m.catSpeed }
          : null;
      const seen = moves.current?.m.at(time, f.me, steer);
      draw(seen?.length ? { ...g, seen } : g, f.me, time, now, lang === "en");
      raf = requestAnimationFrame(paint);
    }
    raf = requestAnimationFrame(paint);
    const down = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow")) e.preventDefault();
      keys.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const stop = () => {
      keys.clear();
      stick.current = { x: 0, y: 0 };
      setJoy(null);
      sent = { x: 0, y: 0, at: performance.now() };
      send({ t: "move", x: 0, y: 0, i: Math.round(sent.at), r: latest.current.now });
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    const has = (...k: string[]) => Number(k.some((a) => keys.has(a)));
    const id = setInterval(() => {
      const x = has("arrowright", "d") - has("arrowleft", "q", "a"),
        y = has("arrowdown", "s") - has("arrowup", "z", "w");
      const v = x || y ? { x, y } : stick.current;
      // à chaque changement, sinon 7 fois par seconde : beaucoup moins de petits messages sur le wifi
      const t = performance.now();
      const x1 = Math.round(v.x * 100) / 100,
        y1 = Math.round(v.y * 100) / 100;
      const changed = Math.abs(x1 - sent.x) + Math.abs(y1 - sent.y) > 0.06 || (!x1 && !y1 && (sent.x || sent.y));
      if (t - sent.at < (changed ? 50 : 150)) return;
      sent = { x: x1, y: y1, at: t };
      send({ t: "move", x: x1, y: y1, i: Math.round(t), r: latest.current.now });
    }, 20);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", stop);
    };
  }, [lang, send]);
  /*
   * Joystick flottant, comme Dog Shepherd : invisible au départ, il apparaît là où le joueur pose le doigt,
   * le personnage suit le doigt autour de ce point, et il disparaît quand le doigt se lève.
   */
  const joyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joy) return; // un seul doigt
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    stick.current = { x: 0, y: 0 };
    setJoy({ id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  };
  const joyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joy || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox,
      dy = e.clientY - joy.oy;
    const l = Math.hypot(dx, dy);
    if (l > JOY_R) {
      dx = (dx / l) * JOY_R;
      dy = (dy / l) * JOY_R;
    }
    stick.current = l < JOY_R * 0.15 ? { x: 0, y: 0 } : { x: dx / JOY_R, y: dy / JOY_R };
    setJoy({ ...joy, dx, dy });
  };
  const joyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joy || e.pointerId !== joy.id) return;
    stick.current = { x: 0, y: 0 };
    setJoy(null);
  };
  const paused =
    message || (!r.teacher && r.players.some((p) => p.away) ? t("Pause · reconnexion…", "Paused · reconnecting…") : "");
  return (
    <div className={"ttFull" + (touch ? "" : " ttPc")}>
      <div className="ttArena">
        <canvas ref={canvas} />
        {/* toute la zone de jeu sert à poser le doigt du joystick */}
        {touch && <div className="ttTouch" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyEnd} onPointerCancel={joyEnd} />}
        {joy && (
          <div className="ttJoy" style={{ left: joy.ox - JOY_R, top: joy.oy - JOY_R, width: JOY_R * 2, height: JOY_R * 2 }}>
            <div style={{ transform: `translate(${joy.dx}px, ${joy.dy}px)` }} />
          </div>
        )}
        <div className="ttHud">
          <button
            aria-label={t("Quitter", "Leave")}
            onClick={() => {
              if (confirm(t("Quitter la partie ?", "Leave game?"))) send({ t: "leave" });
            }}
          >
            ×
          </button>
          <SoundButton className="ttSound" />
          <b>
            {t("Manche", "Round")} {r.round}/{r.rounds}
          </b>
          <strong style={{ color: left <= 10 ? "#ff9b72" : "#ffe698" }}>
            {r.phase === "play" ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") : "–:––"}
          </strong>
          <b className={bonus ? "ttBonus" : ""}>
            {self.pts} pt{bonus ? " ×" + SEEN_BONUS : ""}
          </b>
        </div>
        {r.near !== undefined && (
          <div className="ttCompass" title={t("Joueur le plus proche", "Nearest player")}>
            <div style={{ transform: `rotate(${r.near}rad)` }} />
          </div>
        )}
        <div className={"ttRole " + (me === r.cat ? "hot" : "")}>
          <img src={CAT_PORTRAIT} alt="" />
          {me === r.cat ? t("Tu es le chat !", "You’re it!") : t("Chat · ", "It · ") + cat?.name}
        </div>
        {(paused || r.phase !== "play") && (
          <div className="ttBanner">
            {paused ||
              (r.phase === "ready" ? (
                <>
                  {t("Départ dans ", "Starting in ")}
                  {left}
                  <small>{touch ? t("Pose le doigt où tu veux pour bouger", "Touch anywhere to move") : t("Flèches ou ZQSD pour bouger", "Arrow keys or WASD to move")}</small>
                </>
              ) : (
                <>
                  {t("Fin de manche · ", "End of round · ") + self.pts + " pt"}
                  <small>
                    {t("Prochaine manche dans ", "Next round in ")}
                    {left} s
                  </small>
                </>
              ))}
          </div>
        )}
      </div>
      {!touch && <p className="ttKeys">{t("Flèches ou ZQSD : déplacer ton personnage", "Arrow keys or WASD: move your character")}</p>}
    </div>
  );
}

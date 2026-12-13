"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { useLang } from "@/lib/i18n";
import { useSession, useAdminAway, api } from "@/lib/client";
import StudentBar from "@/components/StudentBar";
import { LIVE_PATH, LIVE_PORT } from "@/lib/dogshepherd/live/protocol";
import { animals, type View } from "@/lib/tagtag/game";
import { DEFAULT_MAP, mapById, playableMaps } from "@/lib/tagtag/maps";
import { POINTS_PER_ROUND, PTS_PER_SECOND, SEEN_BONUS, VISION } from "@/lib/tagtag/rules";
import { renderer } from "./draw";
import { CAT_PORTRAIT, portrait, saveModel, savedModel } from "./persos";
import { mfrRenderer, zoneRenderer } from "./drawMfr";
import "./tag.css";
/** rayon du joystick flottant (px), le même que Dog Shepherd */
const JOY_R = 55;

type Frame = { room: View; me: number; now: number; stamp: number };
type Summary = { code: string; map: string; host: string; count: number; cap: number };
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
    [code, change] = useState(""),
    [status, info] = useState("connecting"),
    [err, error] = useState(false);
  const [cap, size] = useState(4),
    [rounds, round] = useState(5),
    [seconds, duration] = useState(60),
    [map, pick] = useState(DEFAULT_MAP);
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
        ws.onopen = () => ws.send(JSON.stringify({ ticket }));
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
  const r = state?.room,
    me = state?.me,
    host = r?.players[0]?.n === me;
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
        {!r ? (
          <>
            <p>
              {t(
                `Touche un joueur pour lui passer le rôle du chat. Tant que tu n'es pas le chat, tu gagnes ${PTS_PER_SECOND} points par seconde, ×${SEEN_BONUS} quand le chat est dans ton champ de vision.`,
                `Touch another player to pass the tag. While you're not the cat, you earn ${PTS_PER_SECOND} points per second, ×${SEEN_BONUS} when the cat is in sight.`,
              )}
            </p>
            <section>
              <h2>{t("Créer une salle", "Create a room")}</h2>
              <div className="ttRow">
                {[
                  [t("Joueurs", "Players"), cap, size, animals.map((_, i) => i + 1).slice(1)],
                  [t("Manches", "Rounds"), rounds, round, [1, 3, 5, 7]],
                  [t("Durée", "Time"), seconds, duration, [30, 60, 90, 120]],
                ].map(([label, v, f, options], i) => (
                  <label key={i}>
                    {String(label)}
                    <select value={Number(v)} onChange={(e) => (f as (n: number) => void)(+e.target.value)}>
                      {(options as number[]).map((n) => (
                        <option key={n} value={n}>
                          {n}
                          {i === 2 ? " s" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="ttMaps" role="radiogroup" aria-label={t("Carte", "Map")}>
                {playableMaps().map((m) => (
                  <button key={m.id} role="radio" aria-checked={map === m.id} className={map === m.id ? "on" : ""} onClick={() => pick(m.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.id === "mfr" || m.id === "zone" ? `/tag-tag/${m.id}/mini-ext.webp` : "/games/tagtag.webp"} alt="" />
                    {m.name[lang]}
                  </button>
                ))}
              </div>
              <button disabled={!!message} onClick={() => send({ t: "create", cap, rounds, seconds, map, g: savedModel() })}>
                {t("Créer la salle", "Create room")}
              </button>
            </section>
            <section>
              <h2>{t("Rejoindre une salle", "Join a room")}</h2>
              <form
                className="ttRow"
                onSubmit={(e) => {
                  e.preventDefault();
                  send({ t: "join", code, g: savedModel() });
                }}
              >
                <input
                  aria-label="Code"
                  placeholder="Code"
                  inputMode="numeric"
                  maxLength={5}
                  value={code}
                  onChange={(e) => {
                    change(e.target.value.replace(/\D/g, ""));
                    error(false);
                  }}
                />
                <button disabled={!!message || code.length !== 5}>{t("Rejoindre", "Join")}</button>
              </form>
              {err && <p role="alert">{t("Salle introuvable ou complète.", "Room full or unavailable.")}</p>}
              {list.map((s) => (
                <button className="ttAlt" key={s.code} onClick={() => send({ t: "join", code: s.code, g: savedModel() })}>
                  {s.host} · {mapById(s.map).name[lang]} · {s.code}　{s.count}/{s.cap} →
                </button>
              ))}
            </section>
          </>
        ) : (
          <>
            <section>
              <small>{end ? t("CLASSEMENT FINAL", "FINAL SCORES") : t("CODE DE LA SALLE", "ROOM CODE")}</small>
              <h2>
                {end
                  ? "🏆 " +
                    r.players
                      .filter((p) => p.pts === Math.max(...r.players.map((q) => q.pts)))
                      .map((p) => p.name)
                      .join(" · ")
                  : r.code}
              </h2>
              <p>
                {mapById(r.map).name[lang]} · {r.players.length}/{r.cap} {t("joueurs", "players")} · {r.rounds} × {r.seconds} s
              </p>
              <p className="small">
                {r.players.some((p) => p.bot)
                  ? t("🤖 Partie avec des robots (test) : pas de points au classement.", "🤖 Game with robots (test): no leaderboard points.")
                  : end && r.players.some((p) => p.pts !== r.players[0].pts)
                  ? t(`🏆 +${POINTS_PER_ROUND * r.rounds} pts au classement pour le vainqueur (élèves inscrits)`, `🏆 +${POINTS_PER_ROUND * r.rounds} leaderboard pts for the winner (registered students)`)
                  : end
                    ? t("Égalité parfaite : pas de points au classement.", "Perfect tie: no leaderboard points.")
                    : t(`Le vainqueur gagne ${POINTS_PER_ROUND * r.rounds} pts au classement (${POINTS_PER_ROUND} par manche).`, `The winner earns ${POINTS_PER_ROUND * r.rounds} leaderboard pts (${POINTS_PER_ROUND} per round).`)}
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
                    {p.away ? "…" : end ? p.pts + " pt" : p === r.players[0] ? t("Hôte", "Host") : p.bot ? "🤖" : "✓"}
                  </div>
                ))}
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
                <p>{t("En attente de l’hôte…", "Waiting for host…")}</p>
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
function Arena({ frame, send, message }: { frame: Frame; send: (m: object) => void; message: string }) {
  const { lang, t } = useLang(),
    canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef(frame),
    stick = useRef({ x: 0, y: 0 }),
    [joy, setJoy] = useState<{ id: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  latest.current = frame;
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
    function paint(time: number) {
      const f = latest.current;
      draw(f.room, f.me, time, f.now + time - f.stamp, lang === "en");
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
      send({ t: "move", x: 0, y: 0 });
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", stop);
    const has = (...k: string[]) => Number(k.some((a) => keys.has(a)));
    const id = setInterval(() => {
      const x = has("arrowright", "d") - has("arrowleft", "q", "a"),
        y = has("arrowdown", "s") - has("arrowup", "z", "w");
      const v = x || y ? { x, y } : stick.current;
      send({ t: "move", ...v });
    }, 40);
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
    message || (r.players.some((p) => p.away) ? t("Pause · reconnexion…", "Paused · reconnecting…") : "");
  return (
    <div className="ttFull">
      <div className="ttArena">
        <canvas ref={canvas} />
        {/* toute la zone de jeu sert à poser le doigt du joystick */}
        <div className="ttTouch" onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyEnd} onPointerCancel={joyEnd} />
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
                  <small>{t("Pose le doigt où tu veux, ou flèches / ZQSD", "Touch anywhere, or arrows / WASD")}</small>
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
    </div>
  );
}

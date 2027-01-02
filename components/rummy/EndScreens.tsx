"use client";
/**
 * Rami : écrans plein téléphone, sans défilement, de fin de manche et de fin de partie (univers Alpage).
 *  - Fin de manche : les mains de chacun posées sur le pré (combinaisons en bacs de couleur, cartes seules
 *    en orange avec leurs points), puis le compte à rebours de la manche suivante sur la planche.
 *  - Fin de partie : la cérémonie (confettis, podium des 3 premiers), la courbe des totaux manche après manche
 *    et le tableau des scores.
 */
import { seatName } from "@/lib/firstName";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Confetti from "@/components/Confetti";
import { RestartIn } from "@/components/common";
import { rankOf } from "@/components/rummy/Cards";
import { CLIMB_COLORS, describe, RmCard, TRAY_COLORS, useSize } from "@/components/rummy/TableApp";
import { card, ROUND_END_MS, roundName, wildRankForRound, type RoomView } from "@/lib/rummy/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Player = RoomView["players"][number];

const colorOf = (room: RoomView, id: string) => CLIMB_COLORS[Math.max(0, room.order.indexOf(id)) % CLIMB_COLORS.length];
/** prénom (le nom complet pour les robots : « Robot Ada ») */
const firstName = (p: Player) => (p.bot ? p.name : seatName(p.name));

/** Tête d'un joueur : son avatar, le robot, ou son initiale. */
function Head({ room, p, size, ring }: { room: RoomView; p: Player; size: number; ring?: string }) {
  return (
    <span className="rm-end-head" style={{ width: size, height: size, ["--pc" as string]: colorOf(room, p.id), borderColor: ring ?? "#fff" }}>
      {p.look ? (
        <AvatarView avatar={p.look} size="100%" crop="tete" />
      ) : p.bot ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/rummy/grimpeur-robot.webp" alt="" />
      ) : (
        <span className="rm-initial" style={{ fontSize: size * 0.45 }}>{p.name.charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}

/** Compte à rebours en rond (secondes restantes avant `endsAt`, heure du serveur). */
function useLeft(endsAt: number | null, serverNow: number) {
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  return endsAt === null ? 0 : Math.max(0, endsAt - (now + offset));
}

/* ------------------------------ fin de manche ------------------------------ */

export function RummyRoundEnd({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const wild = room.wildRank;
  const left = useLeft(room.phaseEndsAt, room.serverNow);
  const secs = Math.ceil(left / 1000);
  const nextWild = wildRankForRound(room.round + 1);
  // passer l'attente : la manche suivante commence quand tous les joueurs (hors robots) l'ont demandé
  const humans = room.order.filter((id) => !room.players.find((p) => p.id === id)?.bot);
  const votes = room.skipVotes.filter((id) => humans.includes(id)).length;
  const iSkipped = !!room.me && room.skipVotes.includes(room.me.id);
  const [sending, setSending] = useState(false);
  const skip = () => {
    setSending(true);
    act({ action: "skip" }).catch(() => {}).finally(() => setSending(false));
  };

  // une ligne par joueur, dans l'ordre des points de la manche (le moins en premier)
  const rows = useMemo(() => {
    return [...room.results]
      .sort((a, b) => a.penalty - b.penalty || room.order.indexOf(a.playerId) - room.order.indexOf(b.playerId))
      .map((res) => {
        const trays = res.melds.map((m, i) => ({ cards: describe(m, wild, lang).cards, loose: false, color: TRAY_COLORS[i % TRAY_COLORS.length] }));
        if (res.leftover.length) trays.push({ cards: [...res.leftover].sort((x, y) => card(x).rank - card(y).rank || card(x).suit - card(y).suit), loose: true, color: "#e8740c" });
        return { res, p: room.players.find((x) => x.id === res.playerId)!, trays };
      })
      .filter((r) => r.p);
  }, [room.results, room.order, room.players, wild, lang]);

  // taille des cartes : toutes les mains d'une ligne chacune, sans dépasser la hauteur du pré
  const boxRef = useRef<HTMLElement>(null);
  const box = useSize(boxRef);
  const cw = useMemo(() => {
    if (!box.w || !rows.length) return 30;
    const GAP = 6, TRAY = 14, CG = 2, HEAD = 34, PAD = 18;
    const byWidth = Math.min(...rows.map(({ trays }) => {
      const n = trays.reduce((s, x) => s + x.cards.length, 0) || 1;
      return (box.w - 24 - trays.length * TRAY - (trays.length - 1) * 5 - (n - trays.length) * CG - (trays.some((x) => x.loose) ? 48 : 0)) / n;
    }));
    const byHeight = ((box.h - (rows.length - 1) * GAP) / rows.length - HEAD - PAD - 10) / 1.4;
    return Math.max(16, Math.floor(Math.min(56, byWidth, byHeight)));
  }, [box.w, box.h, rows]);

  return (
    <div className="rm-app rm-end">
      <header className="rm-end-sky small">
        <div className="rm-end-title">
          <span>{t("Fin de manche", "End of round")} · {room.round}/{room.rounds}</span>
          <b>{roundName(room.round, lang)} : {t("les mains", "the hands")}</b>
        </div>
      </header>

      <main className="rm-meadow rm-end-hands" ref={boxRef}>
        {rows.map(({ res, p, trays }) => {
          const me = p.id === room.me?.id;
          return (
            <section key={p.id} className={`rm-end-player ${me ? "me" : ""}`}>
              <div className="rm-end-player-h">
                <Head room={room} p={p} size={28} />
                <b className="rm-end-name">
                  {room.outPlayer === p.id && "👑 "}
                  {me ? t("Toi", "You") : p.name}
                  {room.outPlayer === p.id && <span className="rm-end-out"> · {t("sorti·e", "went out")}</span>}
                </b>
                <span className={`rm-end-gain ${res.penalty ? "" : "zero"}`}>{res.penalty ? `+${res.penalty} pts` : t("0 pt", "0 pts")}</span>
                <span className="rm-end-total">total {p.total}</span>
              </div>
              <div className="rm-end-trays">
                {trays.map((tr, i) => (
                  <div key={i} className={`rm-tray ${tr.loose ? "loose" : ""}`} style={{ ["--tc" as string]: tr.color, padding: 3 }}>
                    <div className="rm-tray-c" style={{ paddingTop: 0, gap: 2 }}>
                      {tr.cards.map((id) => <RmCard key={id} id={id} wild={wild} cw={cw} />)}
                      {tr.loose && <b className="rm-end-pts">{res.penalty} pts</b>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </main>

      <footer className="rm-plank">
        <div className="rm-end-ring" style={{ ["--pct" as string]: `${Math.min(1, left / ROUND_END_MS) * 360}deg` }} aria-hidden="true"><span>{secs}</span></div>
        <div className="rm-end-next">
          <b>{roundName(room.round + 1, lang)} {t("dans", "in")} {secs} s</b>
          <span>{t("Nouveau joker", "New wild")} : {rankOf(nextWild, lang)}</span>
        </div>
        {room.me && (
          <button className="rm-btn go rm-skip" disabled={iSkipped || sending} onClick={skip}>
            {iSkipped ? `⏳ ${votes}/${humans.length}` : `⏩ ${t("Passer", "Skip")}${humans.length > 1 && votes ? ` (${votes}/${humans.length})` : ""}`}
          </button>
        )}
      </footer>
    </div>
  );
}

/* ------------------------------ fin de partie ------------------------------ */

export function RummyGameEnd({ room, act }: { room: RoomView; act: Act }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const crownRef = useRef<HTMLSpanElement>(null);
  const ranked = [...room.players].sort((a, b) => a.total - b.total || room.order.indexOf(a.id) - room.order.indexOf(b.id));
  const winners = ranked.filter((p) => room.winners.includes(p.id));
  const iWon = !!room.me && room.winners.includes(room.me.id);
  const title = winners.length
    ? iWon && winners.length === 1
      ? t("Tu gagnes la partie !", "You win the game!")
      : `${winners.map(firstName).join(t(" et ", " and "))} ${winners.length > 1 ? t("gagnent", "win") : t("gagne", "wins")} ${t("la partie !", "the game!")}`
    : t("Partie terminée", "Game over");
  const podium = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  const height = (p: Player) => [96, 70, 52][ranked.indexOf(p)] ?? 40;

  // courbe : total de chacun après chaque manche
  const chartRef = useRef<HTMLDivElement>(null);
  const size = useSize(chartRef);
  const played = Math.max(1, ...room.players.map((p) => p.scores.length));
  const maxTotal = Math.max(30, ...room.players.map((p) => p.total));
  const top = Math.ceil(maxTotal / 30) * 30;
  const W = size.w || 340, H = size.h || 180;
  const L = 30, R = 10, T = 8, B = 18;
  const X = (i: number) => L + (i * (W - L - R)) / played;
  const Y = (v: number) => T + (H - T - B) * (1 - v / top);
  const steps = [0, 1, 2, 3].map((k) => Math.round((top * k) / 3));

  async function replay() {
    setErr(null);
    setBusy(true);
    try {
      await act({ action: "replay" });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rm-app rm-end">
      <Confetti origin={crownRef} />
      <section className="rm-end-sky big">
        <span className="rm-end-badge">{t("Partie terminée", "Game over")} · {played} {t(played > 1 ? "manches" : "manche", played > 1 ? "rounds" : "round")}</span>
        <h1 className="rm-end-h1">{title}</h1>
        <span className="rm-end-sub">{t("Le moins de points gagne", "Fewest points wins")}</span>
        <div className="rm-end-podium">
          {podium.map((p) => {
            const r = ranked.indexOf(p) + 1;
            const win = room.winners.includes(p.id);
            return (
              <div key={p.id} className={`rm-end-step ${p.id === room.me?.id ? "me" : ""}`}>
                {win && <span ref={r === 1 ? crownRef : undefined} className="rm-end-crown" aria-hidden="true">👑</span>}
                <Head room={room} p={p} size={r === 1 ? 52 : 40} ring={win ? "#ffd43b" : undefined} />
                <b className="rm-end-step-name">{p.id === room.me?.id ? t("Toi", "You") : firstName(p)}</b>
                <div className={`rm-end-block r${r}`} style={{ height: height(p) }}>
                  <span>{r}</span>
                  <small>{p.total} pts</small>
                </div>
              </div>
            );
          })}
        </div>
        <span className="rm-flowers" aria-hidden />
      </section>

      <main className="rm-meadow rm-end-main">
        <section className="rm-end-chart">
          <span className="rm-end-kicker">{t("La montée de chacun, manche après manche", "Everyone's climb, round after round")}</span>
          <div className="rm-end-chart-box" ref={chartRef}>
            {size.w > 0 && (
              <svg width={W} height={H} role="img" aria-label={t("Total des points de chaque joueur après chaque manche", "Each player's total after each round")}>
                {steps.map((v) => (
                  <g key={v}>
                    <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="#e6d8b8" strokeWidth="1" />
                    <text x={L - 5} y={Y(v) + 4} fontSize="11" fontWeight="800" fill="#8a6a3c" textAnchor="end">{v}</text>
                  </g>
                ))}
                {Array.from({ length: played }, (_, i) => (
                  <text key={i} x={X(i + 1)} y={H - 4} fontSize="11" fontWeight="800" fill="#8a6a3c" textAnchor="middle">{rankOf(wildRankForRound(i + 1), lang)}</text>
                ))}
                {[...ranked].reverse().map((p) => {
                  let acc = 0;
                  const pts = [[X(0), Y(0)], ...p.scores.map((v, i) => { acc += v; return [X(i + 1), Y(acc)]; })];
                  const end = pts[pts.length - 1];
                  const me = p.id === room.me?.id;
                  return (
                    <g key={p.id}>
                      <polyline points={pts.map((q) => q.join(",")).join(" ")} fill="none" stroke={colorOf(room, p.id)} strokeWidth={me ? 5 : 3} strokeLinejoin="round" strokeLinecap="round" />
                      <circle cx={end[0]} cy={end[1]} r="5" fill={colorOf(room, p.id)} stroke="#fff" strokeWidth="2" />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
          <span className="rm-end-note">{t("Plus la ligne monte, plus on prend de points. Un palier plat : la personne est sortie.", "The higher the line, the more points taken. A flat step: that player went out.")}</span>
        </section>
        <section className="rm-end-legend">
          {ranked.map((p, i) => (
            <div key={p.id} className={p.id === room.me?.id ? "me" : ""}>
              <i style={{ background: colorOf(room, p.id) }} />
              <b className="rm-end-legend-name">{i + 1}. {p.id === room.me?.id ? t("Toi", "You") : firstName(p)}</b>
              <b>{p.total} pts</b>
            </div>
          ))}
        </section>
      </main>

      <footer className="rm-plank">
        {err && <div className="rm-err" onClick={() => setErr(null)}>{err}</div>}
        <Link className="rm-btn light rm-end-link" href="/rummy">{t("Tables", "Tables")}</Link>
        <RestartIn at={room.restartAt} serverNow={room.serverNow} className="rm-wait" />
        {room.solo && (
          <button className="rm-btn go" disabled={busy} onClick={replay}>{t("Rejouer", "Play again")}</button>
        )}
      </footer>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Countdown, Lobby, Modal, RestartIn, RulesButton, useGameRoom } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import { amHost, HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import { RoundFeed } from "@/components/train/RoundFeed";
import { StepTimer } from "@/components/StepTimer";
import { Avatar, CARD_IMG, CardChip, cardName, cardText, LootTokens, nameOf, PlayOrder, TrainBoard, TrainRules, WaitingWagon } from "@/components/train/Train";
import { CHARACTERS, cardUrl, frameUrl } from "@/lib/train/sprites";
import { useSession } from "@/lib/client";
import { type Card, type RoomView } from "@/lib/train/logic";
import { phraseFor } from "@/lib/train/phrases";
import { useLang } from "@/lib/i18n";

export default function TrainGame() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("train", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  return (
    <>
      <StudentBar session={session} back={{ href: "/train", label: t("← Salles", "← Rooms") }} />
      <main className="container stack" style={{ maxWidth: 1440 }}>
        {notFound && <div className="card center"><h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2><Link className="btn" href="/train">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <div className="row">
                {room.level === "4e" && <span className="badge">💬 {t("Niveau 4e", "Year 8 level")}</span>}
                {room.phase !== "lobby" && room.phase !== "end" && <span className="badge gold">{t("Manche", "Round")} {room.round}</span>}
                <SoundButton />
                <RulesButton><TrainRules /></RulesButton>
              </div>
            </div>
            <RoomChat game="train" room={room} act={act} />
            <HostBar slug="train" room={room} session={session} act={act} minPlayers={3} buttons={[{ action: "startBots", label: t("🤖 Compléter avec des robots et lancer", "🤖 Fill with robots and start"), show: room.phase === "lobby" }]} />
            {room.phase !== "end" && (
              <StepTimer slug="train"
                timer={room.timer}
                serverNow={room.serverNow}
                speed={room.speed}
                lobby={room.phase === "lobby"}
                canManage={amHost(room, session) || !!session?.staff}
                act={act}
                skipLabel={room.phase === "planning" ? t("Programmer pour les retardataires", "Plan for late players") : t("Révéler la carte", "Reveal the card")}
              />
            )}
            {room.phase === "lobby" ? (
              <>
              <div className="lobby-wagon"><WaitingWagon players={room.players} meId={room.me?.id} /></div>
              <Lobby
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="train"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/train"); }}
                extra={<AvatarPicker room={room} act={act} />}
              />
              </>
            ) : (
              <Playing room={room} act={act} />
            )}
          </>
        )}
      </main>
    </>
  );
}

function Playing({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const me = room.me;
  const myPlayer = room.players.find((p) => p.id === me?.id);
  // révélation : si l'écran de classe est projeté, un bandit encore en jeu ne voit que ses cartes à révéler ;
  // sinon (pas d'écran, plusieurs salles en parallèle…) il suit tout le déroulé sur son téléphone
  if (room.phase === "resolving" && room.screenOn && me?.plan && myPlayer && myPlayer.status !== "eliminated") return <Reveal room={room} act={act} mineOnly />;
  // pas d'écran de classe : le déroulé de la manche sur le téléphone (bandits et journal dans des fenêtres)
  const feed = !room.screenOn && (room.phase === "planning" || room.phase === "resolving");
  return (
    <>
      {room.phase === "end" && (
        <div className="card center stack">
          <RestartIn at={room.restartAt} serverNow={room.serverNow} />
          <div style={{ fontSize: "3rem" }}>{room.draw ? "🏜️" : "🏆"}</div>
          <div className="big-result">{room.draw
            ? t("Partie nulle : plus personne à bord !", "It's a draw: nobody left on board!")
            : t(
                `${room.winners.map((w) => nameOf(room, w)).join(" et ")} ${room.winners.length > 1 ? "gagnent" : "gagne"} !`,
                `${room.winners.map((w) => nameOf(room, w)).join(" and ")} ${room.winners.length > 1 ? "win" : "wins"}!`,
              )}</div>
          {room.winners.includes(me?.id ?? "") && <div className="gold">{t("Bravo, tu es le dernier bandit du train !", "Well done, you are the last bandit on the train!")} 🤠</div>}
          {room.solo && me && <SoloReplay act={act} />}
        </div>
      )}
      {me && myPlayer?.status === "eliminated" && room.phase !== "end" && <div className="notice center">☠️ {t("Tu es éliminé·e. Regarde la fin de la course !", "You are eliminated. Watch the end of the ride!")}</div>}
      <TrainBoard room={room} meId={me?.id} />

      {feed && <RoundFeed room={room} act={act} reveal={room.turn?.playerId === me?.id ? <MyReveal key={room.stepIndex} room={room} act={act} /> : null} />}
      {!feed && room.phase === "planning" && <PlayOrder room={room} meId={me?.id} />}
      {!feed && room.phase === "planning" && me && myPlayer?.status !== "eliminated" && <Planner room={room} act={act} />}

      {!feed && room.phase === "resolving" && <Reveal room={room} act={act} />}
      {room.phase === "roundEnd" && room.detached && room.detached.loot > 0 && (
        <div className="notice center">
          🪝 {t(`Le wagon ${room.detached.car} contenait ${room.detached.loot} $`, `Car ${room.detached.car} held $${room.detached.loot}`)}
          {room.detached.to ? ` → ${nameOf(room, room.detached.to)} 💰` : t(" : butin perdu !", ": loot lost!")}
        </div>
      )}
      {room.phase === "roundEnd" && (
        <div className="notice center">{t("Prochaine manche dans", "Next round in")} <Countdown endsAt={room.phaseEndsAt} serverNow={room.serverNow} /> — {t(`programme tes ${room.planSize} cartes dès qu'elle commence.`, `program your ${room.planSize} cards as soon as it starts.`)}</div>
      )}

      {feed ? <FeedExtras room={room} /> : <Extras room={room} />}
    </>
  );
}

/** Pas d'écran de classe : bandits et journal dans des fenêtres, pour garder le déroulé sur un écran. */
function FeedExtras({ room }: { room: RoomView }) {
  const { t } = useLang();
  const [open, setOpen] = useState<"bandits" | "log" | null>(null);
  return (
    <>
      <div className="feed-extras">
        <button className="btn secondary" onClick={() => setOpen("bandits")}>{t("Bandits · butin", "Bandits · loot")}</button>
        <button className="btn secondary" onClick={() => setOpen("log")}>{t("Journal", "Log")}</button>
      </div>
      {open && (
        <Modal title={open === "bandits" ? "Bandits" : t("Journal", "Log")} onClose={() => setOpen(null)}>
          <Extras room={room} only={open} />
        </Modal>
      )}
    </>
  );
}

/** Liste des bandits (butin, victoires) et journal de la partie. */
function Extras({ room, only }: { room: RoomView; only?: "bandits" | "log" }) {
  const { t, lang } = useLang();
  return (
    <>
      <div className={only ? "" : "split-even"}>
        {only !== "log" && <div className="card">
          <h3>Bandits</h3>
          {room.order.map((id) => {
            const p = room.players.find((x) => x.id === id)!;
            return (
              <div key={id} className="row between" style={{ padding: "6px 0", borderBottom: "1px solid var(--navy-600)", opacity: p.status === "eliminated" ? 0.5 : 1 }}>
                <span>
                  <Avatar char={p.avatar} size={34} /> <b>{p.name}</b>
                  {room.firstPlayer === id && room.phase !== "end" && <span className="badge gold" style={{ marginLeft: 6 }}>{t("1er joueur", "1st player")}</span>}
                  {p.status === "eliminated" && " ☠️"}
                </span>
                <span className="small row" style={{ gap: 6 }}><LootTokens loot={p.loot} /> {p.wins > 0 && `· 🏆 ${p.wins}`}</span>
              </div>
            );
          })}
        </div>}
        {only !== "bandits" && <div className="card">
          <h3>{t("Journal", "Log")}</h3>
          <ol className="log">
            {[...room.log].reverse().map((l, i) => (
              <li key={room.log.length - i}>{lang === "fr" ? l.text : l.textEn ?? l.text}</li>
            ))}
          </ol>
        </div>}
      </div>
    </>
  );
}

function Planner({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t, lang } = useLang();
  const [plan, setPlan] = useState<Card[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = room.me?.plan;
  const n = room.planSize;

  if (locked)
    return (
      <div className="card center stack">
        <div>{t("Ton programme est verrouillé", "Your program is locked")} 🔒</div>
        <div className="row" style={{ justifyContent: "center" }}>{locked.map((c, i) => <span key={i} className="slot-wrap"><b>{i + 1}</b><CardChip card={c} /></span>)}</div>
        <div className="muted small pulse">{t("En attente des autres bandits…", "Waiting for the other bandits…")}</div>
      </div>
    );

  const toggle = (c: Card) => setPlan((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length < n ? [...p, c] : p));
  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      await act({ action: "program", plan });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>🃏 {t(`Programme tes ${n} actions`, `Program your ${n} actions`)}</h2>
      <p className="muted small" style={{ margin: 0 }}>{t(`Touche ${n} cartes différentes dans l'ordre où tu veux les jouer. Touche une carte choisie pour la retirer.`, `Tap ${n} different cards in the order you want to play them. Tap a chosen card to remove it.`)}</p>
      <div className="hand-row">
        {room.hand.map((c) => {
          const pos = plan.indexOf(c);
          return (
            <button key={c} className={`card-pick ${pos >= 0 ? "picked" : ""}`} onClick={() => toggle(c)} title={`${cardName(c, lang)} — ${cardText(c, lang)}`}>
              {pos >= 0 && <span className="order-badge">{pos + 1}</span>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cardUrl(CARD_IMG[c])} alt={cardName(c, lang)} />
              <span className="card-pick-name">{cardName(c, lang)}</span>
            </button>
          );
        })}
      </div>
      <div className="row" style={{ justifyContent: "center" }}>
        {Array.from({ length: n }, (_, i) => <span key={i} className="slot-wrap"><b>{i + 1}</b><CardChip card={plan[i] ?? null} /></span>)}
      </div>
      {err && <div className="error">{err}</div>}
      <button className="btn" disabled={plan.length !== n || busy} onClick={submit}>🔒 {t("Valider mon programme", "Lock my program")}</button>
    </div>
  );
}

function Reveal({ room, act, mineOnly }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; mineOnly?: boolean }) {
  const { t } = useLang();
  const cur = room.current;
  const turn = room.turn;
  const myTurn = !!turn && turn.playerId === room.me?.id;
  const meP = room.players.find((p) => p.id === room.me?.id);
  if (mineOnly && meP) {
    const plan = room.me?.plan ?? [];
    return (
      <div className="card stack">
        <h2 style={{ margin: 0, textAlign: "center" }}>🎬 {t("Mes cartes à révéler", "My cards to reveal")}</h2>
        <div className="my-cards">
          {plan.map((c, i) => {
            const isTurn = myTurn && turn!.pass === i;
            const done = !!meP.shown?.[i];
            return (
              <span key={i} className="slot-wrap" style={{ opacity: done && !isTurn ? 0.4 : 1 }}>
                <b>{i + 1}{done ? " ✓" : ""}</b>
                <span className={isTurn ? "turn-slot" : ""}><CardChip card={c} big /></span>
              </span>
            );
          })}
        </div>
        {myTurn ? (
          <MyReveal key={room.stepIndex} room={room} act={act} hideCard />
        ) : turn ? (
          <div className="center muted pulse">{t(`${nameOf(room, turn.playerId)} révèle sa carte…`, `${nameOf(room, turn.playerId)} is revealing a card…`)}</div>
        ) : (
          <div className="center muted pulse">{t("Fin de la manche…", "End of the round…")}</div>
        )}
      </div>
    );
  }
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>🎬 {t("Révélation", "Reveal")}</h2>
        <span className="small muted">{t("Carte", "Card")} {Math.min(room.stepIndex + (turn ? 1 : 0), room.stepCount)} / {room.stepCount}</span>
      </div>
      {myTurn ? (
        <MyReveal key={room.stepIndex} room={room} act={act} />
      ) : turn ? (
        <div className="center big-result pulse" style={{ fontSize: "1.3rem" }}>
          <Avatar char={room.players.find((p) => p.id === turn.playerId)?.avatar ?? "luz"} size={40} />{" "}
          {t(`${nameOf(room, turn.playerId)} va révéler sa carte ${turn.pass + 1}…`, `${nameOf(room, turn.playerId)} is about to reveal card ${turn.pass + 1}…`)}
        </div>
      ) : (
        <div className="center muted pulse">{t("Fin de la manche…", "End of the round…")}</div>
      )}
      <div className="reveal-grid">
        {room.order.map((id) => {
          const p = room.players.find((x) => x.id === id)!;
          if (p.status === "eliminated" && !p.shown) return null;
          return (
            <div key={id} className="reveal-row" style={{ opacity: p.status === "eliminated" ? 0.5 : 1 }}>
              <span className="who"><Avatar char={p.avatar} size={30} /> {p.name}</span>
              {Array.from({ length: room.planSize }, (_, i) => {
                const isTurn = turn?.playerId === id && turn.pass === i;
                const isCur = cur?.playerId === id && cur.pass === i;
                // ma ligne : mes cartes pas encore révélées restent visibles pour moi (atténuées)
                const mine = id === room.me?.id && !p.shown?.[i] ? room.me?.plan?.[i] ?? null : null;
                const card = p.shown?.[i] ?? mine;
                return (
                  <span key={i} className={isTurn ? "turn-slot" : ""} style={mine ? { opacity: 0.45 } : undefined}>
                    <CardChip card={card} dim={!isCur && !isTurn} />
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** C'est mon tour : je révèle ma carte (en 4e, après avoir complété la phrase). */
function MyReveal({ room, act, hideCard }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; hideCard?: boolean }) {
  const { t, lang } = useLang();
  const turn = room.turn!;
  const me = room.players.find((p) => p.id === room.me?.id)!;
  const card = (room.me?.plan?.[turn.pass] ?? null) as Card | null;
  const [picked, setPicked] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // petite pause pour laisser l'animation précédente se terminer (ralentie sur l'écran de classe)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => setReady(true), 2200);
    return () => clearTimeout(h);
  }, []);
  const phrase = useMemo(
    () => (card && room.level === "4e" ? phraseFor(card, me, room.cars.length - 1, room.round * 10 + turn.pass + me.name.length) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, room.level, room.round, turn.pass],
  );
  const solved = !phrase || picked === phrase.answer;

  async function doReveal() {
    setBusy(true);
    setErr(null);
    try {
      await act({ action: "reveal", answer: picked });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="my-reveal stack center">
      <div className="big-result" style={{ fontSize: "1.4rem" }}>👉 {t(`À toi ! Ta carte ${turn.pass + 1} :`, `Your turn! Your card ${turn.pass + 1}:`)}</div>
      {card && !hideCard && <CardChip card={card} big />}
      {phrase && (
        <div className="phrase-box stack">
          <div className="phrase" lang="en">
            {phrase.before}{" "}
            <span className={`blank ${solved ? "ok" : ""}`}>{solved ? phrase.answer : "____"}</span>{" "}
            {phrase.after}
          </div>
          {!solved ? (
            <>
              <div className="small muted">{t("Choisis le bon verbe :", "Choose the right verb:")}</div>
              <div className="row" style={{ justifyContent: "center" }}>
                {phrase.options.map((o) => (
                  <button
                    key={o}
                    lang="en"
                    className={`btn secondary verb ${wrong.includes(o) ? "wrong" : ""}`}
                    disabled={wrong.includes(o)}
                    onClick={() => (o === phrase.answer ? setPicked(o) : setWrong((w) => [...w, o]))}
                  >
                    {o}
                  </button>
                ))}
              </div>
              {wrong.length > 0 && <div className="small" style={{ color: "#ffb3bd" }}>❌ {t("Essaie encore !", "Try again!")}</div>}
            </>
          ) : (
            <div className="gold">🗣️ {t("Bravo ! Dis la phrase à voix haute, puis révèle ta carte.", "Well done! Say the sentence out loud, then reveal your card.")}</div>
          )}
        </div>
      )}
      {err && <div className="error">{err}</div>}
      <button className="btn" disabled={!solved || busy || !ready} onClick={doReveal}>
        🎴 {phrase ? t("J'ai dit la phrase : je révèle !", "I said it: reveal my card!") : t("Révéler ma carte", "Reveal my card")}
      </button>
      {card && <div className="small muted">{cardName(card, lang)} — {cardText(card, lang)}</div>}
    </div>
  );
}

/** Choix du personnage dans le salon. */
function AvatarPicker({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const mine = room.players.find((p) => p.id === room.me?.id)?.avatar;
  const takenBy = (id: string) => room.players.find((p) => p.avatar === id && p.id !== room.me?.id);
  return (
    <div className="stack" style={{ marginTop: 6 }}>
      <div className="small muted">{room.me ? t("Choisis ton personnage :", "Choose your character:") : t("Personnages", "Characters")}</div>
      <div className="avatar-grid">
        {CHARACTERS.map((c) => {
          const other = takenBy(c.id);
          return (
            <button
              key={c.id}
              className={`avatar-choice ${mine === c.id ? "chosen" : ""}`}
              disabled={!room.me || !!other}
              title={other ? `${c.name} — ${other.name}` : c.name}
              onClick={async () => {
                setErr(null);
                try {
                  await act({ action: "avatar", avatar: c.id });
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              {/* le bandit en pied, avec sa tenue (pas seulement le portrait) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="bandit-full" src={frameUrl(c.id, "normal", "droite", 0)} alt="" draggable={false} />
              <span>{other ? other.name.split(" ")[0] : c.name}</span>
            </button>
          );
        })}
      </div>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

/** Partie solo terminée : rejouer contre les mêmes robots, ou revenir aux salles. */
function SoloReplay({ act }: { act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <div className="row" style={{ justifyContent: "center" }}>
        <Link className="btn ghost" href="/train">{t("Salles", "Rooms")}</Link>
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            setErr(null);
            setBusy(true);
            try {
              await act({ action: "replay" });
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          🔁 {t("Rejouer contre les robots", "Play the robots again")}
        </button>
      </div>
      {err && <div className="error">{err}</div>}
    </>
  );
}

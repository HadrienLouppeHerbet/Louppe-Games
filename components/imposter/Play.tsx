"use client";
/** Une partie de L'Imposteur : la scène du commissariat, et le bureau en bas (mon mot secret, ce que je dois faire). */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { RestartIn } from "@/components/common";
import Confetti from "@/components/Confetti";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/imposter/logic";
import { shortNames } from "@/lib/werewolf/story";
import { Countdown, gainsOf, impostersLeft, useEndReason } from "./Board";
import Stage, { type Marks } from "./Stage";

type Act = (b: Record<string, unknown>) => Promise<void>;

/**
 * Mon mot secret, à toucher pour le cacher ou le montrer.
 * La carte a toujours la même taille et les mêmes couleurs, et une fois cachée elle est identique pour tout le monde
 * (bande noire de longueur fixe) : le voisin ne devine ni l'imposteur, ni la longueur du mot.
 */
function SecretCard({ room }: { room: RoomView }) {
  const { t } = useLang();
  const key = `imposter-hidden:${room.id}`;
  // le choix survit à un rechargement de la page : un mot caché ne réapparaît pas tout seul
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem(key) === "1"; } catch { return false; } });
  const s = room.secret;
  if (!s) return null;
  const flip = () => { setHidden(!hidden); try { sessionStorage.setItem(key, hidden ? "0" : "1"); } catch {} };
  const k = room.imposters, imp = s.isImposter === true;
  const word = imp ? (k > 1 ? t("Tu es un imposteur", "You are an imposter") : t("Tu es l'imposteur", "You are the imposter")) : s.word ?? "";
  const note = imp
    ? [s.hint ? `${t("Catégorie", "Category")} : ${s.hint}.` : t("Fonds-toi dans le groupe.", "Blend in."), k > 1 && t(`Vous êtes ${k}.`, `There are ${k} of you.`)].filter(Boolean).join(" ")
    : s.isImposter === null
      ? k > 1 ? t(`${k} joueurs ont un autre mot. Peut-être toi ?`, `${k} players have another word. Maybe you?`) : t("Un joueur a un autre mot. Peut-être toi ?", "One player has another word. Maybe you?")
      : k > 1 ? t(`Ne le dis pas ! Trouve les ${k} imposteurs.`, `Don't say it! Find the ${k} imposters.`) : t("Ne le dis pas ! Trouve l'imposteur.", "Don't say it! Find the imposter.");
  return (
    <button type="button" className="im-card" onClick={flip} aria-label={hidden ? t("Mot secret caché. Toucher pour l'afficher", "Secret word hidden. Tap to show it") : t(`Ton mot secret : ${word}. ${note} Toucher pour cacher`, `Your secret word: ${word}. ${note} Tap to hide`)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/imposter/enveloppe.webp" alt="" />
      <span className="im-word" style={{ "--n": Math.max(6, word.length) } as CSSProperties}>
        <small>{t("Ton mot secret", "Your secret word")}</small>
        {hidden ? <b className="mask" /> : <b>{word}</b>}
        <small>{hidden ? t("Touche pour l'afficher", "Tap to show it") : note}</small>
      </span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z" />{hidden ? <circle cx="12" cy="12" r="2.600" /> : <path d="M4 20L20 4" />}</svg>
    </button>
  );
}

/** Ce que montre la scène selon le moment de la partie. */
export function marksOf(room: RoomView, votes?: Record<string, string>): Marks {
  const last = room.history[room.history.length - 1];
  if (room.phase === "reveal") return { votes: last?.votes ?? {}, lit: last?.playerId ? [last.playerId] : [] };
  if (room.phase === "end") return { votes: last && !last.kicked ? last.votes : undefined, lit: room.reveal?.imposterIds ?? [], gains: gainsOf(room) };
  return { votes: room.phase === "voting" ? votes : undefined };
}

export default function Play({ room, act, tv, onPast }: { room: RoomView; act: Act; tv: boolean; /** ouvre les indices des manches précédentes */ onPast: () => void }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const me = room.me, myTurn = !!me && room.currentSpeaker === me.id, voting = room.phase === "voting" && !!me?.alive;
  const names = shortNames(room.players);

  // nouvelle manche, ou joueur soupçonné parti : on oublie le choix
  useEffect(() => { setPick(null); setErr(null); }, [room.phase, room.round]);
  const target = pick && room.players.some((p) => p.id === pick && p.alive) ? pick : room.myVote;

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setText("");
      setPick(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const marks: Marks = { ...marksOf(room), ...(voting ? { pick: { me: me.id, on: (id: string) => { setErr(null); setPick(id); } }, chosen: target } : {}) };
  const past = room.clueMode === "written" && room.round > 1 && (room.phase === "clues" || room.phase === "voting")
    ? <button type="button" className="im-link" onClick={onPast}>{t("Revoir les indices des manches précédentes", "See clues from earlier rounds")}</button> : null;
  const ended = room.phase === "end";
  const won = ended && !!room.secret && !!room.winner && !!room.secret.isImposter === (room.winner === "imposter");

  let panel: ReactNode;
  if (ended) panel = <EndNote room={room} />;
  else if (room.phase === "reveal") panel = <RevealNote room={room} />;
  else if (room.phase === "voting") {
    const n = room.players.filter((p) => p.voted).length, of = room.players.filter((p) => p.alive).length;
    const count = t(`${n} vote${n > 1 ? "s" : ""} sur ${of}`, `${n} of ${of} votes`);
    const left = impostersLeft(room);
    const ask = room.imposters > 1 ? t(`Qui est un imposteur ? Il en reste ${left}.`, `Who is an imposter? ${left} left.`) : t("Qui est l'imposteur ?", "Who is the imposter?");
    panel = (
      <>
        <p><b>{ask}</b> {count}</p>
        {voting && (target && target !== room.myVote
          ? <button type="button" className="im-btn red" disabled={busy} onClick={() => run({ action: "vote", target })}>{t(`Accuser ${names[target]}`, `Accuse ${names[target]}`)}</button>
          : <p className="im-hint">{room.myVote ? t(`Tu accuses ${names[room.myVote]}. Touche quelqu'un d'autre pour changer.`, `You accuse ${names[room.myVote]}. Tap someone else to change.`) : t("Touche le joueur que tu soupçonnes.", "Tap the player you suspect.")}</p>)}
        {past}
      </>
    );
  } else if (myTurn) {
    const oral = room.clueMode === "oral";
    panel = (
      <>
        <p>{room.french
          ? oral ? t("C'est ton tour : dis à voix haute un mot ou une courte phrase en français", "Your turn: say one word or a short phrase in French, out loud") : t("C'est ton tour : 1 ou 2 mots en français, pas encore donnés", "Your turn: 1 or 2 words in French, not given yet")
          : oral ? t("C'est ton tour : dis à voix haute un mot ou une courte phrase en anglais", "Your turn: say one word or a short phrase in English, out loud") : t("C'est ton tour : 1 ou 2 mots en anglais, pas encore donnés", "Your turn: 1 or 2 words in English, not given yet")}</p>
        {oral
          ? <button type="button" className="im-btn" disabled={busy} onClick={() => run({ action: "clue" })}>{t("J'ai donné mon indice", "I gave my clue")}</button>
          : (
            <form className="im-form" onSubmit={(e) => { e.preventDefault(); if (!busy && text.trim()) void run({ action: "clue", text }); }}>
              <input value={text} maxLength={40} autoComplete="off" autoCapitalize="none" autoFocus={typeof window !== "undefined" && matchMedia("(pointer: fine)").matches}
                aria-label={t("Ton indice", "Your clue")} placeholder={t("Ton indice", "Your clue")} onChange={(e) => setText(e.target.value)} />
              <button className="im-btn" disabled={busy || !text.trim()}>{t("Envoyer", "Send")}</button>
            </form>
          )}
        {past}
      </>
    );
  } else {
    const who = room.currentSpeaker ? names[room.currentSpeaker] : "";
    const next = me?.alive ? room.order.indexOf(me.id) - room.order.indexOf(room.currentSpeaker ?? "") : 0;
    panel = (
      <>
        <p className="im-now"><b>{t(`C'est au tour de ${who}`, `${who}'s turn`)}</b></p>
        {next === 1 && <p className="im-hint">{t("Prépare ton indice, c'est bientôt à toi.", "Get your clue ready, you're next.")}</p>}
        {past}
      </>
    );
  }

  return (
    <>
      <Stage room={room} marks={marks} />
      <section className={`im-dock ${tv || (!me && !ended) ? "solo" : ""}`}>
        {ended ? <WordCard room={room} /> : me && <SecretCard room={room} />}
        <div className="im-panel" role="status">
          {me && !me.alive && !ended && <p className="im-hint">{t("Tu ne joues plus, mais tu peux suivre la partie.", "You are out, but you can keep watching.")}</p>}
          {!me && !tv && !ended && <p className="im-hint">{t("Tu regardes cette partie.", "You are watching this game.")}</p>}
          {panel}
          {err && <button type="button" className="pt-err" onClick={() => setErr(null)}>{err}</button>}
        </div>
      </section>
      {won && <Confetti />}
    </>
  );
}

/** Résultat du vote. */
export function RevealNote({ room }: { room: RoomView }) {
  const { t } = useLang();
  const last = room.history[room.history.length - 1], who = last?.playerId ? shortNames(room.players)[last.playerId] ?? "?" : "";
  if (!last) return null;
  const left = impostersLeft(room);
  return (
    <>
      <h2>{last.tie ? t("Égalité, personne n'est éliminé", "It's a tie, nobody is out")
        : last.wasImposter ? t(`${who} était un imposteur !`, `${who} was an imposter!`)
        : room.imposters > 1 ? t(`${who} n'était pas un imposteur`, `${who} was not an imposter`) : t(`${who} n'était pas l'imposteur`, `${who} was not the imposter`)}</h2>
      <p>{room.imposters > 1 && <>{t(`Il reste ${left} imposteur${left > 1 ? "s" : ""}. `, `${left} imposter${left > 1 ? "s" : ""} left. `)}</>}{t("Manche suivante dans", "Next round in")} <Countdown room={room} /></p>
    </>
  );
}

/** Fin : le vrai mot, à la place de la carte secrète. */
export function WordCard({ room }: { room: RoomView }) {
  const { t } = useLang();
  const r = room.reveal;
  if (!r?.word) return null;
  return (
    <div className="im-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/imposter/enveloppe.webp" alt="" />
      <span className="im-word" style={{ "--n": Math.max(6, r.word.length) } as CSSProperties}>
        <small>{t("Le mot secret était", "The secret word was")}</small>
        <b>{r.word}</b>
        {r.decoy && <small>{r.imposterIds.length > 1 ? t("Mot des imposteurs :", "Imposters' word:") : t("Mot de l'imposteur :", "Imposter's word:")} <strong>{r.decoy}</strong></small>}
      </span>
    </div>
  );
}

export function EndNote({ room }: { room: RoomView }) {
  const { t } = useLang();
  const reason = useEndReason(room);
  return (
    <>
      <h2>{room.winner === "crew" ? t("Affaire résolue, les joueurs ont gagné !", "Case closed, the players win!") : (room.reveal?.imposterIds.length ?? 0) > 1 ? t("Les imposteurs ont gagné !", "The imposters win!") : t("L'imposteur a gagné !", "The imposter wins!")}</h2>
      <p>{reason}</p>
      {room.restartAt ? <RestartIn at={room.restartAt} serverNow={room.serverNow} /> : room.me && <p>{t("Attends que la partie soit relancée.", "Wait for a new game to start.")}</p>}
    </>
  );
}

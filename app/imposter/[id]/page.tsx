"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import ImposterTools from "@/components/imposter/Tools";
import { EndPanel, History, impostersLeft, nameOf, OrderPanel, RevealPanel } from "@/components/imposter/Board";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds, POLL } from "@/lib/client";
import { seats, type RoomView } from "@/lib/imposter/logic";
import { useLang } from "@/lib/i18n";
import { Who } from "@/components/AvatarView";

export default function Page() {
  return (
    <Suspense>
      <GameScreen />
    </Suspense>
  );
}

function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const tv = useSearchParams().get("tv") === "1";
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);

  useEffect(() => setCreds(tv ? null : loadCreds("imposter", id)), [id, tv]);

  const url = `/api/imposter/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data: room, error, setData } = usePoll(
    creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room),
    POLL.play,
  );

  // Identifiants plus valables (retiré de la salle…)
  useEffect(() => {
    if (room && creds && !room.me) {
      saveCreds("imposter", id, null);
      setCreds(null);
    }
  }, [room, creds, id]);

  async function act(body: Record<string, unknown>) {
    const res = await api<{ room: RoomView }>(`/api/imposter/rooms/${id}/action`, {
      body: { ...body, pid: creds?.pid, token: creds?.token },
    });
    setData(res.room);
  }

  async function join() {
    const res = await api<{ pid: string; token: string }>(`/api/imposter/rooms/${id}/action`, { body: { action: "join" } });
    const c = { pid: res.pid, token: res.token };
    saveCreds("imposter", id, c);
    setCreds(c);
  }

  const notFound = (error as { status?: number } | null)?.status === 404;

  return (
    <div className={tv ? "tv" : ""}>
      {tv ? null : <StudentBar session={session} back={{ href: "/imposter", label: t("← Salles", "← Rooms") }} />}
      <main className="container stack" style={tv ? { paddingTop: 24 } : undefined}>
        {notFound && (
          <div className="card center">
            <h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2>
            <Link className="btn" href="/imposter">{t("Retour aux salles", "Back to rooms")}</Link>
          </div>
        )}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0 }}>{room.name}</h1>
              <div className="row">
                {room.me && <span className="badge gold">⭐ {room.players.find((p) => p.id === room.me!.id)?.score ?? 0} pts</span>}
                {room.phase !== "lobby" && room.phase !== "end" && <span className="badge">{t("Manche", "Round")} {room.round}</span>}
                <ImposterTools room={room} myName={room.me?.name ?? session?.student?.name} />
              </div>
            </div>
            {!tv && <RoomChat game="imposter" room={room} act={act} />}
            {!tv && (
              <HostBar slug="imposter" room={room} session={session} act={act} minPlayers={4} buttons={[
                { action: "skip", label: t("⏭ Passer le tour", "⏭ Skip turn"), show: room.phase === "clues" },
                { action: "forceVote", label: t("🗳 Clore le vote", "🗳 Close the vote"), show: room.phase === "voting" },
              ]} />
            )}
            {room.phase === "lobby" ? (
              <Lobby
                room={room}
                canJoin={!tv && !!session?.student}
                onJoin={join}
                onLeave={async () => {
                  await act({ action: "leave" });
                  saveCreds("imposter", id, null);
                  router.push("/imposter");
                }}
              />
            ) : (
              <InGame room={room} act={act} tv={tv} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Lobby({
  room,
  canJoin,
  onJoin,
  onLeave,
}: {
  room: RoomView;
  canJoin: boolean;
  onJoin: () => Promise<void>;
  onLeave: () => Promise<void>;
}) {
  const { t } = useLang();
  /** salle d'élève : l'élève hôte lance la partie */
  const host = (room as { host?: string | null }).host;
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setErr(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const full = room.players.length >= room.maxPlayers;
  return (
    <div className="card stack center">
      <div className="big-result">
        {seats(room.players.length, room.maxPlayers).replace("/", " / ")}
      </div>
      <p className="muted pulse">
        {full
          ? (host ? t(`La salle est complète — ${host} (l'hôte) va lancer la partie…`, `The room is full — ${host} (the host) will start the game…`) : t("La salle est complète — le formateur va lancer la partie…", "The room is full — your teacher will start the game…"))
          : room.autoStart
            ? t("En attente des joueurs… La partie démarre quand la salle est complète.", "Waiting for players… The game starts when the room is full.")
            : (host ? t(`En attente des joueurs… ${host} (l'hôte) lancera la partie.`, `Waiting for players… ${host} (the host) will start the game.`) : t("En attente des joueurs… Le formateur lancera la partie.", "Waiting for players… Your teacher will start the game."))}
      </p>
      {room.imposters > 1 && <div className="badge red" style={{ alignSelf: "center" }}>🕵️ {t(`${room.imposters} imposteurs dans cette partie`, `${room.imposters} imposters in this game`)}</div>}
      <div className="players" style={{ justifyContent: "center" }}>
        {room.players.map((p) => (
          <span key={p.id} className={`chip ${room.me?.id === p.id ? "me" : ""}`}><Who p={p} /></span>
        ))}
      </div>
      {room.me ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onLeave)}>{t("Quitter la salle", "Leave the room")}</button>
      ) : canJoin && !full ? (
        <button className="btn" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onJoin)}>{t("Rejoindre cette salle", "Join this room")}</button>
      ) : null}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

function SecretCard({ room }: { room: RoomView }) {
  const { t } = useLang();
  const [hidden, setHidden] = useState(false);
  const s = room.secret;
  if (!s) return null;
  const isImp = s.isImposter === true;
  return (
    <div className={`secret ${isImp ? "imposter" : ""} ${hidden ? "hidden" : ""}`} data-stamp={isImp ? "SUSPECT" : t("CONFIDENTIEL", "TOP SECRET")} onClick={() => setHidden(!hidden)}>
      {isImp ? (
        <>
          <div className="label">{t("Ton rôle", "Your role")}</div>
          <div className="word">{room.imposters > 1 ? t("Tu es un IMPOSTEUR", "You are an IMPOSTER") : t("Tu es l'IMPOSTEUR", "You are the IMPOSTER")}</div>
          <div className="muted">
            {s.hint ? <>{t("Catégorie", "Category")} : <b className="gold">{s.hint}</b>. </> : null}
            {t("Écoute bien les autres et fonds-toi dans le groupe !", "Listen carefully and blend in!")}
            {room.imposters > 1 && <> {t(`Vous êtes ${room.imposters} imposteurs, mais tu ne sais pas qui sont les autres.`, `There are ${room.imposters} imposters, but you don't know who the others are.`)}</>}
          </div>
        </>
      ) : (
        <>
          <div className="label">{t("Ton mot secret", "Your secret word")}</div>
          <div className="word">{s.word}</div>
          <div className="muted small">
            {s.isImposter === null
              ? room.imposters > 1
                ? t(`Attention : ${room.imposters} joueurs ont un mot différent… peut-être toi ?`, `Careful: ${room.imposters} players have a different word… maybe you?`)
                : t("Attention : un joueur a un mot différent… peut-être toi ?", "Careful: one player has a different word… maybe you?")
              : room.imposters > 1
                ? t(`Ne le dis pas ! Trouve les ${room.imposters} imposteurs.`, `Don't say it! Find the ${room.imposters} imposters.`)
                : t("Ne le dis pas ! Trouve l'imposteur.", "Don't say it! Find the imposter.")}
          </div>
        </>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>{hidden ? t("Touche pour afficher", "Tap to show") : t("Touche pour cacher", "Tap to hide")}</div>
    </div>
  );
}

function InGame({ room, act, tv }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; tv: boolean }) {
  const { t } = useLang();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const me = room.me;
  const myTurn = !!me && room.currentSpeaker === me.id;

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setText("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (room.phase === "end") {
    return (
      <>
        {me && <SecretCard room={room} />}
        <EndPanel room={room} />
        <History room={room} />
        {me && <p className="center muted">{t("Attends que ton formateur relance une partie.", "Wait for your teacher to start a new game.")}</p>}
      </>
    );
  }

  return (
    <>
      {me && !me.alive && <div className="notice">{t("Tu as été éliminé·e. Tu peux continuer à suivre la partie !", "You have been eliminated. You can keep watching the game!")}</div>}
      {me && <SecretCard room={room} />}
      {!me && !tv && <div className="notice">{t("Tu regardes cette partie en spectateur.", "You are watching this game as a spectator.")}</div>}

      {room.phase === "reveal" && <RevealPanel room={room} />}

      {room.phase === "clues" && (
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>{t("Indices", "Clues")}</h2>
            <span className="muted small">
              {room.clueMode === "oral" ? t("Dis un mot ou une courte phrase en anglais, à voix haute", "Say one word or a short phrase in English, out loud") : t("Un mot ou une courte expression en anglais", "One word or a short phrase in English")}
            </span>
          </div>
          {myTurn ? (
            <div className="notice stack">
              <b>🎤 {t("C'est ton tour !", "It's your turn!")}</b>
              {room.clueMode === "written" ? (
                <div className="row">
                  <input
                    style={{ flex: 1, minWidth: 180 }}
                    value={text}
                    maxLength={40}
                    autoFocus
                    placeholder={t("Ton indice en anglais", "Your clue in English")}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !busy && text.trim() && run({ action: "clue", text })}
                  />
                  <button className="btn" disabled={busy || !text.trim()} onClick={() => run({ action: "clue", text })}>{t("Envoyer", "Send")}</button>
                </div>
              ) : (
                <button className="btn" disabled={busy} onClick={() => run({ action: "clue" })}>{t("J'ai donné mon indice ✓", "I gave my clue ✓")}</button>
              )}
            </div>
          ) : (
            room.currentSpeaker && (
              <p className="center" style={{ margin: 0 }}>
                {t("C'est au tour de", "Now playing:")} <b className="gold">{nameOf(room, room.currentSpeaker)}</b>
              </p>
            )
          )}
          {err && <div className="error">{err}</div>}
          <OrderPanel room={room} />
        </div>
      )}

      {room.phase === "voting" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗳️ {room.imposters > 1 ? t(`Qui est un imposteur ? (encore ${impostersLeft(room)} en jeu)`, `Who is an imposter? (${impostersLeft(room)} still in play)`) : t("Qui est l'imposteur ?", "Who is the imposter?")}</h2>
          {room.clueMode === "written" && <OrderPanel room={room} />}
          {me?.alive ? (
            <>
              <p className="muted" style={{ margin: 0 }}>
                {room.myVote ? t("Vote enregistré ! Tu peux le changer tant que tout le monde n'a pas voté.", "Vote saved! You can change it until everyone has voted.") : t("Choisis un joueur.", "Choose a player.")}
              </p>
              <div className="vote-grid">
                {room.players
                  .filter((p) => p.alive && p.id !== me.id)
                  .map((p) => (
                    <button key={p.id} className={`vote-btn ${room.myVote === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "vote", target: p.id })}>
                      <Who p={p} />
                    </button>
                  ))}
              </div>
            </>
          ) : null}
          <div className="small muted">
            {t("Votes", "Votes")} : {room.players.filter((p) => p.voted).length} / {room.players.filter((p) => p.alive).length}
          </div>
          {err && <div className="error">{err}</div>}
        </div>
      )}

      <div className="card">
        <h3>{t("Joueurs", "Players")}</h3>
        <div className="players">
          {room.players.map((p) => (
            <span
              key={p.id}
              className={`chip ${me?.id === p.id ? "me" : ""} ${!p.alive ? "out" : ""} ${room.currentSpeaker === p.id ? "speaking" : ""}`}
            >
              <Who p={p} /> <span className="small muted">· {p.score}</span> {room.phase === "voting" && p.alive && (p.voted ? "✅" : "⏳")}
            </span>
          ))}
        </div>
      </div>
      <History room={room} />
    </>
  );
}

"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import ImposterTools from "@/components/imposter/Tools";
import { EndPanel, History, nameOf, OrderPanel, RevealPanel } from "@/components/imposter/Board";
import { api, loadCreds, saveCreds, usePoll, useSession, type Creds } from "@/lib/client";
import type { RoomView } from "@/lib/imposter/logic";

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
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);

  useEffect(() => setCreds(tv ? null : loadCreds("imposter", id)), [id, tv]);

  const url = `/api/imposter/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data: room, error, setData } = usePoll(
    creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room),
    1500,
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
      {tv ? null : <StudentBar session={session} back={{ href: "/imposter", label: "← Salles" }} />}
      <main className="container stack" style={tv ? { paddingTop: 24 } : undefined}>
        {notFound && (
          <div className="card center">
            <h2>Cette salle n'existe plus.</h2>
            <Link className="btn" href="/imposter">Retour aux salles</Link>
          </div>
        )}
        {error && !notFound && <div className="error">Problème de connexion : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Chargement…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0 }}>{room.name}</h1>
              <div className="row">
                {room.me && <span className="badge gold">⭐ {room.players.find((p) => p.id === room.me!.id)?.score ?? 0} pts</span>}
                {room.phase !== "lobby" && room.phase !== "end" && <span className="badge">Manche {room.round}</span>}
                <ImposterTools room={room} myName={room.me?.name ?? session?.student?.name} />
              </div>
            </div>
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
        {room.players.length} / {room.maxPlayers}
      </div>
      <p className="muted pulse">
        {full
          ? "La salle est complète — le formateur va lancer la partie…"
          : room.autoStart
            ? "En attente des joueurs… La partie démarre quand la salle est complète."
            : "En attente des joueurs… Le formateur lancera la partie."}
      </p>
      <div className="players" style={{ justifyContent: "center" }}>
        {room.players.map((p) => (
          <span key={p.id} className={`chip ${room.me?.id === p.id ? "me" : ""}`}>{p.name}</span>
        ))}
      </div>
      {room.me ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onLeave)}>Quitter la salle</button>
      ) : canJoin && !full ? (
        <button className="btn" style={{ alignSelf: "center" }} disabled={busy} onClick={() => run(onJoin)}>Rejoindre cette salle</button>
      ) : null}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

function SecretCard({ room }: { room: RoomView }) {
  const [hidden, setHidden] = useState(false);
  const s = room.secret;
  if (!s) return null;
  const isImp = s.isImposter === true;
  return (
    <div className={`secret ${isImp ? "imposter" : ""} ${hidden ? "hidden" : ""}`} onClick={() => setHidden(!hidden)}>
      {isImp ? (
        <>
          <div className="label">Ton rôle</div>
          <div className="word">Tu es l'IMPOSTEUR</div>
          <div className="muted">
            {s.hint ? <>Catégorie : <b className="gold">{s.hint}</b>. </> : null}
            Écoute bien les autres et fonds-toi dans le groupe !
          </div>
        </>
      ) : (
        <>
          <div className="label">Ton mot secret</div>
          <div className="word">{s.word}</div>
          <div className="muted small">
            {s.isImposter === null
              ? "Attention : un joueur a un mot différent… peut-être toi ?"
              : "Ne le dis pas ! Trouve l'imposteur."}
          </div>
        </>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>Touche pour {hidden ? "afficher" : "cacher"}</div>
    </div>
  );
}

function InGame({ room, act, tv }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void>; tv: boolean }) {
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
        {me && <p className="center muted">Attends que ton formateur relance une partie.</p>}
      </>
    );
  }

  return (
    <>
      {me && !me.alive && <div className="notice">Tu as été éliminé·e. Tu peux continuer à suivre la partie !</div>}
      {me && <SecretCard room={room} />}
      {!me && !tv && <div className="notice">Tu regardes cette partie en spectateur.</div>}

      {room.phase === "reveal" && <RevealPanel room={room} />}

      {room.phase === "clues" && (
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>Indices</h2>
            <span className="muted small">
              {room.clueMode === "oral" ? "Dis un mot ou une courte phrase en anglais, à voix haute" : "Un mot ou une courte expression en anglais"}
            </span>
          </div>
          {myTurn ? (
            <div className="notice stack">
              <b>🎤 C'est ton tour !</b>
              {room.clueMode === "written" ? (
                <div className="row">
                  <input
                    style={{ flex: 1, minWidth: 180 }}
                    value={text}
                    maxLength={40}
                    autoFocus
                    placeholder="Ton indice en anglais"
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !busy && text.trim() && run({ action: "clue", text })}
                  />
                  <button className="btn" disabled={busy || !text.trim()} onClick={() => run({ action: "clue", text })}>Envoyer</button>
                </div>
              ) : (
                <button className="btn" disabled={busy} onClick={() => run({ action: "clue" })}>J'ai donné mon indice ✓</button>
              )}
            </div>
          ) : (
            room.currentSpeaker && (
              <p className="center" style={{ margin: 0 }}>
                C'est au tour de <b className="gold">{nameOf(room, room.currentSpeaker)}</b>
              </p>
            )
          )}
          {err && <div className="error">{err}</div>}
          <OrderPanel room={room} />
        </div>
      )}

      {room.phase === "voting" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗳️ Qui est l'imposteur ?</h2>
          {room.clueMode === "written" && <OrderPanel room={room} />}
          {me?.alive ? (
            <>
              <p className="muted" style={{ margin: 0 }}>
                {room.myVote ? "Vote enregistré ! Tu peux le changer tant que tout le monde n'a pas voté." : "Choisis un joueur."}
              </p>
              <div className="vote-grid">
                {room.players
                  .filter((p) => p.alive && p.id !== me.id)
                  .map((p) => (
                    <button key={p.id} className={`vote-btn ${room.myVote === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "vote", target: p.id })}>
                      {p.name}
                    </button>
                  ))}
              </div>
            </>
          ) : null}
          <div className="small muted">
            Votes : {room.players.filter((p) => p.voted).length} / {room.players.filter((p) => p.alive).length}
          </div>
          {err && <div className="error">{err}</div>}
        </div>
      )}

      <div className="card">
        <h3>Joueurs</h3>
        <div className="players">
          {room.players.map((p) => (
            <span
              key={p.id}
              className={`chip ${me?.id === p.id ? "me" : ""} ${!p.alive ? "out" : ""} ${room.currentSpeaker === p.id ? "speaking" : ""}`}
            >
              {p.name} <span className="small muted">· {p.score}</span> {room.phase === "voting" && p.alive && (p.voted ? "✅" : "⏳")}
            </span>
          ))}
        </div>
      </div>
      <History room={room} />
    </>
  );
}

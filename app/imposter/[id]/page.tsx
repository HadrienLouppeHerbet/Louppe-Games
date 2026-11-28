"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import TopBar from "@/components/TopBar";
import { EndPanel, History, nameOf, OrderPanel, RevealPanel } from "@/components/imposter/Board";
import { api, lastName, loadCreds, rememberName, saveCreds, usePoll, type Creds } from "@/lib/client";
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
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);

  useEffect(() => setCreds(tv ? null : loadCreds("imposter", id)), [id, tv]);

  const url = `/api/imposter/rooms/${id}` + (creds ? `?pid=${creds.pid}&token=${creds.token}` : "");
  const { data, error, setData } = usePoll(
    creds === undefined ? null : () => api<{ room: RoomView }>(url).then((d) => d.room),
    1500,
  );
  const room = data;

  // Credentials no longer valid (kicked from lobby, room reset…)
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

  const notFound = (error as any)?.status === 404;

  return (
    <div className={tv ? "tv" : ""}>
      <TopBar
        right={
          <>
            {room?.me && <span className="badge gold">{room.me.name}</span>}
            {!tv && <Link className="btn ghost small" href="/imposter">Rooms</Link>}
          </>
        }
      />
      <main className="container stack">
        {notFound && (
          <div className="card center">
            <h2>This room doesn't exist anymore.</h2>
            <Link className="btn" href="/imposter">Back to rooms</Link>
          </div>
        )}
        {error && !notFound && <div className="error">Connection problem: {error.message}</div>}
        {!room && !error && <p className="muted pulse center">Loading…</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0 }}>{room.name}</h1>
              {room.phase !== "lobby" && room.phase !== "end" && <span className="badge">Round {room.round}</span>}
            </div>
            {room.phase === "lobby" ? (
              <Lobby room={room} creds={creds ?? null} tv={tv} onJoined={setCreds} onLeave={async () => {
                await act({ action: "leave" });
                saveCreds("imposter", id, null);
                router.push("/imposter");
              }} />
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
  creds,
  tv,
  onJoined,
  onLeave,
}: {
  room: RoomView;
  creds: Creds | null;
  tv: boolean;
  onJoined: (c: Creds) => void;
  onLeave: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(lastName()), []);

  async function join() {
    setErr(null);
    setBusy(true);
    try {
      const res = await api<{ pid: string; token: string }>(`/api/imposter/rooms/${room.id}/action`, {
        body: { action: "join", name },
      });
      const c = { pid: res.pid, token: res.token, name: name.trim() };
      rememberName(name.trim());
      saveCreds("imposter", room.id, c);
      onJoined(c);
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
        {full ? "The room is full — waiting for the teacher to start…" : room.autoStart ? "Waiting for players… The game starts when the room is full." : "Waiting for players… The teacher will start the game."}
      </p>
      <div className="players" style={{ justifyContent: "center" }}>
        {room.players.map((p) => (
          <span key={p.id} className={`chip ${room.me?.id === p.id ? "me" : ""}`}>{p.name}</span>
        ))}
      </div>
      {room.me ? (
        <button className="btn ghost small" style={{ alignSelf: "center" }} onClick={onLeave}>Leave the room</button>
      ) : !tv && !creds && !full ? (
        <div className="stack" style={{ maxWidth: 360, margin: "16px auto 0", width: "100%" }}>
          <input value={name} maxLength={20} placeholder="Your nickname" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && join()} />
          <button className="btn block" disabled={busy} onClick={join}>{busy ? "Joining…" : "Join this room"}</button>
          {err && <div className="error">{err}</div>}
        </div>
      ) : null}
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
          <div className="label">Your role</div>
          <div className="word">You are the IMPOSTER</div>
          <div className="muted">
            {s.hint ? <>Category: <b className="gold">{s.hint}</b>. </> : null}
            Listen carefully and blend in!
          </div>
        </>
      ) : (
        <>
          <div className="label">Your secret word</div>
          <div className="word">{s.word}</div>
          <div className="muted small">
            {s.isImposter === null ? "Careful: one player has a different word… maybe you?" : "Don't say it! Find the imposter."}
          </div>
        </>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>Tap to {hidden ? "show" : "hide"}</div>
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
        {me && <p className="center muted">Wait for your teacher to start a new game.</p>}
      </>
    );
  }

  return (
    <>
      {me && !me.alive && <div className="notice">You have been eliminated. You can still watch the game!</div>}
      {me && <SecretCard room={room} />}
      {!me && !tv && <div className="notice">You are watching this game as a spectator.</div>}

      {room.phase === "reveal" && <RevealPanel room={room} />}

      {room.phase === "clues" && (
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>Clues</h2>
            <span className="muted small">{room.clueMode === "oral" ? "Say one word or a short sentence out loud" : "One word or a short phrase in English"}</span>
          </div>
          {myTurn ? (
            <div className="notice stack">
              <b>🎤 It's your turn!</b>
              {room.clueMode === "written" ? (
                <div className="row">
                  <input style={{ flex: 1, minWidth: 180 }} value={text} maxLength={40} autoFocus placeholder="Your clue in English" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && run({ action: "clue", text })} />
                  <button className="btn" disabled={busy || !text.trim()} onClick={() => run({ action: "clue", text })}>Send</button>
                </div>
              ) : (
                <button className="btn" disabled={busy} onClick={() => run({ action: "clue" })}>I've said my clue ✓</button>
              )}
            </div>
          ) : (
            room.currentSpeaker && <p className="center" style={{ margin: 0 }}>Now playing: <b className="gold">{nameOf(room, room.currentSpeaker)}</b></p>
          )}
          {err && <div className="error">{err}</div>}
          <OrderPanel room={room} />
        </div>
      )}

      {room.phase === "voting" && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>🗳️ Who is the imposter?</h2>
          {room.clueMode === "written" && <OrderPanel room={room} />}
          {me?.alive ? (
            <>
              <p className="muted" style={{ margin: 0 }}>{room.myVote ? "Vote sent! You can change it until everyone has voted." : "Choose a player."}</p>
              <div className="vote-grid">
                {room.players.filter((p) => p.alive && p.id !== me.id).map((p) => (
                  <button key={p.id} className={`vote-btn ${room.myVote === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "vote", target: p.id })}>
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <div className="small muted">
            Voted: {room.players.filter((p) => p.voted).length} / {room.players.filter((p) => p.alive).length}
          </div>
          {err && <div className="error">{err}</div>}
        </div>
      )}

      <div className="card">
        <h3>Players</h3>
        <div className="players">
          {room.players.map((p) => (
            <span key={p.id} className={`chip ${me?.id === p.id ? "me" : ""} ${!p.alive ? "out" : ""} ${room.currentSpeaker === p.id ? "speaking" : ""}`}>
              {p.name} {room.phase === "voting" && p.alive && (p.voted ? "✅" : "⏳")}
            </span>
          ))}
        </div>
      </div>
      <History room={room} />
    </>
  );
}

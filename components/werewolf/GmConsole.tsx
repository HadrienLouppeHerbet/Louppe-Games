"use client";
import { useState } from "react";
import { MIN_PLAYERS, ROLES, type RoomView } from "@/lib/werewolf/logic";
import { DeathNews, Graveyard, nameOf, roleLabel, VoteBoard, Winner } from "./Parts";

type Act = (body: Record<string, unknown>) => Promise<void>;

/** Console du maître du jeu : texte à lire + boutons d'action. Sert à l'élève MJ et au formateur. */
export default function GmConsole({ room, act, teacher }: { room: RoomView; act: Act; teacher?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [save, setSave] = useState(false);
  const [poison, setPoison] = useState("");

  async function run(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await act(body);
      setSave(false);
      setPoison("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const alive = room.players.filter((p) => p.alive);
  const pick = (list: typeof alive, action: string, label = (n: string) => n) => (
    <div className="vote-grid">
      {list.map((p) => (
        <button key={p.id} className="vote-btn" disabled={busy} onClick={() => run({ action, target: p.id })}>
          {label(p.name)}
          <span className="small muted" style={{ display: "block", fontWeight: 600 }}>{roleLabel(p.role)}</span>
        </button>
      ))}
    </div>
  );

  let script: React.ReactNode = null;
  let controls: React.ReactNode = null;

  if (room.phase === "lobby") {
    script = <>Attends que tout le monde soit là. {room.autoStart ? "La partie démarre automatiquement quand la salle est complète." : ""}</>;
    controls = (
      <button className="btn" disabled={busy || room.players.length < MIN_PLAYERS} onClick={() => run({ action: "start" })}>
        ▶ Lancer la partie ({room.players.length} joueurs)
      </button>
    );
  } else if (room.phase === "night") {
    const victim = room.night?.victim;
    if (room.nightStep === "seer") {
      script = <>🌙 {room.round === 1 ? "La nuit tombe sur le village. " : ""}Tout le monde ferme les yeux. <b>Voyante, réveille-toi</b> et désigne le joueur dont tu veux connaître le rôle.</>;
      controls = (
        <>
          {pick(alive.filter((p) => p.role !== "seer"), "seer")}
          <p className="small muted" style={{ margin: 0 }}>Le rôle s'affiche en secret sur le téléphone de la voyante.</p>
        </>
      );
    } else if (room.nightStep === "wolves") {
      script = <>{room.players.some((p) => p.role === "seer") ? "Voyante, rendors-toi. " : "🌙 Tout le monde ferme les yeux. "}<b>Loups-garous, réveillez-vous</b> et choisissez votre victime en silence.</>;
      controls = pick(alive.filter((p) => p.role !== "wolf"), "wolves", (n) => `🐺 ${n}`);
    } else if (room.nightStep === "witch") {
      script = (
        <>
          Loups-garous, rendormez-vous. <b>Sorcière, réveille-toi.</b> Cette nuit, la victime est{" "}
          <b className="gold">{victim ? nameOf(room, victim) : "personne"}</b>. Veux-tu utiliser une potion ?
        </>
      );
      controls = (
        <div className="stack">
          {room.potions?.heal && victim && (
            <label className="check">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> 🧪 Potion de vie : sauver {nameOf(room, victim)}
            </label>
          )}
          {room.potions?.poison && (
            <div>
              <label>☠️ Potion de mort</label>
              <select value={poison} onChange={(e) => setPoison(e.target.value)}>
                <option value="">Ne pas l'utiliser</option>
                {alive.filter((p) => p.role !== "witch").map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({roleLabel(p.role)})</option>
                ))}
              </select>
            </div>
          )}
          <button className="btn" disabled={busy} onClick={() => run({ action: "witch", save, poison: poison || null })}>Valider le choix de la sorcière</button>
        </div>
      );
    } else {
      script = <>{room.players.some((p) => p.role === "witch" && p.alive) ? "Sorcière, rendors-toi. " : ""}La nuit se termine…</>;
      controls = <button className="btn" disabled={busy} onClick={() => run({ action: "dawn" })}>☀️ Lever le jour</button>;
    }
    if (room.nightStep !== "done")
      controls = (
        <>
          {controls}
          <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "skip" })}>Passer cette étape</button>
        </>
      );
  } else if (room.phase === "day") {
    const news = room.deaths.filter((d) => room.lastDeaths.includes(d.playerId));
    const top = Object.entries(room.tally).sort((a, b) => b[1] - a[1]);
    script = (
      <>
        ☀️ <b>Le village se réveille.</b>{" "}
        {news.length ? news.map((d) => `${nameOf(room, d.playerId)} est mort·e, c'était : ${ROLES[d.role].name}.`).join(" ") : "Personne n'est mort cette nuit !"} Débattez, puis votez sur vos téléphones.
      </>
    );
    controls = (
      <div className="stack">
        <VoteBoard room={room} />
        <div className="small muted">Valide l'élimination (en cas d'égalité, c'est toi qui tranches) :</div>
        <div className="vote-grid">
          {alive.map((p) => (
            <button key={p.id} className={`vote-btn ${top[0]?.[0] === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "lynch", target: p.id })}>
              Éliminer {p.name}
              <span className="small muted" style={{ display: "block", fontWeight: 600 }}>{room.tally[p.id] ?? 0} vote(s)</span>
            </button>
          ))}
        </div>
        <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "lynch", target: null })}>Personne n'est éliminé</button>
      </div>
    );
  } else if (room.phase === "hunter") {
    script = <><b>{nameOf(room, room.hunterPending)}</b> était le Chasseur ! Avant de mourir, il tire une dernière flèche : qui emporte-t-il ?</>;
    controls = (
      <>
        {pick(alive, "hunter", (n) => `🏹 ${n}`)}
        <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "hunter", target: null })}>Il ne tire sur personne</button>
      </>
    );
  } else if (room.phase === "end") {
    controls = (
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => run({ action: "start" })}>🔁 Rejouer (nouveaux rôles)</button>
        <button className="btn ghost" disabled={busy} onClick={() => run({ action: "lobby" })}>Retour au salon</button>
      </div>
    );
  }

  return (
    <div className="stack">
      {room.phase === "end" ? <Winner room={room} /> : null}
      {script && (
        <div className="card gm-script">
          <div className="small muted">{room.phase === "night" ? `Nuit ${room.round}` : room.phase === "day" ? `Jour ${room.round}` : room.phase === "hunter" ? "Le chasseur" : "Salon"} · à lire à voix haute</div>
          <p className="gm-text">{script}</p>
        </div>
      )}
      {controls && <div className="card stack">{controls}</div>}
      {err && <div className="error">{err}</div>}
      {room.phase === "day" && <DeathNews room={room} />}

      <div className="card">
        <div className="row between">
          <h3 style={{ margin: 0 }}>Joueurs ({alive.length} en vie)</h3>
          {room.potions && room.phase !== "lobby" && (
            <span className="small muted">Sorcière : vie {room.potions.heal ? "✅" : "❌"} · mort {room.potions.poison ? "✅" : "❌"}</span>
          )}
        </div>
        {room.players.map((p) => (
          <div key={p.id} className="row between" style={{ padding: "7px 0", borderBottom: "1px solid var(--navy-600)" }}>
            <span style={{ fontWeight: 700, opacity: p.alive ? 1 : 0.5, textDecoration: p.alive ? "none" : "line-through" }}>
              {p.name} <span className="small muted">{room.phase !== "lobby" && roleLabel(p.role)}</span>
            </span>
            {p.alive && (teacher || room.phase === "lobby") && (
              <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "kick", target: p.id })}>
                {room.phase === "lobby" || room.phase === "end" ? "Retirer" : "Éliminer"}
              </button>
            )}
          </div>
        ))}
        {room.visions.length > 0 && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            🔮 Visions : {room.visions.map((v) => `nuit ${v.round} → ${nameOf(room, v.target)} (${ROLES[v.role].name})`).join(" · ")}
          </p>
        )}
      </div>
      <Graveyard room={room} />
    </div>
  );
}

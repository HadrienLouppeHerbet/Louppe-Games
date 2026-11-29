"use client";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { MIN_PLAYERS, type RoomView } from "@/lib/werewolf/logic";
import { DeathNews, Graveyard, nameOf, roleLabel, roleName, VoteBoard, Winner } from "./Parts";

type Act = (body: Record<string, unknown>) => Promise<void>;

/** Console du maître du jeu : texte à lire + boutons d'action. Sert à l'élève MJ et au formateur. */
export default function GmConsole({ room, act, teacher }: { room: RoomView; act: Act; teacher?: boolean }) {
  const { t, lang } = useLang();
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
          <span className="small muted" style={{ display: "block", fontWeight: 600 }}>{roleLabel(p.role, lang)}</span>
        </button>
      ))}
    </div>
  );

  let script: React.ReactNode = null;
  let controls: React.ReactNode = null;

  if (room.phase === "lobby") {
    script = (
      <>
        {t("Attends que tout le monde soit là.", "Wait until everyone is here.")}{" "}
        {room.autoStart ? t("La partie démarre automatiquement quand la salle est complète.", "The game starts automatically when the room is full.") : ""}
      </>
    );
    controls = (
      <button className="btn" disabled={busy || room.players.length < MIN_PLAYERS} onClick={() => run({ action: "start" })}>
        ▶ {t(`Lancer la partie (${room.players.length} joueurs)`, `Start the game (${room.players.length} players)`)}
      </button>
    );
  } else if (room.phase === "night") {
    const victim = room.night?.victim;
    if (room.nightStep === "seer") {
      script = (
        <>
          🌙 {room.round === 1 ? t("La nuit tombe sur le village. ", "Night falls on the village. ") : ""}
          {t("Tout le monde ferme les yeux. ", "Everyone closes their eyes. ")}
          <b>{t("Voyante, réveille-toi", "Seer, wake up")}</b>{" "}
          {t("et désigne le joueur dont tu veux connaître le rôle.", "and point to the player whose role you want to know.")}
        </>
      );
      controls = (
        <>
          {pick(alive.filter((p) => p.role !== "seer"), "seer")}
          <p className="small muted" style={{ margin: 0 }}>{t("Le rôle s'affiche en secret sur le téléphone de la voyante.", "The role appears secretly on the seer's phone.")}</p>
        </>
      );
    } else if (room.nightStep === "wolves") {
      script = (
        <>
          {room.players.some((p) => p.role === "seer") ? t("Voyante, rendors-toi. ", "Seer, go back to sleep. ") : t("🌙 Tout le monde ferme les yeux. ", "🌙 Everyone closes their eyes. ")}
          <b>{t("Loups-garous, réveillez-vous", "Werewolves, wake up")}</b> {t("et choisissez votre victime en silence.", "and silently choose your victim.")}
        </>
      );
      controls = pick(alive.filter((p) => p.role !== "wolf"), "wolves", (n) => `🐺 ${n}`);
    } else if (room.nightStep === "witch") {
      script = (
        <>
          {t("Loups-garous, rendormez-vous.", "Werewolves, go back to sleep.")} <b>{t("Sorcière, réveille-toi.", "Witch, wake up.")}</b>{" "}
          {t("Cette nuit, la victime est", "Tonight, the victim is")} <b className="gold">{victim ? nameOf(room, victim) : t("personne", "nobody")}</b>.{" "}
          {t("Veux-tu utiliser une potion ?", "Do you want to use a potion?")}
        </>
      );
      controls = (
        <div className="stack">
          {room.potions?.heal && victim && (
            <label className="check">
              <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} /> 🧪 {t("Potion de vie : sauver", "Healing potion: save")} {nameOf(room, victim)}
            </label>
          )}
          {room.potions?.poison && (
            <div>
              <label>☠️ {t("Potion de mort", "Death potion")}</label>
              <select value={poison} onChange={(e) => setPoison(e.target.value)}>
                <option value="">{t("Ne pas l'utiliser", "Don't use it")}</option>
                {alive.filter((p) => p.role !== "witch").map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({roleLabel(p.role, lang)})</option>
                ))}
              </select>
            </div>
          )}
          <button className="btn" disabled={busy} onClick={() => run({ action: "witch", save, poison: poison || null })}>{t("Valider le choix de la sorcière", "Confirm the witch's choice")}</button>
        </div>
      );
    } else {
      script = (
        <>
          {room.players.some((p) => p.role === "witch" && p.alive) ? t("Sorcière, rendors-toi. ", "Witch, go back to sleep. ") : ""}
          {t("La nuit se termine…", "The night is ending…")}
        </>
      );
      controls = <button className="btn" disabled={busy} onClick={() => run({ action: "dawn" })}>☀️ {t("Lever le jour", "Start the day")}</button>;
    }
    if (room.nightStep !== "done")
      controls = (
        <>
          {controls}
          <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "skip" })}>{t("Passer cette étape", "Skip this step")}</button>
        </>
      );
  } else if (room.phase === "day") {
    const news = room.deaths.filter((d) => room.lastDeaths.includes(d.playerId));
    const top = Object.entries(room.tally).sort((a, b) => b[1] - a[1]);
    script = (
      <>
        ☀️ <b>{t("Le village se réveille.", "The village wakes up.")}</b>{" "}
        {news.length
          ? news.map((d) => t(`${nameOf(room, d.playerId)} est mort·e, c'était : ${roleName(d.role, "fr")}.`, `${nameOf(room, d.playerId)} is dead, they were: ${roleName(d.role, "en")}.`)).join(" ")
          : t("Personne n'est mort cette nuit !", "Nobody died tonight!")}{" "}
        {t("Débattez, puis votez sur vos téléphones.", "Discuss, then vote on your phones.")}
      </>
    );
    controls = (
      <div className="stack">
        <VoteBoard room={room} />
        <div className="small muted">{t("Valide l'élimination (en cas d'égalité, c'est toi qui tranches) :", "Confirm who is eliminated (if there's a tie, you decide):")}</div>
        <div className="vote-grid">
          {alive.map((p) => (
            <button key={p.id} className={`vote-btn ${top[0]?.[0] === p.id ? "chosen" : ""}`} disabled={busy} onClick={() => run({ action: "lynch", target: p.id })}>
              {t("Éliminer", "Eliminate")} {p.name}
              <span className="small muted" style={{ display: "block", fontWeight: 600 }}>{room.tally[p.id] ?? 0} vote(s)</span>
            </button>
          ))}
        </div>
        <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "lynch", target: null })}>{t("Personne n'est éliminé", "Nobody is eliminated")}</button>
      </div>
    );
  } else if (room.phase === "hunter") {
    script = (
      <>
        <b>{nameOf(room, room.hunterPending)}</b>{" "}
        {t("était le Chasseur ! Avant de mourir, il tire une dernière flèche : qui emporte-t-il ?", "was the Hunter! Before dying, they shoot one last arrow: who do they take down?")}
      </>
    );
    controls = (
      <>
        {pick(alive, "hunter", (n) => `🏹 ${n}`)}
        <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "hunter", target: null })}>{t("Il ne tire sur personne", "Shoots nobody")}</button>
      </>
    );
  } else if (room.phase === "end") {
    controls = (
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => run({ action: "start" })}>🔁 {t("Rejouer (nouveaux rôles)", "Play again (new roles)")}</button>
        <button className="btn ghost" disabled={busy} onClick={() => run({ action: "lobby" })}>{t("Retour au salon", "Back to the lobby")}</button>
      </div>
    );
  }

  const phaseLabel =
    room.phase === "night" ? t(`Nuit ${room.round}`, `Night ${room.round}`)
    : room.phase === "day" ? t(`Jour ${room.round}`, `Day ${room.round}`)
    : room.phase === "hunter" ? t("Le chasseur", "The hunter")
    : t("Salon", "Lobby");

  return (
    <div className="stack">
      {room.phase === "end" ? <Winner room={room} /> : null}
      {script && (
        <div className="card gm-script">
          <div className="small muted">{phaseLabel} · {t("à lire à voix haute", "read out loud")}</div>
          <p className="gm-text">{script}</p>
        </div>
      )}
      {controls && <div className="card stack">{controls}</div>}
      {err && <div className="error">{err}</div>}
      {room.phase === "day" && <DeathNews room={room} />}

      <div className="card">
        <div className="row between">
          <h3 style={{ margin: 0 }}>{t(`Joueurs (${alive.length} en vie)`, `Players (${alive.length} alive)`)}</h3>
          {room.potions && room.phase !== "lobby" && (
            <span className="small muted">
              {t("Sorcière : vie", "Witch: healing")} {room.potions.heal ? "✅" : "❌"} · {t("mort", "death")} {room.potions.poison ? "✅" : "❌"}
            </span>
          )}
        </div>
        {room.players.map((p) => (
          <div key={p.id} className="row between" style={{ padding: "7px 0", borderBottom: "1px solid var(--navy-600)" }}>
            <span style={{ fontWeight: 700, opacity: p.alive ? 1 : 0.5, textDecoration: p.alive ? "none" : "line-through" }}>
              {p.name} <span className="small muted">{room.phase !== "lobby" && roleLabel(p.role, lang)}</span>
            </span>
            {p.alive && (teacher || room.phase === "lobby") && (
              <button className="btn ghost small" disabled={busy} onClick={() => run({ action: "kick", target: p.id })}>
                {room.phase === "lobby" || room.phase === "end" ? t("Retirer", "Remove") : t("Éliminer", "Eliminate")}
              </button>
            )}
          </div>
        ))}
        {room.visions.length > 0 && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            🔮 Visions : {room.visions.map((v) => `${t("nuit", "night")} ${v.round} → ${nameOf(room, v.target)} (${roleName(v.role, lang)})`).join(" · ")}
          </p>
        )}
      </div>
      <Graveyard room={room} />
    </div>
  );
}

"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as I from "@/lib/imposter/logic";
import * as W from "@/lib/werewolf/logic";
import * as G from "@/lib/gribouille/logic";
import * as C from "@/lib/codes/logic";
import { GAMES } from "@/lib/games";
import Pass from "@/components/local/Pass";
import type { Setup } from "@/components/local/engine";

function create({ slug, names }: Setup) {
  const opts = { name: "Local Multi", autoStart: false, maxPlayers: names.length };
  if (slug === "werewolf") {
    const r = W.createRoom({ ...opts, maxPlayers: names.length - 1 });
    names.forEach((name, i) => W.join(r, name, i === 0));
    W.startGame(r);
    return { slug, r } as const;
  }
  if (slug === "imposter") {
    const r = I.createRoom({ ...opts, clueMode: "oral" });
    names.forEach((name) => I.joinRoom(r, name));
    I.startGame(r);
    return { slug, r } as const;
  }
  if (slug === "codes") {
    const r = C.createRoom(opts);
    names.forEach((name) => C.join(r, name));
    C.start(r);
    return { slug, r } as const;
  }
  if (slug === "gribouille") {
    const r = G.createRoom(opts);
    names.forEach((name) => G.join(r, name));
    G.start(r);
    return { slug, r } as const;
  }
  throw Error("Partie introuvable");
}

export default function Party() {
  const [game, setGame] = useState<ReturnType<typeof create>>();
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [seat, setSeat] = useState(0);
  useEffect(() => {
    try {
      setGame(create(JSON.parse(sessionStorage.getItem("local-multi") || "{}")));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  if (!game)
    return (
      <main className="card center">
        {error}
        <a href="/jeux">Retour</a>
      </main>
    );
  const { slug } = game;
  const exit = "/" + slug;
  function change(fn: () => void, pass = true) {
    try {
      fn();
      setError("");
      setGame({ ...game! });
      if (pass) setReady(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const button = (label: string, fn: () => void, pass = true) => (
    <button type="button" className="btn" key={label} onClick={() => change(fn, pass)}>
      {label}
    </button>
  );
  const gate = (name: string) => <Pass exit={exit} name={name} ready={() => setReady(true)} />;
  const frame = (body: ReactNode) => (
    <main className="container" style={{ maxWidth: 620, paddingBlock: 16 }}>
      <section className="card local-actions center">
        <b>{GAMES.find((g) => g.slug === slug)?.name} · Local Multi</b>
        {error && <p role="alert">{error}</p>}
        {body}
        {game.r.phase === "end" && button("Rejouer", () => location.reload())}
        <a href={exit}>Quitter</a>
      </section>
    </main>
  );
  if (game.slug === "imposter") {
    const r = game.r;
    const name = (id: string | null) => r.players.find((p) => p.id === id)?.name;
    if (r.phase === "end")
      return frame(
        <>
          <h2>{r.endReason}</h2>
          <p>
            {r.word} · Imposteur : {name(r.imposterIds[0])}
          </p>
        </>,
      );
    if (r.phase === "reveal")
      return frame(
        <>
          <h2>{name(r.history.at(-1)?.playerId ?? null) || "Personne"} éliminé</h2>
          {button("Manche suivante", () => I.nextRound(r))}
        </>,
      );
    if (r.phase === "clues") {
      const id = I.currentSpeaker(r)!;
      if (!ready) return gate(name(id)!);
      return frame(
        <>
          <h2>{I.isImposter(r, id) ? "Tu es l’imposteur" : r.word}</h2>
          <p>Donne un indice à voix haute en anglais.</p>
          {button("J’ai donné mon indice", () => I.submitClue(r, id, null))}
        </>,
      );
    }
    const voter = r.players.find((p) => p.alive && !r.votes[p.id])!;
    if (!ready) return gate(voter.name);
    return frame(
      <>
        <h2>Qui est l’imposteur ?</h2>
        {r.players
          .filter((p) => p.alive && p !== voter)
          .map((p) => button(p.name, () => I.castVote(r, voter.id, p.id)))}
      </>,
    );
  }
  if (game.slug === "werewolf") {
    const r = game.r;
    const p = r.players[seat];
    if (!ready) return gate(p?.name || r.gm!.name);
    if (p) {
      const role = W.ROLES[p.role!];
      return frame(
        <>
          <h2>
            {role.emoji} {role.name}
          </h2>
          <p>{role.text}</p>
          {button("Masquer mon rôle", () => setSeat(seat + 1))}
        </>,
      );
    }
    const step = r.phase === "night" ? r.nightStep : r.phase;
    const victim = r.players.find((p) => p.id === r.night.victim);
    const target = (id: string) => {
      if (step === "seer") W.seerLook(r, id);
      if (step === "wolves") W.wolvesKill(r, id);
      if (step === "witch") W.witchAct(r, false, id);
      if (step === "hunter") W.hunterShoot(r, id);
      if (step === "day") W.lynch(r, id);
    };
    return frame(
      <>
        <b>Écran privé du meneur · Tour {r.round}</b>
        {r.players.map((p) => (
          <span key={p.id}>
            {p.alive ? "" : "💀 "}
            {p.name} · {W.ROLES[p.role!].name}
          </span>
        ))}
        {step === "end" ? (
          <h2>Victoire {r.winner === "wolves" ? "des loups" : "du village"}</h2>
        ) : (
          <>
            <h3>
              {
                {
                  seer: "Qui la voyante observe-t-elle ?",
                  wolves: "Victime des loups",
                  witch: "Sorcière · choisir une cible à empoisonner",
                  done: "La nuit se termine",
                  day: "Après le débat, qui le village élimine-t-il ?",
                  hunter: "Cible du chasseur",
                  lobby: "",
                }[step]
              }
            </h3>
            {step === "witch" &&
              victim &&
              r.potions.heal &&
              button("Sauver " + victim.name, () => W.witchAct(r, true, null), false)}
            {step === "done" ? (
              button("Réveiller le village", () => W.dawn(r), false)
            ) : (
              <>
                {W.alive(r)
                  .filter(
                    (p) =>
                      !(
                        (step === "seer" && p.role === "seer") ||
                        (step === "wolves" && p.role === "wolf") ||
                        (step === "witch" && !r.potions.poison)
                      ),
                  )
                  .map((p) => button(p.name, () => target(p.id), false))}
                {button(
                  "Personne",
                  () =>
                    step === "day" ? W.lynch(r, null) : step === "hunter" ? W.hunterShoot(r, null) : W.skipStep(r),
                  false,
                )}
              </>
            )}
          </>
        )}
      </>,
    );
  }
  if (game.slug === "codes") {
    const r = game.r;
    const captain = r.players.find((p) => p.team === r.team && p.captain)!;
    const team = r.players.filter((p) => p.team === r.team && !p.captain);
    const clue = r.phase === "clue";
    if (!ready && r.phase !== "end") return gate(clue ? captain.name : team.map((p) => p.name).join(", "));
    function select(index: number) {
      for (const p of team) {
        C.vote(r, p.id, index);
        if (r.phase !== "guess" || r.grid[index]?.open) break;
      }
      setReady(r.phase === "guess");
    }
    return frame(
      <>
        {C.TEAMS.map((t, i) => (
          <small key={i}>
            {t.emoji}{" "}
            {r.players
              .filter((p) => p.team === i)
              .map((p) => (p.captain ? "👑 " : "") + p.name)
              .join(", ")}
          </small>
        ))}
        <h2>
          {r.winner !== null
            ? "Victoire des " + C.TEAMS[r.winner].fr
            : C.TEAMS[r.team].fr + " · " + (clue ? "Indice secret" : r.clue?.word + " × " + r.clue?.n)}
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 3 }}>
          {r.grid.map((g, i) => (
            <button
              key={i}
              style={{
                padding: 2,
                minHeight: 52,
                fontSize: "clamp(10px,2.7vw,15px)",
                overflowWrap: "anywhere",
                borderRadius: 6,
                background: g.open ? "#d7e2eb" : "#fff7dd",
                color: "#192335",
                textDecoration: g.open ? "line-through" : "none",
              }}
              disabled={r.phase !== "guess" || g.open}
              onClick={() => change(() => select(i), false)}
            >
              {(clue || g.open || r.phase === "end") && ["🦊", "🦉", "⚪", "💀"][g.k]} {g.w}
            </button>
          ))}
        </div>
        {clue ? (
          <form
            className="local-actions"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              change(() => C.giveClue(r, captain.id, f.get("word"), f.get("n")));
            }}
          >
            <input required name="word" placeholder="Un mot" />
            <input name="n" type="number" min={1} max={9} defaultValue={1} />
            <button className="btn">Masquer la grille et transmettre</button>
          </form>
        ) : (
          r.phase === "guess" && (
            <>
              <p>Décidez ensemble, puis touchez un mot.</p>
              {button("Passer", () => select(C.PASS))}
            </>
          )
        )}
      </>,
    );
  }
  const r = game.r;
  if (r.phase === "end")
    return frame(
      <>
        <h2>Scores</h2>
        {[...r.players]
          .sort((a, b) => b.score - a.score)
          .map((p) => (
            <b key={p.id}>
              {p.name} · {p.score}
            </b>
          ))}
      </>,
    );
  const drawer = r.players.find((p) => p.id === r.drawer)!;
  if (!ready) return gate(drawer.name);
  if (r.phase === "pick")
    return frame(
      <>
        <h2>Choisis ton mot en secret</h2>
        {r.choices.map((w, i) => button(w, () => G.choose(r, drawer.id, i), false))}
      </>,
    );
  if (r.phase === "reveal")
    return frame(
      <>
        <h2>{r.word}</h2>
        {button("Dessin suivant", () => G.skip(r))}
      </>,
    );
  return frame(
    <>
      <Board />
      <b>Qui a trouvé à voix haute ?</b>
      {r.players
        .filter((p) => p !== drawer)
        .map((p) =>
          button(
            p.name,
            () => {
              G.guess(r, p.id, r.word!);
              G.skip(r);
            },
            false,
          ),
        )}
      {button("Personne", () => G.skip(r), false)}
    </>,
  );
}

function Board() {
  const ref = useRef<HTMLCanvasElement>(null);
  return (
    <>
      <canvas
        ref={ref}
        width={600}
        height={500}
        style={{ width: "100%", background: "white", touchAction: "none", border: "1px solid #999" }}
        onPointerDown={(e) => {
          const c = e.currentTarget;
          c.setPointerCapture(e.pointerId);
          const ctx = c.getContext("2d")!;
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo((e.nativeEvent.offsetX * 600) / c.clientWidth, (e.nativeEvent.offsetY * 500) / c.clientHeight);
        }}
        onPointerMove={(e) => {
          const c = e.currentTarget;
          if (!c.hasPointerCapture(e.pointerId)) return;
          const ctx = c.getContext("2d")!;
          ctx.lineTo((e.nativeEvent.offsetX * 600) / c.clientWidth, (e.nativeEvent.offsetY * 500) / c.clientHeight);
          ctx.stroke();
        }}
      />
      <button className="btn ghost" onClick={() => ref.current?.getContext("2d")?.clearRect(0, 0, 600, 500)}>
        Effacer
      </button>
    </>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { LocalContext } from "./Boundary";
import { actor, begin, loaders, type Engine, type Setup } from "./engine";
import Pass from "./Pass";
import { useLang } from "@/lib/i18n";

export default function Table({ slug, children }: { slug: string; children: ReactNode }) {
  const { t } = useLang();
  const [game, setGame] = useState<{ engine: Engine; setup: Setup; room: any; viewer: string | null }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    async function init() {
      const setup: Setup = JSON.parse(sessionStorage.getItem("local-multi") || "null");
      if (setup?.slug !== slug) throw Error("Local Multi");
      const engine: Engine = await loaders[slug as keyof typeof loaders]();
      if (live) setGame({ engine, setup, room: begin(engine, setup), viewer: null });
    }
    init().catch((e) => setError(e.message));
    return () => {
      live = false;
    };
  }, [slug]);
  const next = game && actor(game.engine, game.room);
  const exit = "/" + slug;
  useEffect(() => {
    if (!game || next || game.room.phase === "end") return;
    const timer = setInterval(() => {
      const room = structuredClone(game.room);
      if (game.engine.advance(room)) setGame((old) => (old === game ? { ...game, room } : old));
    }, 350);
    return () => clearInterval(timer);
  }, [game, next]);
  if (error)
    return (
      <main className="card center">
        {error} <a href={exit}>{t("Retour", "Back")}</a>
      </main>
    );
  if (!game) return null;
  const { engine, room, viewer, setup } = game;
  if (next && next.id !== viewer)
    return <Pass name={next.name} exit={exit} ready={() => setGame({ ...game, viewer: next.id })} />;
  if (!viewer && room.phase !== "end")
    return (
      <main className="container center">
        <p>🤖 {t("Les robots jouent…", "Robots playing…")}</p>
        <a href={exit}>{t("Quitter", "Leave")}</a>
      </main>
    );
  const pid = viewer || room.players.find((p: { bot?: boolean }) => !p.bot).id;
  const view = {
    ...(engine.rules.view(room, pid, false) as object),
    host: null,
    chat: null,
    standby: null,
    restartAt: null,
  };
  async function act(body: Record<string, unknown>) {
    const action = String(body.action);
    if (action === "leave") {
      location.assign(exit);
      return;
    }
    if (action === "replay") {
      setGame({ engine, setup, room: begin(engine, setup), viewer: null });
      return;
    }
    if (!Object.hasOwn(engine.rules.playerActions, action)) throw Error("Local Multi");
    const copy = structuredClone(room);
    engine.rules.playerActions[action](copy, pid, body);
    setGame((old) => (old === game ? { engine, setup, room: copy, viewer } : old));
  }
  return (
    <LocalContext.Provider key={pid} value={{ room: view, act }}>
      {children}
    </LocalContext.Provider>
  );
}

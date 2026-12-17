"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import StudentBar from "@/components/StudentBar";
import type { ReplayPlayer, ReplayRow } from "@/lib/chess/replays";
import { api, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

const PAGE = 30;

/** Parties d'échecs jouées à deux, à revoir : toutes, ou seulement les miennes. */
export default function ChessGames() {
  const { session } = useSession();
  const { t, lang } = useLang();
  const [games, setGames] = useState<ReplayRow[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [mine, setMine] = useState(false);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    api<{ games: ReplayRow[] }>("/api/chess/games").then((d) => setGames(d.games), setError);
  }, []);
  const list = (games ?? []).filter((g) => !mine || g.mine);
  const pick = (m: boolean) => { setMine(m); setShown(PAGE); };
  const player = (p: ReplayPlayer, won: boolean) => (
    <>{won && "🏆 "}<b>{p.name ?? t("Invité", "Guest")}</b>{p.classe && <span className="small muted"> {p.classe}</span>}</>
  );
  return (
    <>
      <StudentBar session={session} back={session?.admin ? { href: "/admin/chess", label: "← Échecs" } : { href: "/chess", label: t("← Échecs", "← Chess") }} />
      <main className="container narrow stack">
        <h1 style={{ margin: 0 }}>🎬 {t("Revoir une partie", "Watch a game")}</h1>
        {session?.student?.id && (
          <div className="rl-tabs" role="tablist">
            <button role="tab" aria-selected={!mine} className={mine ? "" : "active"} onClick={() => pick(false)}>{t("Toutes", "All")}</button>
            <button role="tab" aria-selected={mine} className={mine ? "active" : ""} onClick={() => pick(true)}>{t("Mes parties", "My games")}</button>
          </div>
        )}
        {error && <div className="error">{error.message}</div>}
        {!games && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
        {games && list.length === 0 && (
          <div className="card muted">{t("Aucune partie à revoir pour l'instant. Les parties à deux s'ajoutent ici dès qu'elles sont terminées.", "No game to watch yet. Two-player games appear here as soon as they end.")}</div>
        )}
        <div>
          {list.slice(0, shown).map((g) => (
            <div key={g.id} className="room-item">
              <div>
                <div>{player(g.white, g.winner === "w")} {t("contre", "vs")} {player(g.black, g.winner === "b")}</div>
                <div className="small muted">
                  {!g.winner && `${t("Partie nulle", "Draw")} · `}{g.reason} · {g.plies} {t(g.plies > 1 ? "coups" : "coup", g.plies > 1 ? "moves" : "move")} ·{" "}
                  {new Date(g.at).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
              <Link className="btn small" href={`/chess/parties/${g.id}`}>▶ {t("Revoir", "Watch")}</Link>
            </div>
          ))}
        </div>
        {list.length > shown && <button className="btn secondary" onClick={() => setShown(shown + PAGE)}>{t("Voir plus", "Show more")}</button>}
      </main>
    </>
  );
}

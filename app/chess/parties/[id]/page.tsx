"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ReplayPlayer from "@/components/chess/ReplayPlayer";
import StudentBar from "@/components/StudentBar";
import type { ReplayGame } from "@/lib/chess/replays";
import { api, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/** Une partie d'échecs jouée à deux, à revoir. */
export default function ChessReplay() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { t, lang } = useLang();
  const [game, setGame] = useState<ReplayGame | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    api<{ game: ReplayGame }>("/api/chess/games?id=" + encodeURIComponent(id)).then((d) => setGame(d.game), setError);
  }, [id]);
  const name = (p: ReplayGame["white"]) => (p.name ?? t("Invité", "Guest")) + (p.classe ? ` (${p.classe})` : "");
  return (
    <>
      <StudentBar session={session} back={{ href: "/chess/parties", label: t("← Parties", "← Games") }} />
      <main className="container stack" style={{ maxWidth: 820 }}>
        {error && <div className="error">{error.message}</div>}
        {!game && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
        {game && (
          <>
            <div className="center">
              <h1 style={{ margin: 0, fontSize: "1.3rem" }}>{name(game.white)} {t("contre", "vs")} {name(game.black)}</h1>
              <div className="small muted">{new Date(game.at).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "long", timeStyle: "short" })}</div>
            </div>
            <ReplayPlayer key={game.id} game={game} />
          </>
        )}
      </main>
    </>
  );
}

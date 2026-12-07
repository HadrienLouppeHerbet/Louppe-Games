"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Lobby, useGameRoom } from "@/components/common";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import StudentBar from "@/components/StudentBar";
import Race from "@/components/mega-splinter/Race";
import { useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import type { RoomView } from "@/lib/mega-splinter/logic";
import { CHARACTERS, MIN_PLAYERS, SLUG, type Character } from "@/lib/mega-splinter/track";

export default function MegaSplinterRoom() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { t } = useLang();
  const { session } = useSession();
  const { room, error, act, join, forget } = useGameRoom<RoomView>(SLUG, id);
  const [choiceError, setChoiceError] = useState("");
  const [choosing, setChoosing] = useState(false);
  const mine = room?.players.find((p) => p.id === room.me?.id);

  async function pick(character: Character) {
    setChoiceError("");
    setChoosing(true);
    try {
      await act({ action: "character", character });
    } catch (e) {
      setChoiceError((e as Error).message);
    } finally {
      setChoosing(false);
    }
  }

  return <>
    <StudentBar session={session} back={{ href: `/${SLUG}`, label: t("← Salles", "← Rooms") }} />
    <main className="container stack" style={{ maxWidth: 1000 }}>
      <h1>{room?.name ?? "Mega Splinter"}</h1>
      {error && <p className="error">{error.message}</p>}
      {!room && !error && <p>{t("Chargement…", "Loading…")}</p>}
      {room && <>
        {room.phase === "lobby" ? <>
          <Lobby players={room.players} maxPlayers={room.maxPlayers} autoStart={room.autoStart} host={room.host}
            meId={mine?.id ?? null} canJoin={!!session?.student} onJoin={join} game={SLUG}
            onLeave={async () => { await act({ action: "leave" }); forget(); router.push(`/${SLUG}`); }}
            extra={mine && <section className="card stack">
              <h2>{t("Choisis ton personnage", "Choose your character")}</h2>
              <div className="row">
                {(Object.keys(CHARACTERS) as Character[]).map((id) => (
                  <button type="button" key={`${id}:${room.match}`} disabled={choosing} className={mine.character === id ? "btn" : "btn secondary"}
                    aria-pressed={mine.character === id} onClick={() => pick(id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/games/mega-splinter/pilots/${id}-portrait.png`} alt="" width={44} height={44} />
                    {CHARACTERS[id].name}
                  </button>
                ))}
              </div>
              <small>{room.players.filter((p) => p.character).length}/{room.players.length} {t("pilotes prêts", "racers ready")}</small>
              {choiceError && <p className="error">{choiceError}</p>}
            </section>} />
          <RoomChat game={SLUG} room={room} act={act} />
        </> : <Race key={`${id}:${room.match}`} initial={room} />}
        <HostBar slug={SLUG} room={room} session={session} act={act} minPlayers={MIN_PLAYERS} />
      </>}
    </main>
  </>;
}

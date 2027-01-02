"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Lobby, RulesButton, useGameRoom } from "@/components/common";
import { SoundButton } from "@/components/Sound";
import StudentBar from "@/components/StudentBar";
import { HostBar } from "@/components/HostRoom";
import RoomChat from "@/components/RoomChat";
import Game from "@/components/train/Game";
import { TempoBadge } from "@/components/Tempo";
import { TrainRules, WaitingTrain } from "@/components/train/Train";
import { CHARACTERS, frameUrl } from "@/lib/train/sprites";
import { useSession } from "@/lib/client";
import type { RoomView } from "@/lib/train/logic";
import { useLang } from "@/lib/i18n";

import LocalBoundary from "@/components/local/Boundary";
export default function GamePage() {
  return <LocalBoundary slug="train"><GameScreen /></LocalBoundary>;
}
function GameScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const { t } = useLang();
  const { room, error, act, join, forget } = useGameRoom<RoomView>("train", id);
  const notFound = (error as { status?: number } | null)?.status === 404;

  if (room && !notFound && room.phase !== "lobby") return <Game room={room} act={act} session={session} offline={!!error} />;
  return (
    <>
      <StudentBar session={session} back={{ href: "/train", label: t("← Salles", "← Rooms") }} />
      <main className="container stack" style={{ maxWidth: 1440 }}>
        {notFound && <div className="card center"><h2>{t("Cette salle n'existe plus.", "This room doesn't exist anymore.")}</h2><Link className="btn" href="/train">{t("Retour", "Back")}</Link></div>}
        {error && !notFound && <div className="error">{t("Problème de connexion", "Connection problem")} : {error.message}</div>}
        {!room && !error && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {room && (
          <>
            <div className="row between">
              <h1 style={{ margin: 0, fontSize: "clamp(2rem, 6vw, 3rem)" }}>{room.name}</h1>
              <div className="row">
                {room.level === "4e" && <span className="badge">💬 {t("Niveau 4e", "Year 8 level")}</span>}
                <SoundButton />
                <RulesButton><TrainRules /></RulesButton>
              </div>
            </div>
            <RoomChat game="train" room={room} act={act} />
            <HostBar slug="train" room={room} session={session} act={act} minPlayers={3} buttons={[{ action: "startBots", label: t("🤖 Compléter avec des robots et lancer", "🤖 Fill with robots and start"), show: room.phase === "lobby" }]} />
            <WaitingTrain players={room.players} meId={room.me?.id} />
            <TempoBadge slug="train" speed={room.speed} />
              <Lobby
                players={room.players}
                maxPlayers={room.maxPlayers}
                autoStart={room.autoStart}
                host={(room as { host?: string | null }).host}
                meId={room.me?.id ?? null}
                canJoin={!!session?.student}
                game="train"
                onJoin={join}
                onLeave={async () => { await act({ action: "leave" }); forget(); router.push("/train"); }}
                extra={<AvatarPicker room={room} act={act} />}
              />
          </>
        )}
      </main>
    </>
  );
}

/** Choix du personnage dans le salon. */
function AvatarPicker({ room, act }: { room: RoomView; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const mine = room.players.find((p) => p.id === room.me?.id)?.avatar;
  const takenBy = (id: string) => room.players.find((p) => p.avatar === id && p.id !== room.me?.id);
  return (
    <div className="stack" style={{ marginTop: 6 }}>
      <div className="small muted">{room.me ? t("Choisis ton personnage :", "Choose your character:") : t("Personnages", "Characters")}</div>
      <div className="avatar-grid">
        {CHARACTERS.map((c) => {
          const other = takenBy(c.id);
          return (
            <button
              key={c.id}
              className={`avatar-choice ${mine === c.id ? "chosen" : ""}`}
              disabled={!room.me || !!other}
              title={other ? `${c.name} — ${other.name}` : c.name}
              onClick={async () => {
                setErr(null);
                try {
                  await act({ action: "avatar", avatar: c.id });
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              {/* le bandit en pied, avec sa tenue (pas seulement le portrait) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="bandit-full" src={frameUrl(c.id, "normal", "droite", 0)} alt="" draggable={false} />
              <span>{other ? other.name.split(" ")[0] : c.name}</span>
            </button>
          );
        })}
      </div>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

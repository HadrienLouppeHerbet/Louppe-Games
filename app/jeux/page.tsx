"use client";
import GameHero from "@/components/GameHero";
import Link from "next/link";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { useSession } from "@/lib/client";
import { GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";

export default function Games() {
  const { session } = useSession();
  const { t } = useLang();
  return (
    <>
      <StudentBar session={session} />
      <main className="container village-page" style={{ maxWidth: 1240 }}>
        <section className="center" style={{ margin: "12px 0 8px" }}>
          <h1>{session?.student ? t(`Bonjour ${session.student.prenom} !`, `Hello ${session.student.prenom}!`) : t("Bienvenue !", "Welcome!")}</h1>
          <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>{t("Choisis le jeu ouvert par ton formateur.", "Pick the game your teacher opened.")}</p>
          {session?.student?.id && (
            <Link href="/profil?edit=1" className="btn secondary small" style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8 }}>
              {session.student.avatar ? <AvatarView avatar={session.student.avatar} size={30} crop="tete" /> : "🎨"}
              {session.student.avatar ? t("Modifier mon avatar", "Edit my avatar") : t("Crée ton avatar !", "Create your avatar!")}
            </Link>
          )}
        </section>
        <div className="heroes">
          {GAMES.map((g, i) => (
            <GameHero key={g.slug} game={g} index={i} />
          ))}
        </div>
      </main>
    </>
  );
}

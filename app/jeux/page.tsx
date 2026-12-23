"use client";
import GameMenu from "@/components/GameMenu";
import Link from "next/link";
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { api, useAdminAway, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import type { LeaderRow } from "@/lib/points";

export default function Games() {
  const { session } = useSession();
  useAdminAway(session);
  const { t } = useLang();
  const student = session?.student;
  const pts = useMyPoints(student?.id);
  return (
    <>
      <StudentBar session={session} />
      <main className="container village-page" style={{ maxWidth: 1240 }}>
        {/* ordinateur : en-tête */}
        <section className="center desk-only" style={{ margin: "12px 0 8px" }}>
          <h1>{student ? t(`Bonjour ${student.prenom} !`, `Hello ${student.prenom}!`) : t("Bienvenue !", "Welcome!")}</h1>
          <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>{t("Choisis ton jeu.", "Pick your game.")}</p>
          {student?.id && (
            <Link href="/profil?edit=1" className="btn secondary small" style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8 }}>
              {student.avatar ? <AvatarView avatar={student.avatar} size={30} crop="tete" /> : "🎨"}
              {student.avatar ? t("Modifier mon avatar", "Edit my avatar") : t("Crée ton avatar !", "Create your avatar!")}
            </Link>
          )}
        </section>
        {/* téléphone : en-tête réduit */}
        <section className="jx-phone">
          <header className="jx-head">
            {student?.id && (
              <Link href="/profil" className="jx-avatar" aria-label={t("Mon profil", "My profile")}>
                {student.avatar ? <AvatarView avatar={student.avatar} size="100%" crop="tete" /> : <span aria-hidden="true">🎨</span>}
              </Link>
            )}
            <h1>{student ? t(`Bonjour ${student.prenom} !`, `Hello ${student.prenom}!`) : t("Bienvenue !", "Welcome!")}</h1>
            {pts !== null && <Link href="/classement" className="jx-pts">{pts} pts</Link>}
          </header>
        </section>
        <GameMenu />
      </main>
    </>
  );
}

/** Points de l'élève inscrit (null : invité ou pas encore chargé). */
function useMyPoints(studentId: string | undefined) {
  const [pts, setPts] = useState<number | null>(null);
  useEffect(() => {
    if (!studentId) return;
    api<{ rows: LeaderRow[] }>("/api/classement").then(
      (d) => setPts(d.rows.find((r) => r.id === studentId)?.total ?? 0),
      () => {},
    );
  }, [studentId]);
  return pts;
}

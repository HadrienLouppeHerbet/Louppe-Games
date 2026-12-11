"use client";
import GameHero from "@/components/GameHero";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { api, useAdminAway, useSession } from "@/lib/client";
import { GAMES as CORE, LIVE_GAMES, SOON_GAMES } from "@/lib/games";

/** jeux de l'accueil : les jouables, puis les annoncés (« Bientôt ») */
const GAMES = [...CORE, ...LIVE_GAMES];
const HOME = [...GAMES, ...SOON_GAMES];
const isSoon = (slug: string) => SOON_GAMES.some((g) => g.slug === slug);
import { useLang } from "@/lib/i18n";
import type { LeaderRow } from "@/lib/points";

const LAST_KEY = "jeux-carrousel";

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
        {/* ordinateur : en-tête et grille des jeux */}
        <section className="center desk-only" style={{ margin: "12px 0 8px" }}>
          <h1>{student ? t(`Bonjour ${student.prenom} !`, `Hello ${student.prenom}!`) : t("Bienvenue !", "Welcome!")}</h1>
          <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>{t("Choisis le jeu ouvert par ton formateur.", "Pick the game your teacher opened.")}</p>
          {student?.id && (
            <Link href="/profil?edit=1" className="btn secondary small" style={{ marginTop: 12, display: "inline-flex", alignItems: "center", gap: 8 }}>
              {student.avatar ? <AvatarView avatar={student.avatar} size={30} crop="tete" /> : "🎨"}
              {student.avatar ? t("Modifier mon avatar", "Edit my avatar") : t("Crée ton avatar !", "Create your avatar!")}
            </Link>
          )}
        </section>
        <div className="heroes desk-only">
          {GAMES.map((g, i) => (
            <GameHero key={g.slug} game={g} index={i} />
          ))}
          {SOON_GAMES.map((g, i) => (
            <GameHero key={g.slug} game={g} index={GAMES.length + i} soon />
          ))}
        </div>

        {/* téléphone : carrousel, tout tient dans l'écran */}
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
          <p className="jx-hint">{t("Fais glisser pour choisir ton jeu.", "Swipe to pick your game.")}</p>
          <Carousel />
        </section>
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

function Carousel() {
  const { lang, t } = useLang();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // on revient sur le dernier jeu regardé
  useEffect(() => {
    let i = 0;
    try {
      i = Math.max(0, HOME.findIndex((g) => g.slug === localStorage.getItem(LAST_KEY)));
    } catch {}
    if (i > 0) goTo(i, "instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function goTo(i: number, behavior: ScrollBehavior = "smooth") {
    const el = track.current?.children[i] as HTMLElement | undefined;
    if (!el || !track.current) return;
    track.current.scrollTo({ left: el.offsetLeft - (track.current.clientWidth - el.clientWidth) / 2, behavior });
  }

  // la carte au centre est la carte active
  function onScroll() {
    const tr = track.current;
    if (!tr) return;
    const mid = tr.scrollLeft + tr.clientWidth / 2;
    let best = 0;
    let dist = Infinity;
    Array.from(tr.children).forEach((c, i) => {
      const el = c as HTMLElement;
      const d = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid);
      if (d < dist) (dist = d), (best = i);
    });
    if (best !== active) {
      setActive(best);
      try {
        localStorage.setItem(LAST_KEY, HOME[best].slug);
      } catch {}
    }
  }

  return (
    <>
      <div className="jx-track" ref={track} onScroll={onScroll}>
        {HOME.map((g, i) => {
          const txt = lang === "fr" ? g : g.en;
          const soon = isSoon(g.slug);
          return (
            <article key={g.slug} className={`jx-card ${i === active ? "active" : ""} ${soon ? "soon" : ""}`} onClick={() => i !== active && goTo(i)}>
              <div className="jx-art" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {g.image ? <img src={g.image} alt="" /> : <span>{g.emoji}</span>}
                {soon && <span className="soon-stamp">{t("Bientôt", "Soon")}</span>}
              </div>
              <h2>{txt.name}</h2>
              <span className="badge gold">{txt.subject}</span>
              <p>{txt.short}</p>
              {soon ? (
                <button type="button" className="btn jx-play" disabled>{t("Jouer", "Play")}</button>
              ) : (
                <Link href={`/${g.slug}`} className="btn jx-play" tabIndex={i === active ? 0 : -1}>{t("Jouer", "Play")}</Link>
              )}
            </article>
          );
        })}
      </div>
      <div className="jx-dots" role="tablist" aria-label={t("Jeux", "Games")}>
        {HOME.map((g, i) => (
          <button key={g.slug} role="tab" aria-selected={i === active} aria-label={lang === "fr" ? g.name : g.en.name} className={i === active ? "active" : ""} onClick={() => goTo(i)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {g.image ? <img src={g.image} alt="" /> : g.emoji}
          </button>
        ))}
      </div>
    </>
  );
}

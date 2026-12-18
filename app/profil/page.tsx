"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Piece from "@/components/chess/Piece";
import { rememberChessSet, useChessSet } from "@/components/chess/chessSet";
import { CHESS_SETS, type ChessSet } from "@/lib/chess/sets";
import { InstallButton } from "@/components/InstallApp";
import { LegalLinks } from "@/components/Legal";
import StudentBar from "@/components/StudentBar";
import { Modal } from "@/components/common";
import { allowsHat, animalOf, ANIMALS, hatOf, HATS, randomAvatar, type AvatarConfig } from "@/lib/avatar/avatar";
import { downloadAvatar } from "@/lib/avatar/render";
import { PLAYED_GAMES as GAMES } from "@/lib/games";
import type { HistoryEntry } from "@/lib/history";
import type { LeaderRow } from "@/lib/points";
import { api, useAdminAway, useSession, type Session } from "@/lib/client";
import { ALL, placeOf, studentRanking } from "@/lib/leaderView";
import { useLang } from "@/lib/i18n";

/*
 * Page profil (maquette « Créateur de perso ») :
 * - « Mon perso » : l'avatar sur son piédestal, la plaque au nom de l'élève, ses points et l'écart avec la place au-dessus ;
 * - « Mes parties » : l'historique ;
 * - l'éditeur ne s'ouvre qu'avec « Modifier mon perso » : flèches ◀ ▶ pour faire défiler les choix d'une catégorie,
 *   ronds des catégories en bas, « Voir tout » pour la grille complète.
 */

type Student = NonNullable<NonNullable<Session>["student"]>;

export default function Profil() {
  const { session } = useSession();
  useAdminAway(session);
  const { t } = useLang();
  const student = session?.student;

  if (session && student?.id) return <ProfilBody key={student.id} session={session} student={student} />;
  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container stack" style={{ maxWidth: 560 }}>
        {!session && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {session && (
          <div className="card center stack">
            <h2 style={{ margin: 0 }}>🪪 {t("Réservé aux élèves inscrits", "For registered students only")}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t("Pour créer ton avatar, déconnecte-toi puis choisis « Élève inscrit » sur la page de connexion.", "To create your avatar, log out and choose \"Registered student\" on the login page.")}
            </p>
          </div>
        )}
      </main>
    </>
  );
}

function ProfilBody({ session, student }: { session: Session; student: Student }) {
  const { t } = useLang();
  const [tab, setTab] = useState<"perso" | "parties">("perso");
  const [editing, setEditing] = useState(false);
  /** dernier avatar enregistré (null : pas encore d'avatar) */
  const [current, setCurrent] = useState<AvatarConfig | null>(student.avatar ?? null);
  const [msg, setMsg] = useState<string | null>(null);

  if (editing)
    return (
      <Editor
        initial={current}
        onCancel={() => setEditing(false)}
        onSaved={(av) => {
          setCurrent(av);
          setEditing(false);
          setTab("perso");
          setMsg(t("Avatar enregistré ! Il te suivra dans tous les jeux.", "Avatar saved! It will follow you in every game."));
        }}
      />
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <ProfilTabs tab={tab} setTab={setTab} />
      <main className="container pf-main">
        {tab === "perso" ? (
          <Showcase
            student={student}
            avatar={current}
            msg={msg}
            onEdit={() => {
              setMsg(null);
              setEditing(true);
            }}
          />
        ) : (
          <History />
        )}
      </main>
    </>
  );
}

/** Onglets du profil : en bas de l'écran sur ordinateur, en haut sur téléphone (la barre du bas y est celle du site). */
function ProfilTabs({ tab, setTab }: { tab: "perso" | "parties"; setTab: (t: "perso" | "parties") => void }) {
  const { t } = useLang();
  return (
      <nav className="pf-nav" aria-label={t("Profil", "Profile")}>
        <button className={tab === "perso" ? "active" : ""} aria-current={tab === "perso" ? "page" : undefined} onClick={() => setTab("perso")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
          {t("Mon perso", "My character")}
        </button>
        <button className={tab === "parties" ? "active" : ""} aria-current={tab === "parties" ? "page" : undefined} onClick={() => setTab("parties")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5z" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>
          {t("Mes parties", "My games")}
        </button>
      </nav>
  );
}

/** Ma place dans ma classe, calculée comme sur la page Classement (points, puis victoires) ; null tant que ça charge. */
function useMyRank(student: Student) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    api<{ rows: LeaderRow[] }>("/api/classement").then((d) => setRows(d.rows), () => setRows([]));
  }, []);
  return useMemo(() => {
    if (!rows) return null;
    const place = placeOf(studentRanking(rows.filter((r) => r.classe === student.classe), ALL), student.id);
    return { pts: place?.me.pts ?? 0, rank: place?.me.rank ?? null, toNext: place?.toNext ?? null, progress: place?.progress ?? 0 };
  }, [rows, student]);
}

function Showcase({ student, avatar, msg, onEdit }: { student: Student; avatar: AvatarConfig | null; msg: string | null; onEdit: () => void }) {
  const { t, lang } = useLang();
  const r = useMyRank(student);
  const [err, setErr] = useState<string | null>(null);
  const ordinal = (n: number) => (lang === "fr" ? (n === 1 ? "1re" : `${n}e`) : `#${n}`);

  return (
    <div className="pf-show">
      <div className="pf-stage">
        <div className="pf-pedestal" aria-hidden="true" />
        {avatar ? (
          <div className="pf-figure"><AvatarView avatar={avatar} size="100%" /></div>
        ) : (
          <div className="pf-figure pf-empty">?</div>
        )}
      </div>
      <div className="pf-plate"><h1>{student.name}</h1></div>
      <div className="pf-sub">
        {student.classe}
        {r?.rank && <> · {t(`${ordinal(r.rank)} de la classe`, `${ordinal(r.rank)} in class`)}</>}
      </div>

      {r && (
        <div className="pf-points">
          <div className="row between">
            <b className="gold">{r.pts} pts</b>
            <span className="small muted">
              {r.rank === null
                ? t("Joue une partie à plusieurs pour gagner tes premiers points", "Play a multiplayer game to earn your first points")
                : r.toNext === null
                  ? t("Tu es en tête de ta classe !", "You lead your class!")
                  : t(`encore ${r.toNext.pts} pts pour la ${ordinal(r.toNext.rank)} place`, `${r.toNext.pts} pts to reach ${ordinal(r.toNext.rank)}`)}
            </span>
          </div>
          <div className="pf-bar"><div style={{ width: `${r.rank === null ? 0 : Math.max(4, Math.round(r.progress * 100))}%` }} /></div>
        </div>
      )}

      <div className="pf-actions">
        <button className="btn" onClick={onEdit}>{avatar ? `✏️ ${t("Modifier mon perso", "Edit my character")}` : `🎨 ${t("Créer mon perso", "Create my character")}`}</button>
        {avatar && (
          <button
            className="btn secondary pf-icon"
            aria-label={t("Télécharger en PNG", "Download as PNG")}
            title={t("Télécharger en PNG", "Download as PNG")}
            onClick={() => downloadAvatar(avatar).catch((e: Error) => setErr(e.message))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" /></svg>
          </button>
        )}
      </div>
      {msg && <div className="notice small">{msg}</div>}
      {err && <div className="error">{err}</div>}

      <ChessSetCard />
      <InstallButton />
      <PasswordCard />
      <p className="small muted center" style={{ margin: 0 }}>
        {t("Pour consulter, corriger ou supprimer tes données, demande à ton formateur.", "To see, correct or delete your data, ask your teacher.")}
      </p>
      <LegalLinks />
    </div>
  );
}

type Cat = "animal" | "hat";

function Editor({ initial, onCancel, onSaved }: { initial: AvatarConfig | null; onCancel: () => void; onSaved: (av: AvatarConfig) => void }) {
  const { t, lang } = useLang();
  // premier avatar : on part d'un animal au hasard plutôt que toujours le même
  const [av, setAv] = useState<AvatarConfig>(() => initial ?? randomAvatar());
  const [cat, setCat] = useState<Cat>("animal");
  const [grid, setGrid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = !initial || initial.animal !== av.animal || initial.hat !== av.hat;
  const name = (x: { fr: string; en: string }) => (lang === "en" ? x.en : x.fr);

  // prévient avant de quitter sans enregistrer
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const options = cat === "animal" ? ANIMALS.map((a) => a.id) : [null, ...HATS.map((h) => h.id)];
  const index = Math.max(0, options.indexOf(cat === "animal" ? av.animal : av.hat));
  const curName = cat === "animal" ? name(animalOf(av.animal) ?? ANIMALS[0]) : av.hat ? name(hatOf(av.hat)!) : t("Aucun", "None");

  // animal sans accessoire possible (bouledogue barbare) : l'onglet Accessoire est désactivé
  const hatsOff = !allowsHat(av.animal);
  useEffect(() => {
    if (hatsOff && cat === "hat") setCat("animal");
  }, [hatsOff, cat]);
  function pick(id: string | null) {
    setAv((a) => {
      if (cat !== "animal") return { ...a, hat: id };
      const animal = id ?? a.animal;
      return { animal, hat: allowsHat(animal) ? a.hat : null };
    });
    setMsg(null);
  }
  /** ◀ ▶ : choix précédent / suivant dans la catégorie */
  const step = (dir: 1 | -1) => pick(options[(index + dir + options.length) % options.length]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/profil", { body: { action: "avatar", avatar: av } });
      onSaved(av);
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="pf-edit">
      <header className="pf-edit-top">
        <button className="btn ghost small" onClick={onCancel} disabled={busy}>{t("Annuler", "Cancel")}</button>
        <button className="btn ghost pf-round" onClick={() => { setAv(randomAvatar()); setMsg(null); }} aria-label={t("Aléatoire", "Random")} title={t("Aléatoire", "Random")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="15" r="1" /><circle cx="15" cy="9" r="1" /><circle cx="9" cy="15" r="1" /></svg>
        </button>
      </header>

      <div className="pf-edit-title">
        <button className="pf-title-btn" onClick={() => setGrid(true)} title={t("Voir tous les choix", "See all choices")}>
          {cat === "animal" ? t("Animal", "Animal") : t("Accessoire", "Headwear")} <span aria-hidden="true">▾</span>
        </button>
        <div className="small muted">{curName} · {index + 1} / {options.length}</div>
      </div>

      <div className="pf-stage pf-stage-edit">
        <div className="pf-pedestal" aria-hidden="true" />
        <div className="pf-figure"><AvatarView avatar={av} size="100%" /></div>
        <button className="pf-arrow left" onClick={() => step(-1)} aria-label={t("Choix précédent", "Previous choice")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button className="pf-arrow right" onClick={() => step(1)} aria-label={t("Choix suivant", "Next choice")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      <div className="pf-progress" aria-hidden="true"><div style={{ width: `${((index + 1) / options.length) * 100}%` }} /></div>

      <nav className="pf-cats pf-cats-2" aria-label={t("Catégories", "Categories")}>
        <button className={`pf-cat ${cat === "animal" ? "active" : ""}`} aria-pressed={cat === "animal"} onClick={() => setCat("animal")}>
          <span className="pf-cat-thumb"><AvatarView avatar={{ animal: av.animal, hat: null }} size="100%" crop="tete" /></span>
          {t("Animal", "Animal")}
        </button>
        <button className={`pf-cat ${cat === "hat" ? "active" : ""}`} aria-pressed={cat === "hat"} onClick={() => setCat("hat")} disabled={hatsOff} title={hatsOff ? t("Pas d'accessoire pour cet animal", "No headwear for this animal") : undefined}>
          <span className="pf-cat-thumb">{av.hat ? <AvatarView avatar={av} size="100%" crop="tete" /> : <span aria-hidden="true">{hatsOff ? "🚫" : "+"}</span>}</span>
          {hatsOff ? t("Pas d'accessoire", "No headwear") : t("Accessoire", "Headwear")}
        </button>
      </nav>

      <footer className="pf-edit-foot">
        <div className="small muted" style={{ flex: 1, lineHeight: 1.3 }}>{dirty ? t("Pense à enregistrer.", "Don't forget to save.") : t("Aucun changement.", "No changes.")}</div>
        <button className="btn" disabled={busy || !dirty} onClick={save}>{busy ? "…" : `💾 ${t("Enregistrer", "Save")}`}</button>
      </footer>
      {msg && <div className="error pf-note">{msg}</div>}

      {grid && (
        <Modal title={cat === "animal" ? t("Choisis ton animal", "Pick your animal") : t("Choisis ton accessoire", "Pick your headwear")} onClose={() => setGrid(false)}>
          <div className="part-grid">
            {options.map((id) => {
              const preview: AvatarConfig = cat === "animal" ? { animal: id!, hat: av.hat } : { animal: av.animal, hat: id };
              const active = cat === "animal" ? av.animal === id : av.hat === id;
              const label = cat === "animal" ? name(animalOf(id!)!) : id ? name(hatOf(id)!) : t("Aucun", "None");
              return (
                <button key={id ?? "none"} className={`part ${active ? "active" : ""}`} title={label} aria-label={label} onClick={() => { pick(id); setGrid(false); }}>
                  <AvatarView avatar={preview} size="100%" crop="tete" />
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </div>
  );
}

/** `opponent` : adversaire d'une partie d'échecs à revoir (null : un invité) */
type Played = HistoryEntry & { opponent?: string | null };

function History() {
  const { t, lang } = useLang();
  const [data, setData] = useState<{ history: Played[] } | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    api<{ history: Played[] }>("/api/profil").then(setData, setError);
  }, []);
  // un onglet par jeu déjà joué (dans l'ordre du site), plus « Tous »
  const [tab, setTab] = useState<string>(ALL);
  const all = data?.history ?? [];
  const played = [...new Set([...GAMES.map((g) => g.slug), ...all.map((h) => h.game)])]
    .map((slug) => ({ slug, n: all.filter((h) => h.game === slug).length }))
    .filter((g) => g.n > 0);
  const list = tab === ALL ? all : all.filter((h) => h.game === tab);
  const wins = list.filter((h) => h.result === "win").length;
  const gameName = (slug: string) => {
    const g = GAMES.find((x) => x.slug === slug);
    return g ? (lang === "en" ? g.en.name : g.name) : slug;
  };
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>📜 {t("Mes parties", "My games")}</h2>
        {list.length > 0 && (
          <span className="badge gold">
            {t(`${list.length} partie${list.length > 1 ? "s" : ""} · ${wins} victoire${wins > 1 ? "s" : ""}`, `${list.length} game${list.length > 1 ? "s" : ""} · ${wins} win${wins > 1 ? "s" : ""}`)}
          </span>
        )}
      </div>
      {played.length > 0 && (
        <div className="pf-games" role="tablist" aria-label={t("Historique par jeu", "History by game")}>
          {[{ slug: ALL, n: all.length }, ...played].map((g) => (
            <button key={g.slug} role="tab" aria-selected={tab === g.slug} className={tab === g.slug ? "active" : ""} onClick={() => setTab(g.slug)}>
              {g.slug === ALL ? t("Tous", "All") : <>{GAMES.find((x) => x.slug === g.slug)?.emoji} {gameName(g.slug)}</>} <small>{g.n}</small>
            </button>
          ))}
        </div>
      )}
      {error && <div className="error">{error.message}</div>}
      {!data && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {data && list.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("Aucune partie terminée pour l'instant. À toi de jouer !", "No finished game yet. Go play!")}</p>}
      {list.map((h, i) => (
        <div key={i} className="row between history-row">
          <span>
            <b>{gameName(h.game)}</b>{" "}
            {h.replay && <>{t("contre", "vs")} <b>{h.opponent ?? t("un invité", "a guest")}</b>{" "}</>}
            <span className="muted small">
              · {h.room} · {new Date(h.at).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
          </span>
          <span className="row" style={{ gap: 8 }}>
            {h.detail && <span className="small muted">{lang === "en" ? (h.detailEn ?? h.detail) : h.detail}</span>}
            {h.guests && <span className="small muted">{t("hors classement (invité)", "unranked (guest)")}</span>}
            {typeof h.points === "number" && !h.guests && <span className="small gold"><b>{h.points < 0 ? "−" + -h.points : "+" + h.points} pts</b></span>}
            <span className={`badge ${h.result === "win" ? "gold" : ""}`}>
              {h.result === "win" ? `🏆 ${t("Gagné", "Won")}` : h.result === "draw" ? `🤝 ${t("Égalité", "Draw")}` : t("Perdu", "Lost")}
            </span>
            {h.replay && <Link className="btn small" href={`/chess/parties/${h.replay}`}>▶ {t("Revoir", "Watch")}</Link>}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Thème des pièces d'échecs : enregistré tout de suite sur le compte, utilisé dans toutes les parties d'échecs. */
function ChessSetCard() {
  const { t, lang } = useLang();
  const set = useChessSet();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function choose(next: ChessSet) {
    if (busy || next === set) return;
    const before = set;
    rememberChessSet(next);
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/profil", { body: { action: "chessSet", set: next } });
      setMsg({ ok: true, text: t("Pièces enregistrées : tu les verras dans tes parties d'échecs.", "Pieces saved: you'll see them in your chess games.") });
    } catch (e) {
      rememberChessSet(before);
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card pf-chess">
      <h3>♟️ {t("Mes pièces d'échecs", "My chess pieces")}</h3>
      <div className="pf-chess-sets">
        {CHESS_SETS.map((s) => (
          <button key={s.id} type="button" className={`pf-chess-set ${set === s.id ? "active" : ""}`} aria-pressed={set === s.id} disabled={busy} onClick={() => choose(s.id)}>
            <span className="pf-chess-pieces" aria-hidden="true">
              <Piece type="k" color="w" set={s.id} />
              <Piece type="q" color="b" set={s.id} />
            </span>
            {lang === "en" ? s.en : s.fr}
          </button>
        ))}
      </div>
      {msg && <div className={msg.ok ? "notice small" : "error"}>{msg.text}</div>}
    </div>
  );
}

function PasswordCard() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [oldPw, setOld] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw !== pw2) return setMsg({ ok: false, text: t("Les deux mots de passe ne sont pas identiques.", "The two passwords don't match.") });
    setBusy(true);
    try {
      await api("/api/profil", { body: { action: "password", old: oldPw, new: pw } });
      setMsg({ ok: true, text: t("Mot de passe changé.", "Password changed.") });
      setOld("");
      setPw("");
      setPw2("");
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <div className="center">
        <button className="btn ghost small" onClick={() => setOpen(true)}>🔑 {t("Changer mon mot de passe", "Change my password")}</button>
      </div>
    );
  return (
    <form className="card narrow-card" onSubmit={submit}>
      <h3 style={{ marginTop: 0 }}>🔑 {t("Changer mon mot de passe", "Change my password")}</h3>
      <div className="field">
        <label htmlFor="old">{t("Mot de passe actuel", "Current password")}</label>
        <input id="old" type="password" value={oldPw} autoComplete="current-password" onChange={(e) => setOld(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="new1">{t("Nouveau mot de passe", "New password")}</label>
        <input id="new1" type="password" value={pw} autoComplete="new-password" onChange={(e) => setPw(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="new2">{t("Recopie le nouveau mot de passe", "Type the new password again")}</label>
        <input id="new2" type="password" value={pw2} autoComplete="new-password" onChange={(e) => setPw2(e.target.value)} />
      </div>
      {msg && <div className={msg.ok ? "notice small" : "error"} style={{ marginTop: 12 }}>{msg.text}</div>}
      <button className="btn" style={{ marginTop: 14 }} disabled={busy || !oldPw || !pw || !pw2}>{t("Changer", "Change")}</button>
    </form>
  );
}

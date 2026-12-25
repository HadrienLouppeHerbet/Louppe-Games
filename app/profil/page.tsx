"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import Piece from "@/components/chess/Piece";
import { rememberChessSet, useChessSet } from "@/components/chess/chessSet";
import { CHESS_SETS, type ChessSet } from "@/lib/chess/sets";
import { InstallButton } from "@/components/InstallApp";
import { LegalLinks } from "@/components/Legal";
import { Cover, Deco, Icon, LibHead, Shelves } from "@/components/Library";
import StudentBar from "@/components/StudentBar";
import { rememberTheme, useTheme } from "@/components/theme";
import { ordinal, useMyRank } from "@/components/useMyRank";
import { Modal } from "@/components/common";
import { allowsHat, animalOf, ANIMALS, avatarLabel, hatOf, HATS, randomAvatar, type AvatarConfig } from "@/lib/avatar/avatar";
import { downloadAvatar } from "@/lib/avatar/render";
import { PLAYED_GAMES as GAMES } from "@/lib/games";
import type { HistoryEntry } from "@/lib/history";
import { api, useAdminAway, useSession, type Session } from "@/lib/client";
import { ALL } from "@/lib/leaderView";
import { LangSwitch, useLang } from "@/lib/i18n";
import { THEMES, type ThemeId } from "@/lib/themes";

/*
 * Page profil, tout sur un écran (app/library.css) :
 * - élève inscrit : son perso, ses points, ses dernières parties, puis ses réglages (thème du site, pièces d'échecs, langue, mot de passe) ;
 * - invité : un perso tiré au hasard à la connexion, le thème, les pièces d'échecs et la langue ;
 * - l'éditeur de perso ne s'ouvre qu'avec « Modifier mon perso » : flèches ◀ ▶ pour faire défiler les choix d'une catégorie,
 *   ronds des catégories en bas, « Voir tout » pour la grille complète.
 */

type Student = NonNullable<NonNullable<Session>["student"]>;

export default function Profil() {
  const { session } = useSession();
  useAdminAway(session);
  const student = session?.student;
  useEffect(() => {
    if (session && !session.student && !session.admin) window.location.replace("/");
  }, [session]);
  if (session && student) return <ProfilBody key={student.id ?? "invite"} session={session} student={student} />;
  return (
    <>
      <StudentBar session={session} />
      <main className="lib" />
    </>
  );
}

function ProfilBody({ session, student }: { session: Session; student: Student }) {
  const { t, lang } = useLang();
  const [editing, setEditing] = useState(false);
  /** dernier avatar enregistré (null : pas encore d'avatar) */
  const [avatar, setAvatar] = useState<AvatarConfig | null>(student.avatar ?? null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const r = useMyRank(student);
  const member = !!student.id;
  // un message reste quelques secondes
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 5000);
    return () => clearTimeout(id);
  }, [msg]);

  if (editing)
    return (
      <Editor
        initial={avatar}
        onCancel={() => setEditing(false)}
        onSaved={(av) => {
          setAvatar(av);
          setEditing(false);
          setMsg({ ok: true, text: t("Avatar enregistré ! Il te suivra dans tous les jeux.", "Avatar saved! It will follow you in every game.") });
        }}
      />
    );

  return (
    <>
      <StudentBar session={session} />
      <main className={`lib lib-me ${member ? "" : "is-guest"}`}>
        <Shelves />
        <LibHead title={student.name}>{r && <span className="head-pts">{r.pts} pts</span>}</LibHead>
        <section className="pan me-card">
          <div className="me-name"><h2>{student.name}</h2><p>{member ? student.classe : t("Invité", "Guest")}</p></div>
          <div className="me-figure">{avatar ? <AvatarView avatar={avatar} size="100%" /> : <span className="hero-new">?</span>}</div>
          <div className="me-act">
            {member ? (
              <>
                <p className="me-rank">{student.classe}{r?.rank ? `, ${ordinal(r.rank, lang)}` : ""}</p>
                <button className="btn" onClick={() => { setMsg(null); setEditing(true); }}>{avatar ? t("Modifier mon perso", "Edit my character") : t("Créer mon perso", "Create my character")}</button>
                {avatar && <button className="btn ghost small me-save" onClick={() => downloadAvatar(avatar).catch((e: Error) => setMsg({ ok: false, text: e.message }))}><Icon n="bas" />{t("Télécharger l'image", "Download the picture")}</button>}
              </>
            ) : (
              <p>{avatar && avatarLabel(avatar, lang)}</p>
            )}
          </div>
        </section>

        {member ? <Points r={r} /> : null}
        {member ? <LastGames /> : (
          <section className="sheet me-games me-guest">
            <h2>{t("Tu joues en invité", "You're playing as a guest")}</h2>
            <p>{t("Ton perso a été tiré au hasard : il te suit dans tous les jeux jusqu'à ta déconnexion.", "Your character was picked at random: it follows you in every game until you log out.")}</p>
            <p>{t("Avec un compte membre MFR, tu crées ton perso, tu gagnes des points, tu entres au classement et tu gardes tes parties.", "With an MFR member account, you create your character, earn points, join the ranking and keep your games.")}</p>
          </section>
        )}

        <div className="me-side">
          <ThemeCard chosen={student.theme} say={setMsg} />
          <ChessSetCard say={setMsg} />
          <div className="me-tools">
            <div className="drawer me-lang"><span>{t("Langue", "Language")}</span><LangSwitch /></div>
            {member && <PasswordButton say={setMsg} />}
            <InstallButton />
            <DataButton member={member} />
          </div>
        </div>
        {msg && <div className={`me-msg ${msg.ok ? "" : "bad"}`} role="status">{msg.text}</div>}
        <Deco />
      </main>
    </>
  );
}

type Say = (m: { ok: boolean; text: string } | null) => void;

function Points({ r }: { r: ReturnType<typeof useMyRank> }) {
  const { t, lang } = useLang();
  const on = r && r.rank !== null ? Math.max(1, Math.round(r.progress * 12)) : 0;
  return (
    <section className="plate me-points">
      <h2>{r ? `${r.pts} pts` : "…"}</h2>
      <p>
        {!r ? "" : r.rank === null
          ? t("Joue une partie à plusieurs pour gagner tes premiers points.", "Play a multiplayer game to earn your first points.")
          : r.toNext === null
            ? t("Tu es en tête de ta classe !", "You lead your class!")
            : t(`${ordinal(r.rank, "fr")} de la classe, encore ${r.toNext.pts} pts pour la ${ordinal(r.toNext.rank, "fr")} place`, `${ordinal(r.rank, "en")} in class, ${r.toNext.pts} pts to reach ${ordinal(r.toNext.rank, "en")}`)}
      </p>
      <div className="steps" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}</div>
    </section>
  );
}

/** Thème du site : appliqué et enregistré tout de suite. `chosen` : le choix enregistré (aucun : thème par défaut). */
function ThemeCard({ chosen, say }: { chosen?: ThemeId; say: Say }) {
  const { t, lang } = useLang();
  const theme = useTheme();
  const [saved, setSaved] = useState(chosen);
  const [busy, setBusy] = useState(false);
  async function choose(next: ThemeId) {
    if (busy || next === saved) return;
    const before = theme;
    rememberTheme(next);
    setBusy(true);
    say(null);
    try {
      await api("/api/profil", { body: { action: "theme", theme: next } });
      setSaved(next);
    } catch (e) {
      rememberTheme(before);
      say({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="plate me-themes">
      <h2>{t("Mon thème", "My theme")}</h2>
      <div className="picks" role="radiogroup" aria-label={t("Thème du site", "Site theme")}>
        {THEMES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={theme === x.id} disabled={busy} onClick={() => choose(x.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/themes/${x.id}/apercu.webp`} alt="" />
            <span>{x[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Thème des pièces d'échecs : enregistré tout de suite, utilisé dans toutes les parties d'échecs. */
function ChessSetCard({ say }: { say: Say }) {
  const { t, lang } = useLang();
  const set = useChessSet();
  const [busy, setBusy] = useState(false);
  async function choose(next: ChessSet) {
    if (busy || next === set) return;
    const before = set;
    rememberChessSet(next);
    setBusy(true);
    say(null);
    try {
      await api("/api/profil", { body: { action: "chessSet", set: next } });
    } catch (e) {
      rememberChessSet(before);
      say({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="plate me-chess">
      <h2>{t("Mes pièces d'échecs", "My chess pieces")}</h2>
      <div className="picks" role="radiogroup" aria-label={t("Pièces d'échecs", "Chess pieces")}>
        {CHESS_SETS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={set === s.id} disabled={busy} onClick={() => choose(s.id)}>
            <Piece type="k" color="w" set={s.id} />
            <span>{s[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Ses données personnelles : à qui demander, et les pages légales. */
function DataButton({ member }: { member: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="drawer" onClick={() => setOpen(true)}><Icon n="donnees" /><span>{t("Mes données", "My data")}</span></button>
      {open && (
        <Modal title={t("Mes données", "My data")} onClose={() => setOpen(false)}>
          <p style={{ margin: 0 }}>
            {member
              ? t("Pour consulter, corriger ou supprimer tes données, demande à ton formateur.", "To see, correct or delete your data, ask your teacher.")
              : t("En invité, ton nom, ton perso et tes choix restent dans ce navigateur, 12 heures au plus.", "As a guest, your name, character and choices stay in this browser, for 12 hours at most.")}
          </p>
          <LegalLinks />
        </Modal>
      )}
    </>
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

/** « Mes parties » : les dernières, puis « Toutes mes parties » ouvre l'historique complet. */
function LastGames() {
  const { t, lang } = useLang();
  const [data, setData] = useState<{ history: Played[] } | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    api<{ history: Played[] }>("/api/profil").then(setData, setError);
  }, []);
  const last = data?.history.slice(0, 5) ?? [];
  return (
    <section className="sheet me-games">
      <h2>{t("Mes parties", "My games")}</h2>
      {error && <p>{error.message}</p>}
      {!data && !error && <p className="pulse">{t("Chargement…", "Loading…")}</p>}
      {data && !last.length && <p>{t("Aucune partie terminée pour l'instant. À toi de jouer !", "No finished game yet. Go play!")}</p>}
      <ul>
        {last.map((h, i) => {
          const g = GAMES.find((x) => x.slug === h.game);
          return (
            <li key={i}>
              {g && <Cover game={g} />}
              <span><b>{g ? (lang === "en" ? g.en.name : g.name) : h.game}</b><small>{h.result === "win" ? t("Gagné", "Won") : h.result === "draw" ? t("Égalité", "Draw") : t("Perdu", "Lost")}</small></span>
              {typeof h.points === "number" && !h.guests && <strong>{h.points < 0 ? "−" + -h.points : "+" + h.points} pts</strong>}
            </li>
          );
        })}
      </ul>
      {!!last.length && <button type="button" className="btn ghost small me-all" onClick={() => setAll(true)}>{t("Toutes mes parties", "All my games")}</button>}
      {all && data && <Modal title={t("Mes parties", "My games")} onClose={() => setAll(false)}><History data={data} /></Modal>}
    </section>
  );
}

function History({ data }: { data: { history: Played[] } }) {
  const { t, lang } = useLang();
  // un onglet par jeu déjà joué (dans l'ordre du site), plus « Tous »
  const [tab, setTab] = useState<string>(ALL);
  const all = data.history;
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
    <div className="stack">
      <div className="row between">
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

function PasswordButton({ say }: { say: Say }) {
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
      say({ ok: true, text: t("Mot de passe changé.", "Password changed.") });
      setOpen(false);
      setOld("");
      setPw("");
      setPw2("");
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const button = <button type="button" className="drawer" onClick={() => setOpen(true)}><Icon n="cle" /><span>{t("Mot de passe", "Password")}</span></button>;
  if (!open) return button;
  return (
    <>{button}
    <Modal title={t("Changer mon mot de passe", "Change my password")} onClose={() => setOpen(false)}>
    <form onSubmit={submit}>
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
    </Modal></>
  );
}

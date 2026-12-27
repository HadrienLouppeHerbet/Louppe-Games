"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { api, saveCreds, useSession, type Session } from "@/lib/client";
import { withoutSurname } from "@/lib/firstName";
import { PLAYED_GAMES } from "@/lib/games";
import { parseInvite, type Invite } from "@/lib/invite";
import { LegalLinks } from "@/components/Legal";
import { LangSwitch, useLang } from "@/lib/i18n";

export default function Page() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, reload } = useSession();
  // arrivé par le QR code d'une salle : on y entre dès que le nom est donné
  const invite = parseInvite(params.get("rejoindre"));
  const { t } = useLang();
  const [tab, setTab] = useState<"eleve" | "formateur">(params.get("formateur") ? "formateur" : "eleve");

  // Déjà connecté : on va directement au bon endroit.
  useEffect(() => {
    if (!session) return;
    if (tab === "eleve" && session.student && !invite) router.replace("/jeux");
    // compte admin connecté : il reste dans l'espace formateur (pour jouer, il se déconnecte d'abord)
    if (session.admin) router.replace("/admin");
  }, [session, tab, router, !invite]);

  return (
    <main className="login">
      <header className="login-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone.png" alt="" />
        <div className="sign"><h1>Louppe Games</h1></div>
        <p className="plate">{t("Les jeux de la classe", "Class games")}</p>
        {/* pas encore de profil à ouvrir ici : la langue se choisit aussi sur cette page */}
        <LangSwitch />
      </header>

      {invite ? <div className="pan"><InviteArea invite={invite} session={session} reload={reload} /></div> : <div className="pan">
        <div className="tabs">
          <button className={tab === "eleve" ? "active" : ""} onClick={() => setTab("eleve")}>🎒 {t("Utilisateur", "User")}</button>
          <button className={tab === "formateur" ? "active" : ""} onClick={() => setTab("formateur")}>🎓 {t("Admin", "Admin")}</button>
        </div>
        {tab === "eleve" ? <StudentArea /> : <TeacherLogin totp={!!session?.totp} configured={session?.configured ?? true} />}
      </div>}

      {session?.memoryStore && !session.production && (
        <p className="notice small" style={{ marginTop: 16 }}>{t("Mode local : mot de passe formateur par défaut « admin ».", "Local mode: default teacher password is \"admin\".")}</p>
      )}
      <LegalLinks className="legal-footer plate" />
    </main>
  );
}

/** Salle d'un QR code : son nom, puis prénom et nom (ou le compte MFR), et on entre dans la salle. */
function InviteArea({ invite, session, reload }: { invite: Invite; session: Session | null; reload: () => Promise<Session | null> }) {
  const { t, lang } = useLang();
  const { slug, id, live } = invite;
  const game = PLAYED_GAMES.find((g) => g.slug === slug)!;
  const [room, setRoom] = useState<{ name: string; phase: string } | null>(null);
  const [gone, setGone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // jeux en direct : la salle est sur l'autre serveur, la page du jeu dira si elle est fermée
    if (live) return;
    api<{ room: { name: string; phase: string } }>(`/api/${slug}/rooms/${id}`).then((d) => setRoom(d.room)).catch((e) => setGone((e as { status?: number }).status === 404));
  }, [slug, id, live]);

  async function enter() {
    setErr(null);
    setBusy(true);
    try {
      if (!live) {
        const c = await api<{ pid: string; token: string }>(`/api/${slug}/rooms/${id}/action`, { body: { action: "join" } });
        saveCreds(slug, id, { pid: c.pid, token: c.token });
      }
      window.location.href = live ?? `/${slug}/${id}`;
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
      // le nom est enregistré même si la salle est pleine : on propose de réessayer ou de changer de nom
      await reload();
    }
  }
  async function change() {
    setErr(null);
    setBusy(true);
    try {
      await api("/api/session/eleve", { method: "DELETE" });
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  const me = session?.student;
  return (
    <div className="stack" style={{ display: "grid", gap: 14 }}>
      <div className="center">
        <h2 style={{ margin: 0 }}>{lang === "fr" ? game.name : game.en.name}</h2>
        {room && <p style={{ margin: "4px 0 0" }}>{withoutSurname(room.name)}</p>}
      </div>
      {gone ? (
        <>
          <div className="error">{t("Cette salle est fermée. Demande un nouveau QR code.", "This room is closed. Ask for a new QR code.")}</div>
          <Link className="btn block" href="/">{t("Aller à l'accueil", "Go to the home page")}</Link>
        </>
      ) : !session ? (
        <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>
      ) : me ? (
        <>
          <p className="center" style={{ margin: 0 }}>{t("Tu es connecté :", "You are logged in as")} <b>{me.name}</b></p>
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn block" disabled={busy} onClick={enter}>{busy ? t("Connexion…", "Logging in…") : t("Rejoindre la salle", "Join the room")}</button>
          <button className="btn ghost small block" disabled={busy} onClick={change}>{t("Ce n'est pas moi", "That's not me")}</button>
          {err && <Link className="btn ghost small block" href={`/${slug}`}>{t("Voir les autres salles", "See the other rooms")}</Link>}
        </>
      ) : (
        <StudentArea onIn={enter} />
      )}
    </div>
  );
}

/** `onIn` : une fois connecté, entrer dans la salle du QR code (sinon : la liste des jeux). */
function StudentArea({ onIn }: { onIn?: () => Promise<void> }) {
  const { t } = useLang();
  const [mode, setMode] = useState<"invite" | "inscrit">("invite");
  const invited = !!onIn;
  useEffect(() => {
    if (invited) return;
    try {
      if (localStorage.getItem("lg:mode-eleve") === "inscrit") setMode("inscrit");
    } catch {}
  }, [invited]);
  const choose = (m: "invite" | "inscrit") => {
    setMode(m);
    if (invited) return;
    try {
      localStorage.setItem("lg:mode-eleve", m);
    } catch {}
  };
  return (
    <>
      <div className="seg" role="tablist">
        <button type="button" className={mode === "invite" ? "active" : ""} onClick={() => choose("invite")}>👋 {t("Invité", "Guest")}</button>
        <button type="button" className={mode === "inscrit" ? "active" : ""} onClick={() => choose("inscrit")}>🏫 {t("Membre MFR", "MFR member")}</button>
      </div>
      {mode === "invite" ? <StudentLogin onIn={onIn} /> : <RegisteredLogin onIn={onIn} />}
    </>
  );
}

type SchoolList = { classes: { id: string; name: string; students: { id: string; name: string }[] }[] };

function RegisteredLogin({ onIn }: { onIn?: () => Promise<void> }) {
  const { t } = useLang();
  const [school, setSchool] = useState<SchoolList | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<SchoolList>("/api/school")
      .then((s) => {
        setSchool(s);
        let last: { classId?: string; studentId?: string } = {};
        try {
          last = JSON.parse(localStorage.getItem("lg:inscrit") ?? "{}");
        } catch {}
        const c = s.classes.find((x) => x.id === last.classId);
        if (c) {
          setClassId(c.id);
          if (c.students.some((x) => x.id === last.studentId)) setStudentId(last.studentId!);
        }
      })
      .catch((e) => setLoadErr((e as Error).message));
  }, []);

  const classe = school?.classes.find((c) => c.id === classId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (creating && password !== password2) return setErr(t("Les deux mots de passe ne sont pas identiques.", "The two passwords don't match."));
    setBusy(true);
    try {
      await api(
        "/api/session/inscrit",
        { body: creating ? { action: "register", prenom, nom, classId, password } : { action: "login", studentId, password } },
      );
      try {
        localStorage.setItem("lg:inscrit", JSON.stringify({ classId, studentId }));
      } catch {}
      if (onIn) await onIn();
      else window.location.href = creating ? "/profil" : "/jeux";
    } catch (e) {
      setErr((e as Error).message);
      setPassword("");
      setBusy(false);
    }
  }

  if (loadErr) return <div className="error">{loadErr}</div>;
  if (!school) return <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>;
  if (school.classes.length === 0)
    return <p className="muted center">{t("Aucune classe n'a encore été créée. Demande à ton formateur, ou connecte-toi en invité.", "No class has been created yet. Ask your teacher, or log in as a guest.")}</p>;

  return (
    <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="classe">{t("Ta classe", "Your class")}</label>
        <select id="classe" value={classId} onChange={(e) => { setClassId(e.target.value); setStudentId(""); }}>
          <option value="">{t("— Choisis ta classe —", "— Pick your class —")}</option>
          {school.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {creating ? (
        <>
          <div className="field">
            <label htmlFor="rprenom">{t("Prénom", "First name")}</label>
            <input id="rprenom" value={prenom} maxLength={25} autoComplete="given-name" onChange={(e) => setPrenom(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rnom">{t("Nom", "Last name")}</label>
            <input id="rnom" value={nom} maxLength={25} autoComplete="family-name" onChange={(e) => setNom(e.target.value)} />
          </div>
        </>
      ) : (
        classe && (
          <div className="field">
            <label htmlFor="eleve">{t("Ton nom", "Your name")}</label>
            <select id="eleve" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              <option value="">{classe.students.length ? t("— Choisis ton nom —", "— Pick your name —") : t("Personne n'est encore inscrit dans cette classe", "Nobody is registered in this class yet")}</option>
              {classe.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )
      )}
      <div className="field">
        <label htmlFor="rpw">{creating ? t("Choisis un mot de passe (4 caractères minimum)", "Choose a password (at least 4 characters)") : t("Mot de passe", "Password")}</label>
        <input id="rpw" type="password" value={password} autoComplete={creating ? "new-password" : "current-password"} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {creating && (
        <div className="field">
          <label htmlFor="rpw2">{t("Recopie le mot de passe", "Type the password again")}</label>
          <input id="rpw2" type="password" value={password2} autoComplete="new-password" onChange={(e) => setPassword2(e.target.value)} />
        </div>
      )}
      {err && <div className="error" style={{ marginTop: 14 }}>{err}</div>}
      <button
        className="btn block"
        style={{ marginTop: 18 }}
        disabled={busy || !classId || !password || (creating ? prenom.trim().length < 2 || !nom.trim() || !password2 : !studentId)}
      >
        {busy ? t("Connexion…", "Logging in…") : creating ? t("Créer mon compte", "Create my account") : t("Entrer", "Enter")}
      </button>
      <button type="button" className="btn ghost small block" style={{ marginTop: 10 }} onClick={() => { setCreating(!creating); setErr(null); setPassword(""); setPassword2(""); }}>
        {creating ? t("J'ai déjà un compte", "I already have an account") : t("✨ Nouveau ? Créer mon compte", "✨ New? Create my account")}
      </button>
      {creating && (
        <p className="small muted center" style={{ margin: "10px 0 0" }}>
          {t("Ton compte garde ton nom, ta classe, ton avatar et tes résultats.", "Your account keeps your name, class, avatar and results.")}{" "}
          <a href="/confidentialite" style={{ color: "inherit" }}>{t("En savoir plus", "Learn more")}</a>
        </p>
      )}
      {!creating && <p className="small muted center" style={{ margin: "10px 0 0" }}>{t("Mot de passe oublié ? Ton formateur peut t'en donner un nouveau.", "Forgot your password? Your teacher can give you a new one.")}</p>}
    </form>
  );
}

function StudentLogin({ onIn }: { onIn?: () => Promise<void> }) {
  const { t } = useLang();
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/session/eleve", { body: { prenom, nom } });
      if (onIn) await onIn();
      else window.location.href = "/jeux";
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="prenom">{t("Prénom", "First name")}</label>
        <input id="prenom" value={prenom} maxLength={25} autoComplete="given-name" autoFocus onChange={(e) => setPrenom(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="nom">{t("Nom", "Last name")}</label>
        <input id="nom" value={nom} maxLength={25} autoComplete="family-name" onChange={(e) => setNom(e.target.value)} />
      </div>
      {err && <div className="error" style={{ marginTop: 14 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 18 }} disabled={busy || prenom.trim().length < 2 || !nom.trim()}>
        {busy ? t("Connexion…", "Logging in…") : onIn ? t("Entrer dans la salle", "Enter the room") : t("Entrer", "Enter")}
      </button>
    </form>
  );
}

function TeacherLogin({ totp, configured }: { totp: boolean; configured: boolean }) {
  const { t } = useLang();
  const [mode, setMode] = useState<"code" | "password">("password");
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Si l'authentificateur est activé, on le propose en premier.
  useEffect(() => setMode(totp ? "code" : "password"), [totp]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/admin/session", { body: mode === "code" ? { code: value } : { password: value } });
      window.location.href = "/admin";
    } catch (e) {
      setErr((e as Error).message);
      setValue("");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {!configured && <div className="error" style={{ marginBottom: 14 }}>{t("La variable ADMIN_PASSWORD n'est pas définie sur Vercel.", "ADMIN_PASSWORD is not set on Vercel.")}</div>}
      {mode === "code" ? (
        <div className="field">
          <label htmlFor="code">{t("Code de l'application d'authentification", "Authenticator app code")}</label>
          <input
            id="code"
            value={value}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123 456"
            autoFocus
            style={{ fontSize: "1.6rem", letterSpacing: ".3em", textAlign: "center" }}
            onChange={(e) => setValue(e.target.value.replace(/[^\d ]/g, ""))}
          />
        </div>
      ) : (
        <div className="field">
          <label htmlFor="pw">{t("Mot de passe", "Password")}</label>
          <input id="pw" type="password" value={value} autoComplete="current-password" autoFocus onChange={(e) => setValue(e.target.value)} />
        </div>
      )}
      {err && <div className="error" style={{ marginTop: 14 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 18 }} disabled={busy || !value}>{busy ? t("Connexion…", "Logging in…") : t("Se connecter", "Log in")}</button>
      {totp && (
        <button type="button" className="btn ghost small block" style={{ marginTop: 10 }} onClick={() => { setMode(mode === "code" ? "password" : "code"); setValue(""); setErr(null); }}>
          {mode === "code" ? t("Utiliser le mot de passe", "Use the password") : t("Utiliser l'application d'authentification", "Use the authenticator app")}
        </button>
      )}
    </form>
  );
}

"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, useSession } from "@/lib/client";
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
  const { session } = useSession();
  const { t } = useLang();
  const [tab, setTab] = useState<"eleve" | "formateur">(params.get("formateur") ? "formateur" : "eleve");

  // Déjà connecté : on va directement au bon endroit.
  useEffect(() => {
    if (!session) return;
    if (tab === "eleve" && session.student) router.replace("/jeux");
    if (tab === "formateur" && session.admin) router.replace("/admin");
  }, [session, tab, router]);

  return (
    <main className="container narrow" style={{ paddingTop: 24 }}>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <LangSwitch />
      </div>
      <div className="center" style={{ marginBottom: 24 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone.png" alt="" style={{ width: 110, height: 110, borderRadius: 24, boxShadow: "var(--shadow)" }} />
        <h1 style={{ marginTop: 16 }}>
          Louppe <span className="gold">Games</span>
        </h1>
        <p className="muted" style={{ margin: 0, fontSize: "1.05rem" }}>{t("Les jeux de la classe", "Class games")} ❄️</p>
      </div>

      <div className="card snowcap">
        <div className="tabs">
          <button className={tab === "eleve" ? "active" : ""} onClick={() => setTab("eleve")}>🎒 {t("Élève", "Student")}</button>
          <button className={tab === "formateur" ? "active" : ""} onClick={() => setTab("formateur")}>🎓 {t("Formateur", "Teacher")}</button>
        </div>
        {tab === "eleve" ? <StudentLogin /> : <TeacherLogin totp={!!session?.totp} configured={session?.configured ?? true} />}
      </div>

      {session?.memoryStore && !session.production && (
        <p className="notice small" style={{ marginTop: 16 }}>{t("Mode local : mot de passe formateur par défaut « admin ».", "Local mode: default teacher password is \"admin\".")}</p>
      )}
    </main>
  );
}

function StudentLogin() {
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
      window.location.href = "/jeux";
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
        {busy ? t("Connexion…", "Logging in…") : t("Entrer", "Enter")}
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

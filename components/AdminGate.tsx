"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import TopBar from "@/components/TopBar";
import { api } from "@/lib/client";

type Session = { admin: boolean; configured: boolean; memoryStore: boolean; production: boolean };

/** Shows a login form until the teacher is authenticated. */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<Session>("/api/admin/session").then(setSession).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/admin/session", { body: { password } });
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api("/api/admin/session", { method: "DELETE" });
    await load();
  }

  return (
    <>
      <TopBar
        right={
          session?.admin ? (
            <>
              <Link className="btn ghost small" href="/admin">Jeux</Link>
              <button className="btn secondary small" onClick={logout}>Déconnexion</button>
            </>
          ) : (
            <Link className="btn ghost small" href="/">Accueil</Link>
          )
        }
      />
      <main className="container stack">
        {session?.memoryStore && session.production && (
          <div className="error">
            ⚠️ Aucune base Redis n'est connectée : les parties ne fonctionneront pas correctement en ligne. Ajoute l'intégration
            « Upstash for Redis » dans ton projet Vercel (voir README).
          </div>
        )}
        {session?.memoryStore && !session.production && (
          <div className="notice small">Mode local : données en mémoire (mot de passe par défaut : <b>admin</b>).</div>
        )}
        {!session && !err && <p className="muted pulse center">Chargement…</p>}
        {session && !session.admin && (
          <form className="card stack narrow" style={{ margin: "40px auto" }} onSubmit={login}>
            <h1>Espace professeur</h1>
            {!session.configured && (
              <div className="error">La variable d'environnement ADMIN_PASSWORD n'est pas définie sur Vercel.</div>
            )}
            <div>
              <label htmlFor="pw">Mot de passe</label>
              <input id="pw" type="password" value={password} autoFocus onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="btn block" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
          </form>
        )}
        {err && <div className="error">{err}</div>}
        {session?.admin && children}
      </main>
    </>
  );
}

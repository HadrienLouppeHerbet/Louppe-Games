"use client";
import { useState } from "react";
import { api, logout, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/**
 * Élève dont le formateur a réinitialisé le mot de passe (« 1234 ») : une fenêtre couvre toutes les pages
 * tant qu'il n'a pas choisi un nouveau mot de passe.
 */
export default function MustChangePassword() {
  const { session } = useSession();
  const { t } = useLang();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!session?.student?.mustChange || done) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (pw !== pw2) return setErr(t("Les deux mots de passe ne sont pas identiques.", "The two passwords don't match."));
    setBusy(true);
    try {
      await api("/api/profil", { body: { action: "newPassword", new: pw } });
      setDone(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mcp-title" style={{ zIndex: 1000 }}>
      <form className="card stack modal-box" onSubmit={submit} style={{ maxWidth: 420 }}>
        <h2 id="mcp-title" style={{ margin: 0 }}>🔑 {t("Choisis ton nouveau mot de passe", "Choose your new password")}</h2>
        <p className="small muted" style={{ margin: 0 }}>
          {t(
            `${session.student.name}, ton formateur a réinitialisé ton mot de passe. Choisis-en un nouveau (au moins 4 caractères, pas 1234) pour continuer.`,
            `${session.student.name}, your teacher has reset your password. Choose a new one (at least 4 characters, not 1234) to continue.`,
          )}
        </p>
        <div className="field">
          <label htmlFor="mcp1">{t("Nouveau mot de passe", "New password")}</label>
          <input id="mcp1" type="password" value={pw} autoComplete="new-password" autoFocus onChange={(e) => setPw(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="mcp2">{t("Recopie le nouveau mot de passe", "Type the new password again")}</label>
          <input id="mcp2" type="password" value={pw2} autoComplete="new-password" onChange={(e) => setPw2(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row between">
          <button type="button" className="btn ghost small" onClick={() => logout("eleve")}>{t("Se déconnecter", "Log out")}</button>
          <button className="btn" disabled={busy || !pw || !pw2}>{t("Valider", "Confirm")}</button>
        </div>
      </form>
    </div>
  );
}

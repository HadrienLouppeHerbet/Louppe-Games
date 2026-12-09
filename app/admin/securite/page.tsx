"use client";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { api } from "@/lib/client";

export default function Security() {
  return (
    <AdminGate adminOnly>
      <TotpSetup />
    </AdminGate>
  );
}

function TotpSetup() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  useEffect(() => {
    api<{ enabled: boolean }>("/api/admin/totp").then((d) => setEnabled(d.enabled)).catch((e) => setErr(e.message));
  }, []);

  async function run(body: Record<string, unknown>, after: (d: any) => void) {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      after(await api("/api/admin/totp", { body }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow stack" style={{ margin: "0 auto" }}>
      <h1>Sécurité</h1>
      <div className="card stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Application d'authentification</h2>
          {enabled !== null && <span className={`badge ${enabled ? "green" : ""}`}>{enabled ? "Activée" : "Désactivée"}</span>}
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Connecte-toi avec un code à 6 chiffres généré par une appli sur ton téléphone (Google Authenticator, Microsoft
          Authenticator, Authy…). Le mot de passe reste utilisable en secours.
        </p>

        {msg && <div className="notice">{msg}</div>}
        {err && <div className="error">{err}</div>}

        {enabled === false && !setup && (
          <button className="btn" disabled={busy} onClick={() => run({ action: "generate" }, setSetup)}>Configurer mon téléphone</button>
        )}

        {setup && (
          <div className="stack">
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              <li>Ouvre ton appli d'authentification et ajoute un compte (« + » ou « Scanner un QR code »).</li>
              <li>Scanne ce QR code :</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="QR code à scanner" style={{ width: 220, height: 220, alignSelf: "center", borderRadius: 12, background: "white", padding: 8 }} />
            <p className="small muted center" style={{ margin: 0 }}>
              Impossible de scanner ? Saisis cette clé à la main :<br />
              <code style={{ color: "var(--gold-soft)", wordBreak: "break-all" }}>{setup.secret}</code>
            </p>
            <div>
              <label htmlFor="code">3. Entre le code affiché par l'appli</label>
              <input
                id="code"
                value={code}
                inputMode="numeric"
                maxLength={7}
                placeholder="123 456"
                style={{ fontSize: "1.4rem", letterSpacing: ".3em", textAlign: "center" }}
                onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
              />
            </div>
            <div className="row">
              <button
                className="btn"
                disabled={busy || code.replace(/\s/g, "").length !== 6}
                onClick={() =>
                  run({ action: "enable", code }, () => {
                    setEnabled(true);
                    setSetup(null);
                    setCode("");
                    setMsg("C'est activé ! Sur la page de connexion, l'onglet Formateur te demandera maintenant ton code.");
                  })
                }
              >
                Activer
              </button>
              <button className="btn ghost" onClick={() => { setSetup(null); setCode(""); }}>Annuler</button>
            </div>
          </div>
        )}

        {enabled && (
          confirmOff ? (
            <div className="row">
              <button className="btn danger" disabled={busy} onClick={() => run({ action: "disable" }, () => { setEnabled(false); setConfirmOff(false); setMsg("Application d'authentification désactivée."); })}>
                Confirmer la désactivation
              </button>
              <button className="btn ghost" onClick={() => setConfirmOff(false)}>Annuler</button>
            </div>
          ) : (
            <button className="btn ghost" onClick={() => setConfirmOff(true)}>Désactiver / changer de téléphone</button>
          )
        )}
      </div>

      <Transfer />

      <div className="card">
        <h2>Mot de passe</h2>
        <p className="muted" style={{ margin: 0 }}>
          Il se change dans Vercel : <b>Settings → Environment Variables → ADMIN_PASSWORD</b>, puis Redeploy. Changer le
          mot de passe déconnecte toutes les sessions formateur.
        </p>
      </div>
    </div>
  );
}

/** Déménagement vers un autre serveur : export de toute la base, puis import sur le nouveau site. */
function Transfer() {
  const [data, setData] = useState<unknown>(null);
  const [fileName, setFileName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function pick(f: File | undefined) {
    setErr(null);
    setMsg(null);
    setConfirm(false);
    setData(null);
    setFileName("");
    if (!f) return;
    try {
      setData(JSON.parse(await f.text()));
      setFileName(f.name);
    } catch {
      setErr("Ce fichier n'est pas un export Louppe Games.");
    }
  }

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ keys: number; students: number; unreadable: number }>("/api/admin/transfer", { body: data });
      setMsg(
        `Import terminé : ${r.keys} données, ${r.students} élèves inscrits.` +
          (r.unreadable ? ` ${r.unreadable} nom(s) illisible(s).` : "") +
          " Pense à supprimer le fichier d'export de ton ordinateur.",
      );
      setData(null);
      setFileName("");
      setConfirm(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>Changer de serveur</h2>
      <p className="muted" style={{ margin: 0 }}>
        Exporte toutes les données (classes, élèves, points, salles) dans un fichier, puis importe-le sur le nouveau site.
        ⚠️ Le fichier contient les noms des élèves en clair : supprime-le une fois l'import fait.
      </p>
      <a className="btn" href="/api/admin/transfer" download>Exporter les données</a>
      {msg && <div className="notice">{msg}</div>}
      {err && <div className="error">{err}</div>}
      <label htmlFor="import-file">Importer un export (sur le nouveau site seulement)</label>
      <input id="import-file" type="file" accept="application/json,.json" onChange={(e) => pick(e.target.files?.[0])} />
      {data !== null &&
        (confirm ? (
          <div className="row">
            <button className="btn danger" disabled={busy} onClick={run}>
              {busy ? "Import en cours…" : "Oui, remplacer toutes les données"}
            </button>
            <button className="btn ghost" disabled={busy} onClick={() => setConfirm(false)}>Annuler</button>
          </div>
        ) : (
          <button className="btn" onClick={() => setConfirm(true)}>Importer « {fileName} »</button>
        ))}
    </div>
  );
}

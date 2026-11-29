"use client";
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { choices, partUrl, randomAvatar, SLOTS, type AvatarConfig, type SlotName } from "@/lib/avatar/avatar";
import { api, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

export default function Profil() {
  const { session } = useSession();
  const { t } = useLang();
  const student = session?.student;

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container stack" style={{ maxWidth: 1000 }}>
        {!session && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {session && !student?.id && (
          <div className="card center stack">
            <h2 style={{ margin: 0 }}>🪪 {t("Réservé aux élèves inscrits", "For registered students only")}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t("Pour créer ton avatar, déconnecte-toi puis choisis « Élève inscrit » sur la page de connexion.", "To create your avatar, log out and choose \"Registered student\" on the login page.")}
            </p>
          </div>
        )}
        {student?.id && (
          <>
            <section className="center">
              <h1 style={{ marginBottom: 4 }}>{t("Mon avatar", "My avatar")}</h1>
              <p className="muted" style={{ margin: 0 }}>
                {student.name}
                {student.classe && <> · {student.classe}</>}
              </p>
            </section>
            <Editor initial={student.avatar ?? null} />
            <PasswordCard />
          </>
        )}
      </main>
    </>
  );
}

function Editor({ initial }: { initial: AvatarConfig | null }) {
  const { t } = useLang();
  const [av, setAv] = useState<AvatarConfig>(() => initial ?? randomAvatar());
  const [slot, setSlot] = useState<SlotName>("visage");
  const [saved, setSaved] = useState<boolean>(!!initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = (patch: AvatarConfig) => {
    setAv((a) => ({ ...a, ...patch }));
    setSaved(false);
    setMsg(null);
  };

  // prévient avant de quitter sans enregistrer
  useEffect(() => {
    if (saved) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [saved]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/profil", { body: { action: "avatar", avatar: av } });
      setSaved(true);
      setMsg({ ok: true, text: t("Avatar enregistré !", "Avatar saved!") });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const def = SLOTS.find((s) => s.name === slot)!;
  const list = choices(slot);

  return (
    <div className="avatar-editor">
      <div className="card stack center avatar-preview">
        <AvatarView avatar={av} size={230} />
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn secondary small" onClick={() => set(randomAvatar())}>🎲 {t("Au hasard", "Random")}</button>
          <button className="btn" disabled={busy || saved} onClick={save}>{saved ? `✓ ${t("Enregistré", "Saved")}` : busy ? "…" : `💾 ${t("Enregistrer", "Save")}`}</button>
        </div>
        {msg && <div className={msg.ok ? "notice small" : "error"}>{msg.text}</div>}
      </div>
      <div className="card stack">
        <div className="slot-tabs" role="tablist">
          {SLOTS.map((s) => (
            <button key={s.name} role="tab" aria-selected={slot === s.name} className={slot === s.name ? "active" : ""} onClick={() => setSlot(s.name)}>
              {t(s.fr, s.en)}
            </button>
          ))}
        </div>
        <div className="part-grid">
          {def.optional && (
            <button className={`part ${!av[slot] ? "active" : ""}`} onClick={() => set({ [slot]: null })} title={t("Aucun", "None")}>
              <span className="muted">∅</span>
            </button>
          )}
          {list.map((key) => (
            <button key={key} className={`part ${av[slot] === key ? "active" : ""}`} onClick={() => set({ [slot]: key })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={partUrl(key)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </div>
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

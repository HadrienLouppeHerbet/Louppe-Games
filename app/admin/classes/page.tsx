"use client";
import { useEffect, useState } from "react";
import AdminGate from "@/components/AdminGate";
import AvatarView from "@/components/AvatarView";
import type { AvatarConfig } from "@/lib/avatar/avatar";
import { api } from "@/lib/client";

type Classe = { id: string; name: string };
type Eleve = { id: string; prenom: string; nom: string; name: string; classId: string; avatar: AvatarConfig | null; createdAt: number };
type Data = { classes: Classe[]; students: Eleve[]; password?: string; dedicatedKey?: boolean };

export default function AdminClasses() {
  return (
    <AdminGate adminOnly>
      <Classes />
    </AdminGate>
  );
}

function Classes() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  const [reset, setReset] = useState<{ name: string; password: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set()); // classes dépliées ; toutes pliées au départ

  const load = () => api<Data>("/api/admin/school").then(setData).catch((e) => setErr((e as Error).message));
  useEffect(() => {
    load();
    const h = setInterval(load, 8000); // les élèves s'inscrivent pendant que la page est ouverte
    return () => clearInterval(h);
  }, []);

  async function act(body: Record<string, unknown>) {
    setErr(null);
    setBusy(true);
    try {
      const d = await api<Data>("/api/admin/school", { body });
      setData(d);
      return d;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  if (!data) return err ? <div className="error">{err}</div> : <p className="muted pulse center">Chargement…</p>;

  const orphans = data.students.filter((s) => !data.classes.some((c) => c.id === s.classId));

  return (
    <div className="stack" style={{ maxWidth: 900, margin: "0 auto", width: "100%" }}>
      <section className="center">
        <h1 style={{ marginBottom: 4 }}>Classes & élèves</h1>
        <p className="muted" style={{ margin: 0 }}>
          Les élèves inscrits choisissent leur classe et leur mot de passe sur la page de connexion. Les invités ne sont pas listés ici.
        </p>
      </section>

      <form
        className="card row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "createClass", name: newName })) setNewName("");
        }}
      >
        <input value={newName} maxLength={40} placeholder="Nom de la nouvelle classe (ex. 4e A)" onChange={(e) => setNewName(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        <button className="btn" disabled={busy || !newName.trim()}>➕ Créer la classe</button>
      </form>

      {err && <div className="error">{err}</div>}
      <p className="small muted center" style={{ margin: 0 }}>
        🔒 Les prénoms et noms des élèves sont chiffrés dans la base de données.
        {!data.dedicatedKey && " Pour l'instant, la clé de chiffrement dépend de ton mot de passe formateur : ajoute la variable STUDENT_DATA_KEY sur Vercel pour pouvoir changer ce mot de passe sans perdre les noms."}
      </p>
      {reset && (
        <div className="card stack center" style={{ borderColor: "var(--glow)" }}>
          <div>Nouveau mot de passe de <b>{reset.name}</b> :</div>
          <div style={{ fontSize: "2rem", fontWeight: 900, letterSpacing: ".05em" }} className="gold">{reset.password}</div>
          <div className="small muted">Donne-le à l'élève : il ne sera plus affiché ensuite. L'élève pourra le changer dans « Mon avatar ».</div>
          <button className="btn ghost small" onClick={() => setReset(null)}>J'ai noté</button>
        </div>
      )}


      {data.classes.length === 0 && <p className="muted center">Aucune classe pour l'instant : crée la première ci-dessus.</p>}

      <div className="class-grid">
      {[...data.classes, ...(orphans.length ? [{ id: "", name: "Sans classe" }] : [])].map((c) => {
        const list = c.id ? data.students.filter((s) => s.classId === c.id) : orphans;
        const key = c.id || "orphans";
        const isOpen = open.has(key);
        return (
          <div key={key} className={`card stack${isOpen ? " class-open" : ""}`}>
            <div className="row between">
              <h2 style={{ margin: 0 }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen((o) => { const n = new Set(o); if (isOpen) n.delete(key); else n.add(key); return n; })}
                  style={{ all: "unset", cursor: "pointer" }}
                >
                  {isOpen ? "▾" : "▸"} {c.name} <span className="badge">{list.length} élève{list.length > 1 ? "s" : ""}</span>
                </button>
              </h2>
              {c.id && (
                <div className="row">
                  <button
                    className="btn ghost small"
                    disabled={busy}
                    onClick={() => {
                      const name = window.prompt("Nouveau nom de la classe :", c.name);
                      if (name && name.trim() !== c.name) act({ action: "renameClass", id: c.id, name });
                    }}
                  >
                    ✏️ Renommer
                  </button>
                  {list.length === 0 &&
                    (confirm === `class:${c.id}` ? (
                      <>
                        <button className="btn danger small" disabled={busy} onClick={() => act({ action: "deleteClass", id: c.id })}>Confirmer</button>
                        <button className="btn ghost small" onClick={() => setConfirm(null)}>Annuler</button>
                      </>
                    ) : (
                      <button className="btn ghost small" onClick={() => setConfirm(`class:${c.id}`)}>🗑 Supprimer</button>
                    ))}
                </div>
              )}
            </div>
            {isOpen && list.length === 0 && <p className="small muted" style={{ margin: 0 }}>Aucun élève inscrit dans cette classe.</p>}
            {isOpen && list.map((s) => (
              <div key={s.id} className="row between student-row">
                <span className="row" style={{ gap: 10 }}>
                  {s.avatar ? <AvatarView avatar={s.avatar} size={40} crop="tete" /> : <span className="avatar-empty">🎨</span>}
                  <b>{s.name}</b>
                </span>
                <span className="row">
                  <select style={{ width: "auto" }} value={s.classId} disabled={busy} onChange={(e) => act({ action: "moveStudent", id: s.id, classId: e.target.value })} aria-label="Classe">
                    {!c.id && <option value={s.classId}>—</option>}
                    {data.classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                  <button
                    className="btn secondary small"
                    disabled={busy}
                    onClick={async () => {
                      const d = await act({ action: "resetPassword", id: s.id });
                      if (d?.password) setReset({ name: s.name, password: d.password });
                    }}
                  >
                    🔑 Réinitialiser le mot de passe
                  </button>
                  {confirm === `st:${s.id}` ? (
                    <>
                      <button className="btn danger small" disabled={busy} onClick={() => act({ action: "deleteStudent", id: s.id })}>Confirmer</button>
                      <button className="btn ghost small" onClick={() => setConfirm(null)}>Annuler</button>
                    </>
                  ) : (
                    <button className="btn ghost small" onClick={() => setConfirm(`st:${s.id}`)} title="Supprimer le compte">🗑</button>
                  )}
                </span>
              </div>
            ))}
          </div>
        );
      })}
      </div>
    </div>
  );
}

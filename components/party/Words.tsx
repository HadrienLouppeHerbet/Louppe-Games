"use client";
/** Choix des mots à la création d'une salle (thèmes, listes du formateur, ses propres mots) et gestion des listes du formateur. */
import { useEffect, useState } from "react";
import { Modal } from "@/components/common";
import { api } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import { parseWords } from "@/lib/party/common";
import type { WordList } from "@/lib/party/lists";

export type Words = { packs: string[]; custom: string };
const MINE = "party:mots";

export function Choice({ label, value, set, options }: { label: string; value: number; set: (n: number) => void; options: [number, string, string?][] }) {
  return (
    <div className="rl-duo rl-modes" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={label}>
      {options.map(([n, text, sub]) => <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? "active" : ""} onClick={() => set(n)}>{text}{sub && <small>{sub}</small>}</button>)}
    </div>
  );
}
export function Toggle({ on, set, children }: { on: boolean; set: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} className={`pt-pick ${on ? "on" : ""}`} onClick={set}>{on ? "✓ " : ""}{children}</button>;
}

/** `min` : nombre de mots qu'il faut pour jouer sans thème. */
export function WordPick({ all, value, set, min }: { all: Record<string, { fr: string; en: string; emoji: string; words: readonly string[] }>; value: Words; set: (w: Words) => void; min: number }) {
  const { t } = useLang();
  const [lists, setLists] = useState<WordList[]>([]), [picked, setPicked] = useState<string[]>([]), [own, setOwn] = useState(""), [open, setOpen] = useState(false);
  useEffect(() => { api<{ lists: WordList[] }>("/api/party/lists").then((d) => setLists(d.lists)).catch(() => {}); }, []);
  const custom = (ids: string[], text: string) => [...lists.filter((l) => ids.includes(l.id)).flatMap((l) => l.words), text].join("\n");
  const flip = (id: string) => { const p = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]; setPicked(p); set({ ...value, custom: custom(p, own) }); };
  const type = (s: string) => { setOwn(s); set({ ...value, custom: custom(picked, s) }); try { localStorage.setItem(MINE, s); } catch {} };
  const mine = parseWords(value.custom).length;
  return (
    <div className="stack pt-words">
      <div className="rl-label">{t("Mots à jouer", "Words to play")}</div>
      <div className="pt-picks">
        {Object.entries(all).map(([id, p]) => <Toggle key={id} on={value.packs.includes(id)} set={() => set({ ...value, packs: value.packs.includes(id) ? value.packs.filter((x) => x !== id) : [...value.packs, id] })}>{p.emoji} {t(p.fr, p.en)}</Toggle>)}
        {lists.map((l) => <Toggle key={l.id} on={picked.includes(l.id)} set={() => flip(l.id)}>📚 {l.name}</Toggle>)}
        <Toggle on={open} set={() => { if (open) type(""); else { let s = ""; try { s = localStorage.getItem(MINE) ?? ""; } catch {} if (s) type(s); } setOpen(!open); }}>✏️ {t("Mes mots", "My words")}</Toggle>
      </div>
      {open && <textarea rows={4} value={own} maxLength={6000} aria-label={t("Mes mots", "My words")} placeholder={t("Un mot par ligne, ou séparés par des virgules", "One word per line, or separated by commas")} onChange={(e) => type(e.target.value)} />}
      {!value.packs.length && mine < min && <p className="small" style={{ margin: 0, color: "var(--glow)" }}>{t(`Choisis un thème, ou écris au moins ${min} mots (${mine} pour l'instant).`, `Pick a theme, or write at least ${min} words (${mine} so far).`)}</p>}
    </div>
  );
}

/** Espace formateur : listes de mots gardées sur le site, proposées à tous à la création d'une salle. */
export function ListsButton() {
  const [open, setOpen] = useState(false), [lists, setLists] = useState<WordList[]>([]), [err, setErr] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null);
  const empty = { id: "", name: "", words: "" }, [edit, setEdit] = useState(empty);
  useEffect(() => { if (open) api<{ lists: WordList[] }>("/api/party/lists").then((d) => setLists(d.lists)).catch((e) => setErr(e.message)); }, [open]);
  const send = async (b: Record<string, unknown>) => { setErr(null); try { setLists((await api<{ lists: WordList[] }>("/api/party/lists", { body: b })).lists); setEdit(empty); setSure(null); } catch (e) { setErr((e as Error).message); } };
  const n = parseWords(edit.words).length;
  return (
    <>
      <button className="btn secondary small" onClick={() => setOpen(true)}>📚 Mes listes de mots</button>
      {open && (
        <Modal title="📚 Mes listes de mots" onClose={() => setOpen(false)}>
          <p className="small muted">Elles servent dans Gribouille et Mission Codée : les élèves peuvent aussi les choisir en créant leur salle.</p>
          {lists.map((l) => (
            <div key={l.id} className="row between"><span><b>{l.name}</b> <span className="small muted">{l.words.length} mots</span></span><span className="row">
              <button className="btn ghost small" onClick={() => setEdit({ id: l.id, name: l.name, words: l.words.join("\n") })}>Modifier</button>
              {sure === l.id ? <button className="btn danger small" onClick={() => send({ action: "delete", id: l.id })}>Confirmer</button> : <button className="btn ghost small" onClick={() => setSure(l.id)}>🗑 Supprimer</button>}
            </span></div>
          ))}
          <form className="stack" onSubmit={(e) => { e.preventDefault(); send(edit); }}>
            <h3 style={{ margin: 0 }}>{edit.id ? "Modifier la liste" : "Nouvelle liste"}</h3>
            <input value={edit.name} maxLength={30} placeholder="Nom (ex. Matériel agricole)" aria-label="Nom de la liste" onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <textarea rows={7} value={edit.words} maxLength={9000} placeholder="Un mot par ligne, ou séparés par des virgules" aria-label="Mots" onChange={(e) => setEdit({ ...edit, words: e.target.value })} />
            <p className="small muted" style={{ margin: 0 }}>{n} mot{n > 1 ? "s" : ""}. Il en faut au moins 10 pour Gribouille, 25 pour Mission Codée (sinon, ajoute un thème).</p>
            {err && <div className="error">{err}</div>}
            <div className="row"><button className="btn" disabled={!edit.name.trim() || n < 10}>Enregistrer</button>{edit.id && <button type="button" className="btn ghost" onClick={() => setEdit(empty)}>Annuler</button>}</div>
          </form>
        </Modal>
      )}
    </>
  );
}

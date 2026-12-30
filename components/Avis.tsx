"use client";
/**
 * Bouton « Avis » de la barre du site : sur la page d'un jeu, il ouvre directement les questions sur ce jeu ;
 * ailleurs, on choisit d'abord le jeu, ou « J'ai une idée de jeu ». Quelques touches, rien d'obligatoire.
 */
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Cover, Icon } from "@/components/Library";
import Modal from "@/components/Modal";
import { IDEA_MAX, QUESTIONS, type Avis } from "@/lib/avisForm";
import { api } from "@/lib/client";
import { PLAYED_GAMES } from "@/lib/games";
import { useLang } from "@/lib/i18n";

const NEW = "nouveau";

export default function AvisButton() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}><Icon n="avis" /><span>{t("Avis", "Review")}</span></button>
      {open && <AvisBox onClose={close} />}
    </>
  );
}

function AvisBox({ onClose }: { onClose: () => void }) {
  const { t, lang } = useLang();
  const here = usePathname().split("/")[1];
  const [mine, setMine] = useState<Record<string, Avis> | null>(null);
  const [slug, setSlug] = useState<string | null>(() => (PLAYED_GAMES.some((g) => g.slug === here) ? here : null));
  const [thanks, setThanks] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    api<{ mine: Record<string, Avis> }>("/api/avis").then((d) => setMine(d.mine), (e: Error) => setErr(e.message));
  }, []);
  const game = PLAYED_GAMES.find((g) => g.slug === slug);
  const title = thanks ? t("Merci !", "Thank you!") : slug === NEW ? t("Mon idée de jeu", "My game idea") : game ? (lang === "fr" ? game.name : game.en.name) : t("Ton avis", "Your review");
  const back = () => { setThanks(false); setSlug(null); };

  return (
    <Modal title={title} onClose={onClose}>
      <div className="av">
        {err && <div className="error" role="alert">{err}</div>}
        {thanks ? (
          <>
            <p className="av-thanks" role="status"><span aria-hidden="true">🎉</span>{t("C'est envoyé.", "Sent.")}</p>
            <button type="button" className="btn" onClick={onClose}>{t("Fermer", "Close")}</button>
            <button type="button" className="btn ghost" onClick={back}>{t("Un autre avis", "Another review")}</button>
          </>
        ) : !mine ? !err && <p className="pulse">{t("Chargement…", "Loading…")}</p>
        : slug ? (
          <Form key={slug} slug={slug} was={mine[slug]} onBack={back} onSent={(a) => { if (a) setMine({ ...mine, [slug]: a }); setThanks(true); }} />
        ) : (
          <>
            <button type="button" className="btn" onClick={() => setSlug(NEW)}>💡 {t("J'ai une idée de jeu", "I have a game idea")}</button>
            <p>{t("Ou choisis un jeu :", "Or pick a game:")}</p>
            <ul className="av-games">
              {PLAYED_GAMES.map((g) => (
                <li key={g.slug}><button type="button" onClick={() => setSlug(g.slug)}><Cover game={g} /><b>{lang === "fr" ? g.name : g.en.name}</b>{mine[g.slug] && <em role="img" aria-label={t("Avis donné", "Reviewed")}>✓</em>}</button></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}

function Form({ slug, was, onBack, onSent }: { slug: string; was?: Avis; onBack: () => void; onSent: (a?: Avis) => void }) {
  const { t, lang } = useLang();
  const [a, setA] = useState<Avis>(was ?? {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isNew = slug === NEW, text = a.idee ?? "";
  const ready = isNew ? text.trim().length > 2 : QUESTIONS.some((q) => a[q.key]) || !!text.trim();
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setErr("");
    try {
      onSent((await api<{ avis?: Avis }>("/api/avis", { body: isNew ? { nouveau: text } : { ...a, slug } })).avis);
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  return (
    <form onSubmit={send}>
      {!isNew && QUESTIONS.map((q) => (
        <fieldset key={q.key}>
          <legend>{q[lang]}</legend>
          <div className="av-row">
            {q.choices.map((c) => (
              <button key={c.id} type="button" aria-pressed={a[q.key] === c.id} onClick={() => setA((x) => ({ ...x, [q.key]: x[q.key] === c.id ? undefined : c.id }))}><i aria-hidden="true">{c.emoji}</i>{c[lang]}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <label>
        <span>{isNew ? t("Raconte ton jeu", "Tell us about your game") : t("Une idée ? (si tu veux)", "Any idea? (if you like)")}</span>
        <textarea rows={isNew ? 4 : 2} maxLength={IDEA_MAX} value={text} onChange={(e) => { const idee = e.target.value; setA((x) => ({ ...x, idee })); }} />
      </label>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="av-end">
        <button type="button" className="btn ghost" onClick={onBack}>{t("Retour", "Back")}</button>
        <button className="btn" disabled={busy || !ready}>{busy ? "…" : t("Envoyer", "Send")}</button>
      </div>
      <small>{t("Seul ton formateur le lira.", "Only your teacher will read it.")}</small>
    </form>
  );
}

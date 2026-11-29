"use client";
import { useEffect, useState } from "react";
import AvatarView from "@/components/AvatarView";
import StudentBar from "@/components/StudentBar";
import { Modal } from "@/components/common";
import { choices, euros, partUrl, priceOf, randomAvatar, SLOTS, type AvatarConfig, type Price, type SlotName } from "@/lib/avatar/avatar";
import { GAMES } from "@/lib/games";
import type { HistoryEntry } from "@/lib/history";
import { api, usePoll, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";

export default function Profil() {
  const { session } = useSession();
  const { t, lang } = useLang();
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
              <div className="credit">💰 {t("Crédit", "Credit")} : <b>{euros(0, lang)}</b></div>
            </section>
            <Editor initial={student.avatar ?? null} />
            <History />
            <PasswordCard />
          </>
        )}
      </main>
    </>
  );
}

function Editor({ initial }: { initial: AvatarConfig | null }) {
  const { t, lang } = useLang();
  const [av, setAv] = useState<AvatarConfig>(() => initial ?? randomAvatar());
  /** dernier avatar enregistré : ses pièces « payantes » sont déjà « achetées » */
  const [owned, setOwned] = useState<AvatarConfig>(() => initial ?? {});
  const [receipt, setReceipt] = useState<CartLine[] | null>(null);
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

  // panier : les pièces « payantes » choisies depuis le dernier enregistrement
  const cart: CartLine[] = SLOTS.flatMap((s) => {
    const key = av[s.name];
    const price = key ? priceOf(key) : null;
    return key && price && owned[s.name] !== key ? [{ slot: s, price }] : [];
  });
  const total = cart.reduce((a, l) => a + (l.price.kind === "euros" ? l.price.amount : 0), 0);
  const gages = cart.filter((l) => l.price.kind === "gage").length;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/profil", { body: { action: "avatar", avatar: av } });
      setSaved(true);
      setOwned(av);
      // c'est seulement à la validation qu'on « encaisse »… et que tout devient offert
      if (cart.length) setReceipt(cart);
      else setMsg({ ok: true, text: t("Avatar enregistré !", "Avatar saved!") });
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
          <button className="btn" disabled={busy || saved} onClick={save}>
            {saved ? `✓ ${t("Enregistré", "Saved")}` : busy ? "…" : cart.length ? `💳 ${t("Valider", "Checkout")}` : `💾 ${t("Enregistrer", "Save")}`}
          </button>
        </div>
        {cart.length > 0 && (
          <div className="cart">
            <div className="row between">
              <b>🛒 {t("Panier", "Cart")}</b>
              <span className="small muted">{cart.length} {t(cart.length > 1 ? "articles" : "article", cart.length > 1 ? "items" : "item")}</span>
            </div>
            {cart.map((l) => (
              <div key={l.slot.name} className="row between small">
                <span>{t(l.slot.fr, l.slot.en)}</span>
                <span className={l.price.kind === "euros" ? "gold" : "gage-text"}>{l.price.kind === "euros" ? euros(l.price.amount, lang) : `🎯 ${t(l.price.fr, l.price.en)}`}</span>
              </div>
            ))}
            <div className="row between cart-total">
              <span>{t("Total", "Total")}</span>
              <b>
                {[total > 0 ? euros(total, lang) : null, gages > 0 ? `${gages} ${t(gages > 1 ? "gages" : "gage", gages > 1 ? "dares" : "dare")}` : null].filter(Boolean).join(" + ")}
              </b>
            </div>
          </div>
        )}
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
            <PartButton
              key={key}
              k={key}
              active={av[slot] === key}
              onPick={() => set({ [slot]: key })}
            />
          ))}
        </div>
      </div>
      {receipt && <Receipt lines={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function PartButton({ k, active, onPick }: { k: string; active: boolean; onPick: () => void }) {
  const { t, lang } = useLang();
  const price = priceOf(k);
  const label = price ? (price.kind === "euros" ? euros(price.amount, lang) : t(`Gage : ${price.fr}`, `Dare: ${price.en}`)) : undefined;
  return (
    <button className={`part ${active ? "active" : ""}`} onClick={onPick} title={label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={partUrl(k)} alt="" loading="lazy" />
      {price && <span className={`price-tag ${price.kind}`}>{price.kind === "euros" ? euros(price.amount, lang) : `🎯 ${t("Gage", "Dare")}`}</span>}
    </button>
  );
}

type CartLine = { slot: (typeof SLOTS)[number]; price: Price };

/** Après validation : le « paiement »… puis la surprise, tout est offert. */
function Receipt({ lines, onClose }: { lines: CartLine[]; onClose: () => void }) {
  const { t, lang } = useLang();
  const total = lines.reduce((a, l) => a + (l.price.kind === "euros" ? l.price.amount : 0), 0);
  const gages = lines.flatMap((l) => (l.price.kind === "gage" ? [l.price] : []));
  return (
    <Modal title={`🧾 ${t("Paiement", "Payment")}`} onClose={onClose}>
      {total > 0 && (
        <>
          <p style={{ margin: 0 }}>{t("Total à payer", "Total to pay")} : <b className="gold">{euros(total, lang)}</b></p>
          <p style={{ margin: 0 }}>{t("Ton crédit", "Your credit")} : <b>{euros(0, lang)}</b> 😬</p>
        </>
      )}
      {gages.length > 0 && (
        <div>
          <p style={{ margin: "0 0 4px" }}>{t("Gages à réaliser :", "Dares to complete:")}</p>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {gages.map((g, i) => <li key={i} className="gage-text" style={{ fontWeight: 800 }}>{t(g.fr, g.en)} !</li>)}
          </ul>
        </div>
      )}
      <p className="gold" style={{ margin: 0, fontWeight: 900, fontSize: "1.15rem" }}>
        🎁 {total > 0 ? t("… bon, allez : c'est offert par la maison !", "… oh well: it's on the house!") : t("C'est cadeau !", "It's a gift!")}
      </p>
      {gages.length > 0 && <p className="muted small" style={{ margin: 0 }}>{t("Pour les gages, on te fait confiance 😉", "As for the dares, we trust you 😉")}</p>}
      <button className="btn" onClick={onClose}>{t("Merci !", "Thanks!")}</button>
    </Modal>
  );
}

function History() {
  const { t, lang } = useLang();
  const { data, error } = usePoll(() => api<{ history: HistoryEntry[] }>("/api/profil"), 30000);
  const list = data?.history ?? [];
  const wins = list.filter((h) => h.result === "win").length;
  const gameName = (slug: string) => {
    const g = GAMES.find((x) => x.slug === slug);
    return g ? (lang === "en" ? g.en.name : g.name) : slug;
  };
  return (
    <div className="card stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>📜 {t("Mes parties", "My games")}</h2>
        {list.length > 0 && (
          <span className="badge gold">
            {t(`${list.length} partie${list.length > 1 ? "s" : ""} · ${wins} victoire${wins > 1 ? "s" : ""}`, `${list.length} game${list.length > 1 ? "s" : ""} · ${wins} win${wins > 1 ? "s" : ""}`)}
          </span>
        )}
      </div>
      {error && <div className="error">{error.message}</div>}
      {!data && !error && <p className="muted pulse">{t("Chargement…", "Loading…")}</p>}
      {data && list.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("Aucune partie terminée pour l'instant. À toi de jouer !", "No finished game yet. Go play!")}</p>}
      {list.map((h, i) => (
        <div key={i} className="row between history-row">
          <span>
            <b>{gameName(h.game)}</b>{" "}
            <span className="muted small">
              · {h.room} · {new Date(h.at).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
          </span>
          <span className="row" style={{ gap: 8 }}>
            {h.detail && <span className="small muted">{lang === "en" ? (h.detailEn ?? h.detail) : h.detail}</span>}
            <span className={`badge ${h.result === "win" ? "gold" : ""}`}>
              {h.result === "win" ? `🏆 ${t("Gagné", "Won")}` : h.result === "draw" ? `🤝 ${t("Égalité", "Draw")}` : t("Perdu", "Lost")}
            </span>
          </span>
        </div>
      ))}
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

"use client";
import { useEffect, useState } from "react";
import AvatarView, { LayerStack, type StackLayer, type View } from "@/components/AvatarView";
import { LegalLinks } from "@/components/Legal";
import StudentBar from "@/components/StudentBar";
import { Modal } from "@/components/common";
import {
  conflictWith, DEFAULT_AVATAR, euros, findItem, priceOf, randomAvatar, slotDef, SLOTS,
  type AvatarConfig, type Price, type Slot, type SlotName,
} from "@/lib/avatar/avatar";
import { BASE_LAYERS, HAT_MASK, ITEMS, type Box, type PackItem } from "@/lib/avatar/pack";
import { downloadAvatar } from "@/lib/avatar/render";
import { transformFor } from "@/lib/avatar/transforms";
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
      <main className="container stack" style={{ maxWidth: 1100 }}>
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
            <p className="small muted center">
              {t(
                "Pour consulter, corriger ou supprimer tes données, demande à ton formateur.",
                "To see, correct or delete your data, ask your teacher.",
              )}
            </p>
            <LegalLinks />
          </>
        )}
      </main>
    </>
  );
}

const GROUP_LABEL: Record<string, [string, string]> = {
  hair_m: ["Style garçon", "Boys' styles"],
  hair_f: ["Style fille", "Girls' styles"],
  torso_m: ["Garçon", "Boys"],
  torso_f: ["Fille", "Girls"],
  garcon: ["Garçon", "Boys"],
  fille: ["Fille", "Girls"],
};

function Editor({ initial }: { initial: AvatarConfig | null }) {
  const { t, lang } = useLang();
  const [av, setAv] = useState<AvatarConfig>(() => initial ?? { ...DEFAULT_AVATAR });
  /** dernier avatar enregistré : ses éléments « payants » sont déjà « achetés » */
  const [owned, setOwned] = useState<AvatarConfig>(() => initial ?? {});
  const [receipt, setReceipt] = useState<CartLine[] | null>(null);
  const [slot, setSlot] = useState<SlotName>("face");
  const [saved, setSaved] = useState<boolean>(!!initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** l'éditeur ne s'ouvre qu'avec le bouton « Modifier » */
  const [editing, setEditing] = useState(false);
  /** dernier avatar enregistré (null : pas encore d'avatar) */
  const [current, setCurrent] = useState<AvatarConfig | null>(initial);

  function startEditing() {
    // premier avatar : on part d'un avatar au hasard plutôt que toujours le même
    if (!current) {
      setAv(randomAvatar());
      setSaved(false);
    }
    setMsg(null);
    setEditing(true);
  }

  // lien « Modifier mon avatar » de la page des jeux : /profil?edit=1 ouvre directement l'éditeur
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("edit") === "1") startEditing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cancel() {
    setAv(current ?? { ...DEFAULT_AVATAR });
    setSaved(!!current);
    setMsg(null);
    setEditing(false);
  }

  const set = (patch: AvatarConfig) => {
    setAv((a) => ({ ...a, ...patch }));
    setSaved(false);
    setMsg(null);
  };

  // prévient avant de quitter sans enregistrer
  useEffect(() => {
    if (saved || !editing) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [saved, editing]);

  // panier : les éléments « payants » choisis depuis le dernier enregistrement
  const cart: CartLine[] = SLOTS.flatMap((s) => {
    const id = av[s.name];
    const price = id ? priceOf(id) : null;
    return id && price && owned[s.name] !== id ? [{ slot: s, price }] : [];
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
      setCurrent(av);
      setEditing(false);
      // c'est seulement à la validation qu'on « encaisse »… et que tout devient offert
      if (cart.length) setReceipt(cart);
      else setMsg({ ok: true, text: t("Avatar enregistré ! Il te suivra dans tous les jeux.", "Avatar saved! It will follow you in every game.") });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function exportPng() {
    try {
      await downloadAvatar(av);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  const def = slotDef(slot);
  // sections : par catégorie (coiffures / tenues garçon-fille) ou par groupe du pack (visages, yeux…)
  const sections: { key: string; items: PackItem[] }[] = def.cats.length > 1
    ? def.cats.map((c) => ({ key: c, items: ITEMS[c] }))
    : (() => {
        const all = ITEMS[def.cats[0]];
        const groups = [...new Set(all.map((i) => i.group ?? ""))];
        return groups.map((g) => ({ key: g, items: all.filter((i) => (i.group ?? "") === g) }));
      })();
  const hatMaskable = !!(av.hat && HAT_MASK[av.hat]);

  if (!editing)
    return (
      <>
      <div className="card stack center avatar-show">
        {current ? (
          <AvatarView avatar={current} size="min(100%, 300px)" className="avatar-big" />
        ) : (
          <p className="muted" style={{ margin: 0 }}>{t("Tu n'as pas encore d'avatar.", "You don't have an avatar yet.")}</p>
        )}
        <div className="row avatar-actions">
          <button className="btn" onClick={startEditing}>{current ? `✏️ ${t("Modifier mon avatar", "Edit my avatar")}` : `🎨 ${t("Créer mon avatar", "Create my avatar")}`}</button>
          {current && <button className="btn secondary small" onClick={exportPng}>⬇️ PNG</button>}
        </div>
        {msg && <div className={msg.ok ? "notice small" : "error"}>{msg.text}</div>}
      </div>
      {receipt && <Receipt lines={receipt} onClose={() => setReceipt(null)} />}
      </>
    );

  return (
    <div className="avatar-editor">
      <div className="card stack center avatar-preview">
        <AvatarView avatar={av} size="min(100%, 340px)" className="avatar-big" />
        <div className="row avatar-actions">
          <button className="btn secondary small" onClick={() => set(randomAvatar())}>🎲 {t("Aléatoire", "Random")}</button>
          <button className="btn secondary small" onClick={() => set({ ...DEFAULT_AVATAR, tuck: true })}>↺ {t("Réinitialiser", "Reset")}</button>
          <button className="btn secondary small" onClick={exportPng}>⬇️ PNG</button>
        </div>
        <div className="row avatar-actions">
          <button className="btn" disabled={busy || saved} onClick={save}>
            {saved ? `✓ ${t("Enregistré", "Saved")}` : busy ? "…" : cart.length ? `💳 ${t("Valider", "Checkout")}` : `💾 ${t("Enregistrer", "Save")}`}
          </button>
          <button className="btn ghost" disabled={busy} onClick={cancel}>{saved ? t("Fermer", "Close") : t("Annuler", "Cancel")}</button>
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
      <div className="card stack avatar-parts">
        <div className="slot-tabs" role="tablist">
          {SLOTS.map((s) => (
            <button key={s.name} role="tab" aria-selected={slot === s.name} className={`${slot === s.name ? "active" : ""} ${s.optional && av[s.name] ? "filled" : ""}`} onClick={() => setSlot(s.name)}>
              <span aria-hidden>{s.icon}</span> {t(s.fr, s.en)}
            </button>
          ))}
        </div>
        {slot === "hat" && hatMaskable && (
          <label className="row small tuck">
            <input type="checkbox" checked={av.tuck !== false} onChange={(e) => set({ tuck: e.target.checked })} />
            {t("Cacher les mèches qui dépassent du chapeau", "Hide hair sticking out of the hat")}
          </label>
        )}
        {(slot === "hand_left" || slot === "hand_right") && (
          <p className="small muted" style={{ margin: 0 }}>
            {t("Gauche et droite comme tu les vois à l'écran. Chaque main peut tenir un objet différent.", "Left and right as seen on screen. Each hand can hold a different item.")}
          </p>
        )}
        {sections.map((sec) => (
          <div key={sec.key} className="stack" style={{ gap: 6 }}>
            {sections.length > 1 && GROUP_LABEL[sec.key] && <div className="small muted part-group">{t(...GROUP_LABEL[sec.key])}</div>}
            <div className="part-grid">
              {def.optional && sec === sections[0] && (
                <button className={`part ${!av[slot] ? "active" : ""}`} onClick={() => set({ [slot]: null })} title={t("Retirer", "Remove")}>
                  <span className="muted">∅</span>
                </button>
              )}
              {sec.items.map((item) => {
                const clash = conflictWith(av, slot, item.id);
                return (
                  <PartButton
                    key={item.id}
                    item={item}
                    slot={def}
                    av={av}
                    active={av[slot] === item.id}
                    clash={clash ? t(`Ne va pas avec : ${slotDef(clash).fr.toLowerCase()}`, `Doesn't fit with: ${slotDef(clash).en.toLowerCase()}`) : null}
                    onPick={() => set({ [slot]: item.id })}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {receipt && <Receipt lines={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

/** Cadre carré autour d'une zone du canevas (avec une marge), pour les vignettes. */
function focus(boxes: (Box | undefined)[], min = 96): View {
  const bs = boxes.filter(Boolean) as Box[];
  const x0 = Math.min(...bs.map((b) => b[0])), y0 = Math.min(...bs.map((b) => b[1]));
  const x1 = Math.max(...bs.map((b) => b[2])), y1 = Math.max(...bs.map((b) => b[3]));
  const side = Math.max(min, x1 - x0, y1 - y0) * 1.12;
  return [(x0 + x1) / 2 - side / 2, (y0 + y1) / 2 - side / 2, side];
}

/** Vignette d'un élément, posé sur le visage actuel quand c'est utile (yeux, nez, lunettes…). */
function thumb(slot: SlotName, item: PackItem, av: AvatarConfig): { layers: StackLayer[]; view: View } {
  const t = rawThumb(slot, item, av);
  // mêmes recalages V3.2 que l’avatar complet, pour le visage montré dans la vignette
  const faceId = slot === "face" ? item.id : av.face;
  return { ...t, layers: t.layers.map((l) => ({ ...l, transform: transformFor(l.src, faceId) })) };
}

function rawThumb(slot: SlotName, item: PackItem, av: AvatarConfig): { layers: { src: string }[]; view: View } {
  const face = findItem(av.face)?.item;
  const head = (f: PackItem | undefined) => [f?.layers.ears, f?.layers.face].filter(Boolean).map((src) => ({ src: src! }));
  const faceL = head(face);
  const L = item.layers;
  const B = item.boxes;
  switch (slot) {
    case "face":
      return { layers: head(item), view: focus([B.face, B.ears]) };
    case "hair":
      return { layers: [...(L.hair_back ? [{ src: L.hair_back }] : []), ...faceL, ...(L.hair_front ? [{ src: L.hair_front }] : [])], view: focus([B.hair_back, B.hair_front, face?.boxes.face]) };
    case "torso":
      return { layers: [{ src: BASE_LAYERS.neck }, { src: BASE_LAYERS.hands }, { src: L.torso! }], view: focus([B.torso]) };
    case "hat":
      return { layers: [...faceL, { src: L.hat! }], view: focus([B.hat, face?.boxes.face]) };
    case "hand_left":
    case "hand_right":
      return { layers: [{ src: L[slot]! }], view: focus([B[slot]], 80) };
    default: {
      const layer = (Object.keys(L) as (keyof typeof L)[])[0];
      return { layers: [...faceL, { src: L[layer]! }], view: focus([B[layer]], slot === "glasses" || slot === "face_accessory" ? 170 : 120) };
    }
  }
}

function PartButton({ item, slot, av, active, clash, onPick }: { item: PackItem; slot: Slot; av: AvatarConfig; active: boolean; clash: string | null; onPick: () => void }) {
  const { t, lang } = useLang();
  const price = priceOf(item.id);
  const { layers, view } = thumb(slot.name, item, av);
  const label = [item.label, clash, price ? (price.kind === "euros" ? euros(price.amount, lang) : t(`Gage : ${price.fr}`, `Dare: ${price.en}`)) : null].filter(Boolean).join(" · ");
  return (
    <button className={`part ${active ? "active" : ""} ${clash ? "clash" : ""}`} onClick={onPick} disabled={!!clash} title={label} aria-label={label}>
      <LayerStack layers={layers} view={view} />
      {clash && <span className="clash-tag">⚠</span>}
      {price && !clash && <span className={`price-tag ${price.kind}`}>{price.kind === "euros" ? euros(price.amount, lang) : `🎯 ${t("Gage", "Dare")}`}</span>}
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
            {typeof h.points === "number" && <span className="small gold"><b>+{h.points} pts</b></span>}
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

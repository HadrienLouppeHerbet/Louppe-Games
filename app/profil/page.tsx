"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
import type { LeaderRow } from "@/lib/points";
import { api, usePoll, useSession, type Session } from "@/lib/client";
import { useLang } from "@/lib/i18n";

/*
 * Page profil (maquette « Créateur de perso ») :
 * - « Mon perso » : l'avatar sur son piédestal, la plaque au nom de l'élève, ses points et l'écart avec la place au-dessus ;
 * - « Mes parties » : l'historique ;
 * - l'éditeur ne s'ouvre qu'avec « Modifier mon perso » : flèches ◀ ▶ pour faire défiler les choix d'une catégorie,
 *   ronds des catégories en bas, « Voir tout » pour la grille complète.
 */

type Student = NonNullable<NonNullable<Session>["student"]>;

export default function Profil() {
  const { session } = useSession();
  const { t } = useLang();
  const student = session?.student;

  if (session && student?.id) return <ProfilBody key={student.id} session={session} student={student} />;
  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <main className="container stack" style={{ maxWidth: 560 }}>
        {!session && <p className="muted pulse center">{t("Chargement…", "Loading…")}</p>}
        {session && (
          <div className="card center stack">
            <h2 style={{ margin: 0 }}>🪪 {t("Réservé aux élèves inscrits", "For registered students only")}</h2>
            <p className="muted" style={{ margin: 0 }}>
              {t("Pour créer ton avatar, déconnecte-toi puis choisis « Élève inscrit » sur la page de connexion.", "To create your avatar, log out and choose \"Registered student\" on the login page.")}
            </p>
          </div>
        )}
      </main>
    </>
  );
}

function ProfilBody({ session, student }: { session: Session; student: Student }) {
  const { t } = useLang();
  const [tab, setTab] = useState<"perso" | "parties">("perso");
  const [editing, setEditing] = useState(false);
  /** dernier avatar enregistré (null : pas encore d'avatar) */
  const [current, setCurrent] = useState<AvatarConfig | null>(student.avatar ?? null);
  const [receipt, setReceipt] = useState<CartLine[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // lien « Modifier mon avatar » de la page des jeux : /profil?edit=1 ouvre directement l'éditeur
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("edit") === "1") setEditing(true);
  }, []);

  if (editing)
    return (
      <Editor
        initial={current}
        onCancel={() => setEditing(false)}
        onSaved={(av, cart) => {
          setCurrent(av);
          setEditing(false);
          setTab("perso");
          if (cart.length) setReceipt(cart);
          else setMsg({ ok: true, text: t("Avatar enregistré ! Il te suivra dans tous les jeux.", "Avatar saved! It will follow you in every game.") });
        }}
      />
    );

  return (
    <>
      <StudentBar session={session} back={{ href: "/jeux", label: t("← Jeux", "← Games") }} />
      <ProfilTabs tab={tab} setTab={setTab} />
      <main className="container pf-main">
        {tab === "perso" ? (
          <Showcase
            student={student}
            avatar={current}
            msg={msg}
            onEdit={() => {
              setMsg(null);
              setEditing(true);
            }}
          />
        ) : (
          <History />
        )}
      </main>
      {receipt && <Receipt lines={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

/** Onglets du profil : en bas de l'écran sur ordinateur, en haut sur téléphone (la barre du bas y est celle du site). */
function ProfilTabs({ tab, setTab }: { tab: "perso" | "parties"; setTab: (t: "perso" | "parties") => void }) {
  const { t } = useLang();
  return (
      <nav className="pf-nav" aria-label={t("Profil", "Profile")}>
        <button className={tab === "perso" ? "active" : ""} aria-current={tab === "perso" ? "page" : undefined} onClick={() => setTab("perso")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
          {t("Mon perso", "My character")}
        </button>
        <button className={tab === "parties" ? "active" : ""} aria-current={tab === "parties" ? "page" : undefined} onClick={() => setTab("parties")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v16H5z" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>
          {t("Mes parties", "My games")}
        </button>
        <Link href="/classement">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></svg>
          {t("Classement", "Leaderboard")}
        </Link>
      </nav>
  );
}

/** Mes points et l'écart avec l'élève juste au-dessus dans ma classe. */
function useMyRank(studentId: string) {
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    api<{ rows: LeaderRow[] }>("/api/classement").then((d) => setRows(d.rows), () => setRows([]));
  }, []);
  return useMemo(() => {
    if (!rows) return null;
    const me = rows.find((r) => r.id === studentId);
    if (!me) return { pts: 0, rank: null as number | null, size: 0, nextGap: null as number | null, nextPts: null as number | null };
    const mates = rows.filter((r) => r.classe === me.classe).sort((a, b) => b.total - a.total);
    const rank = mates.filter((r) => r.total > me.total).length + 1;
    const above = mates.filter((r) => r.total > me.total).at(-1);
    return { pts: me.total, rank, size: mates.length, nextGap: above ? above.total - me.total : null, nextPts: above?.total ?? null };
  }, [rows, studentId]);
}

function Showcase({ student, avatar, msg, onEdit }: { student: Student; avatar: AvatarConfig | null; msg: { ok: boolean; text: string } | null; onEdit: () => void }) {
  const { t, lang } = useLang();
  const r = useMyRank(student.id!);
  const [err, setErr] = useState<string | null>(null);
  const ordinal = (n: number) => (lang === "fr" ? (n === 1 ? "1re" : `${n}e`) : `#${n}`);

  return (
    <div className="pf-show">
      <div className="pf-credit">💰 {t("Crédit", "Credit")} : <b>{euros(0, lang)}</b></div>
      <div className="pf-stage">
        <div className="pf-pedestal" aria-hidden="true" />
        {avatar ? (
          <div className="pf-figure"><AvatarView avatar={avatar} size="100%" /></div>
        ) : (
          <div className="pf-figure pf-empty">?</div>
        )}
      </div>
      <div className="pf-plate"><h1>{student.name}</h1></div>
      <div className="pf-sub">
        {student.classe}
        {r?.rank && <> · {t(`${ordinal(r.rank)} de la classe`, `${ordinal(r.rank)} in class`)}</>}
      </div>

      {r && (
        <div className="pf-points">
          <div className="row between">
            <b className="gold">{r.pts} pts</b>
            <span className="small muted">
              {r.rank === null
                ? t("Joue une partie à plusieurs pour gagner tes premiers points", "Play a multiplayer game to earn your first points")
                : r.nextGap === null
                  ? t("Tu es en tête de ta classe !", "You lead your class!")
                  : t(`encore ${r.nextGap} pts pour la ${ordinal(r.rank - 1)} place`, `${r.nextGap} pts to reach ${ordinal(r.rank - 1)}`)}
            </span>
          </div>
          <div className="pf-bar"><div style={{ width: `${r.nextPts ? Math.max(4, Math.round((r.pts / r.nextPts) * 100)) : r.rank ? 100 : 0}%` }} /></div>
        </div>
      )}

      <div className="pf-actions">
        <button className="btn" onClick={onEdit}>{avatar ? `✏️ ${t("Modifier mon perso", "Edit my character")}` : `🎨 ${t("Créer mon perso", "Create my character")}`}</button>
        {avatar && (
          <button
            className="btn secondary pf-icon"
            aria-label={t("Télécharger en PNG", "Download as PNG")}
            title={t("Télécharger en PNG", "Download as PNG")}
            onClick={() => downloadAvatar(avatar).catch((e: Error) => setErr(e.message))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" /></svg>
          </button>
        )}
      </div>
      {msg && <div className={msg.ok ? "notice small" : "error"}>{msg.text}</div>}
      {err && <div className="error">{err}</div>}

      <PasswordCard />
      <p className="small muted center" style={{ margin: 0 }}>
        {t("Pour consulter, corriger ou supprimer tes données, demande à ton formateur.", "To see, correct or delete your data, ask your teacher.")}
      </p>
      <LegalLinks />
    </div>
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

type Option = { item: PackItem | null; section: string };

/** Les choix d'une catégorie, dans l'ordre de la grille (« rien » d'abord pour les accessoires). */
function optionsOf(slot: SlotName): Option[] {
  const def = slotDef(slot);
  const opts: Option[] = def.optional ? [{ item: null, section: "" }] : [];
  for (const c of def.cats) for (const item of ITEMS[c]) opts.push({ item, section: def.cats.length > 1 ? c : item.group ?? "" });
  return opts;
}

function Editor({ initial, onCancel, onSaved }: { initial: AvatarConfig | null; onCancel: () => void; onSaved: (av: AvatarConfig, cart: CartLine[]) => void }) {
  const { t, lang } = useLang();
  // premier avatar : on part d'un avatar au hasard plutôt que toujours le même
  const [av, setAv] = useState<AvatarConfig>(() => initial ?? randomAvatar());
  /** dernier avatar enregistré : ses éléments « payants » sont déjà « achetés » */
  const owned = initial ?? {};
  const [slot, setSlot] = useState<SlotName>("face");
  const [grid, setGrid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = !initial || JSON.stringify(av) !== JSON.stringify(initial);

  const set = (patch: AvatarConfig) => {
    setAv((a) => ({ ...a, ...patch }));
    setMsg(null);
  };

  // prévient avant de quitter sans enregistrer
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // panier : les éléments « payants » choisis depuis le dernier enregistrement
  const cart: CartLine[] = SLOTS.flatMap((s) => {
    const id = av[s.name];
    const price = id ? priceOf(id) : null;
    return id && price && owned[s.name] !== id ? [{ slot: s, price }] : [];
  });
  const total = cart.reduce((a, l) => a + (l.price.kind === "euros" ? l.price.amount : 0), 0);
  const gages = cart.filter((l) => l.price.kind === "gage").length;

  const def = slotDef(slot);
  const options = useMemo(() => optionsOf(slot), [slot]);
  const index = Math.max(0, options.findIndex((o) => (o.item?.id ?? null) === (av[slot] ?? null)));
  const cur = options[index];
  const price = cur.item ? priceOf(cur.item.id) : null;
  const hatMaskable = !!(av.hat && HAT_MASK[av.hat]);

  /** ◀ ▶ : choix précédent / suivant, en sautant ceux qui ne vont pas avec le reste */
  function step(dir: 1 | -1) {
    for (let k = 1; k <= options.length; k++) {
      const o = options[(index + dir * k + options.length * k) % options.length];
      if (!conflictWith(av, slot, o.item?.id ?? null)) return set({ [slot]: o.item?.id ?? null });
    }
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/profil", { body: { action: "avatar", avatar: av } });
      onSaved(av, cart);
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  }

  const sectionLabel = cur.item ? GROUP_LABEL[cur.section] : null;
  const sections = [...new Set(options.filter((o) => o.item).map((o) => o.section))].map((key) => ({ key, items: options.filter((o) => o.item && o.section === key).map((o) => o.item!) }));

  return (
    <div className="pf-edit">
      <header className="pf-edit-top">
        <button className="btn ghost small" onClick={onCancel} disabled={busy}>{t("Annuler", "Cancel")}</button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn ghost pf-round" onClick={() => set({ ...DEFAULT_AVATAR, tuck: true })} aria-label={t("Réinitialiser", "Reset")} title={t("Réinitialiser", "Reset")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2" /><path d="M4 4v5h5" /></svg>
          </button>
          <button className="btn ghost pf-round" onClick={() => set(randomAvatar())} aria-label={t("Aléatoire", "Random")} title={t("Aléatoire", "Random")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9" r="1" /><circle cx="15" cy="15" r="1" /><circle cx="15" cy="9" r="1" /><circle cx="9" cy="15" r="1" /></svg>
          </button>
        </div>
      </header>

      <div className="pf-edit-title">
        <button className="pf-title-btn" onClick={() => setGrid(true)} title={t("Voir tous les choix", "See all choices")}>
          {t(def.fr, def.en)} <span aria-hidden="true">▾</span>
        </button>
        <div className="small muted">
          {sectionLabel ? `${t(...sectionLabel)} · ` : ""}
          {cur.item ? cur.item.label : t("Aucun", "None")} · {index + 1} / {options.length}
          {price && <> · <b className={price.kind === "euros" ? "gold" : "gage-text"}>{price.kind === "euros" ? euros(price.amount, lang) : `🎯 ${t(price.fr, price.en)}`}</b></>}
        </div>
      </div>

      <div className="pf-stage pf-stage-edit">
        <div className="pf-pedestal" aria-hidden="true" />
        <div className="pf-figure"><AvatarView avatar={av} size="100%" /></div>
        <button className="pf-arrow left" onClick={() => step(-1)} aria-label={t("Choix précédent", "Previous choice")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button className="pf-arrow right" onClick={() => step(1)} aria-label={t("Choix suivant", "Next choice")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      <div className="pf-progress" aria-hidden="true"><div style={{ width: `${((index + 1) / options.length) * 100}%` }} /></div>

      {slot === "hat" && hatMaskable && (
        <label className="row small tuck pf-note">
          <input type="checkbox" checked={av.tuck !== false} onChange={(e) => set({ tuck: e.target.checked })} />
          {t("Cacher les mèches qui dépassent du chapeau", "Hide hair sticking out of the hat")}
        </label>
      )}
      {(slot === "hand_left" || slot === "hand_right") && (
        <p className="small muted pf-note">{t("Gauche et droite comme tu les vois à l'écran.", "Left and right as seen on screen.")}</p>
      )}

      <nav className="pf-cats" aria-label={t("Catégories", "Categories")}>
        {SLOTS.map((s) => {
          const it = findItem(av[s.name])?.item;
          const th = it ? thumb(s.name, it, av) : null;
          return (
            <button key={s.name} className={`pf-cat ${slot === s.name ? "active" : ""}`} aria-pressed={slot === s.name} onClick={() => setSlot(s.name)}>
              <span className="pf-cat-thumb">{th ? <LayerStack layers={th.layers} view={th.view} /> : <span aria-hidden="true">+</span>}</span>
              {t(s.fr, s.en)}
            </button>
          );
        })}
      </nav>

      <footer className="pf-edit-foot">
        <div className="small muted" style={{ flex: 1, lineHeight: 1.3 }}>
          {cart.length > 0 ? (
            <>
              🛒 {cart.length} {t(cart.length > 1 ? "articles" : "article", cart.length > 1 ? "items" : "item")}
              <br />
              <b className="gold">{[total > 0 ? euros(total, lang) : null, gages > 0 ? `${gages} ${t(gages > 1 ? "gages" : "gage", gages > 1 ? "dares" : "dare")}` : null].filter(Boolean).join(" + ")}</b>
            </>
          ) : dirty ? t("Pense à enregistrer.", "Don't forget to save.") : t("Aucun changement.", "No changes.")}
        </div>
        <button className="btn" disabled={busy || !dirty} onClick={save}>
          {busy ? "…" : cart.length ? `💳 ${t("Valider", "Checkout")}` : `💾 ${t("Enregistrer", "Save")}`}
        </button>
      </footer>
      {msg && <div className="error pf-note">{msg}</div>}

      {grid && (
        <Modal title={t(def.fr, def.en)} onClose={() => setGrid(false)}>
          {sections.map((sec, si) => (
            <div key={sec.key} className="stack" style={{ gap: 6 }}>
              {sections.length > 1 && GROUP_LABEL[sec.key] && <div className="small muted part-group">{t(...GROUP_LABEL[sec.key])}</div>}
              <div className="part-grid">
                {def.optional && si === 0 && (
                  <button className={`part ${!av[slot] ? "active" : ""}`} onClick={() => { set({ [slot]: null }); setGrid(false); }} title={t("Retirer", "Remove")}>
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
                      onPick={() => { set({ [slot]: item.id }); setGrid(false); }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </Modal>
      )}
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

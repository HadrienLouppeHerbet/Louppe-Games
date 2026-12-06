"use client";
/**
 * Déroulé de la manche sur téléphone, quand aucun écran de classe n'est projeté :
 * la liste « qui joue quand » (1er, 2e, 3e passage), où l'on pose ses cartes pendant la programmation,
 * puis où chaque carte révélée devient une ligne de récit. Son tour s'ouvre avec le bouton « Révéler ».
 */
import { useState, type ReactNode } from "react";
import { Avatar, CARD_IMG, CardChip, cardName, cardText, playOrder } from "@/components/train/Train";
import { cardUrl } from "@/lib/train/sprites";
import type { Card, RoomView } from "@/lib/train/logic";
import { useLang } from "@/lib/i18n";

type Act = (b: Record<string, unknown>) => Promise<void>;
type Row = { playerId: string; pass: number; step: number | null };

export function RoundFeed({ room, act, reveal }: { room: RoomView; act: Act; reveal: ReactNode }) {
  const { t, lang } = useLang();
  const planning = room.phase === "planning";
  const meId = room.me?.id ?? null;
  const me = room.players.find((p) => p.id === meId);
  const canPlan = planning && !!me && me.status !== "eliminated" && !room.me?.plan;
  const [plan, setPlan] = useState<Card[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = room.planSize;
  const myPlan: (Card | null)[] = room.me?.plan ?? (canPlan ? plan : []);

  // les lignes, passage par passage
  const passes: Row[][] = Array.from({ length: n }, () => []);
  if (room.phase === "resolving") room.steps.forEach((s, i) => passes[s.pass]?.push({ playerId: s.playerId, pass: s.pass, step: i }));
  else for (let pass = 0; pass < n; pass++) for (const p of playOrder(room)) passes[pass].push({ playerId: p.id, pass, step: null });

  const toggle = (c: Card) => setPlan((p) => (p.includes(c) ? p.filter((x) => x !== c) : p.length < n ? [...p, c] : p));
  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      await act({ action: "program", plan });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const ready = room.players.filter((p) => p.status !== "eliminated" && p.ready).length;
  const total = room.players.filter((p) => p.status !== "eliminated").length;

  return (
    <div className="card feed stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{t("Déroulé de la manche", "Round timeline")}</h2>
        <span className="small muted">
          {planning ? t(`${ready} / ${total} prêts`, `${ready} / ${total} ready`) : t(`Carte ${Math.min(room.stepIndex + (room.turn ? 1 : 0), room.stepCount)} / ${room.stepCount}`, `Card ${Math.min(room.stepIndex + (room.turn ? 1 : 0), room.stepCount)} / ${room.stepCount}`)}
        </span>
      </div>
      {passes.map((rows, pass) => (
        <div key={pass} className="feed-pass">
          <div className="feed-pass-title">{t(pass === 0 ? "1er passage" : `${pass + 1}e passage`, `Pass ${pass + 1}`)}</div>
          {rows.map((row) => {
            const p = room.players.find((x) => x.id === row.playerId);
            if (!p) return null;
            const mine = row.playerId === meId;
            const isTurn = room.turn != null && row.step === room.stepIndex;
            const done = row.step != null && row.step < room.stepIndex;
            const shown = p.shown?.[row.pass] ?? null;
            if (isTurn && mine) return <div key={row.pass + p.id} className="feed-row feed-mine-turn">{reveal}</div>;
            const lines = done ? room.log.filter((l) => l.round === room.round && l.step === row.step).map((l) => (lang === "fr" ? l.text : l.textEn ?? l.text)) : [];
            return (
              <div key={row.pass + p.id} className={`feed-row ${mine ? "mine" : ""} ${isTurn ? "turn" : ""} ${done ? "done" : ""}`}>
                <Avatar char={p.avatar} size={30} />
                <div className="feed-text">
                  <b>{mine ? t("Toi", "You") : p.name}</b>
                  {done && <span>{lines.length ? lines.join(" ") : shown ? cardName(shown, lang) : ""}</span>}
                  {isTurn && <span className="pulse">{t("révèle sa carte…", "is revealing a card…")}</span>}
                  {planning && !mine && !p.ready && <span className="muted">{t("réfléchit…", "is thinking…")}</span>}
                </div>
                {done && shown ? (
                  <CardChip card={shown} />
                ) : mine && myPlan[row.pass] ? (
                  <span className="feed-own">{cardName(myPlan[row.pass]!, lang)}<CardChip card={myPlan[row.pass]} /></span>
                ) : mine && canPlan ? (
                  <span className="feed-empty">{t("à choisir", "to pick")}</span>
                ) : planning && !p.ready ? null : (
                  <CardChip card={null} />
                )}
              </div>
            );
          })}
        </div>
      ))}

      {canPlan && (
        <>
          <div className="feed-hand">
            {room.hand.map((c) => {
              const pos = plan.indexOf(c);
              return (
                <button key={c} type="button" className={`feed-card ${pos >= 0 ? "picked" : ""}`} onClick={() => toggle(c)} title={`${cardName(c, lang)} — ${cardText(c, lang)}`}>
                  {pos >= 0 && <span className="order-badge">{pos + 1}</span>}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cardUrl(CARD_IMG[c])} alt="" />
                  <span>{cardName(c, lang)}</span>
                </button>
              );
            })}
          </div>
          {err && <div className="error">{err}</div>}
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={plan.length !== n || busy} onClick={submit}>🔒 {t("Valider mon programme", "Lock my program")}</button>
        </>
      )}
      {planning && room.me?.plan && <div className="muted small pulse center">{t("Programme verrouillé. En attente des autres bandits…", "Program locked. Waiting for the other bandits…")}</div>}
    </div>
  );
}

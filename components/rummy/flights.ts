"use client";
/** Rami : animations des cartes (pioche, défausse, donne), partagées par l'écran de table et la vue spectateur. */
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { RoomView } from "@/lib/rummy/logic";

const FLY_MS = 650;
const EASE = "cubic-bezier(.2,.75,.25,1)";
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** La carte (déjà à sa place) arrive en volant depuis `from`. */
function flyIn(el: HTMLElement | null | undefined, from: DOMRect | undefined, delay = 0) {
  if (!el || !from) return;
  const a = center(from), b = center(el.getBoundingClientRect());
  el.animate(
    [
      { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) rotate(-10deg) scale(.85)`, opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: "none", opacity: 1 },
    ],
    { duration: FLY_MS, delay, easing: EASE, fill: "backwards" },
  );
}

/** Un dos de carte vole de `from` vers `to` (carte prise par un adversaire). */
function flyBack(from: DOMRect | undefined, to: DOMRect | undefined, delay = 0) {
  if (!from || !to) return;
  const el = document.createElement("div");
  el.className = "pcard back card-flyer";
  el.innerHTML = '<span class="st">👑</span>';
  const r = from;
  Object.assign(el.style, { left: `${r.left + r.width / 2 - 29}px`, top: `${r.top + r.height / 2 - 42}px` });
  document.body.appendChild(el);
  const a = center(from), b = center(to);
  el.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) rotate(12deg) scale(.6)`, opacity: 0 },
    ],
    { duration: FLY_MS, delay, easing: EASE, fill: "both" },
  ).onfinish = () => el.remove();
}

/**
 * Anime les mouvements de cartes en comparant l'état précédent et l'état actuel :
 * mes cartes piochées volent vers ma main, ma défausse vole vers la défausse,
 * les cartes des adversaires partent de / arrivent depuis la ligne « C'est au tour de… ».
 */
export function useCardFlights(room: RoomView, hand: number[], refs: { deck: RefObject<HTMLDivElement | null>; pile: RefObject<HTMLDivElement | null>; turn: RefObject<HTMLDivElement | null>; hand: RefObject<HTMLDivElement | null> }) {
  const prev = useRef<{ hand: number[]; top: number | null; deck: number; round: number; phase: string; rects: Map<number, DOMRect>; turn?: DOMRect } | null>(null);
  useLayoutEffect(() => {
    const p = prev.current;
    const box = refs.hand.current;
    const rects = new Map<number, DOMRect>();
    box?.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => rects.set(Number(el.dataset.card), el.getBoundingClientRect()));
    const turnR = refs.turn.current?.getBoundingClientRect();
    prev.current = { hand: [...hand], top: room.discardTop, deck: room.deckCount, round: room.round, phase: room.phase, rects, turn: turnR };
    if (!p || p.phase === "lobby" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (p.hand.join() === hand.join() && p.top === room.discardTop && p.deck === room.deckCount) return;

    const deckR = refs.deck.current?.getBoundingClientRect();
    const pileR = refs.pile.current?.getBoundingClientRect();
    const pileCard = refs.pile.current?.querySelector<HTMLElement>(".pcard, .rm-card");
    const slot = (id: number) => box?.querySelector<HTMLElement>(`[data-card="${id}"]`);
    const before = new Set(p.hand);
    const added = hand.filter((id) => !before.has(id));
    const removed = p.hand.filter((id) => !hand.includes(id));
    const oppFrom = turnR ?? p.turn;

    // nouvelle manche : la donne, carte par carte, puis la première carte de la défausse
    if (room.round !== p.round) {
      added.forEach((id, k) => flyIn(slot(id), deckR, k * 110));
      if (room.discardTop !== null) flyIn(pileCard, deckR, added.length * 110);
      return;
    }
    // mes cartes piochées
    for (const id of added) flyIn(slot(id), id === p.top ? pileR : deckR);
    if (room.discardTop === p.top) {
      // un adversaire pioche (sans défausser encore)
      if (!added.length && room.deckCount < p.deck) flyBack(deckR, oppFrom);
      return;
    }
    if (room.discardTop !== null && removed.includes(room.discardTop)) {
      // ma défausse
      flyIn(pileCard, p.rects.get(room.discardTop));
    } else if (added.includes(p.top ?? -1)) {
      // j'ai pris la défausse : la carte du dessous apparaît simplement
    } else if (!added.length) {
      const drewDeck = room.deckCount < p.deck;
      // un adversaire (ou un robot, qui joue tout son tour d'un coup) pioche puis défausse
      if (drewDeck) flyBack(deckR, oppFrom);
      const tookDiscard = !drewDeck && p.phase === "draw" && room.phase === "discard";
      if (tookDiscard) flyBack(pileR, oppFrom);
      else flyIn(pileCard, oppFrom, drewDeck ? FLY_MS * 0.8 : 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand.join(), room.discardTop, room.deckCount, room.round, room.phase]);
}


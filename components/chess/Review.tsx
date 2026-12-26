"use client";
/** Bilan d'une partie (lib/chess/review.ts) : résumé avec conseils, commentaire du coup affiché, courbe de l'avantage. */
import { useState } from "react";
import { isBad, KINDS, type Kind, type MateLine, type Review, type Reviewed, type Side } from "@/lib/chess/review";
import { useLang } from "@/lib/i18n";

/** lignes du tableau : les noms proches sont regroupés, la partie se lit d'un coup d'œil */
const ROWS: { kinds: Kind[]; fr: string; en: string }[] = [
  { kinds: ["best", "great"], fr: "Meilleurs coups", en: "Best moves" },
  { kinds: ["excellent", "good", "book", "forced"], fr: "Bons coups", en: "Good moves" },
  { kinds: ["inaccuracy"], fr: "Imprécisions", en: "Inaccuracies" },
  { kinds: ["mistake"], fr: "Erreurs", en: "Mistakes" },
  { kinds: ["blunder"], fr: "Gaffes", en: "Blunders" },
];
const Sign = ({ kind }: { kind: Kind }) => <em className={"ch-sign k-" + kind} aria-hidden="true">{KINDS[kind].sign}</em>;

export function Summary({ report, names, mine, solo, side, setSide, show }: { report: Review; names: [string, string]; mine: Side | null; solo?: boolean; side: Side; setSide: (s: Side) => void; show: (ply: number) => void }) {
  const { t } = useLang();
  const count = (s: Side, kinds: Kind[]) => report.moves.filter((m) => m.side === s && kinds.includes(m.kind)).length;
  const name = names[side === "w" ? 0 : 1], you = side === mine;
  const advice = report.advice[side], strengths = report.strengths[side];
  return (
    <div className="card stack ch-sum">
      <table>
        <thead>
          <tr><td />{(["w", "b"] as const).map((s, i) => <th key={s} scope="col"><i data-black={s === "b"} /> {names[i]}</th>)}</tr>
        </thead>
        <tbody>
          <tr className="ch-acc"><th scope="row">{t("Précision", "Accuracy")}</th>{(["w", "b"] as const).map((s) => <td key={s}><b>{report.accuracy[s]}</b> <small>/ 100</small></td>)}</tr>
          {ROWS.map((r) => <tr key={r.fr}><th scope="row"><Sign kind={r.kinds[0]} /> {t(r.fr, r.en)}</th><td>{count("w", r.kinds)}</td><td>{count("b", r.kinds)}</td></tr>)}
        </tbody>
      </table>
      {report.opening && <p className="small" style={{ margin: 0 }}>♟ {t("Ouverture", "Opening")} : <b>{t(report.opening.fr, report.opening.en)}</b></p>}
      {!(solo && mine) && (
        <div className="rl-tabs" role="tablist" aria-label={t("Conseils pour", "Tips for")}>
          {(["w", "b"] as const).map((s, i) => <button key={s} type="button" role="tab" aria-selected={side === s} className={side === s ? "active" : ""} onClick={() => setSide(s)}>{s === mine ? t("Mes conseils", "My tips") : t(`Conseils pour ${names[i]}`, `Tips for ${names[i]}`)}</button>)}
        </div>
      )}
      {strengths.length > 0 && <div>
        <h3>👏 {you ? t("Tes points forts", "Your strengths") : t(`Bravo ${name} !`, `Well done ${name}!`)}</h3>
        <ul className="ch-good">{strengths.map((s) => <li key={s.fr}>{t(s.fr, s.en)}</li>)}</ul>
      </div>}
      <div>
        <h3>🎯 {you ? t("Tes points à améliorer", "What to improve") : t("Points à améliorer", "What to improve")}</h3>
        {advice.length === 0 && <p style={{ margin: 0 }}>{t("Rien à signaler, belle partie !", "Nothing to report, great game!")}</p>}
        <ol className="ch-advice">{advice.map((a) => (
          <li key={a.title.fr}><b>{t(a.title.fr, a.title.en)}</b><span>{t(a.text.fr, a.text.en)}</span>
            {a.plies.length > 0 && <div>{a.plies.slice(0, 3).map((n) => <button key={n} type="button" className="btn secondary small" onClick={() => show(n)}><Sign kind={report.moves[n - 1].kind} /> {t("Voir le coup", "See move")} {Math.ceil(n / 2)}</button>)}</div>}
          </li>
        ))}</ol>
      </div>
      <p className="small muted ch-credit">{t("Analyse faite sur ton appareil par", "Analysed on your device by")} <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">Stockfish 19</a>, {t("logiciel libre", "free software")} (<a href="/chess/stockfish/Copying.txt" target="_blank">{t("licence GPL", "GPL licence")}</a>).</p>
    </div>
  );
}

export function Comment({ move, name, mine, onMate }: { move?: Reviewed; name: string; mine: boolean; onMate: () => void }) {
  const { t } = useLang();
  return (
    <div className="card ch-comment" aria-live="polite">
      {!move ? <span className="muted">{t("Avance coup par coup : chaque coup est expliqué ici.", "Step through the game: every move is explained here.")}</span> : <>
        <b><Sign kind={move.kind} /> {t(KINDS[move.kind].fr, KINDS[move.kind].en)}</b>
        <span>{mine ? t(move.you.fr, move.you.en) : `${name} ${t(move.other.fr, move.other.en)}`}</span>
        {move.best && <span className="ch-better"><i aria-hidden="true">➜</i> {isBad(move.kind) && t("Mieux :", "Better:")} <b>{t(move.best.text.fr, move.best.text.en)}</b></span>}
        {move.mate && <button type="button" className="btn small" onClick={onMate}>▶ {t(`Voir le mat en ${move.mate.n} coup${move.mate.n > 1 ? "s" : ""}`, `See the mate in ${move.mate.n}`)}</button>}
      </>}
    </div>
  );
}

/** Mat manqué ou laissé, joué sur l'échiquier à la place de la partie : `step` coups déjà joués. */
export function MatePanel({ line, played, first, step, go, close }: { line: MateLine; played: string; /** numéro du premier demi-coup de la suite, à partir de 0 */ first: number; step: number; go: (n: number) => void; close: () => void }) {
  const { t } = useLang();
  const total = line.moves.length, now = line.moves[step - 1], white = (first + step - 1) % 2 === 0;
  return (
    <div className="card ch-comment ch-mate">
      <b>♚ {t(`Mat en ${line.n} coup${line.n > 1 ? "s" : ""}`, `Mate in ${line.n}`)}</b>
      <span role="status">{!now ? (line.skip ? t(`Après ${played}, voici la suite.`, `After ${played}, here is what follows.`) : t(`Au lieu de ${played}, voici la suite.`, `Instead of ${played}, here is what follows.`))
        : <>{white ? t("Blancs", "White") : t("Noirs", "Black")} : <b>{t(now.text.fr, now.text.en)}</b>{step === total ? t(", échec et mat !", ", checkmate!") : now.san.endsWith("+") ? t(", échec", ", check") : ""}</>}</span>
      <div className="ch-replay-moves">{line.moves.map((m, i) => (
        <span key={i}>{(first + i) % 2 === 0 ? <i>{(first + i) / 2 + 1}.</i> : i === 0 && <i>{(first + 1) / 2}…</i>}
          <button type="button" className={step === i + 1 ? "active" : ""} aria-current={step === i + 1 ? "step" : undefined} onClick={() => go(i + 1)}>{m.san}</button></span>
      ))}</div>
      <div className="ch-replay-steps">
        <button type="button" className="btn secondary small" disabled={!step} onClick={() => go(step - 1)} aria-label={t("Coup précédent du mat", "Previous move of the mate")}>◀</button>
        <b>{step} / {total}</b>
        <button type="button" className="btn secondary small" disabled={step === total} onClick={() => go(step + 1)} aria-label={t("Coup suivant du mat", "Next move of the mate")}>▶</button>
        <button type="button" className="btn secondary small" onClick={close}>✕ {t("Revenir à la partie", "Back to the game")}</button>
      </div>
    </div>
  );
}

/** Courbe : chances de gagner des blancs après chaque coup (partie claire : blancs, partie sombre : noirs). Toucher va au coup. */
export function Graph({ report, ply, go }: { report: Review; ply: number; go: (n: number) => void }) {
  const { t } = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const g = report.graph, last = g.length - 1, x = (i: number) => (i / last) * 100;
  const at = (e: React.PointerEvent | React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last))); };
  const line = g.map((v, i) => `${x(i)} ${100 - v}`).join("L"), seen = hover ?? ply, w = Math.round(g[seen]);
  return (
    <figure className="card ch-graph">
      <figcaption><b>{t("Qui avait l'avantage ?", "Who was ahead?")}</b>
        <span className="small"><i /> {t("Blancs", "White")} {w} % · <i data-black /> {t("Noirs", "Black")} {100 - w} %{seen > 0 && <> · {t("coup", "move")} {Math.ceil(seen / 2)}</>}</span></figcaption>
      <div className="ch-plot" role="img" aria-label={t(`Chances de gagner après chaque coup. À la fin : blancs ${Math.round(g[last])} %.`, `Winning chances after each move. At the end: white ${Math.round(g[last])}%.`)}
        onPointerMove={(e) => setHover(at(e))} onPointerLeave={() => setHover(null)} onClick={(e) => go(at(e))}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 100L${line}L100 100Z`} className="area" /><path d="M0 50H100" className="mid" /><path d={`M${line}`} className="line" />
        </svg>
        <span className="at" style={{ left: `${x(seen)}%` }} />
        {report.moves.map((m, i) => (m.kind === "blunder" || m.kind === "mistake") && <span key={i} className={"dot k-" + m.kind} style={{ left: `${x(i + 1)}%`, top: `${100 - g[i + 1]}%` }} />)}
      </div>
    </figure>
  );
}

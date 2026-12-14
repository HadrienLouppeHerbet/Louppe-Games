import type { Color, PieceSymbol } from "chess.js";

export const names = { k: "Roi lion", q: "Dame renarde", r: "Tour ourse", b: "Fou hibou", n: "Cavalier cheval", p: "Pion souris" };

export default function Piece({ type, color }: { type: PieceSymbol; color: Color }) {
  const dark = color === "b";
  const ink = "#2b1922", coat = dark ? "#293251" : "#ffefd0", shade = dark ? "#161b36" : "#d59e62";
  const trim = dark ? "#91cfff" : "#ffbc3d", fur = dark ? "#546486" : "#fff8e6";
  const small = type === "p";
  return <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <g transform={small ? "translate(10 20) scale(.8)" : undefined} stroke={ink} strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" fill={coat}>
      <path d="M32 55 Q37 70 21 81 L79 81 Q63 70 68 55Z" fill={shade}/>
      <path d="M20 79 H80 L87 91 Q51 97 13 91Z"/>
      <path d="M25 85 H75" stroke={trim} strokeWidth="5"/>
      {type === "n" ? <>
        <path d="M22 78 Q34 60 59 51 L43 48 L28 60 Q9 60 14 43 L35 19 L32 6 L49 14 Q83 10 87 69 L76 63 L80 78Z"/>
        <path d="M56 16 Q80 19 87 69 L74 58 L70 64 Q69 30 56 16Z" fill={trim}/>
        <path d="M23 37 L36 49 M41 46 Q56 47 60 37" fill="none" stroke={shade} strokeWidth="5"/>
        <circle cx="43" cy="30" r="4" fill={ink} stroke={trim} strokeWidth="2"/>
        <path d="M20 47 l2 1 M41 74 L61 60" fill="none"/>
      </> : <>
        {type === "k" && <path fill={shade} d="M50 12 L66 22 L83 21 L82 37 L92 52 L80 63 L74 77 L50 73 L26 77 L20 63 L8 52 L18 37 L17 21 L34 22Z"/>}
        {(type === "p" || type === "r" || type === "k") && [25,75].map(x =>
          <g key={x}><circle cx={x} cy="35" r={small ? 20 : 13}/><circle cx={x} cy="35" r={small ? 12 : 7} stroke="none" fill={dark ? "#c18794" : "#f4a38c"}/></g>)}
        {(type === "q" || type === "b") && <path d="M20 47 L12 14 L42 32 H58 L88 14 L80 47Z" fill={shade}/>}
        <path d={type === "q" ? "M17 46 Q44 12 83 46 L89 54 L50 77 L11 54Z" : "M18 53 Q18 25 50 25 Q82 25 82 53 Q82 74 50 74 Q18 74 18 53Z"}/>
        {type === "b" ? <>
          {[35,65].map(x => <g key={x}><circle cx={x} cy="51" r="15" fill={trim}/><circle cx={x} cy="51" r="8" fill={ink}/><circle cx={x-3} cy="48" r="3" fill="white" stroke="none"/></g>)}
          <path d="M43 62 L50 71 L57 62Z" fill={trim}/>
          <path d="M31 34 Q33 14 50 4 Q67 14 69 34Z"/><path d="M45 25 L58 12" stroke={trim} strokeWidth="6"/>
        </> : <>
          <path d={type === "q" ? "M17 53 Q32 51 50 61 Q68 51 83 53 L50 74Z" : "M30 63 Q50 39 70 63 Q67 73 50 73 Q33 73 30 63Z"} stroke="none" fill={fur}/>
          {[35,65].map(x => <g key={x}><ellipse cx={x} cy="49" rx="5" ry="6.5" fill={ink} stroke={fur} strokeWidth="1.5"/><circle cx={x-1} cy="47" r="1.8" fill="white" stroke="none"/></g>)}
          <path d="M44 58 H56 Q50 67 44 58Z" fill={ink}/>
          <path d="M42 65 Q46 69 50 64 Q54 69 58 65" fill="none" strokeWidth="2.4"/>
          {small && <path d="M27 58 L11 55 M27 63 L12 67 M73 58 L89 55 M73 63 L88 67" strokeWidth="2.6"/>}
          {type === "r" && <path d="M22 34 L18 9 H31 V18 H43 V9 H57 V18 H69 V9 H82 L78 34Z"/>}
          {type === "k" && <><path d="M31 34 L26 18 L43 24 L50 15 L57 24 L74 18 L69 34Z" fill={trim}/><path d="M50 4 V20 M43 10 H57" stroke={ink} strokeWidth="8"/><path d="M50 4 V20 M43 10 H57" stroke={trim} strokeWidth="4"/></>}
          {type === "q" && <g fill={trim}><path d="M30 34 L23 14 L38 24 L50 8 L62 24 L77 14 L70 34Z"/>{[23,50,77].map(x => <circle key={x} cx={x} cy={x===50?8:14} r="4"/>)}</g>}
          {["r","q","k"].includes(type) && <path d="M30 30 H70" stroke={type === "r" ? trim : shade} strokeWidth="4"/>}
        </>}
      </>}
    </g>
  </svg>;
}


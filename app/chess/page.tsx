"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RoomList } from "@/components/common";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import Piece, { names } from "@/components/chess/Piece";
import { useChessSet } from "@/components/chess/chessSet";
import type { PieceSymbol } from "chess.js";

export default function Menu() {
  const { t } = useLang();
  // couleur de celui qui crée la salle (1re partie ; ensuite les couleurs s'échangent)
  const [color, setColor] = useState<"w" | "b">("w");
  const extra = () => ({ body: { hostColor: color }, node: <>
    <ColorPick color={color} onPick={setColor}/>
    <div className="small muted">{t("Les blancs commencent. Si vous rejouez, les couleurs s'échangent.","White moves first. If you play again, colors swap.")}</div>
  </> });
  return <RoomList slug="chess" hosting={{min:2,max:2,def:2,extra}} solo={<Solo/>}
    rules={<Rules/>} extra={<Link className="btn ghost small" href="/chess/parties">🎬 {t("Visionnage", "Replays")}</Link>}/>;
}

function ColorPick({color,onPick}: {color: "w" | "b"; onPick: (c: "w" | "b") => void}) {
  const { t } = useLang();
  return <>
    <div className="rl-label">{t("Ta couleur","Your color")}</div>
    <div className="rl-chips" role="radiogroup" aria-label={t("Ta couleur","Your color")}>
      {(["w","b"] as const).map(c => <button key={c} type="button" role="radio" aria-checked={color===c} className={color===c ? "active" : ""} onClick={()=>onPick(c)}>
        <span style={{display:"inline-block",width:40,verticalAlign:"middle",marginRight:8}}><Piece type="k" color={c}/></span>{c==="w" ? t("Blancs","White") : t("Noirs","Black")}
      </button>)}
    </div>
  </>;
}

function Rules() {
  const { t } = useLang();
  const animals = useChessSet() === "animaux";
  return <div className="stack">
      <h2>{t("Les échecs", "Chess")}</h2>
      {animals && <p>{t("Les blancs sont les chiens, les noirs sont les chats.", "White are the dogs, black are the cats.")}</p>}
      <p>{t("Les blancs commencent. Touche une pièce puis un point vert pour la déplacer ou un cercle rouge pour capturer. Pour gagner, attaque le roi sans lui laisser de défense.", "White starts. Tap a piece, then a green dot to move or a red ring to capture. Checkmate the king to win.")}</p>
      {(["k","q","r","b","n","p"] as PieceSymbol[]).map((type,i)=><div className="row" key={type}>
        <div style={{width:50,flexShrink:0}}><Piece type={type} color="w"/></div>
        <div style={{flex:1}}><b>{t(names[type],["King","Queen","Rook","Bishop","Knight","Pawn"][i])}</b><br/>
        {t(["Une case dans toutes les directions.","En ligne droite ou en diagonale.","Horizontalement ou verticalement.","En diagonale.","En L, en sautant par-dessus les pièces.","Avance d’une case, ou deux au départ. Capture en diagonale."][i],
          ["One square in any direction.","Straight lines and diagonals.","Horizontal and vertical lines.","Diagonals.","An L shape, jumping over pieces.","Forward one square, two on its first move. Captures diagonally."][i])}</div>
      </div>)}
      <p>{t("Pour roquer, déplace le roi de deux cases. La prise en passant et la promotion sont possibles.", "Move the king two squares to castle. En passant and promotion are supported.")}</p>
      <h3>{t("Bilan de la partie", "Game review")}</h3>
      <p>{t("Quand la partie est finie, touche « 📊 Bilan de la partie » : chaque coup reçoit une note, une flèche verte montre le meilleur coup, et tu as des conseils pour progresser. Tu peux aussi faire le bilan d'une ancienne partie à deux dans « Visionnage ».",
        "When the game is over, tap “📊 Game review”: every move gets a rating, a green arrow shows the best move, and you get tips to improve. You can also review an older two-player game in “Replays”.")}</p>
      <h3>{t("Cote et classement", "Rating and ranking")}</h3>
      <p>{t("Ta cote commence à 1000 : elle monte quand tu gagnes, baisse quand tu perds. Battre plus fort que toi rapporte beaucoup de points (jusqu'à 32), battre plus faible très peu ; perdre contre plus faible en fait perdre beaucoup. Le classement des échecs se fait à la cote ; le classement « tous les jeux » compte ce que ta cote a gagné au-dessus de 1000. Contre le robot ou un invité : la cote ne bouge pas (sauf celle d'un formateur contre un invité).",
        "Your rating starts at 1000: it goes up when you win, down when you lose. Beating a stronger player earns many points (up to 32), a weaker one very few; losing to a weaker player costs a lot. The chess ranking is by rating; the all-games ranking counts what your rating has gained above 1000. Against the computer or a guest: your rating doesn't change (except a trainer's against a guest).")}</p>
    </div>;
}

function Solo() {
  const router = useRouter();
  const {session} = useSession();
  const {t} = useLang();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [color,setColor] = useState<"w" | "b">("w");
  const [rating,setRating] = useState<number | null>(null);
  useEffect(()=>{ if(session?.student) api<{rating:number}>("/api/chess/rating").then(d=>setRating(d.rating)).catch(()=>{}); },[session?.student]);
  async function launch(level:number) {
    setBusy(true);
    try {
      const res = await api<{id:string;pid:string;token:string}>("/api/chess/solo",{body:{level,color}});
      saveCreds("chess",res.id,{pid:res.pid,token:res.token});
      router.push("/chess/"+res.id);
    } catch(e) { setError((e as Error).message); setBusy(false); }
  }
  return <div className="card stack">
    {rating !== null && <p style={{margin:0}}>♟️ {t("Ta cote aux échecs","Your chess rating")} : <b>{rating}</b></p>}
    <ColorPick color={color} onPick={setColor}/>
    <h2>{t("Choisis ton adversaire","Choose your opponent")}</h2>
    {!session?.student && <p>{t("Connecte-toi pour jouer.","Sign in to play.")}</p>}
    {error && <div className="error">{error}</div>}
    {[t("Facile","Easy")+" · ≈ 400",t("Normal","Normal")+" · ≈ 1200",t("Difficile","Hard")+" · ≈ 1600"].map((label,i)=>
      <button key={i} className="btn secondary" disabled={busy || !session?.student} onClick={()=>launch(i)}>
        <span style={{display:"inline-block",width:48,flexShrink:0}}><Piece type={i===0?"p":i===1?"n":"k"} color={color==="w" ? "b" : "w"}/></span>{label}
      </button>)}
  </div>;
}


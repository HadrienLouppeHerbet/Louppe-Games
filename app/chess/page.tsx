"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RoomList } from "@/components/common";
import { api, saveCreds, useSession } from "@/lib/client";
import { useLang } from "@/lib/i18n";
import Piece, { names } from "@/components/chess/Piece";
import type { PieceSymbol } from "chess.js";

export default function Menu() {
  const { t } = useLang();
  return <RoomList slug="chess" title={t("Échecs", "Chess")} hosting={{min:2,max:2,def:2}} solo={<Solo/>}
    rules={<div className="stack">
      <h2>{t("Les échecs", "Chess")}</h2>
      <p>{t("Les blancs commencent. Touche une pièce puis un point vert pour la déplacer ou un cercle rouge pour capturer. Pour gagner, attaque le roi sans lui laisser de défense.", "White starts. Tap a piece, then a green dot to move or a red ring to capture. Checkmate the king to win.")}</p>
      {(["k","q","r","b","n","p"] as PieceSymbol[]).map((type,i)=><div className="row" key={type}>
        <div style={{width:50}}><Piece type={type} color="w"/></div>
        <div style={{flex:1}}><b>{t(names[type],["King","Queen","Rook","Bishop","Knight","Pawn"][i])}</b><br/>
        {t(["Une case dans toutes les directions.","En ligne droite ou en diagonale.","Horizontalement ou verticalement.","En diagonale.","En L, en sautant par-dessus les pièces.","Avance d’une case, ou deux au départ. Capture en diagonale."][i],
          ["One square in any direction.","Straight lines and diagonals.","Horizontal and vertical lines.","Diagonals.","An L shape, jumping over pieces.","Forward one square, two on its first move. Captures diagonally."][i])}</div>
      </div>)}
      <p>{t("Pour roquer, déplace le roi de deux cases. La prise en passant et la promotion sont possibles.", "Move the king two squares to castle. En passant and promotion are supported.")}</p>
    </div>}/>;
}

function Solo() {
  const router = useRouter();
  const {session} = useSession();
  const {t} = useLang();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function launch(level:number) {
    setBusy(true);
    try {
      const res = await api<{id:string;pid:string;token:string}>("/api/chess/solo",{body:{level}});
      saveCreds("chess",res.id,{pid:res.pid,token:res.token});
      router.push("/chess/"+res.id);
    } catch(e) { setError((e as Error).message); setBusy(false); }
  }
  return <div className="card stack">
    <h2>{t("Choisis ton adversaire","Choose your opponent")}</h2>
    {!session?.student && <p>{t("Connecte-toi pour jouer.","Sign in to play.")}</p>}
    {error && <div className="error">{error}</div>}
    {[t("Débutant","Beginner"),t("Facile","Easy"),t("Difficile","Hard")].map((label,i)=>
      <button key={i} className="btn secondary" disabled={busy || !session?.student} onClick={()=>launch(i)}>
        <span style={{width:48}}><Piece type={i===0?"p":i===1?"n":"k"} color="b"/></span>{label}
      </button>)}
  </div>;
}


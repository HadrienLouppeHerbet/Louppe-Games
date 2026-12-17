"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import type { RoomView } from "@/lib/chess/logic";
import Board from "@/components/chess/Board";
import Link from "next/link";

const def: AdminDef<RoomView, Record<string, never>> = {
  slug:"chess", title:"♟ Échecs", roomWord:"salle", minPlayers:2,maxPlayers:2,defaultPlayers:2,
  tools:<Link className="btn secondary small" href="/chess/parties">🎬 Revoir une partie</Link>,
  defaults:{}, fields:()=>null,
  phaseLabel:r=>({lobby:"En attente",play:"En jeu",end:"Terminée"})[r.phase],
  summary:r=>r.phase==="lobby" ? r.players.length+"/2 joueurs" : r.players.map(p=>p.name).join(" contre ")+" · "+(r.reason || r.moves.length+" coups"),
  panel:r=><>
    <div className="card row between">
      <span className="small">Pour projeter la partie au tableau pendant que les élèves jouent :</span>
      <Link className="btn" href={`/admin/chess/${r.id}/ecran`} target="_blank">📺 Écran de classe</Link>
    </div>
    {r.phase!=="lobby" && <Board room={r}/>}
  </>
};
export default function ChessAdmin(){return <SimpleAdmin def={def}/>;}


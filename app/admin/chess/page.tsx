"use client";
import SimpleAdmin, { type AdminDef } from "@/components/admin/SimpleAdmin";
import type { RoomView } from "@/lib/chess/logic";
import Board from "@/components/chess/Board";

const def: AdminDef<RoomView, Record<string, never>> = {
  slug:"chess", title:"♟ Échecs", roomWord:"salle", minPlayers:2,maxPlayers:2,defaultPlayers:2,
  defaults:{}, fields:()=>null,
  phaseLabel:r=>({lobby:"En attente",play:"En jeu",end:"Terminée"})[r.phase],
  summary:r=>r.phase==="lobby" ? r.players.length+"/2 joueurs" : r.players.map(p=>p.name).join(" contre ")+" · "+(r.reason || r.moves.length+" coups"),
  panel:r=>r.phase==="lobby" ? null : <Board room={r}/>
};
export default function ChessAdmin(){return <SimpleAdmin def={def}/>;}


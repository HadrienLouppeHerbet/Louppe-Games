import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {createRoom,createSolo,join,play,resign,robot,start,view} from "../lib/chess/logic.ts";

function duel(){
  const r=createRoom("Duel");
  join(r,"Alice"); join(r,"Bob");
  return r;
}
function sequence(list:string[]){
  const r=duel();
  for (const [ply,m] of list.entries())
    play(r,r.players[ply%2].id,{ply,from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});
  return r;
}
test("salon, reconnexion, jetons privés et tours",()=>{
  const r=duel();
  assert.equal(join(r,"Alice"),r.players[0]);
  assert.throws(()=>join(r,"Claude"));
  assert.ok(!JSON.stringify(view(r,null)).includes(r.players[0].token));
  assert.throws(()=>play(r,r.players[1].id,{ply:0,from:"e7",to:"e5"}));
  assert.throws(()=>play(r,r.players[0].id,{ply:0,from:"e2",to:"e5"}));
  assert.throws(()=>play(r,r.players[0].id,{ply:1,from:"e2",to:"e4"}));
  resign(r,r.players[0].id);
  assert.equal(r.winner,r.players[1].id);
  start(r);
  assert.equal(r.players[0].name,"Bob");
});
test("mat du berger",()=>{
  const r=sequence(["e2e4","e7e5","d1h5","b8c6","f1c4","g8f6","h5f7"]);
  assert.equal(r.winner,r.players[0].id);
  assert.equal(r.phase,"end");
});
test("roque, prise en passant, promotion",()=>{
  const r=sequence(["e2e4","e7e5","g1f3","b8c6","f1c4","g8f6","e1g1"]);
  assert.equal(new Chess(r.fen).get("f1")?.type,"r");
  assert.equal(new Chess(sequence(["e2e4","a7a5","e4e5","d7d5","e5d6"]).fen).get("d5"),undefined);
  assert.equal(new Chess(sequence(["a2a4","h7h5","a4a5","h5h4","a5a6","h4h3","a6b7","h3g2","b7a8n"]).fen).get("a8")?.type,"n");
});
test("partie nulle par répétition",()=>{
  const cycle=["g1f3","g8f6","f3g1","f6g8"];
  assert.equal(sequence([...cycle,...cycle]).reason,"Triple répétition");
});
test("les trois robots répondent par un coup légal",()=>{
  for(const level of [0,1,2]){
    const {room,me}=createSolo("Alice",level);
    play(room,me.id,{ply:0,from:"e2",to:"e4"});
    assert.equal(room.moves.length,2);
    assert.equal(new Chess(room.fen).turn(),"w");
  }
});
test("le robot difficile trouve le mat et conserve la position analysée",()=>{
  const c=new Chess(sequence(["f2f3","e7e5","g2g4"]).fen);
  const before=c.fen();
  assert.equal(robot(c,2).san,"Qh4#");
  assert.equal(c.fen(),before);
});


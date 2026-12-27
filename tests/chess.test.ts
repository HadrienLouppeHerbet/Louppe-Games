import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {acceptDraw,createRoom,createSolo,join,offerDraw,play,refuseDraw,resign,robot,robotTurn,ROBOT_DELAY,ROBOT_OPENING,start,view} from "../lib/chess/logic.ts";
import {victoryImage} from "../lib/chess/victory.ts";
import {Position} from "../lib/chess/engine.ts";
import {chessPoints,expected,ratingAfter} from "../lib/chess/elo.ts";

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
    assert.equal(room.moves.length,1);
    assert.ok(view(room,me.id).botIn! > ROBOT_DELAY-1000);
    assert.throws(()=>play(room,me.id,{ply:1,from:"d2",to:"d4"}));
    assert.equal(robotTurn(room,Date.now()),false);
    assert.equal(robotTurn(room,Date.now()+ROBOT_DELAY),true);
    assert.equal(room.moves.length,2);
    assert.equal(view(room,me.id).botIn,null);
    assert.equal(new Chess(room.fen).turn(),"w");
  }
});
test("le robot difficile trouve le mat et conserve la position analysée",()=>{
  const c=new Chess(sequence(["f2f3","e7e5","g2g4"]).fen);
  const before=c.fen();
  assert.equal(robot(c,2).san,"Qh4#");
  assert.equal(c.fen(),before);
});

test("moteur du robot : tous les coups légaux (roques, prise en passant, promotions)",()=>{
  const perft=(p:Position,d:number):number=>{ if(!d) return 1; let n=0; for(const m of p.moves()){ if(!p.make(m)) continue; n+=perft(p,d-1); p.unmake(m);} return n; };
  assert.equal(perft(new Position("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"),3),97862);
  assert.equal(perft(new Position("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"),4),43238);
  assert.equal(perft(new Position("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1"),3),9467);
});
test("les robots normal et difficile prennent une dame laissée en prise",()=>{
  // 1.e4 e5 2.Qh5 Nc6 3.Qxe5+?? : le cavalier c6 prend la dame
  const c=new Chess(sequence(["e2e4","e7e5","d1h5","b8c6","h5e5"]).fen);
  assert.equal(robot(c,1).san,"Nxe5");
  assert.equal(robot(c,2).san,"Nxe5");
});
test("cote Elo selon l'écart de niveau, et points « tous les jeux » au-dessus de 1000",()=>{
  assert.equal(expected(1000,1000),.5);
  assert.equal(chessPoints(1000),0);
  assert.equal(chessPoints(1086),86);
  assert.equal(chessPoints(940),0);
  // perdre contre plus faible coûte plus que contre plus fort
  assert.ok(1300-ratingAfter(1300,900,"lose")>900-ratingAfter(900,1300,"lose"));
  assert.equal(ratingAfter(1000,1000,"win"),1016);
  assert.equal(ratingAfter(1000,1000,"lose"),984);
  assert.ok(ratingAfter(900,1300,"win")-900>ratingAfter(1300,900,"win")-1300);
});

test("écran de victoire : normal, « Cheh Chloé » si Hadrien bat Chloé, « Cheh Mr Louppe » si Chloé bat Hadrien", () => {
  const h = {id:"h",name:"Hadrien Louppe-Herbet"}, c = {id:"c",name:"chloé ouvier"}, x = {id:"x",name:"Léo"};
  assert.equal(victoryImage([x,c],"x"), "/chess/victoire/normal-blancs.webp");
  assert.equal(victoryImage([x,c],"c"), "/chess/victoire/normal-noirs.webp");
  assert.equal(victoryImage([x,c],null), null);
  assert.equal(victoryImage([h,c],"h"), "/chess/victoire/cheh-blancs.webp");
  assert.equal(victoryImage([c,{...h,name:"HADRIEN LOUPPE HERBET"}],"h"), "/chess/victoire/cheh-noirs.webp");
  // Chloé bat Hadrien : « Cheh Mr Louppe », scuba dance
  assert.equal(victoryImage([h,c],"c"), "/chess/victoire/scuba-noirs.webp");
  assert.equal(victoryImage([c,h],"c"), "/chess/victoire/scuba-blancs.webp");
  assert.equal(victoryImage([c,x],"c"), "/chess/victoire/normal-blancs.webp");
  assert.equal(victoryImage([x,h],"x"), "/chess/victoire/normal-blancs.webp");
  assert.equal(victoryImage([h,x],"h"), "/chess/victoire/normal-blancs.webp");
});

test("Échecs : score en direct (valeur des pièces de chaque camp, pièces perdues)", async () => {
  const { material } = await import("../lib/chess/material.ts");
  const start = material("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  assert.deepEqual([start.w, start.b, start.lostW.length, start.lostB.length], [39, 39, 0, 0]);
  // les noirs ont perdu leur dame et un pion, les blancs un cavalier
  const m = material("rnb1kbnr/ppp1pppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1");
  assert.deepEqual([m.w, m.b], [36, 29]);
  assert.deepEqual(m.lostW, ["n"]);
  assert.deepEqual(m.lostB, ["q", "p"]);
  // promotion : une deuxième dame blanche à la place d'un pion
  const promo = material("4k3/8/8/8/8/8/8/Q2QK3 w - - 0 1");
  assert.equal(promo.w, 18);
  assert.equal(promo.lostW.filter((k) => k === "q").length, 0);
});

test("Échecs : noms affichés sans le nom de famille", async () => {
  const { withoutSurname } = await import("../lib/firstName.ts");
  assert.equal(withoutSurname("Hadrien LOUPPE HERBET"), "Hadrien");
  assert.equal(withoutSurname("Chloe OUVIER"), "Chloe");
  assert.equal(withoutSurname("Jean-Pierre DE LA FONTAINE"), "Jean-Pierre");
  assert.equal(withoutSurname("Anne Marie DUPONT-MARTIN"), "Anne Marie");
  assert.equal(withoutSurname("Solo · Léa MARTIN"), "Solo · Léa");
  assert.equal(withoutSurname("Robot · Facile"), "Robot · Facile");
  assert.equal(withoutSurname("Salle de Hadrien"), "Salle de Hadrien");
  assert.equal(withoutSurname("LÉA"), "LÉA"); // un seul mot : gardé
});

test("Échecs : match nul proposé, refusé, accepté",()=>{
  const r=duel();
  const [a,b]=r.players.map(p=>p.id);
  // l'auteur ne peut pas accepter sa propre proposition
  offerDraw(r,a);
  assert.equal(view(r,b).drawOffer,a);
  assert.throws(()=>offerDraw(r,a),/déjà proposé/);
  assert.throws(()=>acceptDraw(r,a));
  // refus : Alice doit jouer un coup avant de reproposer
  refuseDraw(r,b);
  assert.equal(r.drawOffer,null);
  assert.throws(()=>offerDraw(r,a),/refusé/);
  play(r,a,{ply:0,from:"e2",to:"e4"});
  // l'adversaire joue sans répondre : la proposition tombe
  offerDraw(r,a);
  play(r,b,{ply:1,from:"e7",to:"e5"});
  assert.equal(r.drawOffer,null);
  // Bob propose, Alice accepte : partie nulle
  offerDraw(r,b);
  acceptDraw(r,a);
  assert.equal(r.phase,"end");
  assert.equal(r.winner,null);
  assert.equal(r.reason,"Match nul accepté");
  assert.equal(view(r,a).drawOffer,null);
  // jamais contre le robot
  const {room,me}=createSolo("Léa",0);
  assert.throws(()=>offerDraw(room,me.id),/robot/);
});

test("Échecs : temps de chaque joueur, sur la page ou ailleurs",async()=>{
  const {addPoll,clockOf,GAP}=await import("../lib/chess/clock.ts");
  const r=duel();
  const [a,b]=r.players.map(p=>p.id);
  const t0=r.startedAt!;
  const A={seen:0,plies:{}}, B={seen:0,plies:{}};
  // Alice (blancs) : page ouverte de 0 à 10 s (passages toutes les 2,5 s), partie 30 s, revient à 38 s, joue à 40 s
  for (let s=0;s<=10;s+=2.5) addPoll(A,r,a,t0+s*1000);
  addPoll(A,r,a,t0+38_000);
  // Bob passe aussi, mais ce n'est pas son tour
  addPoll(B,r,b,t0+5000);
  r.at=[t0+40_000]; r.moves=["e4"]; r.fen="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  // Bob : sur la page tout son tour (20 s), on regarde à 60 s
  for (let s=40;s<=60;s+=2.5) addPoll(B,r,b,t0+s*1000);
  const c=clockOf(r as never,{[a]:A,[b]:B},t0+60_000);
  assert.equal(c[a].total,40_000);
  assert.equal(c[a].here,12_000); // 0→10 s, puis 38→40 s
  assert.equal(c[b].total,20_000);
  assert.equal(c[b].here,20_000);
  assert.ok(c[b].on);
  assert.ok(!clockOf(r as never,{[a]:A,[b]:B},t0+60_000+GAP+1)[b].on);
});

test("Échecs : partie à deux gardée pour être revue, historique, suppression du compte",async()=>{
  const {createClass,register}=await import("../lib/school.ts");
  const {repo}=await import("../lib/chess/game.ts");
  const {getHistory}=await import("../lib/history.ts");
  const {listGames,getGame,withOpponents,forgetInGames}=await import("../lib/chess/replays.ts");
  const {positions,nextPly}=await import("../lib/chess/positions.ts");
  const c=await createClass("Échecs A");
  const lea=await register({prenom:"Léa",nom:"Martin",name:"Léa MARTIN"},c.id,"soleil");
  const tom=await register({prenom:"Tom",nom:"Petit",name:"Tom PETIT"},c.id,"soleil");
  const mate=["e2e4","e7e5","d1h5","b8c6","f1c4","g8f6","h5f7"];
  const playAll=async(white:string,black:string)=>{
    const r=createRoom("Revue"); join(r,white); join(r,black);
    for (const [ply,m] of mate.entries()) play(r,r.players[ply%2].id,{ply,from:m.slice(0,2),to:m.slice(2,4)});
    await repo.saveRoom(r); await repo.saveRoom(r); // enregistrée une seule fois
    return r;
  };
  const r=await playAll("Léa MARTIN","Tom PETIT");
  const [g,...rest]=await listGames(tom.id);
  assert.equal(rest.length,0);
  assert.deepEqual([g.white,g.black,g.winner,g.mine,g.plies],[{name:"Léa",classe:"Échecs A"},{name:"Tom",classe:"Échecs A"},"w","b",7]);
  const full=(await getGame(g.id))!;
  assert.deepEqual(full.moves,r.moves);
  const pos=positions(full.moves);
  assert.equal(pos.length,8);
  assert.equal(pos[7].fen,r.fen);
  assert.deepEqual(pos[7].last,["h5","f7"]);
  assert.deepEqual([nextPly(0,7),nextPly(6,7),nextPly(7,7)],[1,7,0]); // en boucle
  const h=await withOpponents(await getHistory(lea.id),lea.id);
  assert.deepEqual([h[0].replay,h[0].opponent],[g.id,"Tom"]);
  assert.equal(h[0].points,16); // la cote passe de 1000 à 1016
  // classement Échecs à la cote ; « tous les jeux » : seulement le gain au-dessus de 1000
  const {leaderboard}=await import("../lib/points.ts");
  const rows=await leaderboard();
  const leaC=rows.find(x=>x.id===lea.id)!.games.chess, tomC=rows.find(x=>x.id===tom.id)!.games.chess;
  assert.deepEqual([leaC.score,leaC.pts,tomC.score,tomC.pts],[1016,16,984,0]);
  const {getRating}=await import("../lib/chess/rating.ts");
  const {getPoints}=await import("../lib/points.ts");
  const before=[await getRating(tom.id),(await getPoints(tom.id)).total];
  // contre un invité : sans son nom ; entre invités : rien n'est gardé
  await playAll("Zoé INVITEE","Tom PETIT");
  await playAll("Zoé INVITEE","Max INVITE");
  const two=await listGames();
  assert.equal(two.length,2);
  assert.equal(two[0].white.name,null);
  assert.equal((await withOpponents(await getHistory(tom.id),tom.id))[0].opponent,null);
  // … et ni niveau ni points
  assert.deepEqual([await getRating(tom.id),(await getPoints(tom.id)).total],before);
  assert.equal((await getHistory(tom.id))[0].guests,true);
  // un formateur contre un invité : sa cote bouge (l'invité compte pour 1000)
  const fc=await createClass("Formateurs");
  const prof=await register({prenom:"Prof",nom:"Echecs",name:"Prof ECHECS"},fc.id,"motdepasse1");
  await playAll("Prof ECHECS","Max INVITE");
  assert.equal(await getRating(prof.id),1016);
  const hp=(await getHistory(prof.id))[0];
  assert.deepEqual([hp.points,hp.guests],[16,undefined]);
  assert.equal((await leaderboard()).find(x=>x.id===prof.id)!.games.chess.pts,16);
  await forgetInGames(prof.id);
  // compte supprimé : retiré de ses parties, effacées s'il n'y reste aucun inscrit
  await forgetInGames(tom.id);
  const left=await listGames();
  assert.deepEqual(left.map(x=>[x.id,x.black.name]),[[g.id,null]]);
  assert.equal(await getGame(two[0].id),null);
  await forgetInGames(lea.id);
  assert.equal((await listGames()).length,0);
  assert.equal((await withOpponents(await getHistory(lea.id),lea.id))[0].replay,undefined);
});

test("Échecs : l'hôte choisit sa couleur, échangée à chaque nouvelle partie",()=>{
  const names=(r:ReturnType<typeof createRoom>)=>r.players.map(p=>p.name);
  for (const order of [["Léa","Tom"],["Tom","Léa"]]) for (const color of ["w","b"] as const) {
    const r=createRoom("Salle",false);
    r.host="léa"; r.hostColor=color;
    for (const n of order) join(r,n);
    assert.equal(view(r,null).hostColor,color);
    start(r);
    const first=color==="w" ? ["Léa","Tom"] : ["Tom","Léa"];
    assert.deepEqual(names(r),first); // blancs en premier
    play(r,r.players[0].id,{ply:0,from:"e2",to:"e4"});
    resign(r,r.players[0].id);
    start(r);
    assert.deepEqual(names(r),[...first].reverse());
    // l'adversaire change : l'hôte garde la couleur prévue
    resign(r,r.players[0].id);
    r.players=r.players.filter(p=>p.name==="Léa"); r.phase="lobby"; join(r,"Zoé");
    start(r);
    assert.deepEqual(names(r),first.map(n=>n==="Tom" ? "Zoé" : n));
  }
});

test("contre le robot avec les noirs : il ouvre la partie, et on garde sa couleur en rejouant",()=>{
  const {room,me}=createSolo("Léa",0,"b");
  assert.equal(room.players[1],me);
  assert.throws(()=>play(room,me.id,{ply:0,from:"e7",to:"e5"}));
  assert.equal(robotTurn(room,Date.now()),false);
  assert.equal(robotTurn(room,Date.now()+ROBOT_OPENING+50),true);
  assert.equal(room.moves.length,1);
  play(room,me.id,{ply:1,from:"e7",to:"e5"});
  assert.equal(robotTurn(room,Date.now()+ROBOT_DELAY+50),true);
  assert.equal(room.moves.length,3);
  resign(room,me.id);
  assert.equal(room.winner,room.players[0].id);
  start(room);
  assert.equal(room.players[1],me);
  assert.ok(room.botAt);
  // sans choix : les blancs, et le robot attend
  const w=createSolo("Tom",1);
  assert.equal(w.room.players[0],w.me);
  assert.ok(!w.room.botAt);
});

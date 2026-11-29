/** Traductions anglaises des messages d'erreur du serveur (le français reste la référence). */
const EXACT: Record<string, string> = {
  "Accès réservé au formateur.": "Teachers only.",
  "Action inconnue.": "Unknown action.",
  "Action réservée au maître du jeu.": "Only the game master can do that.",
  "Aucun tour à passer.": "No turn to skip.",
  "Aucune étape à passer.": "No step to skip.",
  "Carte invalide.": "Invalid card.",
  "Ce n'est pas la phase de programmation.": "It's not the programming phase.",
  "Ce n'est pas la phase de vote.": "It's not the voting phase.",
  "Ce n'est pas le moment de cette action.": "You can't do that right now.",
  "Ce n'est pas le moment de donner un indice.": "It's not time to give clues.",
  "Ce n'est pas le moment de piocher.": "You can't draw right now.",
  "Ce n'est pas le moment de programmer.": "It's not time to program your cards.",
  "Ce n'est pas le moment de voter.": "It's not time to vote.",
  "Ce n'est pas ton tour.": "It's not your turn.",
  "Ce nom est déjà utilisé dans cette salle.": "This name is already taken in this room.",
  "Cette carte n'est pas dans ta main.": "This card is not in your hand.",
  "Cette partie a déjà commencé.": "This game has already started.",
  "Cette salle est complète.": "This room is full.",
  "Choisis exactement 3 cartes.": "Pick exactly 3 cards.",
  "Connecte-toi d'abord avec ton prénom et ton nom.": "Log in first with your first and last name.",
  "Connecte-toi pour voir le classement.": "Log in to see the leaderboard.",
  "Donne un nom à la salle.": "Give the room a name.",
  "Indique ton prénom et ton nom.": "Enter your first and last name.",
  "Joueur introuvable.": "Player not found.",
  "Joueur invalide.": "Invalid player.",
  "La défausse est vide.": "The discard pile is empty.",
  "La partie est déjà en cours.": "The game is already in progress.",
  "La potion de mort a déjà été utilisée.": "The death potion has already been used.",
  "La potion de vie a déjà été utilisée.": "The healing potion has already been used.",
  "La voyante ne peut pas se choisir elle-même.": "The seer can't pick herself.",
  "Le chasseur n'a pas à tirer.": "The hunter has nothing to shoot.",
  "Le chasseur ne peut pas se viser.": "The hunter can't shoot himself.",
  "Les 3 cartes doivent être différentes.": "The 3 cards must be different.",
  "Les loups ne peuvent pas dévorer un loup.": "Werewolves can't eat a werewolf.",
  "Nombre de loups invalide pour cette taille de salle.": "Invalid number of werewolves for this room size.",
  "Pas de manche suivante possible maintenant.": "No next round right now.",
  "Pas de manche à lancer maintenant.": "No round to start right now.",
  "Personne à sauver cette nuit.": "Nobody to save tonight.",
  "Plus aucune carte à piocher.": "No more cards to draw.",
  "Salle introuvable.": "Room not found.",
  "Ton nom doit contenir au moins 2 caractères.": "Your name must have at least 2 characters.",
  "Toutes tes cartes ne sont pas encore combinées.": "Not all your cards are combined yet.",
  "Trop de tentatives. Réessaie dans 15 minutes.": "Too many attempts. Try again in 15 minutes.",
  "Tu es mort·e, tu ne peux plus voter.": "You're dead, you can't vote anymore.",
  "Tu es éliminé·e de cette partie.": "You have been eliminated from this game.",
  "Tu es éliminé·e, tu ne peux plus voter.": "You're eliminated, you can't vote anymore.",
  "Tu ne fais pas partie de cette salle.": "You're not in this room.",
  "Tu ne peux pas quitter une partie en cours.": "You can't leave a game in progress.",
  "Tu ne peux pas voter contre toi.": "You can't vote against yourself.",
  "Tu ne peux pas voter pour toi.": "You can't vote for yourself.",
  "Tu ne peux pas écrire le mot secret !": "You can't write the secret word!",
  "Un joueur est déjà sorti : c'est ton dernier tour.": "Someone already went out: this is your last turn.",
  "Vote invalide.": "Invalid vote.",
  "Écris d'abord ton indice.": "Write your clue first.",
  "Tu as déjà pioché.": "You've already drawn a card.",
  "Pioche d'abord une carte.": "Draw a card first.",
  "Il ne reste que la place du maître du jeu.": "Only the game master's seat is left.",
  "Mot de passe incorrect.": "Wrong password.",
  "Code incorrect ou expiré.": "Wrong or expired code.",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Il faut au moins (\d+) joueurs \(sans compter le MJ\)\.$/, (m) => `At least ${m[1]} players are needed (not counting the game master).`],
  [/^Il faut au moins (\d+) joueurs pour lancer la partie\.$/, (m) => `At least ${m[1]} players are needed to start.`],
  [/^Il faut au moins (\d+) joueurs\.$/, (m) => `At least ${m[1]} players are needed.`],
  [/^Le nombre de (?:joueurs|places) doit être entre (\d+) et (\d+)\.$/, (m) => `The number of players must be between ${m[1]} and ${m[2]}.`],
];

export function errorEn(fr: string): string | undefined {
  if (EXACT[fr]) return EXACT[fr];
  for (const [re, fn] of PATTERNS) {
    const m = fr.match(re);
    if (m) return fn(m);
  }
  return undefined;
}

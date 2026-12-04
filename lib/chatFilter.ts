/**
 * Filtre à insultes du tchat : un message qui en contient une est refusé (il n'est pas envoyé).
 *
 * Le texte est ramené à une forme simple avant la comparaison, pour attraper les contournements et les fautes :
 * - minuscules, sans accents, chiffres et symboles lus comme des lettres (« c0nn4rd », « $alope ») ;
 * - lettres répétées réduites (« connnnard ») ; lettres isolées recollées (« c o n n a r d », « c.o.n ») ;
 * - mots comparés à l'oreille (« enkulé », « anculé », « konar », « batar », « salaupe », « niker », « pétace ») :
 *   qu/k/c dur → k, c doux → s, ph → f, ch → ʃ, y → i, z → s, au/eau → o, ai/ei → e, oi → oa, en → an,
 *   et sans les lettres muettes de la fin (s, x, e, et d/t final des mots longs).
 * On compare des mots entiers (ou des débuts de mots), jamais des bouts de mots : « député », « content »,
 * « computer », « canard », « salon » passent.
 *
 * Pour ajouter un mot : l'écrire sans accent dans WORDS (mot exact) ou STEMS (tout mot qui commence ainsi).
 * Inutile d'ajouter les variantes qui se prononcent pareil, elles sont prises automatiquement.
 */

/** mots refusés tels quels (et tout ce qui se prononce pareil) */
const WORDS = [
  // abréviations et mots collés
  "fdp", "ntm", "tg", "ftg", "pd", "ptn", "ptain", "nik", "batar", "bz", "vtf", "vtff", "tagueul", "tageul", "tamer",
  "niktamer", "nictamer", "filsdeput", "tepu",
  // français
  "con", "conne", "konar", "connart", "pute", "putain", "putin", "putaing", "merde", "merdeu", "chier", "chiotte",
  "bite", "bitte", "salaud", "salo", "garce", "pede", "peday", "gogol", "gogole", "trouduc", "zob", "cul", "mongol",
  "idiot", "debile", "debil", "abruti", "cretin", "imbecile", "inbecile",
  // anglais
  "shit", "dick", "cunt", "whore", "slut", "fag", "faggot", "bastard", "wtf", "stfu", "suck", "sucker",
];

/** mots refusés dès qu'un mot commence ainsi (enculé, enculer, enculés…) */
const STEMS = [
  "encul", "conar", "conas", "salop", "batard", "putai", "putas", "merdi", "merdeu", "nikt", "niker",
  "enfoir", "enfoar", "abrut", "cretin", "debil", "imbecil", "inbecil", "idiot", "branleu", "branlo", "branle",
  "poufias", "poufiac", "pouffias", "petas", "tapet", "tarlouz", "gouin", "negr", "bougnoul", "youpin", "bicot",
  "mongolien", "couillon", "chiott", "gogol", "trouduc", "connar",
  "fuck", "fuk", "bitch", "biatch", "asshole", "motherf", "moron",
];

/** mots normaux qui commencent comme une insulte */
const ALLOW = new Set(["salopette", "salopettes"]);

/** expressions de plusieurs mots */
const PHRASES = [
  "ta gueule", "ta geule", "ta gueul", "ta mere", "ta race", "va te faire", "nique ta", "nik ta",
  "fils de pute", "ferme ta", "suce ma", "suce moi",
];

/** lettres répétées réduites à une seule : « connnard », « conard » et « connard » donnent la même clé */
const key = (w: string) => w.replace(/(.)\1+/g, "$1");

/** forme « à l'oreille » d'un mot ; `whole` : mot entier (on retire aussi les lettres muettes de la fin) */
function sound(w: string, whole = true) {
  let s = key(w)
    .replace(/ph/g, "f")
    .replace(/(sch|ch|sh)/g, "ʃ")
    .replace(/ck/g, "k")
    .replace(/qu?/g, "k")
    .replace(/gu(?=[eiy])/g, "G")
    .replace(/g(?=[eiy])/g, "j")
    .replace(/G/g, "g")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/y/g, "i")
    .replace(/z/g, "s")
    .replace(/e?au/g, "o")
    .replace(/[ae]i/g, "e")
    .replace(/oi/g, "oa")
    .replace(/en/g, "an");
  if (whole) {
    const long = s.length >= 6;
    s = s.replace(/[sx]$/, "").replace(/e$/, "");
    if (long) s = s.replace(/[dt]$/, "");
  }
  return key(s);
}

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "€": "e" };

/** les mots du message, en minuscules sans accents, lettres isolées recollées */
function words(text: string) {
  const plain = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe")
    .replace(/[013457@$€]/g, (c) => LEET[c]);
  const tokens = plain.split(/[^a-z]+/).filter(Boolean);
  // lettres isolées recollées : « c o n n a r d » → « connard »
  const out: string[] = [];
  let run = "";
  for (const t of tokens) {
    if (t.length === 1) run += t;
    else {
      if (run) out.push(run), (run = "");
      out.push(t);
    }
  }
  if (run) out.push(run);
  return out;
}

const WORD_SOUNDS = new Set(WORDS.map((w) => sound(w)));
const STEM_SOUNDS = STEMS.map((s) => sound(s, false));
const PHRASE_SOUNDS = PHRASES.map((p) => ` ${p.split(" ").map((w) => sound(w)).join(" ")} `);

/** Vrai si le message contient une insulte. */
export function hasBadWord(text: string): boolean {
  const ws = words(text);
  for (const w of ws) {
    if (ALLOW.has(w)) continue;
    if (WORD_SOUNDS.has(sound(w))) return true;
    const start = sound(w, false);
    if (STEM_SOUNDS.some((s) => start.startsWith(s))) return true;
  }
  const joined = ` ${ws.map((w) => sound(w)).join(" ")} `;
  return PHRASE_SOUNDS.some((p) => joined.includes(p));
}

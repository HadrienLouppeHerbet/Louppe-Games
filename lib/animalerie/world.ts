/**
 * Ma petite animalerie : la rue et ce qu'on y trouve (lieux, étages, variétés, prix). Que des données, sans règle ni affichage.
 * Repère : x vers la droite, z vers le bas de l'écran, en mètres ; `f` : étage (0 : rez-de-chaussée).
 * La route passe entre z = 18 et z = 27 : l'animalerie et l'élevage sont au-dessus, le salon de toilettage en face.
 */
export const PLACES = ["animalerie", "salon", "elevage"] as const;
export type Place = (typeof PLACES)[number];
type Text = [string, string];
export type Box = { x: number; z: number; w: number; d: number };
export type Site = {
  key: string; name: Text; icon: string; pitch: Text; first: string; feed: Feed;
  /** murs : gauche, droite (avant et après agrandissement), fond, devant */ x0: number; edge: [number, number]; n: number; s: number;
  door: { x: number; z: number }; /** trottoir devant la porte */ out: number;
  cash: Box; serve: { x: number; z: number }; coins: { x: number; z: number }; depot: Box; fountain: { x: number; z: number }; stairs?: number; lift?: number;
};
export type Feed = "food" | "savon";
export const FEEDS: readonly string[] = ["food", "savon"];
const at = (x: number, z: number) => ({ cash: { x, z, w: 2.6, d: 1.1 }, serve: { x, z: z + 1.4 }, coins: { x: x - 2.9, z: z - 0.4 } });
/** L'élevage a le même plan que l'animalerie, plus bas dans la rue. */
const FAR = 44;
export const SITES: Record<Place, Site> = {
  animalerie: { key: "a", name: ["Animalerie", "Pet shop"], icon: "🐰", pitch: ["Lapins, cochons d'Inde, oiseaux, poissons, nourriture et accessoires. Trois étages à construire.", "Rabbits, guinea pigs, birds, fish, food and accessories. Three floors to build."], first: "nain", feed: "food", x0: -10, edge: [12, 28], n: -9, s: 9, door: { x: 7, z: 9 }, out: 14.5, ...at(-5, 6), depot: { x: -8.6, z: -2.2, w: 1.8, d: 2.2 }, fountain: { x: 19.5, z: 5.6 }, stairs: 7.5, lift: 10.5 },
  salon: { key: "s", name: ["Salon de toilettage", "Grooming salon"], icon: "🛁", pitch: ["Les clients amènent leur animal tout sale : lave, brosse et coupe. Trois étages à construire.", "Customers bring in a dirty pet: wash, brush and trim. Three floors to build."], first: "bain", feed: "savon", x0: -3, edge: [17.5, 17.5], n: 31, s: 47, door: { x: 7, z: 31 }, out: 28.6, ...at(2, 36), depot: { x: -1.6, z: 40, w: 1.8, d: 2.2 }, fountain: { x: 0, z: 0 }, stairs: 12, lift: 15 },
  elevage: { key: "e", name: ["Élevage", "Breeding farm"], icon: "🐶", pitch: ["Chiots et chatons de race, dans une ferme à agrandir. Le seul endroit où l'on trouve des chiens et des chats.", "Pedigree puppies and kittens on a farm you can expand. The only place with dogs and cats."], first: "golden", feed: "food", x0: FAR - 10, edge: [FAR + 12, FAR + 28], n: -9, s: 9, door: { x: FAR + 7, z: 9 }, out: 14.5, ...at(FAR - 5, 6), depot: { x: FAR - 8.6, z: -2.2, w: 1.8, d: 2.2 }, fountain: { x: FAR + 19.5, z: 5.6 } },
};
/** Bords de la rue : trottoirs et passage piéton (la seule façon de traverser). */
export const STREET = { left: -11.5, right: 72.5, north: 17.5, south: 27, crossing: 7, half: 1.9, lots: 27 };

/** Mesures communes : enclos et vitrines (animalerie, élevage), tables de soin (salon). */
export const PEN = { z: -6.4, w: 4, d: 3, ready: 6, food: 12, sack: 4 }, SHELF = { z: 1, w: 3, d: 1.5, max: 8 }, TABLE = { z: 43, w: 3, d: 1.5 };

/**
 * Un emplacement qui rapporte. `pen` : enclos à nourrir, puis vitrine ; `goods` : cartons livrés tout seuls, puis rayon ;
 * `care` : table où l'on soigne l'animal d'un client.
 */
export type Slot = { id: string; place: Place; kind: "pen" | "goods" | "care"; f: number; x: number; price: number; time: number; name: Text; family: string };
const A = [-6, -1, 4, 14.5, 19.5, 24.5], S = [0, 5, 10];
const slot = (place: Place, kind: Slot["kind"], id: string, f: number, x: number, price: number, time: number, fr: string, en: string, family = id): Slot => ({ id, place, kind, f, x, price, time, name: [fr, en], family });
export const SLOTS: Slot[] = [
  slot("animalerie", "pen", "nain", 0, A[0], 5, 2.6, "Lapins nains", "Dwarf rabbits", "lapin"),
  slot("animalerie", "goods", "nourriture", 0, A[1], 8, 2, "Nourriture", "Pet food"),
  slot("animalerie", "pen", "rouge", 0, A[2], 14, 2.8, "Poissons rouges", "Goldfish", "poisson"),
  slot("animalerie", "pen", "cochon", 0, A[3], 24, 3, "Cochons d'Inde", "Guinea pigs", "cochon"),
  slot("animalerie", "goods", "accessoire", 0, A[4], 28, 2.4, "Accessoires", "Accessories"),
  slot("animalerie", "pen", "belier", 0, A[5], 34, 3.2, "Lapins béliers", "Lop rabbits", "lapin"),
  slot("animalerie", "pen", "canari", 1, A[0], 38, 3.2, "Canaris", "Canaries", "oiseau"),
  slot("animalerie", "pen", "perruche", 1, A[1], 44, 3.4, "Perruches", "Budgies", "oiseau"),
  slot("animalerie", "pen", "rosette", 1, A[2], 50, 3.4, "Cochons à rosettes", "Abyssinian guinea pigs", "cochon"),
  slot("animalerie", "pen", "perroquet", 1, A[3], 58, 3.8, "Perroquets", "Parrots", "oiseau"),
  slot("animalerie", "pen", "clown", 2, A[0], 64, 3.6, "Poissons-clowns", "Clownfish", "poisson"),
  slot("animalerie", "pen", "combattant", 2, A[1], 74, 3.8, "Combattants", "Betta fish", "poisson"),
  slot("animalerie", "pen", "chirurgien", 2, A[2], 88, 4, "Chirurgiens bleus", "Blue tangs", "poisson"),
  slot("animalerie", "pen", "angora", 2, A[3], 105, 4.2, "Lapins angoras", "Angora rabbits", "lapin"),
  slot("salon", "care", "bain", 0, S[0], 10, 2.4, "Bain", "Bath"),
  slot("salon", "care", "brossage", 0, S[1], 15, 2.4, "Brossage", "Brushing"),
  slot("salon", "care", "coupe", 0, S[2], 24, 2.8, "Coupe", "Haircut"),
  slot("salon", "care", "spa", 1, S[0], 50, 3, "Spa à bulles", "Bubble spa"),
  slot("salon", "care", "griffes", 1, S[1], 64, 2.6, "Griffes", "Nail care"),
  slot("salon", "care", "noeud", 2, S[0], 95, 2.8, "Nœuds et parfum", "Bows and scent"),
  slot("salon", "care", "photo", 2, S[1], 130, 3, "Studio photo", "Photo studio"),
  slot("elevage", "pen", "golden", 0, FAR + A[0], 5, 2.6, "Golden retrievers", "Golden retrievers", "chien"),
  slot("elevage", "pen", "tigre", 0, FAR + A[1], 9, 3, "Chats tigrés", "Tabby cats", "chat"),
  slot("elevage", "pen", "husky", 0, FAR + A[2], 15, 3.4, "Huskys", "Huskies", "chien"),
  slot("elevage", "pen", "siamois", 0, FAR + A[3], 30, 3.8, "Siamois", "Siamese cats", "chat"),
  slot("elevage", "pen", "teckel", 0, FAR + A[4], 50, 4.2, "Teckels", "Dachshunds", "chien"),
  slot("elevage", "pen", "persan", 0, FAR + A[5], 82, 4.6, "Persans", "Persian cats", "chat"),
];
export const SLOT: Record<string, Slot> = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
/** Animaux que les clients amènent au salon. */
export const GUESTS = ["golden", "husky", "teckel", "tigre", "siamois", "persan", "nain", "angora"];

/** Zones à débloquer : on se place dessus et l'argent s'écoule. `cost` : prix de base, multiplié selon l'ordre d'ouverture du lieu. */
export type Pad = { id: string; place: Place; kind: "place" | "slot" | "caissier" | "soigneur" | "menage" | "agrandir" | "fontaine" | "etage" | "ascenseur"; cost: number; after: string[]; x: number; z: number; f: number; name: Text };
const open = (place: Place): Pad => { const { door, out, name } = SITES[place]; return { id: place, place, kind: "place", cost: 0, after: [], x: door.x + (place === "salon" ? 0 : 3.5), z: place === "salon" ? 29 : out - 1.7, f: 0, name }; };
const sell = (id: string, cost: number, ...after: string[]): Pad => { const s = SLOT[id]; return { id, place: s.place, kind: "slot", cost, after, x: s.x, z: s.kind === "care" ? 40.8 : -3, f: s.f, name: s.name }; };
const crew = (place: Place, id: string, cost: number, x: number, z: number, f: number, fr: string, en: string, ...after: string[]): Pad => ({ id: `${SITES[place].key}.${id}`, place, kind: id.replace(/\d/, "") as Pad["kind"], cost, after, x, z, f, name: [fr, en] });
export const PADS: Pad[] = [
  open("animalerie"), open("salon"), open("elevage"),
  sell("nourriture", 40),
  crew("animalerie", "caissier", 120, -1.6, 7.2, 0, "Caissier", "Cashier", "nourriture"),
  sell("rouge", 260, "nourriture"),
  crew("animalerie", "soigneur", 450, 9.4, 3.4, 0, "Soigneur", "Keeper", "a.caissier"),
  crew("animalerie", "agrandir", 1100, 10.4, -0.4, 0, "Agrandir", "Expand", "rouge", "a.soigneur"),
  crew("animalerie", "menage", 1300, 1.8, 7.2, 0, "Agent d'entretien", "Cleaner", "a.soigneur"),
  sell("cochon", 1700, "a.agrandir"),
  sell("accessoire", 2300, "cochon"),
  crew("animalerie", "etage1", 3000, 7.5, -2.4, 0, "1er étage", "1st floor", "accessoire"),
  sell("belier", 3400, "accessoire"),
  sell("canari", 3900, "a.etage1"),
  crew("animalerie", "soigneur2", 4600, 2.5, 5.5, 1, "2e soigneur", "2nd keeper", "canari"),
  sell("perruche", 5400, "canari"),
  crew("animalerie", "fontaine", 6000, 19.5, 6.3, 0, "Fontaine", "Fountain", "belier"),
  crew("animalerie", "ascenseur", 7000, 10.5, -4.4, 0, "Ascenseur", "Lift", "perruche"),
  sell("rosette", 8000, "perruche"),
  sell("perroquet", 9500, "rosette"),
  crew("animalerie", "etage2", 11000, 9.5, 3.4, 1, "2e étage", "2nd floor", "a.ascenseur"),
  sell("clown", 12000, "a.etage2"),
  crew("animalerie", "soigneur3", 13500, 2.5, 5.5, 2, "3e soigneur", "3rd keeper", "clown"),
  sell("combattant", 15000, "clown"),
  sell("chirurgien", 17000, "combattant"),
  sell("angora", 20000, "chirurgien"),
  sell("brossage", 40),
  crew("salon", "caissier", 120, 5.4, 37.8, 0, "Caissier", "Cashier", "brossage"),
  sell("coupe", 260, "brossage"),
  crew("salon", "soigneur", 450, 13.5, 41, 0, "Toiletteur", "Groomer", "s.caissier"),
  crew("salon", "menage", 1000, 15.5, 44, 0, "Agent d'entretien", "Cleaner", "s.soigneur"),
  crew("salon", "etage1", 1700, 12, 37.6, 0, "1er étage", "1st floor", "coupe", "s.soigneur"),
  sell("spa", 2300, "s.etage1"),
  crew("salon", "soigneur2", 3200, 10, 41, 1, "2e toiletteur", "2nd groomer", "spa"),
  sell("griffes", 4200, "spa"),
  crew("salon", "ascenseur", 5400, 15, 35.6, 0, "Ascenseur", "Lift", "griffes"),
  crew("salon", "etage2", 7200, 10, 37.5, 1, "2e étage", "2nd floor", "s.ascenseur"),
  sell("noeud", 8800, "s.etage2"),
  crew("salon", "soigneur3", 10500, 10, 41, 2, "3e toiletteur", "3rd groomer", "noeud"),
  sell("photo", 13000, "noeud"),
  sell("tigre", 40),
  crew("elevage", "caissier", 120, FAR - 1.6, 7.2, 0, "Caissier", "Cashier", "tigre"),
  sell("husky", 260, "tigre"),
  crew("elevage", "soigneur", 450, FAR + 9.4, 3.4, 0, "Éleveur", "Breeder", "e.caissier"),
  crew("elevage", "agrandir", 1100, FAR + 10.4, -0.4, 0, "Agrandir", "Expand", "husky", "e.soigneur"),
  crew("elevage", "menage", 1300, FAR + 1.8, 7.2, 0, "Agent d'entretien", "Cleaner", "e.soigneur"),
  sell("siamois", 1900, "e.agrandir"),
  crew("elevage", "soigneur2", 3000, FAR + 14, 6.5, 0, "2e éleveur", "2nd breeder", "siamois"),
  sell("teckel", 4500, "siamois"),
  crew("elevage", "fontaine", 6500, FAR + 19.5, 6.3, 0, "Fontaine", "Fountain", "teckel"),
  sell("persan", 9000, "teckel"),
  crew("elevage", "soigneur3", 12000, FAR + 24, 6.5, 0, "3e éleveur", "3rd breeder", "persan"),
];
export const PAD: Record<string, Pad> = Object.fromEntries(PADS.map((p) => [p.id, p]));
/** Prix d'ouverture du 2e et du 3e lieu ; ce qui s'y débloque coûte plus cher ; plus on a de lieux, plus on est connu et mieux on vend. */
export const OPENING = [0, 3000, 15000], LATER = [1, 2.5, 8], FAME = [1, 1.6, 2.6];

/**
 * La rue des animaux : la rue et ce qu'on y trouve (lieux, étages, variétés, prix). Que des données, sans règle ni affichage.
 * Repère : x vers la droite, z vers le bas de l'écran, en mètres ; `f` : étage (0 : rez-de-chaussée).
 * La rue passe entre z = 18 et z = 27 : l'animalerie au-dessus, le salon de toilettage en face. Elle débouche en T sur une
 * autre route (x = 31 à 39) ; l'élevage est de l'autre côté, face au carrefour : un jardin avec ses box, et une maison pour la caisse.
 */
export const PLACES = ["animalerie", "salon", "elevage"] as const;
export type Place = (typeof PLACES)[number];
type Text = [string, string];
export type Box = { x: number; z: number; w: number; d: number };
export type Site = {
  key: string; name: Text; icon: string; pitch: Text; first: string; feed: Feed;
  /** murs : gauche, droite (avant et après agrandissement), fond, devant */ x0: number; edge: [number, number]; n: number; s: number;
  door: { x: number; z: number }; /** d'où arrivent et où repartent les clients */ ends: [[number, number], [number, number]]; /** maison dans un jardin (sinon : tout est dans le bâtiment), avec l'entrée au milieu du mur de devant */ house?: Box;
  cash: Box; /** x des caisses, dans l'ordre d'achat */ tills: number[]; /** clients par rangée dans la file */ row: number; coins: { x: number; z: number }; depot: Box; fountain: { x: number; z: number }; stairs?: number; lift?: number;
};
export type Feed = "food" | "savon";
export const FEEDS: readonly string[] = ["food", "savon"];
const at = (z: number, row: number, x: number, ...more: number[]) => ({ cash: { x, z, w: 2.6, d: 1.1 }, tills: [x, ...more], row, coins: { x: x - 2.9, z: z - 0.4 } });
export const SITES: Record<Place, Site> = {
  animalerie: { key: "a", name: ["Animalerie", "Pet shop"], icon: "🐰", pitch: ["Lapins, oiseaux, poissons, tortues, accessoires, et tout en haut un café à chats en terrasse. Trois étages à construire.", "Rabbits, birds, fish, turtles, accessories, and a rooftop cat café. Three floors to build."], first: "nain", feed: "food", x0: -10, edge: [12, 28], n: -9, s: 9, door: { x: 7, z: 9 }, ends: [[-6, 14.5], [19, 14.5]], ...at(6, 5, -5, 3), depot: { x: -8.6, z: -2.2, w: 1.8, d: 2.2 }, fountain: { x: 19.5, z: 5.6 }, stairs: 7.5, lift: 10.5 },
  salon: { key: "s", name: ["Salon de toilettage", "Grooming salon"], icon: "🛁", pitch: ["Les clients amènent leur animal tout sale : lave, brosse et coupe. Trois étages à construire.", "Customers bring in a dirty pet: wash, brush and trim. Three floors to build."], first: "bain", feed: "savon", x0: -3, edge: [17.5, 17.5], n: 31, s: 47, door: { x: 7, z: 31 }, ends: [[-6, 28.6], [19, 28.6]], ...at(36, 3, 2, 7.9), depot: { x: -1.6, z: 40, w: 1.8, d: 2.2 }, fountain: { x: 0, z: 0 }, stairs: 12, lift: 15 },
  elevage: { key: "e", name: ["Élevage", "Breeding farm"], icon: "🐶", pitch: ["Chiots et chatons de race, dans un grand jardin. Le client attend devant le box, tu amènes son animal à la caisse. C'est plus lent, mais chaque vente rapporte beaucoup.", "Pedigree puppies and kittens in a big garden. The customer waits at the pen, you bring the pet to the till. It is slower, but each sale earns a lot."], first: "golden", feed: "food", x0: 43, edge: [63, 77], n: 2, s: 37, door: { x: 43, z: 15 }, ends: [[41, -5], [41, 35]], house: { x: 53.3, z: 6.5, w: 16.6, d: 9 }, ...at(6.6, 2, 50, 55, 59.6), depot: { x: 46.6, z: 4.4, w: 1.8, d: 2.2 }, fountain: { x: 59.5, z: 31 } },
};
/** Bords de la rue : trottoirs et passages piétons (`crossing` : x de celui de la rue ; `gate` : z de celui qui mène à l'élevage). */
export const STREET = { left: -11.5, right: 31, north: 17.5, south: 27, crossing: 7, half: 1.9, far: 39, gate: 15, top: -7.5, bottom: 37.5 };

/** Mesures communes : enclos et vitrines (animalerie, élevage), tables de soin (salon). */
export const PEN = { z: -6.4, w: 4, d: 3, ready: 6, food: 12, sack: 4 }, SHELF = { z: 1, w: 3, d: 1.5, max: 8 }, TABLE = { z: 43, w: 3, d: 1.5 }, YARD = { w: 5, d: 3.5, ready: 4 };
/** Café à chats, sur le toit de l'animalerie : la terrasse commence à `x` ; par comptoir, deux tables (z) de deux places, et 4 tasses au plus. */
export const CAFE = { x: 17, f: 2, tables: [0.2, 5.8], size: 1.8, seat: 1.5, max: 4, sip: 5 };
/** Grandes décorations à acheter : elles remplissent la salle et attirent du monde. */
export const DECOR: Record<string, { f: number[]; box: Box }> = { "a.1voliere": { f: [1], box: { x: 20, z: 6.3, w: 12, d: 3.8 } }, "a.2aquarium": { f: [2], box: { x: 11.2, z: 6.5, w: 7.6, d: 3 } }, "s.detente": { f: [0, 1, 2], box: { x: 14.7, z: 38.2, w: 4.4, d: 1.7 } }, "e.agilite": { f: [0], box: { x: 70, z: 15.2, w: 10, d: 3 } } };

/**
 * Un emplacement qui rapporte. `pen` : enclos à nourrir, puis vitrine ; `goods` : cartons livrés tout seuls, puis rayon ;
 * `cafe` : comptoir qui prépare tout seul, puis tables de la terrasse où les clients s'assoient ;
 * `care` : table où l'on soigne l'animal d'un client (`seats` : combien à la fois, `w` et `d` : taille) ; `yard` : box du jardin, à nourrir ; le client attend devant et on amène l'animal à la caisse.
 */
export type Slot = { id: string; place: Place; kind: "pen" | "goods" | "cafe" | "care" | "yard"; f: number; x: number; z: number; price: number; time: number; name: Text; family: string; w: number; d: number; seats: number };
const A = [-6, -1, 4, 14.5, 19.5, 24.5], S = [0, 5, 10, 15];
const slot = (place: Place, kind: Slot["kind"], id: string, f: number, x: number, price: number, time: number, fr: string, en: string, family = id, w = TABLE.w, d = TABLE.d, seats = 1): Slot => ({ id, place, kind, f, x, z: kind === "care" ? TABLE.z : PEN.z, price, time, name: [fr, en], family, w, d, seats });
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
  slot("animalerie", "pen", "hamster", 1, A[4], 60, 3.4, "Hamsters", "Hamsters", "cochon"),
  slot("animalerie", "pen", "tortue", 1, A[5], 62, 3.6, "Tortues", "Turtles"),
  slot("animalerie", "pen", "clown", 2, A[0], 64, 3.6, "Poissons-clowns", "Clownfish", "poisson"),
  slot("animalerie", "pen", "combattant", 2, A[1], 74, 3.8, "Combattants", "Betta fish", "poisson"),
  slot("animalerie", "pen", "chirurgien", 2, A[2], 88, 4, "Chirurgiens bleus", "Blue tangs", "poisson"),
  slot("animalerie", "pen", "angora", 2, A[3], 105, 4.2, "Lapins angoras", "Angora rabbits", "lapin"),
  slot("animalerie", "cafe", "cafe", 2, A[4], 115, 2.6, "Café à chats", "Cat café"),
  slot("animalerie", "cafe", "gateau", 2, A[5], 135, 3, "Gâteaux", "Cakes"),
  slot("salon", "care", "bain", 0, S[0], 10, 2.4, "Bain", "Bath"),
  slot("salon", "care", "brossage", 0, S[1], 15, 2.4, "Brossage", "Brushing"),
  slot("salon", "care", "coupe", 0, S[2], 24, 2.8, "Coupe", "Haircut"),
  slot("salon", "care", "sechage", 0, S[3], 28, 2.6, "Séchage", "Drying"),
  slot("salon", "care", "spa", 1, 2.7, 50, 3.6, "Grand spa", "Big spa", "spa", 8.4, 3.6, 3),
  slot("salon", "care", "griffes", 1, S[2], 64, 2.6, "Griffes", "Nail care"),
  slot("salon", "care", "massage", 1, S[3], 72, 2.8, "Massage", "Massage"),
  slot("salon", "care", "noeud", 2, S[0], 95, 2.8, "Nœuds et parfum", "Bows and scent"),
  slot("salon", "care", "photo", 2, 6.4, 130, 3, "Studio photo", "Photo studio", "photo", 6, 3.4),
  slot("salon", "care", "podium", 2, 13.9, 150, 3.4, "Podium", "Catwalk", "podium", 5.4, 3, 2),
  ...([["golden", 47.5, 22, 20, 6, "Golden retrievers", "Golden retrievers", "chien"], ["tigre", 55, 22, 34, 6.5, "Chats tigrés", "Tabby cats", "chat"], ["husky", 47.5, 31, 56, 7, "Huskys", "Huskies", "chien"], ["siamois", 64, 22, 130, 7.5, "Siamois", "Siamese cats", "chat"], ["teckel", 71.5, 22, 220, 8, "Teckels", "Dachshunds", "chien"], ["persan", 64, 31, 360, 9, "Persans", "Persian cats", "chat"], ["caniche", 71.5, 31, 400, 9, "Caniches", "Poodles", "chien"], ["dalmatien", 55, 31, 450, 9.5, "Dalmatiens", "Dalmatians", "chien"], ["berger", 66.3, 7, 500, 9.5, "Bergers allemands", "German shepherds", "chien"], ["corgi", 73.3, 7, 560, 10, "Corgis", "Corgis", "chien"]] as const)
    .map(([id, x, z, price, time, fr, en, family]): Slot => ({ ...slot("elevage", "yard", id, 0, x, price, time, fr, en, family), z })),
];
export const SLOT: Record<string, Slot> = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
/** Animaux que les clients amènent au salon. */
export const GUESTS = ["golden", "husky", "teckel", "tigre", "siamois", "persan", "nain", "angora", "caniche", "dalmatien", "berger", "corgi"];

/** Zones à débloquer : on se place dessus et l'argent s'écoule. `cost` : prix de base, multiplié selon l'ordre d'ouverture du lieu. */
export type Pad = { id: string; place: Place; kind: "place" | "slot" | "caisse" | "caissier" | "soigneur" | "serveur" | "menage" | "deco" | "agrandir" | "fontaine" | "etage" | "ascenseur"; cost: number; after: string[]; x: number; z: number; f: number; name: Text };
const open = (place: Place): Pad => { const { door, name } = SITES[place]; return { id: place, place, kind: "place", cost: 0, after: [], x: door.x + (place === "salon" ? 0 : place === "elevage" ? -2 : 3.5), z: place === "salon" ? 29 : place === "elevage" ? door.z : 12.8, f: 0, name }; };
const sell = (id: string, cost: number, ...after: string[]): Pad => { const s = SLOT[id]; return { id, place: s.place, kind: "slot", cost, after, x: s.x, z: s.kind === "care" ? s.z - s.d / 2 - 1.45 : s.kind === "yard" ? s.z + 3 : -3, f: s.f, name: s.name }; };
const crew = (place: Place, id: string, cost: number, x: number, z: number, f: number, fr: string, en: string, ...after: string[]): Pad => ({ id: `${SITES[place].key}.${id}`, place, kind: (DECOR[`${SITES[place].key}.${id}`] ? "deco" : id.replace(/\d/g, "")) as Pad["kind"], cost, after, x, z, f, name: [fr, en] });
/** L'équipe d'un étage : 2 caisses, 2 caissiers, 2 soigneurs. La 1re caisse est offerte avec l'étage. `f` précède le nom aux étages (« a.1caissier »). */
function team(place: Place, f: number, cost: [number, number, number, number, number], first: string, second: string): Pad[] {
  const s = SITES[place], k = f ? String(f) : "", id = (x: string) => `${s.key}.${k}${x}`, z = s.cash.z + 1.5, x = place === "elevage" ? 52.5 : f === 0 && place === "salon" ? 5.4 : s.cash.x + (place === "salon" ? 3.1 : 3.9);
  const [help, help2]: Text[] = place === "salon" ? [["Toiletteur", "Groomer"], ["2e toiletteur", "2nd groomer"]] : place === "elevage" ? [["Éleveur", "Breeder"], ["2e éleveur", "2nd breeder"]] : [["Soigneur", "Keeper"], ["2e soigneur", "2nd keeper"]];
  const [hx, hz] = place === "salon" ? (f ? [10.9, 38.2] : [15.6, 38.3]) : place === "elevage" ? [51, 15] : f === 1 ? [10.4, 6.4] : f ? [9.4, 3.4] : [s.cash.x + 14.4, 3.4];
  return [
    crew(place, k + "caissier", cost[0], x, z, f, "Caissier", "Cashier", first),
    crew(place, k + "soigneur", cost[1], hx, hz, f, help[0], help[1], ...(f ? [first] : [id("caissier")])),
    crew(place, k + "caisse2", cost[2], s.tills[1], z, f, "2e caisse", "2nd till", id("caissier"), second),
    crew(place, k + "caissier2", cost[3], x, z, f, "2e caissier", "2nd cashier", id("caisse2")),
    crew(place, k + "soigneur2", cost[4], hx, hz, f, help2[0], help2[1], id("soigneur"), second),
  ];
}
export const PADS: Pad[] = [
  open("animalerie"), open("salon"), open("elevage"),
  sell("nourriture", 40),
  ...team("animalerie", 0, [90, 320, 500, 600, 900], "nourriture", "rouge"),
  sell("rouge", 220, "nourriture"),
  crew("animalerie", "agrandir", 1100, 10.4, -0.4, 0, "Agrandir", "Expand", "rouge", "a.soigneur"),
  crew("animalerie", "menage", 700, 9.8, 6.9, 0, "Agent d'entretien", "Cleaner", "a.soigneur"),
  sell("cochon", 1700, "a.agrandir"),
  sell("accessoire", 2300, "cochon"),
  crew("animalerie", "etage1", 3000, 7.5, -2.4, 0, "1er étage", "1st floor", "accessoire"),
  sell("belier", 3400, "accessoire"),
  sell("canari", 3900, "a.etage1"),
  ...team("animalerie", 1, [1600, 2000, 2400, 2800, 3200], "canari", "perruche"),
  sell("perruche", 5400, "canari"),
  crew("animalerie", "fontaine", 6000, 19.5, 6.3, 0, "Fontaine", "Fountain", "belier"),
  crew("animalerie", "ascenseur", 7000, 10.5, -4.4, 0, "Ascenseur", "Lift", "perruche"),
  sell("rosette", 8000, "perruche"),
  sell("perroquet", 9500, "rosette"),
  sell("hamster", 10000, "perroquet"),
  sell("tortue", 10500, "hamster"),
  crew("animalerie", "1voliere", 9000, 20, 6.3, 1, "Grande volière", "Big aviary", "tortue"),
  crew("animalerie", "etage2", 11000, 9.5, 3.4, 1, "2e étage", "2nd floor", "a.ascenseur"),
  sell("clown", 12000, "a.etage2"),
  ...team("animalerie", 2, [4000, 5000, 6000, 6500, 7500], "clown", "combattant"),
  sell("combattant", 15000, "clown"),
  sell("chirurgien", 17000, "combattant"),
  sell("angora", 20000, "chirurgien"),
  crew("animalerie", "2aquarium", 12000, 11.2, 6.5, 2, "Aquarium géant", "Giant aquarium", "chirurgien"),
  sell("cafe", 22000, "angora"),
  crew("animalerie", "2serveur", 8000, 22, 3, 2, "Serveur du café", "Café waiter", "cafe"),
  sell("gateau", 25000, "cafe"),
  sell("brossage", 40),
  ...team("salon", 0, [90, 320, 500, 600, 900], "brossage", "coupe"),
  sell("coupe", 220, "brossage"),
  sell("sechage", 1300, "coupe", "s.soigneur"),
  crew("salon", "menage", 700, 12.5, 45.5, 0, "Agent d'entretien", "Cleaner", "s.soigneur"),
  crew("salon", "etage1", 1700, 12, 37.6, 0, "1er étage", "1st floor", "coupe", "s.soigneur"),
  sell("spa", 2300, "s.etage1"),
  ...team("salon", 1, [1000, 1400, 1800, 2100, 2600], "spa", "griffes"),
  sell("griffes", 4200, "spa"),
  sell("massage", 5000, "griffes"),
  crew("salon", "ascenseur", 5400, 15, 35.6, 0, "Ascenseur", "Lift", "griffes"),
  crew("salon", "etage2", 7200, 14, 38, 1, "2e étage", "2nd floor", "s.ascenseur"),
  sell("noeud", 8800, "s.etage2"),
  ...team("salon", 2, [3000, 4000, 4800, 5400, 6500], "noeud", "photo"),
  sell("photo", 13000, "noeud"),
  sell("podium", 16000, "photo"),
  crew("salon", "detente", 6000, 14.7, 38.2, 0, "Coins détente", "Rest areas", "s.etage2", "s.soigneur2", "sechage"),
  sell("tigre", 40),
  ...team("elevage", 0, [90, 320, 500, 600, 900], "tigre", "husky"),
  sell("husky", 220, "tigre"),
  crew("elevage", "agrandir", 1100, 60.5, 17, 0, "Agrandir", "Expand", "husky", "e.soigneur"),
  crew("elevage", "menage", 700, 56.5, 14, 0, "Agent d'entretien", "Cleaner", "e.soigneur"),
  sell("siamois", 1900, "e.agrandir"),
  sell("teckel", 4500, "siamois"),
  crew("elevage", "fontaine", 6500, 59.5, 30.4, 0, "Fontaine", "Fountain", "teckel"),
  sell("persan", 9000, "teckel"),
  crew("elevage", "caisse3", 3000, 59.6, 8.1, 0, "3e caisse", "3rd till", "e.caissier2", "teckel"),
  crew("elevage", "caissier3", 3600, 57.3, 8.1, 0, "3e caissier", "3rd cashier", "e.caisse3"),
  crew("elevage", "soigneur3", 4800, 51, 15, 0, "3e éleveur", "3rd breeder", "e.soigneur2", "teckel"),
  sell("caniche", 11000, "persan"),
  crew("elevage", "agilite", 8000, 70, 15.2, 0, "Parcours d'agilité", "Agility course", "caniche"),
  sell("dalmatien", 13000, "caniche"),
  sell("berger", 15500, "dalmatien"),
  sell("corgi", 18000, "berger"),
];
export const PAD: Record<string, Pad> = Object.fromEntries(PADS.map((p) => [p.id, p]));
/** Prix d'ouverture du 2e et du 3e lieu ; ce qui s'y débloque coûte plus cher ; plus on a de lieux qui tournent tout seuls, mieux on vend. */
export const OPENING = [0, 3000, 15000], LATER = [1, 2.5, 8], FAME = [1, 1.6, 2.6];

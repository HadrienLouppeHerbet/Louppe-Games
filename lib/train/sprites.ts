/**
 * Catalogue des visuels du « Dernier Wagon » (généré depuis le pack d'assets).
 * Fichiers : public/games/train/assets/… (WebP, moitié de la taille d'origine).
 * Sprites personnages : 192 × 192, point d'appui des pieds en (96, 168).
 */
export const ASSET_BASE = "/games/train/assets";

export const CHARACTERS = [
  {
    "id": "luz",
    "name": "Luz"
  },
  {
    "id": "imani",
    "name": "Imani"
  },
  {
    "id": "hana",
    "name": "Hana"
  },
  {
    "id": "june",
    "name": "June"
  },
  {
    "id": "ines",
    "name": "Inès"
  },
  {
    "id": "eli",
    "name": "Eli"
  },
  {
    "id": "silas",
    "name": "Silas"
  },
  {
    "id": "kenji",
    "name": "Kenji"
  },
  {
    "id": "mateo",
    "name": "Mateo"
  },
  {
    "id": "oscar",
    "name": "Oscar"
  },
  {
    "id": "amos",
    "name": "Amos"
  },
  {
    "id": "ruth",
    "name": "Ruth"
  },
  {
    "id": "silas-cendre",
    "name": "Silas Cendre"
  },
  {
    "id": "celeste",
    "name": "Céleste"
  },
  {
    "id": "nora",
    "name": "Nora"
  },
  {
    "id": "eli-rivers",
    "name": "Eli Rivers"
  },
  {
    "id": "agnes",
    "name": "Agnès"
  },
  {
    "id": "julian",
    "name": "Julián"
  },
  {
    "id": "mei-lin",
    "name": "Mei Lin"
  },
  {
    "id": "gaspard",
    "name": "Gaspard"
  }
] as const;
export type CharacterId = (typeof CHARACTERS)[number]["id"];

export type AnimName = "normal" | "allonge" | "tir" | "avance" | "echelle" | "demi-tour" | "cheval";
export const ANIMS: Record<AnimName, { durations: number[]; loop: boolean; frames: number }> = {
  "normal": {
    "durations": [
      1000
    ],
    "loop": true,
    "frames": 1
  },
  "allonge": {
    "durations": [
      1000
    ],
    "loop": true,
    "frames": 1
  },
  "tir": {
    "durations": [
      90,
      60,
      80,
      130
    ],
    "loop": false,
    "frames": 4
  },
  "avance": {
    "durations": [
      105,
      105,
      105,
      105
    ],
    "loop": true,
    "frames": 4
  },
  "echelle": {
    "durations": [
      115,
      115,
      115,
      115
    ],
    "loop": true,
    "frames": 4
  },
  "demi-tour": {
    "durations": [
      80,
      75,
      80
    ],
    "loop": false,
    "frames": 3
  },
  "cheval": {
    "durations": [
      90,
      85,
      85,
      95
    ],
    "loop": true,
    "frames": 4
  }
};

export const EFFECTS = {
  "eclair-tir": {
    "durations": [
      45,
      40,
      40
    ],
    "frames": 3,
    "dirs": [
      "droite",
      "gauche"
    ]
  },
  "balle": {
    "durations": [
      50
    ],
    "frames": 1,
    "dirs": [
      "droite",
      "gauche"
    ]
  },
  "impact": {
    "durations": [
      48,
      48,
      55,
      65
    ],
    "frames": 4,
    "dirs": [
      "centre"
    ]
  },
  "poussiere": {
    "durations": [
      48,
      48,
      55,
      65
    ],
    "frames": 4,
    "dirs": [
      "centre"
    ]
  }
} as const;

export const SPRITE = { size: 192, footX: 96, footY: 168, muzzle: { droite: [152, 98], gauche: [40, 98] } } as const;

export const frameUrl = (char: string, anim: AnimName, dir: "droite" | "gauche", i: number) =>
  `${ASSET_BASE}/chars/${char}/${anim}/${dir}/${i + 1}.webp`;
export const portraitUrl = (char: string) => `${ASSET_BASE}/chars/${char}/portrait.webp`;
export const cardUrl = (key: string) => `${ASSET_BASE}/cards/${key}.webp`;
export const trainUrl = (key: "wagon" | "locomotive" | "echelle" | "cheval") => `${ASSET_BASE}/train/${key}.webp`;
export const effectUrl = (fx: string, dir: string, i: number) => `${ASSET_BASE}/effects/${fx}/${dir}/${i + 1}.webp`;

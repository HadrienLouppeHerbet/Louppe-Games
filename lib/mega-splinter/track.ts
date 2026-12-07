export const SLUG = "mega-splinter";
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const VIEW = { width: 864, height: 486 };
export const TRACK = { left: 140, right: 2020, upper: 320, lower: 660 };
export const OBSTACLES = [
  { x: 630, y: 320, width: 76, height: 48 },
  { x: 1280, y: 320, width: 95, height: 60 },
  { x: 1590, y: 660, width: 90, height: 56 },
  { x: 840, y: 660, width: 82, height: 46 },
];
export const ANCHORS = [
  { x: 520, y: 135 }, { x: 785, y: 120 }, { x: 1430, y: 125 },
  { x: 1460, y: 465 }, { x: 1100, y: 465 }, { x: 720, y: 455 },
];
export const CHARACTERS = {
  surge: { name: "Surge", color: "#35f1d0" },
  ember: { name: "Ember", color: "#ff9148" },
  volt: { name: "Volt", color: "#fee36a" },
  ripple: { name: "Ripple", color: "#7fb4ff" },
  nova: { name: "Nova", color: "#ee8afb" },
  moss: { name: "Moss", color: "#b1ed7a" },
};
export type Character = keyof typeof CHARACTERS;

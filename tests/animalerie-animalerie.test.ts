import { test } from "node:test";
import { whole } from "./animalerie-joueur.ts";

test("en commençant par animalerie, un joueur débloque tout, à un bon rythme", () => whole("animalerie"));

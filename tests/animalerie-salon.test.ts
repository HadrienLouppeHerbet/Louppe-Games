import { test } from "node:test";
import { whole } from "./animalerie-joueur.ts";

test("en commençant par salon, un joueur débloque tout, à un bon rythme", () => whole("salon"));

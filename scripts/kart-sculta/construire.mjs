// node construire.mjs [nom...] : écrit les scripts, les fait modéliser par Sculta, garde un .glb par modèle
import { mkdirSync, writeFileSync } from "node:fs"; import { spawn } from "node:child_process"; import { all } from "./engins.mjs";
mkdirSync("out", { recursive: true });
const SC = process.env.SCULTA, only = process.argv.slice(2);
await Promise.all(all().filter((m) => !only.length || only.includes(m.name)).map((m) => new Promise((ok) => { writeFileSync(`out/${m.name}.sculta`, m.text); const p = spawn(process.execPath, [SC, "eval", "--scene", "--no-strict", "--out", `out/${m.name}.glb`, `out/${m.name}.sculta`]); let o = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (o += d)); p.on("close", (c) => { const bad = o.split("\n").filter((l) => /err|fail|warn|invalid|unknown/i.test(l)); console.log(m.name, "code", c, bad.slice(0, 6).join("\n   ").slice(0, 900) || o.trim().split("\n").at(-1).slice(0, 200)); ok(); }); })));

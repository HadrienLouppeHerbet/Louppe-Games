"use client";
/**
 * Espace formateur : télécharger les avatars des élèves (anonymisés) pour les faire analyser par une IA.
 *  - un rapport JSON (catalogue du pack, statistiques, combinaisons, chaque avatar) ;
 *  - une planche PNG de tous les avatars, numérotés comme dans le rapport (A001…).
 */
import { useState } from "react";
import { renderAvatar } from "@/lib/avatar/render";
import { avatarRef, buildAvatarReport, withAvatars, type ExportStudent } from "@/lib/avatar/export";

const stamp = () => new Date().toISOString().slice(0, 10);

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function contactSheet(students: ExportStudent[], onProgress: (n: number) => void) {
  const avs = withAvatars(students);
  const CELL = 256, LABEL = 34, COLS = Math.min(10, Math.max(1, avs.length));
  const rows = Math.ceil(avs.length / COLS);
  const sheet = document.createElement("canvas");
  sheet.width = COLS * CELL;
  sheet.height = rows * (CELL + LABEL);
  const ctx = sheet.getContext("2d")!;
  ctx.fillStyle = "#f4f1e8";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [i, a] of avs.entries()) {
    const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * (CELL + LABEL);
    ctx.fillStyle = i % 2 ? "#e9e4d6" : "#efeadd";
    ctx.fillRect(x, y, CELL, CELL + LABEL);
    const c = await renderAvatar(a.avatar); // même moteur que l’export PNG et l’affichage
    ctx.drawImage(c, x, y, CELL, CELL);
    c.width = c.height = 0;
    ctx.fillStyle = "#2b2b2b";
    ctx.font = "bold 18px system-ui, sans-serif";
    ctx.fillText(`${avatarRef(i)} · ${a.classe}`, x + CELL / 2, y + CELL + LABEL / 2);
    onProgress(i + 1);
  }
  return new Promise<Blob>((ok, ko) => sheet.toBlob((b) => (b ? ok(b) : ko(new Error("Image trop grande."))), "image/png"));
}

export default function AvatarExport({ students }: { students: ExportStudent[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const count = students.filter((s) => s.avatar).length;

  async function run(kind: "json" | "png") {
    setErr(null);
    try {
      if (kind === "json") {
        const report = buildAvatarReport(students);
        download(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }), `avatars-eleves-${stamp()}.json`);
      } else {
        setBusy(`0 / ${count}`);
        const blob = await contactSheet(students, (n) => setBusy(`${n} / ${count}`));
        download(blob, `avatars-eleves-${stamp()}.png`);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>🎨 Exporter les avatars ({count})</h3>
        <span className="row">
          <button className="btn small" disabled={!count || !!busy} onClick={() => run("json")}>📄 Rapport (JSON)</button>
          <button className="btn secondary small" disabled={!count || !!busy} onClick={() => run("png")}>{busy ? `⏳ ${busy}` : "🖼️ Planche d'images (PNG)"}</button>
        </span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Pour les faire analyser par une IA : le rapport liste chaque avatar, les éléments les plus et les moins choisis, et les combinaisons fréquentes ; la planche montre tous les avatars, avec les mêmes numéros (A001…).
        Les élèves sont anonymes : seuls leur numéro et leur classe apparaissent, jamais leur nom.
      </p>
      {err && <div className="error">{err}</div>}
    </div>
  );
}

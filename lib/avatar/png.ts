/**
 * Encodage PNG rapide dans le navigateur, pour les exports de centaines d'images.
 * canvas.toBlob() encode pendant les « temps morts » du navigateur : jusqu'à une seconde par image de 512 × 512,
 * soit des dizaines de minutes pour le diagnostic complet. Ici : pixels lus d'un coup, filtre PNG « Up »
 * et compression zlib native (CompressionStream) — environ 30 ms par image, mêmes pixels, fichiers plus petits.
 */
import { crc32 } from "./zip.ts";

const SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type: string, data: Uint8Array) {
  const b = new Uint8Array(12 + data.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
  b.set(data, 8);
  v.setUint32(8 + data.length, crc32(b.subarray(4, 8 + data.length)));
  return b;
}

/** Pixels RVBA (non prémultipliés, comme getImageData) → fichier PNG 8 bits RVBA. */
export async function encodeRgba(d: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const row = w * 4;
  const raw = new Uint8Array((row + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (row + 1), r = y * row;
    if (y === 0) {
      raw[o] = 0; // aucun filtre
      raw.set(d.subarray(0, row), o + 1);
    } else {
      raw[o] = 2; // filtre « Up » : différence avec la ligne du dessus (compresse bien les aplats)
      for (let x = 0; x < row; x++) raw[o + 1 + x] = (d[r + x] - d[r - row + x]) & 255;
    }
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 6; // RVBA
  return new Blob([SIGNATURE, chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))] as BlobPart[], { type: "image/png" });
}

/** Canevas → PNG (repli sur toBlob si le navigateur ne connaît pas CompressionStream). */
export async function encodePng(c: HTMLCanvasElement): Promise<Blob> {
  if (typeof CompressionStream === "undefined")
    return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Encodage PNG impossible."))), "image/png"));
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
  return encodeRgba(d, c.width, c.height);
}

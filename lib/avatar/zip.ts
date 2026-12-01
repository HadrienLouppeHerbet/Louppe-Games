/**
 * Écriture d'une archive ZIP dans le navigateur, sans dépendance : fichiers « stockés » (sans compression,
 * les PNG le sont déjà), noms en UTF-8. Les contenus restent des Blob jusqu'à l'assemblage final.
 * Limites du format ZIP classique : 65 535 fichiers et 4 Go.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

type Entry = { name: Uint8Array; crc: number; size: number; offset: number; time: number; date: number };

function dosTime(d: Date) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export class ZipWriter {
  private parts: BlobPart[] = [];
  private entries: Entry[] = [];
  private offset = 0;
  private names = new Set<string>();
  private readonly stamp = dosTime(new Date());

  get count() {
    return this.entries.length;
  }
  get size() {
    return this.offset;
  }

  /** Ajoute un fichier (texte, octets ou Blob). Un nom déjà utilisé est refusé. */
  async add(path: string, data: string | Uint8Array | Blob) {
    if (this.names.has(path)) throw new Error(`Fichier en double dans l'archive : ${path}`);
    this.names.add(path);
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer());
    const name = new TextEncoder().encode(path);
    const crc = crc32(bytes);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x0800, true); // noms en UTF-8
    h.setUint16(8, 0, true); // stocké
    h.setUint16(10, this.stamp.time, true);
    h.setUint16(12, this.stamp.date, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, bytes.length, true);
    h.setUint32(22, bytes.length, true);
    h.setUint16(26, name.length, true);
    h.setUint16(28, 0, true);
    this.entries.push({ name, crc, size: bytes.length, offset: this.offset, ...this.stamp });
    // les octets sont recopiés dans un Blob : le tableau d'origine peut être libéré
    this.parts.push(h.buffer, name as BlobPart, new Blob([bytes as BlobPart]));
    this.offset += 30 + name.length + bytes.length;
    if (this.offset > 0xffffffff) throw new Error("Archive trop volumineuse (plus de 4 Go) : exportez les parties séparément.");
    if (this.entries.length > 65535) throw new Error("Trop de fichiers (plus de 65 535) : exportez les parties séparément.");
  }

  /** Termine l'archive. */
  finish(): Blob {
    const cdStart = this.offset;
    const cd: BlobPart[] = [];
    let cdSize = 0;
    for (const e of this.entries) {
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true);
      c.setUint16(12, e.time, true);
      c.setUint16(14, e.date, true);
      c.setUint32(16, e.crc, true);
      c.setUint32(20, e.size, true);
      c.setUint32(24, e.size, true);
      c.setUint16(28, e.name.length, true);
      c.setUint32(42, e.offset, true);
      cd.push(c.buffer, e.name as BlobPart);
      cdSize += 46 + e.name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, this.entries.length, true);
    end.setUint16(10, this.entries.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, cdStart, true);
    return new Blob([...this.parts, ...cd, end.buffer], { type: "application/zip" });
  }
}

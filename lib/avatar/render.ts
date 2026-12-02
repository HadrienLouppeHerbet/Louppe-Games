/** Export de l'avatar en PNG transparent 512 × 512 (côté navigateur), avec les mêmes calques que l'affichage. */
import { assetUrl, AV_SIZE, layersOf, type AvatarConfig, type DrawLayer } from "./avatar.ts";
import { IDENTITY, type Transform } from "./transforms.ts";

function load(src: string) {
  return new Promise<HTMLImageElement>((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new Error("Image introuvable : " + src));
    img.src = assetUrl(src);
  });
}

/** Pose un PNG 512 × 512 avec sa transformation (agrandissement puis décalage, en pixels du canevas). */
function place(ctx: CanvasRenderingContext2D, img: CanvasImageSource, t: Transform = IDENTITY) {
  ctx.drawImage(img, t.dx, t.dy, AV_SIZE * t.sx, AV_SIZE * t.sy);
}

/**
 * Dessine un calque sur ctx (512 × 512). Calque masqué (cheveux sous le chapeau, prise de main) :
 * découpé à part avec son masque avant d'être posé. Même règle que l'affichage HTML (components/AvatarView.tsx).
 */
export function paintLayer(ctx: CanvasRenderingContext2D, l: Pick<DrawLayer, "transform" | "maskTransform"> & { mask?: string }, img: CanvasImageSource, mask?: CanvasImageSource | null) {
  if (!l.mask || !mask) {
    place(ctx, img, l.transform);
    return;
  }
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = AV_SIZE;
  const t = tmp.getContext("2d")!;
  place(t, img, l.transform);
  t.globalCompositeOperation = "destination-in";
  place(t, mask, l.maskTransform);
  ctx.drawImage(tmp, 0, 0);
  tmp.width = tmp.height = 0; // libère sa mémoire tout de suite (exports de centaines d'avatars)
}

export async function renderAvatar(av: AvatarConfig): Promise<HTMLCanvasElement> {
  const layers = layersOf(av);
  const imgs = await Promise.all(layers.map((l) => Promise.all([load(l.src), l.mask ? load(l.mask) : null])));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AV_SIZE;
  const ctx = canvas.getContext("2d")!;
  for (const [i, [img, mask]] of imgs.entries()) paintLayer(ctx, layers[i], img, mask);
  return canvas;
}

export async function downloadAvatar(av: AvatarConfig, filename = "mon-avatar.png") {
  const canvas = await renderAvatar(av);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("Export impossible.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

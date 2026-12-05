/** Export de l'avatar en PNG transparent (côté navigateur), avec la même règle que l'affichage (components/AvatarView.tsx). */
import { ANCHOR, assetUrl, CANVAS, cleanAvatar, DEFAULT_AVATAR, fitFor, type AvatarConfig } from "./avatar.ts";

const OUT = 512;

function load(src: string) {
  return new Promise<HTMLImageElement>((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new Error("Image introuvable : " + src));
    img.src = src;
  });
}

export async function renderAvatar(input: AvatarConfig): Promise<HTMLCanvasElement> {
  const av = cleanAvatar(input) ?? DEFAULT_AVATAR;
  const [animal, hat] = await Promise.all([load(assetUrl("animaux", av.animal)), av.hat ? load(assetUrl("accessoires", av.hat)) : null]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = OUT;
  const ctx = canvas.getContext("2d")!;
  const k = OUT / CANVAS;
  ctx.drawImage(animal, 0, 0, OUT, OUT);
  if (hat && av.hat) {
    const { dx, dy, scale } = fitFor(av.animal, av.hat);
    // mise à l'échelle autour du point fixe, puis décalage
    ctx.save();
    ctx.translate((ANCHOR.x + dx) * k, (ANCHOR.y + dy) * k);
    ctx.scale(scale, scale);
    ctx.translate(-ANCHOR.x * k, -ANCHOR.y * k);
    ctx.drawImage(hat, 0, 0, OUT, OUT);
    ctx.restore();
  }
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

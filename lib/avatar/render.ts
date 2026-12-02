/** Export de l'avatar en PNG transparent 512 × 512 (côté navigateur), avec les mêmes calques que l'affichage. */
import { assetUrl, AV_SIZE, layersOf, type AvatarConfig } from "./avatar.ts";

function load(src: string) {
  return new Promise<HTMLImageElement>((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new Error("Image introuvable : " + src));
    img.src = assetUrl(src);
  });
}

export async function renderAvatar(av: AvatarConfig): Promise<HTMLCanvasElement> {
  const layers = layersOf(av);
  const imgs = await Promise.all(layers.map((l) => Promise.all([load(l.src), l.mask ? load(l.mask) : null])));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AV_SIZE;
  const ctx = canvas.getContext("2d")!;
  for (const [img, mask] of imgs) {
    if (!mask) {
      ctx.drawImage(img, 0, 0, AV_SIZE, AV_SIZE);
      continue;
    }
    // calque masqué (cheveux sous le chapeau) : on le découpe à part avant de le poser
    const tmp = document.createElement("canvas");
    tmp.width = tmp.height = AV_SIZE;
    const t = tmp.getContext("2d")!;
    t.drawImage(img, 0, 0, AV_SIZE, AV_SIZE);
    t.globalCompositeOperation = "destination-in";
    t.drawImage(mask, 0, 0, AV_SIZE, AV_SIZE);
    ctx.drawImage(tmp, 0, 0);
    tmp.width = tmp.height = 0; // libère sa mémoire tout de suite (exports de centaines d'avatars)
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

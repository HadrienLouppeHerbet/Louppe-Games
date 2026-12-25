/** Césure d'un mot long, au plus près du milieu (« moisson-neuse ») : sur téléphone il passe sur deux lignes au lieu de rapetisser. */
export function cutWord(w: string) {
  if (w.length < 10) return [w];
  const at = [...w.matchAll(/[bcdfgp][lr]|[tv]r|[cpt]h|gn|qu|[bcçdfghjklmnpqrstvwxz](?=[aeiouyàâéèêëîïôöûùü])/gi)].map((m) => m.index).filter((i) => i >= 2 && w.length - i >= 3);
  if (!at.length) return [w];
  const i = at.reduce((a, b) => (Math.abs(b - w.length / 2) < Math.abs(a - w.length / 2) ? b : a));
  return [w.slice(0, i), w.slice(i)];
}

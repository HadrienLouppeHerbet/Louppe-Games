import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/local", "/jeux", "/tag-tag", "/imposter", "/werewolf", "/train", "/rummy", "/tarot", "/president", "/sillons", "/affreux", "/veilleurs", "/alerte", "/gribouille", "/petitbac", "/codes", "/alpage", "/chess", "/profil", "/admin"];

/**
 * - Ancien site (Vercel) : toutes les pages affichent « Louppe Games a déménagé », sauf pour le formateur
 *   (connecté, ou sur la page de connexion formateur) qui doit encore pouvoir exporter les données.
 * - Pages réservées aux personnes connectées : sinon, retour à la page de connexion.
 *   (La vérification réelle des droits se fait dans les API.)
 */
export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const student = req.cookies.has("lg_eleve");
  const admin = req.cookies.has("lg_admin");

  if (process.env.OLD_SITE && !admin && pathname !== "/demenagement" && !(pathname === "/" && searchParams.has("formateur"))) {
    return NextResponse.rewrite(new URL("/demenagement", req.url));
  }
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();

  if (pathname.startsWith("/admin") && !admin) {
    return NextResponse.redirect(new URL("/?formateur=1", req.url));
  }
  if (!pathname.startsWith("/admin") && !student && !admin) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // toutes les pages, mais ni les API, ni les fichiers (images, sons, scripts…)
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};

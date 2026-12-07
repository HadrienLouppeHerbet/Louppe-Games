import { NextResponse, type NextRequest } from "next/server";

/**
 * Pages réservées aux personnes connectées : sinon, retour à la page de connexion.
 * (La vérification réelle des droits se fait dans les API.)
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const student = req.cookies.has("lg_eleve");
  const admin = req.cookies.has("lg_admin");

  if (pathname.startsWith("/admin") && !admin) {
    return NextResponse.redirect(new URL("/?formateur=1", req.url));
  }
  if (!pathname.startsWith("/admin") && !student && !admin) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/jeux/:path*", "/imposter/:path*", "/werewolf/:path*", "/train/:path*", "/rummy/:path*", "/mega-splinter/:path*", "/profil/:path*", "/admin/:path*"],
};

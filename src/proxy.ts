import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC_PATHS = ["/anmelden", "/auth/callback", "/passwort-vergessen", "/dev/rollen", "/api/cron", "/kein-zugriff"];

function buildCsp(nonce: string) {
  const isDev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/**
 * Läuft vor jeder Anfrage:
 *  1. Erneuert die Supabase-Sitzung (httpOnly-Cookies)
 *  2. Leitet nicht angemeldete Personen zur Anmeldung
 *  3. Setzt eine Content-Security-Policy mit Nonce
 * Die eigentliche Berechtigungsprüfung erfolgt serverseitig in Seiten/Aktionen und in der Datenbank (RLS).
 */
export async function proxy(request: NextRequest) {
  // Eigene Portal-Adresse (z. B. portal.arca-it.ch): Startseite führt direkt ins Kundenportal
  if (request.nextUrl.pathname === "/" && (request.headers.get("host") ?? "").startsWith("portal.")) {
    return NextResponse.redirect(new URL("/portal", request.url));
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Prüft die Signatur des JWT und erneuert bei Bedarf die Sitzung
  const { data } = await supabase.auth.getClaims();
  const isAuthed = !!data?.claims;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!isAuthed && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/anmelden";
    url.search = path !== "/" ? `?weiter=${encodeURIComponent(path)}` : "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    redirect.headers.set("Content-Security-Policy", csp);
    return redirect;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|arca-logo.svg|.*\\.(?:png|jpg|jpeg|gif|webp|woff2?)$).*)"],
};

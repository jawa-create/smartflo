import { NextRequest, NextResponse } from "next/server";
import { COOKIE, readSessionToken } from "./lib/token";

const publicPaths = new Set([
  "/login",
  "/api/health",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/fonts/workspace/inter.woff2",
  "/fonts/workspace/jakarta.woff2",
]);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (publicPaths.has(pathname) || pathname.startsWith("/_next/")) {
    return NextResponse.next();
  }

  const session = await readSessionToken(req.cookies.get(COOKIE)?.value);
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

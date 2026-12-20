import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken, ADMIN_COOKIE, isAdminAuthConfigured } from "@/lib/admin/sessionToken";

// Real server action IDs are long hex hashes; anything else in `Next-Action` is a probe,
// and Next logs it as a server error instead of rejecting it.
const SERVER_ACTION_ID_RE = /^[0-9a-f]{40,}$/i;

export async function proxy(request: NextRequest) {
  const actionId = request.headers.get("next-action");
  if (actionId !== null && !SERVER_ACTION_ID_RE.test(actionId)) {
    return new NextResponse(null, { status: 404 });
  }

  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/admin") && !pathname.startsWith("/api/admin")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin/login") || pathname.startsWith("/api/admin/login")) {
    return NextResponse.next();
  }

  if (!isAdminAuthConfigured()) {
    if (pathname.startsWith("/admin")) {
      const login = new URL("/admin/login", request.url);
      login.searchParams.set("error", "not-configured");
      return NextResponse.redirect(login);
    }

    if (pathname.startsWith("/api/admin") && !pathname.startsWith("/api/admin/login")) {
      return NextResponse.json(
        { error: "Admin login is not configured. Set ADMIN_PASSWORD in .env" },
        { status: 503 }
      );
    }
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const token = request.cookies.get(ADMIN_COOKIE)?.value;
    if (!(await verifySessionToken(token))) {
      if (pathname.startsWith("/api/admin") && !pathname.startsWith("/api/admin/login")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const login = new URL("/admin/login", request.url);
      login.searchParams.set("from", pathname);
      return NextResponse.redirect(login);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

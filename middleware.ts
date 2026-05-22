import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware(req) {
    const role = (req.nextauth.token as any)?.role;
    const path = req.nextUrl.pathname;

    // Chef users may only access /kitchen
    if (role === "CHEF" && !path.startsWith("/kitchen")) {
      return NextResponse.redirect(new URL("/kitchen", req.url));
    }

    // Admin/Staff routes
    const adminPaths = ["/dashboard", "/menu", "/orders", "/reports", "/settings"];
    if (adminPaths.some((p) => path.startsWith(p))) {
      if (role !== "ADMIN" && role !== "STAFF") {
        return NextResponse.redirect(new URL("/login", req.url));
      }
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
    pages: { signIn: "/login" },
  }
);

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/menu/:path*",
    "/orders/:path*",
    "/reports/:path*",
    "/settings/:path*",
    "/kitchen/:path*",
  ],
};

import { NextRequest, NextResponse } from "next/server";

export function requireAdmin(req: NextRequest): NextResponse | null {
  const configured = process.env.ADMIN_SECRET;
  if (!configured) {
    return NextResponse.json({ error: "Server misconfigured: ADMIN_SECRET missing" }, { status: 500 });
  }
  const provided = req.headers.get("x-admin-secret") || "";
  if (provided !== configured) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

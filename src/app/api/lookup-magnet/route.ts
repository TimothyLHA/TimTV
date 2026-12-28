import { NextRequest, NextResponse } from "next/server";
import { fetchCinemetaMeta } from "@/lib/cinemeta";
import { lookupMagnetMetadata, normalizeCinemetaMeta } from "@/lib/lookup";
import type { MediaType } from "@/lib/types";

async function handleLookup(body: Record<string, unknown>) {
  const imdbId = String(body?.imdb_id || "").trim();
  if (/^tt\d+$/.test(imdbId)) {
    const requestedType: MediaType = body?.media_type === "series" ? "series" : "movie";
    let type: MediaType = requestedType;
    let meta = await fetchCinemetaMeta(type, imdbId);
    if (!meta) {
      type = requestedType === "movie" ? "series" : "movie";
      meta = await fetchCinemetaMeta(type, imdbId);
    }
    if (!meta) return NextResponse.json({ error: "Cinemeta metadata not found for this IMDb ID" }, { status: 404 });
    return NextResponse.json({
      media_type: type,
      metadata: normalizeCinemetaMeta(type, meta),
      candidates: [],
      retry: false
    });
  }

  const magnetUri = String(body?.magnet_uri || "").trim();
  if (!magnetUri) return NextResponse.json({ error: "Provide magnet_uri or imdb_id" }, { status: 400 });
  // Only pass media_type when explicitly supplied so auto-detection can run,
  // and so the admin retry toggle searches the chosen type strictly.
  const requestedType: MediaType | undefined =
    body?.media_type === "movie" || body?.media_type === "series" ? body.media_type : undefined;

  const result = await lookupMagnetMetadata(magnetUri, requestedType);
  // If no candidates found, add retry flag for admin UI
  if (!result.candidates.length) {
    return NextResponse.json({
      ...result,
      retry: true
    });
  }
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    return await handleLookup(body);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Metadata lookup failed" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams;
    return await handleLookup({ magnet_uri: p.get("magnet_uri") || "", imdb_id: p.get("imdb_id") || "", media_type: p.get("media_type") || "" });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Metadata lookup failed" }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { parseMagnet } from "@/lib/magnet";
import { cleanReleaseName, detectMediaType, detectQualityTag, slugify, type MediaType } from "@/lib/detect";
import { searchCinemeta, fetchCinemetaMeta, normalizeDirector, pickTrailerYtId } from "@/lib/cinemeta";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const magnetUri = String(body?.magnet_uri || "").trim();
    const parsed = parseMagnet(magnetUri);
    if (!parsed.infoHash) return NextResponse.json({ error: "Could not parse a valid infoHash from magnet_uri" }, { status: 400 });

    const rawName = (parsed.displayName || "").trim();
    const clean = cleanReleaseName(rawName);
    const type: MediaType = body?.media_type === "movie" || body?.media_type === "series" ? body.media_type : detectMediaType(rawName);
    const qualityTag = detectQualityTag(rawName);

    let match = null as null | { id?: string; name?: string; releaseInfo?: string };
    if (clean.title) {
      const results = await searchCinemeta(type, clean.title);
      if (results.length) {
        match = clean.year
          ? (results.find((r) => String(r.releaseInfo || "").includes(clean.year!)) || results[0])
          : results[0];
      }
      if (!match) {
        const other: MediaType = type === "movie" ? "series" : "movie";
        const fallback = await searchCinemeta(other, clean.title);
        if (fallback.length) {
          match = fallback[0];
        }
      }
    }

    const imdbId = match?.id && /^tt\d+$/.test(match.id) ? match.id : null;
    const meta = imdbId ? await fetchCinemetaMeta(type, imdbId) : null;
    const directors = normalizeDirector(meta?.director);
    const trailer = pickTrailerYtId(meta);
    const primaryGenre = meta?.genres?.[0] || null;

    return NextResponse.json({
      detected: {
        info_hash: parsed.infoHash,
        title: meta?.name || match?.name || clean.title || parsed.displayName || "Untitled",
        imdb_id: imdbId,
        media_type: type,
        release_year: (meta?.releaseInfo || clean.year || "").toString().slice(0, 4) || "",
        quality_tag: qualityTag,
        poster_url: meta?.poster || null,
        background_url: meta?.background || meta?.poster || null,
        logo_url: meta?.logo || null,
        imdb_rating: meta?.imdbRating || null,
        runtime: meta?.runtime || null,
        description: meta?.description || null,
        genres: meta?.genres || [],
        cast_members: meta?.cast || [],
        directors,
        trailer_yt_id: trailer,
        suggested_category: primaryGenre ? { name: primaryGenre, slug: slugify(primaryGenre), media_type: type } : null
      }
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Auto-detect failed" }, { status: 500 });
  }
}

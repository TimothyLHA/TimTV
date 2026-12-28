import { NextRequest, NextResponse } from "next/server";
import { parseMagnet } from "@/lib/magnet";
import { detectQualityTag, type MediaType } from "@/lib/detect";
import { lookupMagnetMetadata } from "@/lib/lookup";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const magnetUri = String(body?.magnet_uri || "").trim();
    const parsed = parseMagnet(magnetUri);
    if (!parsed.infoHash) return NextResponse.json({ error: "Could not parse a valid infoHash from magnet_uri" }, { status: 400 });

    const requestedType: MediaType | undefined =
      body?.media_type === "movie" || body?.media_type === "series" ? body.media_type : undefined;
    const result = await lookupMagnetMetadata(magnetUri, requestedType);
    const qualityTag = detectQualityTag(parsed.displayName || "");

    return NextResponse.json({
      detected: {
        info_hash: parsed.infoHash,
        ...result.metadata,
        media_type: result.media_type,
        quality_tag: qualityTag,
        suggested_category: result.suggested_category
      },
      candidates: result.candidates,
      clean_title: result.clean_title
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Auto-detect failed" }, { status: 500 });
  }
}

import { NextRequest } from "next/server";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import { fetchCinemetaMeta, pickTrailerYtId, normalizeDirector } from "@/lib/cinemeta";
import type { MediaType } from "@/lib/types";

export async function GET(_req: NextRequest, { params }: { params: { type: string; id: string } }) {
  const type = params.type as MediaType;
  const imdb = params.id.trim();
  if ((type !== "movie" && type !== "series") || !/^tt\d+$/.test(imdb)) {
    return jsonWithCors({ error: "Invalid type or IMDb ID" }, { status: 400 });
  }
  const meta = await fetchCinemetaMeta(type, imdb, 8000);
  if (!meta) return jsonWithCors({ error: "No Cinemeta metadata found" }, { status: 404 });
  return jsonWithCors({
    meta: {
      ...meta,
      director: normalizeDirector(meta.director),
      trailer_yt_id: pickTrailerYtId(meta)
    }
  });
}

export async function OPTIONS() {
  return optionsWithCors();
}

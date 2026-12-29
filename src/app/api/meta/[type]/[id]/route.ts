import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import { fetchCinemetaMeta, normalizeDirector, pickTrailerYtId } from "@/lib/cinemeta";
import { searchCinemetaBestMatch } from "@/lib/lookup";
import type { MediaType, SavedMagnet } from "@/lib/types";

function cinemetaToStremioMeta(type: MediaType, imdbId: string, cinemeta: NonNullable<Awaited<ReturnType<typeof fetchCinemetaMeta>>>) {
  const meta: Record<string, unknown> = {
    id: imdbId,
    type,
    name: cinemeta.name || "Untitled",
    poster: cinemeta.poster || undefined,
    background: cinemeta.background || cinemeta.poster || undefined,
    description: cinemeta.description || undefined,
    releaseInfo: cinemeta.releaseInfo || undefined
  };
  if (cinemeta.logo) meta.logo = cinemeta.logo;
  if (cinemeta.runtime) meta.runtime = cinemeta.runtime;
  if (cinemeta.imdbRating) meta.imdbRating = cinemeta.imdbRating;
  if (cinemeta.genres?.length) meta.genres = cinemeta.genres;
  if (cinemeta.cast?.length) meta.cast = cinemeta.cast;
  const directors = normalizeDirector(cinemeta.director);
  if (directors.length) meta.director = directors;
  const trailerYtId = pickTrailerYtId(cinemeta);
  if (trailerYtId) meta.trailers = [{ source: trailerYtId, type: "Trailer" }];
  return meta;
}

function parseId(id: string): { imdbId: string | null; uuid: string | null } {
  const imdbMatch = id.match(/^(tt\d+)/i);
  if (imdbMatch) return { imdbId: imdbMatch[1], uuid: null };
  if (id.startsWith("timtv:")) return { imdbId: null, uuid: id.slice("timtv:".length) };
  return { imdbId: null, uuid: null };
}

export async function GET(_req: NextRequest, { params }: { params: { type: string; id: string } }) {
  try {
    const type = params.type as MediaType;
    if (type !== "movie" && type !== "series") return jsonWithCors({ meta: null }, { status: 404 });
    const { imdbId, uuid } = parseId(params.id);
    const supabase = getServiceSupabase();
    let query = supabase
      .from("saved_magnets")
      .select("id,title,imdb_id,poster_url,notes,created_at,logo_url,background_url,release_year,runtime,imdb_rating,description,genres,cast_members,directors,trailer_yt_id,categories!inner(media_type)")
      .eq("categories.media_type", type)
      .order("created_at", { ascending: false })
      .limit(1);
    query = imdbId ? query.eq("imdb_id", imdbId) : query.eq("id", uuid || "");
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) {
      if (imdbId) {
        const fallback = await fetchCinemetaMeta(type, imdbId);
        if (fallback) return jsonWithCors({ meta: cinemetaToStremioMeta(type, imdbId, fallback) });
      }
      return jsonWithCors({ meta: {} }, { status: 404 });
    }

    const row = data as unknown as SavedMagnet;
    const imdb = row.imdb_id || (imdbId && imdbId.startsWith("tt") ? imdbId : null);
    const missing = !row.logo_url || !row.background_url || !row.description || !row.runtime || !row.imdb_rating || !row.release_year || !row.genres?.length || !row.cast_members?.length || !row.directors?.length || !row.trailer_yt_id;
    let cinemeta = (imdb && missing) ? await fetchCinemetaMeta(type, imdb) : null;
    if (!cinemeta && missing && row.title) {
      const found = await searchCinemetaBestMatch(type, row.title, row.release_year || undefined);
      if (found?.id && /^tt\d+$/.test(found.id)) {
        cinemeta = await fetchCinemetaMeta(type, found.id) || found;
      }
    }

    const logo = row.logo_url || cinemeta?.logo || undefined;
    const background = row.background_url || cinemeta?.background || row.poster_url || cinemeta?.poster || undefined;
    const poster = row.poster_url || cinemeta?.poster || undefined;
    const description = row.description || cinemeta?.description || row.notes || "Saved in TimTV Vault.";
    const releaseInfo = row.release_year || cinemeta?.releaseInfo || (row.created_at ? String(new Date(row.created_at).getFullYear()) : undefined);
    const runtime = row.runtime || cinemeta?.runtime || undefined;
    const imdbRating = row.imdb_rating || cinemeta?.imdbRating || undefined;
    const genres = (row.genres && row.genres.length ? row.genres : cinemeta?.genres) || undefined;
    const cast = (row.cast_members && row.cast_members.length ? row.cast_members : cinemeta?.cast) || undefined;
    const director = (row.directors && row.directors.length ? row.directors : normalizeDirector(cinemeta?.director)) || undefined;
    const trailerYtId = row.trailer_yt_id || pickTrailerYtId(cinemeta) || undefined;

    const meta: Record<string, unknown> = {
      id: row.imdb_id || `timtv:${row.id}`,
      type,
      name: row.title || cinemeta?.name || "Untitled",
      poster,
      background,
      description,
      releaseInfo,
    };
    if (logo) meta.logo = logo;
    if (runtime) meta.runtime = runtime;
    if (imdbRating) meta.imdbRating = imdbRating;
    if (genres && genres.length) meta.genres = genres;
    if (cast && cast.length) meta.cast = cast;
    if (director && director.length) meta.director = director;
    if (trailerYtId) meta.trailers = [{ source: trailerYtId, type: "Trailer" }];

    return jsonWithCors({ meta });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load meta";
    return jsonWithCors({ error: message }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

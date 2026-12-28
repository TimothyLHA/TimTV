import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import { genreRank, normalizeGenreList, primaryGenre } from "@/lib/genre";
import type { MediaType, SavedMagnet } from "@/lib/types";

export async function GET(req: NextRequest, { params }: { params: { type: string; id: string } }) {
  try {
    const type = params.type as MediaType;
    if (type !== "movie" && type !== "series") return jsonWithCors({ metas: [] });
    const supabase = getServiceSupabase();
    const { data: category, error: catErr } = await supabase
      .from("categories")
      .select("id,slug,name,media_type")
      .eq("slug", params.id)
      .eq("media_type", type)
      .maybeSingle();
    if (catErr) throw catErr;
    if (!category) return jsonWithCors({ metas: [] });

    const { data, error } = await supabase
      .from("saved_magnets")
      .select("id,title,imdb_id,poster_url,created_at,genres,release_year,imdb_rating")
      .eq("category_id", category.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const rows = (data || []) as Pick<SavedMagnet, "id" | "title" | "imdb_id" | "poster_url" | "genres" | "release_year" | "imdb_rating">[];
    const byGenre = (req.nextUrl.searchParams.get("genre") || "").trim().toLowerCase();
    const filtered = byGenre
      ? rows.filter((m) => normalizeGenreList(m.genres).some((g) => g.toLowerCase() === byGenre))
      : rows;
    const sort = req.nextUrl.searchParams.get("sort") || "";
    const sorted = sort === "genre"
      ? [...filtered].sort((a, b) => genreRank(primaryGenre(a.genres)) - genreRank(primaryGenre(b.genres)) || a.title.localeCompare(b.title))
      : sort === "rating"
        ? [...filtered].sort((a, b) => Number(b.imdb_rating || 0) - Number(a.imdb_rating || 0))
        : sort === "year"
          ? [...filtered].sort((a, b) => Number(b.release_year || 0) - Number(a.release_year || 0))
          : filtered;

    const metas = sorted.map((m) => {
      const meta: Record<string, unknown> = {
        id: m.imdb_id || `timtv:${m.id}`,
        type,
        name: m.title,
        poster: m.poster_url || undefined
      };
      if (m.genres && m.genres.length) meta.genres = m.genres;
      if (m.release_year) meta.releaseInfo = m.release_year;
      if (m.imdb_rating) meta.imdbRating = m.imdb_rating;
      return meta;
    });
    return jsonWithCors({ metas });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load catalog";
    return jsonWithCors({ error: message, metas: [] }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

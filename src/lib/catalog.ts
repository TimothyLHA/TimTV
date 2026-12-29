import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors } from "@/lib/cors";
import { genreRank, normalizeGenreList, primaryGenre } from "@/lib/genre";
import { searchCinemetaBestMatch } from "@/lib/lookup";
import type { MediaType, SavedMagnet } from "@/lib/types";

function parseYear(value: unknown): number {
  const m = String(value ?? "").match(/\d{4}/);
  const n = m ? Number(m[0]) : NaN;
  return Number.isFinite(n) ? n : 0;
}

function parseExtraSort(extra: string | undefined): string {
  if (!extra) return "";
  const decoded = decodeURIComponent(extra);
  const parts = decoded.split("&");
  for (const part of parts) {
    const [k, ...rest] = part.split("=");
    if (k === "sort") return rest.join("=").trim();
  }
  if (decoded.startsWith("sort=")) return decoded.slice("sort=".length).trim();
  return "";
}

function normalizeSort(raw: string): string {
  const v = raw.trim().toLowerCase();
  if (!v) return "";
  if (["a-z", "az", "name-asc", "title-asc"].includes(v)) return "a-z";
  if (["z-a", "za", "name-desc", "title-desc"].includes(v)) return "z-a";
  if (["newest year", "newest-year", "year-desc", "newest", "year_desc"].includes(v)) return "newest-year";
  if (["oldest year", "oldest-year", "year-asc", "oldest", "year_asc"].includes(v)) return "oldest-year";
  if (v === "genre") return "genre";
  if (v === "rating") return "rating";
  if (v === "year") return "year-desc";
  return "";
}

export async function handleCatalogRequest(
  req: NextRequest,
  params: { type: string; id: string; extra?: string }
) {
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

    const rawSort = parseExtraSort(params.extra) || req.nextUrl.searchParams.get("sort") || "";
    const sort = normalizeSort(rawSort);

    const sorted = [...filtered];
    if (sort === "genre") {
      sorted.sort((a, b) => genreRank(primaryGenre(a.genres)) - genreRank(primaryGenre(b.genres)) || a.title.localeCompare(b.title));
    } else if (sort === "rating") {
      sorted.sort((a, b) => Number(b.imdb_rating || 0) - Number(a.imdb_rating || 0));
    } else if (sort === "a-z") {
      sorted.sort((a, b) => (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" }));
    } else if (sort === "z-a") {
      sorted.sort((a, b) => (b.title || "").localeCompare(a.title || "", undefined, { sensitivity: "base" }));
    } else if (sort === "newest-year") {
      sorted.sort((a, b) => parseYear(b.release_year) - parseYear(a.release_year) || (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" }));
    } else if (sort === "oldest-year") {
      sorted.sort((a, b) => (parseYear(a.release_year) || 9999) - (parseYear(b.release_year) || 9999) || (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" }));
    }

    const seen = new Set<string>();
    const metas: Record<string, unknown>[] = [];
    for (const m of sorted) {
      let imdbId = (m.imdb_id || "").trim();
      if (!/^tt\d+$/.test(imdbId)) {
        const candidate = m.title ? await searchCinemetaBestMatch(type, m.title, m.release_year || undefined) : null;
        imdbId = candidate?.id && /^tt\d+$/.test(candidate.id) ? candidate.id : "";
        if (imdbId) {
          await supabase.from("saved_magnets").update({ imdb_id: imdbId }).eq("id", m.id);
        }
      }
      if (!/^tt\d+$/.test(imdbId) || seen.has(imdbId)) continue;
      seen.add(imdbId);
      const meta: Record<string, unknown> = {
        id: imdbId,
        type,
        name: m.title,
        poster: m.poster_url || undefined
      };
      if (m.genres && m.genres.length) meta.genres = m.genres;
      if (m.release_year) meta.releaseInfo = m.release_year;
      if (m.imdb_rating) meta.imdbRating = m.imdb_rating;
      metas.push(meta);
    }
    return jsonWithCors({ metas });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load catalog";
    return jsonWithCors({ error: message, metas: [] }, { status: 500 });
  }
}

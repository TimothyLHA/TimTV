import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import type { Category, StremioManifest } from "@/lib/types";
import { getErrorMessage } from "@/lib/errors";
import { CANONICAL_GENRES, genreRank, normalizeGenreList } from "@/lib/genre";

export async function GET() {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from("categories")
      .select("slug,name,media_type,sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;

    const categories = (data || []) as Pick<Category, "slug" | "name" | "media_type" | "sort_order">[];

    const { data: genreRows } = await supabase.from("saved_magnets").select("genres,cast_members").limit(1000);
    const usedGenres = new Set<string>();
    const actorCounts = new Map<string, number>();
    for (const row of genreRows || []) {
      for (const g of normalizeGenreList((row as { genres?: unknown }).genres)) usedGenres.add(g);
      const cast = (row as { cast_members?: unknown }).cast_members;
      if (Array.isArray(cast)) {
        for (const a of cast) {
          const name = String(a ?? "").trim().replace(/\s+/g, " ");
          if (!name) continue;
          actorCounts.set(name, (actorCounts.get(name) || 0) + 1);
        }
      }
    }
    const genreOptions = Array.from(new Set([...CANONICAL_GENRES, ...usedGenres]))
      .sort((a, b) => genreRank(a) - genreRank(b) || a.localeCompare(b));
    const actorOptions = Array.from(actorCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 100)
      .map(([name]) => name);
    const sortExtra = { name: "sort", options: ["A-Z", "Z-A", "Newest Year", "Oldest Year"], isRequired: false };
    const genreExtra = { name: "genre", options: genreOptions, isRequired: false };
    const actorExtra = { name: "actor", options: actorOptions, isRequired: false };
    const manifest: StremioManifest = {
      id: "com.timothylha.timtv",
      version: "1.0.0",
      name: "TimTV Vault",
      description: "Personal Stremio add-on backed by a Supabase magnet vault.",
      resources: ["catalog", "meta", "stream"],
      types: ["movie", "series"],
      catalogs: categories.map((c) => ({
        type: c.media_type,
        id: c.slug,
        name: c.name,
        extra: actorOptions.length ? [sortExtra, genreExtra, actorExtra] : [sortExtra, genreExtra]
      })),
      idPrefixes: ["tt"],
      behaviorHints: { configurable: false, configurationRequired: false }
    };
    return jsonWithCors(manifest);
  } catch (e) {
    return jsonWithCors({ error: getErrorMessage(e, "Failed to build manifest") }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

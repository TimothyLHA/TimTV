import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import type { Category, StremioManifest } from "@/lib/types";
import { getErrorMessage } from "@/lib/errors";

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

    // Only advertise the `meta` resource when at least one saved magnet carries
    // custom metadata overrides; otherwise let native Cinemeta serve meta for tt IDs.
    const { data: overrideRows, error: overrideErr } = await supabase
      .from("saved_magnets")
      .select("logo_url,background_url,description,release_year,runtime,imdb_rating,genres,cast_members,directors,trailer_yt_id")
      .limit(1000);
    if (overrideErr) throw overrideErr;
    const hasCustomOverrides = (overrideRows || []).some((row: Record<string, unknown>) =>
      ["logo_url", "background_url", "description", "release_year", "runtime", "imdb_rating", "trailer_yt_id"].some((key) => {
        const value = row[key];
        return typeof value === "string" && value.trim().length > 0;
      }) ||
      ["genres", "cast_members", "directors"].some((key) => {
        const value = row[key];
        return Array.isArray(value) && value.length > 0;
      })
    );

    const resources = hasCustomOverrides ? ["catalog", "meta", "stream"] : ["catalog", "stream"];
    const manifest: StremioManifest = {
      id: "com.timothylha.timtv",
      version: "1.0.0",
      name: "TimTV Vault",
      description: "Personal Stremio add-on backed by a Supabase magnet vault.",
      resources,
      types: ["movie", "series"],
      catalogs: categories.map((c) => ({ type: c.media_type, id: c.slug, name: c.name })),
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

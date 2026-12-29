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

    const sortExtra = { name: "sort", options: ["A-Z", "Z-A", "Newest Year", "Oldest Year"], isRequired: false };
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
        extra: [sortExtra]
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

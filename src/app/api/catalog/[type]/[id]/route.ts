import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import type { MediaType, SavedMagnet } from "@/lib/types";

export async function GET(_req: NextRequest, { params }: { params: { type: string; id: string } }) {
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
      .select("id,title,imdb_id,poster_url,created_at")
      .eq("category_id", category.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const metas = ((data || []) as Pick<SavedMagnet, "id" | "title" | "imdb_id" | "poster_url">[]).map((m) => ({
      id: m.imdb_id || `timtv:${m.id}`,
      type,
      name: m.title,
      poster: m.poster_url || undefined
    }));
    return jsonWithCors({ metas });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load catalog";
    return jsonWithCors({ error: message, metas: [] }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

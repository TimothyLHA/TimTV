import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import type { MediaType, SavedMagnet } from "@/lib/types";

function parseId(id: string): { imdbId: string | null; uuid: string | null } {
  if (id.startsWith("tt")) return { imdbId: id, uuid: null };
  if (id.startsWith("timtv:")) return { imdbId: null, uuid: id.slice("timtv:".length) };
  return { imdbId: id, uuid: null };
}

export async function GET(_req: NextRequest, { params }: { params: { type: string; id: string } }) {
  try {
    const type = params.type as MediaType;
    if (type !== "movie" && type !== "series") return jsonWithCors({ meta: null }, { status: 404 });
    const { imdbId, uuid } = parseId(params.id);
    const supabase = getServiceSupabase();
    let query = supabase
      .from("saved_magnets")
      .select("id,title,imdb_id,poster_url,notes,created_at,categories!inner(media_type)")
      .eq("categories.media_type", type)
      .order("created_at", { ascending: false })
      .limit(1);
    query = imdbId ? query.eq("imdb_id", imdbId) : query.eq("id", uuid || "");
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return jsonWithCors({ meta: {} }, { status: 404 });

    const row = data as unknown as Pick<SavedMagnet, "id" | "title" | "imdb_id" | "poster_url" | "notes" | "created_at">;
    const meta = {
      id: row.imdb_id || `timtv:${row.id}`,
      type,
      name: row.title,
      poster: row.poster_url || undefined,
      description: row.notes || "Saved in TimTV Vault.",
      releaseInfo: row.created_at ? String(new Date(row.created_at).getFullYear()) : undefined
    };
    return jsonWithCors({ meta });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load meta";
    return jsonWithCors({ error: message }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

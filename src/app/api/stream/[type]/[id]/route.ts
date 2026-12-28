import { NextRequest } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { jsonWithCors, optionsWithCors } from "@/lib/cors";
import type { MediaType, SavedMagnet } from "@/lib/types";
import { parseMagnet } from "@/lib/magnet";

function parseId(id: string): { imdbId: string | null; uuid: string | null } {
  if (id.startsWith("tt")) return { imdbId: id, uuid: null };
  if (id.startsWith("timtv:")) return { imdbId: null, uuid: id.slice("timtv:".length) };
  return { imdbId: id, uuid: null };
}

export async function GET(_req: NextRequest, { params }: { params: { type: string; id: string } }) {
  try {
    const type = params.type as MediaType;
    if (type !== "movie" && type !== "series") return jsonWithCors({ streams: [] });
    const { imdbId, uuid } = parseId(params.id);
    const supabase = getServiceSupabase();
    let query = supabase
      .from("saved_magnets")
      .select("id,title,imdb_id,magnet_uri,info_hash,file_idx,quality_tag,notes,categories!inner(media_type)")
      .eq("categories.media_type", type)
      .order("created_at", { ascending: false });
    query = imdbId ? query.eq("imdb_id", imdbId) : query.eq("id", uuid || "");
    const { data, error } = await query;
    if (error) throw error;

    const rows = (data || []) as unknown as Pick<SavedMagnet, "title" | "magnet_uri" | "info_hash" | "file_idx" | "quality_tag" | "notes">[];
    const streams = rows.map((row) => {
      const parsed = parseMagnet(row.magnet_uri);
      const infoHash = (row.info_hash || parsed.infoHash || "").toLowerCase();
      const stream: Record<string, unknown> = {
        name: "TimTV",
        title: [row.title, row.quality_tag, row.notes].filter(Boolean).join(" | ") || row.title,
        infoHash
      };
      if (typeof row.file_idx === "number" && Number.isFinite(row.file_idx)) stream.fileIdx = row.file_idx;
      if (parsed.trackers.length > 0) stream.sources = parsed.trackers.map((t) => `tracker:${t}`);
      return stream;
    }).filter((s) => typeof s.infoHash === "string" && /^[a-f0-9]{40}$/.test(s.infoHash as string));

    return jsonWithCors({ streams });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load streams";
    return jsonWithCors({ error: message, streams: [] }, { status: 500 });
  }
}

export async function OPTIONS() {
  return optionsWithCors();
}

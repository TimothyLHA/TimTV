import { NextRequest, NextResponse } from "next/server";
import { getPublicSupabase, getServiceSupabase } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { parseMagnet, isValidInfoHash } from "@/lib/magnet";
import { getErrorMessage } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const categoryId = req.nextUrl.searchParams.get("category_id");
    const supabase = getServiceSupabase();
    let query = supabase.from("saved_magnets").select("*, categories(id,slug,name,media_type)").order("created_at", { ascending: false });
    if (categoryId) query = query.eq("category_id", categoryId);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ magnets: data || [] });
  } catch (e) {
    return NextResponse.json({ error: getErrorMessage(e, "Failed to load magnets") }, { status: 500 });
  }
}

function toStringArray(value: unknown): string[] | null {
  if (Array.isArray(value)) {
    const arr = value.map((v) => String(v).trim()).filter(Boolean);
    return arr.length ? arr : null;
  }
  if (typeof value === "string") {
    const arr = value.split(",").map((v) => v.trim()).filter(Boolean);
    return arr.length ? arr : null;
  }
  return null;
}

function normalizePayload(body: any) {
  const magnetUri = String(body.magnet_uri || "").trim();
  const parsed = parseMagnet(magnetUri);
  const infoHash = (String(body.info_hash || "").trim().toLowerCase() || parsed.infoHash || "").toLowerCase();
  const title = String(body.title || "").trim() || parsed.displayName || "Untitled";
  return {
    category_id: body.category_id,
    title,
    imdb_id: body.imdb_id ? String(body.imdb_id).trim() : null,
    poster_url: body.poster_url ? String(body.poster_url).trim() : null,
    magnet_uri: magnetUri,
    info_hash: infoHash,
    file_idx: body.file_idx === "" || body.file_idx === null || body.file_idx === undefined ? null : Number(body.file_idx),
    quality_tag: body.quality_tag ? String(body.quality_tag).trim() : null,
    notes: body.notes ? String(body.notes).trim() : null,
    logo_url: body.logo_url ? String(body.logo_url).trim() : null,
    background_url: body.background_url ? String(body.background_url).trim() : null,
    release_year: body.release_year ? String(body.release_year).trim() : null,
    runtime: body.runtime ? String(body.runtime).trim() : null,
    imdb_rating: body.imdb_rating ? String(body.imdb_rating).trim() : null,
    description: body.description ? String(body.description).trim() : null,
    genres: toStringArray(body.genres),
    cast_members: toStringArray(body.cast_members),
    directors: toStringArray(body.directors),
    trailer_yt_id: body.trailer_yt_id ? String(body.trailer_yt_id).trim() : null
  };
}

export async function POST(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const body = await req.json();
    const payload = normalizePayload(body);
    if (!payload.category_id || !payload.magnet_uri) return NextResponse.json({ error: "category_id and magnet_uri are required" }, { status: 400 });
    if (!isValidInfoHash(payload.info_hash)) return NextResponse.json({ error: "Could not parse a valid infoHash from magnet_uri" }, { status: 400 });
    if (payload.file_idx !== null && !Number.isFinite(payload.file_idx)) return NextResponse.json({ error: "file_idx must be a number" }, { status: 400 });
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.from("saved_magnets").insert(payload).select("*, categories(id,slug,name,media_type)").single();
    if (error) throw error;
    return NextResponse.json({ magnet: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: getErrorMessage(e, "Failed to create magnet") }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const payload = normalizePayload(body);
    if (!payload.category_id || !payload.magnet_uri) return NextResponse.json({ error: "category_id and magnet_uri are required" }, { status: 400 });
    if (!isValidInfoHash(payload.info_hash)) return NextResponse.json({ error: "Could not parse a valid infoHash from magnet_uri" }, { status: 400 });
    if (payload.file_idx !== null && !Number.isFinite(payload.file_idx)) return NextResponse.json({ error: "file_idx must be a number" }, { status: 400 });
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.from("saved_magnets").update(payload).eq("id", body.id).select("*, categories(id,slug,name,media_type)").single();
    if (error) throw error;
    return NextResponse.json({ magnet: data });
  } catch (e) {
    return NextResponse.json({ error: getErrorMessage(e, "Failed to update magnet") }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const supabase = getServiceSupabase();
    const { error } = await supabase.from("saved_magnets").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: getErrorMessage(e, "Failed to delete magnet") }, { status: 500 });
  }
}


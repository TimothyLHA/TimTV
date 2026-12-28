import { NextRequest, NextResponse } from "next/server";
import { getPublicSupabase, getServiceSupabase } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  try {
    const supabase = getPublicSupabase();
    const { data, error } = await supabase.from("categories").select("*").order("sort_order", { ascending: true }).order("name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ categories: data || [] });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to load categories" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const body = await req.json();
    const { slug, name, media_type, sort_order } = body || {};
    if (!slug || !name || !["movie", "series"].includes(media_type)) {
      return NextResponse.json({ error: "slug, name, and valid media_type are required" }, { status: 400 });
    }
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.from("categories").insert({
      slug: String(slug).trim().toLowerCase(),
      name: String(name).trim(),
      media_type,
      sort_order: Number.isFinite(Number(sort_order)) ? Number(sort_order) : 0
    }).select("*").single();
    if (error) throw error;
    return NextResponse.json({ category: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to create category" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const body = await req.json();
    const { id, slug, name, media_type, sort_order } = body || {};
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (slug !== undefined) patch.slug = String(slug).trim().toLowerCase();
    if (name !== undefined) patch.name = String(name).trim();
    if (media_type !== undefined) {
      if (!["movie", "series"].includes(media_type)) return NextResponse.json({ error: "Invalid media_type" }, { status: 400 });
      patch.media_type = media_type;
    }
    if (sort_order !== undefined) patch.sort_order = Number(sort_order) || 0;
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.from("categories").update(patch).eq("id", id).select("*").single();
    if (error) throw error;
    return NextResponse.json({ category: data });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authErr = requireAdmin(req);
  if (authErr) return authErr;
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const supabase = getServiceSupabase();
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to delete category" }, { status: 500 });
  }
}

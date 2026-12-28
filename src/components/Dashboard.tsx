"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Category, SavedMagnet } from "@/lib/types";
import { extractCleanTitleFromMagnet, parseMagnet } from "@/lib/magnet";
import { detectMediaType, detectQualityTag, slugify } from "@/lib/detect";
import type { LookupCandidate, NormalizedMetadata } from "@/lib/lookup";
import { CANONICAL_GENRES, collectGenres, normalizeGenreList, primaryGenre, genreRank, type GenreSortMode } from "@/lib/genre";
import CinemaDetailModal from "@/components/CinemaDetailModal";

type MagnetForm = {
  id?: string;
  category_id: string;
  title: string;
  imdb_id: string;
  poster_url: string;
  magnet_uri: string;
  info_hash: string;
  file_idx: string;
  quality_tag: string;
  notes: string;
  logo_url: string;
  background_url: string;
  release_year: string;
  runtime: string;
  imdb_rating: string;
  description: string;
  genres: string;
  cast_members: string;
  directors: string;
  trailer_yt_id: string;
};

const emptyMagnet: MagnetForm = {
  category_id: "", title: "", imdb_id: "", poster_url: "", magnet_uri: "", info_hash: "", file_idx: "", quality_tag: "", notes: "",
  logo_url: "", background_url: "", release_year: "", runtime: "", imdb_rating: "", description: "", genres: "", cast_members: "", directors: "", trailer_yt_id: ""
};

function arrToText(v: unknown): string {
  return Array.isArray(v) ? v.join(", ") : (typeof v === "string" ? v : "");
}

function suggestCategory(categories: Category[], name: string, mediaType: "movie" | "series") {
  const lower = name.toLowerCase();
  const pool = categories.filter((c) => c.media_type === mediaType);
  const rules: Array<{ test: (s: string) => boolean; slugHints: string[]; nameHints: string[] }> = [
    { test: (s) => /dolby.?vision|\bdv\b/.test(s) || (/2160p|4k|uhd/.test(s) && /hdr|dv/.test(s)), slugHints: ["4k", "dolby", "vision"], nameHints: ["dolby", "vision", "4k"] },
    { test: (s) => /imax/.test(s), slugHints: ["imax"], nameHints: ["imax"] },
    { test: (s) => /2160p|4k|uhd/.test(s), slugHints: ["4k", "uhd"], nameHints: ["4k", "uhd"] },
    { test: (s) => /1080p/.test(s), slugHints: ["1080p"], nameHints: ["1080p"] },
  ];
  for (const rule of rules) {
    if (rule.test(lower)) {
      const match = pool.find((c) => rule.slugHints.some((h) => c.slug.includes(h)) || rule.nameHints.some((h) => c.name.toLowerCase().includes(h)));
      if (match) return match.id;
    }
  }
  const watchLater = pool.find((c) => c.slug.includes("watch-later") || c.name.toLowerCase().includes("watch later"));
  if (watchLater) return watchLater.id;
  return pool[0]?.id || "";
}

async function api<T>(path: string, opts: RequestInit = {}, adminSecret?: string): Promise<T> {
  const headers = new Headers(opts.headers || {});
  if (!headers.has("Content-Type") && opts.body) headers.set("Content-Type", "application/json");
  if (adminSecret) headers.set("x-admin-secret", adminSecret);
  const res = await fetch(path, { ...opts, headers, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error || `Request failed (${res.status})`);
  return data as T;
}

type PreviewMeta = {
  id: string; type: "movie" | "series"; name: string; poster?: string; background?: string; logo?: string;
  description?: string; releaseInfo?: string; runtime?: string; imdbRating?: string; genres?: string[];
  cast?: string[]; director?: string[] | string; trailers?: { source?: string; type?: string }[];
};

export default function Dashboard() {
  const [adminSecret, setAdminSecret] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [magnets, setMagnets] = useState<SavedMagnet[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [catForm, setCatForm] = useState({ id: "", slug: "", name: "", media_type: "movie", sort_order: "0" });
  const [magForm, setMagForm] = useState<MagnetForm>(emptyMagnet);
  const [filterCategory, setFilterCategory] = useState("");
  const [preview, setPreview] = useState<PreviewMeta | null>(null);
  const [autoCreateCategory, setAutoCreateCategory] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [genreFilter, setGenreFilter] = useState("");
  const [sortMode, setSortMode] = useState<GenreSortMode>("recent");
  const [candidates, setCandidates] = useState<LookupCandidate[]>([]);
  const [noMatches, setNoMatches] = useState(false);
  const [retryType, setRetryType] = useState<"movie" | "series">("movie");
  const [directImdbId, setDirectImdbId] = useState("");
  const detectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const categoriesRef = useRef<Category[]>([]);
  const adminSecretRef = useRef("");
  const autoCreateRef = useRef(true);
  const autoTitleRef = useRef("");
  const titleManualRef = useRef(false);
  const lookupSeq = useRef(0);

  useEffect(() => { categoriesRef.current = categories; }, [categories]);
  useEffect(() => { adminSecretRef.current = adminSecret; }, [adminSecret]);
  useEffect(() => { autoCreateRef.current = autoCreateCategory; }, [autoCreateCategory]);

  useEffect(() => { setOrigin(window.location.origin); const s = localStorage.getItem("timtv_admin_secret"); if (s) setAdminSecret(s); }, []);
  useEffect(() => { if (adminSecret) localStorage.setItem("timtv_admin_secret", adminSecret); }, [adminSecret]);

  async function refresh() {
    const [c, m] = await Promise.all([
      api<{ categories: Category[] }>("/api/categories"),
      api<{ magnets: SavedMagnet[] }>(`/api/magnets${filterCategory ? `?category_id=${encodeURIComponent(filterCategory)}` : ""}`)
    ]);
    setCategories(c.categories);
    setMagnets(m.magnets);
  }

  useEffect(() => { refresh().catch((e) => setErr(e.message)); }, [filterCategory]);

  const manifestUrl = origin ? `${origin}/manifest.json` : "/manifest.json";
  const stremioUrl = manifestUrl.startsWith("http") ? manifestUrl.replace(/^https?:/, "stremio:") : manifestUrl;
  const selectedCategoryName = useMemo(() => categories.find((c) => c.id === magForm.category_id)?.name || "", [categories, magForm.category_id]);
  const selectedCategoryType = useMemo(() => categories.find((c) => c.id === magForm.category_id)?.media_type || "movie", [categories, magForm.category_id]);

  const genreCounts = useMemo(() => collectGenres(magnets, (m) => m.genres), [magnets]);
  const genreOptions = useMemo(() => {
    const seen = new Set(genreCounts.map((g) => g.genre.toLowerCase()));
    return [...CANONICAL_GENRES.filter((g) => !seen.has(g.toLowerCase())), ...genreCounts.map((g) => g.genre)].sort((a, b) => genreRank(a) - genreRank(b) || a.localeCompare(b));
  }, [genreCounts]);

  const visibleMagnets = useMemo(() => {
    const filtered = genreFilter
      ? magnets.filter((m) => normalizeGenreList(m.genres).some((g) => g.toLowerCase() === genreFilter.toLowerCase()))
      : magnets;
    const sorted = [...filtered];
    const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
    switch (sortMode) {
      case "genre":
        sorted.sort((a, b) => genreRank(primaryGenre(a.genres)) - genreRank(primaryGenre(b.genres)) || a.title.localeCompare(b.title));
        break;
      case "genre-alpha":
        sorted.sort((a, b) => primaryGenre(a.genres).localeCompare(primaryGenre(b.genres)) || a.title.localeCompare(b.title));
        break;
      case "title":
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case "year":
        sorted.sort((a, b) => num(b.release_year) - num(a.release_year));
        break;
      case "rating":
        sorted.sort((a, b) => num(b.imdb_rating) - num(a.imdb_rating));
        break;
      default:
        sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    return sorted;
  }, [magnets, genreFilter, sortMode]);

  function scheduleLookup(magnetUri: string, delay = 700) {
    if (detectTimer.current) clearTimeout(detectTimer.current);
    detectTimer.current = setTimeout(() => { runAutoDetect(magnetUri, true); }, delay);
  }

  function onMagnetUriChange(value: string) {
    const parsed = parseMagnet(value);
    const clean = extractCleanTitleFromMagnet(value);
    const name = clean.title;
    const mediaType = detectMediaType(name);
    const suggestedQuality = detectQualityTag(parsed.displayName || "");
    const compatibleCategories = categories.filter((c) => c.media_type === mediaType);
    const prevAutoTitle = autoTitleRef.current;
    autoTitleRef.current = name;
    titleManualRef.current = false;
    lookupSeq.current++;
    setCandidates([]);
    setNoMatches(false);
    setRetryType(mediaType);
    setDirectImdbId("");
    setMagForm((prev) => {
      const currentCategory = categories.find((c) => c.id === prev.category_id);
      const categoryStillValid = currentCategory ? compatibleCategories.some((c) => c.id === currentCategory.id) : false;
      const suggestedCategoryId = name ? suggestCategory(categories, name, mediaType) : "";
      return {
        ...prev,
        magnet_uri: value,
        info_hash: parsed.infoHash || (value ? prev.info_hash : ""),
        title: !titleManualRef.current && (prev.title === prevAutoTitle || !prev.title) ? name : prev.title,
        quality_tag: prev.quality_tag || suggestedQuality,
        category_id: prev.category_id && categoryStillValid ? prev.category_id : (suggestedCategoryId || prev.category_id)
      };
    });

    if (parsed.infoHash) scheduleLookup(value);
  }

  async function applyLookupMetadata(meta: NormalizedMetadata, type: "movie" | "series", suggestedCategory: { name: string; slug: string; media_type: "movie" | "series" } | null, silent = false) {
    let categoryId = "";
    let categoryName = "";
    const cats = categoriesRef.current;
    const existing = suggestedCategory
      ? cats.find((c) => c.slug === suggestedCategory.slug && c.media_type === type)
      : null;

    if (existing) {
      categoryId = existing.id;
      categoryName = existing.name;
    } else if (autoCreateRef.current && adminSecretRef.current && suggestedCategory) {
      const created = await api<{ category: Category }>("/api/categories", {
        method: "POST",
        body: JSON.stringify({ slug: suggestedCategory.slug, name: suggestedCategory.name, media_type: type, sort_order: 100 })
      }, adminSecretRef.current);
      categoryId = created.category.id;
      categoryName = created.category.name;
      await refresh();
    } else {
      const fallbackId = suggestCategory(cats, meta.title || "", type) || cats.find((c) => c.media_type === type)?.id || "";
      categoryId = fallbackId;
      categoryName = cats.find((c) => c.id === fallbackId)?.name || "";
    }

    setMagForm((prev) => ({
      ...prev,
      title: !titleManualRef.current && (!prev.title || prev.title === autoTitleRef.current) ? (meta.title || prev.title) : prev.title,
      imdb_id: meta.imdb_id || prev.imdb_id,
      release_year: meta.release_year || prev.release_year,
      poster_url: meta.poster_url || prev.poster_url,
      background_url: meta.background_url || prev.background_url,
      logo_url: meta.logo_url || prev.logo_url,
      imdb_rating: meta.imdb_rating || prev.imdb_rating,
      runtime: meta.runtime || prev.runtime,
      description: meta.description || prev.description,
      genres: meta.genres.length ? meta.genres.join(", ") : prev.genres,
      cast_members: meta.cast_members.length ? meta.cast_members.join(", ") : prev.cast_members,
      directors: meta.directors.length ? meta.directors.join(", ") : prev.directors,
      trailer_yt_id: meta.trailer_yt_id || prev.trailer_yt_id,
      category_id: prev.category_id && cats.some((c) => c.id === prev.category_id && c.media_type === type) ? prev.category_id : categoryId
    }));
    autoTitleRef.current = meta.title || autoTitleRef.current;
    if (meta.imdb_id) {
      setDirectImdbId(meta.imdb_id);
      setNoMatches(false);
    }
    if (!silent) setMsg(`Metadata loaded: "${meta.title}"${categoryName ? ` · Category: ${categoryName}` : ""}`);
  }

  async function runAutoDetect(magnetUri: string, silent = false) {
    const parsed = parseMagnet(magnetUri);
    if (!parsed.infoHash && !parsed.displayName) { if (!silent) setErr("Paste a valid magnet link first"); return; }
    const seq = ++lookupSeq.current;
    setDetecting(true);
    if (!silent) setErr(null);
    try {
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ magnet_uri: magnetUri })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any)?.error || `Metadata lookup failed (${res.status})`);
      if (seq !== lookupSeq.current) return;
      const type: "movie" | "series" = json.media_type === "series" ? "series" : "movie";
      const nextCandidates = Array.isArray(json.candidates) ? json.candidates : [];
      setCandidates(nextCandidates);
      setRetryType(type);
      setNoMatches(Boolean(json.retry) || nextCandidates.length === 0);
      await applyLookupMetadata(json.metadata, type, json.suggested_category || null, silent);
    } catch (e: any) {
      if (seq === lookupSeq.current && !silent) setErr(e.message || "Metadata lookup failed");
    } finally {
      if (seq === lookupSeq.current) setDetecting(false);
    }
  }

  async function switchMatch(candidate: LookupCandidate) {
    const seq = ++lookupSeq.current;
    setDetecting(true);
    setErr(null);
    try {
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imdb_id: candidate.imdb_id, media_type: candidate.media_type })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any)?.error || `Match lookup failed (${res.status})`);
      if (seq !== lookupSeq.current) return;
      const type: "movie" | "series" = candidate.media_type === "series" ? "series" : "movie";
      const primaryGenre = Array.isArray(json.metadata?.genres) ? json.metadata.genres[0] : null;
      const suggested = primaryGenre ? { name: primaryGenre, slug: slugify(primaryGenre), media_type: type } : null;
      setNoMatches(false);
      setRetryType(type);
      await applyLookupMetadata(json.metadata, type, suggested, false);
    } catch (e: any) {
      if (seq === lookupSeq.current) setErr(e.message || "Match lookup failed");
    } finally {
      if (seq === lookupSeq.current) setDetecting(false);
    }
  }

  async function retryLookup(type: "movie" | "series") {
    const magnetUri = magForm.magnet_uri.trim();
    if (!magnetUri) { setErr("Paste a valid magnet link first"); return; }
    const seq = ++lookupSeq.current;
    setRetryType(type);
    setDetecting(true);
    setErr(null);
    try {
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ magnet_uri: magnetUri, media_type: type })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any)?.error || `Metadata lookup failed (${res.status})`);
      if (seq !== lookupSeq.current) return;
      const foundType: "movie" | "series" = json.media_type === "series" ? "series" : type;
      const nextCandidates = Array.isArray(json.candidates) ? json.candidates : [];
      setCandidates(nextCandidates);
      setRetryType(foundType);
      setNoMatches(Boolean(json.retry) || nextCandidates.length === 0);
      if (json.metadata) {
        await applyLookupMetadata(json.metadata, foundType, json.suggested_category || null, false);
      }
    } catch (e: any) {
      if (seq === lookupSeq.current) setErr(e.message || "Metadata lookup failed");
    } finally {
      if (seq === lookupSeq.current) setDetecting(false);
    }
  }

  async function lookupImdbId(rawId: string) {
    const imdb = rawId.trim().match(/tt\d+/i)?.[0]?.toLowerCase() || "";
    if (!imdb) { setErr("Enter a valid IMDb ID (tt...)"); return; }
    const seq = ++lookupSeq.current;
    setDetecting(true);
    setErr(null);
    try {
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imdb_id: imdb, media_type: retryType })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any)?.error || `IMDb lookup failed (${res.status})`);
      if (seq !== lookupSeq.current) return;
      const meta: NormalizedMetadata = json.metadata;
      if (!meta) throw new Error("No Cinemeta metadata found for this IMDb ID");
      const foundType: "movie" | "series" = json.media_type === "series" ? "series" : "movie";
      const primaryGenre = meta.genres?.[0] || null;
      const suggested = primaryGenre ? { name: primaryGenre, slug: slugify(primaryGenre), media_type: foundType } : null;
      setMagForm((prev) => ({ ...prev, imdb_id: meta.imdb_id || imdb }));
      setRetryType(foundType);
      setCandidates([]);
      setNoMatches(false);
      await applyLookupMetadata(meta, foundType, suggested, false);
      setMsg(`Metadata loaded for ${meta.imdb_id || imdb}`);
    } catch (e: any) {
      if (seq === lookupSeq.current) setErr(e.message || "IMDb lookup failed");
    } finally {
      if (seq === lookupSeq.current) setDetecting(false);
    }
  }

  async function copy(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setMsg(`${label} copied`);
    setTimeout(() => setMsg(null), 1500);
  }

  async function autoFillFromCinemeta() {
    const extracted = magForm.imdb_id.trim().match(/tt\d+/);
    const imdb = extracted?.[0] || "";
    if (!imdb) { setErr("Enter a valid IMDb ID (tt...) first"); return; }
    setBusy(true); setErr(null);
    try {
      const type = selectedCategoryType;
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imdb_id: imdb, media_type: type })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as any)?.error || `Cinemeta lookup failed (${res.status})`);
      const meta: NormalizedMetadata = json.metadata;
      if (!meta) throw new Error("No Cinemeta metadata found");
      const primaryGenre = meta.genres[0] || null;
      const suggested = primaryGenre ? { name: primaryGenre, slug: slugify(primaryGenre), media_type: type } : null;
      setMagForm((prev) => ({ ...prev, imdb_id: imdb }));
      titleManualRef.current = true;
      setNoMatches(false);
      setRetryType(type);
      setDirectImdbId(imdb);
      await applyLookupMetadata(meta, type, suggested, false);
      setMsg(`Cinemeta metadata loaded for ${imdb}`);
    } catch (e: any) { setErr(e.message || "Failed to fetch Cinemeta metadata"); } finally { setBusy(false); }
  }

  async function openPreview(m: SavedMagnet) {
    setBusy(true); setErr(null);
    try {
      const type = m.categories?.media_type || "movie";
      const id = m.imdb_id || `timtv:${m.id}`;
      const res = await fetch(`/api/meta/${type}/${encodeURIComponent(id)}.json`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load preview");
      setPreview(json.meta as PreviewMeta);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const payload = { ...catForm, sort_order: Number(catForm.sort_order || 0), media_type: catForm.media_type as "movie" | "series" };
      if (catForm.id) await api("/api/categories", { method: "PUT", body: JSON.stringify(payload) }, adminSecret);
      else await api("/api/categories", { method: "POST", body: JSON.stringify({ slug: payload.slug, name: payload.name, media_type: payload.media_type, sort_order: payload.sort_order }) }, adminSecret);
      setCatForm({ id: "", slug: "", name: "", media_type: "movie", sort_order: "0" });
      await refresh();
      setMsg("Category saved");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function deleteCategory(id: string) {
    if (!confirm("Delete this category?")) return;
    setBusy(true); setErr(null);
    try { await api(`/api/categories?id=${encodeURIComponent(id)}`, { method: "DELETE" }, adminSecret); await refresh(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function saveMagnet(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const payload = { ...magForm, file_idx: magForm.file_idx === "" ? null : Number(magForm.file_idx) };
      if (magForm.id) await api("/api/magnets", { method: "PUT", body: JSON.stringify(payload) }, adminSecret);
      else await api("/api/magnets", { method: "POST", body: JSON.stringify(payload) }, adminSecret);
      setMagForm(emptyMagnet);
      setCandidates([]);
      setNoMatches(false);
      setDirectImdbId("");
      await refresh();
      setMsg("Magnet saved");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function deleteMagnet(id: string) {
    if (!confirm("Delete this magnet?")) return;
    setBusy(true); setErr(null);
    try { await api(`/api/magnets?id=${encodeURIComponent(id)}`, { method: "DELETE" }, adminSecret); await refresh(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  function editMagnet(m: SavedMagnet) {
    titleManualRef.current = true;
    autoTitleRef.current = "";
    lookupSeq.current++;
    setCandidates([]);
    setNoMatches(false);
    setRetryType(m.categories?.media_type || "movie");
    setDirectImdbId(m.imdb_id || "");
    setMagForm({
      id: m.id, category_id: m.category_id, title: m.title, imdb_id: m.imdb_id || "", poster_url: m.poster_url || "",
      magnet_uri: m.magnet_uri, info_hash: m.info_hash, file_idx: m.file_idx?.toString() ?? "", quality_tag: m.quality_tag || "", notes: m.notes || "",
      logo_url: m.logo_url || "", background_url: m.background_url || "", release_year: m.release_year || "", runtime: m.runtime || "", imdb_rating: m.imdb_rating || "",
      description: m.description || "", genres: arrToText(m.genres), cast_members: arrToText(m.cast_members), directors: arrToText(m.directors), trailer_yt_id: m.trailer_yt_id || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-cyan-400">TimTV</p>
            <h1 className="mt-1 text-3xl font-semibold">Stremio Magnet Vault</h1>
            <p className="mt-2 text-sm text-slate-400">Manage categories and magnet links. Stremio catalog/meta/stream endpoints read from Supabase.</p>
          </div>
          <div className="w-full max-w-md space-y-2">
            <label className="block text-xs text-slate-400">Admin Secret (for write actions)</label>
            <input type="password" value={adminSecret} onChange={(e) => setAdminSecret(e.target.value)} placeholder="ADMIN_SECRET" className="w-full" />
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Manifest URL</h2>
                <p className="text-xs text-slate-400">Install this in Stremio</p>
              </div>
              <button className="bg-cyan-600 hover:bg-cyan-500 text-white" onClick={() => copy(manifestUrl, "Manifest URL")}>Copy</button>
            </div>
            <p className="mt-3 break-all rounded bg-slate-950/70 p-3 text-xs text-slate-300">{manifestUrl}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Stremio Install URL</h2>
                <p className="text-xs text-slate-400">Opens Stremio install prompt</p>
              </div>
              <button className="bg-indigo-600 hover:bg-indigo-500 text-white" onClick={() => copy(stremioUrl, "Stremio URL")}>Copy</button>
            </div>
            <p className="mt-3 break-all rounded bg-slate-950/70 p-3 text-xs text-slate-300">{stremioUrl}</p>
          </div>
        </section>

        {(msg || err) && (
          <div className={`rounded-lg border px-4 py-3 text-sm ${err ? "border-red-800 bg-red-950/40 text-red-200" : "border-emerald-800 bg-emerald-950/30 text-emerald-200"}`}>
            {err || msg}
          </div>
        )}

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <h2 className="text-lg font-semibold">Categories</h2>
            <form onSubmit={saveCategory} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input placeholder="Name" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
              <input placeholder="Slug (e.g. 4k-dolby-vision)" value={catForm.slug} onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })} />
              <select value={catForm.media_type} onChange={(e) => setCatForm({ ...catForm, media_type: e.target.value })}>
                <option value="movie">movie</option>
                <option value="series">series</option>
              </select>
              <input placeholder="Sort order" type="number" value={catForm.sort_order} onChange={(e) => setCatForm({ ...catForm, sort_order: e.target.value })} />
              <div className="sm:col-span-2 flex gap-2">
                <button disabled={busy} className="bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white" type="submit">{catForm.id ? "Update Category" : "Add Category"}</button>
                {catForm.id && <button type="button" className="bg-slate-700 hover:bg-slate-600" onClick={() => setCatForm({ id: "", slug: "", name: "", media_type: "movie", sort_order: "0" })}>Cancel</button>}
              </div>
            </form>
            <div className="mt-4 space-y-2">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2">
                  <div>
                    <div className="font-medium text-sm">{c.name} <span className="text-slate-500">({c.media_type})</span></div>
                    <div className="text-xs text-slate-400">{c.slug} · order {c.sort_order}</div>
                  </div>
                  <div className="flex gap-2">
                    <button className="bg-slate-700 hover:bg-slate-600" onClick={() => setCatForm({ id: c.id, slug: c.slug, name: c.name, media_type: c.media_type, sort_order: String(c.sort_order) })}>Edit</button>
                    <button className="bg-rose-700 hover:bg-rose-600" onClick={() => deleteCategory(c.id)}>Delete</button>
                  </div>
                </div>
              ))}
              {categories.length === 0 && <p className="text-sm text-slate-500">No categories yet. Add one or run the SQL seed.</p>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
            <h2 className="text-lg font-semibold">Add / Edit Magnet</h2>
            <form onSubmit={saveMagnet} className="mt-4 grid gap-3">
              <select value={magForm.category_id} onChange={(e) => setMagForm({ ...magForm, category_id: e.target.value })} required>
                <option value="">Select category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.media_type})</option>)}
              </select>
              <textarea
                placeholder="magnet:?xt=urn:btih:..."
                value={magForm.magnet_uri}
                onChange={(e) => onMagnetUriChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted.includes("magnet:") && parseMagnet(pasted.trim()).displayName) {
                    e.preventDefault();
                    onMagnetUriChange(pasted.trim());
                    scheduleLookup(pasted.trim(), 100);
                  }
                }}
                rows={3}
                required
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={autoCreateCategory} onChange={(e) => setAutoCreateCategory(e.target.checked)} className="h-4 w-4 accent-cyan-500" />
                  Auto-create category from detected genre
                </label>
                <div className="flex items-center gap-2">
                  {detecting && <span className="text-xs text-cyan-300">Fetching metadata from Cinemeta...</span>}
                  <button type="button" className="bg-cyan-700 hover:bg-cyan-600 text-white disabled:opacity-50" onClick={() => runAutoDetect(magForm.magnet_uri, false)} disabled={detecting || !magForm.magnet_uri}>
                    {detecting ? "Fetching..." : "Fetch Metadata"}
                  </button>
                </div>
              </div>
              {noMatches && (
                <div className="space-y-3 rounded-lg border border-amber-700/70 bg-amber-950/20 p-3">
                  <div className="text-xs text-amber-200">
                    No Cinemeta title match found for the auto-detected type. Retry as the other media type or look up an IMDb ID directly.
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-300">Retry search as:</span>
                    {(["movie", "series"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => retryLookup(t)}
                        disabled={detecting || !magForm.magnet_uri}
                        className={`rounded-lg border px-3 py-1 text-xs capitalize disabled:opacity-50 ${retryType === t ? "border-cyan-400 bg-cyan-900/40 text-cyan-100" : "border-slate-600 bg-slate-800 text-slate-200 hover:border-cyan-500"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      placeholder="Direct IMDb ID (tt...)"
                      value={directImdbId}
                      onChange={(e) => setDirectImdbId(e.target.value)}
                      className="min-w-[180px] flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => lookupImdbId(directImdbId)}
                      disabled={detecting || !directImdbId.trim()}
                      className="whitespace-nowrap bg-amber-600 text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      Lookup IMDb ID
                    </button>
                  </div>
                </div>
              )}
              {candidates.length > 1 && (
                <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-3">
                  <div className="mb-2 text-xs font-medium text-slate-300">Switch match</div>
                  <div className="flex flex-wrap gap-2">
                    {candidates.map((c) => (
                      <button
                        key={c.imdb_id}
                        type="button"
                        onClick={() => switchMatch(c)}
                        disabled={detecting || c.imdb_id === magForm.imdb_id}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-left text-xs ${c.imdb_id === magForm.imdb_id ? "border-cyan-500 bg-cyan-900/40 text-cyan-100" : "border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500"}`}
                      >
                        {c.poster_url && <img src={c.poster_url} alt="" className="h-9 w-6 rounded object-cover" />}
                        <span>
                          <span className="block font-medium">{c.title}</span>
                          <span className="block text-slate-400">{c.media_type}{c.release_year ? ` · ${c.release_year}` : ""} · {c.imdb_id}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <input placeholder="Title (auto-filled from Cinemeta)" value={magForm.title} onChange={(e) => { titleManualRef.current = true; setMagForm({ ...magForm, title: e.target.value }); }} required />
                <div className="flex gap-2">
                  <input placeholder="IMDB ID (tt...)" value={magForm.imdb_id} onChange={(e) => setMagForm({ ...magForm, imdb_id: e.target.value })} className="w-full" />
                  <button type="button" className="bg-amber-600 hover:bg-amber-500 text-white whitespace-nowrap" onClick={autoFillFromCinemeta} disabled={busy}>Auto-fill</button>
                </div>
                <input placeholder="Info hash (auto-parsed)" value={magForm.info_hash} onChange={(e) => setMagForm({ ...magForm, info_hash: e.target.value.toLowerCase() })} />
                <input placeholder="File index (optional)" value={magForm.file_idx} onChange={(e) => setMagForm({ ...magForm, file_idx: e.target.value })} />
                <input placeholder="Quality tag (4K DV, 1080p...)" value={magForm.quality_tag} onChange={(e) => setMagForm({ ...magForm, quality_tag: e.target.value })} />
                <input placeholder="Poster URL" value={magForm.poster_url} onChange={(e) => setMagForm({ ...magForm, poster_url: e.target.value })} />
                <input placeholder="Logo URL" value={magForm.logo_url} onChange={(e) => setMagForm({ ...magForm, logo_url: e.target.value })} />
                <input placeholder="Background URL" value={magForm.background_url} onChange={(e) => setMagForm({ ...magForm, background_url: e.target.value })} />
                <input placeholder="Release year (2024)" value={magForm.release_year} onChange={(e) => setMagForm({ ...magForm, release_year: e.target.value })} />
                <input placeholder="Runtime (2h 10m)" value={magForm.runtime} onChange={(e) => setMagForm({ ...magForm, runtime: e.target.value })} />
                <input placeholder="IMDb rating (8.4)" value={magForm.imdb_rating} onChange={(e) => setMagForm({ ...magForm, imdb_rating: e.target.value })} />
                <input placeholder="Trailer YouTube ID" value={magForm.trailer_yt_id} onChange={(e) => setMagForm({ ...magForm, trailer_yt_id: e.target.value })} />
              </div>
              <input placeholder="Genres (comma separated)" value={magForm.genres} onChange={(e) => setMagForm({ ...magForm, genres: e.target.value })} />
              <input placeholder="Cast (comma separated)" value={magForm.cast_members} onChange={(e) => setMagForm({ ...magForm, cast_members: e.target.value })} />
              <input placeholder="Directors (comma separated)" value={magForm.directors} onChange={(e) => setMagForm({ ...magForm, directors: e.target.value })} />
              <textarea placeholder="Description / synopsis" value={magForm.description} onChange={(e) => setMagForm({ ...magForm, description: e.target.value })} rows={3} />
              <textarea placeholder="Notes" value={magForm.notes} onChange={(e) => setMagForm({ ...magForm, notes: e.target.value })} rows={2} />
              <div className="text-xs text-slate-400">Parsed hash: <span className="font-mono text-slate-200">{magForm.info_hash || "(none)"}</span>{selectedCategoryName ? ` · Category: ${selectedCategoryName}` : ""}</div>
              <div className="text-xs text-slate-500">Pasting a magnet automatically cleans the title, searches Cinemeta, and fills IMDb ID, poster, background, logo, year, runtime, rating, synopsis, genres, cast, directors, and trailer. Use "Switch match" to pick another result, or edit any field manually.</div>
              <div className="flex gap-2">
                <button disabled={busy} className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white" type="submit">{magForm.id ? "Update Magnet" : "Save Magnet"}</button>
                {magForm.id && <button type="button" className="bg-slate-700 hover:bg-slate-600" onClick={() => { titleManualRef.current = false; autoTitleRef.current = ""; lookupSeq.current++; setCandidates([]); setNoMatches(false); setDirectImdbId(""); setMagForm(emptyMagnet); }}>Cancel</button>}
              </div>
            </form>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <h2 className="text-lg font-semibold">Saved Magnets</h2>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm text-slate-400">Category</label>
              <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                <option value="">All categories</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label className="text-sm text-slate-400">Genre</label>
              <select value={genreFilter} onChange={(e) => setGenreFilter(e.target.value)}>
                <option value="">All genres</option>
                {genreOptions.map((g) => {
                  const count = genreCounts.find((c) => c.genre.toLowerCase() === g.toLowerCase())?.count;
                  return <option key={g} value={g}>{g}{count ? ` (${count})` : ""}</option>;
                })}
              </select>
              <label className="text-sm text-slate-400">Sort</label>
              <select value={sortMode} onChange={(e) => setSortMode(e.target.value as GenreSortMode)}>
                <option value="recent">Recently added</option>
                <option value="genre">Genre (canonical order)</option>
                <option value="genre-alpha">Genre (A-Z)</option>
                <option value="title">Title (A-Z)</option>
                <option value="year">Release year</option>
                <option value="rating">IMDb rating</option>
              </select>
            </div>
          </div>
          {genreCounts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGenreFilter("")}
                className={`rounded-full border px-3 py-1 text-xs ${genreFilter === "" ? "border-cyan-400 bg-cyan-900/40 text-cyan-200" : "border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500"}`}
              >
                All ({magnets.length})
              </button>
              {genreCounts.map(({ genre, count }) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setGenreFilter(genreFilter.toLowerCase() === genre.toLowerCase() ? "" : genre)}
                  className={`rounded-full border px-3 py-1 text-xs ${genreFilter.toLowerCase() === genre.toLowerCase() ? "border-cyan-400 bg-cyan-900/40 text-cyan-200" : "border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500"}`}
                >
                  {genre} ({count})
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Genres (movie type)</th>
                  <th className="py-2 pr-3">IMDB</th>
                  <th className="py-2 pr-3">Hash / File</th>
                  <th className="py-2 pr-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleMagnets.map((m) => (
                  <tr key={m.id} className="border-b border-slate-900 align-top">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{m.title}</div>
                      <div className="text-xs text-slate-500">{[m.quality_tag, m.release_year, m.imdb_rating ? `IMDb ${m.imdb_rating}` : ""].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="py-2 pr-3 text-slate-300">{m.categories?.name || "-"}</td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {normalizeGenreList(m.genres).map((g) => (
                          <button key={g} type="button" onClick={() => setGenreFilter(g)} className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300 hover:bg-cyan-900/50 hover:text-cyan-200">{g}</button>
                        ))}
                        {!normalizeGenreList(m.genres).length && <span className="text-xs text-slate-500">-</span>}
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-300">{m.imdb_id || "-"}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-400">
                      <div>{m.info_hash}</div>
                      <div className="text-slate-500">fileIdx: {m.file_idx ?? "-"}</div>
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap gap-2">
                        <button className="bg-indigo-700 hover:bg-indigo-600" onClick={() => openPreview(m)}>Preview</button>
                        <button className="bg-slate-700 hover:bg-slate-600" onClick={() => editMagnet(m)}>Edit</button>
                        <button className="bg-rose-700 hover:bg-rose-600" onClick={() => deleteMagnet(m.id)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleMagnets.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-slate-500">No saved magnets.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {preview && (
        <CinemaDetailModal
          meta={preview}
          onClose={() => setPreview(null)}
          onSave={() => { setMsg("Use the form to edit/save this entry"); setPreview(null); }}
          onPlay={() => window.open(`/api/stream/${preview.type}/${encodeURIComponent(preview.id)}.json`, "_blank")}
        />
      )}
    </main>
  );
}

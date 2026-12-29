import { extractCleanTitleFromMagnet, parseMagnet } from "@/lib/magnet";
import { fetchCinemetaMeta, normalizeDirector, normalizeSearchQuery, pickTrailerYtId, searchCinemeta, type CinemetaMeta } from "@/lib/cinemeta";
import { slugify } from "@/lib/detect";
import type { MediaType } from "@/lib/types";

export interface NormalizedMetadata {
  imdb_id: string | null;
  title: string;
  poster_url: string | null;
  background_url: string | null;
  logo_url: string | null;
  release_year: string;
  runtime: string;
  imdb_rating: string;
  description: string;
  genres: string[];
  cast_members: string[];
  directors: string[];
  trailer_yt_id: string | null;
}

export interface LookupCandidate {
  imdb_id: string;
  title: string;
  release_year: string;
  poster_url: string | null;
  media_type: MediaType;
}

export interface LookupResult {
  media_type: MediaType;
  clean_title: string;
  release_year: string;
  metadata: NormalizedMetadata;
  candidates: LookupCandidate[];
  suggested_category: { name: string; slug: string; media_type: MediaType } | null;
}

function tokenize(value: string): string[] {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
}

function similarity(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (!ta.size || !tb.size) return 0;
  let overlap = 0;
  for (const t of ta) if (tb.has(t)) overlap++;
  return overlap / Math.max(ta.size, tb.size);
}

function pickBestMatch(results: CinemetaMeta[], cleanTitle: string, year: string | null): CinemetaMeta | null {
  if (!results.length) return null;
  const scored = results.map((r) => {
    const releaseInfo = String(r.releaseInfo || "");
    const yearBonus = year && releaseInfo.includes(year) ? 10 : 0;
    const nameScore = similarity(cleanTitle, r.name || "");
    const prefixBonus = (r.name || "").toLowerCase().startsWith(cleanTitle.toLowerCase()) ? 2 : 0;
    return { r, score: yearBonus + nameScore * 5 + prefixBonus };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].r;
}

export function normalizeCinemetaMeta(type: MediaType, meta: CinemetaMeta | null, fallbackTitle = ""): NormalizedMetadata {
  return {
    imdb_id: meta?.id && /^tt\d+$/.test(meta.id) ? meta.id : null,
    title: meta?.name || fallbackTitle || "Untitled",
    poster_url: meta?.poster || null,
    background_url: meta?.background || meta?.poster || null,
    logo_url: meta?.logo || null,
    release_year: String(meta?.releaseInfo || "").slice(0, 4) || "",
    runtime: meta?.runtime || "",
    imdb_rating: meta?.imdbRating || "",
    description: meta?.description || "",
    genres: Array.isArray(meta?.genres) ? meta.genres : [],
    cast_members: Array.isArray(meta?.cast) ? meta.cast : [],
    directors: normalizeDirector(meta?.director),
    trailer_yt_id: pickTrailerYtId(meta)
  };
}

function toCandidates(results: CinemetaMeta[], type: MediaType): LookupCandidate[] {
  return results
    .filter((r) => r?.id && /^tt\d+$/.test(r.id))
    .slice(0, 5)
    .map((r) => ({
      imdb_id: r.id,
      title: r.name || r.id,
      release_year: String(r.releaseInfo || "").slice(0, 4) || "",
      poster_url: r.poster || null,
      media_type: type
    }));
}

export async function searchCinemetaBestMatch(type: MediaType, title: string, year?: string): Promise<CinemetaMeta | null> {
  const results = await searchCinemeta(type, title);
  return pickBestMatch(results, title, year || null);
}

export function detectTypeFromMagnet(rawName: string): MediaType {
  return /\bs\d{1,2}e\d{1,2}\b/i.test(rawName) ? "series" : "movie";
}

function buildQueryVariants(title: string): string[] {
  const base = normalizeSearchQuery(title) || title.trim();
  const variants = new Set<string>();
  if (base) variants.add(base);
  const noColon = base.split(":")[0].trim();
  if (noColon && noColon !== base) variants.add(noColon);
  const noDash = base.split(" - ")[0].trim();
  if (noDash && noDash !== base) variants.add(noDash);
  const words = base.split(/\s+/).filter(Boolean);
  if (words.length > 5) variants.add(words.slice(0, 5).join(" "));
  if (words.length > 3) variants.add(words.slice(0, 3).join(" "));
  return Array.from(variants).filter((v) => v.length >= 2);
}

async function searchWithFallback(type: MediaType, title: string): Promise<CinemetaMeta[]> {
  for (const q of buildQueryVariants(title)) {
    const results = await searchCinemeta(type, q);
    if (results.length) return results;
  }
  return [];
}

export async function lookupMagnetMetadata(magnetUri: string, requestedType?: MediaType): Promise<LookupResult> {
  const clean = extractCleanTitleFromMagnet(magnetUri);
  if (!clean.title) throw new Error("Could not extract a title from the magnet link");

  const primaryType: MediaType = requestedType || detectTypeFromMagnet(clean.rawName);
  const secondaryType: MediaType = primaryType === "movie" ? "series" : "movie";
  const searchQuery = normalizeSearchQuery(clean.title) || clean.title;

  let type = primaryType;
  let results: CinemetaMeta[] = await searchWithFallback(type, clean.title);
  // When the caller explicitly requests a media type (e.g. the admin retry toggle),
  // honour it strictly instead of silently swapping to the other type.
  if (!results.length && !requestedType) {
    console.info(`[lookup-magnet] no ${type} candidates for "${searchQuery}", retrying ${secondaryType}`);
    type = secondaryType;
    results = await searchWithFallback(type, clean.title);
  }

  const best = pickBestMatch(results, clean.title, clean.year);
  const fullMeta = best?.id ? await fetchCinemetaMeta(type, best.id) : null;
  const metadata = normalizeCinemetaMeta(type, fullMeta || best, clean.title);
  if (!metadata.release_year && clean.year) metadata.release_year = clean.year;
  if (!metadata.title || metadata.title === "Untitled") metadata.title = clean.title;

  const primaryGenre = metadata.genres[0] || null;
  return {
    media_type: type,
    clean_title: clean.title,
    release_year: metadata.release_year || clean.year || "",
    metadata,
    candidates: toCandidates(results, type),
    suggested_category: primaryGenre ? { name: primaryGenre, slug: slugify(primaryGenre), media_type: type } : null
  };
}
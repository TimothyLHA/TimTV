import type { MediaType } from "@/lib/types";

export interface CinemetaMeta {
  id: string;
  type: MediaType;
  name?: string;
  poster?: string;
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  runtime?: string;
  imdbRating?: string;
  genres?: string[];
  cast?: string[];
  director?: string[] | string;
  trailers?: { source?: string; type?: string }[];
}

export function normalizeSearchQuery(query: string): string {
  return query
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\b(?:19\d{2}|20\d{2})\b/g, " ")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchCinemetaMeta(type: MediaType, imdbId: string, timeoutMs = 6000): Promise<CinemetaMeta | null> {
  if (!/^tt\d+$/.test(imdbId)) return null;
  const url = `https://v3-cinemeta.strem.fun/meta/${type}/${encodeURIComponent(imdbId)}.json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "accept": "application/json" },
      cache: "no-store"
    });
    if (!res.ok) {
      console.warn(`[Cinemeta] meta non-200 (${res.status}) for ${type}/${imdbId}: ${url}`);
      return null;
    }
    const data = await res.json().catch(() => null) as { meta?: CinemetaMeta } | null;
    return data?.meta || null;
  } catch (e) {
    console.warn(`[Cinemeta] meta request failed for ${type}/${imdbId}:`, e instanceof Error ? e.message : e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchCinemeta(type: MediaType, query: string, timeoutMs = 6000): Promise<CinemetaMeta[]> {
  const q = normalizeSearchQuery(query);
  if (!q) return [];
  const url = `https://v3-cinemeta.strem.fun/catalog/${type}/top/search=${encodeURIComponent(q)}.json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "accept": "application/json" },
      cache: "no-store"
    });
    if (!res.ok) {
      console.warn(`[Cinemeta] search non-200 (${res.status}) for ${type} query "${q}": ${url}`);
      return [];
    }
    const data = await res.json().catch(() => null) as { metas?: CinemetaMeta[] } | null;
    return data?.metas || [];
  } catch (e) {
    console.warn(`[Cinemeta] search request failed for ${type} query "${q}":`, e instanceof Error ? e.message : e);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function pickTrailerYtId(meta: CinemetaMeta | null | undefined): string | null {
  const trailers = meta?.trailers || [];
  for (const t of trailers) {
    const src = (t?.source || "").trim();
    if (src && /^[A-Za-z0-9_-]{6,20}$/.test(src)) return src;
  }
  return null;
}

export function normalizeDirector(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((v) => v.trim()).filter(Boolean);
  return [];
}

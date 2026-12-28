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

export async function fetchCinemetaMeta(type: MediaType, imdbId: string, timeoutMs = 6000): Promise<CinemetaMeta | null> {
  if (!/^tt\d+$/.test(imdbId)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://v3-cinemeta.strem.fun/meta/${type}/${encodeURIComponent(imdbId)}.json`, {
      signal: controller.signal,
      headers: { "accept": "application/json" },
      cache: "no-store"
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null) as { meta?: CinemetaMeta } | null;
    return data?.meta || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchCinemeta(type: MediaType, query: string, timeoutMs = 6000): Promise<CinemetaMeta[]> {
  const q = query.trim();
  if (!q) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://v3-cinemeta.strem.fun/catalog/${type}/top/search=${encodeURIComponent(q)}.json`,
      { signal: controller.signal, headers: { accept: "application/json" }, cache: "no-store" }
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => null) as { metas?: CinemetaMeta[] } | null;
    return data?.metas || [];
  } catch {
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

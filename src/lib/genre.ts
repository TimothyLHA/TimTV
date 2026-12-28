export const CANONICAL_GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama",
  "Family", "Fantasy", "History", "Horror", "Music", "Mystery", "Romance",
  "Science Fiction", "Thriller", "TV Movie", "War", "Western"
] as const;

export const UNCATEGORIZED = "Uncategorized";

export function normalizeGenreList(input: unknown): string[] {
  const raw = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(",")
      : [];
  const byLower = new Map<string, string>();
  for (const item of raw) {
    const value = String(item ?? "").trim().replace(/\s+/g, " ");
    if (!value) continue;
    const canonical = CANONICAL_GENRES.find((g) => g.toLowerCase() === value.toLowerCase()) || value;
    byLower.set(canonical.toLowerCase(), canonical);
  }
  return Array.from(byLower.values());
}

export function primaryGenre(genres: unknown): string {
  return normalizeGenreList(genres)[0] || UNCATEGORIZED;
}

export function genreRank(genre: string): number {
  const idx = (CANONICAL_GENRES as readonly string[]).findIndex((g) => g.toLowerCase() === genre.toLowerCase());
  return idx === -1 ? CANONICAL_GENRES.length : idx;
}

export type GenreSortMode = "genre" | "genre-alpha" | "recent" | "title" | "year" | "rating";

export function sortByGenre<T>(items: T[], getGenres: (item: T) => unknown, mode: GenreSortMode = "genre"): T[] {
  const copy = [...items];
  const alpha = (a: string, b: string) => a.localeCompare(b);
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  if (mode === "genre") {
    return copy.sort((a, b) => {
      const ga = primaryGenre(getGenres(a));
      const gb = primaryGenre(getGenres(b));
      const rank = genreRank(ga) - genreRank(gb);
      return rank !== 0 ? rank : alpha(ga, gb);
    });
  }
  return copy;
}

export function scoreGenreMatch(genres: unknown, preferred: string[]): number {
  const have = new Set(normalizeGenreList(genres).map((g) => g.toLowerCase()));
  const want = normalizeGenreList(preferred).map((g) => g.toLowerCase());
  if (!want.length) return 0;
  return want.reduce((score, g, i) => score + (have.has(g) ? (want.length - i) : 0), 0);
}

export function rankByGenrePreference<T>(items: T[], getGenres: (item: T) => unknown, preferred: string[]): T[] {
  return [...items].sort((a, b) => scoreGenreMatch(getGenres(b), preferred) - scoreGenreMatch(getGenres(a), preferred));
}

export function collectGenres<T>(items: T[], getGenres: (item: T) => unknown): { genre: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const g of normalizeGenreList(getGenres(item))) {
      counts.set(g, (counts.get(g) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => genreRank(a.genre) - genreRank(b.genre) || a.genre.localeCompare(b.genre));
}

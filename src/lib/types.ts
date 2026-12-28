export type MediaType = "movie" | "series";

export interface Category {
  id: string;
  slug: string;
  name: string;
  media_type: MediaType;
  sort_order: number;
  created_at: string;
}

export interface SavedMagnet {
  id: string;
  category_id: string;
  title: string;
  imdb_id: string | null;
  poster_url: string | null;
  magnet_uri: string;
  info_hash: string;
  file_idx: number | null;
  quality_tag: string | null;
  notes: string | null;
  created_at: string;
  categories?: Pick<Category, "id" | "slug" | "name" | "media_type"> | null;
}

export interface StremioManifest {
  id: string;
  version: string;
  name: string;
  description: string;
  resources: string[];
  types: MediaType[];
  catalogs: { type: MediaType; id: string; name: string }[];
  idPrefixes: string[];
  behaviorHints: { configurable: boolean; configurationRequired: boolean };
}

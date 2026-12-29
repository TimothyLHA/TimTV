"use client";

import { useState } from "react";
import type { LookupCandidate, LookupResult } from "@/lib/lookup";

type LookupResponse = LookupResult & { retry?: boolean };

export default function TestMagnetPage() {
  const [magnetUri, setMagnetUri] = useState("");
  const [mediaType, setMediaType] = useState<"movie" | "series">("movie");
  const [imdbId, setImdbId] = useState("");
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [selected, setSelected] = useState<LookupResult["metadata"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function lookup(payload: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/lookup-magnet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Lookup failed (${res.status})`);
      setResult(json as LookupResponse);
      setSelected(json.metadata);
      if (json.media_type === "movie" || json.media_type === "series") setMediaType(json.media_type);
      if (json?.metadata?.imdb_id) setImdbId(json.metadata.imdb_id);
    } catch (e: any) {
      setError(e.message || "Lookup failed");
    } finally {
      setLoading(false);
    }
  }

  async function switchCandidate(c: LookupCandidate) {
    await lookup({ imdb_id: c.imdb_id, media_type: c.media_type });
  }

  async function lookupByImdb() {
    const id = imdbId.trim().match(/tt\d+/i)?.[0]?.toLowerCase() || "";
    if (!id) { setError("Enter a valid IMDb ID (tt...)"); return; }
    await lookup({ imdb_id: id, media_type: mediaType });
  }

  const meta = selected || result?.metadata || null;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const stremioMetaUrl = meta?.imdb_id && result ? `${origin}/meta/${result.media_type}/${meta.imdb_id}.json` : "";

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-cyan-400">TimTV</p>
            <h1 className="mt-1 text-2xl font-semibold">Magnet Load Tester</h1>
            <p className="mt-1 text-sm text-slate-400">Paste a magnet link to inspect title cleaning, Cinemeta matching, images, and normalized metadata.</p>
          </div>
          <a href="/" className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:border-cyan-500">Dashboard</a>
        </header>

        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
          <textarea
            value={magnetUri}
            onChange={(e) => setMagnetUri(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (text.includes("magnet:")) {
                e.preventDefault();
                setMagnetUri(text.trim());
                lookup({ magnet_uri: text.trim() });
              }
            }}
            placeholder="magnet:?xt=urn:btih:...&dn=Movie.Name.2024.2160p..."
            rows={3}
            className="w-full"
          />
              <div className="flex flex-wrap items-center gap-3">
              <select value={mediaType} onChange={(e) => setMediaType(e.target.value as "movie" | "series")}>
                <option value="movie">movie</option>
                <option value="series">series</option>
              </select>
              <button
                type="button"
                className="bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white"
                onClick={() => lookup({ magnet_uri: magnetUri.trim() })}
                disabled={loading || !magnetUri.trim()}
              >
                {loading ? "Loading..." : "Load Magnet"}
              </button>
              <button
                type="button"
                className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50"
                onClick={() => lookup({ magnet_uri: magnetUri.trim(), media_type: mediaType })}
                disabled={loading || !magnetUri.trim()}
              >
                Retry as {mediaType}
              </button>
              {loading && <span className="text-xs text-cyan-300">Calling Cinemeta...</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                placeholder="Direct IMDb ID (tt...)"
                value={imdbId}
                onChange={(e) => setImdbId(e.target.value)}
                className="min-w-[180px] flex-1"
              />
              <button
                type="button"
                className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white"
                onClick={lookupByImdb}
                disabled={loading || !imdbId.trim()}
              >
                Lookup IMDb ID
              </button>
            </div>
          {error && <div className="rounded-lg border border-rose-800 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</div>}
        </section>

        {result && (
          <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
            <h2 className="text-lg font-semibold">Detection</h2>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div><span className="text-slate-400">Clean title:</span> <span className="font-medium">{result.clean_title}</span></div>
              <div><span className="text-slate-400">Media type:</span> <span className="font-medium">{result.media_type}</span></div>
              <div><span className="text-slate-400">Year:</span> <span className="font-medium">{result.release_year || "-"}</span></div>
              <div><span className="text-slate-400">Candidates:</span> <span className="font-medium">{result.candidates.length}</span></div>
              {"retry" in result && (result as any).retry && (
                <div className="sm:col-span-2 text-amber-300">No Cinemeta title match found. Try "Retry as movie/series" or use a direct IMDb ID.</div>
              )}
            </div>
          </section>
        )}

        {meta && (
          <>
            <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-4">
              <h2 className="text-lg font-semibold">{meta.title}</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <div className="mb-1 text-xs text-slate-400">Poster</div>
                  {meta.poster_url ? <img src={meta.poster_url} alt="poster" className="h-48 w-32 rounded object-cover" /> : <div className="flex h-48 w-32 items-center justify-center rounded bg-slate-800 text-xs text-slate-500">No poster</div>}
                </div>
                <div>
                  <div className="mb-1 text-xs text-slate-400">Background</div>
                  {meta.background_url ? <img src={meta.background_url} alt="background" className="h-32 w-full rounded object-cover" /> : <div className="flex h-32 items-center justify-center rounded bg-slate-800 text-xs text-slate-500">No background</div>}
                </div>
                <div>
                  <div className="mb-1 text-xs text-slate-400">Logo</div>
                  {meta.logo_url ? <img src={meta.logo_url} alt="logo" className="h-24 max-w-full object-contain" /> : <div className="flex h-24 items-center justify-center rounded bg-slate-800 text-xs text-slate-500">No logo</div>}
                </div>
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-400">IMDb ID</dt><dd className="font-mono">{meta.imdb_id || "-"}</dd></div>
                <div><dt className="text-slate-400">Release year</dt><dd>{meta.release_year || "-"}</dd></div>
                <div><dt className="text-slate-400">Runtime</dt><dd>{meta.runtime || "-"}</dd></div>
                <div><dt className="text-slate-400">IMDb rating</dt><dd>{meta.imdb_rating || "-"}</dd></div>
                <div><dt className="text-slate-400">Genres</dt><dd>{meta.genres.join(", ") || "-"}</dd></div>
                <div><dt className="text-slate-400">Cast</dt><dd>{meta.cast_members.join(", ") || "-"}</dd></div>
                <div><dt className="text-slate-400">Directors</dt><dd>{meta.directors.join(", ") || "-"}</dd></div>
                <div><dt className="text-slate-400">Trailer YouTube ID</dt><dd className="font-mono">{meta.trailer_yt_id || "-"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-400">Synopsis</dt><dd>{meta.description || "-"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-400">Poster URL</dt><dd className="break-all font-mono text-xs">{meta.poster_url || "-"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-400">Background URL</dt><dd className="break-all font-mono text-xs">{meta.background_url || "-"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-400">Logo URL</dt><dd className="break-all font-mono text-xs">{meta.logo_url || "-"}</dd></div>
                {stremioMetaUrl && <div className="sm:col-span-2"><dt className="text-slate-400">Stremio meta endpoint</dt><dd><a href={stremioMetaUrl} target="_blank" rel="noreferrer" className="break-all font-mono text-xs text-cyan-300 hover:underline">{stremioMetaUrl}</a></dd></div>}
              </dl>
            </section>

            {result && result.candidates.length > 1 && (
              <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <h2 className="text-lg font-semibold">Switch match</h2>
                <div className="flex flex-wrap gap-2">
                  {result.candidates.map((c) => (
                    <button
                      key={c.imdb_id}
                      type="button"
                      onClick={() => switchCandidate(c)}
                      disabled={loading || c.imdb_id === meta.imdb_id}
                      className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-left text-xs ${c.imdb_id === meta.imdb_id ? "border-cyan-500 bg-cyan-900/40 text-cyan-100" : "border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500"}`}
                    >
                      {c.poster_url && <img src={c.poster_url} alt="" className="h-9 w-6 rounded object-cover" />}
                      <span>
                        <span className="block font-medium">{c.title}</span>
                        <span className="block text-slate-400">{c.media_type}{c.release_year ? ` · ${c.release_year}` : ""} · {c.imdb_id}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h2 className="mb-2 text-lg font-semibold">Raw JSON</h2>
              <pre className="max-h-80 overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-300">{JSON.stringify(result, null, 2)}</pre>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

"use client";

type MetaLike = {
  id: string;
  type: "movie" | "series";
  name: string;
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
};

function asArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
  if (typeof v === "string" && v.trim()) return v.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}

export default function CinemaDetailModal({ meta, onClose, onSave, onPlay }: { meta: MetaLike; onClose: () => void; onSave?: () => void; onPlay?: () => void; }) {
  const directors = asArray(meta.director);
  const genres = asArray(meta.genres);
  const cast = asArray(meta.cast).slice(0, 8);
  const trailer = meta.trailers?.find((t) => t.source)?.source;
  const bg = meta.background || meta.poster || "";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80">
      <div className="relative min-h-screen">
        {bg ? <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${bg})` }} /> : <div className="absolute inset-0 bg-slate-900" />}
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/40" />

        <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-6 md:px-10 md:py-8">
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-3xl pt-6 md:pt-10">
              {meta.logo ? (
                <img src={meta.logo} alt={meta.name} className="max-h-28 w-auto max-w-[min(90vw,520px)] object-contain drop-shadow-2xl" />
              ) : (
                <h1 className="text-4xl font-bold tracking-tight text-white md:text-6xl">{meta.name}</h1>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-slate-200">
                {meta.releaseInfo && <span className="font-medium">{meta.releaseInfo}</span>}
                {meta.runtime && <span className="text-slate-300">{meta.runtime}</span>}
                {meta.imdbRating && (
                  <span className="inline-flex items-center gap-2 rounded-md border border-yellow-500/40 bg-yellow-500/10 px-2.5 py-1 text-yellow-300">
                    <span className="rounded bg-yellow-400 px-1.5 py-0.5 text-[10px] font-bold text-black">IMDb</span>
                    <span className="font-semibold">{meta.imdbRating}</span>
                  </span>
                )}
              </div>

              {meta.description && <p className="mt-5 max-w-2xl text-base leading-7 text-slate-200/95 [display:-webkit-box] [-webkit-line-clamp:4] [-webkit-box-orient:vertical] overflow-hidden">{meta.description}</p>}

              <div className="mt-7 space-y-4">
                {genres.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-xs font-semibold tracking-[0.2em] text-slate-400">GENRES</span>
                    {genres.map((g) => <span key={g} className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-slate-100 backdrop-blur">{g}</span>)}
                  </div>
                )}
                {cast.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-xs font-semibold tracking-[0.2em] text-slate-400">CAST</span>
                    {cast.map((c) => <span key={c} className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-slate-100 backdrop-blur">{c}</span>)}
                  </div>
                )}
                {directors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-xs font-semibold tracking-[0.2em] text-slate-400">DIRECTORS</span>
                    {directors.map((d) => <span key={d} className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-slate-100 backdrop-blur">{d}</span>)}
                  </div>
                )}
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-3">
                <button
                  className="bg-white/10 hover:bg-white/20 border border-white/20 text-white px-5 py-3"
                  onClick={() => trailer ? window.open(`https://www.youtube.com/watch?v=${trailer}`, "_blank") : undefined}
                  disabled={!trailer}
                  title={trailer ? "Open trailer" : "No trailer available"}
                >
                  ? Trailer
                </button>
                <button className="bg-white/10 hover:bg-white/20 border border-white/20 text-white px-5 py-3" onClick={onSave}>+ Save / Library</button>
                <button className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold px-5 py-3" onClick={onPlay}>Play Streams</button>
                <a className="bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-100 px-5 py-3 rounded-md text-sm font-medium" href={`/api/stream/${meta.type}/${encodeURIComponent(meta.id)}.json`} target="_blank" rel="noreferrer">Open Stream JSON</a>
              </div>
            </div>

            <button onClick={onClose} className="rounded-full border border-white/20 bg-black/30 px-3 py-2 text-slate-200 hover:bg-white/10">?</button>
          </div>
        </div>
      </div>
    </div>
  );
}

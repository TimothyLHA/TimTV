export type MediaType = "movie" | "series";

export function detectMediaType(name: string): MediaType {
  return /\b(S\d{1,2}E\d{1,2}|Season\s?\d+|Episode\s?\d+|Complete\s+Series)\b/i.test(name) ? "series" : "movie";
}

export function detectQualityTag(name: string): string {
  const tags: string[] = [];
  if (/\b(2160p|4k|uhd)\b/i.test(name)) tags.push("4K");
  if (/\b(imax)\b/i.test(name)) tags.push("IMAX");
  if (/\b(dolby[ ._-]?vision|\bdv\b)\b/i.test(name)) tags.push("Dolby Vision");
  if (/\b(HDR10\+|HDR10|HDR)\b/i.test(name)) tags.push(name.match(/\b(HDR10\+|HDR10|HDR)\b/i)?.[0] || "HDR");
  if (/\b(1080p)\b/i.test(name)) tags.push("1080p");
  if (/\b(720p)\b/i.test(name)) tags.push("720p");
  if (/\b(REMUX)\b/i.test(name)) tags.push("Remux");
  if (/\b(WEB[-_. ]?DL|WEBRip)\b/i.test(name)) tags.push("WEB");
  if (/\b(BluRay|BDRip)\b/i.test(name)) tags.push("BluRay");
  return Array.from(new Set(tags)).join(" ");
}

export function cleanReleaseName(name: string): { title: string; year: string | null; isSeries: boolean } {
  let s = name.replace(/[_]+/g, " ").replace(/\./g, " ").replace(/\s+/g, " ").trim();
  const yearMatch = s.match(/\b(19\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1] : null;

  const cutPatterns = [
    /\b(2160p|1080p|720p|480p|4k|uhd|hdr10\+|hdr10|hdr|dv|dolby|imax|remux|bluray|bdrip|brrip|webrip|web-?dl|h264|h265|hevc|av1|x264|x265|aac|dts|atmos|truehd|ddp|dd5|5\.1|7\.1|10bit|8bit)\b/i,
    /\b(extended|director'?s|uncut|theatrical|proper|repack|limited|internal)\b/i,
    /\b(S\d{1,2}E\d{1,2}|Season\s?\d+|Episode\s?\d+|Complete\s+Series)\b/i,
    /\b\[[^\]]+\]\b/
  ];
  for (const p of cutPatterns) {
    const idx = s.search(p);
    if (idx > 0) s = s.slice(0, idx);
  }
  if (year) {
    const yi = s.indexOf(year);
    if (yi > 0) s = s.slice(0, yi);
  }
  const title = s.replace(/[\[\](),-]+$/g, "").replace(/\s+/g, " ").trim();
  return { title: title || name.trim(), year, isSeries: detectMediaType(name) === "series" };
}

export function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

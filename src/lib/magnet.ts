const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ToHex(input: string): string | null {
  const clean = input.toUpperCase().replace(/=+$/g, "");
  if (!/^[A-Z2-7]+$/.test(clean)) return null;
  let bits = "";
  for (const ch of clean) {
    const val = BASE32_ALPHABET.indexOf(ch);
    if (val === -1) return null;
    bits += val.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.length >= 40 ? hex.slice(0, 40) : null;
}

function normalizeHash(raw: string): string | null {
  const value = raw.trim();
  const hex = value.match(/^[a-fA-F0-9]{40}$/)?.[0];
  if (hex) return hex.toLowerCase();
  const b32 = base32ToHex(value);
  if (b32 && /^[a-f0-9]{40}$/.test(b32)) return b32.toLowerCase();
  if (/^[a-zA-Z2-7]{32,}$/.test(value)) {
    const converted = base32ToHex(value);
    if (converted) return converted.toLowerCase();
  }
  return null;
}

export function parseMagnet(magnetUri: string): { infoHash: string | null; displayName: string | null; trackers: string[] } {
  let url: URL;
  try {
    url = new URL(magnetUri.trim());
  } catch {
    return { infoHash: null, displayName: null, trackers: [] };
  }
  if (url.protocol !== "magnet:") return { infoHash: null, displayName: null, trackers: [] };

  const xt = url.searchParams.getAll("xt");
  let infoHash: string | null = null;
  for (const value of xt) {
    const m = value.match(/^urn:btih:(.+)$/i);
    if (m) {
      infoHash = normalizeHash(m[1]);
      if (infoHash) break;
    } else {
      infoHash = normalizeHash(value);
      if (infoHash) break;
    }
  }

  const dnRaw = url.searchParams.get("dn");
  const displayName = dnRaw ? decodeURIComponent(dnRaw.replace(/\+/g, " ")).trim() || null : null;
  const trackers = Array.from(new Set(url.searchParams.getAll("tr").map((t) => t.trim()).filter(Boolean)));
  return { infoHash, displayName, trackers };
}

export function isValidInfoHash(hash: string): boolean {
  return /^[a-f0-9]{40}$/.test(hash);
}

const KNOWN_GROUPS = [
  "RARBG", "YTS", "YIFY", "NTB", "SPARKS", "FGT", "STO", "FLUX", "PLA", "PSA",
  "REWARD", "HUD", "CORP", "GECKOS", "EVO", "NHANC3", "TINYTIGERS", "SICFOI",
  "PAYBACK", "KILLERS", "VXT", "DRM", "CRWSADE", "D3G", "TEAM",
  "CRF", "DEFLATE", "LAMA", "GAZ", "GHOST", "LOKI", "ETRG", "TORMENT",
  "SHADOW", "SKY", "W4NK3R", "FILM", "MOVIES", "HD", "CAM", "TS"
];

// Separators (. _ -) are normalised to spaces before these run, so each token
// boundary allows spaces as well as punctuation (e.g. "WEB DL", "H 264").
const RELEASE_TAG_PATTERNS: RegExp[] = [
  /\b(?:2160p|1080p|720p|480p|360p|4k|uhd|hdr10\+|hdr10|hdr|dolby[\s-]*vision|\bdv\b|10bit|8bit|12bit)\b/gi,
  /\b(?:remux|web[\s-]?dl|web[\s-]?rip|blu[\s-]?ray|brrip|bdrip|bd25|bd50|dvd|hdtv|hdrip|cam|telesync|screener|r5)\b/gi,
  /\b(?:x[\s.]?264|x[\s.]?265|h[\s.]?264|h[\s.]?265|hevc|av1|avc|vc[\s-]?1|mpeg[\s-]?2)\b/gi,
  /\b(?:aac|ac3|eac3|ddp?[\s.]?[257][\s.]?1|ddp?|dd\+?|dts[\s-]?hd|dts|atmos|truehd|flac|mp3|[257][\s.]?1|[248][\s.]?0|dual|multi)\b/gi,
  /\b(?:proper|repack|rerip|unrated|director'?s\s*cut|open\s*matte|complete|internal|limited|retail|extended)\b/gi,
  /\b(?:s\d{1,2}e\d{1,2}(?:e\d{1,2})?|\d{1,2}x\d{1,2}|season\s*\d{1,2}|episode\s*\d{1,2}|e\d{1,2})\b/gi
];

export function extractCleanTitleFromMagnet(magnetUri: string): { title: string; year: string | null; rawName: string } {
  const { displayName } = parseMagnet(magnetUri);
  const rawName = (displayName || "").trim();
  if (!rawName) return { title: "", year: null, rawName: "" };

  let text = rawName.replace(/[._]+/g, " ").replace(/-/g, " ");
  const yearMatch = text.match(/\b(19\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1] : null;

  text = text.replace(/\[[^\]]*\]/g, " ");
  text = text.replace(/\(([^)]*)\)/g, (full, inner: string) => {
    if (/\b(19\d{2}|20\d{2})\b/i.test(inner)) return " ";
    return RELEASE_TAG_PATTERNS.some((p) => { p.lastIndex = 0; return p.test(inner); }) ? " " : full;
  });

  for (const pattern of RELEASE_TAG_PATTERNS) {
    text = text.replace(pattern, " ");
  }

  const tokens = text.split(/\s+/).map((t) => t.trim()).filter(Boolean);
  while (tokens.length > 1 && KNOWN_GROUPS.includes(tokens[tokens.length - 1].toUpperCase())) {
    tokens.pop();
  }
  while (tokens.length > 1 && /^[a-z0-9]{2,12}$/i.test(tokens[tokens.length - 1]) && tokens[tokens.length - 1] === tokens[tokens.length - 1].toUpperCase() && !/[aeiou]/i.test(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  const title = tokens.join(" ").replace(/\s+,/g, ",").replace(/,\s*/g, ", ").trim();
  return { title: title || rawName, year, rawName };
}

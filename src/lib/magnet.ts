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

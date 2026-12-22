const TR_CACHE_STORAGE_KEY = 'nihai_karar_tr_cache_v1';
const MAX_CACHE_ENTRIES = 400;
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

interface CachedTranslationEntry {
  text: string;
  ts: number;
}

const memoryCache = new Map<string, CachedTranslationEntry>();
let storageLoaded = false;

function ensureStorageLoaded() {
  if (storageLoaded || typeof window === 'undefined') return;
  storageLoaded = true;
  const now = Date.now();
  let needsRewrite = false;

  try {
    const raw = window.localStorage.getItem(TR_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string | CachedTranslationEntry>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') {
          if (v.trim()) {
            memoryCache.set(k, {text: v.trim(), ts: now});
            needsRewrite = true;
          }
        } else if (v && typeof v === 'object' && typeof v.text === 'string' && v.text.trim()) {
          const ts = typeof v.ts === 'number' && Number.isFinite(v.ts) ? v.ts : now;
          if (now - ts <= THREE_DAYS_MS) {
            memoryCache.set(k, {text: v.text.trim(), ts});
          } else {
            needsRewrite = true;
          }
        } else {
          needsRewrite = true;
        }
      }
    }
  } catch {
    // ignore corrupted cache
  }

  if (needsRewrite) {
    persistStorageCache();
  }
}

function persistStorageCache() {
  if (typeof window === 'undefined') return;
  try {
    while (memoryCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      memoryCache.delete(oldestKey);
    }
    const obj: Record<string, CachedTranslationEntry> = {};
    for (const [k, v] of memoryCache.entries()) {
      obj[k] = v;
    }
    window.localStorage.setItem(TR_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore quota errors
  }
}

export function pruneTranslationCache(maxAgeMs = THREE_DAYS_MS): number {
  ensureStorageLoaded();
  const now = Date.now();
  let removed = 0;
  for (const [k, entry] of memoryCache.entries()) {
    if (now - entry.ts > maxAgeMs) {
      memoryCache.delete(k);
      removed++;
    }
  }
  if (removed > 0) {
    persistStorageCache();
  }
  return removed;
}

export function getCachedTranslation(key: string): string | undefined {
  ensureStorageLoaded();
  const entry = memoryCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > THREE_DAYS_MS) {
    memoryCache.delete(key);
    persistStorageCache();
    return undefined;
  }
  return entry.text;
}

export function saveCachedTranslation(key: string, translated: string) {
  ensureStorageLoaded();
  const clean = translated.trim();
  if (!clean) return;
  memoryCache.set(key, {text: clean, ts: Date.now()});
  persistStorageCache();
}

export function splitTextChunks(text: string, maxLen = 450): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen);
    // Prefer splitting at sentence end, then comma/semicolon, then space
    let splitIdx = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? ')
    );
    if (splitIdx >= Math.floor(maxLen * 0.45)) {
      splitIdx += 1;
    } else {
      const spaceIdx = slice.lastIndexOf(' ');
      splitIdx = spaceIdx >= Math.floor(maxLen * 0.4) ? spaceIdx : maxLen;
    }
    const part = remaining.slice(0, splitIdx).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

export function looksLikeEnglish(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  // Turkish-specific letters strongly indicate already Turkish
  if (/[çğıöşüÇĞİÖŞÜ]/.test(clean)) return false;
  const enMatches = clean.match(
    /\b(the|and|for|with|from|that|this|will|have|has|are|was|were|after|before|against|into|over|under|rumors|news|preview|recap|says|wants|could|would|about|their|first|last|game|match|season|team|coach|goals|points|win|wins|loss)\b/gi
  );
  return (enMatches?.length ?? 0) >= 2;
}

async function translateChunkMyMemory(chunk: string): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|tr`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(5500)});
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      responseStatus?: number;
      responseData?: {translatedText?: string};
    };
    const out = data?.responseData?.translatedText?.trim();
    if (
      !out ||
      data?.responseStatus === 403 ||
      data?.responseStatus === 429 ||
      out.toUpperCase().includes('MYMEMORY WARNING') ||
      out.toUpperCase().includes('QUERY LENGTH LIMIT EXCEEDED')
    ) {
      return null;
    }
    return out;
  } catch {
    return null;
  }
}

async function translateChunkLingva(chunk: string): Promise<string | null> {
  try {
    const url = `https://lingva.ml/api/v1/en/tr/${encodeURIComponent(chunk)}`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(5500)});
    if (!resp.ok) return null;
    const data = (await resp.json()) as {translation?: string};
    const out = data?.translation?.trim();
    return out || null;
  } catch {
    return null;
  }
}

async function translateChunkServerFallback(chunk: string): Promise<string | null> {
  try {
    const resp = await fetch('/api/bulletin/translate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({text: chunk}),
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {translatedText?: string};
    return data?.translatedText?.trim() || null;
  } catch {
    return null;
  }
}

async function translateChunkCorsFree(chunk: string): Promise<string> {
  const fromMemory = await translateChunkMyMemory(chunk);
  if (fromMemory && fromMemory.toLowerCase() !== chunk.toLowerCase()) {
    return fromMemory;
  }
  const fromLingva = await translateChunkLingva(chunk);
  if (fromLingva && fromLingva.toLowerCase() !== chunk.toLowerCase()) {
    return fromLingva;
  }
  const fromServer = await translateChunkServerFallback(chunk);
  if (fromServer) {
    return fromServer;
  }
  return fromMemory || chunk;
}

export async function translateTextToTurkish(
  text: string,
  cacheKey?: string
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';

  const key = cacheKey || clean;
  const cached = getCachedTranslation(key);
  if (cached) return cached;

  const chunks = splitTextChunks(clean, 450);
  const translatedParts: string[] = [];

  for (const chunk of chunks) {
    const tr = await translateChunkCorsFree(chunk);
    translatedParts.push(tr);
  }

  const joined = translatedParts.join(' ').replace(/\s+/g, ' ').trim();
  if (joined && joined.toLowerCase() !== clean.toLowerCase()) {
    saveCachedTranslation(key, joined);
  }
  return joined || clean;
}

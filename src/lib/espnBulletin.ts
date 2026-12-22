import type {
  BulletinCornersCardsAvg,
  BulletinDayKey,
  BulletinFormMatch,
  BulletinH2HMatch,
  BulletinInjuryItem,
  BulletinLast5TeamSummary,
  BulletinLineupPlayer,
  BulletinMatch,
  BulletinMatchDetail,
  BulletinOdds,
  BulletinSource,
  BulletinStandingRow,
  BulletinTranslatedArticle,
  SportType,
} from '../types.ts';

export const BULLETIN_LEAGUES: Array<{sport: SportType; league: string; path: string}> = [
  {sport: 'football', league: 'Süper Lig', path: 'soccer/tur.1'},
  {sport: 'football', league: 'Türkiye Kupası', path: 'soccer/tur.cup'},
  {sport: 'football', league: 'Şampiyonlar Ligi', path: 'soccer/uefa.champions'},
  {sport: 'football', league: 'Avrupa Ligi', path: 'soccer/uefa.europa'},
  {sport: 'football', league: 'Konferans Ligi', path: 'soccer/uefa.europa.conf'},
  {sport: 'football', league: 'Premier League', path: 'soccer/eng.1'},
  {sport: 'football', league: 'Championship', path: 'soccer/eng.2'},
  {sport: 'football', league: 'FA Cup', path: 'soccer/eng.fa'},
  {sport: 'football', league: 'LaLiga', path: 'soccer/esp.1'},
  {sport: 'football', league: 'LaLiga 2', path: 'soccer/esp.2'},
  {sport: 'football', league: 'Copa del Rey', path: 'soccer/esp.copa_del_rey'},
  {sport: 'football', league: 'Serie A', path: 'soccer/ita.1'},
  {sport: 'football', league: 'Serie B', path: 'soccer/ita.2'},
  {sport: 'football', league: 'Coppa Italia', path: 'soccer/ita.coppa_italia'},
  {sport: 'football', league: 'Bundesliga', path: 'soccer/ger.1'},
  {sport: 'football', league: '2. Bundesliga', path: 'soccer/ger.2'},
  {sport: 'football', league: 'Ligue 1', path: 'soccer/fra.1'},
  {sport: 'football', league: 'Ligue 2', path: 'soccer/fra.2'},
  {sport: 'football', league: 'Eredivisie', path: 'soccer/ned.1'},
  {sport: 'football', league: 'Eerste Divisie', path: 'soccer/ned.2'},
  {sport: 'football', league: 'Liga Portugal', path: 'soccer/por.1'},
  {sport: 'football', league: 'Belçika Pro League', path: 'soccer/bel.1'},
  {sport: 'football', league: 'İskoçya Premiership', path: 'soccer/sco.1'},
  {sport: 'football', league: 'İsviçre Super League', path: 'soccer/sui.1'},
  {sport: 'football', league: 'Avusturya Bundesliga', path: 'soccer/aut.1'},
  {sport: 'football', league: 'Norveç Eliteserien', path: 'soccer/nor.1'},
  {sport: 'basketball', league: 'NBA', path: 'basketball/nba'},
  {sport: 'basketball', league: 'WNBA', path: 'basketball/wnba'},
  {sport: 'basketball', league: 'NCAA Erkek', path: 'basketball/mens-college-basketball'},
  {sport: 'basketball', league: 'NCAA Kadın', path: 'basketball/womens-college-basketball'},
];

const oddsCache = new Map<string, {expiresAt: number; odds: BulletinOdds}>();
const detailCache = new Map<string, {expiresAt: number; data: BulletinMatchDetail}>();
const boxStatsCache = new Map<
  string,
  Array<{
    teamId: string;
    corners: number | null;
    yellowCards: number | null;
    redCards: number | null;
    fouls: number | null;
    rebounds: number | null;
    turnovers: number | null;
  }>
>();

export function getIstanbulDayInfo(dayKey: BulletinDayKey) {
  const offsetDays = dayKey === 'yesterday' ? -1 : dayKey === 'tomorrow' ? 1 : 0;
  const target = new Date(Date.now() + offsetDays * 86400000);
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
  const dateLabel = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(target);
  return {dateKey, compactDate: dateKey.replace(/-/g, ''), dateLabel};
}

function formatIstanbulTime(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '--:--';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}

function getIstanbulDateOfIso(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

function americanToDecimal(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (s.toUpperCase() === 'EVEN' || s.toUpperCase() === 'EV') return '2.00';
  const num = Number(s.replace(/^\+/, ''));
  if (!Number.isFinite(num) || num === 0) return null;
  // Already decimal if between 1.01 and 25 without sign and contains decimal
  if (!s.startsWith('+') && !s.startsWith('-') && num > 1 && num < 40 && s.includes('.')) {
    return num.toFixed(2);
  }
  const dec = num > 0 ? 1 + num / 100 : 1 + 100 / Math.abs(num);
  if (!Number.isFinite(dec) || dec <= 1.0) return null;
  return dec.toFixed(2);
}

function parseLineNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const m = raw.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

export function extractEspnOdds(oddsArr: unknown, sport: SportType): BulletinOdds {
  const defaultUnder = sport === 'basketball' ? 'Toplam Alt' : '2,5 Alt';
  const defaultOver = sport === 'basketball' ? 'Toplam Üst' : '2,5 Üst';

  const empty: BulletinOdds = {
    ms1: null,
    msX: null,
    ms2: null,
    under25: null,
    over25: null,
    totalLine: sport === 'football' ? 2.5 : null,
    underLabel: defaultUnder,
    overLabel: defaultOver,
    spread: null,
    provider: null,
  };
  if (!Array.isArray(oddsArr) || oddsArr.length === 0) return empty;

  const validItems = oddsArr.filter((item): item is Record<string, unknown> =>
    Boolean(item && typeof item === 'object')
  );
  const o = validItems[0];
  if (!o) return empty;
  const ml = (o.moneyline ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
  const total = (o.total ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
  const ps = (o.pointSpread ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
  const homeTeamOdds = (o.homeTeamOdds ?? {}) as Record<string, unknown>;
  const awayTeamOdds = (o.awayTeamOdds ?? {}) as Record<string, unknown>;
  const drawOdds = (o.drawOdds ?? {}) as Record<string, unknown>;
  const providerObj = (o.provider ?? {}) as Record<string, unknown>;

  const ms1 =
    americanToDecimal(ml.home?.close?.odds ?? ml.home?.live?.odds ?? homeTeamOdds.moneyLine) ??
    null;
  const msX =
    sport === 'football'
      ? americanToDecimal(ml.draw?.close?.odds ?? ml.draw?.live?.odds ?? drawOdds.moneyLine) ?? null
      : null;
  const ms2 =
    americanToDecimal(ml.away?.close?.odds ?? ml.away?.live?.odds ?? awayTeamOdds.moneyLine) ??
    null;

  const totalLine =
    parseLineNumber(o.overUnder) ??
    parseLineNumber(total.over?.close?.line) ??
    parseLineNumber(total.under?.close?.line) ??
    (sport === 'football' ? 2.5 : null);

  const under25 =
    americanToDecimal(total.under?.close?.odds ?? total.under?.live?.odds ?? o.underOdds) ?? null;
  const over25 =
    americanToDecimal(total.over?.close?.odds ?? total.over?.live?.odds ?? o.overOdds) ?? null;

  const underLabel =
    totalLine !== null ? `${String(totalLine).replace('.', ',')} Alt` : defaultUnder;
  const overLabel =
    totalLine !== null ? `${String(totalLine).replace('.', ',')} Üst` : defaultOver;

  const homeSpreadLineRaw = ps.home?.close?.line ?? ps.home?.live?.line;
  const awaySpreadLineRaw = ps.away?.close?.line ?? ps.away?.live?.line;
  const homeSpreadLine =
    typeof homeSpreadLineRaw === 'string' || typeof homeSpreadLineRaw === 'number'
      ? String(homeSpreadLineRaw)
      : typeof o.spread === 'number'
      ? homeTeamOdds.favorite
        ? `-${Math.abs(o.spread)}`
        : `+${Math.abs(o.spread)}`
      : null;
  const awaySpreadLine =
    typeof awaySpreadLineRaw === 'string' || typeof awaySpreadLineRaw === 'number'
      ? String(awaySpreadLineRaw)
      : typeof o.spread === 'number'
      ? awayTeamOdds.favorite
        ? `-${Math.abs(o.spread)}`
        : `+${Math.abs(o.spread)}`
      : null;

  const homeSpreadOdds =
    americanToDecimal(ps.home?.close?.odds ?? ps.home?.live?.odds ?? homeTeamOdds.spreadOdds) ??
    null;
  const awaySpreadOdds =
    americanToDecimal(ps.away?.close?.odds ?? ps.away?.live?.odds ?? awayTeamOdds.spreadOdds) ??
    null;

  const firstHalfEntry =
    (o.firstHalf as Record<string, unknown> | undefined) ??
    (o.halftime as Record<string, unknown> | undefined) ??
    validItems.find((item) => {
      const text = `${String(item.displayName || '')} ${String(item.shortDisplayName || '')}`.toLowerCase();
      return text.includes('1st half') || text.includes('first half') || text.includes('halftime');
    });
  const fhMl = (firstHalfEntry?.moneyline ?? firstHalfEntry ?? {}) as Record<
    string,
    Record<string, Record<string, unknown>>
  >;
  const firstHalfMs1 = americanToDecimal(fhMl.home?.close?.odds ?? fhMl.home?.live?.odds);
  const firstHalfMsX =
    sport === 'football'
      ? americanToDecimal(fhMl.draw?.close?.odds ?? fhMl.draw?.live?.odds)
      : null;
  const firstHalfMs2 = americanToDecimal(fhMl.away?.close?.odds ?? fhMl.away?.live?.odds);

  return {
    ms1,
    msX,
    ms2,
    under25,
    over25,
    totalLine,
    underLabel,
    overLabel,
    spread: typeof o.details === 'string' ? o.details : null,
    provider:
      typeof providerObj.displayName === 'string'
        ? providerObj.displayName
        : typeof providerObj.name === 'string'
        ? providerObj.name
        : null,
    openMs1: americanToDecimal(ml.home?.open?.odds),
    openMsX: sport === 'football' ? americanToDecimal(ml.draw?.open?.odds) : null,
    openMs2: americanToDecimal(ml.away?.open?.odds),
    openUnder: americanToDecimal(total.under?.open?.odds),
    openOver: americanToDecimal(total.over?.open?.odds),
    homeSpreadLine,
    homeSpreadOdds,
    awaySpreadLine,
    awaySpreadOdds,
    openHomeSpreadLine:
      typeof ps.home?.open?.line === 'string' ? ps.home.open.line : null,
    openHomeSpreadOdds: americanToDecimal(ps.home?.open?.odds),
    openAwaySpreadLine:
      typeof ps.away?.open?.line === 'string' ? ps.away.open.line : null,
    openAwaySpreadOdds: americanToDecimal(ps.away?.open?.odds),
    firstHalfMs1,
    firstHalfMsX,
    firstHalfMs2,
  };
}

export function mergeOddsPreserveExisting(
  existing: BulletinOdds | undefined,
  incoming: BulletinOdds | undefined,
  sport: SportType
): BulletinOdds {
  if (!existing && !incoming) return extractEspnOdds([], sport);
  if (!existing) return incoming!;
  if (!incoming) return existing;

  const pick = <T,>(inc: T | null | undefined, cur: T | null | undefined): T | null =>
    inc !== null && inc !== undefined && inc !== '' ? inc : cur ?? null;

  const totalLine =
    incoming.totalLine !== null && incoming.totalLine !== undefined
      ? incoming.totalLine
      : existing.totalLine ?? (sport === 'football' ? 2.5 : null);

  const defaultUnder = sport === 'basketball' ? 'Toplam Alt' : '2,5 Alt';
  const defaultOver = sport === 'basketball' ? 'Toplam Üst' : '2,5 Üst';

  const underLabel =
    totalLine !== null
      ? `${String(totalLine).replace('.', ',')} Alt`
      : incoming.under25
      ? incoming.underLabel
      : existing.underLabel || defaultUnder;
  const overLabel =
    totalLine !== null
      ? `${String(totalLine).replace('.', ',')} Üst`
      : incoming.over25
      ? incoming.overLabel
      : existing.overLabel || defaultOver;

  return {
    ms1: pick(incoming.ms1, existing.ms1),
    msX: sport === 'football' ? pick(incoming.msX, existing.msX) : null,
    ms2: pick(incoming.ms2, existing.ms2),
    under25: pick(incoming.under25, existing.under25),
    over25: pick(incoming.over25, existing.over25),
    totalLine,
    underLabel,
    overLabel,
    spread: pick(incoming.spread, existing.spread),
    provider: pick(incoming.provider, existing.provider),
    openMs1: pick(incoming.openMs1, existing.openMs1),
    openMsX: sport === 'football' ? pick(incoming.openMsX, existing.openMsX) : null,
    openMs2: pick(incoming.openMs2, existing.openMs2),
    openUnder: pick(incoming.openUnder, existing.openUnder),
    openOver: pick(incoming.openOver, existing.openOver),
    homeSpreadLine: pick(incoming.homeSpreadLine, existing.homeSpreadLine),
    homeSpreadOdds: pick(incoming.homeSpreadOdds, existing.homeSpreadOdds),
    awaySpreadLine: pick(incoming.awaySpreadLine, existing.awaySpreadLine),
    awaySpreadOdds: pick(incoming.awaySpreadOdds, existing.awaySpreadOdds),
    openHomeSpreadLine: pick(incoming.openHomeSpreadLine, existing.openHomeSpreadLine),
    openHomeSpreadOdds: pick(incoming.openHomeSpreadOdds, existing.openHomeSpreadOdds),
    openAwaySpreadLine: pick(incoming.openAwaySpreadLine, existing.openAwaySpreadLine),
    openAwaySpreadOdds: pick(incoming.openAwaySpreadOdds, existing.openAwaySpreadOdds),
    firstHalfMs1: pick(incoming.firstHalfMs1, existing.firstHalfMs1),
    firstHalfMsX: sport === 'football' ? pick(incoming.firstHalfMsX, existing.firstHalfMsX) : null,
    firstHalfMs2: pick(incoming.firstHalfMs2, existing.firstHalfMs2),
  };
}

interface RawScoreboardEvent {
  id?: string;
  date?: string;
  status?: {type?: {shortDetail?: string; state?: string; name?: string}};
  competitions?: Array<{
    odds?: unknown[];
    competitors?: Array<{
      id?: string;
      homeAway?: 'home' | 'away';
      score?: string;
      team?: {id?: string; displayName?: string; shortDisplayName?: string};
    }>;
  }>;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  workerFn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await workerFn(items[current]);
    }
  }
  const workers = Array.from({length: Math.min(limit, items.length)}, () => worker());
  await Promise.all(workers);
  return results;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 8000, maxAttempts = 2): Promise<T | null> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const resp = await fetch(url, {signal: AbortSignal.timeout(timeoutMs)});
      if (!resp.ok) return null;
      return (await resp.json()) as T;
    } catch {
      if (attempt + 1 >= maxAttempts) return null;
    }
  }
  return null;
}

function getCompactDateByOffset(offsetDays: number): string {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(target)
    .replace(/-/g, '');
}

export async function fetchFreeEspnBulletin(dayKey: BulletinDayKey): Promise<{
  dayKey: BulletinDayKey;
  dateKey: string;
  dateLabel: string;
  matches: BulletinMatch[];
  sources: BulletinSource[];
  fetchedAt: string;
}> {
  const {dateKey, compactDate, dateLabel} = getIstanbulDayInfo(dayKey);
  const altCompact =
    dayKey === 'yesterday'
      ? getCompactDateByOffset(-2)
      : dayKey === 'today'
      ? getCompactDateByOffset(-1)
      : getCompactDateByOffset(0);

  const leagueLists = await mapWithConcurrency(BULLETIN_LEAGUES, 6, async (item) => {
    const datesToFetch = item.sport === 'basketball' ? [compactDate, altCompact] : [compactDate];
    const eventsArrays = await Promise.all(
      datesToFetch.map(async (d) => {
        const url = `https://site.api.espn.com/apis/site/v2/sports/${item.path}/scoreboard?dates=${d}`;
        const data = await fetchJsonSafe<{events?: RawScoreboardEvent[]}>(url, 8000);
        return Array.isArray(data?.events) ? data.events : [];
      })
    );

    const seenIds = new Set<string>();
    const out: BulletinMatch[] = [];
    for (const events of eventsArrays) {
      for (const ev of events) {
        if (!ev.id || !ev.date || seenIds.has(ev.id)) continue;
        seenIds.add(ev.id);

        if (item.sport === 'basketball') {
          if (getIstanbulDateOfIso(ev.date) !== dateKey) continue;
        }

        const rawState = ev.status?.type?.state;
        const state: 'pre' | 'in' | 'post' =
          rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';

        // Automatically hide live ('in') matches from Bülten (they appear in Canlı tab).
        if (dayKey === 'yesterday') {
          if (state !== 'post') continue;
        } else {
          if (state !== 'pre') continue;
        }

        const comp = ev.competitions?.[0];
        const competitors = comp?.competitors ?? [];
        const home = competitors.find((c) => c.homeAway === 'home');
        const away = competitors.find((c) => c.homeAway === 'away');
        const homeTeam = home?.team?.displayName || home?.team?.shortDisplayName;
        const awayTeam = away?.team?.displayName || away?.team?.shortDisplayName;
        if (!homeTeam || !awayTeam) continue;

        const kickoffMs = new Date(ev.date).getTime() || 0;
        const homeScore = Number.parseInt(String(home?.score ?? '0'), 10);
        const awayScore = Number.parseInt(String(away?.score ?? '0'), 10);

        const cachedOdd = oddsCache.get(ev.id);
        const directOdds = extractEspnOdds(comp?.odds, item.sport);
        const hasDirectOdds = Boolean(
          directOdds.ms1 || directOdds.ms2 || directOdds.over25 || directOdds.under25
        );
        const odds =
          hasDirectOdds
            ? directOdds
            : cachedOdd && cachedOdd.expiresAt > Date.now()
            ? cachedOdd.odds
            : directOdds;

        out.push({
          id: `espn-${item.path.replace(/\//g, '-')}-${ev.id}`,
          sport: item.sport,
          league: item.league,
          time: formatIstanbulTime(ev.date),
          homeTeam,
          awayTeam,
          homeTeamId: home?.team?.id || home?.id,
          awayTeamId: away?.team?.id || away?.id,
          homeScore: Number.isFinite(homeScore) ? homeScore : 0,
          awayScore: Number.isFinite(awayScore) ? awayScore : 0,
          state,
          odds,
          sportPath: item.path,
          eventId: ev.id,
          kickoffMs,
          statusDetail: ev.status?.type?.shortDetail,
        });
      }
    }
    return out;
  });

  const allMatches = leagueLists.flat();

  // Enrich up to 12 non-NCAA upcoming matches missing odds on scoreboard via fast pooled ESPN summary fetch
  const needOdds = allMatches
    .filter(
      (m) =>
        m.state === 'pre' &&
        m.sportPath &&
        !m.sportPath.includes('college-basketball') &&
        m.eventId &&
        !m.odds?.ms1 &&
        !m.odds?.ms2 &&
        !m.odds?.over25
    )
    .slice(0, 12);

  if (needOdds.length > 0) {
    await mapWithConcurrency(needOdds, 6, async (m) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${m.sportPath}/summary?event=${m.eventId}`;
      const data = await fetchJsonSafe<{odds?: unknown[]; pickcenter?: unknown[]}>(url, 2500, 1);
      const rawOddsArr =
        Array.isArray(data?.odds) && data.odds.length > 0
          ? data.odds
          : Array.isArray(data?.pickcenter) && data.pickcenter.length > 0
          ? data.pickcenter
          : [];
      if (rawOddsArr.length === 0) return;
      const parsedOdds = extractEspnOdds(rawOddsArr, m.sport);
      if (parsedOdds.ms1 || parsedOdds.ms2 || parsedOdds.over25 || parsedOdds.under25) {
        m.odds = mergeOddsPreserveExisting(m.odds, parsedOdds, m.sport);
        oddsCache.set(m.eventId!, {expiresAt: Date.now() + 8 * 60 * 1000, odds: m.odds});
      }
    });
  }

  allMatches.sort((a, b) => (a.kickoffMs ?? 0) - (b.kickoffMs ?? 0));

  const sources: BulletinSource[] = [
    {
      url: `https://www.espn.com/soccer/scoreboard/_/date/${compactDate}`,
      title: `ESPN Futbol (${dateKey})`,
    },
    {
      url: `https://www.espn.com/nba/schedule/_/date/${compactDate}`,
      title: `ESPN Basketbol (${dateKey})`,
    },
  ];

  return {
    dayKey,
    dateKey,
    dateLabel,
    matches: allMatches,
    sources,
    fetchedAt: new Date().toISOString(),
  };
}

const serverTrCache = new Map<string, string>();

function splitServerChunks(text: string, maxLen = 450): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen);
    let splitIdx = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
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

async function translateChunkServer(chunk: string): Promise<{text: string; ok: boolean}> {
  const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(
    chunk
  )}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetch(gUrl, {signal: AbortSignal.timeout(6000)});
      if (!resp.ok) continue;
      const data = (await resp.json()) as unknown[];
      const segments = Array.isArray(data?.[0]) ? (data[0] as Array<[string]>) : [];
      const translated = segments
        .map((s) => (Array.isArray(s) ? String(s[0] || '') : ''))
        .join('')
        .trim();
      if (translated) return {text: translated, ok: true};
    } catch {
      // retry or fallback
    }
  }

  // Backup 1: MyMemory
  try {
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|tr`;
    const resp = await fetch(mmUrl, {signal: AbortSignal.timeout(4500)});
    if (resp.ok) {
      const data = (await resp.json()) as {
        responseStatus?: number;
        responseData?: {translatedText?: string};
      };
      const out = data?.responseData?.translatedText?.trim();
      if (out && data?.responseStatus !== 403 && !out.toUpperCase().includes('MYMEMORY WARNING')) {
        return {text: out, ok: true};
      }
    }
  } catch {
    // ignore
  }

  // Backup 2: Lingva
  try {
    const lvUrl = `https://lingva.ml/api/v1/en/tr/${encodeURIComponent(chunk)}`;
    const resp = await fetch(lvUrl, {signal: AbortSignal.timeout(4500)});
    if (resp.ok) {
      const data = (await resp.json()) as {translation?: string};
      const out = data?.translation?.trim();
      if (out) return {text: out, ok: true};
    }
  } catch {
    // ignore
  }

  return {text: chunk, ok: false};
}

export async function translateTextServerSide(text: string): Promise<{text: string; translated: boolean}> {
  const clean = text.trim();
  if (!clean) return {text: '', translated: true};

  const cached = serverTrCache.get(clean);
  if (cached) return {text: cached, translated: true};

  const chunks = splitServerChunks(clean, 450);
  const parts: string[] = [];
  let allOk = true;
  for (const chunk of chunks) {
    const res = await translateChunkServer(chunk);
    if (!res.ok) allOk = false;
    parts.push(res.text);
  }
  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (allOk && joined) {
    if (serverTrCache.size > 500) serverTrCache.clear();
    serverTrCache.set(clean, joined);
  }
  return {text: joined || clean, translated: allOk};
}

function turkishAccusative(n: number): string {
  const abs = Math.abs(Math.trunc(n));
  const last = abs % 10;
  if (abs === 0) return "0'ını";
  if (last === 1 || last === 5 || last === 8) return `${n}'ini`;
  if (last === 2 || last === 7) return `${n}'sini`;
  if (last === 3 || last === 4) return `${n}'ünü`;
  if (last === 6) return `${n}'sını`;
  if (last === 9) return `${n}'unu`;
  return `${n}'ını`;
}

function turkishLocative(n: number): string {
  const abs = Math.abs(Math.trunc(n));
  const last = abs % 10;
  if (abs === 0) return "0'ında";
  if (last === 1 || last === 5 || last === 8) return `${n}'inde`;
  if (last === 2 || last === 7) return `${n}'sinde`;
  if (last === 3 || last === 4) return `${n}'ünde`;
  if (last === 6) return `${n}'sında`;
  if (last === 9) return `${n}'unda`;
  return `${n}'ında`;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function formatShortTrDate(iso: string): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(dt);
}

interface EspnStandingsEntry {
  team?: {id?: string; displayName?: string; shortDisplayName?: string};
  stats?: Array<{name?: string; value?: number; displayValue?: string; summary?: string}>;
}

function parseStandingsEntries(
  entries: EspnStandingsEntry[],
  homeTeamId?: string,
  awayTeamId?: string,
  homeTeamName?: string,
  awayTeamName?: string
): BulletinStandingRow[] {
  const rows: BulletinStandingRow[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const stats = entry.stats ?? [];
    const getNum = (names: string[]): number => {
      for (const n of names) {
        const f = stats.find((s) => s.name?.toLowerCase() === n.toLowerCase());
        if (f && typeof f.value === 'number' && Number.isFinite(f.value)) return f.value;
        if (f?.displayValue !== undefined) {
          const parsed = Number(String(f.displayValue).replace('+', ''));
          if (Number.isFinite(parsed)) return parsed;
        }
      }
      return 0;
    };
    const getStr = (names: string[]): string | undefined => {
      for (const n of names) {
        const f = stats.find((s) => s.name?.toLowerCase() === n.toLowerCase());
        if (f?.summary) return f.summary;
        if (f?.displayValue) return f.displayValue;
      }
      return undefined;
    };

    const teamId = entry.team?.id;
    const teamName = entry.team?.displayName || entry.team?.shortDisplayName || `Takım ${i + 1}`;
    const won = getNum(['wins']);
    const drawn = getNum(['ties', 'draws']);
    const lost = getNum(['losses']);
    const played = getNum(['gamesPlayed']) || won + drawn + lost;
    const goalsFor = getNum(['pointsFor']);
    const goalsAgainst = getNum(['pointsAgainst']);
    const goalDiff = getNum(['pointDifferential', 'differential']) || goalsFor - goalsAgainst;
    const points = getNum(['points']) || won * 3 + drawn;
    const rank = getNum(['rank', 'playoffSeed']) || i + 1;

    const lowerName = teamName.toLowerCase();
    const isMatchTeam =
      (homeTeamId && teamId === homeTeamId) ||
      (awayTeamId && teamId === awayTeamId) ||
      (homeTeamName && lowerName === homeTeamName.toLowerCase()) ||
      (awayTeamName && lowerName === awayTeamName.toLowerCase());

    rows.push({
      rank,
      teamId,
      teamName,
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      goalDiff,
      points,
      homeRecord: getStr(['Home']),
      awayRecord: getStr(['Road']),
      isMatchTeam: Boolean(isMatchTeam),
    });
  }
  rows.sort((a, b) => a.rank - b.rank || b.points - a.points || b.goalDiff - a.goalDiff);
  return rows;
}

interface ScheduleEventRaw {
  id?: string;
  date?: string;
  competitions?: Array<{
    status?: {type?: {completed?: boolean; state?: string}};
    competitors?: Array<{
      id?: string;
      homeAway?: 'home' | 'away';
      score?: {displayValue?: string; value?: number} | string;
      winner?: boolean;
      team?: {id?: string; displayName?: string; shortDisplayName?: string};
    }>;
  }>;
}

function parseTeamSchedule(
  events: ScheduleEventRaw[],
  teamId: string | undefined,
  teamName: string,
  leagueLabel: string
): {
  recentCompleted: BulletinFormMatch[];
  homeSplit: BulletinStandingRow | null;
  awaySplit: BulletinStandingRow | null;
  h2hFromSchedule: Array<{
    id: string;
    date: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: number;
    awayScore: number;
    homeId?: string;
    awayId?: string;
  }>;
} {
  const recentCompleted: BulletinFormMatch[] = [];
  const h2hFromSchedule: Array<{
    id: string;
    date: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: number;
    awayScore: number;
    homeId?: string;
    awayId?: string;
  }> = [];

  let hPlayed = 0;
  let hWon = 0;
  let hDrawn = 0;
  let hLost = 0;
  let hGf = 0;
  let hGa = 0;

  let aPlayed = 0;
  let aWon = 0;
  let aDrawn = 0;
  let aLost = 0;
  let aGf = 0;
  let aGa = 0;

  const completedEvents = events
    .filter((ev) => ev.competitions?.[0]?.status?.type?.completed || ev.competitions?.[0]?.status?.type?.state === 'post')
    .sort((a, b) => (new Date(b.date || 0).getTime() || 0) - (new Date(a.date || 0).getTime() || 0));

  for (const ev of completedEvents) {
    const comp = ev.competitions?.[0];
    const competitors = comp?.competitors ?? [];
    const home = competitors.find((c) => c.homeAway === 'home');
    const away = competitors.find((c) => c.homeAway === 'away');
    if (!home || !away || !ev.id) continue;

    const getScore = (c: typeof home): number => {
      if (typeof c.score === 'object' && c.score !== null) {
        return Number(c.score.value ?? c.score.displayValue ?? 0) || 0;
      }
      return Number(c.score ?? 0) || 0;
    };

    const hs = getScore(home);
    const as = getScore(away);
    const homeName = home.team?.displayName || home.team?.shortDisplayName || 'Ev';
    const awayName = away.team?.displayName || away.team?.shortDisplayName || 'Dep';

    h2hFromSchedule.push({
      id: ev.id,
      date: ev.date || '',
      homeTeam: homeName,
      awayTeam: awayName,
      homeScore: hs,
      awayScore: as,
      homeId: home.team?.id || home.id,
      awayId: away.team?.id || away.id,
    });

    const isHome =
      (teamId && (home.team?.id === teamId || home.id === teamId)) ||
      homeName.toLowerCase() === teamName.toLowerCase();

    const goalsFor = isHome ? hs : as;
    const goalsAgainst = isHome ? as : hs;
    const result: 'G' | 'B' | 'M' =
      goalsFor > goalsAgainst ? 'G' : goalsFor < goalsAgainst ? 'M' : 'B';

    if (recentCompleted.length < 8) {
      recentCompleted.push({
        id: ev.id,
        dateLabel: formatShortTrDate(ev.date || ''),
        opponent: isHome ? awayName : homeName,
        isHome,
        goalsFor,
        goalsAgainst,
        result,
        league: leagueLabel,
      });
    }

    if (isHome) {
      hPlayed++;
      if (result === 'G') hWon++;
      else if (result === 'B') hDrawn++;
      else hLost++;
      hGf += goalsFor;
      hGa += goalsAgainst;
    } else {
      aPlayed++;
      if (result === 'G') aWon++;
      else if (result === 'B') aDrawn++;
      else aLost++;
      aGf += goalsFor;
      aGa += goalsAgainst;
    }
  }

  return {
    recentCompleted,
    homeSplit: hPlayed
      ? {
          rank: 1,
          teamId,
          teamName,
          played: hPlayed,
          won: hWon,
          drawn: hDrawn,
          lost: hLost,
          goalsFor: hGf,
          goalsAgainst: hGa,
          goalDiff: hGf - hGa,
          points: hWon * 3 + hDrawn,
          isMatchTeam: true,
        }
      : null,
    awaySplit: aPlayed
      ? {
          rank: 1,
          teamId,
          teamName,
          played: aPlayed,
          won: aWon,
          drawn: aDrawn,
          lost: aLost,
          goalsFor: aGf,
          goalsAgainst: aGa,
          goalDiff: aGf - aGa,
          points: aWon * 3 + aDrawn,
          isMatchTeam: true,
        }
      : null,
    h2hFromSchedule,
  };
}

function buildLast5PureJsSummary(
  teamName: string,
  matches: BulletinFormMatch[],
  sport: SportType
): BulletinLast5TeamSummary {
  const sample = matches.slice(0, 5);
  const n = sample.length;
  if (n === 0) {
    return {
      teamName,
      matchCount: 0,
      over25Count: 0,
      under25Count: 0,
      bttsCount: 0,
      avgScored: 0,
      avgConceded: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      bullets: [`${teamName} için son maç verisi bulunamadı.`],
    };
  }

  let over25Count = 0;
  let under25Count = 0;
  let bttsCount = 0;
  let totalFor = 0;
  let totalAgainst = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;

  for (const m of sample) {
    const total = m.goalsFor + m.goalsAgainst;
    if (total > 2.5) over25Count++;
    else under25Count++;
    if (m.goalsFor > 0 && m.goalsAgainst > 0) bttsCount++;
    totalFor += m.goalsFor;
    totalAgainst += m.goalsAgainst;
    if (m.result === 'G') wins++;
    else if (m.result === 'B') draws++;
    else losses++;
  }

  const avgScored = Number((totalFor / n).toFixed(1));
  const avgConceded = Number((totalAgainst / n).toFixed(1));

  if (sport === 'basketball') {
    const avgTotal = Number(((totalFor + totalAgainst) / n).toFixed(1));
    return {
      teamName,
      matchCount: n,
      over25Count,
      under25Count,
      bttsCount,
      avgScored,
      avgConceded,
      wins,
      draws,
      losses,
      bullets: [
        `${teamName} son ${n} maçında ${wins} Galibiyet, ${losses} Mağlubiyet aldı.`,
        `${teamName} son ${n} maçta ortalama ${avgScored} sayı atıp ${avgConceded} sayı yedi (Maç başı toplam ${avgTotal} sayı).`,
      ],
    };
  }

  return {
    teamName,
    matchCount: n,
    over25Count,
    under25Count,
    bttsCount,
    avgScored,
    avgConceded,
    wins,
    draws,
    losses,
    bullets: [
      `${teamName} son ${n} maçının ${turkishAccusative(over25Count)} 2.5 Üst, ${turkishAccusative(under25Count)} 2.5 Alt bitirdi.`,
      `${teamName} son ${n} maçının ${turkishLocative(bttsCount)} Karşılıklı Gol (KG Var) gerçekleşti.`,
      `${teamName} son ${n} maçta ortalama ${avgScored} gol atıp ${avgConceded} gol yedi (${wins}G ${draws}B ${losses}M).`,
    ],
  };
}

async function fetchEventBoxStats(
  sportPath: string,
  eventId: string
): Promise<
  Array<{
    teamId: string;
    corners: number | null;
    yellowCards: number | null;
    redCards: number | null;
    fouls: number | null;
    rebounds: number | null;
    turnovers: number | null;
  }>
> {
  const cacheKey = `${sportPath}:${eventId}`;
  const cached = boxStatsCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/summary?event=${eventId}`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(4500)});
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      boxscore?: {
        teams?: Array<{
          team?: {id?: string};
          statistics?: Array<{name?: string; displayValue?: string}>;
        }>;
      };
    };

    const out = (data.boxscore?.teams ?? []).map((t) => {
      const stats = t.statistics ?? [];
      const findNum = (names: string[]): number | null => {
        for (const n of names) {
          const item = stats.find((s) => s.name?.toLowerCase() === n.toLowerCase());
          if (item?.displayValue !== undefined) {
            const val = Number.parseFloat(String(item.displayValue));
            if (Number.isFinite(val)) return val;
          }
        }
        return null;
      };
      return {
        teamId: String(t.team?.id || ''),
        corners: findNum(['wonCorners', 'corners']),
        yellowCards: findNum(['yellowCards']),
        redCards: findNum(['redCards']),
        fouls: findNum(['foulsCommitted', 'fouls']),
        rebounds: findNum(['totalRebounds']),
        turnovers: findNum(['turnovers', 'totalTurnovers']),
      };
    });

    if (out.length > 0) {
      boxStatsCache.set(cacheKey, out);
    }
    return out;
  } catch {
    return [];
  }
}

async function computeCornersCardsAverages(
  sportPath: string,
  teamId: string | undefined,
  formMatches: BulletinFormMatch[]
): Promise<BulletinCornersCardsAvg> {
  const recentIds = formMatches.slice(0, 5).map((m) => m.id).filter(Boolean);
  if (!teamId || recentIds.length === 0) {
    return {
      sampleCount: 0,
      avgCornersFor: null,
      avgCornersAgainst: null,
      avgYellowCards: null,
      avgRedCards: null,
      avgFouls: null,
    };
  }

  const results = await mapWithConcurrency(recentIds, 4, (id) =>
    fetchEventBoxStats(sportPath, id).catch(() => [])
  );

  let sampleCount = 0;
  let cForSum = 0;
  let cForCount = 0;
  let cAgainstSum = 0;
  let cAgainstCount = 0;
  let ycSum = 0;
  let ycCount = 0;
  let rcSum = 0;
  let rcCount = 0;
  let foulSum = 0;
  let foulCount = 0;
  let rebSum = 0;
  let rebCount = 0;
  let toSum = 0;
  let toCount = 0;

  for (const boxTeams of results) {
    if (!boxTeams || boxTeams.length === 0) continue;
    const mine = boxTeams.find((t) => t.teamId === teamId);
    const opp = boxTeams.find((t) => t.teamId !== teamId);
    if (!mine) continue;
    sampleCount++;
    if (mine.corners !== null) {
      cForSum += mine.corners;
      cForCount++;
    }
    if (opp && opp.corners !== null) {
      cAgainstSum += opp.corners;
      cAgainstCount++;
    }
    if (mine.yellowCards !== null) {
      ycSum += mine.yellowCards;
      ycCount++;
    }
    if (mine.redCards !== null) {
      rcSum += mine.redCards;
      rcCount++;
    }
    if (mine.fouls !== null) {
      foulSum += mine.fouls;
      foulCount++;
    }
    if (mine.rebounds !== null) {
      rebSum += mine.rebounds;
      rebCount++;
    }
    if (mine.turnovers !== null) {
      toSum += mine.turnovers;
      toCount++;
    }
  }

  const avg = (sum: number, count: number) => (count > 0 ? Number((sum / count).toFixed(1)) : null);

  return {
    sampleCount,
    avgCornersFor: avg(cForSum, cForCount),
    avgCornersAgainst: avg(cAgainstSum, cAgainstCount),
    avgYellowCards: avg(ycSum, ycCount),
    avgRedCards: avg(rcSum, rcCount),
    avgFouls: avg(foulSum, foulCount),
    avgRebounds: avg(rebSum, rebCount),
    avgTurnovers: avg(toSum, toCount),
  };
}

export async function fetchFreeEspnMatchDetail(match: BulletinMatch): Promise<BulletinMatchDetail> {
  const cached = detailCache.get(match.id);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.data,
      odds: mergeOddsPreserveExisting(match.odds, cached.data.odds, match.sport),
    };
  }

  const sportPath = match.sportPath || (match.sport === 'basketball' ? 'basketball/nba' : 'soccer/eng.1');
  const eventId = match.eventId || '';

  const [summaryRes, standingsRes, homeSchRes, awaySchRes] = await Promise.allSettled([
    eventId
      ? fetch(`https://site.api.espn.com/apis/site/v2/sports/${sportPath}/summary?event=${eventId}`, {
          signal: AbortSignal.timeout(5500),
        }).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null),
    fetch(`https://site.api.espn.com/apis/site/v2/sports/${sportPath}/standings`, {
      signal: AbortSignal.timeout(5000),
    }).then((r) => (r.ok ? r.json() : null)),
    match.homeTeamId
      ? fetch(
          `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/teams/${match.homeTeamId}/schedule`,
          {signal: AbortSignal.timeout(5000)}
        ).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null),
    match.awayTeamId
      ? fetch(
          `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/teams/${match.awayTeamId}/schedule`,
          {signal: AbortSignal.timeout(5000)}
        ).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null),
  ]);

  const summary = summaryRes.status === 'fulfilled' ? (summaryRes.value as Record<string, unknown> | null) : null;
  const standingsJson =
    standingsRes.status === 'fulfilled' ? (standingsRes.value as Record<string, unknown> | null) : null;
  const homeScheduleJson =
    homeSchRes.status === 'fulfilled' ? (homeSchRes.value as {events?: ScheduleEventRaw[]} | null) : null;
  const awayScheduleJson =
    awaySchRes.status === 'fulfilled' ? (awaySchRes.value as {events?: ScheduleEventRaw[]} | null) : null;

  // Derive team IDs from summary header if missing on match object
  let homeTeamId = match.homeTeamId;
  let awayTeamId = match.awayTeamId;
  const headerComps = (summary?.header as {competitions?: Array<{competitors?: Array<{homeAway?: string; id?: string; team?: {id?: string}}>}>})?.competitions?.[0]?.competitors;
  if (headerComps) {
    const h = headerComps.find((c) => c.homeAway === 'home');
    const a = headerComps.find((c) => c.homeAway === 'away');
    if (!homeTeamId) homeTeamId = h?.team?.id || h?.id;
    if (!awayTeamId) awayTeamId = a?.team?.id || a?.id;
  }

  // 1. Odds (check both summary.odds and summary.pickcenter; NEVER overwrite existing match.odds with nulls)
  const rawSummaryOdds =
    Array.isArray(summary?.odds) && summary.odds.length > 0
      ? summary.odds
      : Array.isArray(summary?.pickcenter) && summary.pickcenter.length > 0
      ? summary.pickcenter
      : [];
  const extractedSummaryOdds =
    rawSummaryOdds.length > 0 ? extractEspnOdds(rawSummaryOdds, match.sport) : undefined;
  const odds = mergeOddsPreserveExisting(match.odds, extractedSummaryOdds, match.sport);

  // 2. Standings
  let standingsTitle = `${match.league} Puan Durumu`;
  let standingsEntries: EspnStandingsEntry[] = [];
  const stChildren = (standingsJson?.children as Array<{name?: string; standings?: {entries?: EspnStandingsEntry[]}}>) ?? [];
  if (stChildren.length > 0) {
    // Pick conference/group containing our teams if basketball
    const matchedGroup =
      stChildren.find((g) =>
        g.standings?.entries?.some((e) => e.team?.id === homeTeamId || e.team?.id === awayTeamId)
      ) ?? stChildren[0];
    if (matchedGroup?.name) standingsTitle = matchedGroup.name;
    standingsEntries = matchedGroup?.standings?.entries ?? [];
  } else if ((standingsJson?.standings as {entries?: EspnStandingsEntry[]})?.entries) {
    standingsEntries = (standingsJson?.standings as {entries?: EspnStandingsEntry[]}).entries ?? [];
  } else if (
    ((summary?.standings as {groups?: Array<{standings?: {entries?: EspnStandingsEntry[]}}>})?.groups?.[0]?.standings?.entries)
  ) {
    standingsEntries =
      (summary?.standings as {groups?: Array<{standings?: {entries?: EspnStandingsEntry[]}}>}).groups?.[0]?.standings
        ?.entries ?? [];
  }

  const standings = parseStandingsEntries(
    standingsEntries,
    homeTeamId,
    awayTeamId,
    match.homeTeam,
    match.awayTeam
  );

  // 3. Team Schedules -> Form + Home/Away Splits + Extra H2H
  const homeParsed = parseTeamSchedule(
    homeScheduleJson?.events ?? [],
    homeTeamId,
    match.homeTeam,
    match.league
  );
  const awayParsed = parseTeamSchedule(
    awayScheduleJson?.events ?? [],
    awayTeamId,
    match.awayTeam,
    match.league
  );

  // Augment form with summary.lastFiveGames if schedule came back empty
  const l5Arr = (summary?.lastFiveGames as Array<{
    team?: {id?: string; displayName?: string};
    events?: Array<{
      id?: string;
      gameDate?: string;
      atVs?: string;
      homeTeamScore?: string;
      awayTeamScore?: string;
      homeTeamId?: string;
      gameResult?: string;
      leagueAbbreviation?: string;
      opponent?: {displayName?: string};
    }>;
  }>) ?? [];

  const parseL5Fallback = (teamId: string | undefined, teamName: string): BulletinFormMatch[] => {
    const found = l5Arr.find(
      (l) => (teamId && l.team?.id === teamId) || l.team?.displayName?.toLowerCase() === teamName.toLowerCase()
    );
    if (!found?.events) return [];
    return found.events.slice(0, 6).map((e, idx) => {
      const isHome = e.atVs === 'vs' || (teamId ? e.homeTeamId === teamId : false);
      const hs = Number(e.homeTeamScore ?? 0) || 0;
      const as = Number(e.awayTeamScore ?? 0) || 0;
      const goalsFor = isHome ? hs : as;
      const goalsAgainst = isHome ? as : hs;
      const result: 'G' | 'B' | 'M' =
        e.gameResult === 'W' ? 'G' : e.gameResult === 'L' ? 'M' : e.gameResult === 'D' || e.gameResult === 'T' ? 'B' : goalsFor > goalsAgainst ? 'G' : goalsFor < goalsAgainst ? 'M' : 'B';
      return {
        id: e.id || `l5-${idx}`,
        dateLabel: formatShortTrDate(e.gameDate || ''),
        opponent: e.opponent?.displayName || 'Rakip',
        isHome,
        goalsFor,
        goalsAgainst,
        result,
        league: e.leagueAbbreviation || match.league,
      };
    });
  };

  const homeForm =
    homeParsed.recentCompleted.length > 0
      ? homeParsed.recentCompleted
      : parseL5Fallback(homeTeamId, match.homeTeam);
  const awayForm =
    awayParsed.recentCompleted.length > 0
      ? awayParsed.recentCompleted
      : parseL5Fallback(awayTeamId, match.awayTeam);

  // 4. H2H
  const h2hMap = new Map<string, BulletinH2HMatch>();
  const rawH2h = (summary?.headToHeadGames as Array<{
    events?: Array<{
      id?: string;
      gameDate?: string;
      homeTeamScore?: string;
      awayTeamScore?: string;
      homeTeamId?: string;
      awayTeamId?: string;
      leagueName?: string;
      opponent?: {displayName?: string};
    }>;
  }>) ?? [];

  for (const grp of rawH2h) {
    for (const ev of grp.events ?? []) {
      if (!ev.id || h2hMap.has(ev.id)) continue;
      const hs = Number(ev.homeTeamScore ?? 0) || 0;
      const as = Number(ev.awayTeamScore ?? 0) || 0;
      const homeIsHomeTeam = homeTeamId ? ev.homeTeamId === homeTeamId : true;
      h2hMap.set(ev.id, {
        id: ev.id,
        dateLabel: formatShortTrDate(ev.gameDate || ''),
        homeTeam: homeIsHomeTeam ? match.homeTeam : match.awayTeam,
        awayTeam: homeIsHomeTeam ? match.awayTeam : match.homeTeam,
        homeScore: hs,
        awayScore: as,
        league: ev.leagueName || match.league,
      });
    }
  }

  for (const ev of homeParsed.h2hFromSchedule) {
    const matchesAway =
      (awayTeamId && (ev.homeId === awayTeamId || ev.awayId === awayTeamId)) ||
      ev.homeTeam.toLowerCase() === match.awayTeam.toLowerCase() ||
      ev.awayTeam.toLowerCase() === match.awayTeam.toLowerCase();
    if (matchesAway && !h2hMap.has(ev.id)) {
      h2hMap.set(ev.id, {
        id: ev.id,
        dateLabel: formatShortTrDate(ev.date),
        homeTeam: ev.homeTeam,
        awayTeam: ev.awayTeam,
        homeScore: ev.homeScore,
        awayScore: ev.awayScore,
        league: match.league,
      });
    }
  }

  const h2h = Array.from(h2hMap.values()).slice(0, 8);

  // 5. Lineups & Player Stats
  const rawRosters = (summary?.rosters as Array<{
    homeAway?: string;
    formation?: string;
    team?: {id?: string; displayName?: string};
    roster?: Array<{
      starter?: boolean;
      subbedIn?: boolean;
      subbedOut?: boolean;
      jersey?: string;
      athlete?: {displayName?: string; shortName?: string};
      position?: {abbreviation?: string; displayName?: string};
      stats?: Array<{name?: string; shortDisplayName?: string; displayValue?: string; value?: number}>;
    }>;
  }>) ?? [];

  const parseRoster = (r: (typeof rawRosters)[number] | undefined): BulletinLineupPlayer[] => {
    if (!r?.roster) return [];
    return r.roster.map((p) => {
      const interestingStats = (p.stats ?? [])
        .filter((s) =>
          ['totalGoals', 'goalAssists', 'totalShots', 'shotsOnTarget', 'yellowCards', 'points', 'rebounds', 'assists'].includes(
            s.name || ''
          ) &&
          Number(s.value ?? s.displayValue ?? 0) > 0
        )
        .slice(0, 3)
        .map((s) => `${s.shortDisplayName || s.name}: ${s.displayValue}`);
      return {
        name: p.athlete?.displayName || p.athlete?.shortName || 'Oyuncu',
        jersey: p.jersey,
        position: p.position?.abbreviation || p.position?.displayName,
        starter: Boolean(p.starter),
        subbedIn: Boolean(p.subbedIn),
        subbedOut: Boolean(p.subbedOut),
        statsSummary: interestingStats.length > 0 ? interestingStats.join(' · ') : undefined,
      };
    });
  };

  const homeRoster = rawRosters.find(
    (r) => r.homeAway === 'home' || (homeTeamId && r.team?.id === homeTeamId)
  ) ?? rawRosters[0];
  const awayRoster = rawRosters.find(
    (r) => r.homeAway === 'away' || (awayTeamId && r.team?.id === awayTeamId)
  ) ?? rawRosters[1];

  const homePlayers = parseRoster(homeRoster);
  const awayPlayers = parseRoster(awayRoster);
  const hasConfirmed =
    homePlayers.some((p) => p.starter) || awayPlayers.some((p) => p.starter);

  // 6. Injuries
  const rawInjuries = (summary?.injuries as Array<{
    team?: {id?: string; displayName?: string};
    injuries?: Array<{
      status?: string;
      athlete?: {displayName?: string};
      details?: {type?: string; detail?: string};
    }>;
  }>) ?? [];

  const mapInj = (item: (typeof rawInjuries)[number] | undefined): BulletinInjuryItem[] =>
    (item?.injuries ?? []).map((inj) => ({
      name: inj.athlete?.displayName || 'Oyuncu',
      status: inj.status || 'Sakat',
      detail: inj.details?.detail || inj.details?.type || undefined,
    }));

  const homeInjBlock = rawInjuries.find(
    (i) =>
      (homeTeamId && i.team?.id === homeTeamId) ||
      i.team?.displayName?.toLowerCase() === match.homeTeam.toLowerCase()
  );
  const awayInjBlock = rawInjuries.find(
    (i) =>
      (awayTeamId && i.team?.id === awayTeamId) ||
      i.team?.displayName?.toLowerCase() === match.awayTeam.toLowerCase()
  );

  // 7. Parallel Corners & Cards + ALL Articles Translation
  const rawArticlesList: Array<{
    id: string;
    headline: string;
    summary: string;
    author: string;
    publishedAt?: string;
    url?: string;
  }> = [];
  const seenHeadlines = new Set<string>();

  const pushArticle = (a: Record<string, unknown> | undefined, idx: number) => {
    if (!a) return;
    const headline = String(a.headline || '').trim();
    if (!headline || seenHeadlines.has(headline.toLowerCase())) return;
    seenHeadlines.add(headline.toLowerCase());
    const rawDesc = String(a.description || '').trim();
    const rawStory = typeof a.story === 'string' ? stripHtmlTags(a.story).slice(0, 600) : '';
    const summaryText = rawDesc || rawStory;
    const links = a.links as {web?: {href?: string}} | undefined;
    rawArticlesList.push({
      id: String(a.id || `art-${idx}`),
      headline,
      summary: summaryText,
      author: String(a.byline || 'ESPN Editör').trim(),
      publishedAt: typeof a.published === 'string' ? formatShortTrDate(a.published) : undefined,
      url: links?.web?.href,
    });
  };

  if (summary?.article && typeof summary.article === 'object') {
    pushArticle(summary.article as Record<string, unknown>, 0);
  }
  const newsArr = ((summary?.news as {articles?: Array<Record<string, unknown>>})?.articles ?? []);
  for (let i = 0; i < newsArr.length; i++) {
    pushArticle(newsArr[i], i + 1);
  }

  const [homeCc, awayCc, translatedArticles] = await Promise.all([
    computeCornersCardsAverages(sportPath, homeTeamId, homeForm),
    computeCornersCardsAverages(sportPath, awayTeamId, awayForm),
    mapWithConcurrency(rawArticlesList, 3, async (art): Promise<BulletinTranslatedArticle> => {
      const trHeadline = await translateTextServerSide(art.headline);
      const trSummary = art.summary
        ? await translateTextServerSide(art.summary)
        : {text: '', translated: true};
      return {
        id: art.id,
        headline: trHeadline.text || art.headline,
        summary: trSummary.text || art.summary,
        author: art.author,
        publishedAt: art.publishedAt,
        url: art.url,
        headlineTranslated: trHeadline.translated,
        summaryTranslated: trSummary.translated,
      };
    }),
  ]);

  // 8. Pure JS Last 5 Statistical Summary
  const last5Summary = {
    home: buildLast5PureJsSummary(match.homeTeam, homeForm, match.sport),
    away: buildLast5PureJsSummary(match.awayTeam, awayForm, match.sport),
  };

  const detail: BulletinMatchDetail = {
    matchId: match.id,
    odds,
    standingsTitle,
    standings,
    homeSplit: homeParsed.homeSplit,
    awaySplit: awayParsed.awaySplit,
    h2h,
    homeForm,
    awayForm,
    lineups: {
      hasConfirmed,
      homeFormation: homeRoster?.formation,
      awayFormation: awayRoster?.formation,
      homePlayers,
      awayPlayers,
    },
    injuries: {
      home: mapInj(homeInjBlock),
      away: mapInj(awayInjBlock),
    },
    cornersCards: {
      home: homeCc,
      away: awayCc,
    },
    articles: translatedArticles,
    last5Summary,
  };

  detailCache.set(match.id, {expiresAt: Date.now() + 8 * 60 * 1000, data: detail});
  return detail;
}

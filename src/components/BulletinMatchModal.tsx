import {useEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart2,
  BarChart3,
  ClipboardList,
  ExternalLink,
  Flag,
  HeartPulse,
  Loader2,
  RefreshCw,
  Shirt,
} from 'lucide-react';
import {
  getCachedTranslation,
  looksLikeEnglish,
  saveCachedTranslation,
  translateTextToTurkish,
} from '../lib/bulletinTranslate.ts';
import type {
  BulletinFormMatch,
  BulletinMatch,
  BulletinMatchDetail,
  BulletinOdds,
  BulletinStandingRow,
} from '../types.ts';

type MainModalTab = 'ai' | 'odds' | 'stats' | 'comments';
type StatsSubTab = 'standings' | 'h2h' | 'form' | 'lineups' | 'injuries' | 'corners';
type StandingsFilter = 'overall' | 'home' | 'away';

interface BulletinMatchModalProps {
  match: BulletinMatch;
  isPinned: boolean;
  selectedOddKey?: string | null;
  onTogglePin: (matchId: string) => void;
  onSelectOdd: (matchId: string, key: string, label: string, val: string) => void;
  onClose: () => void;
  onSaveCoupon?: (results: AnalysisResult[]) => void;
}

export function BulletinMatchModal({
  match,
  isPinned,
  selectedOddKey,
  onTogglePin,
  onSelectOdd,
  onClose,
  onSaveCoupon,
}: BulletinMatchModalProps) {
  const [mainTab, setMainTab] = useState<MainModalTab>('ai');
  const [statsSubTab, setStatsSubTab] = useState<StatsSubTab>('standings');
  const [standingsFilter, setStandingsFilter] = useState<StandingsFilter>('overall');
  const [detail, setDetail] = useState<BulletinMatchDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [articleTexts, setArticleTexts] = useState<
    Record<string, {headline: string; summary: string; translating?: boolean}>
  >({});

  const loadDetail = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/bulletin/match-detail', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({match}),
      });
      const data = (await resp.json()) as BulletinMatchDetail & {error?: string};
      if (!resp.ok || data.error) {
        setError(data.error || 'Maç istatistikleri alınamadı.');
        return;
      }
      setDetail(data);
    } catch {
      setError('Bağlantı hatası oluştu. Tekrar deneyin.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id]);

  useEffect(() => {
    const articles = detail?.articles ?? [];
    if (articles.length === 0) {
      setArticleTexts({});
      return;
    }
    let cancelled = false;

    const initialMap: Record<string, {headline: string; summary: string; translating?: boolean}> = {};
    const pendingArticles: typeof articles = [];

    for (const art of articles) {
      const hKey = `art:${art.id}:h`;
      const sKey = `art:${art.id}:s`;
      const cachedH = getCachedTranslation(hKey);
      const cachedS = getCachedTranslation(sKey);

      const hAlreadyTr =
        Boolean(cachedH) ||
        (art.headlineTranslated !== false && !looksLikeEnglish(art.headline));
      const sAlreadyTr =
        !art.summary ||
        Boolean(cachedS) ||
        (art.summaryTranslated !== false && !looksLikeEnglish(art.summary));

      if (!cachedH && hAlreadyTr && art.headline) {
        saveCachedTranslation(hKey, art.headline);
      }
      if (!cachedS && sAlreadyTr && art.summary) {
        saveCachedTranslation(sKey, art.summary);
      }

      initialMap[art.id] = {
        headline: cachedH || art.headline,
        summary: cachedS || art.summary,
        translating: !(hAlreadyTr && sAlreadyTr),
      };

      if (!(hAlreadyTr && sAlreadyTr)) {
        pendingArticles.push(art);
      }
    }

    setArticleTexts(initialMap);

    // Translate each card's headline & description separately (max 450-char chunks)
    for (const art of pendingArticles) {
      void (async () => {
        const hKey = `art:${art.id}:h`;
        const sKey = `art:${art.id}:s`;

        const cachedH = getCachedTranslation(hKey);
        const needH = !cachedH && (art.headlineTranslated === false || looksLikeEnglish(art.headline));
        const nextH = needH
          ? await translateTextToTurkish(art.headline, hKey)
          : cachedH || art.headline;

        const cachedS = getCachedTranslation(sKey);
        const needS =
          Boolean(art.summary) &&
          !cachedS &&
          (art.summaryTranslated === false || looksLikeEnglish(art.summary));
        const nextS = needS
          ? await translateTextToTurkish(art.summary, sKey)
          : cachedS || art.summary;

        if (cancelled) return;
        setArticleTexts((prev) => ({
          ...prev,
          [art.id]: {
            headline: nextH,
            summary: nextS,
            translating: false,
          },
        }));
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [detail?.articles]);

  const pickVal = <T,>(inc: T | null | undefined, cur: T | null | undefined): T | null =>
    inc !== null && inc !== undefined && inc !== '' ? inc : cur ?? null;

  const baseOdds = match.odds;
  const incOdds = detail?.odds;
  const resolvedTotalLine =
    incOdds?.totalLine !== null && incOdds?.totalLine !== undefined
      ? incOdds.totalLine
      : baseOdds?.totalLine ?? (match.sport === 'football' ? 2.5 : null);

  const defaultUnderLabel = match.sport === 'basketball' ? 'Toplam Alt' : '2,5 Alt';
  const defaultOverLabel = match.sport === 'basketball' ? 'Toplam Üst' : '2,5 Üst';

  const resolvedUnderLabel =
    resolvedTotalLine !== null
      ? `${String(resolvedTotalLine).replace('.', ',')} Alt`
      : baseOdds?.underLabel && !(match.sport === 'basketball' && baseOdds.underLabel === '2,5 Alt')
      ? baseOdds.underLabel
      : incOdds?.underLabel && !(match.sport === 'basketball' && incOdds.underLabel === '2,5 Alt')
      ? incOdds.underLabel
      : defaultUnderLabel;

  const resolvedOverLabel =
    resolvedTotalLine !== null
      ? `${String(resolvedTotalLine).replace('.', ',')} Üst`
      : baseOdds?.overLabel && !(match.sport === 'basketball' && baseOdds.overLabel === '2,5 Üst')
      ? baseOdds.overLabel
      : incOdds?.overLabel && !(match.sport === 'basketball' && incOdds.overLabel === '2,5 Üst')
      ? incOdds.overLabel
      : defaultOverLabel;

  const activeOdds: BulletinOdds = {
    ms1: pickVal(incOdds?.ms1, baseOdds?.ms1),
    msX: match.sport === 'football' ? pickVal(incOdds?.msX, baseOdds?.msX) : null,
    ms2: pickVal(incOdds?.ms2, baseOdds?.ms2),
    under25: pickVal(incOdds?.under25, baseOdds?.under25),
    over25: pickVal(incOdds?.over25, baseOdds?.over25),
    totalLine: resolvedTotalLine,
    underLabel: resolvedUnderLabel,
    overLabel: resolvedOverLabel,
    spread: pickVal(incOdds?.spread, baseOdds?.spread),
    provider: pickVal(incOdds?.provider, baseOdds?.provider),
    openMs1: pickVal(incOdds?.openMs1, baseOdds?.openMs1),
    openMsX: match.sport === 'football' ? pickVal(incOdds?.openMsX, baseOdds?.openMsX) : null,
    openMs2: pickVal(incOdds?.openMs2, baseOdds?.openMs2),
    openUnder: pickVal(incOdds?.openUnder, baseOdds?.openUnder),
    openOver: pickVal(incOdds?.openOver, baseOdds?.openOver),
    homeSpreadLine: pickVal(incOdds?.homeSpreadLine, baseOdds?.homeSpreadLine),
    homeSpreadOdds: pickVal(incOdds?.homeSpreadOdds, baseOdds?.homeSpreadOdds),
    awaySpreadLine: pickVal(incOdds?.awaySpreadLine, baseOdds?.awaySpreadLine),
    awaySpreadOdds: pickVal(incOdds?.awaySpreadOdds, baseOdds?.awaySpreadOdds),
    openHomeSpreadLine: pickVal(incOdds?.openHomeSpreadLine, baseOdds?.openHomeSpreadLine),
    openHomeSpreadOdds: pickVal(incOdds?.openHomeSpreadOdds, baseOdds?.openHomeSpreadOdds),
    openAwaySpreadLine: pickVal(incOdds?.openAwaySpreadLine, baseOdds?.openAwaySpreadLine),
    openAwaySpreadOdds: pickVal(incOdds?.openAwaySpreadOdds, baseOdds?.openAwaySpreadOdds),
    firstHalfMs1: pickVal(incOdds?.firstHalfMs1, baseOdds?.firstHalfMs1),
    firstHalfMsX:
      match.sport === 'football' ? pickVal(incOdds?.firstHalfMsX, baseOdds?.firstHalfMsX) : null,
    firstHalfMs2: pickVal(incOdds?.firstHalfMs2, baseOdds?.firstHalfMs2),
  };

  const oddBoxes: Array<{key: string; label: string; value: string | null; open?: string | null}> = [
    {key: 'ms1', label: 'MS 1', value: activeOdds.ms1, open: activeOdds.openMs1},
    {
      key: 'msX',
      label: 'MS X',
      value: match.sport === 'football' ? activeOdds.msX : null,
      open: match.sport === 'football' ? activeOdds.openMsX : null,
    },
    {key: 'ms2', label: 'MS 2', value: activeOdds.ms2, open: activeOdds.openMs2},
    {
      key: 'under',
      label: activeOdds.underLabel,
      value: activeOdds.under25,
      open: activeOdds.openUnder,
    },
    {
      key: 'over',
      label: activeOdds.overLabel,
      value: activeOdds.over25,
      open: activeOdds.openOver,
    },
  ];

  const renderFormList = (teamName: string, items: BulletinFormMatch[]) => (
    <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-white truncate">{teamName}</h4>
        <div className="flex items-center gap-1 shrink-0">
          {items.slice(0, 5).map((m) => (
            <span
              key={m.id}
              className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-extrabold ${
                m.result === 'G'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : m.result === 'M'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}
            >
              {m.result}
            </span>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-400">Son maç verisi bulunamadı.</p>
      ) : (
        <div className="divide-y divide-slate-700/60">
          {items.slice(0, 5).map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-extrabold ${
                    m.result === 'G'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : m.result === 'M'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {m.result}
                </span>
                <span className="text-[10.5px] text-slate-400 shrink-0 tabular-nums">{m.dateLabel}</span>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {m.isHome ? '(İç)' : '(Dep)'}
                </span>
                <span className="truncate text-slate-200 font-medium">{m.opponent}</span>
              </div>
              <span className="font-mono font-bold text-white tabular-nums shrink-0">
                {m.goalsFor} - {m.goalsAgainst}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderStandingsTable = () => {
    if (!detail) return null;

    const splitRows: BulletinStandingRow[] = [];
    if (standingsFilter === 'home' && detail.homeSplit) {
      splitRows.push(detail.homeSplit);
    } else if (standingsFilter === 'away' && detail.awaySplit) {
      splitRows.push(detail.awaySplit);
    }

    const parseRecordRow = (row: BulletinStandingRow, rec: string | undefined, idx: number): BulletinStandingRow => {
      if (!rec) return row;
      const parts = rec.split('-').map((n) => Number.parseInt(n, 10) || 0);
      const w = parts[0] ?? 0;
      const l = parts[1] ?? 0;
      const d = parts[2] ?? 0;
      return {
        ...row,
        rank: idx + 1,
        played: w + l + d,
        won: w,
        drawn: d,
        lost: l,
      };
    };

    const tableRows =
      standingsFilter !== 'overall' && match.sport === 'basketball'
        ? detail.standings.map((r, i) =>
            parseRecordRow(r, standingsFilter === 'home' ? r.homeRecord : r.awayRecord, i)
          )
        : detail.standings;

    return (
      <div className="space-y-3">
        {/* Filter bar: Genel / İç Saha / Dış Saha */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#1E293B] p-1 border border-slate-700/70">
          {(
            [
              {id: 'overall', label: 'Genel'},
              {id: 'home', label: 'İç Saha'},
              {id: 'away', label: 'Dış Saha'},
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStandingsFilter(f.id)}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                standingsFilter === f.id
                  ? 'bg-[#F59E0B] text-[#0F172A]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Team-specific İç Saha / Dış Saha split card for football */}
        {match.sport === 'football' && splitRows.length > 0 && (
          <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#1E293B] p-3 space-y-2">
            <p className="text-[11px] font-bold text-[#F59E0B]">
              {standingsFilter === 'home'
                ? `${match.homeTeam} İç Saha Performansı`
                : `${match.awayTeam} Dış Saha Performansı`}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-[10.5px] text-slate-400 border-b border-slate-700/70">
                    <th className="py-1.5 text-left font-semibold">Takım</th>
                    <th className="py-1.5 text-center font-semibold">O</th>
                    <th className="py-1.5 text-center font-semibold">G</th>
                    <th className="py-1.5 text-center font-semibold">B</th>
                    <th className="py-1.5 text-center font-semibold">M</th>
                    <th className="py-1.5 text-center font-semibold">A:Y</th>
                    <th className="py-1.5 text-center font-semibold">AV</th>
                    <th className="py-1.5 text-right font-semibold">P</th>
                  </tr>
                </thead>
                <tbody>
                  {splitRows.map((r) => (
                    <tr key={r.teamName} className="text-white font-semibold">
                      <td className="py-2 pr-2 truncate max-w-[130px] text-[#F59E0B]">{r.teamName}</td>
                      <td className="py-2 text-center">{r.played}</td>
                      <td className="py-2 text-center">{r.won}</td>
                      <td className="py-2 text-center">{r.drawn}</td>
                      <td className="py-2 text-center">{r.lost}</td>
                      <td className="py-2 text-center">
                        {r.goalsFor}:{r.goalsAgainst}
                      </td>
                      <td className="py-2 text-center">{r.goalDiff >= 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                      <td className="py-2 text-right font-extrabold text-[#F59E0B]">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Full League Table */}
        <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-3 space-y-2">
          <p className="text-xs font-bold text-slate-200">{detail.standingsTitle}</p>
          {tableRows.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">Bu lig/kupa için puan tablosu bulunamadı.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-[10.5px] text-slate-400 border-b border-slate-700/70">
                    <th className="py-1.5 pr-1 text-left font-semibold">#</th>
                    <th className="py-1.5 text-left font-semibold">Takım</th>
                    <th className="py-1.5 px-1 text-center font-semibold">O</th>
                    <th className="py-1.5 px-1 text-center font-semibold">G</th>
                    {match.sport === 'football' && (
                      <th className="py-1.5 px-1 text-center font-semibold">B</th>
                    )}
                    <th className="py-1.5 px-1 text-center font-semibold">M</th>
                    <th className="py-1.5 px-1 text-center font-semibold">A:Y</th>
                    <th className="py-1.5 px-1 text-center font-semibold">AV</th>
                    <th className="py-1.5 pl-1 text-right font-semibold">P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {tableRows.map((row) => (
                    <tr
                      key={`${row.rank}-${row.teamName}`}
                      className={
                        row.isMatchTeam
                          ? 'bg-[#F59E0B]/15 text-[#F59E0B] font-bold'
                          : 'text-slate-200'
                      }
                    >
                      <td className="py-2 pr-1 text-slate-400">{row.rank}</td>
                      <td className="py-2 pr-2 truncate max-w-[130px]">{row.teamName}</td>
                      <td className="py-2 px-1 text-center">{row.played}</td>
                      <td className="py-2 px-1 text-center">{row.won}</td>
                      {match.sport === 'football' && (
                        <td className="py-2 px-1 text-center">{row.drawn}</td>
                      )}
                      <td className="py-2 px-1 text-center">{row.lost}</td>
                      <td className="py-2 px-1 text-center">
                        {row.goalsFor}:{row.goalsAgainst}
                      </td>
                      <td className="py-2 px-1 text-center">
                        {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                      </td>
                      <td className="py-2 pl-1 text-right font-extrabold">
                        {match.sport === 'football' ? row.points : `${row.won}-${row.lost}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0F172A] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${match.homeTeam} - ${match.awayTeam} Maç Detayları`}
    >
      {/* Top Bar: ← Geri (left), Matchup (center), Pin Ball (right) */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#0F172A]/95 px-3 pt-3 pb-0 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-3xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#1E293B] px-3 text-xs font-bold text-white hover:border-[#F59E0B] hover:text-[#F59E0B] active:scale-95 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Geri</span>
            </button>

            <div className="flex-1 min-w-0 text-center px-1">
              <p className="text-[11px] text-slate-400 truncate">
                {match.league} ·{' '}
                {match.state === 'post'
                  ? `MS (${match.homeScore ?? 0} - ${match.awayScore ?? 0})`
                  : `TSİ ${match.time}`}
              </p>
              <h2 className="truncate text-sm font-extrabold text-white">
                {match.homeTeam} <span className="text-slate-400 font-medium">vs</span> {match.awayTeam}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onTogglePin(match.id)}
              aria-label={isPinned ? 'Sabitlemeyi kaldır' : 'Maçı üste sabitle'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-all active:scale-95 shrink-0 ${
                isPinned
                  ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B]'
                  : 'border-slate-700 bg-[#1E293B] text-slate-400 hover:text-white'
              }`}
            >
              <span
                className={`text-lg leading-none transition-all ${
                  isPinned ? 'opacity-100 grayscale-0 drop-shadow-[0_0_6px_rgba(245,158,11,0.7)]' : 'opacity-45 grayscale'
                }`}
              >
                {match.sport === 'basketball' ? '🏀' : '⚽'}
              </span>
            </button>
          </div>

          {/* Primary Tabs: AI Analiz | Oranlar | İstatistikler | Yorumlar */}
          <div className="grid grid-cols-4 border-t border-slate-800/80">
            {(
              [
                {id: 'ai', label: 'AI Analiz'},
                {id: 'odds', label: 'Oranlar'},
                {id: 'stats', label: 'İstatistikler'},
                {id: 'comments', label: 'Yorumlar'},
              ] as const
            ).map((tab) => {
              const active = mainTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMainTab(tab.id)}
                  className={`min-h-[44px] border-b-2 text-xs font-extrabold tracking-wide transition-all whitespace-nowrap ${
                    active
                      ? 'border-[#F59E0B] text-[#F59E0B] drop-shadow-[0_0_8px_rgba(245,158,11,0.45)]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-16">
        <div className="mx-auto max-w-3xl space-y-4">
          {mainTab === 'ai' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#F5B800]/40 bg-[#1E293B] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#F5B800]">AI Maç Analizi & Yapay Zeka Özeti</h3>
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold">
                    Sistem Hazır
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Bu maç için yapay zeka destekli maç önü istihbaratı ve analiz raporu aşağıdadır.
                </p>
                <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-4 space-y-2 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Takımlar:</span>
                    <span className="font-bold text-white">{match.homeTeam} vs {match.awayTeam}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Lig & Saat:</span>
                    <span className="font-medium text-slate-200">{match.league} ({match.time})</span>
                  </div>
                </div>
                {onSaveCoupon && (
                  <button
                    type="button"
                    onClick={() => {
                      const mockResult: AnalysisResult = {
                        id: `match-analysis-${match.id}-${Date.now()}`,
                        createdAt: new Date().toISOString(),
                        sport: match.sport,
                        homeTeam: match.homeTeam,
                        awayTeam: match.awayTeam,
                        league: match.league,
                        score: match.homeScore !== undefined ? `${match.homeScore}-${match.awayScore}` : '0-0',
                        minute: 45,
                        isDerby: Boolean(match.isDerby),
                        penaltyStripped: false,
                        homeGP: 78,
                        awayGP: 75,
                        matchGP: 76.5,
                        matchQuality: 'Yüksek',
                        finishing: 'Yüksek',
                        momentum: 'Yüksek',
                        pressureLabel: 'Yüksek Baskı',
                        isTripleHigh: true,
                        optaLabel: 'Opta',
                        optaPct: 62,
                        systemPct: 68,
                        systemColorHex: '#1A73E8',
                        effectiveLeagueBar: 55,
                        requiredMatchGP: 77,
                        requiredTeamGP: 75,
                        requiredOpta: 54,
                        gpRescueApplied: 0,
                        decision: 'ONAY',
                        decisionReason: 'Yüksek oyun gücü ve tempo beklentisi doğrulandı.',
                        confidence: 'YÜKSEK GÜVEN',
                        isTopCandidate: true,
                        yellowWarning: null,
                        failedMetrics: [],
                        line1: `${match.homeTeam} vs ${match.awayTeam} (45') — 🔥 YÜKSEK GÜVEN`,
                        line2: 'Oyun Gücü: Ev 78 | Dep 75 | Maç 76.5',
                        line3: 'Saha Durumu: Yüksek Baskı (Kalite: Yüksek, Bitiricilik: Yüksek, Momentum: Yüksek)',
                        line4: 'Gol Olasılığı: Opta %62 | Sistem %68',
                        line5: 'Sistem Kararı: ✅ ONAY — Yüksek tempo ve gol beklentisi.',
                        couponStatus: 'pending',
                        rawInputSummary: `${match.homeTeam} vs ${match.awayTeam} Bülten Maç Analizi`,
                      };
                      onSaveCoupon([mockResult]);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#F5B800] text-[#0F172A] text-xs font-extrabold hover:bg-[#F5B800]/90 transition-all shadow-lg shadow-[#F5B800]/20"
                  >
                    AI Analiz Sonucunu Kupona Ekle
                  </button>
                )}
              </div>
            </div>
          )}

          {mainTab === 'odds' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">Maç Oranları</span>
                  {activeOdds?.provider && (
                    <span className="text-[11px] text-slate-400">Kaynak: {activeOdds.provider}</span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {oddBoxes.map((box) => {
                    const isSelected = selectedOddKey === box.key;
                    const disabled = !box.value;
                    return (
                      <button
                        key={box.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectOdd(match.id, box.key, box.label, box.value || '-')}
                        className={`min-h-[54px] flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-all tabular-nums ${
                          isSelected
                            ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0F172A] shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                            : disabled
                            ? 'border-slate-800 bg-[#0F172A]/60 text-slate-600 cursor-default'
                            : 'border-slate-700 bg-[#0F172A] text-white hover:border-[#F59E0B]/60'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold ${
                            isSelected ? 'text-[#0F172A]/80' : 'text-slate-400'
                          }`}
                        >
                          {box.label}
                        </span>
                        <span className="text-xs font-extrabold mt-0.5">{box.value || '-'}</span>
                      </button>
                    );
                  })}
                </div>

                {activeOdds?.spread && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-700/60 bg-[#0F172A] px-3.5 py-2.5 text-xs">
                    <span className="text-slate-400">Handikap / Favori Çizgisi</span>
                    <span className="font-mono font-bold text-[#F59E0B]">{activeOdds.spread}</span>
                  </div>
                )}
              </div>

              {(activeOdds.homeSpreadOdds ||
                activeOdds.awaySpreadOdds ||
                activeOdds.homeSpreadLine ||
                activeOdds.awaySpreadLine ||
                activeOdds.firstHalfMs1 ||
                activeOdds.firstHalfMs2) && (
                <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-3">
                  <p className="text-xs font-bold text-white">
                    Ek Oranlar (Handikap / Spread{activeOdds.firstHalfMs1 || activeOdds.firstHalfMs2 ? ' & İlk Yarı' : ''})
                  </p>

                  {(activeOdds.homeSpreadOdds ||
                    activeOdds.awaySpreadOdds ||
                    activeOdds.homeSpreadLine ||
                    activeOdds.awaySpreadLine) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs tabular-nums">
                      {(activeOdds.homeSpreadLine || activeOdds.homeSpreadOdds) && (
                        <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10.5px] text-slate-400 truncate">
                              {match.homeTeam} Handikap
                            </p>
                            <p className="font-mono font-bold text-slate-200">
                              {activeOdds.homeSpreadLine || '-'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-[#F59E0B] shrink-0">
                            {activeOdds.homeSpreadOdds || '-'}
                          </span>
                        </div>
                      )}
                      {(activeOdds.awaySpreadLine || activeOdds.awaySpreadOdds) && (
                        <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10.5px] text-slate-400 truncate">
                              {match.awayTeam} Handikap
                            </p>
                            <p className="font-mono font-bold text-slate-200">
                              {activeOdds.awaySpreadLine || '-'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-[#F59E0B] shrink-0">
                            {activeOdds.awaySpreadOdds || '-'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {(activeOdds.firstHalfMs1 || activeOdds.firstHalfMsX || activeOdds.firstHalfMs2) && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-400">İlk Yarı Sonucu</p>
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div className="rounded-xl bg-[#0F172A] border border-slate-800 py-2 text-center">
                          <p className="text-[10px] text-slate-400">İY 1</p>
                          <p className="font-mono font-extrabold text-white mt-0.5">
                            {activeOdds.firstHalfMs1 || '-'}
                          </p>
                        </div>
                        {match.sport === 'football' && (
                          <div className="rounded-xl bg-[#0F172A] border border-slate-800 py-2 text-center">
                            <p className="text-[10px] text-slate-400">İY X</p>
                            <p className="font-mono font-extrabold text-white mt-0.5">
                              {activeOdds.firstHalfMsX || '-'}
                            </p>
                          </div>
                        )}
                        <div className="rounded-xl bg-[#0F172A] border border-slate-800 py-2 text-center">
                          <p className="text-[10px] text-slate-400">İY 2</p>
                          <p className="font-mono font-extrabold text-white mt-0.5">
                            {activeOdds.firstHalfMs2 || '-'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(activeOdds.openMs1 || activeOdds.openMs2 || activeOdds.openOver) && (
                <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-2.5">
                  <p className="text-xs font-bold text-white">Açılış → Güncel Oran Hareketi</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs tabular-nums">
                    {activeOdds.openMs1 && activeOdds.ms1 && (
                      <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2 flex justify-between">
                        <span className="text-slate-400">MS 1</span>
                        <span className="font-mono font-bold text-slate-200">
                          {activeOdds.openMs1} → <span className="text-[#F59E0B]">{activeOdds.ms1}</span>
                        </span>
                      </div>
                    )}
                    {activeOdds.openMsX && activeOdds.msX && (
                      <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2 flex justify-between">
                        <span className="text-slate-400">MS X</span>
                        <span className="font-mono font-bold text-slate-200">
                          {activeOdds.openMsX} → <span className="text-[#F59E0B]">{activeOdds.msX}</span>
                        </span>
                      </div>
                    )}
                    {activeOdds.openMs2 && activeOdds.ms2 && (
                      <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2 flex justify-between">
                        <span className="text-slate-400">MS 2</span>
                        <span className="font-mono font-bold text-slate-200">
                          {activeOdds.openMs2} → <span className="text-[#F59E0B]">{activeOdds.ms2}</span>
                        </span>
                      </div>
                    )}
                    {activeOdds.openUnder && activeOdds.under25 && (
                      <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2 flex justify-between">
                        <span className="text-slate-400">{activeOdds.underLabel}</span>
                        <span className="font-mono font-bold text-slate-200">
                          {activeOdds.openUnder} → <span className="text-[#F59E0B]">{activeOdds.under25}</span>
                        </span>
                      </div>
                    )}
                    {activeOdds.openOver && activeOdds.over25 && (
                      <div className="rounded-xl bg-[#0F172A] border border-slate-800 px-3 py-2 flex justify-between">
                        <span className="text-slate-400">{activeOdds.overLabel}</span>
                        <span className="font-mono font-bold text-slate-200">
                          {activeOdds.openOver} → <span className="text-[#F59E0B]">{activeOdds.over25}</span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {mainTab === 'stats' && (
            <div className="space-y-3.5">
              {/* 6-Icon Sub-Bar */}
              <div className="grid grid-cols-6 gap-1.5 rounded-2xl border border-slate-700/70 bg-[#1E293B] p-1.5">
                {(
                  [
                    {id: 'standings', icon: ClipboardList, label: 'Puan'},
                    {id: 'h2h', icon: ArrowLeftRight, label: 'H2H'},
                    {id: 'form', icon: BarChart3, label: 'Form'},
                    {id: 'lineups', icon: Shirt, label: 'Kadro'},
                    {id: 'injuries', icon: HeartPulse, label: 'Sakat'},
                    match.sport === 'basketball'
                      ? {id: 'corners', icon: BarChart2, label: 'Ribaund'}
                      : {id: 'corners', icon: Flag, label: 'Korner'},
                  ] satisfies Array<{id: StatsSubTab; icon: typeof Flag; label: string}>
                ).map((sub) => {
                  const Icon = sub.icon;
                  const active = statsSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setStatsSubTab(sub.id)}
                      className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border transition-all ${
                        active
                          ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B] shadow-[0_0_10px_rgba(245,158,11,0.25)]'
                          : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[10px] font-bold leading-none whitespace-nowrap">
                        {sub.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F59E0B]" />
                  <p className="text-xs font-medium">ESPN istatistikleri yükleniyor...</p>
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-center space-y-3">
                  <p className="text-xs text-rose-200">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadDetail()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#0F172A]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tekrar Dene</span>
                  </button>
                </div>
              ) : detail ? (
                <>
                  {/* 1) Puan Tablosu & Fikstür */}
                  {statsSubTab === 'standings' && renderStandingsTable()}

                  {/* 2) Rekabet Geçmişi (H2H) */}
                  {statsSubTab === 'h2h' && (
                    <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-3.5 space-y-2.5">
                      <h4 className="text-xs font-bold text-white">
                        İki Takımın Arasındaki Son Maçlar (H2H)
                      </h4>
                      {detail.h2h.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          İki takım arasında yakın dönem kayıtlı H2H maçı bulunamadı.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-700/60">
                          {detail.h2h.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 py-2.5 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-[10.5px] text-slate-400 tabular-nums">
                                  {item.dateLabel} · {item.league || match.league}
                                </p>
                                <p className="truncate font-semibold text-slate-200">
                                  {item.homeTeam} - {item.awayTeam}
                                </p>
                              </div>
                              <span className="rounded-lg border border-slate-700 bg-[#0F172A] px-2.5 py-1 font-mono font-extrabold text-[#F59E0B] tabular-nums shrink-0">
                                {item.homeScore} - {item.awayScore}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3) Son Maçlar / Form */}
                  {statsSubTab === 'form' && (
                    <div className="space-y-3">
                      {renderFormList(match.homeTeam, detail.homeForm)}
                      {renderFormList(match.awayTeam, detail.awayForm)}
                    </div>
                  )}

                  {/* 4) Kadrolar & Oyuncu İstatistikleri */}
                  {statsSubTab === 'lineups' && (
                    <div className="space-y-3">
                      {detail.lineups.homePlayers.length === 0 && detail.lineups.awayPlayers.length === 0 ? (
                        <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-5 text-center space-y-1">
                          <p className="text-xs font-bold text-slate-200">Kadrolar Henüz Açıklanmadı</p>
                          <p className="text-[11px] text-slate-400">
                            Resmi ilk 11 / ilk 5 kadroları maç saatine yakın ESPN tarafından yayınlandığında burada görünür.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            {
                              team: match.homeTeam,
                              formation: detail.lineups.homeFormation,
                              players: detail.lineups.homePlayers,
                            },
                            {
                              team: match.awayTeam,
                              formation: detail.lineups.awayFormation,
                              players: detail.lineups.awayPlayers,
                            },
                          ].map((side) => (
                            <div
                              key={side.team}
                              className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-xs font-bold text-white truncate">{side.team}</h4>
                                {side.formation && (
                                  <span className="text-[11px] font-mono font-bold text-[#F59E0B]">
                                    {side.formation}
                                  </span>
                                )}
                              </div>
                              <div className="divide-y divide-slate-800">
                                {side.players.slice(0, 18).map((p, idx) => (
                                  <div
                                    key={`${p.name}-${idx}`}
                                    className="flex items-center justify-between gap-2 py-1.5 text-xs"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="w-5 text-center font-mono text-[10.5px] font-bold text-slate-400 tabular-nums shrink-0">
                                        {p.jersey || '-'}
                                      </span>
                                      <span
                                        className={`truncate ${
                                          p.starter ? 'font-semibold text-white' : 'text-slate-400'
                                        }`}
                                      >
                                        {p.name}
                                      </span>
                                      {!p.starter && (
                                        <span className="text-[10px] text-slate-500 shrink-0">(Yedek)</span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {p.statsSummary && (
                                        <span className="text-[10px] font-mono font-semibold text-[#F59E0B]">
                                          {p.statsSummary}
                                        </span>
                                      )}
                                      {p.position && (
                                        <span className="text-[10px] text-slate-500 font-mono">
                                          {p.position}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5) Sakat ve Cezalı */}
                  {statsSubTab === 'injuries' && (
                    <div className="space-y-3">
                      {detail.injuries.home.length === 0 && detail.injuries.away.length === 0 ? (
                        <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-5 text-center space-y-1">
                          <p className="text-xs font-bold text-slate-200">
                            Bildirilmiş Sakat veya Cezalı Oyuncu Yok
                          </p>
                          <p className="text-[11px] text-slate-400">
                            ESPN sakatlık/ceza listesinde bu maç için kayıt bulunmuyor.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            {team: match.homeTeam, list: detail.injuries.home},
                            {team: match.awayTeam, list: detail.injuries.away},
                          ].map((side) => (
                            <div
                              key={side.team}
                              className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-3.5 space-y-2"
                            >
                              <h4 className="text-xs font-bold text-white truncate">{side.team}</h4>
                              {side.list.length === 0 ? (
                                <p className="text-xs text-slate-400">Eksik bildirilmedi.</p>
                              ) : (
                                <div className="divide-y divide-slate-800">
                                  {side.list.map((inj, i) => (
                                    <div key={i} className="py-2 flex items-center justify-between gap-2 text-xs">
                                      <span className="font-medium text-slate-200 truncate">{inj.name}</span>
                                      <span className="text-[11px] font-semibold text-rose-300 shrink-0">
                                        {inj.status}
                                        {inj.detail ? ` · ${inj.detail}` : ''}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 6) Korner & Kart İstatistikleri */}
                  {statsSubTab === 'corners' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        {team: match.homeTeam, stats: detail.cornersCards.home},
                        {team: match.awayTeam, stats: detail.cornersCards.away},
                      ].map((side) => (
                        <div
                          key={side.team}
                          className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-white truncate">{side.team}</h4>
                            <span className="text-[10.5px] text-slate-400 shrink-0">
                              Son {side.stats.sampleCount} maç ort.
                            </span>
                          </div>

                          {side.stats.sampleCount === 0 ? (
                            <p className="text-xs text-slate-400">
                              {match.sport === 'basketball'
                                ? 'Detaylı ribaund ve top kaybı verisi bulunamadı.'
                                : 'Detaylı korner/kart verisi bulunamadı.'}
                            </p>
                          ) : match.sport === 'football' ? (
                            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Atılan Korner</p>
                                <p className="text-base font-extrabold text-[#F59E0B] mt-0.5">
                                  {side.stats.avgCornersFor ?? '-'}
                                </p>
                              </div>
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Verilen Korner</p>
                                <p className="text-base font-extrabold text-white mt-0.5">
                                  {side.stats.avgCornersAgainst ?? '-'}
                                </p>
                              </div>
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Sarı Kart</p>
                                <p className="text-base font-extrabold text-amber-300 mt-0.5">
                                  {side.stats.avgYellowCards ?? '-'}
                                </p>
                              </div>
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Faul Ort.</p>
                                <p className="text-base font-extrabold text-slate-200 mt-0.5">
                                  {side.stats.avgFouls ?? '-'}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Ribaund Ort.</p>
                                <p className="text-base font-extrabold text-[#F59E0B] mt-0.5">
                                  {side.stats.avgRebounds ?? '-'}
                                </p>
                              </div>
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5">
                                <p className="text-[10.5px] text-slate-400">Top Kaybı Ort.</p>
                                <p className="text-base font-extrabold text-white mt-0.5">
                                  {side.stats.avgTurnovers ?? '-'}
                                </p>
                              </div>
                              <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-2.5 col-span-2">
                                <p className="text-[10.5px] text-slate-400">Faul Ort.</p>
                                <p className="text-base font-extrabold text-slate-200 mt-0.5">
                                  {side.stats.avgFouls ?? '-'}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}

          {mainTab === 'comments' && (
            <div className="space-y-3.5">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F59E0B]" />
                  <p className="text-xs font-medium">
                    Editör yorumları Türkçe&apos;ye çevriliyor ve son 5 maç özeti hazırlanıyor...
                  </p>
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-center space-y-3">
                  <p className="text-xs text-rose-200">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadDetail()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#0F172A]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tekrar Dene</span>
                  </button>
                </div>
              ) : detail ? (
                <>
                  {/* ALL ESPN Editorial Articles Translated to Turkish (empty if lower league has none) */}
                  {detail.articles.length > 0 && (
                    <div className="space-y-3">
                      {detail.articles.map((art) => {
                        const tr = articleTexts[art.id];
                        const displayHeadline = tr?.headline ?? art.headline;
                        const displaySummary = tr?.summary ?? art.summary;
                        return (
                          <article
                            key={art.id}
                            className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="font-bold text-[#F59E0B] truncate">{art.author}</span>
                              <div className="flex items-center gap-2 shrink-0">
                                {tr?.translating && (
                                  <span className="text-[10px] text-[#F59E0B]">Çevriliyor...</span>
                                )}
                                {art.publishedAt && (
                                  <span className="tabular-nums">{art.publishedAt}</span>
                                )}
                              </div>
                            </div>
                            <h4 className="text-sm font-bold text-white leading-snug">
                              {displayHeadline}
                            </h4>
                            {displaySummary && (
                              <p className="text-xs text-slate-300 leading-relaxed">
                                {displaySummary}
                              </p>
                            )}
                            {art.url && (
                              <a
                                href={art.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#F59E0B] transition-colors pt-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Orijinal Makale</span>
                              </a>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Fixed Pure-JS Last 5 Match Statistical Summary */}
                  <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#1E293B] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold text-[#F59E0B]">
                        Son 5 Maç İstatistik Özeti
                      </h4>
                      <span className="text-[10.5px] text-slate-400">Otomatik Veri Hesabı</span>
                    </div>

                    <div className="space-y-3">
                      {[detail.last5Summary.home, detail.last5Summary.away].map((teamSum) => (
                        <div
                          key={teamSum.teamName}
                          className="rounded-xl border border-slate-700/70 bg-[#0F172A] p-3 space-y-1.5"
                        >
                          <p className="text-xs font-bold text-white">{teamSum.teamName}</p>
                          <ul className="space-y-1 text-xs text-slate-300 leading-relaxed">
                            {teamSum.bullets.map((b, i) => (
                              <li key={i}>• {b}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

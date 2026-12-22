import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2, RefreshCw, Sparkles} from 'lucide-react';
import type {AnalysisResult, LiveMatch} from '../types.ts';

type BranchFilter = 'all' | 'football' | 'basketball';
type StatusFilter = 'all' | 'live' | 'analyzed';

interface LiveViewProps {
  isActive?: boolean;
  pinnedIds: string[];
  onTogglePin: (matchId: string) => void;
  analysesByMatchId: Record<string, AnalysisResult[]>;
  onOpenMatch: (match: LiveMatch) => void;
  onMatchesSynced?: (matches: LiveMatch[]) => void;
}

const POLL_INTERVAL_MS = 15000;

export function LiveView({
  isActive = true,
  pinnedIds,
  onTogglePin,
  analysesByMatchId,
  onOpenMatch,
  onMatchesSynced,
}: LiveViewProps) {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [flashingIds, setFlashingIds] = useState<Record<string, boolean>>({});

  const prevScoresRef = useRef<Map<string, {home: number; away: number}>>(new Map());
  const flashTimersRef = useRef<Record<string, number>>({});
  const isFetchingRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);
  const onMatchesSyncedRef = useRef(onMatchesSynced);
  onMatchesSyncedRef.current = onMatchesSynced;

  const fetchLiveScores = useCallback(async (isManual = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (isManual) setIsManualRefreshing(true);

    try {
      const resp = await fetch('/api/live-scores');
      const data = (await resp.json()) as {matches?: LiveMatch[]; fetchedAt?: string; error?: string};
      if (!resp.ok || data.error) {
        if (!hasLoadedOnceRef.current) {
          setError(data.error || 'Canlı skorlar alınamadı.');
        }
        return;
      }

      const incoming = Array.isArray(data.matches) ? data.matches : [];
      hasLoadedOnceRef.current = true;
      const newlyFlashed: string[] = [];

      if (prevScoresRef.current.size > 0) {
        for (const m of incoming) {
          const prev = prevScoresRef.current.get(m.id);
          if (
            prev &&
            m.state === 'in' &&
            (m.homeScore > prev.home || m.awayScore > prev.away)
          ) {
            newlyFlashed.push(m.id);
          }
        }
      }

      const nextScoreMap = new Map<string, {home: number; away: number}>();
      for (const m of incoming) {
        nextScoreMap.set(m.id, {home: m.homeScore, away: m.awayScore});
      }
      prevScoresRef.current = nextScoreMap;

      if (newlyFlashed.length > 0) {
        setFlashingIds((prev) => {
          const updated = {...prev};
          for (const id of newlyFlashed) updated[id] = true;
          return updated;
        });

        for (const id of newlyFlashed) {
          if (flashTimersRef.current[id]) {
            window.clearTimeout(flashTimersRef.current[id]);
          }
          flashTimersRef.current[id] = window.setTimeout(() => {
            setFlashingIds((prev) => {
              const copy = {...prev};
              delete copy[id];
              return copy;
            });
            delete flashTimersRef.current[id];
          }, 4500);
        }
      }

      setMatches(incoming);
      onMatchesSyncedRef.current?.(incoming);
      setError(null);
      setLastUpdatedLabel(
        new Date().toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit', second: '2-digit'})
      );
    } catch {
      if (!hasLoadedOnceRef.current) {
        setError('Bağlantı kurulamadı. Yenile butonuna dokunun.');
      }
    } finally {
      setIsInitialLoading(false);
      setIsManualRefreshing(false);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isActive) return;

    let intervalId: number | null = null;

    const startPolling = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          void fetchLiveScores(false);
        }
      }, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchLiveScores(false);
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (document.visibilityState === 'visible') {
      void fetchLiveScores(false);
      startPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      for (const timer of Object.values(flashTimersRef.current)) {
        window.clearTimeout(timer);
      }
    };
  }, [isActive, fetchLiveScores]);

  const branchMatches = useMemo(() => {
    if (branchFilter === 'all') return matches;
    return matches.filter((m) => m.sport === branchFilter);
  }, [matches, branchFilter]);

  const statusCounts = useMemo(() => {
    const allCount = branchMatches.length;
    const liveCount = branchMatches.filter((m) => m.state === 'in').length;
    const analyzedCount = branchMatches.filter((m) => (analysesByMatchId[m.id]?.length ?? 0) > 0).length;
    return {allCount, liveCount, analyzedCount};
  }, [branchMatches, analysesByMatchId]);

  const filteredMatches = useMemo(() => {
    return branchMatches.filter((m) => {
      if (statusFilter === 'live') return m.state === 'in';
      if (statusFilter === 'analyzed') return (analysesByMatchId[m.id]?.length ?? 0) > 0;
      return true;
    });
  }, [branchMatches, statusFilter, analysesByMatchId]);

  const pinnedMatches = useMemo(() => {
    const pinnedSet = new Set(pinnedIds);
    return filteredMatches.filter((m) => pinnedSet.has(m.id));
  }, [filteredMatches, pinnedIds]);

  const leagueGroups = useMemo(() => {
    const pinnedSet = new Set(pinnedIds);
    const unpinned = filteredMatches.filter((m) => !pinnedSet.has(m.id));
    const map = new Map<string, {league: string; sport: 'football' | 'basketball'; items: LiveMatch[]}>();
    for (const m of unpinned) {
      const key = `${m.sport}::${m.league}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(m);
      } else {
        map.set(key, {league: m.league, sport: m.sport, items: [m]});
      }
    }
    return Array.from(map.values());
  }, [filteredMatches, pinnedIds]);

  const renderMatchCard = (match: LiveMatch) => {
    const isPinned = pinnedIds.includes(match.id);
    const isLive = match.state === 'in';
    const isPost = match.state === 'post';
    const isPre = match.state === 'pre';
    const isFlashing = Boolean(flashingIds[match.id]);
    const analysisCount = analysesByMatchId[match.id]?.length ?? 0;

    return (
      <div
        key={match.id}
        className={`flex items-stretch rounded-2xl border transition-all overflow-hidden ${
          isPinned
            ? 'border-[#F5B800]/50 bg-[#252A36]'
            : 'border-[#303645] bg-[#222630] hover:border-[#40485C]'
        }`}
      >
        {/* Leftmost independent ball pinning button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin(match.id);
          }}
          aria-label={isPinned ? 'Sabitlemeyi kaldır' : 'Maçı üste sabitle'}
          title={isPinned ? 'Sabitlemeyi kaldır' : 'Maçı üste sabitle'}
          className="flex w-11 shrink-0 items-center justify-center border-r border-[#2E3442]/80 bg-[#1B1F28]/60 hover:bg-[#1B1F28] active:scale-95 transition"
        >
          <span
            className={`text-lg leading-none select-none transition-all duration-200 ${
              isPinned
                ? 'opacity-100 grayscale-0 scale-110 drop-shadow-[0_0_6px_rgba(245,184,0,0.5)]'
                : 'opacity-35 grayscale hover:opacity-70'
            }`}
          >
            {match.sport === 'basketball' ? '🏀' : '⚽'}
          </span>
        </button>

        {/* Center + Right clickable area opening per-match analysis modal */}
        <button
          type="button"
          onClick={() => onOpenMatch(match)}
          className="flex-1 min-w-0 flex items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-white/[0.02] active:bg-white/[0.04] transition-colors"
        >
          {/* Teams & Clock */}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-[10.5px]">
              {isLive ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 font-bold text-emerald-300 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{match.clockDisplay}</span>
                </span>
              ) : isPost ? (
                <span className="inline-flex items-center rounded-md bg-slate-700/50 px-1.5 py-0.5 font-semibold text-slate-400 tabular-nums">
                  MS
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-[#181B22] border border-[#323846] px-1.5 py-0.5 font-semibold text-slate-300 tabular-nums">
                  {match.kickoffTime}
                </span>
              )}
              <span className="truncate text-slate-400 font-medium">{match.league}</span>
            </div>

            <div className="space-y-0.5">
              <p className="truncate text-[13px] font-semibold text-white leading-tight">
                {match.homeTeam}
              </p>
              <p className="truncate text-[13px] font-semibold text-slate-200 leading-tight">
                {match.awayTeam}
              </p>
            </div>
          </div>

          {/* Right side: Analysis badge + Score box */}
          <div className="flex items-center gap-2 shrink-0">
            {analysisCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#F5B800]/45 bg-[#F5B800]/15 px-2 py-1 text-[10px] font-bold text-[#F5B800] whitespace-nowrap">
                <Sparkles className="w-2.5 h-2.5" />
                <span>Analiz Var ({analysisCount})</span>
              </span>
            )}

            <div
              className={`min-w-[42px] rounded-xl border px-2 py-1.5 text-center font-mono text-xs font-extrabold tabular-nums transition-all duration-300 ${
                isFlashing
                  ? 'border-emerald-400 bg-emerald-500/30 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.55)] scale-105'
                  : isLive
                  ? 'border-emerald-500/35 bg-[#16221E] text-emerald-300'
                  : isPre
                  ? 'border-[#323846] bg-[#181B22] text-slate-400'
                  : 'border-[#323846] bg-[#181B22] text-slate-200'
              }`}
            >
              {isPre ? (
                <div className="text-[11px] font-semibold leading-5">-</div>
              ) : (
                <div className="flex flex-col items-center leading-tight gap-0.5">
                  <span>{match.homeScore}</span>
                  <span>{match.awayScore}</span>
                </div>
              )}
            </div>
          </div>
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#1A1D24] pb-24">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#2B303C] bg-[#1A1D24]/95 px-4 pt-3 pb-3 backdrop-blur-md pt-safe space-y-2.5">
        <div className="mx-auto max-w-2xl flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-white leading-tight">Canlı Skorlar</h1>
            <p className="text-[11px] text-slate-400">
              Top ikonuna dokunarak maçı üste sabitle · Maça dokunarak analiz et
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="whitespace-nowrap">Canlı Akış (15 sn)</span>
            </div>

            <button
              type="button"
              onClick={() => void fetchLiveScores(true)}
              disabled={isManualRefreshing}
              aria-label="Skorları yenile"
              title={lastUpdatedLabel ? `Son güncelleme: ${lastUpdatedLabel}` : 'Skorları yenile'}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#323846] bg-[#222630] text-slate-300 hover:text-[#F5B800] hover:border-[#F5B800]/50 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isManualRefreshing ? 'animate-spin text-[#F5B800]' : ''}`} />
            </button>
          </div>
        </div>

        {/* 1. Branch Filter Pills: Tümü / ⚽ Futbol / 🏀 Basketbol */}
        <div className="mx-auto max-w-2xl grid grid-cols-3 gap-2">
          {(
            [
              {id: 'all', label: 'Tümü'},
              {id: 'football', label: '⚽ Futbol'},
              {id: 'basketball', label: '🏀 Basketbol'},
            ] as const
          ).map((b) => {
            const active = branchFilter === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setBranchFilter(b.id)}
                className={`min-h-[38px] rounded-xl border text-xs font-bold transition-all ${
                  active
                    ? 'border-[#F5B800] bg-[#F5B800] text-[#1A1D24] shadow-sm'
                    : 'border-[#323846] bg-[#222630] text-slate-300 hover:border-[#444C5E]'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        {/* 2. Status Filter Tabs: Tümü (X) / Canlı (Y) / Analiz Edilenler (Z) */}
        <div className="mx-auto max-w-2xl flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              {id: 'all', label: 'Tümü', count: statusCounts.allCount},
              {id: 'live', label: 'Canlı', count: statusCounts.liveCount},
              {id: 'analyzed', label: 'Analiz Edilenler', count: statusCounts.analyzedCount},
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[34px] shrink-0 rounded-lg border px-3 text-[11.5px] font-semibold transition-colors tabular-nums ${
                  active
                    ? 'border-[#F5B800]/60 bg-[#F5B800]/15 text-[#F5B800]'
                    : 'border-[#2E3442] bg-[#181B22] text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-4 space-y-4">
        {isInitialLoading && matches.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#F5B800]" />
            <p className="text-xs font-medium">Canlı futbol ve basketbol maçları yükleniyor...</p>
          </div>
        ) : error && matches.length === 0 ? (
          <div className="rounded-2xl border border-[#DB372D]/40 bg-[#DB372D]/10 p-5 text-center space-y-3">
            <p className="text-xs text-red-200">{error}</p>
            <button
              type="button"
              onClick={() => void fetchLiveScores(true)}
              className="rounded-xl bg-[#F5B800] px-4 py-2 text-xs font-bold text-[#1A1D24]"
            >
              Tekrar Dene
            </button>
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="rounded-2xl border border-[#323846] bg-[#222630]/60 p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-200">
              {statusFilter === 'live'
                ? 'Şu anda aktif canlı maç bulunmuyor'
                : statusFilter === 'analyzed'
                ? 'Henüz bu görünümde analiz edilmiş maç yok'
                : 'Seçilen filtrede maç bulunamadı'}
            </p>
            <p className="text-xs text-slate-400">
              {statusFilter === 'analyzed'
                ? 'Bir maç kartına dokunup FotMob ekran görüntüsü yükleyerek analiz ekleyebilirsiniz.'
                : 'Farklı bir branş veya durum sekmesi seçebilirsiniz.'}
            </p>
          </div>
        ) : (
          <>
            {/* Pinned Matches Group */}
            {pinnedMatches.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#F5B800]">
                    Sabitlenen Maçlarım ({pinnedMatches.length})
                  </h2>
                </div>
                <div className="space-y-2">{pinnedMatches.map(renderMatchCard)}</div>
              </section>
            )}

            {/* League-Grouped Matches */}
            {leagueGroups.map((group) => (
              <section key={`${group.sport}-${group.league}`} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span>{group.sport === 'basketball' ? '🏀' : '⚽'}</span>
                    <span>{group.league}</span>
                    <span className="text-slate-500 font-normal">({group.items.length})</span>
                  </h2>
                </div>
                <div className="space-y-2">{group.items.map(renderMatchCard)}</div>
              </section>
            ))}
          </>
        )}
      </main>
    </div>
  );
}

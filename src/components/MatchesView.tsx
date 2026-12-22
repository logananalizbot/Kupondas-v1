import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {RefreshCw} from 'lucide-react';
import type {BulletinDayKey, BulletinMatch, LiveMatch, SportType} from '../types.ts';
import {BulletinMatchModal} from './BulletinMatchModal.tsx';

interface MatchesViewProps {
  isActive: boolean;
  pinnedIds: string[];
  onTogglePin: (matchId: string) => void;
  bulletinByDay: Partial<Record<BulletinDayKey, {matches: BulletinMatch[]; dateLabel: string}>>;
  onFetchBulletin: (dayKey: BulletinDayKey, forceRefresh?: boolean) => Promise<void>;
  isBulletinLoading: boolean;
  bulletinError: string | null;
  onSelectOddChoice: (match: BulletinMatch, oddKey: string, oddLabel: string, oddVal: string) => void;
}

type TimeTab = 'live' | 'yesterday' | 'today' | 'tomorrow';

export function MatchesView({
  isActive,
  pinnedIds,
  onTogglePin,
  bulletinByDay,
  onFetchBulletin,
  isBulletinLoading,
  bulletinError,
  onSelectOddChoice,
}: MatchesViewProps) {
  const [timeTab, setTimeTab] = useState<TimeTab>('live');
  const [branchFilter, setBranchFilter] = useState<'all' | SportType>('all');
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [isLiveLoading, setIsLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<BulletinMatch | null>(null);

  const isFetchingRef = useRef(false);

  const fetchLive = useCallback(async (isManual = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (isManual) setIsLiveLoading(true);
    try {
      const resp = await fetch('/api/live-scores');
      const data = (await resp.json()) as {matches?: LiveMatch[]; error?: string};
      if (!resp.ok || data.error) {
        if (isManual) setLiveError(data.error || 'Canlı skorlar alınamadı.');
        return;
      }
      setLiveMatches(Array.isArray(data.matches) ? data.matches : []);
      setLiveError(null);
    } catch {
      if (isManual) setLiveError('Bağlantı kurulamadı.');
    } finally {
      setIsLiveLoading(false);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isActive || timeTab !== 'live') return;
    void fetchLive(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLive(false);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isActive, timeTab, fetchLive]);

  useEffect(() => {
    if (!isActive || timeTab === 'live') return;
    const dayKey = timeTab as BulletinDayKey;
    if (!bulletinByDay[dayKey]) {
      void onFetchBulletin(dayKey, false);
    }
  }, [isActive, timeTab, bulletinByDay, onFetchBulletin]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const displayedMatches = useMemo(() => {
    if (timeTab === 'live') {
      const filtered = liveMatches.filter((m) => {
        if (branchFilter !== 'all' && m.sport !== branchFilter) return false;
        return true;
      });
      return filtered.map((lm): BulletinMatch => ({
        id: lm.id,
        sport: lm.sport,
        league: lm.league,
        time: lm.clockDisplay,
        homeTeam: lm.homeTeam,
        awayTeam: lm.awayTeam,
        homeScore: lm.homeScore,
        awayScore: lm.awayScore,
        state: lm.state,
        sportPath: lm.sportPath,
        eventId: lm.eventId,
        kickoffMs: lm.kickoffMs,
      }));
    } else {
      const dayKey = timeTab as BulletinDayKey;
      const bData = bulletinByDay[dayKey];
      const matches = bData?.matches ?? [];
      return matches.filter((m) => {
        if (branchFilter !== 'all' && m.sport !== branchFilter) return false;
        if (timeTab === 'yesterday' && m.state !== 'post') return false;
        if (timeTab === 'today' && (m.state === 'in' || m.state === 'post')) return false;
        return true;
      });
    }
  }, [timeTab, liveMatches, bulletinByDay, branchFilter]);

  const pinnedList = useMemo(
    () => displayedMatches.filter((m) => pinnedSet.has(m.id)),
    [displayedMatches, pinnedSet]
  );
  const unpinnedList = useMemo(
    () => displayedMatches.filter((m) => !pinnedSet.has(m.id)),
    [displayedMatches, pinnedSet]
  );

  const isLoading = timeTab === 'live' ? isLiveLoading : isBulletinLoading;
  const error = timeTab === 'live' ? liveError : bulletinError;

  return (
    <div className="flex-1 pb-24 px-4 pt-4 max-w-2xl mx-auto w-full">
      {/* Upper Time Tabs */}
      <div className="flex items-center gap-1.5 mb-3 bg-[#1E293B] p-1 rounded-2xl border border-slate-700/60">
        {(
          [
            {id: 'live', label: 'Canlı'},
            {id: 'today', label: 'Bugün'},
            {id: 'tomorrow', label: 'Yarın'},
            {id: 'yesterday', label: 'Dün'},
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTimeTab(t.id)}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all text-center ${
              timeTab === t.id
                ? 'bg-[#F5B800] text-[#1A1D24] shadow-md font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label} {t.id === 'live' && <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 ml-1 animate-pulse" />}
          </button>
        ))}
      </div>

      {/* Branch Filters & Refresh */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['all', 'football', 'basketball'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBranchFilter(b)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                branchFilter === b
                  ? 'bg-slate-700 text-[#F5B800] border border-[#F5B800]/40'
                  : 'bg-[#1E293B] text-slate-400 border border-slate-700 hover:bg-slate-800'
              }`}
            >
              {b === 'all' ? 'Tümü' : b === 'football' ? '⚽ Futbol' : '🏀 Basketbol'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            if (timeTab === 'live') void fetchLive(true);
            else void onFetchBulletin(timeTab as BulletinDayKey, true);
          }}
          disabled={isLoading}
          aria-label="Yenile"
          className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-300 mb-4 text-center">
          {error}
        </div>
      )}

      {isLoading && displayedMatches.length === 0 ? (
        <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
          <RefreshCw className="w-6 h-6 animate-spin text-[#F5B800]" />
          Maçlar yükleniyor...
        </div>
      ) : displayedMatches.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#1E293B]/50 p-8 text-center mt-4">
          <p className="text-xs text-slate-400">Seçilen kriterlere uygun maç bulunamadı.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pinnedList.map((match) => renderMatchCard(match, true, pinnedSet, onTogglePin, setSelectedMatch, onSelectOddChoice))}
          {unpinnedList.map((match) => renderMatchCard(match, false, pinnedSet, onTogglePin, setSelectedMatch, onSelectOddChoice))}
        </div>
      )}

      {selectedMatch && (
        <BulletinMatchModal
          match={selectedMatch}
          isPinned={pinnedSet.has(selectedMatch.id)}
          onTogglePin={onTogglePin}
          onSelectOdd={(matchId, key, label, val) => {
            onSelectOddChoice(selectedMatch, key, label, val);
          }}
          selectedOddKey={null}
          onClose={() => setSelectedMatch(null)}
        />
      )}
    </div>
  );
}

function renderMatchCard(
  match: BulletinMatch,
  isPinned: boolean,
  pinnedSet: Set<string>,
  onTogglePin: (id: string) => void,
  setSelectedMatch: (m: BulletinMatch) => void,
  onSelectOddChoice: (match: BulletinMatch, oddKey: string, oddLabel: string, oddVal: string) => void
) {
  const isBasketball = match.sport === 'basketball';
  const pinIcon = isBasketball ? '🏀' : '⚽';

  const oddBoxes = [
    {key: 'ms1', label: 'MS 1', val: match.odds?.ms1 ?? '-'},
    {key: 'msX', label: 'MS X', val: match.sport === 'football' ? (match.odds?.msX ?? '-') : null},
    {key: 'ms2', label: 'MS 2', val: match.odds?.ms2 ?? '-'},
    {key: 'under', label: match.odds?.underLabel || 'Alt', val: match.odds?.under25 ?? '-'},
    {key: 'over', label: match.odds?.overLabel || 'Üst', val: match.odds?.over25 ?? '-'},
  ].filter((b) => b.val !== null);

  return (
    <article
      key={match.id}
      onClick={() => setSelectedMatch(match)}
      className={`rounded-2xl border p-3.5 transition-colors cursor-pointer ${
        isPinned
          ? 'border-[#F5B800]/70 bg-[#1E293B]'
          : 'border-slate-700/70 bg-[#1E293B] hover:border-slate-500'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(match.id);
            }}
            aria-label="Maçı üste sabitle"
            className={`min-h-[36px] min-w-[36px] -ml-1 flex items-center justify-center rounded-xl transition-all active:scale-95 shrink-0 ${
              isPinned
                ? 'bg-[#F5B800]/15 text-[#F5B800]'
                : 'hover:bg-slate-800 text-slate-500'
            }`}
          >
            <span className={`text-base transition-transform ${isPinned ? 'scale-110' : 'opacity-70'}`}>
              {pinIcon}
            </span>
          </button>
          <span className="text-[11px] font-medium text-slate-400 truncate">{match.league}</span>
        </div>
        <span
          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg shrink-0 ${
            match.state === 'in'
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 animate-pulse'
              : 'bg-slate-800 text-slate-300'
          }`}
        >
          {match.time}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="font-semibold text-sm text-slate-100 truncate">{match.homeTeam}</div>
          <div className="font-semibold text-sm text-slate-100 truncate">{match.awayTeam}</div>
        </div>
        {(match.state === 'in' || match.state === 'post' || match.homeScore !== undefined) && (
          <div className="flex flex-col items-end justify-center font-mono font-bold text-sm bg-slate-900/80 px-3 py-1 rounded-xl text-[#F5B800] shrink-0">
            <span>{match.homeScore ?? 0}</span>
            <span>{match.awayScore ?? 0}</span>
          </div>
        )}
      </div>

      {/* Nesine style Odds Boxes */}
      <div className="grid grid-cols-5 gap-1 pt-2 border-t border-slate-700/60">
        {oddBoxes.map((box) => (
          <button
            key={box.key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectOddChoice(match, box.key, box.label, box.val ?? '-');
            }}
            className="flex flex-col items-center justify-center rounded-xl bg-[#0F172A] border border-slate-800 p-1.5 hover:border-[#F5B800] transition-colors"
          >
            <span className="text-[10px] text-slate-400">{box.label}</span>
            <span className="text-xs font-mono font-extrabold text-[#F5B800] mt-0.5">{box.val}</span>
          </button>
        ))}
      </div>
    </article>
  );
}

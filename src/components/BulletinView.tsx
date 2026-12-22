import {useEffect, useMemo, useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {BulletinMatchModal} from './BulletinMatchModal.tsx';
import type {BulletinDayKey, BulletinMatch, SportType} from '../types.ts';

interface BulletinViewProps {
  isActive?: boolean;
  dayKey: BulletinDayKey;
  onChangeDay: (day: BulletinDayKey) => void;
  matches: BulletinMatch[];
  dateLabel: string;
  isLoading: boolean;
  error: string | null;
  pinnedIds: string[];
  onTogglePin: (id: string) => void;
  onRefresh: () => void;
}

export function BulletinView({
  isActive = true,
  dayKey,
  onChangeDay,
  matches,
  dateLabel,
  isLoading,
  error,
  pinnedIds,
  onTogglePin,
  onRefresh,
}: BulletinViewProps) {
  const [branchFilter, setBranchFilter] = useState<'all' | SportType>('all');
  const [selectedOddsByMatch, setSelectedOddsByMatch] = useState<Record<string, string | null>>({});
  const [selectedMatch, setSelectedMatch] = useState<BulletinMatch | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Automatically hide matches whose kickoff time has arrived and transitioned to live
  useEffect(() => {
    if (!isActive) return;
    let timerId: number | null = null;

    const start = () => {
      if (timerId !== null) return;
      timerId = window.setInterval(() => setNowTick(Date.now()), 30000);
    };
    const stop = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowTick(Date.now());
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') {
      start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isActive]);

  const handleSelectOdd = (matchId: string, oddKey: string) => {
    setSelectedOddsByMatch((prev) => ({
      ...prev,
      [matchId]: prev[matchId] === oddKey ? null : oddKey,
    }));
  };

  const visibleMatches = useMemo(() => {
    return matches.filter((m) => {
      if (branchFilter !== 'all' && m.sport !== branchFilter) return false;
      if (dayKey === 'yesterday') {
        return m.state === 'post';
      }
      // Hide live or already-started matches in Today / Tomorrow
      if (m.state === 'in' || m.state === 'post') return false;
      if (dayKey === 'today' && m.kickoffMs && m.kickoffMs <= nowTick) return false;
      return true;
    });
  }, [matches, branchFilter, dayKey, nowTick]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const pinnedMatches = useMemo(
    () => visibleMatches.filter((m) => pinnedSet.has(m.id)),
    [visibleMatches, pinnedSet]
  );

  const unpinnedMatches = useMemo(
    () => visibleMatches.filter((m) => !pinnedSet.has(m.id)),
    [visibleMatches, pinnedSet]
  );

  const renderMatchCard = (match: BulletinMatch) => {
    const isPinned = pinnedSet.has(match.id);
    const isFinished = match.state === 'post';
    const pickedOdd = selectedOddsByMatch[match.id];

    const oddBoxes = [
      {key: 'ms1', label: 'MS 1', val: match.odds?.ms1 ?? null},
      {key: 'msX', label: 'MS X', val: match.sport === 'football' ? match.odds?.msX ?? null : null},
      {key: 'ms2', label: 'MS 2', val: match.odds?.ms2 ?? null},
      {
        key: 'under',
        label: match.odds?.underLabel || (match.sport === 'basketball' ? 'Toplam Alt' : '2,5 Alt'),
        val: match.odds?.under25 ?? null,
      },
      {
        key: 'over',
        label: match.odds?.overLabel || (match.sport === 'basketball' ? 'Toplam Üst' : '2,5 Üst'),
        val: match.odds?.over25 ?? null,
      },
    ];

    return (
      <article
        key={match.id}
        onClick={() => setSelectedMatch(match)}
        className={`rounded-2xl border p-3.5 transition-colors cursor-pointer ${
          isPinned
            ? 'border-[#F59E0B]/70 bg-[#1E293B]'
            : 'border-slate-700/70 bg-[#1E293B] hover:border-slate-500'
        }`}
      >
        {/* Top Row: Leftmost Ball Pin + League + Kickoff Time or Final Score */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(match.id);
              }}
              aria-label={isPinned ? 'Sabitlemeyi kaldır' : 'Maçı üste sabitle'}
              title={isPinned ? 'Sabitlemeyi kaldır' : 'Maçı üste sabitle'}
              className={`min-h-[36px] min-w-[36px] -ml-1 flex items-center justify-center rounded-xl transition-all active:scale-95 shrink-0 ${
                isPinned
                  ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                  : 'hover:bg-slate-800 text-slate-500'
              }`}
            >
              <span
                className={`text-base leading-none select-none transition-all ${
                  isPinned
                    ? 'opacity-100 grayscale-0 scale-110 drop-shadow-[0_0_6px_rgba(245,158,11,0.65)]'
                    : 'opacity-40 grayscale hover:opacity-75'
                }`}
              >
                {match.sport === 'basketball' ? '🏀' : '⚽'}
              </span>
            </button>

            <span className="text-xs font-semibold text-slate-300 truncate">{match.league}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
            {isFinished ? (
              <span className="font-mono font-extrabold text-[#F59E0B]">
                MS {match.homeScore ?? 0} - {match.awayScore ?? 0}
              </span>
            ) : (
              <span className="font-mono font-bold text-slate-200">{match.time}</span>
            )}
          </div>
        </div>

        {/* Team Names */}
        <h2 className="text-[15px] font-bold text-white tracking-tight leading-snug mb-3 truncate">
          {match.homeTeam} <span className="text-slate-400 font-medium">-</span> {match.awayTeam}
        </h2>

        {/* Nesine-style 5 Side-by-Side Odds Boxes */}
        <div className="grid grid-cols-5 gap-1.5" onClick={(e) => e.stopPropagation()}>
          {oddBoxes.map((box) => {
            const isSelected = pickedOdd === box.key;
            const disabled = !box.val;
            return (
              <button
                key={box.key}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectOdd(match.id, box.key)}
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl border px-1 py-1 transition-all tabular-nums ${
                  isSelected
                    ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0F172A] shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                    : disabled
                    ? 'border-slate-800 bg-[#0F172A]/60 text-slate-600 cursor-default'
                    : 'border-slate-700/80 bg-[#0F172A] text-white hover:border-[#F59E0B]/60'
                }`}
              >
                <span
                  className={`text-[9.5px] font-semibold leading-tight truncate max-w-full ${
                    isSelected ? 'text-[#0F172A]/85' : 'text-slate-400'
                  }`}
                >
                  {box.label}
                </span>
                <span className="text-[11.5px] font-extrabold leading-tight mt-0.5">
                  {box.val || '-'}
                </span>
              </button>
            );
          })}
        </div>
      </article>
    );
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0F172A] pb-28">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A]/95 px-4 pt-3.5 pb-3 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-5xl space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold text-white tracking-tight leading-tight">Bülten</h1>
              {dateLabel && (
                <p className="text-xs text-slate-400 truncate mt-0.5">{dateLabel} · TSİ</p>
              )}
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/50 bg-[#F59E0B]/10 px-3.5 text-xs font-bold text-[#F59E0B] hover:bg-[#F59E0B]/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Yenile</span>
            </button>
          </div>

          {/* 3-Day Cycle Tabs: Dün (Sonuçlar) | Bugün | Yarın */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#1E293B] p-1">
            {(
              [
                {id: 'yesterday', label: 'Dün (Sonuçlar)'},
                {id: 'today', label: 'Bugün'},
                {id: 'tomorrow', label: 'Yarın'},
              ] as const
            ).map((d) => {
              const active = dayKey === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onChangeDay(d.id)}
                  className={`min-h-[38px] rounded-lg px-2 text-xs font-bold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#F59E0B] text-[#0F172A] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>

          {/* Branch Filter Tabs: Tümü / ⚽ Futbol / 🏀 Basketbol */}
          <div className="grid grid-cols-3 gap-2">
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
                  className={`min-h-[36px] rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B]'
                      : 'border-slate-700/70 bg-[#1E293B] text-slate-300 hover:text-white'
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl px-4 pt-4 space-y-5">
        {isLoading && matches.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5" aria-busy="true">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-4 space-y-3 animate-pulse"
              >
                <div className="flex justify-between">
                  <div className="h-3.5 w-32 rounded bg-slate-700" />
                  <div className="h-3.5 w-12 rounded bg-slate-700" />
                </div>
                <div className="h-5 w-52 rounded bg-slate-700" />
                <div className="grid grid-cols-5 gap-1.5">
                  {[0, 1, 2, 3, 4].map((o) => (
                    <div key={o} className="h-11 rounded-xl bg-slate-800" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : error && matches.length === 0 ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm font-medium text-rose-200">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[42px] rounded-xl bg-[#F59E0B] px-5 text-xs font-bold text-[#0F172A]"
            >
              Tekrar Dene
            </button>
          </div>
        ) : visibleMatches.length === 0 ? (
          <div className="rounded-2xl border border-slate-700/70 bg-[#1E293B] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-200">
              {dayKey === 'yesterday'
                ? 'Dün için tamamlanmış maç kaydı bulunamadı.'
                : dayKey === 'tomorrow'
                ? 'Yarın için bu filtrede maç bulunamadı.'
                : 'Bugün başlayacak kalan maç bulunmuyor (başlayan maçlar Canlı sekmesinde).'}
            </p>
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[40px] rounded-xl bg-[#F59E0B] px-5 text-xs font-bold text-[#0F172A] mt-2"
            >
              Yenile
            </button>
          </div>
        ) : (
          <>
            {pinnedMatches.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#F59E0B] px-1">
                  Sabitlenen Maçlarım ({pinnedMatches.length})
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {pinnedMatches.map(renderMatchCard)}
                </div>
              </section>
            )}

            <section className="space-y-2.5">
              {pinnedMatches.length > 0 && (
                <h2 className="text-xs font-bold text-slate-400 px-1">
                  Tüm Maçlar ({unpinnedMatches.length})
                </h2>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {unpinnedMatches.map(renderMatchCard)}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Full-Screen Match Detail Sheet */}
      {selectedMatch && (
        <BulletinMatchModal
          match={selectedMatch}
          isPinned={pinnedSet.has(selectedMatch.id)}
          selectedOddKey={selectedOddsByMatch[selectedMatch.id]}
          onTogglePin={onTogglePin}
          onSelectOdd={handleSelectOdd}
          onClose={() => setSelectedMatch(null)}
        />
      )}
    </div>
  );
}

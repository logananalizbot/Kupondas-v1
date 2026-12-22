import {useState, useEffect, useCallback} from 'react';
import {Radar, RefreshCw, Volume2, VolumeX, Plus, CheckCircle2} from 'lucide-react';
import type {AnalysisResult, LiveMatch, SportType, AnalysisRuleSettings} from '../types.ts';
import {analyzeMatch} from '../lib/rulebook.ts';

interface RadarViewProps {
  isActive: boolean;
  ruleSettings: AnalysisRuleSettings;
  onSaveCoupon: (results: AnalysisResult[]) => void;
  onOpenMatch: (match: LiveMatch) => void;
}

export function RadarView({isActive, ruleSettings, onSaveCoupon, onOpenMatch}: RadarViewProps) {
  const [radarMatches, setRadarMatches] = useState<Array<{match: LiveMatch; analysis: AnalysisResult}>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [branchFilter, setBranchFilter] = useState<'all' | SportType>('all');
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const playAlertSound = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // ignore audio context restrictions
    }
  }, [soundEnabled]);

  const pollRadar = useCallback(async () => {
    if (!isActive) return;
    setIsLoading(true);
    try {
      const resp = await fetch('/api/live-scores');
      const data = (await resp.json()) as {matches?: LiveMatch[]};
      const incoming = Array.isArray(data.matches) ? data.matches : [];

      const detected: Array<{match: LiveMatch; analysis: AnalysisResult}> = [];
      for (const m of incoming) {
        if (m.state !== 'in') continue;
        // Simulate or build raw stats based on score & minute
        const parsedMin = parseInt(m.clockDisplay, 10) || (m.clockDisplay.includes('İY') ? 45 : 30);
        const rawStats = {
          homeTeam: m.homeTeam,
          awayTeam: m.awayTeam,
          league: m.league,
          minute: Math.max(1, parsedMin),
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          momentum: (m.homeScore + m.awayScore >= 2 ? 'Yüksek' : 'Orta') as 'Yüksek' | 'Orta' | 'Düşük-Düz',
          home: {
            goals: m.homeScore,
            xg: Number((m.homeScore * 0.85 + 0.4).toFixed(2)),
            shotsOnTarget: m.homeScore * 2 + 1,
            totalShots: m.homeScore * 4 + 3,
            bigChances: m.homeScore + 1,
            boxTouches: 14,
            hasPenalty: false,
          },
          away: {
            goals: m.awayScore,
            xg: Number((m.awayScore * 0.8 + 0.3).toFixed(2)),
            shotsOnTarget: m.awayScore * 2 + 1,
            totalShots: m.awayScore * 4 + 3,
            bigChances: m.awayScore + 1,
            boxTouches: 12,
            hasPenalty: false,
          },
        };

        const analysis = analyzeMatch(rawStats, ruleSettings);
        if (analysis.decision === 'ONAY' || analysis.systemPct >= 58) {
          detected.push({match: m, analysis});
        }
      }

      if (detected.length > 0) {
        setRadarMatches((prev) => {
          const existingIds = new Set(prev.map((p) => p.match.id));
          const brandNew = detected.filter((d) => !existingIds.has(d.match.id));
          if (brandNew.length > 0) {
            playAlertSound();
            return [...brandNew, ...prev];
          }
          return prev;
        });
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [isActive, ruleSettings, playAlertSound]);

  useEffect(() => {
    if (!isActive) return;
    void pollRadar();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollRadar();
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [isActive, pollRadar]);

  const filtered = radarMatches.filter((item) => {
    if (branchFilter !== 'all' && item.match.sport !== branchFilter) return false;
    return true;
  });

  return (
    <div className="flex-1 pb-24 px-4 pt-4 max-w-2xl mx-auto w-full">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-[#F5B800]/15 text-[#F5B800]">
            <Radar className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Oto Radar</h1>
            <p className="text-xs text-slate-400">Yapay zeka ONAY kriterlerini sağlayan canlı fırsatlar</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label="Ses bildirimini aç/kapat"
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#F5B800]" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
          <button
            type="button"
            onClick={() => void pollRadar()}
            disabled={isLoading}
            aria-label="Radarı Yenile"
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Branch Filters */}
      <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1">
        {(['all', 'football', 'basketball'] as const).map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setBranchFilter(b)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              branchFilter === b
                ? 'bg-[#F5B800] text-[#1A1D24] shadow-lg shadow-[#F5B800]/20'
                : 'bg-[#1E293B] text-slate-300 border border-slate-700 hover:bg-slate-800'
            }`}
          >
            {b === 'all' ? 'Tümü' : b === 'football' ? '⚽ Futbol' : '🏀 Basketbol'}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#1E293B]/50 p-8 text-center mt-8">
          <Radar className="w-12 h-12 text-slate-600 mx-auto mb-3 animate-pulse" />
          <h2 className="text-sm font-semibold text-slate-300 mb-1">Radar Tarıyor</h2>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            Canlı maçlarda ONAY kriterlerine uyan fırsatlar tespit edildiğinde otomatik olarak burada listelenecektir.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({match, analysis}) => {
            const isAdded = addedIds[match.id];
            return (
              <div
                key={match.id}
                onClick={() => onOpenMatch(match)}
                className="rounded-2xl border border-[#F5B800]/40 bg-[#1E293B] p-4 cursor-pointer hover:border-[#F5B800] transition-all"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    {match.clockDisplay} • {match.league}
                  </span>
                  <span className="text-xs font-bold text-[#F5B800]">{analysis.systemPct}% Sistem</span>
                </div>

                <div className="flex items-center justify-between mb-3">
                  <div className="font-bold text-sm text-white">
                    {match.homeTeam} vs {match.awayTeam}
                  </div>
                  <div className="text-sm font-mono font-bold text-[#F5B800] bg-slate-900/80 px-2.5 py-1 rounded-lg">
                    {match.homeScore} - {match.awayScore}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-700/60">
                  <span>{analysis.decisionReason}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isAdded) {
                        onSaveCoupon([analysis]);
                        setAddedIds((prev) => ({...prev, [match.id]: true}));
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all ${
                      isAdded
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-[#F5B800] text-[#1A1D24] hover:bg-[#F5B800]/90'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Kuponda
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" /> Kupona Ekle
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React, {useState} from 'react';
import {Calculator, X} from 'lucide-react';
import type {MatchRawStats, MomentumLevel} from '../types.ts';

interface MatchStatsEditFormProps {
  initialStats: MatchRawStats;
  title?: string;
  noticeText?: string;
  submitLabel?: string;
  onSubmit: (stats: MatchRawStats) => void;
  onCancel?: () => void;
}

function parseNullableNum(val: string): number | null {
  const trimmed = val.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseIntSafe(val: string): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

export function MatchStatsEditForm({
  initialStats,
  title = 'Maç Verilerini Düzenle',
  noticeText,
  submitLabel = 'Hesapla ve Güncelle',
  onSubmit,
  onCancel,
}: MatchStatsEditFormProps) {
  const [homeTeam, setHomeTeam] = useState(initialStats.homeTeam);
  const [awayTeam, setAwayTeam] = useState(initialStats.awayTeam);
  const [league, setLeague] = useState(initialStats.league);
  const [minute, setMinute] = useState(String(initialStats.minute));
  const [homeScore, setHomeScore] = useState(String(initialStats.homeScore));
  const [awayScore, setAwayScore] = useState(String(initialStats.awayScore));
  const [isDerby, setIsDerby] = useState(Boolean(initialStats.isDerby));
  const [momentum, setMomentum] = useState<MomentumLevel>(initialStats.momentum || 'Orta');
  const [momentumPeak, setMomentumPeak] = useState(Boolean(initialStats.momentumPeakLast10));

  // Home half stats
  const [homeGoals, setHomeGoals] = useState(String(initialStats.home.goals));
  const [homeXg, setHomeXg] = useState(initialStats.home.xg !== null ? String(initialStats.home.xg) : '');
  const [homeShots, setHomeShots] = useState(String(initialStats.home.totalShots));
  const [homeSot, setHomeSot] = useState(String(initialStats.home.shotsOnTarget));
  const [homeBc, setHomeBc] = useState(
    initialStats.home.bigChances !== null ? String(initialStats.home.bigChances) : ''
  );
  const [homeRcs, setHomeRcs] = useState(
    initialStats.home.boxTouches !== null ? String(initialStats.home.boxTouches) : ''
  );
  const [homePen, setHomePen] = useState(Boolean(initialStats.home.hasPenalty));

  // Away half stats
  const [awayGoals, setAwayGoals] = useState(String(initialStats.away.goals));
  const [awayXg, setAwayXg] = useState(initialStats.away.xg !== null ? String(initialStats.away.xg) : '');
  const [awayShots, setAwayShots] = useState(String(initialStats.away.totalShots));
  const [awaySot, setAwaySot] = useState(String(initialStats.away.shotsOnTarget));
  const [awayBc, setAwayBc] = useState(
    initialStats.away.bigChances !== null ? String(initialStats.away.bigChances) : ''
  );
  const [awayRcs, setAwayRcs] = useState(
    initialStats.away.boxTouches !== null ? String(initialStats.away.boxTouches) : ''
  );
  const [awayPen, setAwayPen] = useState(Boolean(initialStats.away.hasPenalty));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Math.max(1, Math.min(120, parseIntSafe(minute) || 1));
    const stats: MatchRawStats = {
      homeTeam: homeTeam.trim() || 'Ev Sahibi',
      awayTeam: awayTeam.trim() || 'Deplasman',
      league: league.trim() || 'Bilinmeyen Lig',
      minute: minVal,
      homeScore: parseIntSafe(homeScore),
      awayScore: parseIntSafe(awayScore),
      isDerby,
      isHalfTime: minVal === 45 && initialStats.isHalfTime,
      momentum,
      momentumPeakLast10: momentumPeak,
      statsPeriod: minVal >= 46 ? '2H' : '1H',
      home: {
        goals: parseIntSafe(homeGoals),
        xg: parseNullableNum(homeXg),
        totalShots: parseIntSafe(homeShots),
        shotsOnTarget: parseIntSafe(homeSot),
        bigChances: parseNullableNum(homeBc) !== null ? Math.round(parseNullableNum(homeBc)!) : null,
        boxTouches: parseNullableNum(homeRcs) !== null ? Math.round(parseNullableNum(homeRcs)!) : null,
        hasPenalty: homePen,
      },
      away: {
        goals: parseIntSafe(awayGoals),
        xg: parseNullableNum(awayXg),
        totalShots: parseIntSafe(awayShots),
        shotsOnTarget: parseIntSafe(awaySot),
        bigChances: parseNullableNum(awayBc) !== null ? Math.round(parseNullableNum(awayBc)!) : null,
        boxTouches: parseNullableNum(awayRcs) !== null ? Math.round(parseNullableNum(awayRcs)!) : null,
        hasPenalty: awayPen,
      },
    };
    onSubmit(stats);
  };

  const inputClass =
    'w-full rounded-lg border border-[#323846] bg-[#181B22] px-2.5 py-1.5 text-xs text-white focus:border-[#F5B800] focus:outline-none tabular-nums';

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-amber-500/40 bg-[#1B1F28] p-3.5 space-y-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#F5B800] text-xs">{title}</span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Formu kapat"
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {noticeText && (
        <div className="rounded-lg border border-amber-500/30 bg-[#F5B800]/10 px-2.5 py-2 text-[11px] text-amber-200 leading-snug">
          {noticeText}
        </div>
      )}

      {/* Match Header Info */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">Ev Sahibi</label>
          <input
            type="text"
            value={homeTeam}
            onChange={(e) => setHomeTeam(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">Deplasman</label>
          <input
            type="text"
            value={awayTeam}
            onChange={(e) => setAwayTeam(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="col-span-2">
          <label className="block text-[10px] text-slate-400 mb-1">Lig</label>
          <input
            type="text"
            value={league}
            onChange={(e) => setLeague(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">Dakika</label>
          <input
            type="number"
            min={1}
            max={120}
            value={minute}
            onChange={(e) => setMinute(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">Skor (E-D)</label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              value={homeScore}
              onChange={(e) => setHomeScore(e.target.value)}
              className={`${inputClass} text-center px-1`}
            />
            <span className="text-slate-500">-</span>
            <input
              type="number"
              min={0}
              value={awayScore}
              onChange={(e) => setAwayScore(e.target.value)}
              className={`${inputClass} text-center px-1`}
            />
          </div>
        </div>
      </div>

      {/* Momentum & Flags */}
      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <label className="block text-[10px] text-slate-400 mb-1">Son 10 Dk Momentum</label>
          <select
            value={momentum}
            onChange={(e) => setMomentum(e.target.value as MomentumLevel)}
            className={inputClass}
          >
            <option value="Yüksek">Yüksek</option>
            <option value="Orta">Orta</option>
            <option value="Düşük-Düz">Düşük-Düz</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-3 pb-1">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isDerby}
              onChange={(e) => setIsDerby(e.target.checked)}
              className="accent-[#F5B800]"
            />
            <span>Derbi</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={momentumPeak}
              onChange={(e) => setMomentumPeak(e.target.checked)}
              className="accent-[#F5B800]"
            />
            <span>Tavan Baskı</span>
          </label>
        </div>
      </div>

      {/* Two-Column Half Stats */}
      <div className="rounded-lg border border-[#2E3442] bg-[#151820] p-2.5 space-y-2">
        <div className="grid grid-cols-3 gap-2 text-[10px] font-bold text-slate-400 text-center">
          <span className="text-left">İlgili Devre Verisi</span>
          <span className="text-white truncate">{homeTeam || 'Ev'}</span>
          <span className="text-white truncate">{awayTeam || 'Dep'}</span>
        </div>

        {(
          [
            ['Devre Golü', homeGoals, setHomeGoals, awayGoals, setAwayGoals, '0', false],
            ['xG', homeXg, setHomeXg, awayXg, setAwayXg, '0.00', true],
            ['Toplam Şut', homeShots, setHomeShots, awayShots, setAwayShots, '0', false],
            ['İsabetli Şut', homeSot, setHomeSot, awaySot, setAwaySot, '0', false],
            ['Büyük Fırsat', homeBc, setHomeBc, awayBc, setAwayBc, 'Yok', false],
            ['RCS (Ceza S.)', homeRcs, setHomeRcs, awayRcs, setAwayRcs, 'Yok', false],
          ] as Array<
            [string, string, (v: string) => void, string, (v: string) => void, string, boolean]
          >
        ).map(([label, hVal, setH, aVal, setA, ph, isFloat]) => (
          <div key={label} className="grid grid-cols-3 gap-2 items-center">
            <span className="text-[11px] text-slate-300">{label}</span>
            <input
              type="number"
              step={isFloat ? '0.01' : '1'}
              min={0}
              placeholder={ph}
              value={hVal}
              onChange={(e) => setH(e.target.value)}
              className={`${inputClass} text-center`}
            />
            <input
              type="number"
              step={isFloat ? '0.01' : '1'}
              min={0}
              placeholder={ph}
              value={aVal}
              onChange={(e) => setA(e.target.value)}
              className={`${inputClass} text-center`}
            />
          </div>
        ))}

        <div className="grid grid-cols-3 gap-2 items-center pt-1">
          <span className="text-[11px] text-slate-300">Penaltı (P)</span>
          <label className="flex items-center justify-center gap-1 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={homePen}
              onChange={(e) => setHomePen(e.target.checked)}
              className="accent-[#F5B800]"
            />
            <span>Var</span>
          </label>
          <label className="flex items-center justify-center gap-1 text-[11px] text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={awayPen}
              onChange={(e) => setAwayPen(e.target.checked)}
              className="accent-[#F5B800]"
            />
            <span>Var</span>
          </label>
        </div>
      </div>

      <button
        type="submit"
        className="w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-[#F5B800] text-xs font-extrabold text-[#1A1D24] hover:brightness-105 active:scale-[0.99] transition"
      >
        <Calculator className="w-3.5 h-3.5" />
        <span>{submitLabel}</span>
      </button>
    </form>
  );
}

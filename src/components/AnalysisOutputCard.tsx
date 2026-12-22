import {useState} from 'react';
import {Check, Copy, Edit3} from 'lucide-react';
import {RichText} from './RichText.tsx';
import {MatchStatsEditForm} from './MatchStatsEditForm.tsx';
import {analyzeMatch, DEFAULT_RULE_SETTINGS} from '../lib/rulebook.ts';
import type {AnalysisResult, AnalysisRuleSettings, MatchRawStats} from '../types.ts';

interface AnalysisOutputCardProps {
  result: AnalysisResult;
  showLeagueMeta?: boolean;
  ruleSettings?: AnalysisRuleSettings;
  onUpdateResult?: (updated: AnalysisResult) => void;
}

function buildFallbackRawStats(result: AnalysisResult): MatchRawStats {
  const parts = result.score.split('-').map((n) => Number(n.trim()) || 0);
  return {
    homeTeam: result.homeTeam,
    awayTeam: result.awayTeam,
    league: result.league,
    minute: result.minute,
    homeScore: parts[0] ?? 0,
    awayScore: parts[1] ?? 0,
    isDerby: result.isDerby,
    isHalfTime: result.minute === 45,
    momentum: result.momentum,
    momentumPeakLast10: false,
    statsPeriod: result.minute >= 46 ? '2H' : '1H',
    home: {
      goals: parts[0] ?? 0,
      xg: null,
      shotsOnTarget: 0,
      totalShots: 0,
      bigChances: null,
      boxTouches: null,
      hasPenalty: result.penaltyStripped,
    },
    away: {
      goals: parts[1] ?? 0,
      xg: null,
      shotsOnTarget: 0,
      totalShots: 0,
      bigChances: null,
      boxTouches: null,
      hasPenalty: false,
    },
  };
}

export function AnalysisOutputCard({
  result,
  showLeagueMeta = false,
  ruleSettings,
  onUpdateResult,
}: AnalysisOutputCardProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const handleCopy = () => {
    const textLines = [
      result.line1,
      result.yellowWarning,
      result.line2,
      result.line3,
      result.line4,
      result.line5,
    ].filter(Boolean).join('\n');
    navigator.clipboard?.writeText(textLines);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyEdit = (editedStats: MatchRawStats) => {
    const recalculated = analyzeMatch(
      editedStats,
      ruleSettings ?? DEFAULT_RULE_SETTINGS,
      result.id
    );
    const merged: AnalysisResult = {
      ...recalculated,
      createdAt: result.createdAt,
      couponStatus: result.couponStatus,
      isTopCandidate: result.isTopCandidate,
    };
    setIsEditing(false);
    onUpdateResult?.(merged);
  };

  const gpMatchFailed = result.failedMetrics.includes('matchGP');
  const gpTeamFailed = result.failedMetrics.includes('teamGP');
  const optaFailed = result.failedMetrics.includes('opta');
  const systemFailed = result.failedMetrics.includes('systemPct');
  const tripleFailed = result.failedMetrics.includes('tripleQuality');

  const isLowMomentum = result.momentum === 'Düşük-Düz';
  const decisionColor =
    result.decision === 'ONAY'
      ? 'text-[#34D399]'
      : result.decision === 'PAS'
      ? 'text-[#DB372D]'
      : 'text-[#F5B800]';

  const headerBorderColor =
    result.decision === 'ONAY'
      ? 'border-[#1E8E3E]/40'
      : result.decision === 'PAS'
      ? 'border-[#323846]'
      : 'border-[#F5B800]/35';

  return (
    <div className={`relative rounded-2xl border ${headerBorderColor} bg-[#222630] p-4 space-y-2 text-[13.5px] leading-relaxed`}>
      <div className="flex items-center justify-between pb-0.5">
        <div className="text-[11.5px] text-slate-400 flex items-center gap-1.5">
          {showLeagueMeta ? (
            <>
              <span>{result.league}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {new Date(result.createdAt).toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'})}
              </span>
            </>
          ) : (
            <span className="text-slate-500 text-[11px] font-mono">NİHAİ KARAR ANALİZİ</span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Analizi Kopyala"
          className="flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-[#F5B800] transition-colors p-1 -mr-1 rounded"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
        </button>
      </div>

      {/* Line 1: Team Score Team (Min') — Confidence — Top Candidate */}
      <p className="font-bold text-white tracking-tight tabular-nums">
        <span>
          {result.homeTeam} {result.score} {result.awayTeam} ({result.minute}&apos;)
        </span>
        {result.isDerby && <span className="text-slate-300 font-semibold"> (Derbi)</span>}
        {result.penaltyStripped && (
          <span className="text-[#FDE047] font-semibold"> (Penaltı Ayıklandı)</span>
        )}
        {result.confidence === 'ULTRA GÜVEN' && (
          <span className="text-sky-300 font-bold"> — 💎 ULTRA GÜVEN</span>
        )}
        {result.confidence === 'YÜKSEK GÜVEN' && (
          <span className="text-amber-300 font-bold"> — 🔥 YÜKSEK GÜVEN</span>
        )}
        {result.isTopCandidate && (
          <span className="text-[#F5B800] font-extrabold"> — 🏆 GÜNÜN EN GÜÇLÜ ADAYI</span>
        )}
      </p>

      {/* Optional Yellow Warning line */}
      {result.yellowWarning && (
        <p className="font-bold text-[#FDE047] text-[13px]">
          <RichText text={result.yellowWarning} />
        </p>
      )}

      {/* Line 2: Oyun Gücü */}
      <p className="text-slate-200 font-mono text-[12.5px] tabular-nums">
        <span className="text-slate-400 font-sans font-medium">Oyun Gücü: </span>
        <span className={gpTeamFailed && result.homeGP >= result.awayGP ? 'text-[#DB372D] font-bold' : ''}>
          Ev {result.homeGP}
        </span>
        <span className="text-slate-500"> | </span>
        <span className={gpTeamFailed && result.awayGP > result.homeGP ? 'text-[#DB372D] font-bold' : ''}>
          Dep {result.awayGP}
        </span>
        <span className="text-slate-500"> | </span>
        <span className={gpMatchFailed ? 'text-[#DB372D] font-bold' : 'text-white font-semibold'}>
          Maç {result.matchGP}
        </span>
      </p>

      {/* Line 3: Saha Durumu */}
      <p className="text-slate-200 text-[13px]">
        <span className="text-slate-400 font-medium">Saha Durumu: </span>
        <span>
          <RichText text={result.pressureLabel} />{' '}
        </span>
        <span className="text-slate-300">
          (
          <span className={tripleFailed && result.matchQuality !== 'Yüksek' ? 'text-[#DB372D] font-bold' : ''}>
            Maç Kalitesi: {result.matchQuality}
          </span>
          {', '}
          <span className={tripleFailed && result.finishing !== 'Yüksek' ? 'text-[#DB372D] font-bold' : ''}>
            Bitiricilik: {result.finishing}
          </span>
          {', '}
          <span
            className={
              isLowMomentum || (tripleFailed && result.momentum !== 'Yüksek')
                ? 'text-[#DB372D] font-bold'
                : ''
            }
          >
            Momentum: {result.momentum}
          </span>
          )
        </span>
      </p>

      {/* Line 4: Gol Olasılığı */}
      <p className="text-slate-200 font-mono text-[12.5px] tabular-nums">
        <span className="text-slate-400 font-sans font-medium">Gol Olasılığı: </span>
        <span className={optaFailed ? 'text-[#DB372D] font-bold' : 'text-white font-semibold'}>
          {result.optaLabel} %{result.optaPct}
        </span>
        <span className="text-slate-500"> | </span>
        <span
          className="font-bold"
          style={{color: systemFailed ? '#DB372D' : result.systemColorHex}}
        >
          Sistem %{result.systemPct}
        </span>
      </p>

      {/* Line 5: Sistem Kararı */}
      <p className="pt-1 border-t border-[#323846] text-[13px]">
        <span className="text-slate-400 font-medium">Sistem Kararı: </span>
        <span className={`font-bold ${decisionColor}`}>
          {result.decision === 'ONAY'
            ? '✅ ONAY'
            : result.decision === 'PAS'
            ? '❌ PAS'
            : '⏳ BEKLE'}
        </span>
        <span className="text-slate-400"> — </span>
        <span className="text-slate-200">
          <RichText text={result.decisionReason} />
        </span>
      </p>

      {/* Bottom Verileri Düzenle trigger */}
      {onUpdateResult && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#363E4F] bg-[#1A1D24] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-[#F5B800]/60 hover:text-[#F5B800] transition-colors"
          >
            <Edit3 className="w-3 h-3" />
            <span>{isEditing ? 'Düzenlemeyi Kapat' : 'Verileri Düzenle'}</span>
          </button>

          {isEditing && (
            <div className="mt-2.5">
              <MatchStatsEditForm
                initialStats={result.rawStats ?? buildFallbackRawStats(result)}
                title="Okunan Verileri Düzenle"
                submitLabel="Yeniden Hesapla"
                onSubmit={handleApplyEdit}
                onCancel={() => setIsEditing(false)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}


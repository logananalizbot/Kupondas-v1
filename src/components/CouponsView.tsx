import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {AnalysisOutputCard} from './AnalysisOutputCard.tsx';
import {RichText} from './RichText.tsx';
import type {AnalysisResult, AnalysisRuleSettings, CouponStatus} from '../types.ts';

type CouponFilterTab = 'pending' | 'won' | 'lost' | 'pass' | 'all';

interface CouponsViewProps {
  coupons: AnalysisResult[];
  ruleSettings?: AnalysisRuleSettings;
  onUpdateStatus: (id: string, status: CouponStatus) => void;
  onUpdateAnalysis?: (updated: AnalysisResult) => void;
  onDeleteCoupon: (id: string) => void;
}

const FILTER_TABS: Array<{id: CouponFilterTab; label: string}> = [
  {id: 'all', label: 'Tüm Maçlar'},
  {id: 'pending', label: 'Analiz Edilenler'},
  {id: 'won', label: 'Tutan'},
  {id: 'lost', label: 'Tutmayan'},
  {id: 'pass', label: 'Pas'},
];

export function CouponsView({
  coupons,
  ruleSettings,
  onUpdateStatus,
  onUpdateAnalysis,
  onDeleteCoupon,
}: CouponsViewProps) {
  const [activeTab, setActiveTab] = useState<CouponFilterTab>('all');

  const filteredCoupons = coupons.filter((c) => {
    if (activeTab === 'all') return true;
    return c.couponStatus === activeTab;
  });

  const renderStatusBadge = (status: CouponStatus) => {
    if (status === 'won') {
      return (
        <div className="inline-flex items-center rounded-lg border border-[#1E8E3E]/45 bg-[#1E8E3E]/15 px-3 py-1.5 text-xs font-bold text-[#34D399]">
          ✓ Tuttu
        </div>
      );
    }
    if (status === 'lost') {
      return (
        <div className="inline-flex items-center rounded-lg border border-[#DB372D]/45 bg-[#DB372D]/15 px-3 py-1.5 text-xs font-bold text-[#F87171]">
          ✕ Tutmadı
        </div>
      );
    }
    if (status === 'pass') {
      return (
        <div className="inline-flex items-center rounded-lg border border-[#4B5563] bg-[#374151]/30 px-3 py-1.5 text-xs font-bold text-slate-300">
          Pas
        </div>
      );
    }
    return (
      <div className="inline-flex items-center rounded-lg border border-[#F5B800]/45 bg-[#F5B800]/12 px-3 py-1.5 text-xs font-bold text-[#F5B800]">
        ⏳ Bekliyor
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <header className="sticky top-0 z-30 border-b border-[#2B303C] bg-[#1A1D24]/95 px-4 pt-4 pb-3 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-xl font-bold text-white tracking-tight mb-3">Kuponlar</h1>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.id === 'all'
                  ? coupons.length
                  : coupons.filter((c) => c.couponStatus === tab.id).length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    activeTab === tab.id
                      ? 'bg-[#F5B800] text-[#1A1D24]'
                      : 'border border-[#323846] bg-[#222630] text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pt-4 space-y-3.5">
        {filteredCoupons.length === 0 ? (
          <div className="rounded-2xl border border-[#323846] bg-[#222630] p-8 text-center">
            <p className="text-sm font-medium text-slate-300">
              {activeTab === 'all' || activeTab === 'pending'
                ? 'Henüz kayıtlı maç yok. AI Analiz sekmesinde ekran görüntüsü yüklediğinizde otomatik buraya kaydedilir.'
                : 'Bu sekmede kayıtlı analiz bulunmuyor.'}
            </p>
          </div>
        ) : (
          filteredCoupons.map((coupon) => {
            if (activeTab === 'all') {
              return (
                <div key={coupon.id} className="relative space-y-2 rounded-2xl border border-[#323846] bg-[#1E222B] p-3">
                  <button
                    type="button"
                    onClick={() => onDeleteCoupon(coupon.id)}
                    aria-label="Analizi sil"
                    className="absolute top-3.5 right-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-lg border border-[#323846] bg-[#1A1D24] text-slate-400 hover:border-[#DB372D]/60 hover:text-[#F87171] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="pr-10">
                    <AnalysisOutputCard
                      result={coupon}
                      showLeagueMeta
                      ruleSettings={ruleSettings}
                      onUpdateResult={onUpdateAnalysis}
                    />
                  </div>
                  <div className="flex items-center justify-end px-1 pt-0.5">
                    {renderStatusBadge(coupon.couponStatus)}
                  </div>
                </div>
              );
            }

            return (
              <article
                key={coupon.id}
                className="relative rounded-2xl border border-[#323846] bg-[#222630] p-4 space-y-3"
              >
                <button
                  type="button"
                  onClick={() => onDeleteCoupon(coupon.id)}
                  aria-label="Analizi sil"
                  className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-[#F87171] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="pr-10 space-y-1">
                  <p className="text-[11.5px] text-slate-400 tabular-nums">
                    {coupon.league} · {coupon.minute}&apos;
                  </p>
                  <h2 className="text-[16px] font-bold text-white leading-snug tabular-nums">
                    {coupon.homeTeam} {coupon.score} {coupon.awayTeam}
                  </h2>
                  <p className="text-xs font-mono text-slate-300 tabular-nums">
                    GP: {coupon.homeGP} | {coupon.awayGP} | Maç {coupon.matchGP} · {coupon.optaLabel} %{coupon.optaPct} · Sistem %{coupon.systemPct}
                  </p>
                  <p className="text-xs text-slate-300 pt-0.5">
                    <span
                      className={`font-bold ${
                        coupon.decision === 'ONAY'
                          ? 'text-[#34D399]'
                          : coupon.decision === 'PAS'
                          ? 'text-[#F87171]'
                          : 'text-[#F5B800]'
                      }`}
                    >
                      {coupon.decision === 'ONAY'
                        ? '✅ ONAY'
                        : coupon.decision === 'PAS'
                        ? '❌ PAS'
                        : '⏳ BEKLE'}
                    </span>
                    {' — '}
                    <RichText text={coupon.decisionReason} />
                  </p>
                </div>

                {/* Action buttons ONLY on Analiz Edilenler; pure labels on Tutan / Tutmayan / Pas */}
                {activeTab === 'pending' ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(coupon.id, 'won')}
                      className="min-h-[40px] rounded-xl bg-[#1E8E3E] text-xs font-bold text-white hover:brightness-110 transition"
                    >
                      Tuttu
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(coupon.id, 'lost')}
                      className="min-h-[40px] rounded-xl bg-[#DB372D] text-xs font-bold text-white hover:brightness-110 transition"
                    >
                      Tutmadı
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(coupon.id, 'pass')}
                      className="min-h-[40px] rounded-xl border border-[#4B5563] bg-transparent text-xs font-semibold text-slate-300 hover:bg-white/5 hover:text-white transition"
                    >
                      Pas
                    </button>
                  </div>
                ) : (
                  <div className="pt-1 flex items-center justify-start">
                    {renderStatusBadge(coupon.couponStatus)}
                  </div>
                )}
              </article>
            );
          })
        )}
      </main>
    </div>
  );
}

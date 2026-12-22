import {Settings, UploadCloud} from 'lucide-react';
import {BrandLogo} from './BrandLogo.tsx';
import {PWAInstallButton} from './PWAInstall.tsx';
import type {AnalysisResult, SportType} from '../types.ts';

interface HomeViewProps {
  selectedSport: SportType;
  onSelectSport: (sport: SportType) => void;
  coupons: AnalysisResult[];
  onOpenSettings: () => void;
  onStartQuickAnalysis: () => void;
}

export function HomeView({
  selectedSport,
  onSelectSport,
  coupons,
  onOpenSettings,
  onStartQuickAnalysis,
}: HomeViewProps) {
  const sportCoupons = coupons.filter((c) => c.sport === selectedSport);
  const wonCount = sportCoupons.filter((c) => c.couponStatus === 'won').length;
  const lostCount = sportCoupons.filter((c) => c.couponStatus === 'lost').length;
  const decidedCount = wonCount + lostCount;
  const successRate = decidedCount > 0 ? Math.round((wonCount / decidedCount) * 100) : 0;

  // Progress ring SVG math
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (successRate / 100) * circumference;

  return (
    <div className="flex flex-col min-h-full pb-36">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#2B303C] bg-[#1A1D24]/95 px-4 py-3 backdrop-blur-md pt-safe">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={34} className="shrink-0" />
          <span
            className="text-2xl font-extrabold tracking-tight leading-none whitespace-nowrap"
            style={{fontFamily: 'var(--font-display)'}}
          >
            <span className="text-white">Nihai </span>
            <span className="text-[#F5B800]">Karar</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ayarlar"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#323846] bg-[#222630] text-slate-200 hover:border-[#F5B800]/60 hover:text-[#F5B800] transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pt-4 space-y-4">
        {/* Sport Selector Segmented Control */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#2F3543] bg-[#222630] p-1.5">
          <button
            type="button"
            onClick={() => onSelectSport('football')}
            className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
              selectedSport === 'football'
                ? 'bg-[#F5B800] text-[#1A1D24] shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            Futbol
          </button>
          <button
            type="button"
            onClick={() => onSelectSport('basketball')}
            className={`min-h-[44px] rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
              selectedSport === 'basketball'
                ? 'bg-[#F5B800] text-[#1A1D24] shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            Basketbol
          </button>
        </div>

        {/* Günlük Analiz Özeti Card */}
        <section
          aria-label="Günlük Analiz Özeti"
          className="rounded-2xl border border-[#323846] bg-[#222630] p-5"
        >
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Günlük Analiz Özeti</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {selectedSport === 'football' ? 'Futbol' : 'Basketbol'} · Kuponlar sekmesinden canlı güncellenir
              </p>
            </div>

            {/* Compact Progress Ring */}
            <div className="relative h-[72px] w-[72px] shrink-0 flex items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
                <circle
                  cx="36"
                  cy="36"
                  r={radius}
                  fill="none"
                  stroke="#323846"
                  strokeWidth="6"
                />
                <circle
                  cx="36"
                  cy="36"
                  r={radius}
                  fill="none"
                  stroke="#F5B800"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <span className="absolute text-sm font-bold text-white font-mono tabular-nums">
                %{successRate}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-[#323846] pt-4">
            <div>
              <p className="text-xs text-slate-400">Tutan</p>
              <p className="mt-1 text-3xl font-extrabold text-[#34D399] font-mono tabular-nums leading-none">
                {wonCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Tutmayan</p>
              <p className="mt-1 text-3xl font-extrabold text-[#EF4444] font-mono tabular-nums leading-none">
                {lostCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Başarı %</p>
              <p className="mt-1 text-3xl font-extrabold text-[#F5B800] font-mono tabular-nums leading-none">
                %{successRate}
              </p>
            </div>
          </div>
        </section>

        {/* 2 Empty Dashed-Border Ad Placement Boxes */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="Reklam alanları">
          <div className="min-h-[84px] rounded-2xl border-2 border-dashed border-[#3A4152] bg-[#1E222B]/60" />
          <div className="min-h-[84px] rounded-2xl border-2 border-dashed border-[#3A4152] bg-[#1E222B]/60" />
        </section>

        {/* Primary Quick Analysis CTA */}
        <button
          type="button"
          onClick={onStartQuickAnalysis}
          className="w-full min-h-[56px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#F5B800] px-5 py-4 text-[15px] font-bold text-[#1A1D24] shadow-[0_10px_28px_rgba(245,184,0,0.22)] hover:brightness-105 active:scale-[0.99] transition"
        >
          <UploadCloud className="w-5 h-5 shrink-0" strokeWidth={2.4} />
          <span>Hızlı Analiz Başlat (Ekran Görüntüsü Yükle)</span>
        </button>
      </main>
    </div>
  );
}

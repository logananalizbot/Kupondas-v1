import {Home, Radar, CalendarDays, Sparkles, Ticket} from 'lucide-react';
import type {TabId} from '../types.ts';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  pendingCouponCount: number;
  radarMatchCount?: number;
}

export function BottomNav({activeTab, onSelect, pendingCouponCount, radarMatchCount = 0}: BottomNavProps) {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#2E3442] bg-[#1A1D24]/95 backdrop-blur-md pb-safe"
      aria-label="Alt menü"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5 items-end px-1 pt-1.5 pb-1">
        {/* 1. Ana Sayfa */}
        <button
          type="button"
          onClick={() => onSelect('home')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'home' ? 'text-[#F5B800]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Home className="w-[21px] h-[21px]" strokeWidth={activeTab === 'home' ? 2.4 : 1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">Ana Sayfa</span>
        </button>

        {/* 2. Oto Radar */}
        <button
          type="button"
          onClick={() => onSelect('radar')}
          className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'radar' ? 'text-[#F5B800]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <Radar className="w-[21px] h-[21px]" strokeWidth={activeTab === 'radar' ? 2.4 : 1.9} />
            {radarMatchCount > 0 && (
              <span className="absolute -top-1 -right-2 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium whitespace-nowrap">Oto Radar</span>
        </button>

        {/* 3. Maçlar (Center hub: Live & Bulletin with CalendarDays icon) */}
        <button
          type="button"
          onClick={() => onSelect('matches')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'matches' ? 'text-[#F5B800]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <CalendarDays className="w-[21px] h-[21px]" strokeWidth={activeTab === 'matches' ? 2.4 : 1.9} />
            <span className="absolute -top-0.5 -right-1 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
          </div>
          <span className="text-[11px] font-medium whitespace-nowrap">Maçlar</span>
        </button>

        {/* 4. AI Analiz */}
        <button
          type="button"
          onClick={() => onSelect('ai')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'ai' ? 'text-[#F5B800]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-[21px] h-[21px]" strokeWidth={activeTab === 'ai' ? 2.4 : 1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">AI Analiz</span>
        </button>

        {/* 5. Kuponlar */}
        <button
          type="button"
          onClick={() => onSelect('coupons')}
          className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'coupons' ? 'text-[#F5B800]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <Ticket className="w-[21px] h-[21px]" strokeWidth={activeTab === 'coupons' ? 2.4 : 1.9} />
            {pendingCouponCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F5B800] text-[#1A1D24] text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                {pendingCouponCount > 9 ? '9+' : pendingCouponCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium whitespace-nowrap">Kuponlar</span>
        </button>
      </div>
    </nav>
  );
}

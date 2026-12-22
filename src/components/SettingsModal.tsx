import {useState} from 'react';
import {ChevronDown, ChevronUp, RotateCcw, X} from 'lucide-react';
import {PWAInstallButton} from './PWAInstall.tsx';
import type {AnalysisRuleSettings} from '../types.ts';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AnalysisRuleSettings;
  onUpdateSettings: (next: AnalysisRuleSettings) => void;
  onResetSettings: () => void;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

function ToggleSwitch({checked, onChange, label}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
        checked
          ? 'border-[#F5B800] bg-[#F5B800]'
          : 'border-[#454D61] bg-[#2D3342]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full shadow transition-transform ${
          checked
            ? 'translate-x-6 bg-[#1A1D24]'
            : 'translate-x-1 bg-slate-300'
        }`}
      />
    </button>
  );
}

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetSettings,
}: SettingsModalProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sportTab, setSportTab] = useState<'football' | 'basketball'>('football');

  if (!isOpen) return null;

  const toggleExpand = (id: number) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const footballModules: Array<{
    id: number;
    title: string;
    toggleKey?: keyof AnalysisRuleSettings;
    summary: string;
  }> = [
    {
      id: 1,
      title: '1. Oyun Gücü (0-100) Formülü',
      summary: `Ağırlıklar: xG %${Math.round(settings.gpWeightXg * 100)} · İ.Şut %${Math.round(settings.gpWeightSot * 100)} · B.Fırsat %${Math.round(settings.gpWeightBigChance * 100)} · RCS+Şut %${Math.round(settings.gpWeightRcsShots * 100)}. Min projeksiyon: ${settings.gpMinProjectionMinute} dk. Tavan (45 dk): Maç xG 1.65 / İ.Şut 5.75 / B.Fırsat 3.25 / RCS+Şut 32 | Takım xG 1.15 / İ.Şut 4.00 / B.Fırsat 2.25 / RCS+Şut 22.`,
    },
    {
      id: 2,
      title: '2. Saha Etiketleri (Momentum & Bitiricilik)',
      toggleKey: 'enableFieldTags',
      summary:
        'Son 10 dakikaya göre Momentum (Yüksek / Orta / kırmızı kalın Düşük-Düz) ve şut isabet oranı veya xG gol verimliliğine göre Bitiricilik (Yüksek / Orta / Kötü) etiketlerini çıktıda gösterir.',
    },
    {
      id: 3,
      title: '3. Opta Poisson ve Sistem %',
      summary: `1'-45' çarpanı: 1.00 (47 - dk) · 46'+ çarpanı: ${settings.secondHalfMultiplier} (93 - dk). Sistem % ağırlığı: Maç GP %${Math.round(settings.systemPressureWeightMatch * 100)} + En Yüksek Takım GP %${Math.round(settings.systemPressureWeightTeam * 100)} (Min %10, Max %90).`,
    },
    {
      id: 4,
      title: '4. Lig Kalite Barajları',
      summary: `78'-85' penceresinde -${settings.lateWindowLeagueDiscount} puan indirim. PL/LaLiga/BL/ŞL/AL: %${settings.leagueThresholds.tier1} · Serie A: %${settings.leagueThresholds.tier2} · Ligue 1/UECL: %${settings.leagueThresholds.tier3} · Eredivisie/Port/Champ/2.BL: %${settings.leagueThresholds.tier4} · Süper Lig/Belçika/İskoçya/İsviçre/Avusturya/Norveç: %${settings.leagueThresholds.tier5} · Eerste: %${settings.leagueThresholds.tier6} · LaLiga 2/Kupalar: %${settings.leagueThresholds.tier7} · Serie B/Ligue 2: %${settings.leagueThresholds.tier8} · Diğerleri: %${settings.leagueThresholds.tier9}.`,
    },
    {
      id: 5,
      title: '5. Zaman Pencereleri ve Onay Eşikleri',
      summary: `0'-${settings.htWindowStart - 1}' & 46'-${settings.ftEarlyStart - 1}': BEKLE · ${settings.htWindowEnd + 1}'-45' & ${settings.ftLateEnd + 1}'+: PAS · İY (${settings.htWindowStart}'-${settings.htWindowEnd}'): Maç GP>=${settings.htMatchGP} & Opta>=%${settings.htMatchOpta} / Tek>=${settings.htTeamGP} & %${settings.htTeamOpta} · 2Y (${settings.ftEarlyStart}'-${settings.ftEarlyEnd}'): Maç>=${settings.ftEarlyMatchGP} & %${settings.ftEarlyMatchOpta} / Tek>=${settings.ftEarlyTeamGP} & %${settings.ftEarlyTeamOpta} · Geç (${settings.ftLateStart}'-${settings.ftLateEnd}'): Maç>=${settings.ftLateMatchGP} / Tek>=${settings.ftLateTeamGP} & Opta>=%${settings.ftLateOpta}.`,
    },
    {
      id: 6,
      title: '6. Geç Pencere & Üçlü Kalite Esnekliği',
      toggleKey: 'enableLateWindowFlexibility',
      summary: `78'-85'te Üçlü Yüksek Kalite zorunludur. Varsa lig barajında -${settings.tripleQualityLeagueTolerance} puan tolerans, hücumcu lig Opta %${settings.tripleAttackingOptaEarly}/%${settings.tripleAttackingOptaLate}, diğer lig %${settings.tripleOtherOptaEarly}/%${settings.tripleOtherOptaLate} ve maks -${settings.maxGpRescuePoints} GP kurtarma uygulanır.`,
    },
    {
      id: 7,
      title: '7. Güven Etiketleri ve Sarı Uyarı',
      toggleKey: 'enableConfidenceAndWarnings',
      summary: `ONAY maçlarında Yüksek Güven ve Ultra Güven rozetleri atanır. Üçlü Yüksek Kalite + Takım GP >= ${settings.yellowWarningTeamGP} ise kalın sarı "🎯 Ev/Dep Gol Kokuyor" uyarısı eklenir.`,
    },
  ];

  const basketballModules: Array<{
    id: number;
    title: string;
    toggleKey?: keyof AnalysisRuleSettings;
    summary: string;
  }> = [
    {
      id: 101,
      title: '1. Tempo & Hücum Verimliliği Formülü',
      summary: 'Hücum possess (hücum sayısı) ve maç tempolarına göre basketbol verimlilik puanı hesaplama altyapısı.',
    },
    {
      id: 102,
      title: '2. Periyot Sonu & Barem Analizi (Alt / Üst)',
      summary: 'Çeyrek ve devre bazlı skor ivmesi, toplam sayı baremleri ve periyot sonu hızlanma eğilimleri.',
    },
    {
      id: 103,
      title: '3. Faul, Serbest Atış & Ribaund Etkisi',
      summary: 'Takım faul limitleri, serbest atış yüzdeleri, hücum/savunma ribaund oranlarının maç temposuna katkısı.',
    },
    {
      id: 104,
      title: '4. Lig & Tempo Barajları (NBA / EuroLeague / NCAA)',
      summary: 'Liglerin ortalama sayı ve tempo profillerine göre dinamik üst/alt onay eşik barajları.',
    },
    {
      id: 105,
      title: '5. Güven Etiketleri & Karar Eşikleri',
      summary: 'Basketbol maç içi canlı skor ve çeyrek istatistikleri için güven rozetleri ve ONAY/PAS mekanizması.',
    },
  ];

  const modules = sportTab === 'football' ? footballModules : basketballModules;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#1A1D24]"
      role="dialog"
      aria-modal="true"
      aria-label="Analiz Ayarları"
    >
      {/* Header */}
      <header className="sticky top-0 z-15 flex flex-col border-b border-[#2E3442] bg-[#1A1D24] px-4 pt-3.5 pb-3 pt-safe space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">Ayarlar</h2>
            <p className="text-xs text-slate-400">Canlı maç analiz modülleri · AI sohbetle güncellenebilir</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Ayarları kapat"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#323846] bg-[#222630] text-slate-200 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upper Sport Switch Tabs: ⚽ Futbol / 🏀 Basketbol */}
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              {id: 'football', label: '⚽ Futbol'},
              {id: 'basketball', label: '🏀 Basketbol'},
            ] as const
          ).map((b) => {
            const active = sportTab === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSportTab(b.id)}
                className={`min-h-[38px] rounded-xl border text-xs font-bold transition-all ${
                  active
                    ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0F172A] shadow-sm'
                    : 'border-[#323846] bg-[#222630] text-slate-300 hover:text-white'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-10">
        <div className="mx-auto max-w-2xl space-y-3">
          {sportTab === 'basketball' && (
            <div className="rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3.5 text-center text-xs text-[#F59E0B] font-medium">
              Basketbol kuralları yakında eklenecek — modül altyapısı hazır
            </div>
          )}

          {modules.map((mod) => {
            const isExpanded = expandedId === mod.id;
            return (
              <div
                key={mod.id}
                className="rounded-2xl border border-[#323846] bg-[#222630] overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleExpand(mod.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpand(mod.id);
                    }
                  }}
                  className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3.5 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-white leading-snug">
                      {mod.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {sportTab === 'football' && 'toggleKey' in mod && mod.toggleKey && (
                      <ToggleSwitch
                        checked={Boolean(settings[mod.toggleKey as keyof AnalysisRuleSettings])}
                        label={mod.title}
                        onChange={(checked) => {
                          const k = mod.toggleKey as keyof AnalysisRuleSettings;
                          onUpdateSettings({
                            ...settings,
                            [k]: checked,
                          });
                        }}
                      />
                    )}
                    <span className="text-slate-400" aria-hidden="true">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#2E3442] bg-[#1E222B] px-4 py-3 text-xs leading-relaxed text-slate-300 tabular-nums">
                    {mod.summary}
                  </div>
                )}
              </div>
            );
          })}

           <div className="pt-3 space-y-2.5">
            <PWAInstallButton variant="full" />

            {sportTab === 'football' ? (
              <button
                type="button"
                onClick={onResetSettings}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-[#323846] bg-[#222630] px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-[#DB372D]/60 hover:text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tüm Kuralları Varsayılana Sıfırla</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => alert('Basketbol kuralları sıfırlandı.')}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-[#323846] bg-[#222630] px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-[#F59E0B]/60 hover:text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Basketbol Kurallarını Sıfırla</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

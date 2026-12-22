import {useCallback, useEffect, useState} from 'react';
import {SplashScreen} from './components/SplashScreen.tsx';
import {BottomNav} from './components/BottomNav.tsx';
import {HomeView} from './components/HomeView.tsx';
import {RadarView} from './components/RadarView.tsx';
import {MatchesView} from './components/MatchesView.tsx';
import {AIAnalyzeView} from './components/AIAnalyzeView.tsx';
import {CouponsView} from './components/CouponsView.tsx';
import {SettingsModal} from './components/SettingsModal.tsx';
import {OfflineIndicator} from './components/PWAInstall.tsx';
import {DEFAULT_RULE_SETTINGS} from './lib/rulebook.ts';
import {pruneTranslationCache} from './lib/bulletinTranslate.ts';
import type {
  AnalysisResult,
  AnalysisRuleSettings,
  BulletinCache,
  BulletinDayKey,
  ChatMessage,
  CouponStatus,
  LiveMatch,
  SportType,
  TabId,
} from './types.ts';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

interface PinnedRecord {
  id: string;
  pinnedAt: number;
}

const STORAGE_KEYS = {
  rules: 'nihai_karar_rules_v1',
  coupons: 'nihai_karar_coupons_v1',
  followed: 'nihai_karar_followed_v1',
  passed: 'nihai_karar_passed_v1',
  chat: 'nihai_karar_chat_v1',
  sport: 'nihai_karar_sport_v1',
  bulletin: 'nihai_karar_bulletin_v2',
  pinnedBulletin: 'nihai_karar_pinned_bulletin_v1',
  pinnedLive: 'nihai_karar_pinned_live_v1',
  liveAnalyses: 'nihai_karar_live_analyses_v1',
};

function getTodayIstanbulKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readValidPinnedRecords(key: string, maxAgeMs = THREE_DAYS_MS): PinnedRecord[] {
  const now = Date.now();
  const raw = readStorage<Array<string | PinnedRecord>>(key, []);
  if (!Array.isArray(raw)) return [];
  const valid: PinnedRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && item) {
      if (!seen.has(item)) {
        seen.add(item);
        valid.push({id: item, pinnedAt: now});
      }
    } else if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
      const pinnedAt = typeof item.pinnedAt === 'number' && Number.isFinite(item.pinnedAt) ? item.pinnedAt : now;
      if (now - pinnedAt <= maxAgeMs && !seen.has(item.id)) {
        seen.add(item.id);
        valid.push({id: item.id, pinnedAt});
      }
    }
  }
  return valid;
}

function pruneBulletinCache(
  raw: Partial<Record<BulletinDayKey, BulletinCache>>
): Partial<Record<BulletinDayKey, BulletinCache>> {
  const now = Date.now();
  const todayKey = getTodayIstanbulKey();
  const next: Partial<Record<BulletinDayKey, BulletinCache>> = {};
  for (const [k, entry] of Object.entries(raw) as Array<[BulletinDayKey, BulletinCache | undefined]>) {
    if (!entry) continue;
    const fetchedAtMs = entry.fetchedAt ? new Date(entry.fetchedAt).getTime() : 0;
    if (fetchedAtMs && now - fetchedAtMs > THREE_DAYS_MS) continue;
    if (k === 'today' && entry.dateKey !== todayKey) continue;
    next[k] = entry;
  }
  return next;
}

function pruneLiveAnalysesCache(
  raw: Record<string, AnalysisResult[]>
): Record<string, AnalysisResult[]> {
  const now = Date.now();
  const next: Record<string, AnalysisResult[]> = {};
  for (const [matchId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const fresh = list.filter((a) => {
      const ts = a?.createdAt ? new Date(a.createdAt).getTime() : now;
      return !ts || now - ts <= THREE_DAYS_MS;
    });
    if (fresh.length > 0) {
      next[matchId] = fresh;
    }
  }
  return next;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [selectedSport, setSelectedSport] = useState<SportType>(() =>
    readStorage<SportType>(STORAGE_KEYS.sport, 'football')
  );

  const [ruleSettings, setRuleSettings] = useState<AnalysisRuleSettings>(() => {
    const saved = readStorage<Partial<AnalysisRuleSettings> | null>(STORAGE_KEYS.rules, null);
    if (!saved) return DEFAULT_RULE_SETTINGS;
    return {
      ...DEFAULT_RULE_SETTINGS,
      ...saved,
      leagueThresholds: {
        ...DEFAULT_RULE_SETTINGS.leagueThresholds,
        ...(saved.leagueThresholds ?? {}),
      },
    };
  });

  const [coupons, setCoupons] = useState<AnalysisResult[]>(() =>
    readStorage<AnalysisResult[]>(STORAGE_KEYS.coupons, [])
  );

  const [followedIds, setFollowedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.followed, [])
  );

  const [passedIds, setPassedIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.passed, [])
  );

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(STORAGE_KEYS.chat, []).map((m) => ({
      ...m,
      imagePreviewUrl: undefined,
      imageUrls: undefined,
    }))
  );

  const [toastText, setToastText] = useState<string | null>(null);

  const [bulletinDayKey, setBulletinDayKey] = useState<BulletinDayKey>('today');
  const [bulletinByDay, setBulletinByDay] = useState<Partial<Record<BulletinDayKey, BulletinCache>>>(() =>
    pruneBulletinCache(readStorage<Partial<Record<BulletinDayKey, BulletinCache>>>(STORAGE_KEYS.bulletin, {}))
  );
  const [pinnedBulletinRecords, setPinnedBulletinRecords] = useState<PinnedRecord[]>(() =>
    readValidPinnedRecords(STORAGE_KEYS.pinnedBulletin)
  );
  const [isBulletinLoading, setIsBulletinLoading] = useState(false);
  const [bulletinError, setBulletinError] = useState<string | null>(null);

  const [pinnedLiveRecords, setPinnedLiveRecords] = useState<PinnedRecord[]>(() =>
    readValidPinnedRecords(STORAGE_KEYS.pinnedLive)
  );
  const [liveAnalysesByMatchId, setLiveAnalysesByMatchId] = useState<Record<string, AnalysisResult[]>>(() =>
    pruneLiveAnalysesCache(readStorage<Record<string, AnalysisResult[]>>(STORAGE_KEYS.liveAnalyses, {}))
  );
  interface PendingOddSelection {
    match: BulletinMatch;
    oddKey: string;
    oddLabel: string;
    oddVal: string;
  }
  const [pendingOddChoice, setPendingOddChoice] = useState<PendingOddSelection | null>(null);

  const handleConfirmOddChoice = useCallback(() => {
    if (!pendingOddChoice) return;
    const {match, oddLabel, oddVal} = pendingOddChoice;
    const newAnalysis: AnalysisResult = {
      id: `odd-choice-${match.id}-${Date.now()}`,
      createdAt: new Date().toISOString(),
      sport: match.sport,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      league: match.league,
      score: match.homeScore !== undefined ? `${match.homeScore}-${match.awayScore}` : '0-0',
      minute: match.state === 'in' ? 45 : 0,
      isDerby: Boolean(match.isDerby),
      penaltyStripped: false,
      homeGP: 75,
      awayGP: 75,
      matchGP: 75,
      matchQuality: 'Yüksek',
      finishing: 'Yüksek',
      momentum: 'Yüksek',
      pressureLabel: 'Orta Baskı',
      isTripleHigh: false,
      optaLabel: 'Opta',
      optaPct: 60,
      systemPct: 65,
      systemColorHex: '#1A73E8',
      effectiveLeagueBar: 55,
      requiredMatchGP: 75,
      requiredTeamGP: 75,
      requiredOpta: 50,
      gpRescueApplied: 0,
      decision: 'ONAY',
      decisionReason: `Oran tercihi: ${oddLabel} (${oddVal})`,
      confidence: 'YÜKSEK GÜVEN',
      isTopCandidate: true,
      yellowWarning: null,
      failedMetrics: [],
      line1: `${match.homeTeam} vs ${match.awayTeam} — ${oddLabel} @ ${oddVal}`,
      line2: `Seçilen Tercih: ${oddLabel} Oran: ${oddVal}`,
      line3: `Lig: ${match.league}`,
      line4: `Piyasa Oranı Seçimi Kupona Eklendi`,
      line5: `Sistem Kararı: ✅ ONAY — ${oddLabel} @ ${oddVal}`,
      couponStatus: 'pending',
      rawInputSummary: `${match.homeTeam} vs ${match.awayTeam} Oran Tercihi`,
      selectedChoice: {
        label: oddLabel,
        odds: oddVal,
      },
    };

    handleSaveAnalyses([newAnalysis]);
    setPendingOddChoice(null);
    showToast('Kupona eklendi');
  }, [pendingOddChoice, handleSaveAnalyses, showToast]);

  // Automatic live score settlement for pending coupons
  useEffect(() => {
    const pendingCoupons = coupons.filter((c) => c.couponStatus === 'pending');
    if (pendingCoupons.length === 0) return;

    const checkSettlement = async () => {
      try {
        const resp = await fetch('/api/live-scores');
        const data = (await resp.json()) as {matches?: LiveMatch[]};
        const liveList = Array.isArray(data.matches) ? data.matches : [];
        if (liveList.length === 0) return;

        for (const c of pendingCoupons) {
          const matchName = c.homeTeam?.toLowerCase() || '';
          const found = liveList.find(
            (lm) =>
              lm.homeTeam.toLowerCase().includes(matchName) ||
              matchName.includes(lm.homeTeam.toLowerCase())
          );
          if (!found) continue;

          const totalGoals = found.homeScore + found.awayScore;
          const choiceLabel = c.selectedChoice?.label || '';
          let resolvedStatus: 'won' | 'lost' | null = null;

          if (found.state === 'post' || found.state === 'in') {
            if (choiceLabel.toLowerCase().includes('üst') || choiceLabel.toLowerCase().includes('over')) {
              if (totalGoals >= 3) resolvedStatus = 'won';
              else if (found.state === 'post' && totalGoals < 3) resolvedStatus = 'lost';
            } else if (choiceLabel.toLowerCase().includes('alt') || choiceLabel.toLowerCase().includes('under')) {
              if (found.state === 'post' && totalGoals < 3) resolvedStatus = 'won';
              else if (totalGoals >= 3) resolvedStatus = 'lost';
            } else if (choiceLabel === 'MS 1') {
              if (found.state === 'post') {
                if (found.homeScore > found.awayScore) resolvedStatus = 'won';
                else resolvedStatus = 'lost';
              }
            } else if (choiceLabel === 'MS 2') {
              if (found.state === 'post') {
                if (found.awayScore > found.homeScore) resolvedStatus = 'won';
                else resolvedStatus = 'lost';
              }
            } else if (choiceLabel === 'MS X') {
              if (found.state === 'post') {
                if (found.homeScore === found.awayScore) resolvedStatus = 'won';
                else resolvedStatus = 'lost';
              }
            }
          }

          if (resolvedStatus) {
            handleUpdateCouponStatus(c.id, resolvedStatus);
          }
        }
      } catch {
        // ignore
      }
    };

    void checkSettlement();
    const interval = window.setInterval(checkSettlement, 30000);
    return () => window.clearInterval(interval);
  }, [coupons, handleUpdateCouponStatus]);

  const [isReady, setIsReady] = useState(false);

  // Automatic startup cleanup for translation cache, pinned records, and stale caches > 3 days old
  useEffect(() => {
    pruneTranslationCache(THREE_DAYS_MS);
    try {
      window.localStorage.setItem(STORAGE_KEYS.pinnedBulletin, JSON.stringify(pinnedBulletinRecords));
      window.localStorage.setItem(STORAGE_KEYS.pinnedLive, JSON.stringify(pinnedLiveRecords));
      window.localStorage.setItem(STORAGE_KEYS.bulletin, JSON.stringify(bulletinByDay));
      window.localStorage.setItem(STORAGE_KEYS.liveAnalyses, JSON.stringify(liveAnalysesByMatchId));
    } catch {
      // ignore quota errors
    }
    const t = window.setTimeout(() => setIsReady(true), 40);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
  }, []);

  useEffect(() => {
    if (!toastText) return;
    const t = window.setTimeout(() => setToastText(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastText]);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.rules, JSON.stringify(ruleSettings));
    } catch {
      // ignore quota errors
    }
  }, [ruleSettings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.coupons, JSON.stringify(coupons));
    } catch {
      // ignore quota errors
    }
  }, [coupons]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.followed, JSON.stringify(followedIds));
    } catch {
      // ignore
    }
  }, [followedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.passed, JSON.stringify(passedIds));
    } catch {
      // ignore
    }
  }, [passedIds]);

  useEffect(() => {
    try {
      // Keep text messages persisted; avoid exceeding storage quota with giant base64 image previews
      const compact = chatMessages.slice(-40).map((m) => ({
        ...m,
        imagePreviewUrl: undefined,
        imageUrls: undefined,
      }));
      window.localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }, [chatMessages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.pinnedLive, JSON.stringify(pinnedLiveRecords));
    } catch {
      // ignore
    }
  }, [pinnedLiveRecords]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.liveAnalyses, JSON.stringify(liveAnalysesByMatchId));
    } catch {
      // ignore
    }
  }, [liveAnalysesByMatchId]);

  const handleClearChatMessageImages = useCallback((messageId: string) => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              imagePreviewUrl: undefined,
              imageUrls: undefined,
            }
          : m
      )
    );
  }, []);

  const handleDeleteChatMessage = useCallback((messageId: string, analysisId?: string) => {
    setChatMessages((prev) => {
      if (!analysisId) {
        return prev.filter((m) => m.id !== messageId);
      }
      return prev
        .map((m) => {
          if (m.id !== messageId) return m;
          if (!m.analyses) return m;
          const updated = m.analyses.filter((a) => a.id !== analysisId);
          return updated.length > 0 ? {...m, analyses: updated} : null;
        })
        .filter((m): m is ChatMessage => m !== null);
    });
    showToast('Sohbetten silindi');
  }, [showToast]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.sport, JSON.stringify(selectedSport));
    } catch {
      // ignore
    }
  }, [selectedSport]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.pinnedBulletin, JSON.stringify(pinnedBulletinRecords));
    } catch {
      // ignore
    }
  }, [pinnedBulletinRecords]);

  const fetchBulletin = useCallback(
    async (dayKey: BulletinDayKey, forceRefresh = false) => {
      setIsBulletinLoading(true);
      setBulletinError(null);
      try {
        const res = await fetch('/api/bulletin', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({dayKey, forceRefresh}),
        });
        const data = (await res.json()) as Partial<BulletinCache> & {error?: string};
        if (!res.ok || data.error) {
          setBulletinError(data.error || 'Bülten verileri alınamadı.');
          return;
        }
        const cache: BulletinCache = {
          dayKey,
          dateKey: data.dateKey || getTodayIstanbulKey(),
          dateLabel: data.dateLabel || '',
          matches: Array.isArray(data.matches) ? data.matches : [],
          sources: Array.isArray(data.sources) ? data.sources : [],
          fetchedAt: data.fetchedAt || new Date().toISOString(),
        };
        setBulletinByDay((prev) => {
          const next = {...prev, [dayKey]: cache};
          try {
            window.localStorage.setItem(STORAGE_KEYS.bulletin, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        if (forceRefresh) {
          showToast('Bülten güncellendi');
        }
      } catch {
        setBulletinError('İnternet bağlantısı kurulamadı. Lütfen tekrar deneyin.');
      } finally {
        setIsBulletinLoading(false);
      }
    },
    [showToast]
  );

  // Automatically fetch selected day's real matches when Bülten tab opens or day changes
  useEffect(() => {
    if (activeTab !== 'matches') return;
    if (!bulletinByDay[bulletinDayKey] && !isBulletinLoading && !bulletinError) {
      void fetchBulletin(bulletinDayKey, false);
    }
  }, [activeTab, bulletinDayKey, bulletinByDay, isBulletinLoading, bulletinError, fetchBulletin]);

  const handleUpdateRuleSettings = useCallback(
    (next: AnalysisRuleSettings) => {
      setRuleSettings(next);
      showToast('Ayarlar kalıcı olarak güncellendi');
    },
    [showToast]
  );

  const handleResetRuleSettings = useCallback(() => {
    setRuleSettings({
      ...DEFAULT_RULE_SETTINGS,
      leagueThresholds: {...DEFAULT_RULE_SETTINGS.leagueThresholds},
    });
    showToast('Tüm kurallar varsayılana sıfırlandı');
  }, [showToast]);

  const handleSaveAnalyses = useCallback(
    (results: AnalysisResult[]) => {
      setCoupons((prev) => [...results, ...prev]);
      showToast(
        results.length === 1
          ? 'Analiz Kuponlar sekmesine kaydedildi'
          : `${results.length} analiz Kuponlar sekmesine kaydedildi`
      );
    },
    [showToast]
  );

  const handleUpdateCouponStatus = useCallback(
    (id: string, status: CouponStatus) => {
      setCoupons((prev) => prev.map((c) => (c.id === id ? {...c, couponStatus: status} : c)));
      showToast(
        status === 'won'
          ? 'Tutan sekmesine taşındı'
          : status === 'lost'
          ? 'Tutmayan sekmesine taşındı'
          : 'Pas sekmesine taşındı'
      );
    },
    [showToast]
  );

  const handleDeleteCoupon = useCallback(
    (id: string) => {
      setCoupons((prev) => prev.filter((c) => c.id !== id));
      showToast('Kupon silindi');
    },
    [showToast]
  );

  const handleUpdateAnalysis = useCallback(
    (updated: AnalysisResult) => {
      setCoupons((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setChatMessages((prev) =>
        prev.map((m) =>
          m.analyses
            ? {...m, analyses: m.analyses.map((a) => (a.id === updated.id ? updated : a))}
            : m
        )
      );
      setLiveAnalysesByMatchId((prev) => {
        let changed = false;
        const next: Record<string, AnalysisResult[]> = {};
        for (const [mId, list] of Object.entries(prev)) {
          if (list.some((a) => a.id === updated.id)) {
            changed = true;
            next[mId] = list.map((a) => (a.id === updated.id ? updated : a));
          } else {
            next[mId] = list;
          }
        }
        return changed ? next : prev;
      });
      showToast('Analiz verileri yeniden hesaplandı');
    },
    [showToast]
  );

  const handleTogglePinLiveMatch = useCallback((matchId: string) => {
    setPinnedLiveRecords((prev) =>
      prev.some((r) => r.id === matchId)
        ? prev.filter((r) => r.id !== matchId)
        : [{id: matchId, pinnedAt: Date.now()}, ...prev]
    );
  }, []);

  const handleAddLiveMatchAnalyses = useCallback(
    (matchId: string, results: AnalysisResult[]) => {
      setLiveAnalysesByMatchId((prev) => ({
        ...prev,
        [matchId]: [...(prev[matchId] ?? []), ...results],
      }));
      handleSaveAnalyses(results);
    },
    [handleSaveAnalyses]
  );

  const handleDeleteLiveMatchAnalysis = useCallback(
    (matchId: string, analysisId: string) => {
      setLiveAnalysesByMatchId((prev) => {
        const current = prev[matchId] ?? [];
        const nextList = current.filter((a) => a.id !== analysisId);
        if (nextList.length === 0) {
          const copy = {...prev};
          delete copy[matchId];
          return copy;
        }
        return {...prev, [matchId]: nextList};
      });
      showToast('Analiz silindi');
    },
    [showToast]
  );

  const handleSyncLiveMatches = useCallback((latestMatches: LiveMatch[]) => {
    setSelectedLiveMatch((prev) => {
      if (!prev) return null;
      const updated = latestMatches.find((m) => m.id === prev.id);
      return updated ?? prev;
    });
  }, []);

  const handleToggleFollow = useCallback((id: string) => {
    setFollowedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handlePassBulletinMatch = useCallback(
    (id: string) => {
      setPassedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      showToast('Maç gizlendi');
    },
    [showToast]
  );

  const handleTogglePinBulletinMatch = useCallback((matchId: string) => {
    setPinnedBulletinRecords((prev) =>
      prev.some((r) => r.id === matchId)
        ? prev.filter((r) => r.id !== matchId)
        : [{id: matchId, pinnedAt: Date.now()}, ...prev]
    );
  }, []);

  const handleChangeBulletinDay = useCallback(
    (nextDay: BulletinDayKey) => {
      setBulletinError(null);
      setBulletinDayKey(nextDay);
    },
    []
  );

  const pendingCouponCount = coupons.filter((c) => c.couponStatus === 'pending').length;
  const activeBulletin = bulletinByDay[bulletinDayKey];
  const pinnedBulletinIds = pinnedBulletinRecords.map((r) => r.id);
  const pinnedLiveIds = pinnedLiveRecords.map((r) => r.id);

  if (!isReady) {
    return <div className="min-h-[100dvh] bg-[#1A1D24]" />;
  }

  return (
    <div className="min-h-[100dvh] bg-[#1A1D24] text-white">
      <OfflineIndicator />

      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      <div className="min-h-[100dvh] flex flex-col">
        {activeTab === 'home' && (
          <HomeView
            selectedSport={selectedSport}
            onSelectSport={setSelectedSport}
            coupons={coupons}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onStartQuickAnalysis={() => setActiveTab('ai')}
          />
        )}

        {activeTab === 'radar' && (
          <RadarView
            isActive={activeTab === 'radar'}
            ruleSettings={ruleSettings}
            onSaveCoupon={handleSaveAnalyses}
            onOpenMatch={(match) => {
              // Open match modal or navigate
            }}
          />
        )}

        {activeTab === 'matches' && (
          <MatchesView
            isActive={activeTab === 'matches'}
            pinnedIds={pinnedBulletinIds}
            onTogglePin={handleTogglePinBulletinMatch}
            bulletinByDay={bulletinByDay}
            onFetchBulletin={fetchBulletin}
            isBulletinLoading={isBulletinLoading}
            bulletinError={bulletinError}
            onSelectOddChoice={(match, key, label, val) => {
              setPendingOddChoice({match, oddKey: key, oddLabel: label, oddVal: val});
            }}
          />
        )}

        {activeTab === 'ai' && (
          <AIAnalyzeView
            messages={chatMessages}
            onAddMessage={(msg) => setChatMessages((prev) => [...prev, msg])}
            onClearMessageImages={handleClearChatMessageImages}
            onClearChat={() => setChatMessages([])}
            onDeleteMessage={handleDeleteChatMessage}
            onSaveAnalyses={handleSaveAnalyses}
            onUpdateAnalysis={handleUpdateAnalysis}
            ruleSettings={ruleSettings}
            onUpdateRuleSettings={handleUpdateRuleSettings}
          />
        )}

        {activeTab === 'coupons' && (
          <CouponsView
            coupons={coupons}
            ruleSettings={ruleSettings}
            onUpdateStatus={handleUpdateCouponStatus}
            onUpdateAnalysis={handleUpdateAnalysis}
            onDeleteCoupon={handleDeleteCoupon}
          />
        )}
      </div>

      {pendingOddChoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#F5B800]/50 bg-[#1E293B] p-5 text-white shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-[#F5B800]">Kupona Eklensin mi?</h3>
              <p className="text-xs text-slate-300">
                {pendingOddChoice.match.homeTeam} vs {pendingOddChoice.match.awayTeam}
              </p>
            </div>
            <div className="rounded-xl bg-[#0F172A] border border-slate-800 p-3 text-center space-y-1">
              <p className="text-xs text-slate-400">Seçilen Tercih & Oran</p>
              <p className="text-sm font-extrabold text-[#F5B800]">
                {pendingOddChoice.oddLabel} @ {pendingOddChoice.oddVal}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingOddChoice(null)}
                className="py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition-colors"
              >
                Pas
              </button>
              <button
                type="button"
                onClick={handleConfirmOddChoice}
                className="py-2.5 rounded-xl bg-[#F5B800] text-[#0F172A] text-xs font-extrabold hover:bg-[#F5B800]/90 transition-colors shadow-lg shadow-[#F5B800]/20"
              >
                Onay
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Toast notification */}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#F5B800]/50 bg-[#222630] px-4 py-2 text-xs font-semibold text-white shadow-2xl whitespace-nowrap"
        >
          {toastText}
        </div>
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={(tab) => setActiveTab(tab)}
        pendingCouponCount={pendingCouponCount}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={ruleSettings}
        onUpdateSettings={handleUpdateRuleSettings}
        onResetSettings={handleResetRuleSettings}
      />
    </div>
  );
}

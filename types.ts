export type SportType = 'football' | 'basketball';
export type TabId = 'home' | 'radar' | 'matches' | 'ai' | 'coupons';
export type CouponStatus = 'pending' | 'won' | 'lost' | 'pass';
export type MomentumLevel = 'Yüksek' | 'Orta' | 'Düşük-Düz';
export type FinishingLevel = 'Yüksek' | 'Orta' | 'Kötü';
export type QualityLevel = 'Yüksek' | 'Orta' | 'Kalitesiz';
export type DecisionType = 'ONAY' | 'PAS' | 'BEKLE';
export type ConfidenceLabel = 'ULTRA GÜVEN' | 'YÜKSEK GÜVEN' | null;

export interface LeagueThresholdMap {
  tier1: number; // PL, LaLiga, Bundesliga, ŞL, AL (default 55)
  tier2: number; // Serie A (default 56)
  tier3: number; // Ligue 1, Konferans Ligi (default 57)
  tier4: number; // Eredivisie, Liga Portugal, Championship, 2. Bundesliga (default 62)
  tier5: number; // Belçika, Süper Lig, İskoçya, İsviçre, Avusturya, Norveç (default 63)
  tier6: number; // Hollanda Eerste Divisie (default 65)
  tier7: number; // LaLiga 2 ve Yerel Kupalar (default 66)
  tier8: number; // Serie B, Ligue 2 (default 67)
  tier9: number; // Diğer Tüm 2. Ligler ve Alt Ligler (default 68)
}

export interface AnalysisRuleSettings {
  // Toggleable modules (2, 6, 7)
  enableFieldTags: boolean; // Module 2: Saha Etiketleri
  enableLateWindowFlexibility: boolean; // Module 6: Geç Pencere & Üçlü Kalite Esnekliği
  enableConfidenceAndWarnings: boolean; // Module 7: Güven Etiketleri ve Sarı Uyarı

  // Module 1: Oyun Gücü weights & ceilings
  gpWeightXg: number; // 0.40
  gpWeightSot: number; // 0.25
  gpWeightBigChance: number; // 0.20
  gpWeightRcsShots: number; // 0.15
  gpMinProjectionMinute: number; // 18

  // Module 3: Opta Poisson & System %
  secondHalfMultiplier: number; // 1.18
  systemPressureWeightMatch: number; // 0.65
  systemPressureWeightTeam: number; // 0.35

  // Module 4: Lig Kalite Barajları
  leagueThresholds: LeagueThresholdMap;
  lateWindowLeagueDiscount: number; // 8

  // Module 5: Zaman Pencereleri ve Onay Eşikleri
  htWindowStart: number; // 18
  htWindowEnd: number; // 33
  htMatchGP: number; // 81
  htMatchOpta: number; // 58
  htTeamGP: number; // 79
  htTeamOpta: number; // 54

  ftEarlyStart: number; // 65
  ftEarlyEnd: number; // 77
  ftEarlyMatchGP: number; // 77
  ftEarlyMatchOpta: number; // 54
  ftEarlyTeamGP: number; // 75
  ftEarlyTeamOpta: number; // 50

  ftLateStart: number; // 78
  ftLateEnd: number; // 85
  ftLateMatchGP: number; // 80
  ftLateTeamGP: number; // 77
  ftLateOpta: number; // 42

  // Module 6: Triple high quality parameters
  tripleQualityLeagueTolerance: number; // 3
  tripleAttackingOptaEarly: number; // 48
  tripleAttackingOptaLate: number; // 36
  tripleOtherOptaEarly: number; // 50
  tripleOtherOptaLate: number; // 38
  maxGpRescuePoints: number; // 5

  // Module 7: Yellow warning GP threshold
  yellowWarningTeamGP: number; // 90
}

export interface TeamHalfStats {
  goals: number;
  xg: number | null;
  shotsOnTarget: number;
  totalShots: number;
  bigChances: number | null;
  boxTouches: number | null; // RCS
  hasPenalty: boolean;
}

export interface MatchRawStats {
  homeTeam: string;
  awayTeam: string;
  league: string;
  minute: number;
  homeScore: number;
  awayScore: number;
  isDerby?: boolean;
  isHalfTime?: boolean;
  momentum: MomentumLevel;
  momentumPeakLast10?: boolean;
  pressureSummary?: string; // e.g., "Karşılıklı yüksek baskı"
  statsPeriod?: '1H' | '2H' | 'ALL';
  home: TeamHalfStats;
  away: TeamHalfStats;
}

export interface AnalysisFailureFlag {
  metric: 'matchGP' | 'teamGP' | 'opta' | 'systemPct' | 'tripleQuality' | 'window';
  label: string;
}

export interface AnalysisResult {
  id: string;
  createdAt: string;
  sport: SportType;
  homeTeam: string;
  awayTeam: string;
  league: string;
  score: string;
  minute: number;
  isDerby: boolean;
  penaltyStripped: boolean;
  homeGP: number;
  awayGP: number;
  matchGP: number;
  matchQuality: QualityLevel;
  finishing: FinishingLevel;
  momentum: MomentumLevel;
  pressureLabel: string;
  isTripleHigh: boolean;
  optaLabel: 'İY Opta' | 'Opta';
  optaPct: number;
  systemPct: number;
  systemColorHex: string;
  effectiveLeagueBar: number;
  requiredMatchGP: number | null;
  requiredTeamGP: number | null;
  requiredOpta: number | null;
  gpRescueApplied: number;
  decision: DecisionType;
  decisionReason: string;
  confidence: ConfidenceLabel;
  isTopCandidate: boolean;
  yellowWarning: string | null;
  failedMetrics: AnalysisFailureFlag['metric'][];
  line1: string;
  line2: string;
  line3: string;
  line4: string;
  line5: string;
  htmlOutput?: string;
  rawStats?: MatchRawStats;
  couponStatus: CouponStatus;
  rawInputSummary?: string;
  selectedChoice?: {
    label: string;
    odds: string;
  };
}

export type BulletinDayKey = 'yesterday' | 'today' | 'tomorrow';

export interface BulletinOdds {
  ms1: string | null;
  msX: string | null;
  ms2: string | null;
  under25: string | null;
  over25: string | null;
  totalLine: number | null;
  underLabel: string;
  overLabel: string;
  spread?: string | null;
  provider?: string | null;
  openMs1?: string | null;
  openMsX?: string | null;
  openMs2?: string | null;
  openUnder?: string | null;
  openOver?: string | null;
  homeSpreadLine?: string | null;
  homeSpreadOdds?: string | null;
  awaySpreadLine?: string | null;
  awaySpreadOdds?: string | null;
  openHomeSpreadLine?: string | null;
  openHomeSpreadOdds?: string | null;
  openAwaySpreadLine?: string | null;
  openAwaySpreadOdds?: string | null;
  firstHalfMs1?: string | null;
  firstHalfMsX?: string | null;
  firstHalfMs2?: string | null;
}

export interface BulletinMatch {
  id: string;
  sport: SportType;
  league: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeScore?: number;
  awayScore?: number;
  state?: 'pre' | 'in' | 'post';
  odds?: BulletinOdds;
  aiComment?: string;
  isDerby?: boolean;
  sportPath?: string;
  eventId?: string;
  kickoffMs?: number;
  statusDetail?: string;
}

export interface BulletinSource {
  url: string;
  title?: string;
}

export interface BulletinMissingPlayer {
  name: string;
  reason: 'injury' | 'suspended';
  detail?: string;
}

export interface BulletinTeamLineup {
  status: 'confirmed' | 'probable';
  keyPlayers: string[];
  missingPlayers: BulletinMissingPlayer[];
}

export interface BulletinPreAnalysis {
  matchId: string;
  timeBadge: string;
  lineupStatusLabel: string;
  homeLineup: BulletinTeamLineup;
  awayLineup: BulletinTeamLineup;
  marketAnalysis: {
    oddsMovement: string;
    favorite: string;
    goalExpectancy: string;
    scoreOutOf10: number;
  };
  formTactics: {
    recentForm: string;
    tacticalNote: string;
    scoreOutOf10: number;
  };
  aiSynthesis: string;
  sources?: BulletinSource[];
  usedGoogleSearch?: boolean;
  generatedAt: string;
}

export interface BulletinCache {
  dayKey?: BulletinDayKey;
  dateKey: string;
  dateLabel: string;
  matches: BulletinMatch[];
  sources: BulletinSource[];
  fetchedAt: string;
}

export interface BulletinStandingRow {
  rank: number;
  teamId?: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  homeRecord?: string;
  awayRecord?: string;
  isMatchTeam?: boolean;
}

export interface BulletinH2HMatch {
  id: string;
  dateLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  league?: string;
}

export interface BulletinFormMatch {
  id: string;
  dateLabel: string;
  opponent: string;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  result: 'G' | 'B' | 'M';
  league?: string;
}

export interface BulletinLineupPlayer {
  name: string;
  jersey?: string;
  position?: string;
  starter: boolean;
  subbedIn?: boolean;
  subbedOut?: boolean;
  statsSummary?: string;
}

export interface BulletinInjuryItem {
  name: string;
  status: string;
  detail?: string;
}

export interface BulletinCornersCardsAvg {
  sampleCount: number;
  avgCornersFor: number | null;
  avgCornersAgainst: number | null;
  avgYellowCards: number | null;
  avgRedCards: number | null;
  avgFouls: number | null;
  avgRebounds?: number | null;
  avgTurnovers?: number | null;
}

export interface BulletinTranslatedArticle {
  id: string;
  headline: string;
  summary: string;
  author: string;
  publishedAt?: string;
  url?: string;
  headlineTranslated?: boolean;
  summaryTranslated?: boolean;
}

export interface BulletinLast5TeamSummary {
  teamName: string;
  matchCount: number;
  over25Count: number;
  under25Count: number;
  bttsCount: number;
  avgScored: number;
  avgConceded: number;
  wins: number;
  draws: number;
  losses: number;
  bullets: string[];
}

export interface BulletinMatchDetail {
  matchId: string;
  odds: BulletinOdds;
  standingsTitle: string;
  standings: BulletinStandingRow[];
  homeSplit?: BulletinStandingRow | null;
  awaySplit?: BulletinStandingRow | null;
  h2h: BulletinH2HMatch[];
  homeForm: BulletinFormMatch[];
  awayForm: BulletinFormMatch[];
  lineups: {
    hasConfirmed: boolean;
    homeFormation?: string;
    awayFormation?: string;
    homePlayers: BulletinLineupPlayer[];
    awayPlayers: BulletinLineupPlayer[];
  };
  injuries: {
    home: BulletinInjuryItem[];
    away: BulletinInjuryItem[];
  };
  cornersCards: {
    home: BulletinCornersCardsAvg;
    away: BulletinCornersCardsAvg;
  };
  articles: BulletinTranslatedArticle[];
  last5Summary: {
    home: BulletinLast5TeamSummary;
    away: BulletinLast5TeamSummary;
  };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  imagePreviewUrl?: string;
  imageUrls?: string[];
  imageCount?: number;
  analyses?: AnalysisResult[];
  updatedSettingsNote?: string;
  timestamp: string;
  isError?: boolean;
}

export interface LiveMatch {
  id: string;
  eventId: string;
  sport: SportType;
  sportPath: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  state: 'pre' | 'in' | 'post';
  clockDisplay: string;
  kickoffMs: number;
  kickoffTime: string;
}


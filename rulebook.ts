import type {
  AnalysisFailureFlag,
  AnalysisResult,
  AnalysisRuleSettings,
  ConfidenceLabel,
  DecisionType,
  FinishingLevel,
  MatchRawStats,
  QualityLevel,
  TeamHalfStats,
} from '../types.ts';

export const DEFAULT_RULE_SETTINGS: AnalysisRuleSettings = {
  enableFieldTags: true,
  enableLateWindowFlexibility: true,
  enableConfidenceAndWarnings: true,

  gpWeightXg: 0.40,
  gpWeightSot: 0.25,
  gpWeightBigChance: 0.20,
  gpWeightRcsShots: 0.15,
  gpMinProjectionMinute: 18,

  secondHalfMultiplier: 1.18,
  systemPressureWeightMatch: 0.65,
  systemPressureWeightTeam: 0.35,

  leagueThresholds: {
    tier1: 55,
    tier2: 56,
    tier3: 57,
    tier4: 62,
    tier5: 63,
    tier6: 65,
    tier7: 66,
    tier8: 67,
    tier9: 68,
  },
  lateWindowLeagueDiscount: 8,

  htWindowStart: 18,
  htWindowEnd: 33,
  htMatchGP: 81,
  htMatchOpta: 58,
  htTeamGP: 79,
  htTeamOpta: 54,

  ftEarlyStart: 65,
  ftEarlyEnd: 77,
  ftEarlyMatchGP: 77,
  ftEarlyMatchOpta: 54,
  ftEarlyTeamGP: 75,
  ftEarlyTeamOpta: 50,

  ftLateStart: 78,
  ftLateEnd: 85,
  ftLateMatchGP: 80,
  ftLateTeamGP: 77,
  ftLateOpta: 42,

  tripleQualityLeagueTolerance: 3,
  tripleAttackingOptaEarly: 48,
  tripleAttackingOptaLate: 36,
  tripleOtherOptaEarly: 50,
  tripleOtherOptaLate: 38,
  maxGpRescuePoints: 5,

  yellowWarningTeamGP: 90,
};

export function normalizeLeagueText(league: string): string {
  return league
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

export function getLeagueBaseThreshold(league: string, rules: AnalysisRuleSettings): number {
  const l = normalizeLeagueText(league);
  const t = rules.leagueThresholds;

  // Tier 7 checks first so "laliga 2", "la liga 2", and domestic cups aren't caught by tier 1
  if (
    l.includes('laliga 2') ||
    l.includes('la liga 2') ||
    l.includes('segunda') ||
    l.includes('kupa') ||
    l.includes('cup') ||
    l.includes('copa') ||
    l.includes('pokal') ||
    l.includes('coppa') ||
    l.includes('coupe') ||
    l.includes('beker') ||
    l.includes('taca')
  ) {
    return t.tier7;
  }

  // Tier 8: Serie B, Ligue 2
  if (l.includes('serie b') || l.includes('ligue 2')) {
    return t.tier8;
  }

  // Tier 4: 2. Bundesliga, Eredivisie, Liga Portugal, Championship
  if (
    l.includes('2. bundesliga') ||
    l.includes('2 bundesliga') ||
    l.includes('bundesliga 2') ||
    l.includes('eredivisie') ||
    l.includes('liga portugal') ||
    l.includes('primeira liga') ||
    l.includes('championship')
  ) {
    return t.tier4;
  }

  // Tier 6: Eerste Divisie
  if (l.includes('eerste divisie')) {
    return t.tier6;
  }

  // Tier 5: Belçika Pro League, Süper Lig, İskoçya Premiership, İsviçre Super League, Avusturya Bundesliga, Norveç Eliteserien
  if (
    l.includes('belcika') ||
    l.includes('belgium') ||
    l.includes('pro league') ||
    l.includes('jupiler') ||
    l.includes('super lig') ||
    l.includes('turkiye') ||
    l.includes('turkey') ||
    l.includes('premiership') ||
    l.includes('iskocya') ||
    l.includes('scotland') ||
    l.includes('isvicre') ||
    l.includes('switzerland') ||
    l.includes('super league') ||
    l.includes('avusturya') ||
    l.includes('austria') ||
    l.includes('eliteserien') ||
    l.includes('norvec') ||
    l.includes('norway')
  ) {
    return t.tier5;
  }

  // Tier 1: PL, LaLiga, Bundesliga, ŞL, AL
  if (
    l.includes('premier league') ||
    l === 'pl' ||
    l.includes('ingiltere pl') ||
    l.includes('laliga') ||
    l.includes('la liga') ||
    (l.includes('bundesliga') && !l.includes('2') && !l.includes('avusturya')) ||
    l.includes('sampiyonlar ligi') ||
    l.includes('champions league') ||
    l === 'sl' ||
    l === 'ucl' ||
    l.includes('avrupa ligi') ||
    l.includes('europa league') ||
    l === 'al' ||
    l === 'uel'
  ) {
    return t.tier1;
  }

  // Tier 2: Serie A
  if (l.includes('serie a')) {
    return t.tier2;
  }

  // Tier 3: Ligue 1, Konferans Ligi
  if (
    l.includes('ligue 1') ||
    l.includes('konferans') ||
    l.includes('conference league') ||
    l === 'uecl'
  ) {
    return t.tier3;
  }

  // Default Tier 9: Other 2nd leagues & lower leagues
  return t.tier9;
}

export function isAttackingLeague(league: string): boolean {
  const l = normalizeLeagueText(league);
  if (l.includes('2. bundesliga') || l.includes('2 bundesliga') || l.includes('avusturya')) {
    return false;
  }
  return (
    l.includes('premier league') ||
    l === 'pl' ||
    l.includes('bundesliga') ||
    l.includes('eredivisie') ||
    l.includes('belcika') ||
    l.includes('pro league') ||
    l.includes('jupiler') ||
    l.includes('isvicre') ||
    l.includes('super league') ||
    l.includes('eliteserien') ||
    l.includes('norvec') ||
    l.includes('sampiyonlar ligi') ||
    l.includes('champions league') ||
    l === 'sl' ||
    l === 'ucl' ||
    l.includes('avrupa ligi') ||
    l.includes('europa league') ||
    l === 'al' ||
    l === 'uel'
  );
}

function stripPenalty(team: TeamHalfStats): TeamHalfStats {
  if (!team.hasPenalty) {
    return {...team};
  }
  const hasGoalOrSave = team.shotsOnTarget > 0;
  return {
    ...team,
    xg: team.xg !== null ? Math.max(0, Number((team.xg - 0.78).toFixed(2))) : null,
    totalShots: Math.max(0, team.totalShots - 1),
    shotsOnTarget: hasGoalOrSave ? Math.max(0, team.shotsOnTarget - 1) : team.shotsOnTarget,
    bigChances: team.bigChances !== null ? Math.max(0, team.bigChances - 1) : null,
    boxTouches: team.boxTouches !== null ? Math.max(0, team.boxTouches - 1) : null,
  };
}

function calculateGamePower(params: {
  xg: number;
  shotsOnTarget: number;
  totalShots: number;
  bigChances: number | null;
  boxTouches: number | null;
  projectionFactor: number;
  isMatch: boolean;
  rules: AnalysisRuleSettings;
}): number {
  const {xg, shotsOnTarget, totalShots, bigChances, boxTouches, projectionFactor, isMatch, rules} = params;
  const ceilXg = isMatch ? 1.65 : 1.15;
  const ceilSot = isMatch ? 5.75 : 4.0;
  const ceilBc = isMatch ? 3.25 : 2.25;
  const ceilRcsShots = isMatch ? 32 : 22;

  const projXg = xg * projectionFactor;
  const projSot = shotsOnTarget * projectionFactor;
  const projBc = bigChances !== null ? bigChances * projectionFactor : null;
  const rcsAvailable = boxTouches !== null;
  const rawRcsShots = (boxTouches ?? 0) + totalShots;
  const projRcsShots = rcsAvailable
    ? rawRcsShots * projectionFactor
    : Math.min(isMatch ? 15 : 10, rawRcsShots * projectionFactor);

  const sXg = Math.min(100, (projXg / ceilXg) * 100);
  const sSot = Math.min(100, (projSot / ceilSot) * 100);
  const sRcsShots = Math.min(100, (projRcsShots / ceilRcsShots) * 100);

  if (projBc !== null) {
    const sBc = Math.min(100, (projBc / ceilBc) * 100);
    const totalWeight = rules.gpWeightXg + rules.gpWeightSot + rules.gpWeightBigChance + rules.gpWeightRcsShots;
    const score =
      (sXg * rules.gpWeightXg +
        sSot * rules.gpWeightSot +
        sBc * rules.gpWeightBigChance +
        sRcsShots * rules.gpWeightRcsShots) /
      (totalWeight || 1);
    return Math.round(Math.max(0, Math.min(100, score)));
  }

  // Big Chances unavailable: xG 50% + SoT 31% + (RCS+Shots) 19%
  const score = sXg * 0.5 + sSot * 0.31 + sRcsShots * 0.19;
  return Math.round(Math.max(0, Math.min(100, score)));
}

function getMatchQuality(matchGP: number): QualityLevel {
  if (matchGP >= 75) return 'Yüksek';
  if (matchGP >= 60) return 'Orta';
  return 'Kalitesiz';
}

function getFinishing(totalShots: number, shotsOnTarget: number, halfGoals: number, halfXg: number): FinishingLevel {
  const accuracy = totalShots > 0 ? (shotsOnTarget / totalShots) * 100 : 0;
  if (accuracy >= 38 || (halfGoals > 0 && halfGoals >= halfXg) || (halfXg === 0 && halfGoals > 0)) {
    return 'Yüksek';
  }
  if ((accuracy >= 28 && accuracy <= 37) || (halfXg > 0 && halfGoals >= halfXg * 0.65)) {
    return 'Orta';
  }
  return 'Kötü';
}

function getSystemColor(systemPct: number, finishing: FinishingLevel, decision: DecisionType): string {
  if (decision !== 'ONAY') {
    return '#94A3B8';
  }
  if (systemPct >= 73 && finishing === 'Yüksek') {
    return '#1E8E3E';
  }
  if (systemPct >= 62) {
    return '#1A73E8';
  }
  if (systemPct >= 55) {
    return '#E67E22';
  }
  return '#E67E22';
}

export function analyzeMatch(
  raw: MatchRawStats,
  rules: AnalysisRuleSettings = DEFAULT_RULE_SETTINGS,
  idOverride?: string
): AnalysisResult {
  const minute = Math.max(1, Math.round(raw.minute));
  const isSecondHalf = minute >= 46;
  const halfMinute = isSecondHalf ? Math.max(1, minute - 45) : minute;
  const projDenominator = Math.max(rules.gpMinProjectionMinute, halfMinute);
  const projectionFactor = 45 / projDenominator;

  const penaltyStripped = Boolean(raw.home.hasPenalty || raw.away.hasPenalty);
  const homeStats = stripPenalty(raw.home);
  const awayStats = stripPenalty(raw.away);

  const homeXg = homeStats.xg !== null ? homeStats.xg : Number((homeStats.shotsOnTarget * 0.11).toFixed(2));
  const awayXg = awayStats.xg !== null ? awayStats.xg : Number((awayStats.shotsOnTarget * 0.11).toFixed(2));
  const matchXg = Number((homeXg + awayXg).toFixed(2));

  const matchSot = homeStats.shotsOnTarget + awayStats.shotsOnTarget;
  const matchTotalShots = homeStats.totalShots + awayStats.totalShots;
  const matchBigChances =
    homeStats.bigChances !== null || awayStats.bigChances !== null
      ? (homeStats.bigChances ?? 0) + (awayStats.bigChances ?? 0)
      : null;
  const matchBoxTouches =
    homeStats.boxTouches !== null || awayStats.boxTouches !== null
      ? (homeStats.boxTouches ?? 0) + (awayStats.boxTouches ?? 0)
      : null;

  const homeGP = calculateGamePower({
    xg: homeXg,
    shotsOnTarget: homeStats.shotsOnTarget,
    totalShots: homeStats.totalShots,
    bigChances: homeStats.bigChances,
    boxTouches: homeStats.boxTouches,
    projectionFactor,
    isMatch: false,
    rules,
  });

  const awayGP = calculateGamePower({
    xg: awayXg,
    shotsOnTarget: awayStats.shotsOnTarget,
    totalShots: awayStats.totalShots,
    bigChances: awayStats.bigChances,
    boxTouches: awayStats.boxTouches,
    projectionFactor,
    isMatch: false,
    rules,
  });

  const matchGP = calculateGamePower({
    xg: matchXg,
    shotsOnTarget: matchSot,
    totalShots: matchTotalShots,
    bigChances: matchBigChances,
    boxTouches: matchBoxTouches,
    projectionFactor,
    isMatch: true,
    rules,
  });

  const maxTeamGP = Math.max(homeGP, awayGP);
  const matchHalfGoals = Math.max(0, homeStats.goals + awayStats.goals);

  const matchQuality = getMatchQuality(matchGP);
  const finishing = getFinishing(matchTotalShots, matchSot, matchHalfGoals, matchXg);
  const momentum = raw.momentum || 'Orta';
  const isTripleHigh = matchQuality === 'Yüksek' && finishing === 'Yüksek' && momentum === 'Yüksek';

  // Opta Poisson & System %
  const lambdaPerMin = matchXg / Math.max(1, halfMinute);
  const remainingFactor = isSecondHalf
    ? Math.max(0, 93 - minute) * rules.secondHalfMultiplier
    : Math.max(0, 47 - minute) * 1.0;
  const lambda = Math.max(0, lambdaPerMin * remainingFactor);
  const optaPct = Math.round(Math.max(0, Math.min(99, (1 - Math.exp(-lambda)) * 100)));

  const pressureScore = matchGP * rules.systemPressureWeightMatch + maxTeamGP * rules.systemPressureWeightTeam;
  const rawSystemPct = optaPct + (100 - optaPct) * ((pressureScore - 75) / 100);
  const systemPct = Math.round(Math.max(10, Math.min(90, rawSystemPct)));

  // Pressure label strictly restricted to: Yüksek Baskı / Orta Baskı / Düşük Baskı
  const rawPressure = (raw.pressureSummary ?? '').toLowerCase().trim();
  const pressureLabel =
    rawPressure === 'yüksek baskı' || rawPressure.includes('yüksek')
      ? 'Yüksek Baskı'
      : rawPressure === 'düşük baskı' || rawPressure.includes('düşük')
      ? 'Düşük Baskı'
      : rawPressure === 'orta baskı' || rawPressure.includes('orta')
      ? 'Orta Baskı'
      : matchGP >= 75 || (matchGP >= 68 && momentum === 'Yüksek')
      ? 'Yüksek Baskı'
      : matchGP >= 55 || momentum === 'Orta'
      ? 'Orta Baskı'
      : 'Düşük Baskı';

  const clampFiveWords = (text: string): string =>
    text
      .trim()
      .split(/\s+/)
      .slice(0, 5)
      .join(' ');

  const summarizeFailures = (gpFail: boolean, optaFail: boolean, leagueFail: boolean): string => {
    if (gpFail && optaFail) return 'GP ve Opta baraj altı';
    if (gpFail && leagueFail) return 'GP ve lig barajı eksik';
    if (optaFail && leagueFail) return 'Opta ve lig barajı eksik';
    if (gpFail) return 'Oyun gücü baraj altında';
    if (optaFail) return 'Opta olasılığı yetersiz';
    if (leagueFail) return 'Sistem yüzdesi lig altı';
    return 'Eşikler sağlanmadı';
  };

  // League Base Bar
  let baseLeagueBar = getLeagueBaseThreshold(raw.league, rules);
  let effectiveLeagueBar = baseLeagueBar;

  // Window logic
  const optaLabel: 'İY Opta' | 'Opta' = isSecondHalf ? 'Opta' : 'İY Opta';
  let decision: DecisionType = 'BEKLE';
  let decisionReason = '';
  let requiredMatchGP: number | null = null;
  let requiredTeamGP: number | null = null;
  let requiredOpta: number | null = null;
  let gpRescueApplied = 0;
  const failedMetrics: AnalysisFailureFlag['metric'][] = [];

  const isDraw = raw.homeScore === raw.awayScore;
  const attacking = isAttackingLeague(raw.league);
  const goalLine = (raw.homeScore + raw.awayScore + 0.5).toFixed(1);

  const computeGpRescue = (): number => {
    if (!rules.enableLateWindowFlexibility || !isTripleHigh) return 0;
    const rescues: number[] = [];
    if (isDraw && homeGP >= 66 && awayGP >= 66) rescues.push(4);
    if (raw.momentumPeakLast10) rescues.push(5);
    if ((matchBigChances ?? 0) >= 3 && matchXg >= 1.2) rescues.push(4);
    if (rescues.length === 0) return 0;
    return Math.min(rules.maxGpRescuePoints, Math.max(...rescues));
  };

  if (minute < rules.htWindowStart) {
    decision = 'BEKLE';
    decisionReason = 'Erken dakika, veri bekleniyor';
    failedMetrics.push('window');
  } else if (raw.isHalfTime || (minute >= 46 && minute < rules.ftEarlyStart)) {
    decision = 'BEKLE';
    decisionReason = '2. yarı verisi bekleniyor';
    failedMetrics.push('window');
  } else if (minute > rules.htWindowEnd && minute <= 45) {
    decision = 'PAS';
    decisionReason = 'İY geç pencere kapalı';
    failedMetrics.push('window');
  } else if (minute > rules.ftLateEnd) {
    decision = 'PAS';
    decisionReason = 'Maç sonu, süre yetersiz';
    failedMetrics.push('window');
  } else if (minute >= rules.htWindowStart && minute <= rules.htWindowEnd) {
    // 18'-33' İY Gol Üst
    gpRescueApplied = computeGpRescue();
    requiredMatchGP = Math.max(0, rules.htMatchGP - gpRescueApplied);
    requiredTeamGP = Math.max(0, rules.htTeamGP - gpRescueApplied);
    requiredOpta = rules.htMatchOpta;
    const requiredTeamOpta = rules.htTeamOpta;

    if (rules.enableLateWindowFlexibility && isTripleHigh) {
      effectiveLeagueBar = Math.max(40, baseLeagueBar - rules.tripleQualityLeagueTolerance);
    }

    const passMatchCombo = matchGP >= requiredMatchGP && optaPct >= requiredOpta;
    const passTeamCombo = maxTeamGP >= requiredTeamGP && optaPct >= requiredTeamOpta;
    const passLeague = systemPct >= effectiveLeagueBar;

    if ((passMatchCombo || passTeamCombo) && passLeague) {
      decision = 'ONAY';
      const neededRescue =
        gpRescueApplied > 0 &&
        !(matchGP >= rules.htMatchGP && optaPct >= rules.htMatchOpta) &&
        !(maxTeamGP >= rules.htTeamGP && optaPct >= rules.htTeamOpta);
      decisionReason = neededRescue
        ? `İY ${goalLine} Üst, -${gpRescueApplied} GP`
        : `İY ${goalLine} Üst, eşik tam`;
    } else {
      decision = 'PAS';
      let gpFail = false;
      let optaFail = false;
      let leagueFail = false;
      if (!passMatchCombo && !passTeamCombo) {
        if (matchGP < requiredMatchGP && maxTeamGP < requiredTeamGP) {
          gpFail = true;
          failedMetrics.push('matchGP', 'teamGP');
        }
        if (optaPct < requiredTeamOpta || (optaPct < requiredOpta && maxTeamGP < requiredTeamGP)) {
          optaFail = true;
          failedMetrics.push('opta');
        }
      }
      if (!passLeague) {
        leagueFail = true;
        failedMetrics.push('systemPct');
      }
      decisionReason = summarizeFailures(gpFail, optaFail, leagueFail);
    }
  } else if (minute >= rules.ftEarlyStart && minute <= rules.ftEarlyEnd) {
    // 65'-77' Maç Gol Üst
    gpRescueApplied = computeGpRescue();
    requiredMatchGP = Math.max(0, rules.ftEarlyMatchGP - gpRescueApplied);
    requiredTeamGP = Math.max(0, rules.ftEarlyTeamGP - gpRescueApplied);

    if (rules.enableLateWindowFlexibility && isTripleHigh) {
      effectiveLeagueBar = Math.max(40, baseLeagueBar - rules.tripleQualityLeagueTolerance);
      requiredOpta = attacking ? rules.tripleAttackingOptaEarly : rules.tripleOtherOptaEarly;
    } else {
      requiredOpta = rules.ftEarlyMatchOpta;
    }
    const requiredTeamOpta =
      rules.enableLateWindowFlexibility && isTripleHigh
        ? Math.min(rules.ftEarlyTeamOpta, requiredOpta)
        : rules.ftEarlyTeamOpta;

    const passMatchCombo = matchGP >= requiredMatchGP && optaPct >= requiredOpta;
    const passTeamCombo = maxTeamGP >= requiredTeamGP && optaPct >= requiredTeamOpta;
    const passLeague = systemPct >= effectiveLeagueBar;

    if ((passMatchCombo || passTeamCombo) && passLeague) {
      decision = 'ONAY';
      const neededRescue =
        gpRescueApplied > 0 &&
        !(matchGP >= rules.ftEarlyMatchGP && optaPct >= rules.ftEarlyMatchOpta) &&
        !(maxTeamGP >= rules.ftEarlyTeamGP && optaPct >= rules.ftEarlyTeamOpta);
      decisionReason = neededRescue
        ? `Maç ${goalLine} Üst, -${gpRescueApplied} GP`
        : `Maç ${goalLine} Üst, eşik tam`;
    } else {
      decision = 'PAS';
      let gpFail = false;
      let optaFail = false;
      let leagueFail = false;
      if (!passMatchCombo && !passTeamCombo) {
        if (matchGP < requiredMatchGP && maxTeamGP < requiredTeamGP) {
          gpFail = true;
          failedMetrics.push('matchGP', 'teamGP');
        }
        if (optaPct < requiredTeamOpta || (optaPct < requiredOpta && maxTeamGP < requiredTeamGP)) {
          optaFail = true;
          failedMetrics.push('opta');
        }
      }
      if (!passLeague) {
        leagueFail = true;
        failedMetrics.push('systemPct');
      }
      decisionReason = summarizeFailures(gpFail, optaFail, leagueFail);
    }
  } else {
    // 78'-85' Maç Gol Üst (Late Window)
    baseLeagueBar = Math.max(35, baseLeagueBar - rules.lateWindowLeagueDiscount);
    effectiveLeagueBar = baseLeagueBar;

    if (rules.enableLateWindowFlexibility && !isTripleHigh) {
      decision = 'PAS';
      failedMetrics.push('tripleQuality');
      decisionReason = 'Üçlü Yüksek Kalite eksik';
      requiredMatchGP = rules.ftLateMatchGP;
      requiredTeamGP = rules.ftLateTeamGP;
      requiredOpta = rules.ftLateOpta;
    } else {
      gpRescueApplied = computeGpRescue();
      requiredMatchGP = Math.max(0, rules.ftLateMatchGP - gpRescueApplied);
      requiredTeamGP = Math.max(0, rules.ftLateTeamGP - gpRescueApplied);
      if (rules.enableLateWindowFlexibility && isTripleHigh) {
        effectiveLeagueBar = Math.max(35, baseLeagueBar - rules.tripleQualityLeagueTolerance);
        requiredOpta = attacking ? rules.tripleAttackingOptaLate : rules.tripleOtherOptaLate;
      } else {
        requiredOpta = rules.ftLateOpta;
      }

      const passMatchCombo = matchGP >= requiredMatchGP && optaPct >= requiredOpta;
      const passTeamCombo = maxTeamGP >= requiredTeamGP && optaPct >= requiredOpta;
      const passLeague = systemPct >= effectiveLeagueBar;

      if ((passMatchCombo || passTeamCombo) && passLeague) {
        decision = 'ONAY';
        decisionReason = `Maç ${goalLine} Üst, Üçlü Kalite`;
      } else {
        decision = 'PAS';
        let gpFail = false;
        let optaFail = false;
        let leagueFail = false;
        if (!passMatchCombo && !passTeamCombo) {
          if (matchGP < requiredMatchGP && maxTeamGP < requiredTeamGP) {
            gpFail = true;
            failedMetrics.push('matchGP', 'teamGP');
          }
          if (optaPct < requiredOpta) {
            optaFail = true;
            failedMetrics.push('opta');
          }
        }
        if (!passLeague) {
          leagueFail = true;
          failedMetrics.push('systemPct');
        }
        decisionReason = summarizeFailures(gpFail, optaFail, leagueFail);
      }
    }
  }

  decisionReason = clampFiveWords(decisionReason);

  // Confidence labels (only when ONAY and Module 7 enabled)
  let confidence: ConfidenceLabel = null;
  if (rules.enableConfidenceAndWarnings && decision === 'ONAY') {
    const isLateWindow = minute >= rules.ftLateStart && minute <= rules.ftLateEnd;
    if (isLateWindow) {
      if ((matchGP >= 87 || maxTeamGP >= 85) && optaPct >= 48) {
        confidence = 'ULTRA GÜVEN';
      } else if ((matchGP >= 83 || maxTeamGP >= 81) && optaPct >= 44) {
        confidence = 'YÜKSEK GÜVEN';
      }
    } else {
      if ((matchGP >= 85 && optaPct >= 63) || (maxTeamGP >= 83 && optaPct >= 58)) {
        confidence = 'ULTRA GÜVEN';
      } else if ((matchGP >= 81 && optaPct >= 58) || (maxTeamGP >= 79 && optaPct >= 54)) {
        confidence = 'YÜKSEK GÜVEN';
      }
    }
  }

  // Independent Yellow Warning (Module 7)
  let yellowWarning: string | null = null;
  if (rules.enableConfidenceAndWarnings && isTripleHigh && (homeGP >= rules.yellowWarningTeamGP || awayGP >= rules.yellowWarningTeamGP)) {
    const homeLeads = homeGP >= awayGP;
    const teamLabel = homeLeads ? 'Ev' : 'Dep';
    const teamName = homeLeads ? raw.homeTeam : raw.awayTeam;
    const teamGoals = homeLeads ? raw.homeScore : raw.awayScore;
    yellowWarning = `🎯 ${teamLabel} Gol Kokuyor (${teamName} ${(teamGoals + 0.5).toFixed(1)} Üst)`;
  }

  const systemColorHex = getSystemColor(systemPct, finishing, decision);
  const derbySuffix = raw.isDerby ? ' (Derbi)' : '';
  const penaltySuffix = penaltyStripped ? ' (Penaltı Ayıklandı)' : '';
  const scoreStr = `${raw.homeScore}-${raw.awayScore}`;
  const confidenceSuffix =
    confidence === 'ULTRA GÜVEN'
      ? ' — 💎 ULTRA GÜVEN'
      : confidence === 'YÜKSEK GÜVEN'
      ? ' — 🔥 YÜKSEK GÜVEN'
      : '';

  const line1 = `${raw.homeTeam} ${scoreStr} ${raw.awayTeam} (${minute}')${derbySuffix}${penaltySuffix}${confidenceSuffix}`;
  const line2 = `Oyun Gücü: Ev ${homeGP} | Dep ${awayGP} | Maç ${matchGP}`;
  const line3 = `Saha Durumu: ${pressureLabel} (Maç Kalitesi: ${matchQuality}, Bitiricilik: ${finishing}, Momentum: ${momentum})`;
  const line4 = `Gol Olasılığı: ${optaLabel} %${optaPct} | Sistem %${systemPct}`;
  const decisionIcon = decision === 'ONAY' ? '✅ ONAY' : decision === 'PAS' ? '❌ PAS' : '⏳ BEKLE';
  const line5 = `Sistem Kararı: ${decisionIcon} — ${decisionReason}`;

  const decisionColorHex =
    decision === 'ONAY' ? '#34D399' : decision === 'PAS' ? '#DB372D' : '#F5B800';
  const matchGpColorHex = failedMetrics.includes('matchGP') ? '#DB372D' : '#FFFFFF';
  const optaColorHex = failedMetrics.includes('opta') ? '#DB372D' : '#FFFFFF';
  const systemPctColorHex = failedMetrics.includes('systemPct') ? '#DB372D' : systemColorHex;

  const htmlOutput = [
    `<b>${raw.homeTeam} ${scoreStr} ${raw.awayTeam} (${minute}')</b>${raw.isDerby ? ' <b>(Derbi)</b>' : ''}${penaltySuffix ? ' <font color="#FDE047"><b>(Penaltı Ayıklandı)</b></font>' : ''}${confidenceSuffix ? ` <font color="#38BDF8"><b>${confidenceSuffix}</b></font>` : ''}`,
    yellowWarning ? `<font color="#FDE047"><b>${yellowWarning}</b></font>` : '',
    `<b>Oyun Gücü:</b> Ev ${homeGP} | Dep ${awayGP} | <font color="${matchGpColorHex}"><b>Maç ${matchGP}</b></font>`,
    `<b>Saha Durumu:</b> <b>${pressureLabel}</b> (Maç Kalitesi: ${matchQuality}, Bitiricilik: ${finishing}, Momentum: ${momentum})`,
    `<b>Gol Olasılığı:</b> <font color="${optaColorHex}">${optaLabel} %${optaPct}</font> | <font color="${systemPctColorHex}"><b>Sistem %${systemPct}</b></font>`,
    `<b>Sistem Kararı:</b> <font color="${decisionColorHex}"><b>${decisionIcon}</b></font> — ${decisionReason}`,
  ].filter(Boolean).join('\n');

  return {
    id: idOverride ?? `ank-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    sport: 'football',
    homeTeam: raw.homeTeam,
    awayTeam: raw.awayTeam,
    league: raw.league,
    score: scoreStr,
    minute,
    isDerby: Boolean(raw.isDerby),
    penaltyStripped,
    homeGP,
    awayGP,
    matchGP,
    matchQuality,
    finishing,
    momentum,
    pressureLabel,
    isTripleHigh,
    optaLabel,
    optaPct,
    systemPct,
    systemColorHex,
    effectiveLeagueBar,
    requiredMatchGP,
    requiredTeamGP,
    requiredOpta,
    gpRescueApplied,
    decision,
    decisionReason,
    confidence,
    isTopCandidate: false,
    yellowWarning,
    failedMetrics,
    line1,
    line2,
    line3,
    line4,
    line5,
    htmlOutput,
    rawStats: raw,
    couponStatus: 'pending',
  };
}

export function sortAndMarkTopCandidate(results: AnalysisResult[]): AnalysisResult[] {
  const sorted = [...results].sort((a, b) => {
    const rank = (d: DecisionType) => (d === 'ONAY' ? 0 : d === 'BEKLE' ? 1 : 2);
    const diff = rank(a.decision) - rank(b.decision);
    if (diff !== 0) return diff;
    const confRank = (c: ConfidenceLabel) => (c === 'ULTRA GÜVEN' ? 0 : c === 'YÜKSEK GÜVEN' ? 1 : 2);
    const cDiff = confRank(a.confidence) - confRank(b.confidence);
    if (cDiff !== 0) return cDiff;
    return b.systemPct - a.systemPct;
  });

  const hasMultiple = sorted.length > 1;
  return sorted.map((item, idx) => {
    const isTop = idx === 0 && item.decision === 'ONAY' && hasMultiple;
    if (!isTop) return {...item, isTopCandidate: false};
    const updatedLine1 = item.line1.includes('🏆 GÜNÜN EN GÜÇLÜ ADAYI')
      ? item.line1
      : `${item.line1} — 🏆 GÜNÜN EN GÜÇLÜ ADAYI`;
    return {
      ...item,
      isTopCandidate: true,
      line1: updatedLine1,
    };
  });
}

export function formatRulebookSummary(rules: AnalysisRuleSettings): string {
  return `Güncel Ayarlar:
- Saha Etiketleri: ${rules.enableFieldTags ? 'Açık' : 'Kapalı'}
- Geç Pencere & Üçlü Kalite Esnekliği: ${rules.enableLateWindowFlexibility ? 'Açık' : 'Kapalı'}
- Güven Etiketleri & Sarı Uyarı: ${rules.enableConfidenceAndWarnings ? 'Açık' : 'Kapalı'}
- Oyun Gücü Ağırlıkları: xG %${Math.round(rules.gpWeightXg * 100)}, İ.Şut %${Math.round(rules.gpWeightSot * 100)}, B.Fırsat %${Math.round(rules.gpWeightBigChance * 100)}, RCS+Şut %${Math.round(rules.gpWeightRcsShots * 100)}
- 2. Yarı Poisson Çarpanı: ${rules.secondHalfMultiplier}
- Lig Barajları: T1(PL/LaLiga/BL/ŞL/AL)=${rules.leagueThresholds.tier1}, SerieA=${rules.leagueThresholds.tier2}, Ligue1/UECL=${rules.leagueThresholds.tier3}, Eredivisie/Port/Champ/2BL=${rules.leagueThresholds.tier4}, SüperLig/Belçika/İskoçya/İsviçre/Avusturya/Norveç=${rules.leagueThresholds.tier5}, Eerste=${rules.leagueThresholds.tier6}, LaLiga2/Kupalar=${rules.leagueThresholds.tier7}, SerieB/Ligue2=${rules.leagueThresholds.tier8}, Diğer=${rules.leagueThresholds.tier9}
- İY (${rules.htWindowStart}'-${rules.htWindowEnd}'): Maç GP>=${rules.htMatchGP} & Opta>=%${rules.htMatchOpta} | Tek GP>=${rules.htTeamGP} & Opta>=%${rules.htTeamOpta}
- 2Y Erken (${rules.ftEarlyStart}'-${rules.ftEarlyEnd}'): Maç GP>=${rules.ftEarlyMatchGP} & Opta>=%${rules.ftEarlyMatchOpta} | Tek GP>=${rules.ftEarlyTeamGP} & Opta>=%${rules.ftEarlyTeamOpta}
- Geç Pencere (${rules.ftLateStart}'-${rules.ftLateEnd}'): Maç GP>=${rules.ftLateMatchGP} | Tek GP>=${rules.ftLateTeamGP} | Opta>=%${rules.ftLateOpta} | Lig -${rules.lateWindowLeagueDiscount} puan
- Sarı Uyarı Tek Takım GP Barajı: >=${rules.yellowWarningTeamGP}`;
}

import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';
import {analyzeMatch, DEFAULT_RULE_SETTINGS, formatRulebookSummary, sortAndMarkTopCandidate} from './src/lib/rulebook.ts';
import {fetchFreeEspnBulletin, fetchFreeEspnMatchDetail, translateTextServerSide} from './src/lib/espnBulletin.ts';
import type {AnalysisRuleSettings, BulletinCache, BulletinDayKey, BulletinMatch, BulletinPreAnalysis, LiveMatch, MatchRawStats} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({limit: '25mb'}));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY tanımlı değil. Lütfen Settings > Secrets panelini kontrol edin.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {'User-Agent': 'aistudio-build'},
    },
  });
}

function sanitizeImageData(dataUrlOrBase64: string, fallbackMime = 'image/png'): {mimeType: string; data: string} {
  const match = dataUrlOrBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return {mimeType: match[1], data: match[2]};
  }
  return {mimeType: fallbackMime, data: dataUrlOrBase64};
}

function mergeRuleSettings(
  current: AnalysisRuleSettings,
  patch: Record<string, unknown> | null | undefined,
  resetRules?: boolean
): {next: AnalysisRuleSettings; changedKeys: string[]} {
  if (resetRules) {
    return {next: {...DEFAULT_RULE_SETTINGS, leagueThresholds: {...DEFAULT_RULE_SETTINGS.leagueThresholds}}, changedKeys: ['Tüm kurallar varsayılana sıfırlandı']};
  }
  if (!patch || typeof patch !== 'object') {
    return {next: current, changedKeys: []};
  }

  const next: AnalysisRuleSettings = {
    ...current,
    leagueThresholds: {...current.leagueThresholds},
  };
  const changedKeys: string[] = [];

  const boolFields: Array<[keyof AnalysisRuleSettings, string]> = [
    ['enableFieldTags', 'Saha Etiketleri'],
    ['enableLateWindowFlexibility', 'Geç Pencere & Üçlü Kalite Esnekliği'],
    ['enableConfidenceAndWarnings', 'Güven Etiketleri ve Sarı Uyarı'],
  ];
  for (const [key, label] of boolFields) {
    if (typeof patch[key] === 'boolean' && patch[key] !== current[key]) {
      (next as unknown as Record<string, unknown>)[key] = patch[key];
      changedKeys.push(`${label}: ${patch[key] ? 'Açık' : 'Kapalı'}`);
    }
  }

  const numFields: Array<[keyof AnalysisRuleSettings, string, number, number]> = [
    ['gpWeightXg', 'xG Ağırlığı', 0, 1],
    ['gpWeightSot', 'İsabetli Şut Ağırlığı', 0, 1],
    ['gpWeightBigChance', 'Büyük Fırsat Ağırlığı', 0, 1],
    ['gpWeightRcsShots', 'RCS+Şut Ağırlığı', 0, 1],
    ['gpMinProjectionMinute', 'Min Projeksiyon Dakikası', 5, 35],
    ['secondHalfMultiplier', '2. Yarı Poisson Çarpanı', 0.8, 1.8],
    ['systemPressureWeightMatch', 'Sistem Baskı Maç Ağırlığı', 0, 1],
    ['systemPressureWeightTeam', 'Sistem Baskı Takım Ağırlığı', 0, 1],
    ['lateWindowLeagueDiscount', '78-85 Lig İndirimi', 0, 20],
    ['htWindowStart', 'İY Pencere Başlangıç', 1, 30],
    ['htWindowEnd', 'İY Pencere Bitiş', 20, 44],
    ['htMatchGP', 'İY Maç GP Eşiği', 40, 100],
    ['htMatchOpta', 'İY Maç Opta Eşiği', 20, 95],
    ['htTeamGP', 'İY Tek Takım GP Eşiği', 40, 100],
    ['htTeamOpta', 'İY Tek Takım Opta Eşiği', 20, 95],
    ['ftEarlyStart', '65-77 Pencere Başlangıç', 46, 75],
    ['ftEarlyEnd', '65-77 Pencere Bitiş', 65, 82],
    ['ftEarlyMatchGP', '65-77 Maç GP Eşiği', 40, 100],
    ['ftEarlyMatchOpta', '65-77 Maç Opta Eşiği', 20, 95],
    ['ftEarlyTeamGP', '65-77 Tek Takım GP Eşiği', 40, 100],
    ['ftEarlyTeamOpta', '65-77 Tek Takım Opta Eşiği', 20, 95],
    ['ftLateStart', 'Geç Pencere Başlangıç', 70, 84],
    ['ftLateEnd', 'Geç Pencere Bitiş', 78, 92],
    ['ftLateMatchGP', 'Geç Pencere Maç GP Eşiği', 40, 100],
    ['ftLateTeamGP', 'Geç Pencere Tek Takım GP Eşiği', 40, 100],
    ['ftLateOpta', 'Geç Pencere Opta Eşiği', 15, 90],
    ['tripleQualityLeagueTolerance', 'Üçlü Kalite Lig Toleransı', 0, 15],
    ['tripleAttackingOptaEarly', 'Hücumcu Lig 65-77 Opta', 20, 80],
    ['tripleAttackingOptaLate', 'Hücumcu Lig 78-85 Opta', 15, 70],
    ['tripleOtherOptaEarly', 'Diğer Lig 65-77 Opta', 20, 80],
    ['tripleOtherOptaLate', 'Diğer Lig 78-85 Opta', 15, 70],
    ['maxGpRescuePoints', 'Maks GP Kurtarma', 0, 12],
    ['yellowWarningTeamGP', 'Sarı Uyarı GP Barajı', 70, 100],
  ];

  for (const [key, label, min, max] of numFields) {
    const val = patch[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const clamped = Math.max(min, Math.min(max, val));
      if (clamped !== current[key]) {
        (next as unknown as Record<string, unknown>)[key] = clamped;
        changedKeys.push(`${label}: ${clamped}`);
      }
    }
  }

  const lt = patch.leagueThresholds;
  if (lt && typeof lt === 'object') {
    const ltRec = lt as Record<string, unknown>;
    const tierLabels: Array<[keyof AnalysisRuleSettings['leagueThresholds'], string]> = [
      ['tier1', 'Tier 1 (PL/LaLiga/BL/ŞL/AL)'],
      ['tier2', 'Tier 2 (Serie A)'],
      ['tier3', 'Tier 3 (Ligue 1/UECL)'],
      ['tier4', 'Tier 4 (Eredivisie/Port/Champ/2BL)'],
      ['tier5', 'Tier 5 (Süper Lig/Belçika/İskoçya/İsviçre/Avusturya/Norveç)'],
      ['tier6', 'Tier 6 (Eerste Divisie)'],
      ['tier7', 'Tier 7 (LaLiga 2/Yerel Kupalar)'],
      ['tier8', 'Tier 8 (Serie B/Ligue 2)'],
      ['tier9', 'Tier 9 (Diğer Alt Ligler)'],
    ];
    for (const [tKey, label] of tierLabels) {
      const val = ltRec[tKey];
      if (typeof val === 'number' && Number.isFinite(val)) {
        const clamped = Math.max(30, Math.min(90, Math.round(val)));
        if (clamped !== current.leagueThresholds[tKey]) {
          next.leagueThresholds[tKey] = clamped;
          changedKeys.push(`${label}: %${clamped}`);
        }
      }
    }
  }

  return {next, changedKeys};
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    intent: {
      type: 'string',
      enum: ['analyze_matches', 'update_rules', 'chat'],
      description: 'Kullanıcı isteğinin türü: ekran görüntüsü veya istatistik analizi için analyze_matches, kural/eşik/anahtar değişikliği için update_rules, normal Türkçe sohbet için chat.',
    },
    reply: {
      type: 'string',
      description: 'chat veya update_rules durumunda kullanıcıya gösterilecek net, kısa ve doğal Türkçe yanıt. analyze_matches durumunda boş string olabilir.',
    },
    resetRules: {
      type: 'boolean',
      description: 'Kullanıcı tüm kuralları varsayılana sıfırlamak isterse true.',
    },
    ruleUpdates: {
      type: 'object',
      description: 'Yalnızca intent=update_rules olduğunda doldurulacak güncellenmiş ayar alanları.',
      properties: {
        enableFieldTags: {type: 'boolean'},
        enableLateWindowFlexibility: {type: 'boolean'},
        enableConfidenceAndWarnings: {type: 'boolean'},
        gpWeightXg: {type: 'number'},
        gpWeightSot: {type: 'number'},
        gpWeightBigChance: {type: 'number'},
        gpWeightRcsShots: {type: 'number'},
        secondHalfMultiplier: {type: 'number'},
        lateWindowLeagueDiscount: {type: 'number'},
        htMatchGP: {type: 'number'},
        htMatchOpta: {type: 'number'},
        htTeamGP: {type: 'number'},
        htTeamOpta: {type: 'number'},
        ftEarlyMatchGP: {type: 'number'},
        ftEarlyMatchOpta: {type: 'number'},
        ftEarlyTeamGP: {type: 'number'},
        ftEarlyTeamOpta: {type: 'number'},
        ftLateMatchGP: {type: 'number'},
        ftLateTeamGP: {type: 'number'},
        ftLateOpta: {type: 'number'},
        tripleQualityLeagueTolerance: {type: 'number'},
        tripleAttackingOptaEarly: {type: 'number'},
        tripleAttackingOptaLate: {type: 'number'},
        tripleOtherOptaEarly: {type: 'number'},
        tripleOtherOptaLate: {type: 'number'},
        maxGpRescuePoints: {type: 'number'},
        yellowWarningTeamGP: {type: 'number'},
        leagueThresholds: {
          type: 'object',
          properties: {
            tier1: {type: 'number'},
            tier2: {type: 'number'},
            tier3: {type: 'number'},
            tier4: {type: 'number'},
            tier5: {type: 'number'},
            tier6: {type: 'number'},
            tier7: {type: 'number'},
            tier8: {type: 'number'},
            tier9: {type: 'number'},
          },
        },
      },
    },
    matches: {
      type: 'array',
      description: 'intent=analyze_matches olduğunda ekran görüntüsünden veya metinden çıkarılan maç istatistikleri listesi.',
      items: {
        type: 'object',
        properties: {
          homeTeam: {type: 'string'},
          awayTeam: {type: 'string'},
          league: {type: 'string'},
          minute: {type: 'number'},
          homeScore: {type: 'number'},
          awayScore: {type: 'number'},
          isDerby: {type: 'boolean'},
          isHalfTime: {type: 'boolean'},
          momentum: {type: 'string', enum: ['Yüksek', 'Orta', 'Düşük-Düz']},
          momentumPeakLast10: {type: 'boolean'},
          pressureSummary: {
            type: 'string',
            enum: ['Yüksek Baskı', 'Orta Baskı', 'Düşük Baskı'],
            description: 'Saha Durumu için uzun cümle kurma; sadece Yüksek Baskı, Orta Baskı veya Düşük Baskı seç.',
          },
          statsPeriod: {type: 'string', enum: ['1H', '2H', 'ALL']},
          home: {
            type: 'object',
            properties: {
              goals: {type: 'number'},
              xg: {type: ['number', 'null']},
              shotsOnTarget: {type: 'number'},
              totalShots: {type: 'number'},
              bigChances: {type: ['number', 'null']},
              boxTouches: {type: ['number', 'null']},
              hasPenalty: {type: 'boolean'},
            },
            required: ['goals', 'shotsOnTarget', 'totalShots', 'hasPenalty'],
          },
          away: {
            type: 'object',
            properties: {
              goals: {type: 'number'},
              xg: {type: ['number', 'null']},
              shotsOnTarget: {type: 'number'},
              totalShots: {type: 'number'},
              bigChances: {type: ['number', 'null']},
              boxTouches: {type: ['number', 'null']},
              hasPenalty: {type: 'boolean'},
            },
            required: ['goals', 'shotsOnTarget', 'totalShots', 'hasPenalty'],
          },
        },
        required: ['homeTeam', 'awayTeam', 'league', 'minute', 'homeScore', 'awayScore', 'momentum', 'home', 'away'],
      },
    },
  },
  required: ['intent', 'reply'],
};

app.get('/api/health', (_req, res) => {
  res.json({ok: true});
});

app.post('/api/ai/analyze', async (req, res) => {
  try {
    const body = req.body as {
      message?: string;
      images?: Array<{dataUrl: string; mimeType?: string}>;
      history?: Array<{role: 'user' | 'assistant'; text: string}>;
      ruleSettings?: AnalysisRuleSettings;
    };

    const userText = (body.message ?? '').trim();
    const images = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const currentRules: AnalysisRuleSettings = {
      ...DEFAULT_RULE_SETTINGS,
      ...(body.ruleSettings ?? {}),
      leagueThresholds: {
        ...DEFAULT_RULE_SETTINGS.leagueThresholds,
        ...(body.ruleSettings?.leagueThresholds ?? {}),
      },
    };

    if (!userText && images.length === 0) {
      res.status(400).json({error: 'Lütfen bir mesaj yazın veya ekran görüntüsü yükleyin.'});
      return;
    }

    const ai = getGeminiClient();

    const historyText = Array.isArray(body.history) && body.history.length > 0
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'Kullanıcı' : 'Asistan'}: ${h.text}`)
          .join('\n')
      : '';

    const systemInstruction = `Sen FotMob canlı maç ekran görüntülerinden ham istatistikleri okuyan ultra hızlı bir JSON OCR motorusun.
KESİNLİKLE hiçbir matematiksel hesaplama yapma, Oyun Gücü formülü çalıştırma ve kural kararı verme.
SADECE görselde gördüğün verileri saf JSON formatında çıkar:

1. GÖRSEL OKUMA (intent = "analyze_matches"):
   - Ev ve Deplasman takım adları (homeTeam, awayTeam)
   - Lig adı (league)
   - Dakika (minute - örneğin 74, 32, devre arası ise 45)
   - Skor (homeScore, awayScore)
   - İlgili devre: 1'-45' maçlarında "1. Devre" verilerini oku (statsPeriod: "1H"). 46'+ maçlarında ilk yarıyı yok say, yalnızca "2. Devre" verilerini oku (statsPeriod: "2H").
   - Goller: o devrede atılan gol sayısı (home.goals, away.goals)
   - xG (Beklenen Gol): home.xg, away.xg (görünmüyorsa null)
   - Toplam Şut: home.totalShots, away.totalShots
   - İsabetli Şut: home.shotsOnTarget, away.shotsOnTarget
   - Büyük Fırsat: home.bigChances, away.bigChances (yoksa null)
   - RCS (Rakip Ceza Sahasında Dokunuş / Box Touches): home.boxTouches, away.boxTouches (yoksa null)
   - Penaltı: İlgili devrede penaltı golü veya (P) ikonu var mı? (home.hasPenalty, away.hasPenalty: true/false). Değerleri KENDİN DÜŞME, ham değerleri yaz.
   - Son 10 dk Momentum: FotMob momentum grafiğine göre "Yüksek", "Orta" veya "Düşük-Düz"
   - momentumPeakLast10: Son 10 dakikada grafik tepe/tavan yaptıysa true, değilse false
   - pressureSummary: SADECE "Yüksek Baskı", "Orta Baskı" veya "Düşük Baskı"
   - isDerby: Derbi maçı ise true
   - Eğer yüklenen 2 görsel aynı maçın farklı sekmeleriyse (ör. biri özet/momentum grafiği, diğeri istatistikler), verileri birleştirerek TEK bir maç nesnesi oluştur.
   - Görsel alakasız veya okunamıyorsa intent: "chat" ile kısa Türkçe mesaj ver.

2. KURAL / EŞİK GÜNCELLEME (intent = "update_rules"):
   - Kullanıcı Türkçe olarak bir kural, lig barajı veya eşik değişikliği isterse ruleUpdates veya resetRules doldur ve reply içinde kısaca açıkla.

3. SOHBET (intent = "chat"):
   - Genel spor veya sistem sorularında kısa, net Türkçe cevap ver.`;

    const inputParts: Array<
      | {type: 'text'; text: string}
      | {type: 'image'; mime_type: string; data: string}
    > = [];

    for (const img of images) {
      if (!img?.dataUrl) continue;
      const parsed = sanitizeImageData(img.dataUrl, img.mimeType || 'image/png');
      inputParts.push({
        type: 'image',
        mime_type: parsed.mimeType,
        data: parsed.data,
      });
    }

    inputParts.push({
      type: 'text',
      text: userText || 'Yüklenen FotMob görselindeki ham istatistikleri oku ve saf JSON olarak döndür.',
    });

    let rawText = '';
    try {
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-flash-lite-latest',
          system_instruction: systemInstruction,
          input: inputParts,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_SCHEMA,
          },
        },
        {maxRetries: 0, timeout: 15000}
      );
      rawText = interaction.output_text?.trim() || '';
    } catch (primaryErr) {
      const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('quota')) {
        throw primaryErr;
      }
      console.warn('gemini-flash-lite-latest transient error, trying gemini-3.5-flash-lite:', errMsg);
      const fallbackInteraction = await ai.interactions.create(
        {
          model: 'gemini-3.5-flash-lite',
          system_instruction: systemInstruction,
          input: inputParts,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_SCHEMA,
          },
        },
        {maxRetries: 0, timeout: 15000}
      );
      rawText = fallbackInteraction.output_text?.trim() || '';
    }

    if (!rawText) {
      res.status(502).json({error: 'Modelden boş yanıt alındı. Lütfen tekrar deneyin.'});
      return;
    }

    const parsed = JSON.parse(rawText) as {
      intent: 'analyze_matches' | 'update_rules' | 'chat';
      reply: string;
      resetRules?: boolean;
      ruleUpdates?: Record<string, unknown>;
      matches?: MatchRawStats[];
    };

    if (parsed.intent === 'analyze_matches' && Array.isArray(parsed.matches) && parsed.matches.length > 0) {
      const results = parsed.matches.map((m) =>
        analyzeMatch(
          {
            ...m,
            home: {
              goals: Number(m.home?.goals ?? 0),
              xg: m.home?.xg === null || m.home?.xg === undefined ? null : Number(m.home.xg),
              shotsOnTarget: Number(m.home?.shotsOnTarget ?? 0),
              totalShots: Number(m.home?.totalShots ?? 0),
              bigChances: m.home?.bigChances === null || m.home?.bigChances === undefined ? null : Number(m.home.bigChances),
              boxTouches: m.home?.boxTouches === null || m.home?.boxTouches === undefined ? null : Number(m.home.boxTouches),
              hasPenalty: Boolean(m.home?.hasPenalty),
            },
            away: {
              goals: Number(m.away?.goals ?? 0),
              xg: m.away?.xg === null || m.away?.xg === undefined ? null : Number(m.away.xg),
              shotsOnTarget: Number(m.away?.shotsOnTarget ?? 0),
              totalShots: Number(m.away?.totalShots ?? 0),
              bigChances: m.away?.bigChances === null || m.away?.bigChances === undefined ? null : Number(m.away.bigChances),
              boxTouches: m.away?.boxTouches === null || m.away?.boxTouches === undefined ? null : Number(m.away.boxTouches),
              hasPenalty: Boolean(m.away?.hasPenalty),
            },
            minute: Number(m.minute ?? 1),
            homeScore: Number(m.homeScore ?? 0),
            awayScore: Number(m.awayScore ?? 0),
          },
          currentRules
        )
      );

      const finalResults = sortAndMarkTopCandidate(results);
      res.json({
        intent: 'analyze_matches',
        analyses: finalResults,
        reply: '',
      });
      return;
    }

    if (parsed.intent === 'update_rules') {
      const {next, changedKeys} = mergeRuleSettings(currentRules, parsed.ruleUpdates, parsed.resetRules);
      res.json({
        intent: 'update_rules',
        reply: parsed.reply || (changedKeys.length > 0 ? `Kurallar güncellendi: ${changedKeys.join(', ')}.` : 'Herhangi bir kural değişikliği algılanmadı.'),
        updatedSettings: next,
        changedKeys,
      });
      return;
    }

    res.json({
      intent: 'chat',
      reply: parsed.reply || 'Size nasıl yardımcı olabilirim?',
    });
  } catch (err: unknown) {
    console.error('[/api/ai/analyze error]', err);
    const message = err instanceof Error ? err.message : 'Bilinmeyen sunucu hatası.';
    const isQuotaErr =
      message.includes('429') ||
      message.includes('RESOURCE_EXHAUSTED') ||
      message.toLowerCase().includes('quota') ||
      message.toLowerCase().includes('rate limit');
    const isKeyErr = message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('GEMINI_API_KEY');
    res.status(isQuotaErr ? 429 : isKeyErr ? 401 : 500).json({
      code: isQuotaErr ? 'QUOTA_EXCEEDED' : isKeyErr ? 'KEY_ERROR' : 'SERVER_ERROR',
      error: isQuotaErr
        ? 'Gemini API kota sınırına ulaşıldı (429). Yerel Tesseract OCR yedeği devreye alınıyor.'
        : isKeyErr
        ? 'API anahtarı doğrulanamadı. Lütfen Settings > Secrets panelinden GEMINI_API_KEY ayarını kontrol edin.'
        : `Analiz hatası: ${message}`,
    });
  }
});

const bulletinDayCache = new Map<string, {expiresAt: number; data: BulletinCache}>();

function getIstanbulDateInfo() {
  const now = new Date();
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const dateLabel = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(now);
  return {dateKey, dateLabel};
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Arama sonucu JSON formatında okunamadı.');
  }
}

function formatIstanbulTime(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '--:--';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}

app.post('/api/bulletin', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {dayKey?: BulletinDayKey; forceRefresh?: boolean};
    const dayKey: BulletinDayKey =
      body.dayKey === 'yesterday' || body.dayKey === 'tomorrow' ? body.dayKey : 'today';

    const cached = bulletinDayCache.get(dayKey);
    if (!body.forceRefresh && cached && cached.expiresAt > Date.now() && cached.data.matches.length > 0) {
      res.json(cached.data);
      return;
    }

    const payload = await fetchFreeEspnBulletin(dayKey);
    bulletinDayCache.set(dayKey, {
      expiresAt: Date.now() + 2 * 60 * 1000,
      data: payload,
    });
    res.json(payload);
  } catch (err: unknown) {
    console.error('[/api/bulletin error]', err);
    const message = err instanceof Error ? err.message : 'Bülten alınırken sunucu hatası oluştu.';
    res.status(500).json({
      error: `Güncel bülten çekilemedi: ${message}`,
    });
  }
});

app.post('/api/bulletin/match-detail', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {match?: BulletinMatch};
    if (!body.match || !body.match.id || !body.match.homeTeam || !body.match.awayTeam) {
      res.status(400).json({error: 'Geçersiz maç bilgisi.'});
      return;
    }
    const detail = await fetchFreeEspnMatchDetail(body.match);
    res.json(detail);
  } catch (err: unknown) {
    console.error('[/api/bulletin/match-detail error]', err);
    const message = err instanceof Error ? err.message : 'Maç detayları alınamadı.';
    res.status(500).json({error: `Maç detayları çekilemedi: ${message}`});
  }
});

app.post('/api/bulletin/translate', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {text?: string};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.json({translatedText: ''});
      return;
    }
    const result = await translateTextServerSide(text);
    res.json({translatedText: result.text, translated: result.translated});
  } catch {
    res.status(500).json({error: 'Çeviri yapılamadı.'});
  }
});

const preAnalysisCache = new Map<string, {expiresAt: number; data: BulletinPreAnalysis}>();

function computeTimeToMatchLabel(match: BulletinMatch): string {
  const nowMs = Date.now();
  if (match.kickoffMs && Number.isFinite(match.kickoffMs)) {
    const diffMs = match.kickoffMs - nowMs;
    if (diffMs > 0) {
      const totalMins = Math.round(diffMs / 60000);
      if (totalMins < 60) return `Maça ${totalMins} dk`;
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      return mins > 0 ? `Maça ${hours} sa ${mins} dk` : `Maça ${hours} saat`;
    }
    const elapsedMins = Math.round(Math.abs(diffMs) / 60000);
    if (elapsedMins <= 140) return 'Canlı / Başladı';
    return 'Maç Tamamlandı';
  }
  return `Saat ${match.time} TSİ`;
}

async function fetchEspnMatchContext(match: BulletinMatch): Promise<{summaryText: string; hasConfirmedLineup: boolean; sourceUrl?: string}> {
  if (!match.sportPath || !match.eventId) {
    return {summaryText: '', hasConfirmedLineup: false};
  }
  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${match.sportPath}/summary?event=${match.eventId}`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(4500)});
    if (!resp.ok) return {summaryText: '', hasConfirmedLineup: false};

    const data = (await resp.json()) as {
      rosters?: Array<{
        team?: {displayName?: string};
        roster?: Array<{
          starter?: boolean;
          athlete?: {displayName?: string};
          position?: {abbreviation?: string};
        }>;
      }>;
      injuries?: Array<{
        team?: {displayName?: string};
        injuries?: Array<{
          status?: string;
          athlete?: {displayName?: string};
          details?: {type?: string};
        }>;
      }>;
      odds?: Array<{
        details?: string;
        overUnder?: number;
        moneyline?: {
          home?: {open?: {odds?: string}; close?: {odds?: string}; live?: {odds?: string}};
          away?: {open?: {odds?: string}; close?: {odds?: string}; live?: {odds?: string}};
          draw?: {open?: {odds?: string}; close?: {odds?: string}; live?: {odds?: string}};
        };
        total?: {
          over?: {open?: {line?: string; odds?: string}; close?: {line?: string; odds?: string}};
        };
      }>;
      header?: {
        competitions?: Array<{
          status?: {type?: {description?: string}};
          competitors?: Array<{
            homeAway?: string;
            team?: {displayName?: string};
            record?: Array<{summary?: string}>;
          }>;
        }>;
      };
    };

    const lines: string[] = [];
    let hasConfirmedLineup = false;

    const comp = data.header?.competitions?.[0];
    if (comp?.status?.type?.description) {
      lines.push(`Maç Durumu: ${comp.status.type.description}`);
    }
    for (const c of comp?.competitors ?? []) {
      const rec = c.record?.[0]?.summary;
      if (rec) {
        lines.push(`${c.team?.displayName} Sezon Kaydı: ${rec}`);
      }
    }

    for (const r of data.rosters ?? []) {
      const starters = (r.roster ?? []).filter((p) => p.starter).map((p) => p.athlete?.displayName).filter(Boolean);
      if (starters.length >= 5) {
        hasConfirmedLineup = true;
        lines.push(`${r.team?.displayName} Açıklanan İlk 11/İlk 5: ${starters.slice(0, 11).join(', ')}`);
      }
    }

    for (const inj of data.injuries ?? []) {
      const items = (inj.injuries ?? [])
        .slice(0, 6)
        .map((i) => `${i.athlete?.displayName || 'Oyuncu'} (${i.status || i.details?.type || 'Sakat'})`);
      if (items.length > 0) {
        lines.push(`${inj.team?.displayName} Sakat/Şüpheli: ${items.join(', ')}`);
      }
    }

    const firstOdd = data.odds?.[0];
    if (firstOdd) {
      const parts: string[] = [];
      if (firstOdd.details) parts.push(`Handikap/Favori: ${firstOdd.details}`);
      if (firstOdd.overUnder) parts.push(`Alt/Üst Barem: ${firstOdd.overUnder}`);
      const ml = firstOdd.moneyline;
      if (ml?.home?.open?.odds || ml?.home?.close?.odds) {
        parts.push(`Ev Oran(ABD): Açılış ${ml.home?.open?.odds || '-'} -> Güncel ${ml.home?.live?.odds || ml.home?.close?.odds || '-'}`);
      }
      if (ml?.away?.open?.odds || ml?.away?.close?.odds) {
        parts.push(`Dep Oran(ABD): Açılış ${ml.away?.open?.odds || '-'} -> Güncel ${ml.away?.live?.odds || ml.away?.close?.odds || '-'}`);
      }
      if (parts.length > 0) {
        lines.push(`Piyasa & Oranlar: ${parts.join(' | ')}`);
      }
    }

    const sourceUrl = match.sport === 'basketball'
      ? `https://www.espn.com/nba/game/_/gameId/${match.eventId}`
      : `https://www.espn.com/soccer/match/_/gameId/${match.eventId}`;

    return {summaryText: lines.join('\n'), hasConfirmedLineup, sourceUrl};
  } catch {
    return {summaryText: '', hasConfirmedLineup: false};
  }
}

function extractUrlCitations(interaction: unknown): Array<{url: string; title?: string}> {
  const sources: Array<{url: string; title?: string}> = [];
  const seen = new Set<string>();
  const steps = (interaction as {steps?: Array<{type?: string; content?: Array<{type?: string; annotations?: Array<{type?: string; url?: string; title?: string}>}>}>})?.steps ?? [];
  for (const step of steps) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({url: ann.url, title: ann.title});
            }
          }
        }
      }
    }
  }
  return sources;
}

app.post('/api/bulletin/pre-analysis', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {match?: BulletinMatch; forceRefresh?: boolean};
    const match = body.match;
    if (!match || !match.homeTeam || !match.awayTeam) {
      res.status(400).json({error: 'Geçersiz maç bilgisi.'});
      return;
    }

    const cached = preAnalysisCache.get(match.id);
    if (!body.forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    const timeRemaining = computeTimeToMatchLabel(match);
    const espnContext = await fetchEspnMatchContext(match);
    const {dateLabel} = getIstanbulDateInfo();

    const ai = getGeminiClient();
    const systemInstruction = `Sen "Nihai Karar" canlı spor analiz platformunun Türkçe Maç Önü İstihbarat ve Kadro Yorumu motorusun.
Verilen maç için Google Arama (ve mevcut canlı maç verisi) üzerinden güncel ilk 11 / muhtemel 11, sakat & kart cezalısı oyuncular, bahis piyasası oran hareketleri, takım son maç formu ve taktik beklentiyi analiz et.

ÇIKTI KURALI: Yanıtını YALNIZCA aşağıdaki JSON şemasında döndür, kesinlikle markdown dışında ekstra açıklama ekleme:
{
  "lineupStatusLabel": "İlk 11 Açıklandı" veya "Muhtemel 11",
  "homeLineup": {
    "status": "confirmed" | "probable",
    "keyPlayers": ["Oyuncu 1", "Oyuncu 2", "Oyuncu 3", "Oyuncu 4", "Oyuncu 5"],
    "missingPlayers": [{"name": "Oyuncu Adı", "reason": "injury" | "suspended", "detail": "Sakat" | "Kart Cezalısı"}]
  },
  "awayLineup": {
    "status": "confirmed" | "probable",
    "keyPlayers": ["Oyuncu 1", "Oyuncu 2", "Oyuncu 3", "Oyuncu 4", "Oyuncu 5"],
    "missingPlayers": [{"name": "Oyuncu Adı", "reason": "injury" | "suspended", "detail": "Sakat" | "Kart Cezalısı"}]
  },
  "marketAnalysis": {
    "oddsMovement": "Oran hareketi ve piyasa eğilimi (kısa, net)",
    "favorite": "Favori takım veya dengeli piyasa bilgisi",
    "goalExpectancy": "Gol / barem beklentisi (ör. 2.5 Üst eğilimi / düşük skor)",
    "scoreOutOf10": 7
  },
  "formTactics": {
    "recentForm": "Her iki takımın son 5 maç formu ve skor eğilimi",
    "tacticalNote": "Kısa taktik eşleşme ve baskı beklentisi",
    "scoreOutOf10": 8
  },
  "aiSynthesis": "Tüm verilerin birleşiminden çıkan net maç önü kararı ve önerilen canlı takip stratejisi (2-3 cümle)."
}`;

    const promptText = `Tarih: ${dateLabel}
Spor: ${match.sport === 'basketball' ? 'Basketbol' : 'Futbol'}
Lig: ${match.league}
Maç: ${match.homeTeam} vs ${match.awayTeam} (Saat TSİ ${match.time}, ${timeRemaining})
${espnContext.summaryText ? `\nCanlı Maç & Veri Özeti:\n${espnContext.summaryText}` : ''}

Lütfen Türkçe ve yüksek doğrulukla yukarıdaki JSON yapısını üret.`;

    let rawText = '';
    let usedGoogleSearch = false;
    let searchSources: Array<{url: string; title?: string}> = [];

    try {
      const searchInteraction = await ai.interactions.create(
        {
          model: 'gemini-flash-lite-latest',
          system_instruction: systemInstruction,
          input: promptText,
          tools: [{type: 'google_search'}],
          store: false,
        },
        {maxRetries: 0, timeout: 12000}
      );
      rawText = searchInteraction.output_text?.trim() || '';
      usedGoogleSearch = true;
      searchSources = extractUrlCitations(searchInteraction);
    } catch (searchErr) {
      console.warn('[/api/bulletin/pre-analysis google_search fallback]:', searchErr instanceof Error ? searchErr.message : searchErr);
      const fallbackInteraction = await ai.interactions.create({
        model: 'gemini-flash-lite-latest',
        system_instruction: systemInstruction,
        input: promptText,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });
      rawText = fallbackInteraction.output_text?.trim() || '';
    }

    if (!rawText) {
      res.status(502).json({error: 'Ön analiz oluşturulamadı, lütfen tekrar deneyin.'});
      return;
    }

    const parsed = extractJsonObject(rawText) as Partial<BulletinPreAnalysis>;
    const clampScore = (val: unknown) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return 6;
      return Math.max(1, Math.min(10, Math.round(n)));
    };

    const normalizeTeam = (
      team: Partial<BulletinPreAnalysis['homeLineup']> | undefined,
      fallbackStatus: 'confirmed' | 'probable'
    ): BulletinPreAnalysis['homeLineup'] => ({
      status: team?.status === 'confirmed' || fallbackStatus === 'confirmed' ? 'confirmed' : 'probable',
      keyPlayers: Array.isArray(team?.keyPlayers) ? team.keyPlayers.slice(0, 6).map(String) : [],
      missingPlayers: Array.isArray(team?.missingPlayers)
        ? team.missingPlayers
            .slice(0, 5)
            .map((m) => ({
              name: String(m?.name || ''),
              reason: (m?.reason === 'suspended' ? 'suspended' : 'injury') as 'injury' | 'suspended',
              detail: m?.detail ? String(m.detail) : m?.reason === 'suspended' ? 'Kart Cezalısı' : 'Sakat',
            }))
            .filter((m) => m.name.length > 0)
        : [],
    });

    const lineupStatusLabel =
      parsed.lineupStatusLabel ||
      (espnContext.hasConfirmedLineup ? 'İlk 11 Açıklandı' : 'Muhtemel 11');

    if (espnContext.sourceUrl && !searchSources.some((s) => s.url === espnContext.sourceUrl)) {
      searchSources.push({url: espnContext.sourceUrl, title: 'ESPN Maç Merkezi'});
    }

    const result: BulletinPreAnalysis = {
      matchId: match.id,
      timeBadge: `${timeRemaining} • ${lineupStatusLabel}`,
      lineupStatusLabel,
      homeLineup: normalizeTeam(parsed.homeLineup, espnContext.hasConfirmedLineup ? 'confirmed' : 'probable'),
      awayLineup: normalizeTeam(parsed.awayLineup, espnContext.hasConfirmedLineup ? 'confirmed' : 'probable'),
      marketAnalysis: {
        oddsMovement: String(parsed.marketAnalysis?.oddsMovement || 'Piyasa oranları açılış seviyesine yakın dengede.'),
        favorite: String(parsed.marketAnalysis?.favorite || `${match.homeTeam} hafif favori konumda.`),
        goalExpectancy: String(parsed.marketAnalysis?.goalExpectancy || 'Orta-yüksek tempo ve gol beklentisi öne çıkıyor.'),
        scoreOutOf10: clampScore(parsed.marketAnalysis?.scoreOutOf10),
      },
      formTactics: {
        recentForm: String(parsed.formTactics?.recentForm || 'Son haftalarda iki ekip de istikrarlı skor üretimi sergiliyor.'),
        tacticalNote: String(parsed.formTactics?.tacticalNote || 'Orta saha geçişleri ve erken baskı belirleyici olacak.'),
        scoreOutOf10: clampScore(parsed.formTactics?.scoreOutOf10),
      },
      aiSynthesis: String(
        parsed.aiSynthesis ||
          'Kadro dengesi ve piyasa beklentisi ışığında maçın ilk 20 dakikasındaki tempo ve xG verisi canlı takip edilerek karar verilmelidir.'
      ),
      sources: searchSources.slice(0, 4),
      usedGoogleSearch,
      generatedAt: new Date().toISOString(),
    };

    preAnalysisCache.set(match.id, {expiresAt: Date.now() + 10 * 60 * 1000, data: result});
    res.json(result);
  } catch (err: unknown) {
    console.error('[/api/bulletin/pre-analysis error]', err);
    const message = err instanceof Error ? err.message : 'Ön analiz alınırken hata oluştu.';
    res.status(500).json({error: `Ön analiz alınamadı: ${message}`});
  }
});

const LIVE_SCORE_LEAGUES: Array<{sport: 'football' | 'basketball'; league: string; path: string}> = [
  // Football (19 leagues)
  {sport: 'football', league: 'Süper Lig', path: 'soccer/tur.1'},
  {sport: 'football', league: 'Premier League', path: 'soccer/eng.1'},
  {sport: 'football', league: 'Championship', path: 'soccer/eng.2'},
  {sport: 'football', league: 'LaLiga', path: 'soccer/esp.1'},
  {sport: 'football', league: 'LaLiga 2', path: 'soccer/esp.2'},
  {sport: 'football', league: 'Bundesliga', path: 'soccer/ger.1'},
  {sport: 'football', league: '2. Bundesliga', path: 'soccer/ger.2'},
  {sport: 'football', league: 'Serie A', path: 'soccer/ita.1'},
  {sport: 'football', league: 'Ligue 1', path: 'soccer/fra.1'},
  {sport: 'football', league: 'Eredivisie', path: 'soccer/ned.1'},
  {sport: 'football', league: 'Liga Portugal', path: 'soccer/por.1'},
  {sport: 'football', league: 'Belçika Pro League', path: 'soccer/bel.1'},
  {sport: 'football', league: 'İskoçya Premiership', path: 'soccer/sco.1'},
  {sport: 'football', league: 'İsviçre Super League', path: 'soccer/sui.1'},
  {sport: 'football', league: 'Avusturya Bundesliga', path: 'soccer/aut.1'},
  {sport: 'football', league: 'Norveç Eliteserien', path: 'soccer/nor.1'},
  {sport: 'football', league: 'Şampiyonlar Ligi', path: 'soccer/uefa.champions'},
  {sport: 'football', league: 'Avrupa Ligi', path: 'soccer/uefa.europa'},
  {sport: 'football', league: 'Konferans Ligi', path: 'soccer/uefa.europa.conf'},
  // Basketball (4 leagues)
  {sport: 'basketball', league: 'NBA', path: 'basketball/nba'},
  {sport: 'basketball', league: 'WNBA', path: 'basketball/wnba'},
  {sport: 'basketball', league: 'NCAA Erkek', path: 'basketball/mens-college-basketball'},
  {sport: 'basketball', league: 'NCAA Kadın', path: 'basketball/womens-college-basketball'},
];

interface EspnScoreboardEvent {
  id?: string;
  date?: string;
  status?: {
    clock?: number;
    displayClock?: string;
    period?: number;
    type?: {
      name?: string;
      state?: string;
      shortDetail?: string;
      detail?: string;
    };
  };
  competitions?: Array<{
    competitors?: Array<{
      homeAway?: 'home' | 'away';
      score?: string;
      team?: {displayName?: string; shortDisplayName?: string};
    }>;
  }>;
}

function formatLiveClock(
  sport: 'football' | 'basketball',
  status: EspnScoreboardEvent['status'],
  kickoffTime: string
): {state: 'pre' | 'in' | 'post'; clockDisplay: string} {
  const rawState = status?.type?.state;
  const typeName = status?.type?.name || '';
  const shortDetail = (status?.type?.shortDetail || '').trim();
  const detail = (status?.type?.detail || '').trim();
  const displayClock = (status?.displayClock || '').trim();
  const period = Number(status?.period ?? 0);

  if (rawState === 'post' || typeName.includes('FINAL') || typeName.includes('FULL_TIME')) {
    return {state: 'post', clockDisplay: 'MS'};
  }

  if (rawState === 'in') {
    if (
      typeName === 'STATUS_HALFTIME' ||
      shortDetail.toUpperCase() === 'HT' ||
      detail.toLowerCase().includes('halftime')
    ) {
      return {state: 'in', clockDisplay: 'İY'};
    }

    if (sport === 'football') {
      if (shortDetail && /\d/.test(shortDetail)) {
        return {state: 'in', clockDisplay: shortDetail.includes("'") ? shortDetail : `${shortDetail}'`};
      }
      if (displayClock) {
        return {state: 'in', clockDisplay: displayClock.includes("'") ? displayClock : `${displayClock}'`};
      }
      return {state: 'in', clockDisplay: 'Canlı'};
    }

    // Basketball live period + clock formatting
    if (shortDetail.toLowerCase().includes('end of')) {
      return {state: 'in', clockDisplay: period > 0 ? `${period}.Ç Sonu` : 'Periyot Sonu'};
    }
    if (period > 0) {
      const pLabel = period <= 4 ? `${period}.Ç` : `UZ${period - 4 > 1 ? period - 4 : ''}`;
      return {
        state: 'in',
        clockDisplay: displayClock ? `${pLabel} ${displayClock}` : pLabel,
      };
    }
    return {state: 'in', clockDisplay: shortDetail || displayClock || 'Canlı'};
  }

  if (typeName === 'STATUS_POSTPONED' || shortDetail.toLowerCase().includes('postponed')) {
    return {state: 'pre', clockDisplay: 'Ertelendi'};
  }

  return {state: 'pre', clockDisplay: kickoffTime};
}

function getCompactIstanbulDate(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(target)
    .replace(/-/g, '');
}

async function fetchLeagueEvents(
  item: {sport: 'football' | 'basketball'; league: string; path: string},
  dateCompact: string
): Promise<EspnScoreboardEvent[]> {
  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${item.path}/scoreboard?dates=${dateCompact}`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(5500)});
    if (!resp.ok) return [];
    const data = (await resp.json()) as {events?: EspnScoreboardEvent[]};
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

async function fetchLeagueDefaultEvents(item: {
  sport: 'football' | 'basketball';
  league: string;
  path: string;
}): Promise<EspnScoreboardEvent[]> {
  try {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${item.path}/scoreboard`;
    const resp = await fetch(url, {signal: AbortSignal.timeout(5500)});
    if (!resp.ok) return [];
    const data = (await resp.json()) as {events?: EspnScoreboardEvent[]};
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

app.get('/api/live-scores', async (_req, res) => {
  try {
    const todayCompact = getCompactIstanbulDate(0);
    const nowMs = Date.now();
    const minWindowMs = nowMs - 16 * 3600 * 1000;
    const maxWindowMs = nowMs + 24 * 3600 * 1000;

    const results = await Promise.allSettled(
      LIVE_SCORE_LEAGUES.map(async (item) => {
        const [todayEvents, defaultEvents] = await Promise.all([
          fetchLeagueEvents(item, todayCompact),
          fetchLeagueDefaultEvents(item),
        ]);

        const byEventId = new Map<string, EspnScoreboardEvent>();
        for (const ev of todayEvents) {
          if (ev.id) byEventId.set(ev.id, ev);
        }
        // Merge live events or nearby-window events from default scoreboard (handles midnight/US timezones without pulling weeks-old fixtures)
        for (const ev of defaultEvents) {
          if (!ev.id || byEventId.has(ev.id)) continue;
          const evState = ev.status?.type?.state;
          const kickoffMs = ev.date ? new Date(ev.date).getTime() : 0;
          if (evState === 'in' || (kickoffMs >= minWindowMs && kickoffMs <= maxWindowMs)) {
            byEventId.set(ev.id, ev);
          }
        }

        const parsedMatches: LiveMatch[] = [];
        for (const ev of byEventId.values()) {
          const comp = ev.competitions?.[0];
          const competitors = comp?.competitors ?? [];
          const home = competitors.find((c) => c.homeAway === 'home');
          const away = competitors.find((c) => c.homeAway === 'away');
          const homeTeam = home?.team?.displayName || home?.team?.shortDisplayName;
          const awayTeam = away?.team?.displayName || away?.team?.shortDisplayName;
          if (!homeTeam || !awayTeam || !ev.id) continue;

          const kickoffTime = ev.date ? formatIstanbulTime(ev.date) : '--:--';
          const kickoffMs = ev.date ? new Date(ev.date).getTime() || 0 : 0;
          const {state, clockDisplay} = formatLiveClock(item.sport, ev.status, kickoffTime);

          const homeScoreNum = Number.parseInt(String(home?.score ?? '0'), 10);
          const awayScoreNum = Number.parseInt(String(away?.score ?? '0'), 10);

          parsedMatches.push({
            id: `espn-${item.path.replace(/\//g, '-')}-${ev.id}`,
            eventId: ev.id,
            sport: item.sport,
            sportPath: item.path,
            league: item.league,
            homeTeam,
            awayTeam,
            homeScore: Number.isFinite(homeScoreNum) ? homeScoreNum : 0,
            awayScore: Number.isFinite(awayScoreNum) ? awayScoreNum : 0,
            state,
            clockDisplay,
            kickoffMs,
            kickoffTime,
          });
        }
        return parsedMatches;
      })
    );

    const allMatches: LiveMatch[] = [];
    for (const r of results) {
      if (r.status === 'fulfilled') {
        allMatches.push(...r.value);
      }
    }

    const stateOrder: Record<LiveMatch['state'], number> = {in: 0, pre: 1, post: 2};
    allMatches.sort((a, b) => {
      if (stateOrder[a.state] !== stateOrder[b.state]) {
        return stateOrder[a.state] - stateOrder[b.state];
      }
      if (a.state === 'post') return b.kickoffMs - a.kickoffMs;
      return a.kickoffMs - b.kickoffMs;
    });

    res.json({
      matches: allMatches,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    console.error('[/api/live-scores error]', err);
    res.status(500).json({error: 'Canlı skorlar alınamadı.'});
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nihai Karar server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

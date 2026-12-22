import Tesseract from 'tesseract.js';
import type {MatchRawStats} from '../types.ts';

function extractPairNearKeywords(lines: string[], keywords: string[]): [number | null, number | null] {
  for (const rawLine of lines) {
    const lower = rawLine.toLowerCase();
    if (!keywords.some((k) => lower.includes(k))) continue;
    const nums = rawLine.match(/\d+(?:[.,]\d+)?/g);
    if (nums && nums.length >= 2) {
      const a = Number(nums[0].replace(',', '.'));
      const b = Number(nums[nums.length - 1].replace(',', '.'));
      if (Number.isFinite(a) && Number.isFinite(b)) {
        return [a, b];
      }
    }
  }
  return [null, null];
}

export function parseFotMobTextToRawStats(text: string): MatchRawStats {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Extract minute (e.g. 72', 31', HT, İY)
  let minute = 45;
  let isHalfTime = false;
  for (const line of lines) {
    if (/\b(İY|HT|Devre Arası|Half Time)\b/i.test(line)) {
      minute = 45;
      isHalfTime = true;
      break;
    }
    const minMatch = line.match(/\b(\d{1,2})(?:\+\d)?\s*['’]/);
    if (minMatch) {
      const m = Number(minMatch[1]);
      if (m >= 1 && m <= 120) {
        minute = m;
        break;
      }
    }
  }

  // Extract score (e.g. 1 - 0 or 2:1)
  let homeScore = 0;
  let awayScore = 0;
  for (const line of lines) {
    const scoreMatch = line.match(/(?:^|\s)(\d{1,2})\s*[-:]\s*(\d{1,2})(?:\s|$)/);
    if (scoreMatch) {
      const h = Number(scoreMatch[1]);
      const a = Number(scoreMatch[2]);
      if (h <= 15 && a <= 15) {
        homeScore = h;
        awayScore = a;
        break;
      }
    }
  }

  // Extract stats pairs
  const [xgH, xgA] = extractPairNearKeywords(lines, [
    'beklenen gol',
    'expected goals',
    'xg',
  ]);
  const [shotsH, shotsA] = extractPairNearKeywords(lines, [
    'toplam şut',
    'toplam sut',
    'total shots',
    'şutlar',
  ]);
  const [sotH, sotA] = extractPairNearKeywords(lines, [
    'isabetli şut',
    'isabetli sut',
    'shots on target',
    'kale içi',
  ]);
  const [bcH, bcA] = extractPairNearKeywords(lines, [
    'büyük fırsat',
    'buyuk firsat',
    'big chances',
    'net gol',
  ]);
  const [rcsH, rcsA] = extractPairNearKeywords(lines, [
    'ceza sahası',
    'ceza sahasi',
    'touches in opposition',
    'rcs',
    'rakip ceza',
  ]);

  const fullTextLower = text.toLowerCase();
  const hasPenaltyText = /\(p\)|penaltı|penalty/i.test(fullTextLower);

  // Heuristic for team names if "A - B" or "A vs B" appears
  let homeTeam = 'Ev Sahibi';
  let awayTeam = 'Deplasman';
  for (const line of lines.slice(0, 12)) {
    const vsMatch = line.match(/^([A-Za-zÇĞİÖŞÜçğıöşü0-9.\s]{2,24})\s+(?:vs|-)\s+([A-Za-zÇĞİÖŞÜçğıöşü0-9.\s]{2,24})$/i);
    if (vsMatch) {
      homeTeam = vsMatch[1].trim();
      awayTeam = vsMatch[2].trim();
      break;
    }
  }

  return {
    homeTeam,
    awayTeam,
    league: 'Bilinmeyen Lig',
    minute,
    homeScore,
    awayScore,
    isDerby: false,
    isHalfTime,
    momentum: 'Orta',
    momentumPeakLast10: false,
    statsPeriod: minute >= 46 ? '2H' : '1H',
    home: {
      goals: homeScore,
      xg: xgH,
      shotsOnTarget: Math.round(sotH ?? 0),
      totalShots: Math.round(shotsH ?? 0),
      bigChances: bcH !== null ? Math.round(bcH) : null,
      boxTouches: rcsH !== null ? Math.round(rcsH) : null,
      hasPenalty: hasPenaltyText,
    },
    away: {
      goals: awayScore,
      xg: xgA,
      shotsOnTarget: Math.round(sotA ?? 0),
      totalShots: Math.round(shotsA ?? 0),
      bigChances: bcA !== null ? Math.round(bcA) : null,
      boxTouches: rcsA !== null ? Math.round(rcsA) : null,
      hasPenalty: false,
    },
  };
}

export async function runTesseractFallbackOCR(
  imageDataUrls: string[],
  onProgress?: (status: string) => void
): Promise<{rawStats: MatchRawStats; extractedText: string}> {
  const texts: string[] = [];

  for (let i = 0; i < imageDataUrls.length; i++) {
    onProgress?.(`Tesseract OCR ile görsel okunuyor (${i + 1}/${imageDataUrls.length})...`);
    try {
      const result = await Tesseract.recognize(imageDataUrls[i], 'tur+eng', {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress?.(
              `Tesseract OCR okuyor (${i + 1}/${imageDataUrls.length}): %${Math.round(m.progress * 100)}`
            );
          }
        },
      });
      if (result.data?.text) {
        texts.push(result.data.text);
      }
    } catch {
      // Fallback to English model if 'tur' download fails offline
      try {
        const resultEn = await Tesseract.recognize(imageDataUrls[i], 'eng');
        if (resultEn.data?.text) {
          texts.push(resultEn.data.text);
        }
      } catch {
        // Ignore individual image failure so user still gets editable form
      }
    }
  }

  const combinedText = texts.join('\n');
  return {
    rawStats: parseFotMobTextToRawStats(combinedText),
    extractedText: combinedText,
  };
}

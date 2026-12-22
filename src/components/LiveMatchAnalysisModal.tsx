import React, {useEffect, useRef, useState} from 'react';
import {ArrowLeft, Loader2, Paperclip, Send, Trash2, X} from 'lucide-react';
import {AnalysisOutputCard} from './AnalysisOutputCard.tsx';
import {MatchStatsEditForm} from './MatchStatsEditForm.tsx';
import {compressImageFile, type CompressedImageItem} from '../lib/imageCompression.ts';
import {runTesseractFallbackOCR} from '../lib/ocrFallback.ts';
import {analyzeMatch} from '../lib/rulebook.ts';
import type {AnalysisResult, AnalysisRuleSettings, LiveMatch, MatchRawStats} from '../types.ts';

interface LiveMatchAnalysisModalProps {
  match: LiveMatch;
  analyses: AnalysisResult[];
  ruleSettings: AnalysisRuleSettings;
  onClose: () => void;
  onAddAnalyses: (matchId: string, results: AnalysisResult[]) => void;
  onDeleteAnalysis: (matchId: string, analysisId: string) => void;
  onUpdateAnalysis: (updated: AnalysisResult) => void;
}

export function LiveMatchAnalysisModal({
  match,
  analyses,
  ruleSettings,
  onClose,
  onAddAnalyses,
  onDeleteAnalysis,
  onUpdateAnalysis,
}: LiveMatchAnalysisModalProps) {
  const [inputText, setInputText] = useState('');
  const [pendingImages, setPendingImages] = useState<CompressedImageItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [fallbackOcrStats, setFallbackOcrStats] = useState<MatchRawStats | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [analyses.length, isLoading, isCompressing, fallbackOcrStats]);

  useEffect(() => {
    return () => {
      setPendingImages([]);
    };
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 6 - pendingImages.length);
    if (list.length === 0) return;

    setIsCompressing(true);
    setLoadingStatus('Görseller sıkıştırılıyor ve optimize ediliyor...');
    setErrorText(null);
    try {
      const compressed = await Promise.all(list.map((f) => compressImageFile(f, 1024, 0.8)));
      setPendingImages((prev) => [...prev, ...compressed].slice(0, 6));
    } catch {
      setErrorText('Seçilen görseller okunamadı.');
    } finally {
      setIsCompressing(false);
      setLoadingStatus('');
    }
  };

  const enrichFallbackStats = (raw: MatchRawStats): MatchRawStats => ({
    ...raw,
    homeTeam: raw.homeTeam === 'Ev Sahibi' ? match.homeTeam : raw.homeTeam,
    awayTeam: raw.awayTeam === 'Deplasman' ? match.awayTeam : raw.awayTeam,
    league: raw.league === 'Bilinmeyen Lig' ? match.league : raw.league,
    homeScore: raw.homeScore === 0 && match.state !== 'pre' ? match.homeScore : raw.homeScore,
    awayScore: raw.awayScore === 0 && match.state !== 'pre' ? match.awayScore : raw.awayScore,
  });

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if ((!trimmed && pendingImages.length === 0) || isLoading || isCompressing) return;

    const currentImages = [...pendingImages];
    setInputText('');
    setPendingImages([]);
    setErrorText(null);
    setFallbackOcrStats(null);
    setIsLoading(true);
    setLoadingStatus('Görseller sıkıştırılıyor ve analiz ediliyor...');

    const promptText =
      trimmed ||
      `${match.homeTeam} - ${match.awayTeam} (${match.league}) maçının yüklenen FotMob ekran görüntülerindeki ham istatistikleri oku.`;

    try {
      const resp = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: promptText,
          images: currentImages.map((img) => ({dataUrl: img.dataUrl, mimeType: img.mimeType})),
          ruleSettings,
        }),
      });

      const data = (await resp.json()) as {
        intent?: 'analyze_matches' | 'update_rules' | 'chat';
        analyses?: AnalysisResult[];
        reply?: string;
        code?: string;
        error?: string;
      };

      if ((resp.status === 429 || data.code === 'QUOTA_EXCEEDED') && currentImages.length > 0) {
        const ocrRes = await runTesseractFallbackOCR(
          currentImages.map((img) => img.dataUrl),
          (status) => setLoadingStatus(status)
        );
        setFallbackNotice(
          'Gemini 429 kota sınırına ulaşıldı. Görseller Tesseract.js ile yerel olarak okundu; değerleri kontrol edip tek dokunuşla hesaplayın.'
        );
        setFallbackOcrStats(enrichFallbackStats(ocrRes.rawStats));
        return;
      }

      if (!resp.ok || data.error) {
        setErrorText(data.error || 'Analiz alınamadı.');
        return;
      }

      if (data.intent === 'analyze_matches' && Array.isArray(data.analyses) && data.analyses.length > 0) {
        onAddAnalyses(match.id, data.analyses);
      } else {
        setErrorText(
          data.reply || 'Görselde FotMob maç istatistikleri tespit edilemedi. Lütfen istatistik ekran görüntüsü yükleyin.'
        );
      }
    } catch {
      if (currentImages.length > 0) {
        const ocrRes = await runTesseractFallbackOCR(
          currentImages.map((img) => img.dataUrl),
          (status) => setLoadingStatus(status)
        );
        setFallbackNotice(
          'Bağlantı kesintisi nedeniyle görseller Tesseract.js ile okundu. Değerleri kontrol edip hesaplayın.'
        );
        setFallbackOcrStats(enrichFallbackStats(ocrRes.rawStats));
      } else {
        setErrorText('Bağlantı hatası oluştu. Lütfen tekrar deneyin.');
      }
    } finally {
      // Release base64 buffers from RAM immediately after analysis completes
      currentImages.length = 0;
      setIsLoading(false);
      setLoadingStatus('');
    }
  };

  const handleCalculateFallback = (stats: MatchRawStats) => {
    const calculated = analyzeMatch(stats, ruleSettings);
    onAddAnalyses(match.id, [calculated]);
    setFallbackOcrStats(null);
    setFallbackNotice('');
  };

  const isLive = match.state === 'in';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#1A1D24] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${match.homeTeam} - ${match.awayTeam} Analiz Ekranı`}
    >
      {/* Top Bar with Prominent Back Button + Live Match Scoreboard */}
      <header className="sticky top-0 z-20 border-b border-[#2B303C] bg-[#1A1D24]/95 px-3 py-2.5 backdrop-blur-md pt-safe">
        <div className="mx-auto max-w-2xl flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#343C4E] bg-[#222630] px-3 text-xs font-bold text-white hover:border-[#F5B800] hover:text-[#F5B800] active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Geri</span>
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
              <span>{match.sport === 'basketball' ? '🏀' : '⚽'}</span>
              <span className="truncate font-medium">{match.league}</span>
              <span>·</span>
              <span className={`font-bold tabular-nums ${isLive ? 'text-emerald-400' : 'text-slate-300'}`}>
                {match.clockDisplay}
              </span>
            </div>
            <p className="truncate text-xs sm:text-sm font-bold text-white tabular-nums">
              {match.homeTeam}{' '}
              <span className="text-[#F5B800] px-1">
                {match.state === 'pre' ? 'vs' : `${match.homeScore} - ${match.awayScore}`}
              </span>{' '}
              {match.awayTeam}
            </p>
          </div>
        </div>
      </header>

      {/* Scrollable Per-Match Persistent Analysis Thread */}
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-32">
        <div className="mx-auto max-w-2xl space-y-3.5">
          {analyses.length === 0 && !isLoading && !fallbackOcrStats && (
            <div className="rounded-2xl border border-[#323846] bg-[#222630]/75 p-4 space-y-2">
              <p className="text-xs font-bold text-[#F5B800]">Maç İçi Canlı Analiz Alanı</p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Bu maçın FotMob Bilgiler ve İstatistikler ekran görüntülerini alttaki ataş simgesine dokunarak yükleyin. Yapılan tüm analizler maç bitse dahi siz silene kadar burada ve Kuponlar sekmesinde kalıcı olarak saklanır.
              </p>
            </div>
          )}

          {analyses.map((analysis) => (
            <div key={analysis.id} className="relative group">
              <button
                type="button"
                onClick={() => onDeleteAnalysis(match.id, analysis.id)}
                aria-label="Analiz kartını sil"
                title="Analiz kartını sil"
                className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-lg border border-[#323846] bg-[#1A1D24]/90 text-slate-400 hover:text-[#DB372D] hover:border-[#DB372D]/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <AnalysisOutputCard
                result={analysis}
                showLeagueMeta
                ruleSettings={ruleSettings}
                onUpdateResult={onUpdateAnalysis}
              />
            </div>
          ))}

          {(isLoading || isCompressing) && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#F5B800]/40 bg-[#222630] px-4 py-3 text-xs font-medium text-slate-200 shadow-md">
                <Loader2 className="w-4 h-4 animate-spin text-[#F5B800] shrink-0" />
                <span>{loadingStatus || 'Görseller sıkıştırılıyor ve analiz ediliyor...'}</span>
              </div>
            </div>
          )}

          {errorText && (
            <div className="rounded-xl border border-[#DB372D]/50 bg-[#DB372D]/10 px-3.5 py-2.5 text-xs text-red-200">
              {errorText}
            </div>
          )}

          {fallbackOcrStats && !isLoading && (
            <MatchStatsEditForm
              initialStats={fallbackOcrStats}
              title="Yedek OCR Okuması (Tesseract.js)"
              noticeText={fallbackNotice}
              submitLabel="Hesapla ve Analiz Et"
              onSubmit={handleCalculateFallback}
              onCancel={() => {
                setFallbackOcrStats(null);
                setFallbackNotice('');
              }}
            />
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Chat / Screenshot Upload Bar */}
      <div className="border-t border-[#2E3442] bg-[#1A1D24]/95 px-4 py-2.5 backdrop-blur-md pb-safe">
        <div className="mx-auto max-w-2xl">
          {isCompressing && (
            <div className="flex items-center gap-2 pb-2 text-xs font-semibold text-[#F5B800]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Görseller sıkıştırılıyor (%80 JPEG, maks 1024px)...</span>
            </div>
          )}

          {pendingImages.length > 0 && !isCompressing && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 pt-0.5">
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#F5B800]/60 bg-[#222630]"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImages((prev) => prev.filter((item) => item.id !== img.id))}
                    aria-label="Görseli kaldır"
                    className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white hover:bg-[#DB372D]"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              <span className="text-[11px] text-slate-400 whitespace-nowrap pl-1">
                {pendingImages.length} görsel sıkıştırıldı (1024px, %80 JPEG)
              </span>
            </div>
          )}

          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
          >
            <div className="flex-1 flex items-center min-h-[46px] rounded-xl border border-[#363D4E] bg-[#222630] focus-within:border-[#F5B800] px-1.5 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isCompressing}
                aria-label="Çoklu FotMob görseli yükle"
                title="Çoklu FotMob görseli yükle"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#F5B800] hover:bg-white/5 active:scale-95 disabled:opacity-40 transition-colors shrink-0"
              >
                <Paperclip className="w-5 h-5 -rotate-45" />
              </button>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="FotMob görseli ekleyin veya not yazın..."
                className="flex-1 bg-transparent px-2 text-sm text-white placeholder:text-slate-500 focus:outline-none min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || isCompressing || (!inputText.trim() && pendingImages.length === 0)}
              aria-label="Analiz Et"
              className="min-w-[46px] min-h-[46px] flex items-center justify-center rounded-xl bg-[#F5B800] text-[#1A1D24] disabled:opacity-40 hover:brightness-105 active:scale-95 transition shrink-0"
            >
              <Send className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

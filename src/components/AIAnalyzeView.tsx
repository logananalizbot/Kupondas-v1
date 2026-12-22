import React, {useEffect, useRef, useState} from 'react';
import {Loader2, Paperclip, Send, Trash2, X} from 'lucide-react';
import {AnalysisOutputCard} from './AnalysisOutputCard.tsx';
import {MatchStatsEditForm} from './MatchStatsEditForm.tsx';
import {RichText} from './RichText.tsx';
import {compressImageFile, type CompressedImageItem} from '../lib/imageCompression.ts';
import {runTesseractFallbackOCR} from '../lib/ocrFallback.ts';
import {analyzeMatch} from '../lib/rulebook.ts';
import type {AnalysisResult, AnalysisRuleSettings, ChatMessage, MatchRawStats} from '../types.ts';

interface AIAnalyzeViewProps {
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onClearMessageImages: (messageId: string) => void;
  onClearChat: () => void;
  onDeleteMessage: (messageId: string, analysisId?: string) => void;
  onSaveAnalyses: (results: AnalysisResult[]) => void;
  onUpdateAnalysis: (updated: AnalysisResult) => void;
  ruleSettings: AnalysisRuleSettings;
  onUpdateRuleSettings: (next: AnalysisRuleSettings) => void;
}

const QUICK_PROMPTS = [
  'Kural kitabını özetle',
  'Süper Lig barajını 60 yap',
  'Saha etiketlerini kapat',
];

export function AIAnalyzeView({
  messages,
  onAddMessage,
  onClearMessageImages,
  onClearChat,
  onDeleteMessage,
  onSaveAnalyses,
  onUpdateAnalysis,
  ruleSettings,
  onUpdateRuleSettings,
}: AIAnalyzeViewProps) {
  const [inputText, setInputText] = useState('');
  const [pendingImages, setPendingImages] = useState<CompressedImageItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [fallbackOcrStats, setFallbackOcrStats] = useState<MatchRawStats | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const pendingImageMsgIdRef = useRef<string | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, isLoading, isCompressing]);

  const readFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 8 - pendingImages.length);

    if (list.length === 0) return;

    setIsCompressing(true);
    setLoadingStatus('Görseller sıkıştırılıyor ve optimize ediliyor...');

    try {
      const compressedList = await Promise.all(
        list.map((f) => compressImageFile(f, 1024, 0.8))
      );
      setPendingImages((prev) => [...prev, ...compressedList].slice(0, 8));
    } catch (err) {
      console.error('Image compression error:', err);
    } finally {
      setIsCompressing(false);
      setLoadingStatus('');
    }
  };

  const handleSend = async (customText?: string) => {
    const textToSend = (customText ?? inputText).trim();
    if ((!textToSend && pendingImages.length === 0) || isLoading || isCompressing) return;

    const currentImages = [...pendingImages];
    setInputText('');
    setPendingImages([]);

    const userMsgId = `msg-u-${Date.now()}`;
    if (currentImages.length > 0) {
      pendingImageMsgIdRef.current = userMsgId;
    }

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: textToSend || undefined,
      imagePreviewUrl: currentImages[0]?.dataUrl,
      imageUrls: currentImages.map((c) => c.dataUrl),
      imageCount: currentImages.length > 0 ? currentImages.length : undefined,
      timestamp: new Date().toISOString(),
    };
    onAddMessage(userMsg);
    setIsLoading(true);
    setLoadingStatus('Görseller sıkıştırılıyor ve analiz ediliyor...');

    try {
      const historyPayload = messages
        .filter((m) => !m.isError && m.text)
        .slice(-6)
        .map((m) => ({role: m.role, text: m.text ?? ''}));

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: textToSend,
          images: currentImages.map((img) => ({dataUrl: img.dataUrl, mimeType: img.mimeType})),
          history: historyPayload,
          ruleSettings,
        }),
      });

      const data = (await response.json()) as {
        intent?: 'analyze_matches' | 'update_rules' | 'chat';
        analyses?: AnalysisResult[];
        reply?: string;
        updatedSettings?: AnalysisRuleSettings;
        changedKeys?: string[];
        code?: string;
        error?: string;
      };

      if ((response.status === 429 || data.code === 'QUOTA_EXCEEDED') && currentImages.length > 0) {
        const ocrRes = await runTesseractFallbackOCR(
          currentImages.map((img) => img.dataUrl),
          (status) => setLoadingStatus(status)
        );
        setFallbackNotice(
          'Gemini 429 kota sınırına ulaşıldı. Görseller Tesseract.js ile yerel olarak okundu; değerleri kontrol edip tek dokunuşla hesaplayın.'
        );
        setFallbackOcrStats(ocrRes.rawStats);
        return;
      }

      if (!response.ok || data.error) {
        onAddMessage({
          id: `msg-e-${Date.now()}`,
          role: 'assistant',
          text: data.error || 'Sunucudan yanıt alınamadı.',
          isError: true,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (data.intent === 'analyze_matches' && Array.isArray(data.analyses) && data.analyses.length > 0) {
        onSaveAnalyses(data.analyses);
        onAddMessage({
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          analyses: data.analyses,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (data.intent === 'update_rules' && data.updatedSettings) {
        onUpdateRuleSettings(data.updatedSettings);
        onAddMessage({
          id: `msg-r-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          updatedSettingsNote:
            data.changedKeys && data.changedKeys.length > 0
              ? data.changedKeys.join(' · ')
              : undefined,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      onAddMessage({
        id: `msg-c-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Size nasıl yardımcı olabilirim?',
        timestamp: new Date().toISOString(),
      });
    } catch {
      if (currentImages.length > 0) {
        const ocrRes = await runTesseractFallbackOCR(
          currentImages.map((img) => img.dataUrl),
          (status) => setLoadingStatus(status)
        );
        setFallbackNotice(
          'Bağlantı kesintisi nedeniyle görseller Tesseract.js ile yerel olarak okundu. Değerleri kontrol edip hesaplayın.'
        );
        setFallbackOcrStats(ocrRes.rawStats);
      } else {
        onAddMessage({
          id: `msg-err-${Date.now()}`,
          role: 'assistant',
          text: 'Bağlantı hatası oluştu. İnternet bağlantınızı kontrol edip tekrar deneyin.',
          isError: true,
          timestamp: new Date().toISOString(),
        });
      }
    } finally {
      // Immediately clear base64 image data from RAM & state once analysis finishes
      currentImages.length = 0;
      if (pendingImageMsgIdRef.current === userMsgId) {
        onClearMessageImages(userMsgId);
        pendingImageMsgIdRef.current = null;
      }
      setIsLoading(false);
      setLoadingStatus('');
    }
  };

  const handleCalculateFallback = (stats: MatchRawStats) => {
    const calculated = analyzeMatch(stats, ruleSettings);
    onSaveAnalyses([calculated]);
    onAddMessage({
      id: `msg-a-${Date.now()}`,
      role: 'assistant',
      analyses: [calculated],
      timestamp: new Date().toISOString(),
    });
    setFallbackOcrStats(null);
    setFallbackNotice('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    void readFiles(e.dataTransfer.files);
  };

  return (
    <div
      className="flex flex-col h-[100dvh] bg-[#1A1D24]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#2B303C] bg-[#1A1D24]/95 px-4 py-3 backdrop-blur-md pt-safe">
        <div>
          <h1 className="text-lg font-bold text-white leading-tight">AI Analiz</h1>
          <p className="text-[11.5px] text-slate-400">Canlı görsel okuma · Türkçe sohbet · Kural güncelleme</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            aria-label="Tüm sohbeti temizle"
            title="Tüm sohbeti temizle"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#323846] bg-[#222630] text-slate-400 hover:text-[#EF4444] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </header>

      {/* Drag overlay indicator */}
      {isDragging && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-xs pointer-events-none">
          <div className="rounded-2xl border-2 border-dashed border-[#F5B800] bg-[#222630] px-6 py-4 text-center">
            <p className="text-sm font-bold text-[#F5B800]">Görselleri buraya bırakın</p>
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-44">
        <div className="mx-auto max-w-2xl space-y-4">
          {/* Empty State Helper Prompts */}
          {messages.length === 0 && (
            <div className="rounded-2xl border border-[#323846] bg-[#222630]/70 p-4 space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                Maç istatistik ekran görüntülerini alttaki ataş simgesine dokunarak yükleyebilir veya sohbetten analiz ve kural değişikliği talep edebilirsiniz.
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSend(prompt)}
                    className="min-h-[34px] rounded-lg border border-[#3A4152] bg-[#1A1D24] px-3 text-xs font-medium text-slate-200 hover:border-[#F5B800]/60 hover:text-[#F5B800] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chat Thread */}
          <div className="space-y-3.5">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                const imagesToRender =
                  msg.imageUrls && msg.imageUrls.length > 0
                    ? msg.imageUrls
                    : msg.imagePreviewUrl
                    ? [msg.imagePreviewUrl]
                    : [];

                return (
                  <div key={msg.id} className="relative group flex justify-end">
                    <div className="relative max-w-[85%] space-y-2 rounded-2xl bg-[#F5B800] px-4 py-2.5 text-[#1A1D24] pr-9">
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="Mesajı sil"
                        title="Mesajı sil"
                        className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-md text-[#1A1D24]/60 hover:text-[#DB372D] hover:bg-black/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {imagesToRender.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {imagesToRender.map((url, i) => (
                            <img
                              key={i}
                              src={url}
                              alt="Yüklenen istatistik görseli"
                              className="max-h-48 max-w-full rounded-xl border border-black/15 object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ))}
                        </div>
                      ) : (msg.imageCount ?? 0) > 0 ? (
                        <p className="text-xs font-semibold text-[#1A1D24]/85">
                          📷 {msg.imageCount} ekran görüntüsü analiz edildi
                        </p>
                      ) : null}
                      {msg.text && <p className="text-sm font-medium whitespace-pre-wrap">{msg.text}</p>}
                    </div>
                  </div>
                );
              }

              if (msg.analyses && msg.analyses.length > 0) {
                return (
                  <div key={msg.id} className="space-y-3">
                    {msg.analyses.map((analysis) => (
                      <div key={analysis.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id, analysis.id)}
                          aria-label="Analiz kartını sil"
                          title="Analiz kartını sil"
                          className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-lg border border-[#323846] bg-[#1A1D24]/90 text-slate-400 hover:text-[#DB372D] hover:border-[#DB372D]/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <AnalysisOutputCard
                          result={analysis}
                          ruleSettings={ruleSettings}
                          onUpdateResult={onUpdateAnalysis}
                        />
                      </div>
                    ))}
                  </div>
                );
              }

              return (
                <div key={msg.id} className="relative group flex justify-start">
                  <div
                    className={`relative max-w-[92%] rounded-2xl border px-4 py-3 text-sm leading-relaxed space-y-2 pr-9 ${
                      msg.isError
                        ? 'border-[#DB372D]/60 bg-[#DB372D]/10 text-red-200'
                        : 'border-[#323846] bg-[#222630] text-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg.id)}
                      aria-label="Mesajı sil"
                      title="Mesajı sil"
                      className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:text-[#DB372D] hover:bg-white/5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    {msg.text && (
                      <p className="whitespace-pre-wrap">
                        <RichText text={msg.text} />
                      </p>
                    )}
                    {msg.updatedSettingsNote && (
                      <p className="border-t border-[#323846] pt-2 text-xs font-semibold text-[#F5B800]">
                        Kalıcı Güncelleme: {msg.updatedSettingsNote}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {/* In-chat Loading & Progress Indicator */}
            {(isLoading || isCompressing) && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#F5B800]/40 bg-[#222630] px-4 py-3 text-xs font-medium text-slate-200 shadow-md">
                  <Loader2 className="w-4 h-4 animate-spin text-[#F5B800] shrink-0" />
                  <span>{loadingStatus || 'Görseller sıkıştırılıyor ve analiz ediliyor...'}</span>
                </div>
              </div>
            )}

            {/* Tesseract 429 / Offline Fallback Quick Edit Form */}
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
          </div>

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Fixed Bottom Chat Input Bar (above BottomNav) */}
      <div className="fixed bottom-[70px] left-0 right-0 z-30 border-t border-[#2E3442] bg-[#1A1D24]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto max-w-2xl">
          {/* Compression notice */}
          {isCompressing && (
            <div className="flex items-center gap-2 pb-2 text-xs font-semibold text-[#F5B800]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Görseller sıkıştırılıyor (%80 JPEG, maks 1024px)...</span>
            </div>
          )}

          {/* Pending image previews strip above input */}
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
            {/* Input with embedded paperclip attachment button on the left */}
            <div className="flex-1 flex items-center min-h-[46px] rounded-xl border border-[#363D4E] bg-[#222630] focus-within:border-[#F5B800] px-1.5 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void readFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isCompressing}
                aria-label="Çoklu görsel veya ekran görüntüsü yükle"
                title="Çoklu görsel veya ekran görüntüsü yükle"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#F5B800] hover:bg-white/5 active:scale-95 disabled:opacity-40 transition-colors shrink-0"
              >
                <Paperclip className="w-5 h-5 -rotate-45" />
              </button>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Mesaj yazın veya kural değişikliği isteyin..."
                className="flex-1 bg-transparent px-2 text-sm text-white placeholder:text-slate-500 focus:outline-none min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || isCompressing || (!inputText.trim() && pendingImages.length === 0)}
              aria-label="Gönder"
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

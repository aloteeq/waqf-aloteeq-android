import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileUp,
  QrCode,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import type { HifzState } from '../../types';
import {
  applyImportedTransferData,
  decodeTransferData,
  downloadProgressBackupFile,
  encodeTransferCode,
  generateTransferQrDataUrl,
  type DecodedTransferData,
} from '../../utils/hifzTransfer';
import { toArabicDigits } from '../../utils/arabic';

export type TransferModalMode = 'send' | 'receive';

interface HifzTransferModalProps {
  open: boolean;
  initialMode: TransferModalMode;
  state: HifzState;
  onClose: () => void;
  onImported: (nextState: HifzState) => void;
}

export const HifzTransferModal: React.FC<HifzTransferModalProps> = ({
  open,
  initialMode,
  state,
  onClose,
  onImported,
}) => {
  const [mode, setMode] = useState<TransferModalMode>(initialMode);
  const [transferCode, setTransferCode] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [generatingQr, setGeneratingQr] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [backupNotice, setBackupNotice] = useState<boolean>(false);

  // Receive mode states
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCodeInput, setManualCodeInput] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [previewImport, setPreviewImport] = useState<DecodedTransferData | null>(null);
  const [importSuccess, setImportSuccess] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setImportError(null);
      setCameraError(null);
      setPreviewImport(null);
      setImportSuccess(false);
      setManualCodeInput('');
    }
  }, [open, initialMode]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open || mode !== 'receive') {
      stopCamera();
    }
  }, [open, mode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Generate QR + text code whenever "send" tab is open
  useEffect(() => {
    if (!open || mode !== 'send' || !state.profile) return;
    let active = true;
    setGeneratingQr(true);
    encodeTransferCode(state)
      .then(async (code) => {
        if (!active) return;
        setTransferCode(code);
        const url = await generateTransferQrDataUrl(code);
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      })
      .finally(() => {
        if (active) setGeneratingQr(false);
      });
    return () => {
      active = false;
    };
  }, [open, mode, state]);

  const handleDecodeCandidate = useCallback(async (raw: string) => {
    setImportError(null);
    try {
      const decoded = await decodeTransferData(raw);
      setPreviewImport(decoded);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'تعذّر قراءة الرمز.');
    }
  }, []);

  const startCameraScanner = async () => {
    setCameraError(null);
    setImportError(null);
    setPreviewImport(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('المتصفح لا يدعم فتح الكاميرا — يمكنك لصق الرمز النصي أو رفع ملف النسخة الاحتياطية.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      // Wait a tick for video element to mount
      window.setTimeout(() => {
        const video = videoRef.current;
        if (!video || !streamRef.current) return;
        video.srcObject = streamRef.current;
        video.setAttribute('playsinline', 'true');
        void video.play().then(() => {
          const scanLoop = () => {
            const v = videoRef.current;
            const canvas = canvasRef.current;
            if (!v || !canvas || !streamRef.current) return;
            if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
              canvas.width = v.videoWidth;
              canvas.height = v.videoHeight;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const detected = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (detected && detected.data) {
                  stopCamera();
                  void handleDecodeCandidate(detected.data);
                  return;
                }
              }
            }
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        });
      }, 80);
    } catch {
      stopCamera();
      setCameraError(
        'تعذّر الوصول إلى الكاميرا. اسمح بإذن الكاميرا أو استخدم لصق الرمز النصي أدناه.'
      );
    }
  };

  const handleCopyCode = async () => {
    if (!transferCode) return;
    try {
      await navigator.clipboard.writeText(transferCode);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // Fallback selection copy
      const el = document.createElement('textarea');
      el.value = transferCode;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    }
  };

  const handleDownloadBackup = () => {
    downloadProgressBackupFile(state);
    setBackupNotice(true);
    window.setTimeout(() => setBackupNotice(false), 3000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      void handleDecodeCandidate(content);
    };
    reader.onerror = () => {
      setImportError('تعذّر قراءة ملف النسخة الاحتياطية.');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!previewImport) return;
    const nextState = applyImportedTransferData(previewImport);
    setImportSuccess(true);
    onImported(nextState);
    window.setTimeout(() => {
      onClose();
    }, 900);
  };

  if (!open) return null;

  const canSend = Boolean(state.profile);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hifz-transfer-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="hifz-transfer-title"
              className="text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]"
            >
              نقل واستلام التقدّم بدون إنترنت
            </h2>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
              بياناتك محفوظة على جهازك فقط ويمكن نقلها برمز QR أو ملف احتياطي
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="إغلاق"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#B08D57]/30 text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
          <button
            type="button"
            disabled={!canSend}
            onClick={() => setMode('send')}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors cursor-pointer disabled:opacity-40 ${
              mode === 'send'
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'text-[#4C5B53] dark:text-[#A4B3AB]'
            }`}
          >
            <QrCode className="h-4 w-4" />
            <span>نقل تقدّمي</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('receive')}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              mode === 'receive'
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'text-[#4C5B53] dark:text-[#A4B3AB]'
            }`}
          >
            <ScanLine className="h-4 w-4" />
            <span>استلام تقدّمي</span>
          </button>
        </div>

        {/* SEND MODE */}
        {mode === 'send' && canSend && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#B08D57]/30 bg-white p-4 flex flex-col items-center justify-center gap-3">
              {generatingQr ? (
                <div className="h-56 w-56 flex items-center justify-center">
                  <div className="h-8 w-8 rounded-full border-2 border-[#B08D57]/30 border-t-[#143A2E] animate-spin" />
                </div>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="رمز QR لنقل تقدّمك"
                  className="w-60 h-60 sm:w-64 sm:h-64 object-contain"
                />
              ) : (
                <p className="text-xs text-[#64726A]">
                  تعذّر توليد رمز QR — استخدم الرمز النصي أو ملف النسخة الاحتياطية أدناه.
                </p>
              )}
              <p className="text-xs text-center text-[#5E6D65]">
                افتح التطبيق في الجهاز الآخر واضغط «استلام تقدّمي» ثم امسح هذا الرمز بالكاميرا
              </p>
            </div>

            {/* Copyable Text Code */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  أو انسخ الرمز النصي وأرسله لجهازك الآخر:
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-3.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {copiedNotice ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedNotice ? 'تم النسخ' : 'نسخ الرمز النصي'}</span>
                </button>
              </div>
              <textarea
                readOnly
                value={transferCode}
                rows={3}
                dir="ltr"
                onClick={(e) => e.currentTarget.select()}
                className="w-full rounded-xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613] p-3 text-xs font-mono text-[#1B2621] dark:text-[#D5DDD8] break-all"
              />
            </div>

            {/* Backup File Export */}
            <div className="pt-2 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
                احتفظ بنسخة كاملة في ملف على جهازك للرجوع إليها لاحقًا
              </p>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/40 dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>حفظ نسخة احتياطية في ملف</span>
              </button>
            </div>

            {backupNotice && (
              <p className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                ✓ تم حفظ ملف النسخة الاحتياطية على جهازك بنجاح
              </p>
            )}
          </div>
        )}

        {/* RECEIVE MODE */}
        {mode === 'receive' && (
          <div className="space-y-4">
            {importSuccess ? (
              <div className="rounded-2xl border border-[#143A2E]/35 bg-[#143A2E]/10 dark:bg-[#C9A96E]/15 p-6 text-center space-y-2">
                <Check className="h-8 w-8 mx-auto text-[#143A2E] dark:text-[#C9A96E]" />
                <div className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  تم استلام جميع بياناتك بنجاح
                </div>
              </div>
            ) : previewImport ? (
              <div className="rounded-2xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:bg-[#0D1613] p-5 space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                    تمت قراءة البيانات بنجاح
                  </div>
                  <h3 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                    السلام عليكم يا {previewImport.hifzState.profile?.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                    الصفحات المحفوظة: {toArabicDigits(previewImport.hifzState.memorizedPages.length)} صفحة ·
                    الورد اليومي عند صفحة {toArabicDigits(previewImport.hifzState.khatmah?.currentPage ?? 1)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    className="min-h-[48px] flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    <span>اعتماد واستعادة البيانات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewImport(null)}
                    className="min-h-[48px] rounded-xl border border-[#B08D57]/35 px-4 text-sm font-bold text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Camera QR Scanner */}
                <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-3">
                  {cameraActive ? (
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-xl bg-black aspect-square max-h-[280px] mx-auto">
                        <video
                          ref={videoRef}
                          className="h-full w-full object-cover"
                          muted
                          playsInline
                        />
                        <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-[#C9A96E]/90" />
                        <canvas ref={canvasRef} className="hidden" />
                      </div>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0] cursor-pointer"
                      >
                        إيقاف الكاميرا
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center text-center gap-3 py-2">
                      <Camera className="h-8 w-8 text-[#143A2E] dark:text-[#C9A96E]" />
                      <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                        امسح رمز QR المعروض في جهازك القديم لتنتقل كل بياناتك فورًا
                      </p>
                      <button
                        type="button"
                        onClick={() => void startCameraScanner()}
                        className="min-h-[48px] w-full flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
                      >
                        <ScanLine className="h-4 w-4" />
                        <span>فتح الكاميرا لمسح رمز QR</span>
                      </button>
                    </div>
                  )}

                  {cameraError && (
                    <p className="text-xs font-semibold text-[#9E1B32] dark:text-[#F28B82]">
                      {cameraError}
                    </p>
                  )}
                </div>

                {/* Paste Text Code */}
                <div className="space-y-2">
                  <label
                    htmlFor="hifz-paste-transfer-code"
                    className="block text-xs font-bold text-[#143A2E] dark:text-[#EFEAE0]"
                  >
                    أو الصق الرمز النصي هنا:
                  </label>
                  <textarea
                    id="hifz-paste-transfer-code"
                    rows={3}
                    dir="ltr"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    placeholder="WQZ1:..."
                    className="w-full rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] p-3 text-xs font-mono text-[#1B2621] dark:text-[#EFEAE0] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
                  />
                  <button
                    type="button"
                    disabled={!manualCodeInput.trim()}
                    onClick={() => void handleDecodeCandidate(manualCodeInput)}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/40 dark:bg-[#0D1613] text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] disabled:opacity-40 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    <span>قراءة الرمز النصي</span>
                  </button>
                </div>

                {/* Import Backup JSON File */}
                <div className="pt-2 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
                    أو استعد من ملف نسخة احتياطية (.json):
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B08D57]/40 px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                  >
                    <FileUp className="h-4 w-4" />
                    <span>اختيار ملف نسخة احتياطية</span>
                  </button>
                </div>

                {importError && (
                  <p className="text-xs font-bold text-[#9E1B32] dark:text-[#F28B82]">
                    {importError}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

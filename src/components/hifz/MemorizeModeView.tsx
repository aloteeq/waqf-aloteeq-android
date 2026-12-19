import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { QuranAyah } from '../../types';
import {
  faceToMushafPage,
  fetchQuranSurahMeta,
  fetchSurahFaceAyahs,
  getFaceKey,
  getNextSurahFace,
  loadMemorizeProgress,
  saveMemorizeProgress,
  splitFaceIntoRecitationParts,
  type MemorizeProgressState,
  type MemorizeReciterId,
  type MemorizeStage,
  type SurahMetaInfo,
} from '../../services/memorizationService';
import { MemorizeHomePicker } from './MemorizeHomePicker';
import { MemorizeAchievementsView } from './MemorizeAchievementsView';
import { MemorizeWorkspace } from './MemorizeWorkspace';

interface MemorizeModeViewProps {
  userName: string;
  externalResumeNonce?: number;
}

type InternalScreen = 'home' | 'achievements' | 'workspace';

interface ActiveFaceTarget {
  surah: SurahMetaInfo;
  faceNumber: number;
  pageNumber: number;
  initialStage: MemorizeStage;
  initialPartIndex: number;
}

export const MemorizeModeView: React.FC<MemorizeModeViewProps> = ({
  userName,
  externalResumeNonce = 0,
}) => {
  const [progress, setProgress] = useState<MemorizeProgressState>(() =>
    loadMemorizeProgress(userName)
  );
  const [surahMeta, setSurahMeta] = useState<SurahMetaInfo[]>([]);
  const [metaLoading, setMetaLoading] = useState<boolean>(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [screen, setScreen] = useState<InternalScreen>('home');
  const [activeTarget, setActiveTarget] = useState<ActiveFaceTarget | null>(null);
  const [hasCheckedAutoResume, setHasCheckedAutoResume] = useState<boolean>(false);

  const [faceAyahs, setFaceAyahs] = useState<QuranAyah[]>([]);
  const [loadingAyahs, setLoadingAyahs] = useState<boolean>(false);
  const [ayahsError, setAyahsError] = useState<string | null>(null);

  // Reload progress if the registered user name changes
  useEffect(() => {
    setProgress(loadMemorizeProgress(userName));
    setHasCheckedAutoResume(false);
  }, [userName]);

  const commitProgress = useCallback(
    (updater: (prev: MemorizeProgressState) => MemorizeProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        saveMemorizeProgress(next);
        return next;
      });
    },
    []
  );

  // Load 114 surah metadata (startPage, endPage, totalFaces) from /v1/meta
  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const list = await fetchQuranSurahMeta();
      setSurahMeta(list);
    } catch (err) {
      setMetaError(
        err instanceof Error
          ? err.message
          : 'تعذّر تحميل بيانات السور، يرجى التحقق من الاتصال بالإنترنت.'
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  // If the user closed the app in the middle of a face, return them automatically to the exact same part & stage
  useEffect(() => {
    if (hasCheckedAutoResume || surahMeta.length === 0) return;
    setHasCheckedAutoResume(true);

    if (
      progress.activeSessionOpen &&
      progress.lastSurahNumber !== null &&
      progress.lastFaceNumber !== null
    ) {
      const surah = surahMeta.find((s) => s.number === progress.lastSurahNumber);
      if (surah) {
        const safeFace = Math.min(surah.totalFaces, Math.max(1, progress.lastFaceNumber));
        const pageNum = faceToMushafPage(surah.startPage, safeFace);
        setActiveTarget({
          surah,
          faceNumber: safeFace,
          pageNumber: pageNum,
          initialStage: progress.lastStage,
          initialPartIndex: progress.lastPartIndex,
        });
        setScreen('workspace');
      }
    }
  }, [hasCheckedAutoResume, surahMeta, progress]);

  // Fetch page ayahs for the active surah & face
  const loadActiveFaceAyahs = useCallback(async (surahNum: number, pageNum: number) => {
    setLoadingAyahs(true);
    setAyahsError(null);
    try {
      const ayahs = await fetchSurahFaceAyahs(surahNum, pageNum);
      setFaceAyahs(ayahs);
      const computedParts = Math.max(1, splitFaceIntoRecitationParts(ayahs).length);
      commitProgress((prev) => ({
        ...prev,
        lastTotalParts: computedParts,
        lastPartIndex: Math.min(prev.lastPartIndex, computedParts - 1),
      }));
    } catch (err) {
      setAyahsError(
        err instanceof Error
          ? err.message
          : 'تعذّر تحميل آيات هذا الوجه، يرجى التحقق من الاتصال بالإنترنت.'
      );
    } finally {
      setLoadingAyahs(false);
    }
  }, [commitProgress]);

  useEffect(() => {
    if (screen === 'workspace' && activeTarget) {
      void loadActiveFaceAyahs(activeTarget.surah.number, activeTarget.pageNumber);
    }
  }, [screen, activeTarget?.surah.number, activeTarget?.pageNumber, loadActiveFaceAyahs]);

  const handleChangeReciter = useCallback(
    (reciterId: MemorizeReciterId) => {
      commitProgress((prev) => ({
        ...prev,
        reciterId,
      }));
    },
    [commitProgress]
  );

  const openFaceWorkspace = useCallback(
    (
      surah: SurahMetaInfo,
      faceNumber: number,
      stage: MemorizeStage = 'listen',
      partIndex = 0
    ) => {
      const safeFace = Math.min(surah.totalFaces, Math.max(1, faceNumber));
      const pageNum = faceToMushafPage(surah.startPage, safeFace);
      setActiveTarget({
        surah,
        faceNumber: safeFace,
        pageNumber: pageNum,
        initialStage: stage,
        initialPartIndex: partIndex,
      });
      setScreen('workspace');
      commitProgress((prev) => ({
        ...prev,
        activeSessionOpen: true,
        lastSurahNumber: surah.number,
        lastSurahName: surah.cleanName,
        lastFaceNumber: safeFace,
        lastPageNumber: pageNum,
        lastStage: stage,
        lastPartIndex: partIndex,
      }));
    },
    [commitProgress]
  );

  const handleResumeLastPosition = useCallback(() => {
    if (progress.lastSurahNumber === null || progress.lastFaceNumber === null) return;
    const surah = surahMeta.find((s) => s.number === progress.lastSurahNumber);
    if (!surah) return;
    openFaceWorkspace(
      surah,
      progress.lastFaceNumber,
      progress.lastStage,
      progress.lastPartIndex
    );
  }, [progress, surahMeta, openFaceWorkspace]);

  // Respond to «أكمل من هنا» pressed from the app home screen
  useEffect(() => {
    if (externalResumeNonce > 0 && surahMeta.length > 0) {
      handleResumeLastPosition();
    }
  }, [externalResumeNonce, surahMeta.length, handleResumeLastPosition]);

  const handleBackToPicker = useCallback(() => {
    setScreen('home');
    commitProgress((prev) => ({
      ...prev,
      activeSessionOpen: false,
    }));
  }, [commitProgress]);

  const handlePositionUpdate = useCallback(
    (patch: { stage?: MemorizeStage; partIndex?: number; totalParts?: number }) => {
      commitProgress((prev) => ({
        ...prev,
        lastStage: patch.stage ?? prev.lastStage,
        lastPartIndex: patch.partIndex ?? prev.lastPartIndex,
        lastTotalParts: patch.totalParts ?? prev.lastTotalParts,
      }));
    },
    [commitProgress]
  );

  const handlePartPassed = useCallback(
    (partLastAyah: QuranAyah, nextPartIndex: number, totalParts: number) => {
      if (!activeTarget) return;
      commitProgress((prev) => ({
        ...prev,
        lastPartIndex: nextPartIndex,
        lastTotalParts: totalParts,
        lastStage: 'recite',
        lastAyahRecited: {
          surahNumber: activeTarget.surah.number,
          surahName: activeTarget.surah.cleanName,
          numberInSurah: partLastAyah.numberInSurah,
          globalNumber: partLastAyah.number,
        },
      }));
    },
    [activeTarget, commitProgress]
  );

  const handleMistakeRecorded = useCallback(
    (mistakeDelta: number) => {
      if (!activeTarget || mistakeDelta <= 0) return;
      const key = getFaceKey(activeTarget.surah.number, activeTarget.faceNumber);
      commitProgress((prev) => ({
        ...prev,
        mistakesByFace: {
          ...prev.mistakesByFace,
          [key]: (prev.mistakesByFace[key] || 0) + mistakeDelta,
        },
      }));
    },
    [activeTarget, commitProgress]
  );

  const handleFaceCompleted = useCallback(
    (lastAyah: QuranAyah | null, totalFaceMistakes: number) => {
      if (!activeTarget) return;
      const key = getFaceKey(activeTarget.surah.number, activeTarget.faceNumber);
      const nowIso = new Date().toISOString();

      commitProgress((prev) => ({
        ...prev,
        lastAyahRecited: lastAyah
          ? {
              surahNumber: activeTarget.surah.number,
              surahName: activeTarget.surah.cleanName,
              numberInSurah: lastAyah.numberInSurah,
              globalNumber: lastAyah.number,
            }
          : prev.lastAyahRecited,
        mistakesByFace: {
          ...prev.mistakesByFace,
          [key]: Math.max(prev.mistakesByFace[key] || 0, totalFaceMistakes),
        },
        finishedFaces: {
          ...prev.finishedFaces,
          [key]: {
            key,
            surahNumber: activeTarget.surah.number,
            surahName: activeTarget.surah.cleanName,
            faceNumber: activeTarget.faceNumber,
            pageNumber: activeTarget.pageNumber,
            completedAt: nowIso,
            mistakes: Math.max(prev.mistakesByFace[key] || 0, totalFaceMistakes),
          },
        },
      }));
    },
    [activeTarget, commitProgress]
  );

  const nextFaceInfo = useMemo(() => {
    if (!activeTarget || surahMeta.length === 0) return null;
    return getNextSurahFace(surahMeta, activeTarget.surah.number, activeTarget.faceNumber);
  }, [activeTarget, surahMeta]);

  const handleGoToNextFace = useCallback(() => {
    if (!nextFaceInfo) {
      handleBackToPicker();
      return;
    }
    // Opens the next face directly in listening mode
    openFaceWorkspace(nextFaceInfo.surah, nextFaceInfo.faceNumber, 'listen', 0);
  }, [nextFaceInfo, openFaceWorkspace, handleBackToPicker]);

  if (screen === 'achievements') {
    return (
      <MemorizeAchievementsView
        surahMeta={surahMeta}
        progress={progress}
        onBack={() => setScreen('home')}
        onOpenFace={(surah, faceNum) => openFaceWorkspace(surah, faceNum, 'listen', 0)}
      />
    );
  }

  if (screen === 'workspace' && activeTarget) {
    return (
      <MemorizeWorkspace
        surah={activeTarget.surah}
        faceNumber={activeTarget.faceNumber}
        pageNumber={activeTarget.pageNumber}
        ayahs={faceAyahs}
        loadingAyahs={loadingAyahs}
        ayahsError={ayahsError}
        progress={progress}
        initialStage={activeTarget.initialStage}
        initialPartIndex={activeTarget.initialPartIndex}
        hasNextFace={nextFaceInfo !== null}
        onRetryAyahs={() =>
          void loadActiveFaceAyahs(activeTarget.surah.number, activeTarget.pageNumber)
        }
        onBackToPicker={handleBackToPicker}
        onChangeReciter={handleChangeReciter}
        onPositionUpdate={handlePositionUpdate}
        onPartPassed={handlePartPassed}
        onMistakeRecorded={handleMistakeRecorded}
        onFaceCompleted={handleFaceCompleted}
        onGoToNextFace={handleGoToNextFace}
      />
    );
  }

  return (
    <MemorizeHomePicker
      surahMeta={surahMeta}
      metaLoading={metaLoading}
      metaError={metaError}
      progress={progress}
      onRetryMeta={() => void loadMeta()}
      onChangeReciter={handleChangeReciter}
      onSelectFace={(surah, faceNum) => openFaceWorkspace(surah, faceNum, 'listen', 0)}
      onResumeLastPosition={handleResumeLastPosition}
      onOpenAchievements={() => setScreen('achievements')}
    />
  );
};

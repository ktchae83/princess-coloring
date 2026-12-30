import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ColoringCanvas, ColoringCanvasHandle } from './components/ColoringCanvas';
import { GalleryModal } from './components/GalleryModal';
import { ResetConfirmModal } from './components/ResetConfirmModal';
import { TemplateModal } from './components/TemplateModal';
import { ToolPanel } from './components/ToolPanel';
import { TopBar } from './components/TopBar';
import { PALETTE_36, STICKER_LIST } from './constants/palette';
import { BrushSizeKey, SavedDrawing, TemplateItem, ToolType } from './types/coloring';
import {
  deleteDrawingFromStorage,
  loadAllDrawingsMap,
  saveDrawingToStorage,
} from './utils/storage';
import {
  exportBackupJson,
  importBackupToStorage,
  parseBackupJson,
} from './utils/backup';
import { exportSavedDrawingPng } from './utils/exportImage';
import { playSoundEffect, setSoundMuted } from './utils/sound';
import {
  cancelSpeech,
  speakColorName,
  speakPraise,
  speakStickerName,
} from './utils/speech';
import { preloadTemplates } from './utils/templatePreloader';

const FALLBACK_TEMPLATES: TemplateItem[] = [
  {
    id: 'princess-rose',
    title: '장미 드레스 공주',
    category: 'classic',
    image: './templates/princess-rose.png',
    effect: 'sparkles',
  },
  {
    id: 'princess-unicorn',
    title: '유니콘과 공주',
    category: 'animal',
    image: './templates/princess-unicorn.png',
    effect: 'butterflies',
  },
  {
    id: 'princess-cherry',
    title: '벚꽃 공주',
    category: 'nature',
    image: './templates/princess-cherry.png',
    effect: 'petals',
  },
  {
    id: 'princess-mermaid',
    title: '인어 공주',
    category: 'fantasy',
    image: './templates/princess-mermaid.png',
    effect: 'bubbles',
  },
];

export const App: React.FC = () => {
  const [templates, setTemplates] = useState<TemplateItem[]>(FALLBACK_TEMPLATES);
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  const [activeTool, setActiveTool] = useState<ToolType>('brush');
  const [activeColor, setActiveColor] = useState<string>(PALETTE_36[3].hex); // 프린세스 핑크
  const [activeSizeKey, setActiveSizeKey] = useState<BrushSizeKey>('thin');
  const [activeStickerId, setActiveStickerId] = useState<string>(STICKER_LIST[0].id);
  const [isRegionLockOn, setIsRegionLockOn] = useState<boolean>(true);

  const [undoCount, setUndoCount] = useState<number>(0);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState<boolean>(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [isMagicPlaying, setIsMagicPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [savedDrawings, setSavedDrawings] = useState<Record<string, SavedDrawing>>({});
  const [preloadedThumbs, setPreloadedThumbs] = useState<Record<string, string>>({});
  const [restoreVersion, setRestoreVersion] = useState<number>(0);

  const canvasRef = useRef<ColoringCanvasHandle | null>(null);
  const magicTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  // 모바일/태블릿 브라우저의 페이지 전체 핀치·더블탭 줌 차단 + 비정상 확대 시 축소 탈출구 보장
  useEffect(() => {
    const BROWSER_ZOOM_EPSILON = 1.01;
    let lastTouchPinchDist: number | null = null;

    const getBrowserZoomScale = (): number => window.visualViewport?.scale ?? 1;
    const isBrowserZoomedIn = (): boolean => getBrowserZoomScale() > BROWSER_ZOOM_EPSILON;

    const syncBrowserZoomEscapeState = () => {
      if (isBrowserZoomedIn()) {
        document.documentElement.dataset.browserZoomed = 'true';
      } else {
        delete document.documentElement.dataset.browserZoomed;
      }
    };

    const getTwoFingerDistance = (touches: TouchList): number => {
      const dx = touches[1].clientX - touches[0].clientX;
      const dy = touches[1].clientY - touches[0].clientY;
      return Math.hypot(dx, dy);
    };

    const handleGestureStart = (e: Event) => {
      syncBrowserZoomEscapeState();
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleGestureChange = (e: Event) => {
      syncBrowserZoomEscapeState();
      if (isBrowserZoomedIn()) {
        const gestureScale = (e as Event & { scale?: number }).scale;
        // 브라우저가 이미 확대된 상태에서는 축소(scale <= 1) 제스처를 허용해 100% 복귀 보장
        if (typeof gestureScale === 'number' && gestureScale <= 1) {
          return;
        }
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const handleGestureEnd = (e: Event) => {
      syncBrowserZoomEscapeState();
      // 확대된 상태에서는 Safari의 1.0 탄성 복귀(bounce-back)가 막히지 않도록 허용
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const handleMultiTouchStart = (e: TouchEvent) => {
      syncBrowserZoomEscapeState();
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
        return;
      }
      lastTouchPinchDist = getTwoFingerDistance(e.touches);
      if (!isBrowserZoomedIn() && e.cancelable) {
        e.preventDefault();
      }
    };

    const preventMultiTouchZoom = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
        return;
      }
      syncBrowserZoomEscapeState();
      const currentDist = getTwoFingerDistance(e.touches);
      const prevDist = lastTouchPinchDist;
      lastTouchPinchDist = currentDist;

      if (isBrowserZoomedIn()) {
        // 브라우저가 확대된 상태에서는 두 손가락을 오므리는 축소(pinch-in)를 허용
        if (prevDist !== null && currentDist <= prevDist + 0.5) {
          return;
        }
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const resetTouchPinchTracking = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        lastTouchPinchDist = null;
      }
      syncBrowserZoomEscapeState();
    };

    const preventCtrlWheelZoom = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      syncBrowserZoomEscapeState();
      // 브라우저가 확대된 상태에서 축소 방향(deltaY > 0) 입력은 허용하여 복구 보장
      if (isBrowserZoomedIn() && e.deltaY > 0) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const preventDoubleClickZoom = (e: MouseEvent) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    syncBrowserZoomEscapeState();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncBrowserZoomEscapeState);
    vv?.addEventListener('scroll', syncBrowserZoomEscapeState);
    window.addEventListener('resize', syncBrowserZoomEscapeState);

    document.addEventListener('gesturestart', handleGestureStart, { passive: false });
    document.addEventListener('gesturechange', handleGestureChange, { passive: false });
    document.addEventListener('gestureend', handleGestureEnd, { passive: false });
    document.addEventListener('touchstart', handleMultiTouchStart, { passive: false });
    document.addEventListener('touchmove', preventMultiTouchZoom, { passive: false });
    document.addEventListener('touchend', resetTouchPinchTracking, { passive: true });
    document.addEventListener('touchcancel', resetTouchPinchTracking, { passive: true });
    document.addEventListener('dblclick', preventDoubleClickZoom, { passive: false });
    window.addEventListener('wheel', preventCtrlWheelZoom, { passive: false });

    return () => {
      vv?.removeEventListener('resize', syncBrowserZoomEscapeState);
      vv?.removeEventListener('scroll', syncBrowserZoomEscapeState);
      window.removeEventListener('resize', syncBrowserZoomEscapeState);
      document.removeEventListener('gesturestart', handleGestureStart);
      document.removeEventListener('gesturechange', handleGestureChange);
      document.removeEventListener('gestureend', handleGestureEnd);
      document.removeEventListener('touchstart', handleMultiTouchStart);
      document.removeEventListener('touchmove', preventMultiTouchZoom);
      document.removeEventListener('touchend', resetTouchPinchTracking);
      document.removeEventListener('touchcancel', resetTouchPinchTracking);
      document.removeEventListener('dblclick', preventDoubleClickZoom);
      window.removeEventListener('wheel', preventCtrlWheelZoom);
      delete document.documentElement.dataset.browserZoomed;
    };
  }, []);

  // templates.json 메타데이터 및 localStorage 저장 목록 초기 로드
  useEffect(() => {
    fetch(`./templates/templates.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : FALLBACK_TEMPLATES))
      .then((data: TemplateItem[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setTemplates(data);
        }
      })
      .catch(() => {
        setTemplates(FALLBACK_TEMPLATES);
      });

    loadAllDrawingsMap().then((map) => {
      setSavedDrawings(map);
    });
  }, []);

  // 도안 목록 로드 즉시 백그라운드 썸네일 프리로딩
  useEffect(() => {
    if (templates.length === 0) return;
    preloadTemplates(templates, (templateId, thumbUrl) => {
      setPreloadedThumbs((prev) =>
        prev[templateId] === thumbUrl ? prev : { ...prev, [templateId]: thumbUrl }
      );
    });
  }, [templates]);

  const currentTemplate = templates[currentIndex] || templates[0];
  const currentSaved = savedDrawings[currentTemplate.id];
  const activeStickerEmoji =
    STICKER_LIST.find((st) => st.id === activeStickerId)?.emoji ?? STICKER_LIST[0].emoji;

  const galleryCount = templates.filter(
    (tpl) => Boolean(savedDrawings[tpl.id]?.dataUrl)
  ).length;

  const handleAutoSave = useCallback(
    (dataUrl: string) => {
      const tplId = currentTemplate.id;
      setSavedDrawings((prev) => {
        const record: SavedDrawing = {
          templateId: tplId,
          dataUrl,
          updatedAt: Date.now(),
          completed: prev[tplId]?.completed ?? false,
        };
        void saveDrawingToStorage(record);
        return { ...prev, [tplId]: record };
      });
    },
    [currentTemplate.id]
  );

  const handleCapture = async () => {
    await canvasRef.current?.exportImage();
    playSoundEffect('save');
    showToast('📸 예쁜 그림을 사진으로 저장했어요!');
  };

  const handleExportBackup = async () => {
    const count = await exportBackupJson(savedDrawings);
    if (count > 0) {
      playSoundEffect('save');
      showToast(`💾 작품 ${count}개를 백업 파일로 저장했어요!`);
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const rawText = await file.text();
      const incoming = parseBackupJson(rawText);
      const validTemplateIds = new Set(templates.map((t) => t.id));
      const result = await importBackupToStorage(savedDrawings, incoming, validTemplateIds);
      setSavedDrawings(result.merged);

      if (result.restored.length > 0) {
        setRestoreVersion((prev) => prev + 1);
        playSoundEffect('save');
        showToast(`📂 작품 ${result.restored.length}개를 복원했어요!`);
      } else if (result.skippedCount > 0) {
        playSoundEffect('pop');
        showToast('📂 이미 더 최신 작품이 저장되어 있어요!');
      } else {
        playSoundEffect('pop');
        showToast('📂 백업 파일에 복원할 작품이 없어요.');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '백업 파일을 불러오지 못했어요.';
      showToast(`⚠️ ${msg}`);
    }
  };

  const handleExportGalleryPhoto = async (template: TemplateItem, saved: SavedDrawing) => {
    await exportSavedDrawingPng(saved.dataUrl, template.image, template.title);
    playSoundEffect('save');
    showToast('📸 예쁜 그림을 사진으로 저장했어요!');
  };

  const handleTriggerMagic = () => {
    const dataUrl = canvasRef.current?.getDataUrl() || currentSaved?.dataUrl || '';
    const tplId = currentTemplate.id;
    const record: SavedDrawing = {
      templateId: tplId,
      dataUrl,
      updatedAt: Date.now(),
      completed: true,
    };
    void saveDrawingToStorage(record);
    setSavedDrawings((prev) => ({ ...prev, [tplId]: record }));
    playSoundEffect('magic');
    speakPraise();

    setIsMagicPlaying(false);
    if (magicTimerRef.current) window.clearTimeout(magicTimerRef.current);

    window.requestAnimationFrame(() => {
      setIsMagicPlaying(true);
      magicTimerRef.current = window.setTimeout(() => {
        setIsMagicPlaying(false);
      }, 4200);
    });
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      if (next) {
        cancelSpeech();
      } else {
        playSoundEffect('pop');
      }
      showToast(next ? '🔇 소리를 껐어요' : '🔊 소리를 켰어요');
      return next;
    });
  };

  const handleConfirmReset = () => {
    setIsResetModalOpen(false);
    setIsMagicPlaying(false);
    canvasRef.current?.resetCanvas();
    const tplId = currentTemplate.id;
    void deleteDrawingFromStorage(tplId);
    setSavedDrawings((prev) => {
      const copy = { ...prev };
      delete copy[tplId];
      return copy;
    });
    playSoundEffect('undo');
    showToast('✨ 새 도화지로 깨끗하게 지웠어요!');
  };

  const handlePrevTemplate = () => {
    setIsMagicPlaying(false);
    setCurrentIndex((prev) => (prev - 1 + templates.length) % templates.length);
  };

  const handleNextTemplate = () => {
    setIsMagicPlaying(false);
    setCurrentIndex((prev) => (prev + 1) % templates.length);
  };

  const handleSelectColor = (hex: string, colorName: string) => {
    setActiveColor(hex);
    if (activeTool === 'eraser' || activeTool === 'sticker') {
      setActiveTool('brush');
    }
    playSoundEffect('pop');
    speakColorName(colorName);
  };

  const handleSelectSticker = (stickerId: string, label: string) => {
    setActiveStickerId(stickerId);
    playSoundEffect('pop');
    speakStickerName(label);
  };

  const handleToggleRegionLock = () => {
    setIsRegionLockOn((prev) => {
      const next = !prev;
      playSoundEffect('pop');
      showToast(
        next ? '🔒 선 안쪽만 예쁘게 칠해져요!' : '🔓 어디든 자유롭게 칠할 수 있어요!'
      );
      return next;
    });
  };

  return (
    <div className="app-shell">
      <TopBar
        currentTemplate={currentTemplate}
        currentIndex={currentIndex}
        totalCount={templates.length}
        galleryCount={galleryCount}
        isCompleted={currentSaved?.completed ?? false}
        isMagicPlaying={isMagicPlaying}
        isMuted={isMuted}
        onOpenModal={() => {
          playSoundEffect('pop');
          setIsModalOpen(true);
        }}
        onOpenGallery={() => {
          playSoundEffect('pop');
          setIsGalleryOpen(true);
        }}
        onPrev={() => {
          playSoundEffect('pop');
          handlePrevTemplate();
        }}
        onNext={() => {
          playSoundEffect('pop');
          handleNextTemplate();
        }}
        onRequestReset={() => {
          playSoundEffect('pop');
          setIsResetModalOpen(true);
        }}
        onCapture={handleCapture}
        onTriggerMagic={handleTriggerMagic}
        onToggleMute={handleToggleMute}
      />

      <div className="workspace-area">
        <ColoringCanvas
          key={restoreVersion}
          ref={canvasRef}
          template={currentTemplate}
          activeTool={activeTool}
          activeColor={activeColor}
          activeSizeKey={activeSizeKey}
          activeStickerEmoji={activeStickerEmoji}
          isRegionLockOn={isRegionLockOn}
          initialDataUrl={currentSaved?.dataUrl}
          isMagicPlaying={isMagicPlaying}
          onHistoryChange={setUndoCount}
          onAutoSave={handleAutoSave}
        />

        <ToolPanel
          activeTool={activeTool}
          activeColor={activeColor}
          activeSizeKey={activeSizeKey}
          activeStickerId={activeStickerId}
          isRegionLockOn={isRegionLockOn}
          canUndo={undoCount > 0}
          undoCount={undoCount}
          onSelectTool={(t) => {
            playSoundEffect('pop');
            setActiveTool(t);
          }}
          onSelectColor={handleSelectColor}
          onSelectSize={(s) => {
            playSoundEffect('pop');
            setActiveSizeKey(s);
          }}
          onSelectSticker={handleSelectSticker}
          onToggleRegionLock={handleToggleRegionLock}
          onUndo={() => {
            playSoundEffect('undo');
            canvasRef.current?.undo();
          }}
        />
      </div>

      <TemplateModal
        isOpen={isModalOpen}
        templates={templates}
        currentTemplateId={currentTemplate.id}
        savedDrawings={savedDrawings}
        preloadedThumbs={preloadedThumbs}
        onSelectTemplate={(index) => {
          playSoundEffect('pop');
          setIsMagicPlaying(false);
          setCurrentIndex(index);
        }}
        onClose={() => setIsModalOpen(false)}
      />

      <GalleryModal
        isOpen={isGalleryOpen}
        templates={templates}
        savedDrawings={savedDrawings}
        preloadedThumbs={preloadedThumbs}
        onEditTemplate={(index) => {
          setIsMagicPlaying(false);
          setCurrentIndex(index);
        }}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onExportEntryPhoto={handleExportGalleryPhoto}
        onClose={() => setIsGalleryOpen(false)}
      />

      <ResetConfirmModal
        isOpen={isResetModalOpen}
        onConfirm={handleConfirmReset}
        onCancel={() => {
          playSoundEffect('pop');
          setIsResetModalOpen(false);
        }}
      />

      {toastMessage && (
        <div className="toast-banner" role="status">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default App;

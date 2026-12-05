import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ColoringCanvas, ColoringCanvasHandle } from './components/ColoringCanvas';
import { ResetConfirmModal } from './components/ResetConfirmModal';
import { TemplateModal } from './components/TemplateModal';
import { ToolPanel } from './components/ToolPanel';
import { TopBar } from './components/TopBar';
import { PALETTE_PAGES } from './constants/palette';
import { BrushSizeKey, SavedDrawing, TemplateItem, ToolType } from './types/coloring';
import {
  deleteDrawingFromStorage,
  loadAllDrawingsMap,
  saveDrawingToStorage,
} from './utils/storage';
import { playSoundEffect, setSoundMuted } from './utils/sound';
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
  const [activeColor, setActiveColor] = useState<string>(PALETTE_PAGES[0].colors[0].hex); // 프린세스 핑크
  const [activeSizeKey, setActiveSizeKey] = useState<BrushSizeKey>('thin');

  const [undoCount, setUndoCount] = useState<number>(0);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [isMagicPlaying, setIsMagicPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [savedDrawings, setSavedDrawings] = useState<Record<string, SavedDrawing>>({});
  const [preloadedThumbs, setPreloadedThumbs] = useState<Record<string, string>>({});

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

  // 도안 목록 로드 즉시 백그라운드 썸네일 프리로딩 (모달 오픈 시 빈칸 지연 방지)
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
      if (!next) playSoundEffect('pop');
      showToast(next ? '🔇 효과음을 껐어요' : '🔊 효과음을 켰어요');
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

  const handleSelectColor = (hex: string) => {
    setActiveColor(hex);
    if (activeTool === 'eraser') {
      setActiveTool('brush');
    }
  };

  return (
    <div className="app-shell">
      <TopBar
        currentTemplate={currentTemplate}
        currentIndex={currentIndex}
        totalCount={templates.length}
        isCompleted={currentSaved?.completed ?? false}
        isMagicPlaying={isMagicPlaying}
        isMuted={isMuted}
        onOpenModal={() => {
          playSoundEffect('pop');
          setIsModalOpen(true);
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
          ref={canvasRef}
          template={currentTemplate}
          activeTool={activeTool}
          activeColor={activeColor}
          activeSizeKey={activeSizeKey}
          initialDataUrl={currentSaved?.dataUrl}
          isMagicPlaying={isMagicPlaying}
          onHistoryChange={setUndoCount}
          onAutoSave={handleAutoSave}
        />

        <ToolPanel
          activeTool={activeTool}
          activeColor={activeColor}
          activeSizeKey={activeSizeKey}
          canUndo={undoCount > 0}
          undoCount={undoCount}
          onSelectTool={(t) => {
            playSoundEffect('pop');
            setActiveTool(t);
          }}
          onSelectColor={(c) => {
            playSoundEffect('pop');
            handleSelectColor(c);
          }}
          onSelectSize={(s) => {
            playSoundEffect('pop');
            setActiveSizeKey(s);
          }}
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

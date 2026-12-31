import React, { useEffect, useRef, useState } from 'react';
import { CANVAS_SIZE } from '../constants/palette';
import { useDialogEscape } from '../hooks/useDialogEscape';
import { SavedDrawing, TemplateItem } from '../types/coloring';
import { playSoundEffect } from '../utils/sound';
import { speakPraise } from '../utils/speech';
import { MagicOverlay } from './MagicOverlay';
import { PuppetCanvas } from './PuppetCanvas';

interface GalleryModalProps {
  isOpen: boolean;
  templates: TemplateItem[];
  savedDrawings: Record<string, SavedDrawing>;
  preloadedThumbs: Record<string, string>;
  onEditTemplate: (index: number) => void;
  onExportBackup: () => void | Promise<void>;
  onImportBackup: (file: File) => void | Promise<void>;
  onExportEntryPhoto: (template: TemplateItem, saved: SavedDrawing) => void | Promise<void>;
  onClose: () => void;
}

interface GalleryEntry {
  template: TemplateItem;
  templateIndex: number;
  saved: SavedDrawing;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  isOpen,
  templates,
  savedDrawings,
  preloadedThumbs,
  onEditTemplate,
  onExportBackup,
  onImportBackup,
  onExportEntryPhoto,
  onClose,
}) => {
  const [selectedEntry, setSelectedEntry] = useState<GalleryEntry | null>(null);
  const [isReplayPlaying, setIsReplayPlaying] = useState(false);
  useDialogEscape(isOpen, onClose);

  const previewDrawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewOutlineImgRef = useRef<HTMLImageElement | null>(null);
  const replayTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 모달이 닫힐 때 상태 정리
  useEffect(() => {
    if (!isOpen) {
      setSelectedEntry(null);
      setIsReplayPlaying(false);
      if (replayTimerRef.current) window.clearTimeout(replayTimerRef.current);
    }
  }, [isOpen]);

  // 확대 보기 선택 시 PuppetCanvas 재생을 위한 오프스크린 드로잉 캔버스 & 외곽선 이미지 준비
  useEffect(() => {
    if (!selectedEntry) return;
    setIsReplayPlaying(false);

    const drawCanvas = document.createElement('canvas');
    drawCanvas.width = CANVAS_SIZE;
    drawCanvas.height = CANVAS_SIZE;
    const ctx = drawCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      const savedImg = new Image();
      savedImg.onload = () => {
        ctx.drawImage(savedImg, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
      };
      savedImg.src = selectedEntry.saved.dataUrl;
    }
    previewDrawCanvasRef.current = drawCanvas;

    const outlineImg = new Image();
    outlineImg.src = selectedEntry.template.image;
    previewOutlineImgRef.current = outlineImg;
  }, [selectedEntry]);

  if (!isOpen) return null;

  // 완성(⭐) 작품 우선 + 최신 수정순 정렬
  const entries: GalleryEntry[] = templates
    .map((template, templateIndex) => {
      const saved = savedDrawings[template.id];
      return saved && saved.dataUrl ? { template, templateIndex, saved } : null;
    })
    .filter((item): item is GalleryEntry => item !== null)
    .sort((a, b) => {
      if (a.saved.completed !== b.saved.completed) {
        return a.saved.completed ? -1 : 1;
      }
      return b.saved.updatedAt - a.saved.updatedAt;
    });

  const handleReplayMagic = () => {
    playSoundEffect('magic');
    speakPraise();
    setIsReplayPlaying(false);
    if (replayTimerRef.current) window.clearTimeout(replayTimerRef.current);

    window.requestAnimationFrame(() => {
      setIsReplayPlaying(true);
      replayTimerRef.current = window.setTimeout(() => {
        setIsReplayPlaying(false);
      }, 4200);
    });
  };

  const handleBackupFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void onImportBackup(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="내 작품 전시관">
      <div className="modal-card gallery-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <span className="modal-crown">🖼️</span>
            <h2>
              {selectedEntry
                ? `${selectedEntry.template.title}${selectedEntry.saved.completed ? ' ⭐' : ''}`
                : `내 작품 전시관 (${entries.length})`}
            </h2>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="닫기"
          >
            ✕ 닫기
          </button>
        </div>

        {selectedEntry ? (
          <div className="gallery-detail-view">
            <div className="gallery-detail-frame">
              <img
                src={selectedEntry.saved.dataUrl}
                alt=""
                className="gallery-detail-colored"
              />
              <img
                src={selectedEntry.template.image}
                alt={selectedEntry.template.title}
                className="gallery-detail-outline"
              />

              <PuppetCanvas
                isPlaying={isReplayPlaying}
                drawingCanvas={previewDrawCanvasRef.current}
                outlineImage={previewOutlineImgRef.current}
                parts={selectedEntry.template.parts}
              />

              <MagicOverlay
                effect={selectedEntry.template.effect}
                isPlaying={isReplayPlaying}
                templateTitle={selectedEntry.template.title}
              />
            </div>

            <div className="gallery-detail-actions">
              <button
                type="button"
                className="gallery-action-btn gallery-back-btn"
                onClick={() => {
                  playSoundEffect('pop');
                  setIsReplayPlaying(false);
                  setSelectedEntry(null);
                }}
              >
                <span>◀</span>
                <span>목록으로</span>
              </button>

              <button
                type="button"
                className={`gallery-action-btn gallery-magic-btn ${
                  isReplayPlaying ? 'active' : ''
                }`}
                onClick={handleReplayMagic}
              >
                <span>🪄</span>
                <span>움직여라!</span>
              </button>

              <button
                type="button"
                className="gallery-action-btn gallery-photo-btn"
                aria-label="작품 사진 저장"
                onClick={() => {
                  void onExportEntryPhoto(selectedEntry.template, selectedEntry.saved);
                }}
              >
                <span>📸</span>
                <span>사진 저장</span>
              </button>

              <button
                type="button"
                className="gallery-action-btn gallery-edit-btn"
                onClick={() => {
                  playSoundEffect('pop');
                  onEditTemplate(selectedEntry.templateIndex);
                  onClose();
                }}
              >
                <span>🎨</span>
                <span>이어서 칠하기</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="gallery-backup-bar">
              <span className="gallery-backup-hint">
                💾 작품을 파일로 백업하거나 다른 기기에서 불러올 수 있어요
              </span>
              <div className="gallery-backup-actions">
                <button
                  type="button"
                  className="gallery-backup-btn gallery-backup-export-btn"
                  aria-label="백업 파일 저장"
                  disabled={entries.length === 0}
                  onClick={() => {
                    void onExportBackup();
                  }}
                >
                  <span>💾</span>
                  <span>백업 저장</span>
                </button>
                <button
                  type="button"
                  className="gallery-backup-btn gallery-backup-import-btn"
                  aria-label="백업 파일 불러오기"
                  onClick={() => {
                    playSoundEffect('pop');
                    fileInputRef.current?.click();
                  }}
                >
                  <span>📂</span>
                  <span>백업 불러오기</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only-input"
                  aria-label="백업 파일 선택"
                  onChange={handleBackupFileChange}
                />
              </div>
            </div>

            {entries.length === 0 ? (
              <div className="gallery-empty-state">
                <div className="gallery-empty-emoji" aria-hidden="true">
                  🎨✨
                </div>
                <p className="gallery-empty-title">아직 전시된 내 작품이 없어요!</p>
                <p className="gallery-empty-desc">
                  공주님을 예쁘게 색칠하고 <strong>🪄 움직여라!</strong>를 눌러 ⭐ 작품을 모아보세요.
                </p>
              </div>
            ) : (
              <div className="template-grid gallery-grid">
                {entries.map((entry) => {
                  const thumbSrc =
                    preloadedThumbs[entry.template.id] || entry.template.image;
                  return (
                    <button
                      key={entry.template.id}
                      type="button"
                      className="template-card gallery-card"
                      onClick={() => {
                        playSoundEffect('pop');
                        setSelectedEntry(entry);
                      }}
                    >
                      <div className="template-thumb-box gallery-thumb-frame">
                        <img
                          src={entry.saved.dataUrl}
                          alt=""
                          decoding="sync"
                          className="thumb-colored-layer"
                        />
                        <img
                          src={thumbSrc}
                          alt={entry.template.title}
                          decoding="sync"
                          className="thumb-outline-layer"
                        />
                        {entry.saved.completed ? (
                          <span className="thumb-star-badge">⭐ 완성!</span>
                        ) : (
                          <span className="thumb-progress-badge">🎨 색칠 중</span>
                        )}
                      </div>
                      <div className="template-card-info">
                        <div className="template-card-title">{entry.template.title}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

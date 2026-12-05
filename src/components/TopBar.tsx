import React from 'react';
import { TemplateItem } from '../types/coloring';

interface TopBarProps {
  currentTemplate: TemplateItem;
  currentIndex: number;
  totalCount: number;
  galleryCount: number;
  isCompleted: boolean;
  isMagicPlaying: boolean;
  isMuted: boolean;
  onOpenModal: () => void;
  onOpenGallery: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRequestReset: () => void;
  onCapture: () => void;
  onTriggerMagic: () => void;
  onToggleMute: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentTemplate,
  currentIndex,
  totalCount,
  galleryCount,
  isCompleted,
  isMagicPlaying,
  isMuted,
  onOpenModal,
  onOpenGallery,
  onPrev,
  onNext,
  onRequestReset,
  onCapture,
  onTriggerMagic,
  onToggleMute,
}) => {
  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <button
          type="button"
          className="top-btn modal-open-btn"
          onClick={onOpenModal}
          aria-label="도안 고르기"
        >
          <span className="btn-emoji">📖</span>
          <span>도안</span>
        </button>

        <button
          type="button"
          className="top-btn gallery-open-btn"
          onClick={onOpenGallery}
          aria-label="내 작품 갤러리"
        >
          <span className="btn-emoji">🖼️</span>
          <span>내 작품</span>
          {galleryCount > 0 && <span className="gallery-count-pill">{galleryCount}</span>}
        </button>

        <div className="nav-group">
          <button
            type="button"
            className="top-btn nav-btn"
            onClick={onPrev}
            aria-label="이전 도안"
          >
            <span className="btn-emoji">◀</span>
          </button>

          <div className="template-title-pill">
            <span className="crown-icon">👑</span>
            <span className="template-title-text">{currentTemplate.title}</span>
            <span className="template-index-badge">
              {currentIndex + 1} / {totalCount}
            </span>
            {isCompleted && (
              <span className="completed-star-badge" title="완성한 그림!">
                ⭐
              </span>
            )}
          </div>

          <button
            type="button"
            className="top-btn nav-btn"
            onClick={onNext}
            aria-label="다음 도안"
          >
            <span className="btn-emoji">▶</span>
          </button>
        </div>
      </div>

      <div className="top-bar-right">
        <button
          type="button"
          className="top-btn sound-btn"
          onClick={onToggleMute}
          aria-label={isMuted ? '소리 켜기' : '소리 끄기'}
          title={isMuted ? '소리 켜기' : '소리 끄기'}
        >
          <span className="btn-emoji">{isMuted ? '🔇' : '🔊'}</span>
        </button>

        <button
          type="button"
          className="top-btn top-reset-btn"
          onClick={onRequestReset}
          aria-label="초기화"
          title="처음부터 다시 칠하기"
        >
          <span className="btn-emoji">🗑️</span>
          <span>초기화</span>
        </button>

        <button
          type="button"
          className="top-btn capture-btn"
          onClick={onCapture}
          aria-label="사진 저장"
          title="사진으로 저장하기"
        >
          <span className="btn-emoji">📸</span>
          <span>사진 저장</span>
        </button>

        <button
          type="button"
          className={`top-btn magic-btn ${isMagicPlaying ? 'active' : ''}`}
          onClick={onTriggerMagic}
          aria-label="움직여라 마법 효과"
        >
          <span className="btn-emoji">🪄</span>
          <span>움직여라!</span>
        </button>
      </div>
    </header>
  );
};

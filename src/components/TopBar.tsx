import React from 'react';
import { TemplateItem } from '../types/coloring';

interface TopBarProps {
  currentTemplate: TemplateItem;
  currentIndex: number;
  totalCount: number;
  isCompleted: boolean;
  isMagicPlaying: boolean;
  isMuted: boolean;
  onOpenModal: () => void;
  onPrev: () => void;
  onNext: () => void;
  onManualSave: () => void;
  onResetCanvas: () => void;
  onCapture: () => void;
  onTriggerMagic: () => void;
  onToggleMute: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentTemplate,
  currentIndex,
  totalCount,
  isCompleted,
  isMagicPlaying,
  isMuted,
  onOpenModal,
  onPrev,
  onNext,
  onManualSave,
  onResetCanvas,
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
          <span>도안 고르기</span>
        </button>

        <div className="nav-group">
          <button
            type="button"
            className="top-btn nav-btn"
            onClick={onPrev}
            aria-label="이전 도안"
          >
            ◀ 이전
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
            다음 ▶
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
          className="top-btn save-btn"
          onClick={onManualSave}
          aria-label="그림 저장하기"
        >
          <span className="btn-emoji">💾</span>
          <span>저장</span>
        </button>

        <button
          type="button"
          className="top-btn top-reset-btn"
          onClick={onResetCanvas}
          aria-label="그림 초기화하기"
        >
          <span className="btn-emoji">🔄</span>
          <span>초기화</span>
        </button>

        <button
          type="button"
          className="top-btn capture-btn"
          onClick={onCapture}
          aria-label="사진으로 저장하기"
        >
          <span className="btn-emoji">📸</span>
          <span>캡쳐</span>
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

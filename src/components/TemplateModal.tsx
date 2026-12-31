import React, { useState } from 'react';
import { CATEGORIES, EFFECT_LABELS } from '../constants/palette';
import { useDialogEscape } from '../hooks/useDialogEscape';
import { CategoryType, SavedDrawing, TemplateItem } from '../types/coloring';

interface TemplateModalProps {
  isOpen: boolean;
  templates: TemplateItem[];
  currentTemplateId: string;
  savedDrawings: Record<string, SavedDrawing>;
  preloadedThumbs: Record<string, string>;
  onSelectTemplate: (index: number) => void;
  onClose: () => void;
}

export const TemplateModal: React.FC<TemplateModalProps> = ({
  isOpen,
  templates,
  currentTemplateId,
  savedDrawings,
  preloadedThumbs,
  onSelectTemplate,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryType>('all');
  useDialogEscape(isOpen, onClose);

  if (!isOpen) return null;

  const filteredTemplates = templates
    .map((tpl, index) => ({ tpl, index }))
    .filter(({ tpl }) => selectedCategory === 'all' || tpl.category === selectedCategory);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <span className="modal-crown">👑</span>
            <h2>어떤 공주님을 색칠할까요?</h2>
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

        {/* 카테고리 탭 (전체, 클래식, 자연, 판타지, 동물친구, 요정) */}
        <div className="category-tabs" role="tablist">
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`category-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <span className="cat-icon">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* 도안 썸네일 그리드 (프리로드된 경량 썸네일로 즉시 표시) */}
        <div className="template-grid">
          {filteredTemplates.map(({ tpl, index }) => {
            const saved = savedDrawings[tpl.id];
            const isCurrent = tpl.id === currentTemplateId;
            const isCompleted = saved?.completed ?? false;
            const effectMeta = EFFECT_LABELS[tpl.effect];
            const thumbSrc = preloadedThumbs[tpl.id] || tpl.image;

            return (
              <button
                key={tpl.id}
                type="button"
                className={`template-card ${isCurrent ? 'current' : ''}`}
                onClick={() => {
                  onSelectTemplate(index);
                  onClose();
                }}
              >
                <div className="template-thumb-box">
                  {saved?.dataUrl && (
                    <img
                      src={saved.dataUrl}
                      alt=""
                      decoding="sync"
                      className="thumb-colored-layer"
                    />
                  )}
                  <img
                    src={thumbSrc}
                    alt={tpl.title}
                    decoding="sync"
                    className="thumb-outline-layer"
                  />

                  <span className="thumb-number-badge">{index + 1}</span>
                  {isCompleted && (
                    <span className="thumb-star-badge" title="완성한 도안">
                      ⭐ 완성!
                    </span>
                  )}
                  {!isCompleted && saved?.dataUrl && (
                    <span className="thumb-progress-badge">🎨 색칠 중</span>
                  )}
                </div>

                <div className="template-card-info">
                  <div className="template-card-title">{tpl.title}</div>
                  <div className="template-card-meta">
                    <span>
                      {effectMeta.icon} {effectMeta.name}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}

          {filteredTemplates.length === 0 && (
            <div className="empty-category-msg">
              이 카테고리에는 아직 공주님 도안이 없어요!
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

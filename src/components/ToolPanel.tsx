import React, { useState } from 'react';
import { BRUSH_SIZES, PALETTE_32, PALETTE_PAGES, TOOL_LIST } from '../constants/palette';
import { BrushSizeKey, ToolType } from '../types/coloring';

interface ToolPanelProps {
  activeTool: ToolType;
  activeColor: string;
  activeSizeKey: BrushSizeKey;
  canUndo: boolean;
  undoCount: number;
  onSelectTool: (tool: ToolType) => void;
  onSelectColor: (hex: string) => void;
  onSelectSize: (size: BrushSizeKey) => void;
  onUndo: () => void;
}

export const ToolPanel: React.FC<ToolPanelProps> = ({
  activeTool,
  activeColor,
  activeSizeKey,
  canUndo,
  undoCount,
  onSelectTool,
  onSelectColor,
  onSelectSize,
  onUndo,
}) => {
  const [palettePage, setPalettePage] = useState<number>(0);

  const currentPage = PALETTE_PAGES[palettePage] ?? PALETTE_PAGES[0];
  const totalPages = PALETTE_PAGES.length;

  const handlePrevPage = () => {
    setPalettePage((prev) => (prev - 1 + totalPages) % totalPages);
  };

  const handleNextPage = () => {
    setPalettePage((prev) => (prev + 1) % totalPages);
  };

  const activeColorName =
    PALETTE_32.find((c) => c.hex.toUpperCase() === activeColor.toUpperCase())?.name ??
    activeColor;

  return (
    <aside className="tool-panel" aria-label="색칠 도구 패널">
      {/* 1. 7종 마법 도구 (큰 아이콘 중심) */}
      <section className="panel-section tools-section">
        <div className="section-header">
          <span className="section-title">🎨 마법 도구</span>
          <span className="active-tool-hint">
            {TOOL_LIST.find((t) => t.id === activeTool)?.description}
          </span>
        </div>

        <div className="tools-grid">
          {TOOL_LIST.map((tool) => {
            const isSelected = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={`tool-btn ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectTool(tool.id)}
                aria-pressed={isSelected}
              >
                <span className="tool-icon" aria-hidden="true">
                  {tool.icon}
                </span>
                <span className="tool-label">{tool.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. 굵기 3단계 + 큼직한 뒤로(Undo) 버튼 */}
      <section className="panel-section size-history-row">
        <div className="size-selector" role="group" aria-label="붓 굵기 선택">
          {BRUSH_SIZES.map((s) => {
            const isSelected = activeSizeKey === s.key;
            return (
              <button
                key={s.key}
                type="button"
                className={`size-btn ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectSize(s.key)}
                disabled={activeTool === 'bucket'}
                aria-pressed={isSelected}
                aria-label={s.label}
              >
                <span
                  className="size-dot"
                  style={{
                    width: `${s.previewPx}px`,
                    height: `${s.previewPx}px`,
                    backgroundColor: activeTool === 'eraser' ? '#94a3b8' : activeColor,
                  }}
                />
                <span className="size-label">{s.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="action-btn undo-btn"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="뒤로 가기"
        >
          <span className="undo-emoji" aria-hidden="true">
            ↩️
          </span>
          <span>뒤로</span>
          {undoCount > 0 && <span className="undo-count-pill">{undoCount}</span>}
        </button>
      </section>

      {/* 3. 16색 × 2페이지 대형 원형 공주 팔레트 */}
      <section className="panel-section palette-section">
        <div className="palette-header-bar">
          <div className="palette-page-controls" role="tablist" aria-label="색상 팔레트 페이지">
            <button
              type="button"
              className="palette-nav-btn"
              onClick={handlePrevPage}
              aria-label="이전 색상 페이지"
            >
              ◀
            </button>

            {PALETTE_PAGES.map((page, idx) => {
              const isCurrent = idx === palettePage;
              return (
                <button
                  key={page.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={`palette-tab-btn ${isCurrent ? 'active' : ''}`}
                  onClick={() => setPalettePage(idx)}
                >
                  <span aria-hidden="true">{page.icon}</span>
                  <span>{page.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              className="palette-nav-btn"
              onClick={handleNextPage}
              aria-label="다음 색상 페이지"
            >
              ▶
            </button>
          </div>

          <span className="selected-color-chip" title={activeColorName}>
            <span
              className="selected-color-circle"
              style={{ backgroundColor: activeColor }}
            />
            <span className="selected-color-name">{activeColorName}</span>
          </span>
        </div>

        <div
          className="palette-grid-4x4"
          role="listbox"
          aria-label={`${currentPage.label} 16색 팔레트`}
        >
          {currentPage.colors.map((swatch) => {
            const isSelected = swatch.hex.toUpperCase() === activeColor.toUpperCase();
            const isWhite = swatch.hex.toUpperCase() === '#FFFFFF';
            return (
              <button
                key={swatch.hex}
                type="button"
                className={`color-swatch-btn ${isSelected ? 'selected' : ''} ${
                  isWhite ? 'is-white' : ''
                }`}
                style={{ backgroundColor: swatch.hex }}
                onClick={() => onSelectColor(swatch.hex)}
                title={swatch.name}
                aria-label={swatch.name}
                aria-selected={isSelected}
              >
                {isSelected && (
                  <span className={`swatch-check ${isWhite ? 'dark-check' : ''}`}>✓</span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
};

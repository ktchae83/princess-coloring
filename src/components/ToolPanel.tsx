import React, { useState } from 'react';
import { BRUSH_SIZES, PALETTE_32, TOOL_LIST } from '../constants/palette';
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
  onResetCanvas: () => void;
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
  onResetCanvas,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    onResetCanvas();
  };

  return (
    <aside className="tool-panel" aria-label="색칠 도구 패널">
      {/* 1. 6종 색칠 도구 + 지우개 */}
      <section className="panel-section">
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
                <span className="tool-icon">{tool.icon}</span>
                <span className="tool-label">{tool.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. 굵기 3단계 + 뒤로(Undo) / 새로(초기화) */}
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

        <div className="history-actions">
          <button
            type="button"
            className="action-btn undo-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="뒤로 가기"
          >
            <span>↩ 뒤로</span>
            {undoCount > 0 && <span className="undo-count-pill">{undoCount}</span>}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              className="action-btn reset-btn"
              onClick={handleResetClick}
              aria-label="새로 칠하기"
            >
              🗑️ 새로
            </button>
          ) : (
            <div className="reset-confirm-inline">
              <button
                type="button"
                className="action-btn reset-confirm-yes"
                onClick={handleResetClick}
              >
                지울래요!
              </button>
              <button
                type="button"
                className="action-btn reset-confirm-no"
                onClick={() => setConfirmReset(false)}
              >
                취소
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 3. 32색 공주 팔레트 */}
      <section className="panel-section palette-section">
        <div className="section-header">
          <span className="section-title">👑 공주님 32색 팔레트</span>
          <span className="selected-color-chip">
            <span
              className="selected-color-circle"
              style={{ backgroundColor: activeColor }}
            />
            <span>
              {PALETTE_32.find((c) => c.hex.toUpperCase() === activeColor.toUpperCase())
                ?.name ?? activeColor}
            </span>
          </span>
        </div>

        <div className="palette-grid" role="listbox" aria-label="32색 색상 팔레트">
          {PALETTE_32.map((swatch) => {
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
                {isSelected && <span className="swatch-check">✓</span>}
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
};

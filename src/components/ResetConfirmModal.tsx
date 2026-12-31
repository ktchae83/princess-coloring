import React from 'react';
import { useDialogEscape } from '../hooks/useDialogEscape';

interface ResetConfirmModalProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 4살 아이(한글 미해독)를 위한 큰 아이콘 중심의 초기화 확인 팝업
 * - 휴지통 아이콘 + 빨강 X(취소) / 초록 O(초기화 실행)
 */
export const ResetConfirmModal: React.FC<ResetConfirmModalProps> = ({
  isOpen,
  onConfirm,
  onCancel,
}) => {
  useDialogEscape(isOpen, onCancel);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop reset-modal-backdrop"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-label="그림 초기화 확인"
    >
      <div className="reset-confirm-card" onClick={(e) => e.stopPropagation()}>
        <div className="reset-confirm-visual" aria-hidden="true">
          <span className="reset-trash-emoji">🗑️</span>
        </div>

        <p className="reset-confirm-question">처음부터 다시 칠할까요?</p>

        <div className="reset-confirm-actions">
          <button
            type="button"
            className="reset-choice-btn choice-cancel"
            onClick={onCancel}
            aria-label="취소 (지우지 않기)"
          >
            <span className="choice-symbol" aria-hidden="true">
              ✕
            </span>
            <span className="choice-text">아니오</span>
          </button>

          <button
            type="button"
            className="reset-choice-btn choice-confirm"
            onClick={onConfirm}
            aria-label="확인 (지우기)"
          >
            <span className="choice-symbol" aria-hidden="true">
              ○
            </span>
            <span className="choice-text">지울래요</span>
          </button>
        </div>
      </div>
    </div>
  );
};

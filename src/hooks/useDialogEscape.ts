import { useEffect } from 'react';

/**
 * 모달/다이얼로그가 열려 있을 때 Escape 키로 닫을 수 있도록 접근성 키보드 핸들러를 등록한다.
 */
export function useDialogEscape(isOpen: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
}

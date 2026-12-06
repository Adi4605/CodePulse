import { useEffect, useId } from 'react';

const OPEN_MODAL_STACK = [];

/**
 * Accessible modal wrapper providing stack-aware Escape-key closing (topmost only),
 * backdrop click closing, and dialog ARIA attributes.
 */
export default function Modal({ isOpen = true, onClose, labelledBy, children, zIndex = 'z-50' }) {
  const modalId = useId();

  useEffect(() => {
    if (!isOpen || !onClose) return undefined;
    OPEN_MODAL_STACK.push(modalId);

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (OPEN_MODAL_STACK[OPEN_MODAL_STACK.length - 1] !== modalId) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      const idx = OPEN_MODAL_STACK.lastIndexOf(modalId);
      if (idx !== -1) OPEN_MODAL_STACK.splice(idx, 1);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose, modalId]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      className={`fixed inset-0 ${zIndex} bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in`}
    >
      {children}
    </div>
  );
}

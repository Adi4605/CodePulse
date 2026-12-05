import { useEffect } from 'react';

/**
 * Accessible modal wrapper providing Escape-key closing, backdrop click closing, and dialog ARIA attributes.
 */
export default function Modal({ isOpen = true, onClose, labelledBy, children, zIndex = 'z-50' }) {
  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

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

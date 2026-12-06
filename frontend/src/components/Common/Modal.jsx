import { useEffect, useId, useRef } from 'react';

const OPEN_MODAL_STACK = [];
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal wrapper providing stack-aware Escape closing,
 * Tab focus trapping, focus restoration on close, backdrop closing, and ARIA attributes.
 */
export default function Modal({ isOpen = true, onClose, labelledBy, children, zIndex = 'z-50' }) {
  const modalId = useId();
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    OPEN_MODAL_STACK.push(modalId);

    const rafId = window.requestAnimationFrame(() => {
      const root = containerRef.current;
      if (root && !root.contains(document.activeElement)) {
        const first = root.querySelector(FOCUSABLE_SELECTOR);
        if (first instanceof HTMLElement) {
          first.focus();
        } else {
          root.focus();
        }
      }
    });

    const handleKey = (e) => {
      if (OPEN_MODAL_STACK[OPEN_MODAL_STACK.length - 1] !== modalId) return;
      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && containerRef.current) {
        const nodes = Array.from(containerRef.current.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (el) => el instanceof HTMLElement && el.offsetParent !== null
        );
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.cancelAnimationFrame(rafId);
      const idx = OPEN_MODAL_STACK.lastIndexOf(modalId);
      if (idx !== -1) OPEN_MODAL_STACK.splice(idx, 1);
      window.removeEventListener('keydown', handleKey);
      if (prevFocused && document.contains(prevFocused)) {
        prevFocused.focus();
      }
    };
  }, [isOpen, onClose, modalId]);

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      className={`fixed inset-0 ${zIndex} bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in focus:outline-none`}
    >
      {children}
    </div>
  );
}

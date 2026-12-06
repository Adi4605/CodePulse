import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared floating-menu hook for portaled dropdowns & popovers inside clipped/scrollable containers.
 * Computes fixed viewport coordinates clamped within viewport edges and handles Escape,
 * outside clicks, and window scroll/resize updates.
 */
export function useFloatingMenu({ width = 224, estimatedHeight = 240, align = 'right' } = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const actualWidth = menuRef.current?.offsetWidth || Math.min(width, vw - pad * 2);
    const actualHeight = menuRef.current?.offsetHeight || estimatedHeight;

    let left = align === 'left' ? rect.left : rect.right - actualWidth;
    left = Math.max(pad, Math.min(left, vw - actualWidth - pad));

    let top = rect.bottom + 6;
    if (top + actualHeight > vh - pad && rect.top - actualHeight - 6 >= pad) {
      top = rect.top - actualHeight - 6;
    } else if (top + actualHeight > vh - pad) {
      top = Math.max(pad, vh - actualHeight - pad);
    }

    setCoords({ top: Math.round(top), left: Math.round(left) });
  }, [align, estimatedHeight, width]);

  const openMenu = useCallback(() => {
    updatePosition();
    setIsOpen(true);
  }, [updatePosition]);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleMenu = useCallback(() => {
    setIsOpen((prev) => {
      if (!prev) updatePosition();
      return !prev;
    });
  }, [updatePosition]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const rafId = window.requestAnimationFrame(updatePosition);

    const onPointerDown = (e) => {
      const t = e.target;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const onReposition = () => updatePosition();

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [isOpen, updatePosition]);

  return { isOpen, coords, triggerRef, menuRef, openMenu, closeMenu, toggleMenu };
}

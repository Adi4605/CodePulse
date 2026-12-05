import { useState, useRef, useEffect, useCallback } from 'react';

function safeGetStorage(key, fallback) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

/**
 * Reusable drag-resize hook with safe localStorage persistence and unmount listener cleanup.
 */
export function useResizablePane({
  storageKey,
  defaultSize,
  minSize,
  maxSize,
  collapseBelow,
  direction = 1, // 1 = widen on move right, -1 = widen on move left
  isPercent = false,
  containerRef = null,
}) {
  const [size, setSize] = useState(() => {
    const saved = parseFloat(safeGetStorage(storageKey, String(defaultSize)));
    return Number.isFinite(saved) ? Math.min(maxSize, Math.max(minSize, saved)) : defaultSize;
  });
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef({
    active: false,
    startCoord: 0,
    startSize: defaultSize,
    latestSize: defaultSize,
    onMove: null,
    onUp: null,
  });

  const cleanupListeners = useCallback(() => {
    const st = dragStateRef.current;
    if (st.onMove) window.removeEventListener('mousemove', st.onMove);
    if (st.onUp) window.removeEventListener('mouseup', st.onUp);
    st.active = false;
    st.onMove = null;
    st.onUp = null;
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  }, []);

  useEffect(() => cleanupListeners, [cleanupListeners]);

  const resetSize = useCallback(() => {
    setIsMinimized(false);
    setSize(defaultSize);
    safeSetStorage(storageKey, defaultSize);
  }, [defaultSize, storageKey]);

  const onDragStart = useCallback(
    (e) => {
      e.preventDefault();
      cleanupListeners();

      const cursorType = isPercent ? 'row-resize' : 'col-resize';
      dragStateRef.current.active = true;
      dragStateRef.current.startCoord = isPercent ? e.clientY : e.clientX;
      dragStateRef.current.startSize = size;
      dragStateRef.current.latestSize = size;

      setIsDragging(true);
      document.body.style.userSelect = 'none';
      document.body.style.cursor = cursorType;

      const onMove = (moveEvt) => {
        if (isPercent && containerRef?.current) {
          const rect = containerRef.current.getBoundingClientRect();
          if (rect.height <= 0) return;
          const pct = ((moveEvt.clientY - rect.top) / rect.height) * 100;
          if (collapseBelow && pct > collapseBelow) {
            setIsMinimized(true);
          } else {
            setIsMinimized(false);
            const clamped = Math.min(maxSize, Math.max(minSize, Math.round(pct)));
            dragStateRef.current.latestSize = clamped;
            setSize(clamped);
          }
          return;
        }

        const delta = (moveEvt.clientX - dragStateRef.current.startCoord) * direction;
        const next = dragStateRef.current.startSize + delta;
        if (collapseBelow && next < collapseBelow) {
          setIsMinimized(true);
        } else {
          setIsMinimized(false);
          const clamped = Math.min(maxSize, Math.max(minSize, Math.round(next)));
          dragStateRef.current.latestSize = clamped;
          setSize(clamped);
        }
      };

      const onUp = () => {
        safeSetStorage(storageKey, dragStateRef.current.latestSize);
        setIsDragging(false);
        cleanupListeners();
      };

      dragStateRef.current.onMove = onMove;
      dragStateRef.current.onUp = onUp;
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [cleanupListeners, collapseBelow, containerRef, direction, isPercent, maxSize, minSize, size, storageKey]
  );

  return {
    size,
    setSize,
    isMinimized,
    setIsMinimized,
    isDragging,
    onDragStart,
    resetSize,
  };
}

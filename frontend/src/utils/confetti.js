import confetti from 'canvas-confetti';

function isQuietStudyEnabled() {
  try {
    const raw = window.localStorage.getItem('cp_editor_prefs_v1');
    if (!raw) return false;
    return Boolean(JSON.parse(raw)?.quietStudy);
  } catch {
    return false;
  }
}

/**
 * Fires a joyful burst of celebratory confetti unless Quiet Study mode is enabled.
 */
export function fireConfettiBurst() {
  if (isQuietStudyEnabled()) return;
  const count = 150;
  const defaults = {
    origin: { y: 0.7 },
    zIndex: 9999,
  };

  function fire(particleRatio, opts) {
    confetti({
      ...defaults,
      ...opts,
      particleCount: Math.floor(count * particleRatio),
      colors: ['#10b981', '#34d399', '#6ee7b7', '#f59e0b', '#fbbf24', '#8b5cf6', '#60a5fa']
    });
  }

  fire(0.25, {
    spread: 26,
    startVelocity: 55,
  });
  fire(0.2, {
    spread: 60,
  });
  fire(0.35, {
    spread: 100,
    decay: 0.91,
    scalar: 0.8,
  });
  fire(0.1, {
    spread: 120,
    startVelocity: 25,
    decay: 0.92,
    scalar: 1.2,
  });
  fire(0.1, {
    spread: 120,
    startVelocity: 45,
  });
}

/**
 * Small playful star burst for incremental achievements.
 */
export function fireStarBurst() {
  if (isQuietStudyEnabled()) return;
  confetti({
    particleCount: 40,
    spread: 50,
    origin: { y: 0.8 },
    shapes: ['star', 'circle'],
    colors: ['#f59e0b', '#10b981', '#ec4899', '#8b5cf6'],
    zIndex: 9999,
    scalar: 0.9
  });
}

export function stopConfetti() {
  try {
    confetti.reset();
  } catch {
    // ignore reset errors outside browser DOM
  }
}

const JUDGE0_LOCAL_KEY = 'cp_judge0_cfg_v1';
const JUDGE0_SESSION_KEY = 'cp_judge0_session_v1';

export function loadJudge0Config() {
  try {
    const localRaw = window.localStorage.getItem(JUDGE0_LOCAL_KEY);
    if (localRaw) {
      return { provider: 'rapidapi', baseUrl: '', apiKey: '', remember: true, ...JSON.parse(localRaw) };
    }
    const sessRaw = window.sessionStorage.getItem(JUDGE0_SESSION_KEY);
    if (sessRaw) {
      return { provider: 'rapidapi', baseUrl: '', apiKey: '', remember: false, ...JSON.parse(sessRaw) };
    }
  } catch {
    // ignore storage errors
  }
  return { provider: 'rapidapi', baseUrl: '', apiKey: '', remember: false };
}

export function saveJudge0Config(cfg) {
  try {
    const payload = JSON.stringify({
      provider: cfg.provider || 'rapidapi',
      baseUrl: cfg.baseUrl || '',
      apiKey: cfg.apiKey || '',
    });
    if (cfg.remember) {
      window.localStorage.setItem(JUDGE0_LOCAL_KEY, payload);
      window.sessionStorage.removeItem(JUDGE0_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(JUDGE0_SESSION_KEY, payload);
      window.localStorage.removeItem(JUDGE0_LOCAL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isJudge0Configured(cfg) {
  if (!cfg) return false;
  if (cfg.provider === 'custom') return Boolean(cfg.baseUrl?.trim());
  return Boolean(cfg.apiKey && cfg.apiKey.trim().length >= 10);
}

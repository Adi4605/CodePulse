import axios from 'axios';

const AUTH_TOKEN_KEY = 'cp_auth_token_v1';

export function getAuthToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

let _onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  _onUnauthorized = fn;
}

const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 60000 });

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');
    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/reset-password') ||
      reqUrl.includes('/auth/me');
    if (status === 401 && !isAuthAttempt) {
      if (getAuthToken()) setAuthToken('');
      if (typeof _onUnauthorized === 'function') {
        _onUnauthorized();
      }
    }
    return Promise.reject(error);
  }
);

// Auth, Sync & Cloud Backup Endpoints
export const registerAccount = (data) => api.post('/auth/register', data);
export const loginAccount = (data) => api.post('/auth/login', data);
export const logoutAccount = () => api.post('/auth/logout');
export const fetchCurrentUser = () => api.get('/auth/me');
export const saveWorkspaceState = (state) => api.put('/auth/workspace', { state });
export const syncGuestWorkspace = (guestData) => api.post('/auth/sync', guestData);
export const changeAccountPassword = (data) => api.post('/auth/password', data);
export const generateRecoveryKey = () => api.post('/auth/recovery-key');
export const resetPasswordWithRecovery = (data) => api.post('/auth/reset-password', data);
export const exportAccountBackup = () => api.get('/account/export');
export const importAccountBackup = (backup) => api.post('/account/import', { backup });

// Python DSA Endpoints
export const getDays = () => api.get('/days');
export const updateStatus = (id, status) => api.patch(`/problems/${id}/status`, { status });
export const traceRun = (data) => api.post('/trace', data);
export const runCode = (data) => api.post('/run-code', data);
export const runRemoteCode = (data, judge0ApiKey = '') =>
  api.post('/run-remote', data, judge0ApiKey ? { headers: { 'X-Judge0-Api-Key': judge0ApiKey } } : undefined);
export const traceRemoteCode = (data, judge0ApiKey = '') =>
  api.post('/trace-remote', data, judge0ApiKey ? { headers: { 'X-Judge0-Api-Key': judge0ApiKey } } : undefined);
export const testJudge0Key = (judge0Provider, judge0BaseUrl = '', judge0ApiKey = '') =>
  api.post(
    '/judge0/test-key',
    {
      judge0_provider: judge0Provider,
      judge0_base_url: judge0BaseUrl || undefined,
    },
    judge0ApiKey ? { headers: { 'X-Judge0-Api-Key': judge0ApiKey } } : undefined
  );
export const addProblem = (data) => api.post('/problems', data);
export const searchPlatformQuestions = (platform = 'all', q = '', limit = 24) =>
  api.get('/platforms/search', { params: { platform, q, limit } });
export const fetchPlatformQuestion = (platform, query) =>
  api.post('/platforms/fetch', { platform, query });

// SQL Mastery Studio Endpoints
export const getSqlCurriculum = () => api.get('/sql/curriculum');
export const getSqlSchema = () => api.get('/sql/schema');
export const runSqlQuery = (data) => api.post('/sql/run', data);
export const updateSqlStatus = (id, status) => api.patch(`/sql/questions/${id}/status`, { status });

// Spaced Repetition & Retention Endpoints
export const recordReview = (data) => api.post('/retention/review', data);
export const scheduleRevision = (data) => api.post('/retention/schedule', data);
export const getDueReviews = () => api.get('/retention/due');
export const getRetentionStats = () => api.get('/retention/stats');
export const getPatternAnchor = (pattern) => api.get(`/anchors/${encodeURIComponent(pattern)}`);
export const getQuizSprint = () => api.get('/quiz/sprint');

// Personal Code Vault & Notes Endpoints
export const saveUserSolution = (data) => api.post('/solutions/save', data);
export const getUserSolution = (id, language = null) =>
  api.get(`/solutions/${id}`, language ? { params: { language } } : undefined);
export const saveUserNote = (data) => api.post('/notes/save', data);
export const getUserNote = (id) => api.get(`/notes/${id}`);

// BYOK AI Mock Interview Studio Endpoints (API key sent via header only, never stored in server DB)
export const getInterviewProviders = () => api.get('/interview/providers');
export const getSavedResume = () => api.get('/interview/resume');
export const deleteSavedResume = () => api.delete('/interview/resume');
export const parseResumeUpload = (data) => api.post('/interview/resume/parse', data);
export const testLlmApiKey = (provider, model, apiKey, customBaseUrl = '') =>
  api.post(
    '/interview/test-key',
    { provider, model, custom_base_url: customBaseUrl || undefined },
    { headers: { 'X-LLM-Api-Key': apiKey } }
  );
export const getInterviewHistory = () => api.get('/interview/history');
export const deleteInterviewHistory = (id) => api.delete(`/interview/history/${id}`);
export const startMockInterview = (data, apiKey) =>
  api.post('/interview/start', data, { headers: { 'X-LLM-Api-Key': apiKey } });
export const sendMockInterviewTurn = (data, apiKey) =>
  api.post('/interview/turn', data, { headers: { 'X-LLM-Api-Key': apiKey } });
export const finishMockInterview = (data, apiKey) =>
  api.post('/interview/finish', data, { headers: { 'X-LLM-Api-Key': apiKey } });

export default api;

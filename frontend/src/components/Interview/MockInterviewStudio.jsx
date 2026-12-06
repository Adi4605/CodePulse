import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Upload,
  FileText,
  KeyRound,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  Volume2,
  VolumeX,
  Code2,
  Award,
  Clock,
  HelpCircle,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  History,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import useAppStore from '../../stores/appStore';
import {
  getInterviewProviders,
  getSavedResume,
  deleteSavedResume,
  parseResumeUpload,
  testLlmApiKey,
  getInterviewHistory,
  deleteInterviewHistory,
  startMockInterview,
  sendMockInterviewTurn,
  finishMockInterview,
} from '../../api/client';
import { extractApiError } from '../../utils/errorMessage';

const BYOK_LOCAL_KEY = 'cp_byok_config_v1';
const BYOK_SESSION_KEY = 'cp_byok_session_v1';

const DEFAULT_PROVIDERS = {
  gemini: {
    label: 'Google Gemini (AI Studio)',
    default_model: 'gemini-2.5-flash',
    allowed_models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  openai: {
    label: 'OpenAI',
    default_model: 'gpt-4o-mini',
    allowed_models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o3-mini'],
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    default_model: 'claude-sonnet-4-5',
    allowed_models: ['claude-sonnet-4-5', 'claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
  },
  openrouter: {
    label: 'OpenRouter (Multi-Model)',
    default_model: 'openai/gpt-4o-mini',
    allowed_models: [
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.3-70b-instruct:free',
      'deepseek/deepseek-chat-v3-0324:free',
    ],
  },
  groq: {
    label: 'Groq Cloud',
    default_model: 'llama-3.3-70b-versatile',
    allowed_models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'deepseek-r1-distill-llama-70b'],
  },
  deepseek: {
    label: 'DeepSeek',
    default_model: 'deepseek-chat',
    allowed_models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  mistral: {
    label: 'Mistral AI',
    default_model: 'mistral-small-latest',
    allowed_models: ['mistral-small-latest', 'mistral-large-latest', 'codestral-latest'],
  },
  custom: {
    label: 'Custom (OpenAI-Compatible)',
    default_model: 'gpt-4o-mini',
    allowed_models: ['gpt-4o-mini'],
    requires_base_url: true,
  },
};

function loadInitialByok() {
  try {
    const localRaw = window.localStorage.getItem(BYOK_LOCAL_KEY);
    if (localRaw) {
      return { customBaseUrl: '', ...JSON.parse(localRaw), remember: true };
    }
    const sessRaw = window.sessionStorage.getItem(BYOK_SESSION_KEY);
    if (sessRaw) {
      return { customBaseUrl: '', ...JSON.parse(sessRaw), remember: false };
    }
  } catch {
    // ignore storage errors
  }
  return { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: '', customBaseUrl: '', remember: false };
}

function saveByok(cfg) {
  try {
    const payload = JSON.stringify({
      provider: cfg.provider,
      model: cfg.model,
      apiKey: cfg.apiKey,
      customBaseUrl: cfg.customBaseUrl || '',
    });
    if (cfg.remember) {
      window.localStorage.setItem(BYOK_LOCAL_KEY, payload);
      window.sessionStorage.removeItem(BYOK_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(BYOK_SESSION_KEY, payload);
      window.localStorage.removeItem(BYOK_LOCAL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function formatElapsed(createdAt, nowMs) {
  if (!createdAt) return '00:00';
  const startedMs = new Date(createdAt).getTime();
  if (!Number.isFinite(startedMs)) return '00:00';
  const secs = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  const mins = String(Math.floor(secs / 60)).padStart(2, '0');
  const rem = String(secs % 60).padStart(2, '0');
  return `${mins}:${rem}`;
}

export default function MockInterviewStudio() {
  const user = useAppStore((s) => s.user);
  const days = useAppStore((s) => s.days);
  const sqlPhases = useAppStore((s) => s.sqlPhases);
  const sandboxCode = useAppStore((s) => s.sandboxCode);
  const sqlQueryCode = useAppStore((s) => s.sqlQueryCode);
  const selectedProblem = useAppStore((s) => s.selectedProblem);
  const selectedSqlQuestion = useAppStore((s) => s.selectedSqlQuestion);
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const selectProblem = useAppStore((s) => s.selectProblem);
  const selectSqlQuestion = useAppStore((s) => s.selectSqlQuestion);
  const openQuickRevise = useAppStore((s) => s.openQuickRevise);
  const notify = useAppStore((s) => s.notify);

  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [byok, setByok] = useState(loadInitialByok);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [showKeyGuide, setShowKeyGuide] = useState(false);
  const [keyStatus, setKeyStatus] = useState(''); // '' | 'ok' | 'error'
  const [testingKey, setTestingKey] = useState(false);

  // Resume state (persisted across tab switches via store)
  const resume = useAppStore((s) => s.interviewResume);
  const setResume = useAppStore((s) => s.setInterviewResume);
  const [resumeInputMode, setResumeInputMode] = useState('upload'); // 'upload' | 'paste'
  const [pastedResumeText, setPastedResumeText] = useState('');
  const [parsingResume, setParsingResume] = useState(false);
  const [editingResumeText, setEditingResumeText] = useState(false);
  const [resumeDraftText, setResumeDraftText] = useState('');

  // Interview setup & active session (persisted across tab switches via store)
  const [targetRole, setTargetRole] = useState('Backend / SDE-1');
  const [interviewType, setInterviewType] = useState('resume_deep_dive');
  const [maxTurns, setMaxTurns] = useState(6);
  const activeInterview = useAppStore((s) => s.activeInterview);
  const setActiveInterview = useAppStore((s) => s.setActiveInterview);
  const historyList = useAppStore((s) => s.interviewHistory);
  const setHistoryList = useAppStore((s) => s.setInterviewHistory);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showMobileConfig, setShowMobileConfig] = useState(false);

  // Chat & live code input
  const [answerText, setAnswerText] = useState('');
  const [attachCodeOpen, setAttachCodeOpen] = useState(false);
  const [codeSnippet, setCodeSnippet] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [showTranscriptInScorecard, setShowTranscriptInScorecard] = useState(false);

  // Browser speech synthesis & recognition (zero server cost)
  const [voiceReadAloud, setVoiceReadAloud] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);

  const updateByok = (patch) => {
    setByok((prev) => {
      const next = { ...prev, ...patch };
      saveByok(next);
      return next;
    });
    if ('apiKey' in patch || 'provider' in patch || 'model' in patch || 'customBaseUrl' in patch) {
      setKeyStatus('');
    }
  };

  useEffect(() => {
    getInterviewProviders()
      .then((res) => {
        if (res.data?.providers) setProviders(res.data.providers);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    getSavedResume()
      .then((res) => {
        if (res.data?.resume) setResume(res.data.resume);
      })
      .catch(() => {});
    getInterviewHistory()
      .then((res) => {
        if (Array.isArray(res.data)) setHistoryList(res.data);
      })
      .catch(() => {});
  }, [user, setResume, setHistoryList]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeInterview?.messages?.length, isSending]);

  useEffect(() => () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    if (!showMobileConfig) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowMobileConfig(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMobileConfig]);

  const isInterviewLive = Boolean(activeInterview && !activeInterview.scorecard);
  useEffect(() => {
    if (!isInterviewLive) return undefined;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isInterviewLive]);

  const speakText = (text, force = false) => {
    if ((!voiceReadAloud && !force) || typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.03;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS error
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      notify('Voice dictation is not supported in this browser (try Chrome or Edge).', 'warning');
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          chunk += `${event.results[i][0].transcript} `;
        }
      }
      if (chunk.trim()) {
        setAnswerText((prev) => `${prev}${prev && !/\s$/.test(prev) ? ' ' : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = (evt) => {
      setIsListening(false);
      if (evt?.error === 'not-allowed' || evt?.error === 'service-not-allowed') {
        notify('Microphone permission was denied. Allow mic access in your browser to dictate.', 'warning');
      } else if (evt?.error && evt.error !== 'aborted' && evt.error !== 'no-speech') {
        notify(`Voice input error: ${evt.error}`, 'warning');
      }
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      notify('Could not start microphone dictation. Try again in a moment.', 'warning');
    }
  };

  const handleTestKey = async () => {
    if (!byok.apiKey.trim()) {
      notify('Enter your API key first.', 'warning');
      return;
    }
    if (!byok.model.trim()) {
      notify('Enter a model ID first.', 'warning');
      return;
    }
    if (byok.provider === 'custom' && !byok.customBaseUrl?.trim()) {
      notify('Enter the HTTPS Base URL for your Custom endpoint first.', 'warning');
      return;
    }
    setTestingKey(true);
    setKeyStatus('');
    try {
      await testLlmApiKey(
        byok.provider,
        byok.model.trim(),
        byok.apiKey.trim(),
        byok.provider === 'custom' ? byok.customBaseUrl?.trim() : ''
      );
      setKeyStatus('ok');
      notify(`Connected cleanly to ${providers[byok.provider]?.label || byok.provider}!`, 'success', 2500);
    } catch (err) {
      setKeyStatus('error');
      notify(extractApiError(err, 'API key test failed.'), 'error');
    } finally {
      setTestingKey(false);
    }
  };

  const handleResumeFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      notify('File exceeds the 3 MB limit. Please upload a smaller PDF/TXT or paste text directly.', 'warning');
      return;
    }
    setParsingResume(true);
    try {
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        const b64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed reading PDF file'));
          reader.readAsDataURL(file);
        });
        const res = await parseResumeUpload({ resume_pdf_base64: b64, filename: file.name });
        setResume(res.data.resume);
      } else {
        const text = await file.text();
        const res = await parseResumeUpload({ resume_text: text, filename: file.name });
        setResume(res.data.resume);
      }
      setEditingResumeText(false);
      notify('Resume parsed & sanitized cleanly.', 'success', 2400);
    } catch (err) {
      notify(extractApiError(err, 'Could not parse resume.'), 'error');
    } finally {
      setParsingResume(false);
    }
  };

  const handleParsePastedResume = async () => {
    if (!pastedResumeText.trim()) {
      notify('Paste your resume content first.', 'warning');
      return;
    }
    setParsingResume(true);
    try {
      const res = await parseResumeUpload({ resume_text: pastedResumeText, filename: 'Pasted Resume' });
      setResume(res.data.resume);
      setEditingResumeText(false);
      notify('Resume parsed & PII redacted cleanly.', 'success', 2400);
    } catch (err) {
      notify(extractApiError(err, 'Resume parsing failed.'), 'error');
    } finally {
      setParsingResume(false);
    }
  };

  const handleSaveEditedResume = async () => {
    if (!resumeDraftText.trim()) {
      notify('Resume text cannot be empty.', 'warning');
      return;
    }
    setParsingResume(true);
    try {
      const res = await parseResumeUpload({
        resume_text: resumeDraftText,
        filename: resume?.filename || 'Edited Resume',
      });
      setResume(res.data.resume);
      setEditingResumeText(false);
      notify('Resume text updated & saved.', 'success', 2200);
    } catch (err) {
      notify(extractApiError(err, 'Could not update resume text.'), 'error');
    } finally {
      setParsingResume(false);
    }
  };

  const handleDeleteResume = async () => {
    if (user) {
      try {
        await deleteSavedResume();
      } catch {
        // ignore
      }
    }
    setResume(null);
    setEditingResumeText(false);
    setResumeDraftText('');
    setPastedResumeText('');
    notify('Resume cleared.', 'info', 1800);
  };

  const handleStartInterview = async () => {
    if (!byok.apiKey.trim()) {
      notify('Please enter your BYOK API key on the left panel first.', 'warning');
      setShowMobileConfig(true);
      return;
    }
    if (!byok.model.trim() || (byok.provider === 'custom' && !byok.customBaseUrl?.trim())) {
      notify('Please complete your AI model and endpoint URL first.', 'warning');
      setShowMobileConfig(true);
      return;
    }
    if (!resume?.sanitized_text) {
      notify('Upload or paste your resume first.', 'warning');
      setShowMobileConfig(true);
      return;
    }
    setIsSending(true);
    try {
      const res = await startMockInterview(
        {
          provider: byok.provider,
          model: byok.model.trim(),
          custom_base_url: byok.provider === 'custom' ? byok.customBaseUrl?.trim() : undefined,
          target_role: targetRole.trim() || 'Software Engineer',
          interview_type: interviewType,
          max_turns: maxTurns,
          resume_text: resume.sanitized_text,
          resume_skills: resume.detected_skills || [],
        },
        byok.apiKey.trim()
      );
      const iv = res.data.interview;
      setNowMs(Date.now());
      setActiveInterview(iv);
      setShowTranscriptInScorecard(false);
      setAnswerText('');
      setCodeSnippet('');
      if (user) {
        setHistoryList((prev) => [iv, ...prev.filter((x) => x.id !== iv.id)]);
      }
      const firstMsg = iv.messages?.[0]?.content;
      if (firstMsg) speakText(firstMsg);
    } catch (err) {
      notify(extractApiError(err, 'Failed to start interview.'), 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendAnswer = async () => {
    if (!activeInterview || !answerText.trim() || isSending) return;
    if (
      activeInterview.scorecard ||
      activeInterview.status === 'ready_for_scorecard' ||
      Number(activeInterview.turn_count || 0) >= Number(activeInterview.max_turns || 6)
    ) {
      notify('All planned questions are answered. Click "Finish & Generate Scorecard"!', 'info');
      return;
    }
    if (!byok.apiKey.trim()) {
      notify('Enter your API key to continue.', 'warning');
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    const ownsServerSession = Boolean(user && activeInterview.user_id && activeInterview.user_id === user.id);
    setIsSending(true);
    try {
      const res = await sendMockInterviewTurn(
        {
          provider: byok.provider,
          model: byok.model.trim(),
          custom_base_url: byok.provider === 'custom' ? byok.customBaseUrl?.trim() : undefined,
          interview_id: activeInterview.id,
          answer: answerText.trim(),
          code_context: attachCodeOpen ? codeSnippet : '',
          ephemeral_session: ownsServerSession ? undefined : activeInterview,
        },
        byok.apiKey.trim()
      );
      const updated = res.data.interview;
      setActiveInterview(updated);
      setAnswerText('');
      setCodeSnippet('');
      setAttachCodeOpen(false);
      if (user) {
        setHistoryList((prev) => [updated, ...prev.filter((x) => x.id !== updated.id)]);
      }
      const lastMsg = updated.messages?.[updated.messages.length - 1];
      if (lastMsg?.role === 'assistant') speakText(lastMsg.content);
    } catch (err) {
      notify(extractApiError(err, 'Could not send answer.'), 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleFinishAndScore = async () => {
    if (!activeInterview || isScoring) return;
    if (!byok.apiKey.trim()) {
      notify('Enter your API key to generate the scorecard.', 'warning');
      return;
    }
    const ownsServerSession = Boolean(user && activeInterview.user_id && activeInterview.user_id === user.id);
    setIsScoring(true);
    try {
      const res = await finishMockInterview(
        {
          provider: byok.provider,
          model: byok.model.trim(),
          custom_base_url: byok.provider === 'custom' ? byok.customBaseUrl?.trim() : undefined,
          interview_id: activeInterview.id,
          ephemeral_session: ownsServerSession ? undefined : activeInterview,
        },
        byok.apiKey.trim()
      );
      const completed = res.data.interview;
      setActiveInterview(completed);
      if (user) {
        setHistoryList((prev) => [completed, ...prev.filter((x) => x.id !== completed.id)]);
      }
      notify('Interview scorecard generated!', 'success', 2600);
    } catch (err) {
      notify(extractApiError(err, 'Could not generate scorecard.'), 'error');
    } finally {
      setIsScoring(false);
    }
  };

  const handleOpenMatchedProblem = (matched) => {
    if (!matched) return;
    if (matched.track === 'sql') {
      const q = sqlPhases.flatMap((p) => p.questions || []).find((item) => item.id === matched.id);
      if (q) {
        setMode('sql');
        selectSqlQuestion(q);
      }
    } else {
      const prob = days.flatMap((d) => d.problems || []).find((item) => item.id === matched.id);
      if (prob) {
        setMode('python');
        selectProblem(prob);
      }
    }
  };

  const handleAttachSandboxCode = () => {
    const activePy = sandboxCode?.trim();
    const activeSql = sqlQueryCode?.trim();
    const preferSql =
      activeInterview?.matched_problem?.track === 'sql' ||
      (!activeInterview?.matched_problem && (mode === 'sql' || (!activePy && activeSql)));
    if (preferSql && activeSql) {
      setCodeSnippet(activeSql);
    } else if (activePy) {
      setCodeSnippet(activePy);
    } else if (activeSql) {
      setCodeSnippet(activeSql);
    } else {
      notify('Open a Python or SQL problem in the studio or paste code below.', 'info', 2000);
    }
    setAttachCodeOpen(true);
  };

  const currentProviderCfg = providers[byok.provider] || DEFAULT_PROVIDERS.gemini;
  const presetModels = currentProviderCfg.allowed_models || [];
  const isCustomModelInput = customModelMode || byok.provider === 'custom' || (Boolean(byok.model) && !presetModels.includes(byok.model));
  const isByokReady =
    Boolean(byok.apiKey.trim()) &&
    Boolean(byok.model.trim()) &&
    (byok.provider !== 'custom' || Boolean(byok.customBaseUrl?.trim()));

  const sidebarContent = (
    <div className="p-4 space-y-4 overflow-y-auto h-full">
      {/* BYOK API Key Box */}
      <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#f0f6fc] flex items-center gap-1.5">
            <KeyRound size={14} className="text-[#ffa116]" />
            BYOK AI Provider
          </span>
          <button
            type="button"
            onClick={() => setShowKeyGuide((v) => !v)}
            className="text-[10px] text-[#58a6ff] hover:underline flex items-center gap-1"
          >
            <HelpCircle size={11} /> Free Key Guide
          </button>
        </div>

        {showKeyGuide && (
          <div className="p-2.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-[11px] text-[#c9d1d9] space-y-1.5">
            <p className="font-semibold text-[#3fb950]">Use any AI key you already own:</p>
            <ol className="list-decimal list-inside space-y-0.5 text-[#8b949e]">
              <li>
                Free Gemini key:{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#58a6ff] underline inline-flex items-center gap-0.5"
                >
                  Google AI Studio <ExternalLink size={9} />
                </a>
              </li>
              <li>Also supports OpenAI, Claude, OpenRouter (200+ models), Groq, DeepSeek, Mistral &amp; Custom HTTPS endpoints.</li>
              <li>Pick &quot;Custom model ID...&quot; if you want a newer or specialized model name.</li>
            </ol>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-[#8b949e] block mb-1">Provider</label>
            <select
              value={byok.provider}
              onChange={(e) => {
                const nextProv = e.target.value;
                const defModel = providers[nextProv]?.default_model || 'gemini-2.5-flash';
                setCustomModelMode(nextProv === 'custom');
                updateByok({ provider: nextProv, model: defModel });
              }}
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2 py-1.5 text-xs text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
            >
              {Object.entries(providers).map(([id, cfg]) => (
                <option key={id} value={id}>{cfg.label}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] text-[#8b949e]">Model</label>
              {isCustomModelInput && byok.provider !== 'custom' && presetModels.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomModelMode(false);
                    updateByok({ model: currentProviderCfg.default_model || presetModels[0] });
                  }}
                  className="text-[10px] text-[#58a6ff] hover:underline"
                >
                  Presets
                </button>
              )}
            </div>
            {isCustomModelInput ? (
              <input
                type="text"
                value={byok.model}
                onChange={(e) => updateByok({ model: e.target.value })}
                placeholder="e.g. gpt-4.1 or provider/model"
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2 py-1.5 text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
              />
            ) : (
              <select
                value={byok.model}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setCustomModelMode(true);
                  } else {
                    setCustomModelMode(false);
                    updateByok({ model: val });
                  }
                }}
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2 py-1.5 text-xs text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
              >
                {presetModels.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                <option value="__custom__">Custom model ID...</option>
              </select>
            )}
          </div>
        </div>

        {(byok.provider === 'custom' || currentProviderCfg.requires_base_url) && (
          <div>
            <label className="text-[10px] text-[#8b949e] block mb-1">
              HTTPS Base URL (OpenAI-compatible)
            </label>
            <input
              type="url"
              value={byok.customBaseUrl || ''}
              onChange={(e) => updateByok({ customBaseUrl: e.target.value })}
              placeholder="https://api.together.xyz/v1"
              className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#58a6ff]"
            />
          </div>
        )}

        <div className="flex gap-1.5">
          <input
            type="password"
            value={byok.apiKey}
            onChange={(e) => updateByok({ apiKey: e.target.value })}
            placeholder={`Paste ${byok.provider} API key...`}
            className="flex-1 min-w-0 bg-[#0d1117] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#58a6ff]"
          />
          <button
            type="button"
            onClick={handleTestKey}
            disabled={testingKey || !byok.apiKey.trim()}
            className="px-2.5 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] disabled:opacity-40 border border-[#30363d] text-[11px] font-semibold text-[#e6edf3] shrink-0"
          >
            {testingKey ? '...' : 'Test'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px]">
          <label className="flex items-center gap-1.5 text-[#8b949e] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(byok.remember)}
              onChange={(e) => updateByok({ remember: e.target.checked })}
              className="rounded border-[#30363d] bg-[#0d1117]"
            />
            Remember in this browser
          </label>
          {keyStatus === 'ok' && <span className="text-[#3fb950] font-semibold">✓ Connected</span>}
          {keyStatus === 'error' && <span className="text-[#f85149] font-semibold">Invalid key</span>}
        </div>
      </div>

      {/* Resume Upload / Paste Card */}
      <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#f0f6fc] flex items-center gap-1.5">
            <FileText size={14} className="text-[#58a6ff]" />
            Student Resume
          </span>
          {resume && (
            <button
              type="button"
              onClick={handleDeleteResume}
              className="text-[10px] text-[#f85149] hover:underline flex items-center gap-1"
            >
              <Trash2 size={10} /> Clear
            </button>
          )}
        </div>

        {resume ? (
          <div className="space-y-2">
            <div className="p-2.5 rounded-lg bg-[#0d1117] border border-[#238636]/40 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f0f6fc] truncate">{resume.filename || 'Resume'}</span>
                <span className="text-[10px] text-[#3fb950] font-mono shrink-0">{resume.char_count} chars</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] text-[#8b949e] flex items-center gap-1">
                  <ShieldCheck size={11} className="text-[#3fb950]" />
                  Email &amp; phone redacted
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (editingResumeText) {
                      setEditingResumeText(false);
                    } else {
                      setResumeDraftText(resume.sanitized_text || '');
                      setEditingResumeText(true);
                    }
                  }}
                  className="text-[10px] text-[#58a6ff] hover:underline flex items-center gap-1 shrink-0"
                >
                  <Pencil size={10} />
                  {editingResumeText ? 'Close Preview' : 'Preview / Edit Text'}
                </button>
              </div>
            </div>
            {editingResumeText && (
              <div className="space-y-1.5">
                <textarea
                  value={resumeDraftText}
                  onChange={(e) => setResumeDraftText(e.target.value)}
                  rows={6}
                  placeholder="Inspect or fix extracted resume text..."
                  className="w-full rounded-lg bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] p-2 text-[11px] font-mono text-[#e6edf3] outline-none resize-y"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingResumeText(false)}
                    className="px-2.5 py-1 rounded-md border border-[#30363d] text-[11px] text-[#8b949e] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditedResume}
                    disabled={parsingResume}
                    className="px-2.5 py-1 rounded-md bg-[#238636] hover:bg-[#2ea043] disabled:opacity-50 text-white text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Check size={11} />
                    {parsingResume ? 'Saving...' : 'Save Resume Text'}
                  </button>
                </div>
              </div>
            )}
            {resume.detected_skills?.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {resume.detected_skills.slice(0, 14).map((sk) => (
                  <span
                    key={sk}
                    className="px-1.5 py-0.5 rounded bg-[#0d1117] border border-[#30363d] text-[10px] font-mono text-[#79c0ff]"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-[11px]">
              <button
                type="button"
                onClick={() => setResumeInputMode('upload')}
                className={`py-1 rounded-md font-semibold ${
                  resumeInputMode === 'upload' ? 'bg-[#21262d] text-white' : 'text-[#8b949e]'
                }`}
              >
                Upload PDF/TXT
              </button>
              <button
                type="button"
                onClick={() => setResumeInputMode('paste')}
                className={`py-1 rounded-md font-semibold ${
                  resumeInputMode === 'paste' ? 'bg-[#21262d] text-white' : 'text-[#8b949e]'
                }`}
              >
                Paste Text
              </button>
            </div>

            {resumeInputMode === 'upload' ? (
              <label className="flex flex-col items-center justify-center p-4 rounded-lg border border-dashed border-[#30363d] hover:border-[#58a6ff] bg-[#0d1117]/70 cursor-pointer text-center gap-1.5 transition-colors">
                {parsingResume ? (
                  <Loader2 size={18} className="animate-spin text-[#58a6ff]" />
                ) : (
                  <Upload size={18} className="text-[#58a6ff]" />
                )}
                <span className="text-xs font-medium text-[#c9d1d9]">
                  {parsingResume ? 'Extracting resume...' : 'Choose PDF or TXT Resume'}
                </span>
                <span className="text-[10px] text-[#6e7681]">Max 3 MB • Contact PII auto-stripped</span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain"
                  onChange={handleResumeFile}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={pastedResumeText}
                  onChange={(e) => setPastedResumeText(e.target.value)}
                  placeholder="Paste your Projects, Experience, Education, and Skills..."
                  className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg p-2.5 text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#58a6ff]"
                />
                <button
                  type="button"
                  onClick={handleParsePastedResume}
                  disabled={parsingResume}
                  className="w-full py-1.5 rounded-lg bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold"
                >
                  {parsingResume ? 'Analyzing...' : 'Analyze Resume'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Past Interviews History */}
      {user && (
        <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#f0f6fc] flex items-center gap-1.5">
              <History size={13} className="text-[#d2a8ff]" />
              Past Interviews ({historyList.length})
            </span>
          </div>
          {historyList.length === 0 ? (
            <p className="text-[11px] text-[#6e7681]">Completed mock interviews &amp; scorecards appear here.</p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {historyList.map((item) => (
                <div
                  key={item.id}
                  className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
                    activeInterview?.id === item.id
                      ? 'bg-[#21262d] border-[#58a6ff]/60'
                      : 'bg-[#0d1117] border-[#30363d] hover:border-[#484f58]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveInterview(item);
                      setShowTranscriptInScorecard(false);
                      setShowMobileConfig(false);
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="font-semibold text-[#e6edf3] truncate">{item.target_role}</div>
                    <div className="text-[10px] text-[#8b949e] flex items-center gap-1.5">
                      <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      {item.scorecard?.overall_score != null && (
                        <span className="text-[#3fb950] font-bold">• {item.scorecard.overall_score}/100</span>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteInterviewHistory(item.id);
                        setHistoryList((prev) => prev.filter((x) => x.id !== item.id));
                        if (activeInterview?.id === item.id) setActiveInterview(null);
                      } catch (err) {
                        notify(extractApiError(err, 'Could not delete interview session.'), 'error');
                      }
                    }}
                    title="Delete session"
                    aria-label="Delete interview session"
                    className="p-1 text-[#6e7681] hover:text-[#f85149]"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="h-full flex bg-[#0d1117] overflow-hidden relative">
      {/* Desktop Left Sidebar */}
      <div className="hidden lg:block w-84 shrink-0 border-r border-[#30363d] bg-[#0d1117]">
        {sidebarContent}
      </div>

      {/* Mobile Drawer for Config / Resume */}
      {showMobileConfig && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-40 lg:hidden bg-black/75 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowMobileConfig(false);
          }}
        >
          <div className="w-80 max-w-[88vw] h-full bg-[#0d1117] border-r border-[#30363d] flex flex-col">
            <div className="px-4 py-2.5 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between">
              <span className="text-xs font-bold text-white">Resume &amp; API Key Setup</span>
              <button
                type="button"
                aria-label="Close setup drawer"
                onClick={() => setShowMobileConfig(false)}
                className="text-[#8b949e] hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{sidebarContent}</div>
          </div>
        </div>
      )}

      {/* Main Right Arena */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Studio Header */}
        <div className="px-5 py-3 bg-[#161b22] border-b border-[#30363d] flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowMobileConfig(true)}
              className="lg:hidden px-2.5 py-1 rounded-md bg-[#21262d] border border-[#30363d] text-xs font-semibold text-[#79c0ff]"
            >
              Resume &amp; Key
            </button>
            <div className="p-1.5 rounded-lg bg-[#8957e5]/20 border border-[#8957e5]/40 text-[#d2a8ff]">
              <Sparkles size={16} />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">AI Resume Mock Interviewer</h1>
              <p className="text-[11px] text-[#8b949e]">
                {activeInterview
                  ? `${activeInterview.target_role} • ${activeInterview.provider.toUpperCase()} (${activeInterview.model})`
                  : 'Tailored project probing + live DSA/SQL pairing powered by your own API key'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (voiceReadAloud && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setVoiceReadAloud((v) => !v);
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                voiceReadAloud
                  ? 'bg-[#238636]/20 border-[#238636]/50 text-[#3fb950]'
                  : 'bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white'
              }`}
              title="Speak AI interviewer replies aloud in browser"
            >
              {voiceReadAloud ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span className="hidden sm:inline">{voiceReadAloud ? 'Voice On' : 'Voice Off'}</span>
            </button>

            {activeInterview && (
              <button
                type="button"
                onClick={() => {
                  if (isListening && recognitionRef.current) {
                    try {
                      recognitionRef.current.stop();
                    } catch {
                      // ignore
                    }
                    setIsListening(false);
                  }
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  setActiveInterview(null);
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-semibold text-[#e6edf3]"
              >
                <RefreshCw size={12} />
                New Session
              </button>
            )}
          </div>
        </div>

        {/* BODY: Setup Screen vs Scorecard vs Active Chat */}
        {!activeInterview ? (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="rounded-2xl border border-[#30363d] bg-[#161b22] p-6 space-y-5 shadow-xl">
                <div>
                  <h2 className="text-lg font-bold text-[#f0f6fc]">Configure Your Mock Interview</h2>
                  <p className="text-xs text-[#8b949e] mt-1">
                    Your interviewer asks probing follow-up questions directly from the projects, stack, and metrics on your resume.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#c9d1d9] block">Target Role</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {['Backend / SDE-1', 'Full-Stack Engineer', 'Data / SQL Analyst', 'ML / AI Engineer'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTargetRole(r)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                          targetRole === r
                            ? 'bg-[#1f6feb]/20 border-[#58a6ff] text-[#79c0ff]'
                            : 'bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    minLength={2}
                    maxLength={80}
                    placeholder="Or type a custom target role..."
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#c9d1d9] block">Interview Round Style</label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {[
                      {
                        id: 'resume_deep_dive',
                        title: 'Resume Deep-Dive',
                        desc: 'Architecture, databases, bottlenecks & real decisions from your projects.',
                      },
                      {
                        id: 'technical_mixed',
                        title: 'Resume + Live Code',
                        desc: 'Resume questions paired with a CodePulse Python/SQL problem to solve.',
                      },
                      {
                        id: 'behavioral_system',
                        title: 'Behavioral & Design',
                        desc: 'Ownership, trade-offs, outages & collaboration rooted in your history.',
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInterviewType(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          interviewType === opt.id
                            ? 'bg-[#8957e5]/15 border-[#d2a8ff]/70 ring-1 ring-[#d2a8ff]/40'
                            : 'bg-[#0d1117] border-[#30363d] hover:border-[#484f58]'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#f0f6fc]">{opt.title}</div>
                        <p className="text-[11px] text-[#8b949e] mt-1 leading-snug">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#21262d] space-y-3">
                {/* Pre-Start Readiness Checklist */}
                <div className="flex items-center flex-wrap gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      isByokReady
                        ? 'bg-[#238636]/15 border-[#238636]/50 text-[#3fb950]'
                        : 'bg-[#ffa116]/10 border-[#ffa116]/40 text-[#ffa116]'
                    }`}
                  >
                    {isByokReady ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                    {isByokReady ? 'API Key & Model Ready' : 'Missing API Key / Model'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      resume?.sanitized_text
                        ? 'bg-[#238636]/15 border-[#238636]/50 text-[#3fb950]'
                        : 'bg-[#ffa116]/10 border-[#ffa116]/40 text-[#ffa116]'
                    }`}
                  >
                    {resume?.sanitized_text ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                    {resume?.sanitized_text ? 'Resume Loaded' : 'Missing Resume'}
                  </span>
                  {(!isByokReady || !resume?.sanitized_text) && (
                    <button
                      type="button"
                      onClick={() => setShowMobileConfig(true)}
                      className="lg:hidden text-[11px] text-[#58a6ff] hover:underline font-medium"
                    >
                      Open Setup Panel →
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2 text-xs text-[#8b949e] flex-wrap">
                    <Clock size={14} />
                    <span>Interview Length:</span>
                    {[
                      { n: 5, label: '5 Qs (~10m)' },
                      { n: 6, label: '6 Qs (~15m)' },
                      { n: 8, label: '8 Qs (~20m)' },
                    ].map(({ n, label }) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxTurns(n)}
                        className={`px-2.5 py-1 rounded-md font-mono text-[11px] border transition-colors ${
                          maxTurns === n
                            ? 'bg-[#21262d] border-[#58a6ff] text-white font-semibold'
                            : 'bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleStartInterview}
                    disabled={isSending || !isByokReady || !resume?.sanitized_text}
                    className="px-5 py-2.5 rounded-xl bg-[#238636] hover:bg-[#2ea043] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#238636]/20"
                  >
                    {isSending ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    {isSending ? 'Preparing Interviewer...' : 'Start Mock Interview'}
                  </button>
                </div>
                </div>
              </div>
            </div>
          </div>
        ) : activeInterview.scorecard && !showTranscriptInScorecard ? (
          /* SCORECARD VIEW */
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-3xl mx-auto space-y-5 animate-fade-in">
              <div className="rounded-2xl border border-[#30363d] bg-[#161b22] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#238636]/15 border border-[#238636]/40 text-xs font-bold text-[#3fb950]">
                    <Award size={13} />
                    {activeInterview.scorecard.verdict}
                  </div>
                  <h2 className="text-xl font-bold text-white">Interview Performance Report</h2>
                  <p className="text-xs text-[#c9d1d9] leading-relaxed">{activeInterview.scorecard.summary}</p>
                </div>
                <div className="shrink-0 w-24 h-24 rounded-2xl bg-[#0d1117] border border-[#30363d] flex flex-col items-center justify-center">
                  <span className="text-2xl font-extrabold font-mono text-[#ffa116]">
                    {activeInterview.scorecard.overall_score}
                  </span>
                  <span className="text-[10px] text-[#8b949e] uppercase tracking-wider">/ 100</span>
                </div>
              </div>

              {/* Dimensions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Object.entries(activeInterview.scorecard.dimensions || {}).map(([dim, val]) => (
                  <div key={dim} className="p-3.5 rounded-xl bg-[#161b22] border border-[#30363d]">
                    <div className="text-[11px] text-[#8b949e] capitalize mb-1">{dim.replace('_', ' ')}</div>
                    <div className="text-lg font-bold font-mono text-white">{val}/10</div>
                    <div className="h-1.5 rounded-full bg-[#21262d] mt-1.5 overflow-hidden">
                      <div className="h-full bg-[#58a6ff] rounded-full" style={{ width: `${val * 10}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#161b22] border border-[#238636]/40 space-y-2">
                  <h3 className="text-xs font-bold text-[#3fb950] uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Key Strengths
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#c9d1d9] list-disc list-inside">
                    {(activeInterview.scorecard.strengths || []).map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-[#161b22] border border-[#ffa116]/40 space-y-2">
                  <h3 className="text-xs font-bold text-[#ffa116] uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle size={14} /> Areas to Sharpen
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#c9d1d9] list-disc list-inside">
                    {(activeInterview.scorecard.improvements || []).map((imp, idx) => (
                      <li key={idx}>{imp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {activeInterview.scorecard.resume_bullet_tips?.length > 0 && (
                <div className="p-4 rounded-xl bg-[#161b22] border border-[#30363d] space-y-2">
                  <h3 className="text-xs font-bold text-[#79c0ff] uppercase tracking-wider">
                    Suggested Resume Bullet Upgrades
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#c9d1d9] list-disc list-inside">
                    {activeInterview.scorecard.resume_bullet_tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeInterview.scorecard.recommended_patterns?.length > 0 && (
                <div className="p-4 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#d2a8ff]">Recommended CodePulse Drills (click any pattern)</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {activeInterview.scorecard.recommended_patterns.map((pat) => (
                        <button
                          key={pat}
                          type="button"
                          onClick={() => openQuickRevise(pat)}
                          title={`Open Quick Revise filtered by "${pat}"`}
                          className="px-2.5 py-0.5 rounded bg-[#0d1117] hover:bg-[#1f6feb]/20 border border-[#30363d] hover:border-[#58a6ff] text-[11px] font-mono text-[#e6edf3] hover:text-[#79c0ff] transition-colors"
                        >
                          {pat} →
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openQuickRevise('')}
                    className="px-3.5 py-2 rounded-lg bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold"
                  >
                    Drill Patterns (Ctrl+K) →
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setShowTranscriptInScorecard(true)}
                  className="px-3.5 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-xs font-semibold text-[#c9d1d9]"
                >
                  View Full Transcript
                </button>
                <button
                  type="button"
                  onClick={() => setActiveInterview(null)}
                  className="px-4 py-2 rounded-lg bg-[#238636] hover:bg-[#2ea043] text-xs font-bold text-white"
                >
                  Start Another Interview
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ACTIVE CHAT ARENA */
          <>
            {/* Status & Matched Coding Challenge Bar */}
            <div className="px-5 py-2 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-[#21262d] border border-[#30363d] font-mono text-[11px] text-[#ffa116]">
                  Questions Answered: {activeInterview.turn_count} / {activeInterview.max_turns}
                </span>
                {!activeInterview.scorecard && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#21262d] border border-[#30363d] font-mono text-[11px] text-[#79c0ff]"
                    title="Elapsed interview duration"
                  >
                    <Clock size={11} />
                    {formatElapsed(activeInterview.created_at, nowMs)}
                  </span>
                )}
                {activeInterview.matched_problem && (
                  <button
                    type="button"
                    onClick={() => handleOpenMatchedProblem(activeInterview.matched_problem)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#1f6feb]/15 hover:bg-[#1f6feb]/25 border border-[#58a6ff]/40 text-[#79c0ff] text-[11px] font-semibold"
                    title="Open paired problem in Python/SQL Studio"
                  >
                    <Code2 size={12} />
                    <span>
                      Paired {activeInterview.matched_problem.track.toUpperCase()}: {activeInterview.matched_problem.title} →
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {activeInterview.scorecard ? (
                  <button
                    type="button"
                    onClick={() => setShowTranscriptInScorecard(false)}
                    className="px-3 py-1 rounded-md bg-[#238636] text-white text-xs font-semibold"
                  >
                    Back to Scorecard
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishAndScore}
                    disabled={isScoring || activeInterview.turn_count === 0}
                    className="px-3 py-1 rounded-md bg-[#ffa116] hover:bg-[#ffb84d] disabled:opacity-40 text-[#0d1117] text-xs font-bold flex items-center gap-1.5"
                  >
                    {isScoring ? <Loader2 size={12} className="animate-spin" /> : <Award size={12} />}
                    {isScoring ? 'Scoring...' : 'Finish & Generate Scorecard'}
                  </button>
                )}
              </div>
            </div>

            {/* Chat Transcript */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {(activeInterview.messages || []).map((msg, idx) => {
                const isInterviewer = msg.role === 'assistant';
                return (
                  <div
                    key={idx}
                    className={`flex ${isInterviewer ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                        isInterviewer
                          ? 'bg-[#161b22] border border-[#30363d] text-[#e6edf3]'
                          : 'bg-[#1f6feb]/20 border border-[#58a6ff]/40 text-[#f0f6fc]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider mb-1 opacity-70">
                        <span>{isInterviewer ? 'Staff Engineer Interviewer' : 'You'}</span>
                        {isInterviewer && (
                          <button
                            type="button"
                            onClick={() => speakText(msg.content, true)}
                            title="Replay question audio"
                            aria-label="Replay question audio"
                            className="p-0.5 rounded hover:bg-[#30363d] text-[#8b949e] hover:text-[#79c0ff] transition-colors"
                          >
                            <Volume2 size={11} />
                          </button>
                        )}
                      </div>
                      {msg.content}
                    </div>
                  </div>
                );
              })}
              {isSending && (
                <div className="flex justify-start">
                  <div className="px-4 py-2.5 rounded-2xl bg-[#161b22] border border-[#30363d] text-xs text-[#8b949e] flex items-center gap-2">
                    <Loader2 size={13} className="animate-spin text-[#58a6ff]" />
                    Interviewer is thinking...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            {!activeInterview.scorecard && (
              Number(activeInterview.turn_count || 0) >= Number(activeInterview.max_turns || 6) ||
              activeInterview.status === 'ready_for_scorecard' ? (
                <div className="p-4 bg-[#161b22] border-t border-[#30363d] flex items-center justify-between flex-wrap gap-3">
                  <div className="text-xs text-[#e6edf3]">
                    <span className="font-bold text-[#ffa116]">All {activeInterview.max_turns} questions completed!</span>{' '}
                    Generate your hiring scorecard now to review strengths &amp; drills.
                  </div>
                  <button
                    type="button"
                    onClick={handleFinishAndScore}
                    disabled={isScoring}
                    className="px-4 py-2 rounded-xl bg-[#ffa116] hover:bg-[#ffb84d] disabled:opacity-50 text-[#0d1117] text-xs font-bold flex items-center gap-1.5"
                  >
                    {isScoring ? <Loader2 size={13} className="animate-spin" /> : <Award size={13} />}
                    {isScoring ? 'Generating Scorecard...' : 'Finish & Generate Scorecard'}
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-[#161b22] border-t border-[#30363d] space-y-2.5">
                  {attachCodeOpen && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#79c0ff]">
                        <span className="font-mono">
                          Optional Code/SQL Snippet ({selectedProblem?.title || selectedSqlQuestion?.title || 'Custom'})
                        </span>
                        <button
                          type="button"
                          onClick={() => setAttachCodeOpen(false)}
                          className="text-[#8b949e] hover:text-white"
                        >
                          Hide
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={codeSnippet}
                        onChange={(e) => setCodeSnippet(e.target.value)}
                        placeholder="Paste or load your Python/SQL solution here to discuss complexity & edge cases..."
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg p-2.5 text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                      />
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          handleSendAnswer();
                        }
                      }}
                      placeholder="Type your response (or use the mic). Press Ctrl+Enter to send..."
                      className="flex-1 bg-[#0d1117] border border-[#30363d] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6e7681] focus:outline-none focus:border-[#58a6ff] resize-none"
                    />

                    <button
                      type="button"
                      onClick={handleAttachSandboxCode}
                      className="p-2.5 rounded-xl bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#79c0ff]"
                      title="Attach your current CodePulse Python or SQL draft"
                    >
                      <Code2 size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        isListening
                          ? 'bg-red-600 border-red-500 text-white animate-pulse'
                          : 'bg-[#21262d] hover:bg-[#30363d] border-[#30363d] text-[#c9d1d9]'
                      }`}
                      title={isListening ? 'Stop voice dictation' : 'Answer by voice (Web Speech API)'}
                    >
                      {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                    </button>

                    <button
                      type="button"
                      onClick={handleSendAnswer}
                      disabled={isSending || !answerText.trim()}
                      className="px-4 py-2.5 rounded-xl bg-[#238636] hover:bg-[#2ea043] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Send size={14} />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </div>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}

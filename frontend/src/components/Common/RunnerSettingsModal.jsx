import { useId, useState } from 'react';
import { X, KeyRound, CheckCircle2, AlertTriangle, Loader2, ExternalLink, ShieldCheck, Server } from 'lucide-react';
import Modal from './Modal';
import { testJudge0Key } from '../../api/client';
import { extractApiError } from '../../utils/errorMessage';
import { isJudge0Configured, loadJudge0Config, saveJudge0Config } from '../../utils/judge0Config';

export default function RunnerSettingsModal({ isOpen, onClose, initialConfig, onSaved }) {
  const [cfg, setCfg] = useState(() => initialConfig || loadJudge0Config());
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusOk, setStatusOk] = useState(false);
  const baseUrlInputId = useId();
  const apiKeyInputId = useId();

  if (!isOpen) return null;

  const canTest =
    cfg.provider === 'godbolt' ||
    (cfg.provider === 'custom'
      ? Boolean(cfg.baseUrl?.trim())
      : Boolean(cfg.apiKey && cfg.apiKey.trim().length >= 10));

  const handleTest = async () => {
    if (!canTest) return;
    setTesting(true);
    setStatusMsg('');
    try {
      const res = await testJudge0Key(cfg.provider || 'godbolt', cfg.baseUrl.trim(), cfg.apiKey.trim());
      setStatusOk(true);
      setStatusMsg(
        `Connected! Java: ${res.data?.language_ids?.java ?? 'java2102'}, C++: ${res.data?.language_ids?.cpp ?? 'g142'}`
      );
    } catch (err) {
      setStatusOk(false);
      setStatusMsg(extractApiError(err, 'Could not connect to compiler server.'));
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e) => {
    e.preventDefault();
    const cleaned = {
      provider: cfg.provider || 'godbolt',
      baseUrl: (cfg.baseUrl || '').trim(),
      apiKey: (cfg.apiKey || '').trim(),
      remember: Boolean(cfg.remember),
    };
    saveJudge0Config(cleaned);
    if (typeof onSaved === 'function') onSaved(cleaned);
    onClose();
  };

  const handleClear = () => {
    const cleared = { provider: 'godbolt', baseUrl: '', apiKey: '', remember: false };
    setCfg(cleared);
    saveJudge0Config(cleared);
    setStatusMsg('');
    setStatusOk(false);
    if (typeof onSaved === 'function') onSaved(cleared);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} labelledBy="runner-modal-title">
      <div className="w-full max-w-md rounded-xl border border-[#30363d] bg-[#161b22] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server size={16} className="text-[#ffa116]" />
            <h2 id="runner-modal-title" className="text-sm font-bold text-white">
              Java & C++ Cloud Runner
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close runner settings"
            className="p-1 rounded text-[#8b949e] hover:text-white hover:bg-[#21262d]"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-3.5 text-xs">
          <p className="text-[#8b949e] leading-relaxed">
            <strong className="text-[#c9d1d9]">Python, JavaScript & TypeScript</strong> run natively in your browser with zero keys.
            <strong className="text-[#c9d1d9]"> Java 17</strong> and <strong className="text-[#c9d1d9]">C++17</strong> run for free via Compiler Explorer by default — no subscription required!
          </p>

          <div>
            <span className="block text-[11px] font-semibold text-[#c9d1d9] mb-1">Runner Provider</span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setCfg((prev) => ({ ...prev, provider: 'godbolt' }))}
                className={`py-2 px-2 rounded-lg border font-semibold transition-colors text-[11px] ${
                  (cfg.provider || 'godbolt') === 'godbolt'
                    ? 'bg-[#238636]/20 text-[#3fb950] border-[#238636]'
                    : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
                }`}
              >
                Free Cloud
              </button>
              <button
                type="button"
                onClick={() => setCfg((prev) => ({ ...prev, provider: 'custom' }))}
                className={`py-2 px-2 rounded-lg border font-semibold transition-colors text-[11px] ${
                  cfg.provider === 'custom'
                    ? 'bg-[#21262d] text-white border-[#58a6ff]'
                    : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
                }`}
              >
                Custom Judge0
              </button>
              <button
                type="button"
                onClick={() => setCfg((prev) => ({ ...prev, provider: 'rapidapi' }))}
                className={`py-2 px-2 rounded-lg border font-semibold transition-colors text-[11px] ${
                  cfg.provider === 'rapidapi'
                    ? 'bg-[#21262d] text-white border-[#58a6ff]'
                    : 'bg-[#0d1117] text-[#8b949e] border-[#30363d] hover:text-white'
                }`}
              >
                RapidAPI Key
              </button>
            </div>
          </div>

          {(cfg.provider || 'godbolt') === 'godbolt' ? (
            <div className="p-2.5 rounded-lg bg-[#238636]/10 border border-[#238636]/30 text-[11px] text-[#3fb950]">
              Active: Free Compiler Explorer (`godbolt.org`) — compiles & grades Java and C++17 with zero API key or paid plan.
            </div>
          ) : cfg.provider === 'custom' ? (
            <div>
              <label htmlFor={baseUrlInputId} className="block text-[11px] font-semibold text-[#c9d1d9] mb-1">
                Judge0 Base URL (HTTPS)
              </label>
              <input
                id={baseUrlInputId}
                type="url"
                value={cfg.baseUrl}
                onChange={(e) => setCfg((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder="https://judge0.yourdomain.com"
                className="w-full px-3 py-2 rounded-lg bg-[#0d1117] border border-[#30363d] text-[#e6edf3] font-mono focus:outline-none focus:border-[#58a6ff]"
              />
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-[11px] text-[#8b949e]">
              Optional RapidAPI key from{' '}
              <a
                href="https://rapidapi.com/judge0-official/api/judge0-ce"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#58a6ff] underline inline-flex items-center gap-0.5"
              >
                Judge0 CE on RapidAPI <ExternalLink size={10} />
              </a>
              .
            </div>
          )}

          {(cfg.provider === 'custom' || cfg.provider === 'rapidapi') && (
            <div>
              <label htmlFor={apiKeyInputId} className="block text-[11px] font-semibold text-[#c9d1d9] mb-1">
                {cfg.provider === 'custom' ? 'Optional Auth Token (X-Auth-Token)' : 'RapidAPI Key'}
              </label>
              <div className="relative">
                <KeyRound size={13} className="absolute left-3 top-2.5 text-[#8b949e]" />
                <input
                  id={apiKeyInputId}
                  type="password"
                  value={cfg.apiKey}
                  onChange={(e) => setCfg((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={cfg.provider === 'custom' ? 'Leave empty if no auth token required' : 'Paste RapidAPI key...'}
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0d1117] border border-[#30363d] text-[#e6edf3] font-mono focus:outline-none focus:border-[#58a6ff]"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-[11px] text-[#8b949e] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.remember)}
              onChange={(e) => setCfg((prev) => ({ ...prev, remember: e.target.checked }))}
              className="rounded border-[#30363d] bg-[#0d1117]"
            />
            <span>Remember key in this browser (localStorage)</span>
          </label>

          <p className="flex items-center gap-1.5 text-[11px] text-[#3fb950]">
            <ShieldCheck size={13} />
            Your key stays in your browser and is never saved to our database.
          </p>

          {statusMsg && (
            <div
              className={`p-2.5 rounded-lg border flex items-start gap-2 text-[11px] ${
                statusOk
                  ? 'bg-[#238636]/15 border-[#238636]/40 text-[#3fb950]'
                  : 'bg-[#da3633]/15 border-[#da3633]/40 text-[#f85149]'
              }`}
            >
              {statusOk ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <AlertTriangle size={14} className="shrink-0 mt-0.5" />}
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#30363d]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || !canTest}
                className="gh-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                {testing && <Loader2 size={12} className="animate-spin" />}
                Test Connection
              </button>
              {isJudge0Configured(cfg) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-[#f85149] hover:bg-[#da3633]/10"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="gh-btn-primary px-4 py-1.5 rounded-lg text-xs font-bold">
                Save Runner
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import {
  User,
  Lock,
  Mail,
  X,
  Cloud,
  Download,
  Upload,
  LogOut,
  CheckCircle2,
  KeyRound,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
  Copy,
} from 'lucide-react';
import Modal from '../Common/Modal';
import useAppStore from '../../stores/appStore';
import {
  exportAccountBackup,
  importAccountBackup,
  changeAccountPassword,
  generateRecoveryKey,
  resetPasswordWithRecovery,
  setAuthToken,
} from '../../api/client';
import { extractApiError } from '../../utils/errorMessage';

export default function AuthModal() {
  const isAuthModalOpen = useAppStore((s) => s.isAuthModalOpen);
  const authModalTab = useAppStore((s) => s.authModalTab);
  const setAuthModalTab = useAppStore((s) => s.setAuthModalTab);
  const closeAuthModal = useAppStore((s) => s.closeAuthModal);
  const user = useAppStore((s) => s.user);
  const loginUser = useAppStore((s) => s.loginUser);
  const registerUser = useAppStore((s) => s.registerUser);
  const logoutUser = useAppStore((s) => s.logoutUser);
  const fetchMe = useAppStore((s) => s.fetchMe);
  const restoreWorkspaceAfterBackup = useAppStore((s) => s.restoreWorkspaceAfterBackup);
  const notify = useAppStore((s) => s.notify);

  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Account & recovery state
  const [showForgotPw, setShowForgotPw] = useState(false);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [generatedKey, setGeneratedKey] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await loginUser(identifier.trim(), password);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Login failed. Please check your credentials.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await registerUser({
        username: username.trim(),
        email: email.trim(),
        password,
        displayName: displayName.trim(),
      });
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Could not create account.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupBusy(true);
    try {
      const res = await exportAccountBackup();
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `codepulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Full account backup downloaded (.json).', 'success', 2600);
    } catch (err) {
      notify(extractApiError(err, 'Export failed.'), 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupBusy(true);
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const res = await importAccountBackup(parsed);
      await restoreWorkspaceAfterBackup();
      const c = res.data?.counts || {};
      notify(
        `Restored ${c.progress || 0} statuses, ${c.notes || 0} notes, ${c.solutions || 0} saved solutions.`,
        'success',
        3600
      );
    } catch (err) {
      notify(extractApiError(err, 'Invalid backup file.'), 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await changeAccountPassword({ current_password: currentPw, new_password: newPw });
      if (res.data?.token) setAuthToken(res.data.token);
      setCurrentPw('');
      setNewPw('');
      setShowChangePw(false);
      notify('Password updated successfully.', 'success', 2600);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Could not update password.'));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecoveryKey = async () => {
    setBusy(true);
    try {
      const res = await generateRecoveryKey();
      setGeneratedKey(res.data?.recovery_key || '');
      await fetchMe();
      notify('One-time recovery key generated. Save it safely!', 'info', 3500);
    } catch (err) {
      notify(extractApiError(err, 'Could not generate recovery key.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await resetPasswordWithRecovery({
        identifier: identifier.trim(),
        recovery_key: recoveryKeyInput.trim(),
        new_password: resetNewPw,
      });
      setShowForgotPw(false);
      setRecoveryKeyInput('');
      setResetNewPw('');
      notify('Password reset! Sign in with your new password.', 'success', 3200);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Could not reset password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isAuthModalOpen} onClose={closeAuthModal} labelledBy="auth-modal-title">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-slide-up">
        <div className="px-5 py-4 bg-[#0d1117] border-b border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-[#1f6feb]/20 border border-[#58a6ff]/40 text-[#79c0ff]">
              {user ? <Cloud size={16} /> : <User size={16} />}
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-sm font-bold text-[#f0f6fc]">
                {user ? 'Account & Cloud Backup' : 'Sign In & Sync Progress'}
              </h2>
              <p className="text-[11px] text-[#8b949e]">
                {user ? 'Your drafts, vault solutions & notes sync automatically' : 'Keep your code, notes & spaced reviews safe anywhere'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close account modal"
            className="p-1.5 rounded-lg text-[#8b949e] hover:text-white hover:bg-[#21262d]"
          >
            <X size={16} />
          </button>
        </div>

        {!user ? (
          <div className="p-5 space-y-4">
            {/* Switch Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0d1117] border border-[#30363d]">
              <button
                type="button"
                onClick={() => { setAuthModalTab('login'); setErrorMsg(''); }}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  authModalTab !== 'register'
                    ? 'bg-[#21262d] text-white shadow-xs'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthModalTab('register'); setErrorMsg(''); }}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  authModalTab === 'register'
                    ? 'bg-[#238636] text-white shadow-xs'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                Create Account
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
                {errorMsg}
              </div>
            )}

            {authModalTab !== 'register' ? (
              showForgotPw ? (
                <form onSubmit={handleRecoverPassword} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#f0f6fc]">Reset Password via Recovery Key</span>
                    <button
                      type="button"
                      onClick={() => { setShowForgotPw(false); setErrorMsg(''); }}
                      className="text-[11px] text-[#58a6ff] hover:underline"
                    >
                      Back to Sign In
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Username or Email"
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                  <input
                    type="text"
                    required
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="Recovery Key (CP-XXXX-XXXX-XXXX)"
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-[#1f6feb] hover:bg-[#388bfd] disabled:opacity-60 text-white text-xs font-bold"
                  >
                    {busy ? 'Resetting...' : 'Reset Password'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-medium text-[#8b949e] block mb-1">
                      Username or Email
                    </label>
                    <div className="relative">
                      <User size={13} className="absolute left-3 top-2.5 text-[#6e7681]" />
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="you@example.com or handle"
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-medium text-[#8b949e]">Password</label>
                      <button
                        type="button"
                        onClick={() => { setShowForgotPw(true); setErrorMsg(''); }}
                        className="text-[10px] text-[#58a6ff] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock size={13} className="absolute left-3 top-2.5 text-[#6e7681]" />
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg pl-8 pr-9 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2.5 top-2 text-[#6e7681] hover:text-[#c9d1d9]"
                      >
                        {showPw ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-[#238636] hover:bg-[#2ea043] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    {busy && <Loader2 size={13} className="animate-spin" />}
                    Sign In & Sync Guest Progress
                  </button>
                </form>
              )
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-[#8b949e] block mb-1">Username</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="alex_dev"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[#8b949e] block mb-1">Display Name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex (optional)"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#8b949e] block mb-1">Email</label>
                  <div className="relative">
                    <Mail size={13} className="absolute left-3 top-2.5 text-[#6e7681]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[#8b949e] block mb-1">
                    Password (min 6 chars)
                  </label>
                  <div className="relative">
                    <Lock size={13} className="absolute left-3 top-2.5 text-[#6e7681]" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Choose a strong password"
                      className="w-full bg-[#0d1117] border border-[#30363d] rounded-lg pl-8 pr-9 py-2 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-2.5 top-2 text-[#6e7681] hover:text-[#c9d1d9]"
                    >
                      {showPw ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-lg bg-[#238636] hover:bg-[#2ea043] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {busy && <Loader2 size={13} className="animate-spin" />}
                  Create Account & Save Work
                </button>
              </form>
            )}

            <p className="text-[11px] text-[#8b949e] text-center leading-relaxed pt-1 border-t border-[#21262d]">
              Any drafts, notes, and problem statuses saved in guest mode merge automatically into your account.
            </p>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {/* Profile Summary */}
            <div className="p-3.5 rounded-xl bg-[#0d1117] border border-[#30363d] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#f0f6fc] truncate">{user.display_name || user.username}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#238636]/20 border border-[#238636]/40 text-[10px] text-[#3fb950] font-semibold">
                    <CheckCircle2 size={10} /> Synced
                  </span>
                </div>
                <p className="text-xs text-[#8b949e] font-mono truncate">@{user.username} • {user.email}</p>
              </div>
            </div>

            {/* Data Portability: Export / Restore JSON */}
            <div className="rounded-xl border border-[#30363d] bg-[#0d1117]/70 p-3.5 space-y-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8b949e] block">
                Portable Data Backup
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={backupBusy}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-semibold text-[#e6edf3] transition-colors"
                >
                  <Download size={13} className="text-[#58a6ff]" />
                  Export JSON
                </button>
                <label className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-xs font-semibold text-[#e6edf3] cursor-pointer transition-colors">
                  <Upload size={13} className="text-[#3fb950]" />
                  Import JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreBackup}
                    className="hidden"
                  />
                </label>
              </div>
              <p className="text-[10px] text-[#6e7681]">
                Includes all Python/SQL progress, saved Vault solutions, Aha notes, drafts & SRS queue.
              </p>
            </div>

            {/* Password Section */}
            <div className="rounded-xl border border-[#30363d] bg-[#0d1117]/70 p-3.5 space-y-2">
              <button
                type="button"
                onClick={() => { setShowChangePw((v) => !v); setErrorMsg(''); }}
                className="w-full flex items-center justify-between text-xs font-semibold text-[#c9d1d9]"
              >
                <span className="flex items-center gap-1.5">
                  <KeyRound size={13} className="text-[#ffa116]" /> Change Password
                </span>
                <span className="text-[10px] text-[#58a6ff]">{showChangePw ? 'Hide' : 'Update'}</span>
              </button>

              {showChangePw && (
                <form onSubmit={handlePasswordUpdate} className="space-y-2 pt-2 border-t border-[#21262d]">
                  {errorMsg && <p className="text-[11px] text-red-400">{errorMsg}</p>}
                  <input
                    type="password"
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="Current password"
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-1.5 rounded-lg bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold"
                  >
                    {busy ? 'Updating...' : 'Save New Password'}
                  </button>
                </form>
              )}
            </div>

            {/* One-Time Recovery Key Section */}
            <div className="rounded-xl border border-[#30363d] bg-[#0d1117]/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#c9d1d9]">
                  <ShieldCheck size={13} className="text-[#3fb950]" />
                  Account Recovery Key
                </span>
                <button
                  type="button"
                  onClick={handleGenerateRecoveryKey}
                  disabled={busy}
                  className="text-[11px] text-[#58a6ff] hover:underline font-medium"
                >
                  {user.has_recovery_key ? 'Rotate Key' : 'Generate Key'}
                </button>
              </div>
              {generatedKey ? (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#161b22] border border-[#238636]/50">
                  <code className="text-xs font-mono text-[#3fb950] font-bold">{generatedKey}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedKey);
                      notify('Recovery key copied!', 'info', 1800);
                    }}
                    className="p-1 text-[#8b949e] hover:text-white"
                    title="Copy recovery key"
                  >
                    <Copy size={12} />
                  </button>
                </div>
              ) : (
                <p className="text-[10px] text-[#6e7681]">
                  {user.has_recovery_key
                    ? 'A recovery key is active on your account for self-service password reset.'
                    : 'Generate a backup key so you can reset your password even without email.'}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={logoutUser}
              className="w-full py-2 rounded-lg bg-[#21262d] hover:bg-red-950/50 border border-[#30363d] hover:border-red-800/60 text-xs font-semibold text-red-300 flex items-center justify-center gap-1.5 transition-colors"
            >
              <LogOut size={13} />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

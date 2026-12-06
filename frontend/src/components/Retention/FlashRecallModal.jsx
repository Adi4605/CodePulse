import { useState, useEffect, useRef } from 'react';
import { X, Brain, CheckCircle, Eye, Sparkles, StickyNote } from 'lucide-react';
import useAppStore from '../../stores/appStore';
import PatternAnchorCard from './PatternAnchorCard';
import { fireConfettiBurst, fireStarBurst } from '../../utils/confetti';
import { getProblemRefLabel } from '../../utils/problemHelpers';
import Modal from '../Common/Modal';

export default function FlashRecallModal() {
  const isRecallModalOpen = useAppStore((s) => s.isRecallModalOpen);
  const recallModalItem = useAppStore((s) => s.recallModalItem);
  const closeRecallModal = useAppStore((s) => s.closeRecallModal);
  const submitRecallReview = useAppStore((s) => s.submitRecallReview);
  const activeAnchor = useAppStore((s) => s.activeAnchor);
  const fetchPatternAnchor = useAppStore((s) => s.fetchPatternAnchor);
  const userNotesById = useAppStore((s) => s.userNotesById);
  const fetchUserNote = useAppStore((s) => s.fetchUserNote);
  const [revealed, setRevealed] = useState(false);
  const [userThoughts, setUserThoughts] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [selectedRating, setSelectedRating] = useState(null);
  const closeTimerRef = useRef(null);

  const recallItemId = recallModalItem?.problem_id || recallModalItem?.id;
  const savedNote = recallItemId ? userNotesById[recallItemId]?.content : '';

  useEffect(() => {
    if (isRecallModalOpen && recallModalItem?.pattern) {
      fetchPatternAnchor(recallModalItem.pattern);
    }
    if (isRecallModalOpen && recallItemId) {
      fetchUserNote(recallItemId);
    }
  }, [isRecallModalOpen, recallModalItem?.pattern, recallItemId, fetchPatternAnchor, fetchUserNote]);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  if (!isRecallModalOpen || !recallModalItem) return null;

  const isSql =
    recallModalItem.type === 'sql' ||
    recallModalItem.id?.startsWith?.('sql_') ||
    recallModalItem.problem_id?.startsWith?.('sql_');

  const handleRate = async (score) => {
    if (isSubmitting || submitted) return;
    setIsSubmitting(true);
    setSelectedRating(score);
    try {
      const ok = await submitRecallReview(
        recallModalItem.problem_id || recallModalItem.id,
        score,
        isSql ? 'sql' : 'python',
        {
          title: recallModalItem.title,
          pattern: recallModalItem.pattern,
          difficulty: recallModalItem.difficulty,
          lc_number: recallModalItem.lc_number,
        }
      );
      if (!ok) {
        setSelectedRating(null);
        return;
      }
      if (score === 'instant') {
        fireConfettiBurst();
      } else if (score === 'hesitant') {
        fireStarBurst();
      }
      setSubmitted(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        closeRecallModal();
      }, 1200);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isRecallModalOpen} onClose={closeRecallModal} labelledBy="flash-recall-title">
      <div className="bg-gray-900 border border-indigo-500/30 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gray-950 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
              <Brain size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-900/60 text-indigo-300 font-semibold uppercase">
                  Spaced Retrieval Test
                </span>
                <span className="text-xs text-gray-400">
                  {getProblemRefLabel(recallModalItem)}
                </span>
              </div>
              <h2 id="flash-recall-title" className="text-lg font-bold text-white mt-0.5">{recallModalItem.title}</h2>
            </div>
          </div>
          <button
            onClick={closeRecallModal}
            className="p-1.5 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-gray-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Active Retrieval Challenge Prompt */}
          <div className="bg-gradient-to-r from-indigo-950/80 to-purple-950/60 border border-indigo-800/60 rounded-xl p-4">
            <h3 className="text-sm font-bold text-indigo-200 flex items-center gap-2 mb-2">
              <Sparkles size={16} className="text-yellow-400" />
              Active Retrieval Challenge (Blank Canvas)
            </h3>
            <p className="text-xs text-gray-300 leading-relaxed">
              Resist looking at the solution! Retrieval from memory strengthens neural pathways 4x faster than rereading code. Answer these in your head:
            </p>
            <ol className="mt-3 space-y-1.5 text-xs text-indigo-100 list-decimal list-inside font-medium">
              <li>What is the core <strong className="text-blue-300">Trigger Cue</strong> for this problem?</li>
              <li>What <strong className="text-emerald-300">Invariant Rule</strong> governs the loop/join?</li>
              <li>What is the deadly <strong className="text-amber-300">Edge Trap</strong>?</li>
            </ol>
          </div>

          {/* Quick Scratchpad */}
          {!revealed && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-400">
                Optional: Jot down your thought or code signature before peeking:
              </label>
              <textarea
                value={userThoughts}
                onChange={(e) => setUserThoughts(e.target.value)}
                placeholder="e.g. Left/right pointers, check complement in hashmap before inserting..."
                rows={3}
                className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-indigo-500 font-mono resize-none"
              />
              <button
                onClick={() => setRevealed(true)}
                className="w-full mt-2 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition-all"
              >
                <Eye size={16} />
                Reveal Pattern Invariant & Compare
              </button>
            </div>
          )}

          {/* Revealed Section */}
          {revealed && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle size={14} /> Pattern Invariant Revealed
                </span>
                <span className="text-xs text-gray-400">Rate your recall below</span>
              </div>

              {/* Anchor Card Display */}
              <PatternAnchorCard anchor={activeAnchor} />

              {savedNote && (
                <div className="bg-[#0d1117] border border-[#d2a8ff]/40 rounded-xl p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#d2a8ff] flex items-center gap-1.5">
                    <StickyNote size={12} /> Your Personal Aha Note
                  </span>
                  <p className="text-xs text-[#e6edf3] whitespace-pre-wrap leading-relaxed">{savedNote}</p>
                </div>
              )}

              {/* Self-Rating Assessment */}
              <div className="bg-gray-950 border border-gray-800 rounded-xl p-4">
                <h4 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-3 text-center">
                  How effortlessly did you recall this?
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  {/* Blank */}
                  <button
                    onClick={() => handleRate('blank')}
                    disabled={submitted || isSubmitting}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedRating === 'blank'
                        ? 'bg-red-950 border-red-500 text-red-200 ring-2 ring-red-500'
                        : 'bg-red-950/30 border-red-900/60 hover:bg-red-950/60 text-red-300'
                    }`}
                  >
                    <div className="text-lg mb-1">🔴</div>
                    <div className="text-xs font-bold">Blank / Forgot</div>
                    <div className="text-[10px] text-red-400/80 mt-1">Review again tomorrow (Day 1)</div>
                  </button>

                  {/* Hesitant */}
                  <button
                    onClick={() => handleRate('hesitant')}
                    disabled={submitted || isSubmitting}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedRating === 'hesitant'
                        ? 'bg-amber-950 border-amber-500 text-amber-200 ring-2 ring-amber-500'
                        : 'bg-amber-950/30 border-amber-900/60 hover:bg-amber-950/60 text-amber-300'
                    }`}
                  >
                    <div className="text-lg mb-1">🟡</div>
                    <div className="text-xs font-bold">Hesitant / Needed Hint</div>
                    <div className="text-[10px] text-amber-400/80 mt-1">Schedule review in 3 days</div>
                  </button>

                  {/* Instant */}
                  <button
                    onClick={() => handleRate('instant')}
                    disabled={submitted || isSubmitting}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      selectedRating === 'instant'
                        ? 'bg-emerald-950 border-emerald-500 text-emerald-200 ring-2 ring-emerald-500'
                        : 'bg-emerald-950/30 border-emerald-900/60 hover:bg-emerald-950/60 text-emerald-300'
                    }`}
                  >
                    <div className="text-lg mb-1">🟢</div>
                    <div className="text-xs font-bold">Instant & Crisp</div>
                    <div className="text-[10px] text-emerald-400/80 mt-1">Advance interval (+7 to +30d)</div>
                  </button>
                </div>

                {submitted && (
                  <div className="mt-3 p-2 bg-emerald-950/80 border border-emerald-700/60 rounded-lg text-center text-xs text-emerald-300 font-semibold animate-pulse">
                    ✓ Retention schedule updated! Next review calculated via SM-2 interval.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

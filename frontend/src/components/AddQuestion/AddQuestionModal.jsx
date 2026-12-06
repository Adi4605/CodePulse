import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import useAppStore from '../../stores/appStore';
import Modal from '../Common/Modal';
import {
  addProblem,
  searchPlatformQuestions,
  fetchPlatformQuestion,
} from '../../api/client';
import {
  X, Sparkles, CheckCircle2, ChevronDown, ChevronUp,
  FileCode, AlertCircle, Loader2, AlertTriangle,
  BookOpen, Check, Search, Zap, ExternalLink, Globe
} from 'lucide-react';

import { TOPIC_NAMES, TOPIC_LIST as TOPICS } from '../../utils/topics';
import { PLATFORMS, getPlatformMeta } from '../../utils/platforms';

function guessDayAndPattern(text) {
  const lower = text.toLowerCase();
  if (lower.includes('window') || lower.includes('substring') || lower.includes('prefix sum')) {
    return { day_id: 'day3', pattern: 'Sliding Window' };
  }
  if (lower.includes('two sum') || lower.includes('anagram') || lower.includes('hash') || lower.includes('frequency') || lower.includes('profit')) {
    return { day_id: 'day1', pattern: 'Hash Map' };
  }
  if (lower.includes('pointer') || lower.includes('palindrome') || lower.includes('water') || lower.includes('3sum')) {
    return { day_id: 'day2', pattern: 'Two Pointers' };
  }
  if (lower.includes('interval') || lower.includes('meeting') || lower.includes('overlap')) {
    return { day_id: 'day4', pattern: 'Sorting & Intervals' };
  }
  if (lower.includes('binary search') || lower.includes('rotated') || lower.includes('koko') || lower.includes('capacity')) {
    return { day_id: 'day5', pattern: 'Binary Search' };
  }
  if (lower.includes('stack') || lower.includes('parenthes') || lower.includes('temperature') || lower.includes('decode')) {
    return { day_id: 'day6', pattern: 'Stack' };
  }
  if (lower.includes('linked list') || lower.includes('cycle') || lower.includes('lru') || lower.includes('node')) {
    return { day_id: 'day7', pattern: 'Linked List' };
  }
  if (lower.includes('heap') || lower.includes('kth') || lower.includes('median') || lower.includes('priority')) {
    return { day_id: 'day8', pattern: 'Heap' };
  }
  if (lower.includes('tree') || lower.includes('bst') || lower.includes('depth') || lower.includes('ancestor')) {
    return { day_id: 'day9', pattern: 'Tree' };
  }
  if (lower.includes('island') || lower.includes('orange') || lower.includes('grid') || lower.includes('matrix')) {
    return { day_id: 'day10', pattern: 'Graphs on Grids' };
  }
  if (lower.includes('course') || lower.includes('network') || lower.includes('ladder') || lower.includes('topo')) {
    return { day_id: 'day11', pattern: 'Graph' };
  }
  if (lower.includes('jump') || lower.includes('gas') || lower.includes('subset') || lower.includes('combination')) {
    return { day_id: 'day12', pattern: 'Greedy' };
  }
  if (lower.includes('coin') || lower.includes('rob') || lower.includes('increasing') || lower.includes('dp')) {
    return { day_id: 'day13', pattern: 'Dynamic Programming' };
  }
  return { day_id: 'day1', pattern: 'Hash Map' };
}

function parsePastedQuestion(raw, selectedPlatform = 'leetcode') {
  let lc_number = 0;
  let title = '';
  let difficulty = 'Medium';
  let function_name = 'solution';
  let solution_code = '';
  const test_cases = [];

  const titleMatch = raw.match(/(?:^|\n)\s*(?:#?\s*(\d+))[.:\-\s]+([A-Za-z0-9\s\-',()]+)/m);
  if (titleMatch) {
    lc_number = parseInt(titleMatch[1], 10) || 0;
    title = titleMatch[2].split('\n')[0].trim();
  }

  if (/\bEasy\b/i.test(raw)) difficulty = 'Easy';
  else if (/\bHard\b/i.test(raw)) difficulty = 'Hard';

  const defMatch = raw.match(/def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)(?:\s*->\s*[^:]+)?\s*:/);
  if (defMatch) {
    function_name = defMatch[1];
  }

  const codeStartIndex = raw.search(/(?:class\s+Solution|def\s+[a-zA-Z_]\w*\s*\()/);
  if (codeStartIndex !== -1) {
    const rawCode = raw.slice(codeStartIndex);
    const lines = rawCode.split('\n');
    const cleanedLines = [];

    const hasClassWrapper = /(?:^|\n)\s*class\s+Solution\b/.test(rawCode);
    for (const line of lines) {
      if (line.startsWith('Example ') || line.startsWith('Constraints:')) break;
      let l = line.replace(/\bdef\s+([a-zA-Z_]\w*)\s*\(\s*self\s*,?\s*/g, 'def $1(');
      l = l.replace(/:\s*(?:List\[[^\]]+\]|int|str|float|bool|Optional\[[^\]]+\])\b/g, '');
      l = l.replace(/\s*->\s*[^:]+:/g, ':');
      if (hasClassWrapper && l.startsWith('    ')) l = l.slice(4);
      if (l.trim() === 'class Solution:' || l.trim() === 'class Solution(object):') continue;
      cleanedLines.push(l);
    }
    solution_code = cleanedLines.join('\n').trim();
  }

  if (!solution_code && function_name) {
    solution_code = `def ${function_name}(nums):\n    # Write your solution here\n    pass\n`;
  }

  const exampleRegex = /Input:\s*([^\n]+)\s*\n\s*Output:\s*([^\n]+)/gi;
  let match;
  let caseIdx = 1;
  while ((match = exampleRegex.exec(raw)) !== null) {
    const inputLine = match[1].trim();
    const outputLine = match[2].trim();
    const inputObj = {};
    inputLine.split(/,(?=\s*[a-zA-Z_]\w*\s*=)/).forEach(part => {
      const eqIdx = part.indexOf('=');
      if (eqIdx !== -1) {
        const paramName = part.slice(0, eqIdx).trim();
        const paramValStr = part.slice(eqIdx + 1).trim();
        try {
          inputObj[paramName] = JSON.parse(
            paramValStr.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null')
          );
        } catch {
          inputObj[paramName] = paramValStr;
        }
      }
    });
    let expectedVal = outputLine;
    try {
      expectedVal = JSON.parse(
        outputLine.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null')
      );
    } catch {
      expectedVal = outputLine;
    }
    test_cases.push({
      label: `Example ${caseIdx++}`,
      input: Object.keys(inputObj).length > 0 ? inputObj : { input: inputLine },
      expected: expectedVal
    });
  }

  if (!title) {
    title = raw.split('\n')[0].replace(/^\d+[.:-]?\s*/, '').trim() || 'Custom Coding Problem';
  }

  const { day_id, pattern } = guessDayAndPattern(`${raw} ${title}`);
  const plat = selectedPlatform === 'all' ? 'leetcode' : selectedPlatform;

  return {
    platform: plat,
    platform_ref: lc_number ? String(lc_number) : title.toLowerCase().replace(/\s+/g, '-').slice(0, 24),
    external_url: getPlatformMeta(plat).homeUrl,
    lc_number,
    title,
    difficulty,
    pattern,
    day_id,
    tier: 'custom',
    function_name: function_name || 'solution',
    explanation_30sec: `Apply the ${pattern} pattern to solve in optimal time.`,
    brute_force_note: 'Naive exhaustive search takes exponential or polynomial time.',
    optimal_approach: `Leverage ${pattern} for single-pass processing.`,
    time_complexity: 'O(n)',
    space_complexity: 'O(1)',
    solution_code,
    test_cases: test_cases.length > 0 ? test_cases : [{ label: 'Example 1', input: { nums: [1, 2, 3] }, expected: 6 }]
  };
}

const SAMPLE_LEETCODE_CLIP = `121. Best Time to Buy and Sell Stock
Easy

Example 1:
Input: prices = [7,1,5,3,6,4]
Output: 5

Example 2:
Input: prices = [7,6,4,3,1]
Output: 0

class Solution:
    def maxProfit(self, prices: List[int]) -> int:
        min_price = float('inf')
        max_profit = 0
        for price in prices:
            if price < min_price:
                min_price = price
            elif price - min_price > max_profit:
                max_profit = price - min_price
        return max_profit`;

const TOPIC_DECISION_GUIDE = [
  { day_id: 'day1', name: 'Arrays & Hashing', keywords: 'Two Sum, Anagram, Frequency map, Seen set', cue: 'O(1) lookups, duplicates, frequency counting.' },
  { day_id: 'day2', name: 'Two Pointers & Strings', keywords: 'Sorted array, Left/Right pointers, Palindrome, 3Sum', cue: 'Inward-moving or opposite-end pointers.' },
  { day_id: 'day3', name: 'Sliding Window & Prefix Sum', keywords: 'Substrings, Subarrays, At Most K, Prefix sum', cue: 'Contiguous ranges with expand/shrink window.' },
  { day_id: 'day4', name: 'Intervals & Sorting', keywords: 'Meeting rooms, Merge intervals, Scheduling', cue: 'Intervals [start, end] or custom sorting.' },
  { day_id: 'day5', name: 'Binary Search', keywords: 'Sorted input, Rotated array, Min/Max answer space', cue: 'Sorted or monotonic predicate search space.' },
  { day_id: 'day6', name: 'Stack & Monotonic Stack', keywords: 'Parentheses, Next Greater Element, Temperatures', cue: 'LIFO order or monotonic element tracking.' },
  { day_id: 'day7', name: 'Linked Lists', keywords: 'Node pointers, Fast & Slow cycle, Reversal, LRU', cue: 'Sequential nodes (.next / .prev).' },
  { day_id: 'day8', name: 'Heaps & Priority Queues', keywords: 'Top K, Merge K Lists, Running Median', cue: 'Repeated min/max retrieval in O(log n).' },
  { day_id: 'day9', name: 'Binary Trees & BST', keywords: 'Binary Tree, DFS, BFS Level Order, LCA, BST', cue: 'Hierarchical nodes or recursive subtrees.' },
  { day_id: 'day10', name: 'Graphs on Grids', keywords: 'Islands, Rotting Oranges, 2D Matrix traversal', cue: '4/8-directional matrix BFS/DFS.' },
  { day_id: 'day11', name: 'Graphs & Topological Sort', keywords: 'Course Schedule, DAG, Dijkstra, Connected Components', cue: 'Prerequisites, dependencies, shortest paths.' },
  { day_id: 'day12', name: 'Greedy & Backtracking', keywords: 'Jump Game, Subsets, Permutations, Combinatorics', cue: 'Local optimal choice or exhaustive recursion.' },
  { day_id: 'day13', name: 'Dynamic Programming', keywords: 'Knapsack, Coin Change, LIS, Overlapping subproblems', cue: 'Optimal substructure and state transitions.' }
];

const QUICK_PLATFORM_PICKS = {
  all: [
    { platform: 'leetcode', label: 'LC #1 Two Sum', query: '1' },
    { platform: 'hackerrank', label: 'HR Mini-Max Sum', query: 'mini-max-sum' },
    { platform: 'codeforces', label: 'CF 4A Watermelon', query: '4A' },
    { platform: 'leetcode', label: 'LC #200 Islands', query: '200' },
    { platform: 'codeforces', label: 'CF 158A Next Round', query: '158A' },
  ],
  leetcode: [
    { platform: 'leetcode', label: '#1 Two Sum', query: '1' },
    { platform: 'leetcode', label: '#42 Trapping Rain Water', query: '42' },
    { platform: 'leetcode', label: '#200 Number of Islands', query: '200' },
    { platform: 'leetcode', label: '#121 Buy & Sell Stock', query: '121' },
    { platform: 'leetcode', label: '#3 Longest Substring', query: '3' },
  ],
  hackerrank: [
    { platform: 'hackerrank', label: 'Mini-Max Sum', query: 'mini-max-sum' },
    { platform: 'hackerrank', label: 'Solve Me First', query: 'solve-me-first' },
    { platform: 'hackerrank', label: 'Compare the Triplets', query: 'compare-the-triplets' },
    { platform: 'hackerrank', label: '2D Array - DS', query: '2d-array' },
  ],
  codeforces: [
    { platform: 'codeforces', label: '4A Watermelon', query: '4A' },
    { platform: 'codeforces', label: '71A Way Too Long Words', query: '71A' },
    { platform: 'codeforces', label: '231A Team', query: '231A' },
    { platform: 'codeforces', label: '158A Next Round', query: '158A' },
    { platform: 'codeforces', label: '1352C K-th Not Divisible', query: '1352C' },
  ],
};

export default function AddQuestionModal() {
  const toggleAddModal = useAppStore((s) => s.toggleAddModal);
  const fetchDays = useAppStore((s) => s.fetchDays);
  const days = useAppStore((s) => s.days);
  const notify = useAppStore((s) => s.notify);
  const user = useAppStore((s) => s.user);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const selectProblem = useAppStore((s) => s.selectProblem);
  const setMode = useAppStore((s) => s.setMode);
  const searchSeqRef = useRef(0);
  const [importTab, setImportTab] = useState('search'); // 'search' | 'paste'
  const [selectedPlatform, setSelectedPlatform] = useState('all'); // 'all' | 'leetcode' | 'hackerrank' | 'codeforces'

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const [fetchingKey, setFetchingKey] = useState(null);
  const [fetchError, setFetchError] = useState(null);

  const [pasteText, setPasteText] = useState('');
  const [parsedData, setParsedData] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showTopicGuide, setShowTopicGuide] = useState(false);
  const [loading, setLoading] = useState(false);

  // Load initial search results cleanly whenever selectedPlatform changes
  const runPlatformSearch = useCallback(async (plat = selectedPlatform, q = searchQuery) => {
    const seq = ++searchSeqRef.current;
    setIsSearching(true);
    setFetchError(null);
    try {
      const res = await searchPlatformQuestions(plat, q, 21);
      if (seq !== searchSeqRef.current) return;
      setSearchResults(res.data?.results || []);
    } catch (err) {
      if (seq !== searchSeqRef.current) return;
      setFetchError(err.response?.data?.detail || err.message || 'Search failed');
      setSearchResults([]);
    } finally {
      if (seq === searchSeqRef.current) {
        setIsSearching(false);
      }
    }
  }, [selectedPlatform, searchQuery]);

  useEffect(() => {
    if (importTab === 'search') {
      runPlatformSearch(selectedPlatform, searchQuery);
    }
    // Reload when platform filter or search tab becomes active
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlatform, importTab]);

  // Duplicate check across platform + ref/title
  const existingProblem = useMemo(() => {
    if (!parsedData || !days || days.length === 0) return null;
    const allProbs = days.flatMap(d => d.problems || []);
    const parsedPlat = (parsedData.platform || 'leetcode').toLowerCase();
    const parsedRef = String(parsedData.platform_ref || '').toLowerCase();
    const parsedTitle = (parsedData.title || '').trim().toLowerCase();
    const parsedLc = parseInt(parsedData.lc_number, 10) || 0;

    return allProbs.find(p => {
      const pPlat = (p.platform || 'leetcode').toLowerCase();
      const pRef = String(p.platform_ref || '').toLowerCase();
      if (parsedPlat === 'leetcode' && parsedLc > 0 && p.lc_number === parsedLc && pPlat === 'leetcode') return true;
      if (parsedRef && pPlat === parsedPlat && pRef === parsedRef) return true;
      if (parsedTitle && pPlat === parsedPlat && p.title && p.title.trim().toLowerCase() === parsedTitle) return true;
      return false;
    });
  }, [parsedData, days]);

  const isBuiltInMatch = Boolean(existingProblem && existingProblem.tier !== 'custom');

  const handleOpenExistingProblem = () => {
    if (!existingProblem) return;
    setMode('python');
    selectProblem(existingProblem);
    toggleAddModal();
  };

  const handleImportQuestion = async (platform, queryKey) => {
    const q = (queryKey || searchQuery || '').trim();
    if (!q) return;
    setFetchingKey(`${platform}:${q}`);
    setFetchError(null);
    try {
      const targetPlat = platform === 'all' ? 'leetcode' : platform;
      const res = await fetchPlatformQuestion(targetPlat, q);
      setParsedData(res.data);
    } catch (err) {
      setFetchError(err.response?.data?.detail || err.message || `Failed to fetch question from ${platform}`);
    } finally {
      setFetchingKey(null);
    }
  };

  const handleParse = (textToParse = pasteText) => {
    if (!textToParse.trim()) {
      notify('Please paste problem text or code first.', 'warning');
      return;
    }
    setParsedData(parsePastedQuestion(textToParse, selectedPlatform));
  };

  const handleLoadSample = () => {
    setPasteText(SAMPLE_LEETCODE_CLIP);
    handleParse(SAMPLE_LEETCODE_CLIP);
  };

  const handleSave = async () => {
    if (!parsedData) return;
    setLoading(true);
    try {
      const payload = {
        ...parsedData,
        platform: parsedData.platform || 'leetcode',
        platform_ref: parsedData.platform_ref || '',
        external_url: parsedData.external_url || '',
        tier: parsedData.tier || 'custom',
        status: parsedData.status || 'not_started',
        day_id: parsedData.day_id || 'day1',
        pattern: parsedData.pattern || 'General',
        difficulty: parsedData.difficulty || 'Medium',
        explanation_30sec: parsedData.explanation_30sec || `Optimal solution approach for ${parsedData.title}.`,
        brute_force_note: parsedData.brute_force_note || 'Exhaustive brute force simulation or linear check.',
        optimal_approach: parsedData.optimal_approach || `Optimal solution utilizing ${parsedData.pattern || 'pattern'}.`,
        time_complexity: parsedData.time_complexity || 'O(n)',
        space_complexity: parsedData.space_complexity || 'O(1)',
        function_name: parsedData.function_name || 'solution',
        solution_code: parsedData.solution_code || '',
        test_cases: parsedData.test_cases || [],
        lc_number: parseInt(parsedData.lc_number, 10) || 0,
      };
      await addProblem(payload);
      await fetchDays();
      notify(`Saved "${payload.title}" to curriculum!`, 'success', 2500);
      toggleAddModal();
    } catch (err) {
      let errorMsg = 'Failed to add problem: ';
      if (err.response?.data?.detail) {
        errorMsg = typeof err.response.data.detail === 'string'
          ? err.response.data.detail
          : Array.isArray(err.response.data.detail)
          ? err.response.data.detail.map(d => `${d.loc ? d.loc.slice(1).join('.') : ''}: ${d.msg}`).join('\n')
          : JSON.stringify(err.response.data.detail);
      } else {
        errorMsg += err.message;
      }
      notify(errorMsg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateField = (k, v) => {
    setParsedData(prev => ({ ...prev, [k]: v }));
  };

  const parsedMeta = parsedData ? getPlatformMeta(parsedData.platform) : null;

  return (
    <Modal isOpen={true} onClose={toggleAddModal} labelledBy="add-question-modal-title">
      <div className="bg-[#161b22] border border-[#30363d] rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#30363d] bg-[#161b22]">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-[#ffa116]/15 text-[#ffa116] rounded-md border border-[#ffa116]/30">
              <Globe size={16} />
            </div>
            <div>
              <h2 id="add-question-modal-title" className="text-sm font-bold text-white">Multi-Platform Question Explorer & Importer</h2>
              <p className="text-xs text-[#8b949e]">
                Search, open, and import from LeetCode, HackerRank & Codeforces — auto-sorted into curriculum topics
              </p>
            </div>
          </div>
          <button
            onClick={toggleAddModal}
            className="p-1 text-[#8b949e] hover:text-white rounded-md hover:bg-[#21262d] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Top Bar: Mode Tabs + Direct Links to All 3 Platforms */}
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-[#30363d] pb-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportTab('search')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  importTab === 'search'
                    ? 'bg-[#21262d] text-white border border-[#30363d]'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                <Search size={13} className="text-[#ffa116]" />
                Browse & Search Platforms
              </button>
              <button
                type="button"
                onClick={() => setImportTab('paste')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  importTab === 'paste'
                    ? 'bg-[#21262d] text-white border border-[#30363d]'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                <FileCode size={13} />
                Paste Text / Custom Code
              </button>
            </div>

            {/* Direct Quick Links to Open Platforms */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[#8b949e] mr-0.5">Open Platform:</span>
              {Object.values(PLATFORMS).map(plat => (
                <a
                  key={plat.id}
                  href={plat.homeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded font-semibold hover:opacity-90 transition-opacity ${plat.badgeClass}`}
                >
                  <span>{plat.label}</span>
                  <ExternalLink size={10} />
                </a>
              ))}
            </div>
          </div>

          {/* 3-Platform Selector Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">Platform:</span>
            {[
              { id: 'all', label: 'All Platforms' },
              { id: 'leetcode', label: 'LeetCode' },
              { id: 'hackerrank', label: 'HackerRank' },
              { id: 'codeforces', label: 'Codeforces' },
            ].map(tab => {
              const isActive = selectedPlatform === tab.id;
              const pMeta = tab.id !== 'all' ? PLATFORMS[tab.id] : null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedPlatform(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold border transition-all ${
                    isActive
                      ? (pMeta ? pMeta.activeTabClass : 'border-[#ffa116] bg-[#21262d] text-white')
                      : 'border-[#30363d] bg-[#0d1117] text-[#8b949e] hover:text-white'
                  }`}
                >
                  {pMeta && <span className={`w-2 h-2 rounded-full ${pMeta.dotColor}`} />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Search & Browse Platforms */}
          {importTab === 'search' && (
            <div className="space-y-3 bg-[#0d1117] border border-[#30363d] p-3.5 rounded-lg">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8b949e]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        runPlatformSearch();
                      }
                    }}
                    placeholder="Search by question name, #id (42, 4A), slug (mini-max-sum), topic tag (dp), or paste URL..."
                    className="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#8b949e] focus:outline-none focus:border-[#58a6ff] transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runPlatformSearch()}
                  disabled={isSearching}
                  className="gh-btn-secondary flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold shrink-0"
                >
                  {isSearching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                  Search
                </button>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => handleImportQuestion(selectedPlatform, searchQuery)}
                    disabled={!!fetchingKey}
                    className="lc-btn-orange flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold shrink-0"
                    title="Directly import by typed ID, slug, or URL"
                  >
                    {fetchingKey ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
                    Direct Fetch
                  </button>
                )}
              </div>

              {/* Quick Picks */}
              <div>
                <span className="text-[10px] text-[#8b949e] uppercase font-semibold block mb-1">
                  Quick 1-Click Samples:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(QUICK_PLATFORM_PICKS[selectedPlatform] || QUICK_PLATFORM_PICKS.all).map(item => (
                    <button
                      key={`${item.platform}-${item.query}`}
                      type="button"
                      onClick={() => handleImportQuestion(item.platform, item.query)}
                      className="px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[11px] font-mono text-[#c9d1d9] transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {fetchError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2 text-xs text-red-300">
                  <AlertCircle size={15} className="shrink-0 text-red-400" />
                  <span>{fetchError}</span>
                </div>
              )}

              {/* Search Results List */}
              <div className="border border-[#30363d] rounded-lg bg-[#161b22] overflow-hidden">
                <div className="px-3 py-1.5 border-b border-[#30363d] flex items-center justify-between text-[11px] text-[#8b949e]">
                  <span>
                    {isSearching ? 'Searching platforms...' : `Showing ${searchResults.length} matching questions`}
                  </span>
                  <span>Click Import to load & auto-sort into topic</span>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-[#30363d]/60">
                  {isSearching ? (
                    <div className="p-6 text-center text-xs text-[#8b949e] flex items-center justify-center gap-2">
                      <Loader2 size={14} className="animate-spin text-[#ffa116]" />
                      Fetching live problem list...
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-5 text-center text-xs text-[#8b949e]">
                      No questions matched "{searchQuery}". Try another keyword, problem ID, or paste the URL and click Direct Fetch.
                    </div>
                  ) : (
                    searchResults.map(item => {
                      const pMeta = getPlatformMeta(item.platform);
                      const rowKey = `${item.platform}:${item.query_key}`;
                      const isLoadingThis = fetchingKey === rowKey;
                      return (
                        <div
                          key={rowKey}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#21262d]/60 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold font-mono uppercase ${pMeta.badgeClass}`}>
                                {pMeta.short}
                              </span>
                              <span className="text-[11px] font-mono text-[#8b949e]">
                                {item.platform === 'leetcode' ? `#${item.platform_ref}` : item.platform_ref}
                              </span>
                              <span className="text-xs font-semibold text-[#e6edf3] truncate">
                                {item.title}
                              </span>
                              {item.paid_only && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  Premium
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#8b949e] flex-wrap">
                              <span className={
                                item.difficulty === 'Easy' ? 'text-[#00b8a3] font-semibold' :
                                item.difficulty === 'Medium' ? 'text-[#ffc01e] font-semibold' :
                                'text-[#ff375f] font-semibold'
                              }>
                                {item.difficulty}{item.rating ? ` (${item.rating})` : ''}
                              </span>
                              <span>•</span>
                              <span className="text-[#58a6ff]">{item.suggested_topic}</span>
                              {item.tags && item.tags.length > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="truncate max-w-xs">{item.tags.slice(0, 3).join(', ')}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={item.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[11px] text-[#c9d1d9] inline-flex items-center gap-1 transition-colors"
                              title={`Open on ${pMeta.label}`}
                            >
                              <span>Open</span>
                              <ExternalLink size={10} />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleImportQuestion(item.platform, item.query_key)}
                              disabled={!!fetchingKey}
                              className="px-2.5 py-1 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-40 text-white rounded text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                            >
                              {isLoadingThis ? <Loader2 size={11} className="animate-spin" /> : <Zap size={11} />}
                              Import
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Paste Area */}
          {importTab === 'paste' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-gray-300">
                  Paste Problem Text / Python Code Below:
                </label>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="text-xs text-[#ffa116] hover:underline font-medium"
                >
                  Load Sample LeetCode #121
                </button>
              </div>
              <textarea
                rows={5}
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                placeholder="Paste problem title, examples, and/or Python solution here..."
                className="w-full bg-[#0d1117] border border-[#30363d] rounded-xl p-3.5 text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#ffa116] transition-colors"
              />
              <button
                type="button"
                onClick={() => handleParse()}
                className="mt-2.5 w-full py-2.5 bg-[#238636] hover:bg-[#2ea043] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <Sparkles size={14} />
                Auto-Parse & Categorize Question
              </button>
            </div>
          )}

          {/* Parsed Preview Card */}
          {parsedData && (
            <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#30363d] flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#00b8a3]" />
                  <span className="text-xs font-bold text-[#00b8a3]">Ready to Save</span>
                  {parsedMeta && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${parsedMeta.badgeClass}`}>
                      {parsedMeta.label} ({parsedData.platform_ref || `#${parsedData.lc_number}`})
                    </span>
                  )}
                  {parsedData.external_url && (
                    <a
                      href={parsedData.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#58a6ff] hover:underline inline-flex items-center gap-1 ml-1"
                    >
                      <span>Open on {parsedMeta?.label}</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTopicGuide(prev => !prev)}
                    className="text-xs text-[#ffa116] hover:underline flex items-center gap-1.5 font-medium bg-[#21262d] border border-[#30363d] px-2.5 py-1 rounded-lg transition-colors"
                  >
                    <BookOpen size={13} />
                    {showTopicGuide ? 'Hide Topic Guide' : 'Change Category'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(prev => !prev)}
                    className="text-xs text-gray-400 hover:text-gray-200 flex items-center gap-1 font-medium px-2 py-1"
                  >
                    {showAdvanced ? 'Hide Edit Fields' : 'Customize'}
                    {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>
              </div>

              {existingProblem && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start justify-between gap-3 text-amber-200 text-xs">
                  <div className="flex items-start gap-3">
                    <AlertTriangle size={17} className="text-[#ffa116] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-[#ffa116]">
                        {isBuiltInMatch
                          ? 'Built-In Curriculum Problem Already Available'
                          : 'Question Already In Your Studio (Update Mode)'}
                      </span>
                      <p className="text-gray-300 mt-0.5">
                        Matched <strong>{existingProblem.title}</strong> under{' '}
                        <span className="text-[#58a6ff] font-semibold">
                          {TOPIC_NAMES[existingProblem.day_id] || existingProblem.day_id}
                        </span>
                        {isBuiltInMatch
                          ? '. Built-in problems are read-only — open it directly in the Arena or rename/modify to save as a custom variant.'
                          : '. Saving updates code & test cases while preserving revision history.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenExistingProblem}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-[#79c0ff] border border-[#30363d] text-xs font-semibold transition-colors"
                  >
                    Open in Studio
                  </button>
                </div>
              )}

              {showTopicGuide && (
                <div className="p-3 bg-[#161b22] border border-[#30363d] rounded-xl space-y-2 max-h-52 overflow-y-auto">
                  <span className="text-xs font-bold text-[#ffa116] block">13-Category Curriculum Map (Click to Reassign):</span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {TOPIC_DECISION_GUIDE.map(item => {
                      const isSelected = parsedData.day_id === item.day_id;
                      return (
                        <button
                          type="button"
                          key={item.day_id}
                          onClick={() => updateField('day_id', item.day_id)}
                          className={`p-2 rounded-lg border cursor-pointer transition-all text-left ${
                            isSelected ? 'bg-[#21262d] border-[#ffa116] text-[#ffa116]' : 'bg-[#0d1117] border-[#30363d] hover:border-gray-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">{item.name}</span>
                            {isSelected && <Check size={13} />}
                          </div>
                          <p className="text-[11px] text-gray-400">{item.cue}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="p-2.5 bg-[#161b22] rounded-lg border border-[#30363d]">
                  <span className="text-[10px] text-gray-500 uppercase font-semibold block">Question</span>
                  <p className="text-xs text-gray-200 font-bold truncate">{parsedData.title}</p>
                </div>
                <div className="p-2.5 bg-[#161b22] rounded-lg border border-[#30363d]">
                  <span className="text-[10px] text-gray-500 uppercase font-semibold block">Entry Function</span>
                  <p className="text-xs font-mono text-[#58a6ff] font-bold truncate">{parsedData.function_name}()</p>
                </div>
                <div className="p-2.5 bg-[#161b22] rounded-lg border border-[#30363d]">
                  <span className="text-[10px] text-gray-500 uppercase font-semibold block">Auto Category</span>
                  <p className="text-xs text-[#ffc01e] font-bold truncate">
                    {TOPIC_NAMES[parsedData.day_id] || parsedData.day_id}
                  </p>
                </div>
                <div className="p-2.5 bg-[#161b22] rounded-lg border border-[#30363d]">
                  <span className="text-[10px] text-gray-500 uppercase font-semibold block">Pattern</span>
                  <p className="text-xs text-[#00b8a3] font-bold truncate">{parsedData.pattern}</p>
                </div>
              </div>

              {parsedData.description_preview && (
                <p className="text-[11px] text-gray-400 bg-[#161b22] p-2.5 rounded-lg border border-[#30363d] leading-relaxed">
                  {parsedData.description_preview}
                </p>
              )}

              {/* Code Preview */}
              <div>
                <span className="text-[11px] font-semibold text-gray-400 block mb-1">Python Code / Template:</span>
                <pre className="p-2.5 bg-[#161b22] rounded-lg text-xs font-mono text-gray-300 max-h-28 overflow-auto border border-[#30363d]">
                  {parsedData.solution_code}
                </pre>
              </div>

              {showAdvanced && (
                <div className="pt-3 border-t border-[#30363d] grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Title</label>
                    <input
                      type="text"
                      value={parsedData.title}
                      onChange={e => updateField('title', e.target.value)}
                      className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2.5 py-1.5 text-xs text-gray-200"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Category</label>
                    <select
                      value={parsedData.day_id}
                      onChange={e => updateField('day_id', e.target.value)}
                      className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1.5 text-xs text-gray-200"
                    >
                      {TOPICS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-1">Difficulty</label>
                    <select
                      value={parsedData.difficulty}
                      onChange={e => updateField('difficulty', e.target.value)}
                      className="w-full bg-[#161b22] border border-[#30363d] rounded-lg px-2 py-1.5 text-xs text-gray-200"
                    >
                      <option>Easy</option>
                      <option>Medium</option>
                      <option>Hard</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#30363d] bg-[#161b22]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAddModal}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-gray-300 rounded-lg text-xs font-medium transition-colors border border-[#30363d]"
            >
              Cancel
            </button>
            <span className="text-[11px] text-[#ffa116] font-medium hidden sm:flex items-center gap-1.5 ml-2">
              <span className="w-2 h-2 rounded-full bg-[#ffa116] animate-pulse"></span>
              Auto-sorted by category & scheduled for revision
            </span>
          </div>

          {!user ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#ffa116] hidden sm:inline">Sign in to save private problems</span>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-lg text-xs font-bold transition-colors"
              >
                Sign In to Save
              </button>
            </div>
          ) : isBuiltInMatch ? (
            <button
              type="button"
              onClick={handleOpenExistingProblem}
              className="flex items-center gap-2 px-5 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-lg text-xs font-bold transition-all shadow-sm"
            >
              Open Built-In Problem
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              disabled={!parsedData || loading}
              className={`flex items-center gap-2 px-5 py-2 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all shadow-sm ${
                existingProblem
                  ? 'bg-[#ffa116] hover:bg-[#ffb84d] text-black'
                  : 'bg-[#238636] hover:bg-[#2ea043] text-white'
              }`}
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {existingProblem ? 'Update Existing Question' : 'Save Question to Category'}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

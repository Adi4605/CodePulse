/**
 * fadedCodeGenerator.js
 * Generates progressive Faded Practice levels:
 * Level 1: Fill-in-the-Blanks (Critical decisions masked)
 * Level 2: Scaffold Recipe (Step-by-step logic comments)
 * Level 3: Blank Canvas (Active Retrieval signature)
 */

import { generateLanguageStarter } from './languages.js';

export function getPatternScaffoldSteps(problem) {
  const pattern = problem?.pattern || 'Optimal';

  if (pattern.includes('Hash')) {
    return [
      'Step 1: Initialize hash map to remember previously seen values/indices',
      'Step 2: Loop through elements with index',
      'Step 3: Check if complement (target - current) exists before adding current',
      'Step 4: Return indices or frequency results',
    ];
  }
  if (pattern.includes('Two Pointer')) {
    return [
      'Step 1: Initialize left and right boundary pointers',
      'Step 2: Loop while left < right: compute current evaluation',
      'Step 3: If target met: record answer and skip duplicates',
      'Step 4: Advance left or shrink right boundary',
      'Step 5: Return result',
    ];
  }
  if (pattern.includes('Sliding Window')) {
    return [
      'Step 1: Initialize window state and left pointer',
      'Step 2: Expand window with right pointer across input',
      'Step 3: While window violates condition: shrink left pointer',
      'Step 4: Update max/min window metric at valid state',
      'Step 5: Return max length / window result',
    ];
  }
  if (pattern.includes('Stack')) {
    return [
      'Step 1: Initialize stack to store indices of unresolved elements',
      'Step 2: Loop through incoming elements',
      'Step 3: While stack and incoming > top: pop and resolve answer',
      'Step 4: Push current index onto stack',
      'Step 5: Return completed result array',
    ];
  }
  if (pattern.includes('Binary Search')) {
    return [
      'Step 1: Define search boundaries [left, right] (index or answer space)',
      'Step 2: Loop while left <= right: compute mid',
      'Step 3: Check condition/predicate at mid',
      'Step 4: Halve search space (right = mid - 1 or left = mid + 1)',
      'Step 5: Return optimal boundary',
    ];
  }
  if (pattern.includes('Dynamic Programming')) {
    return [
      'Step 1: Define base cases (e.g. prev2, prev1 or dp array)',
      'Step 2: Iterate through elements to build optimal subproblem states',
      'Step 3: State transition: curr = max(prev1, prev2 + val)',
      'Step 4: Shift state: prev2, prev1 = prev1, curr',
      'Step 5: Return optimal state at end',
    ];
  }
  return [
    `Step 1: Initialize core state variables (${pattern} invariants)`,
    'Step 2: Iterate through inputs / converge pointers',
    'Step 3: Check invariant conditions and update state',
    'Step 4: Return calculated result',
  ];
}

export function generateLevel3Blank(problem, language = 'python') {
  if (!problem) return '';
  if (language && language !== 'python') {
    return generateLanguageStarter(problem, language);
  }
  if (!problem.solution_code) {
    if (!problem.function_name) return '';
    const sampleParams = Object.keys(problem.test_cases?.[0]?.input || {}).join(', ');
    return `def ${problem.function_name}(${sampleParams}):\n    pass\n`;
  }
  const lines = problem.solution_code.split('\n');
  const targetDef = lines.find(l => l.trim().startsWith(`def ${problem.function_name}(`));
  if (targetDef) {
    return `${targetDef}\n    pass\n`;
  }
  const firstDef = lines.find(l => l.trim().startsWith('def '));
  if (firstDef) {
    return `${firstDef}\n    pass\n`;
  }
  return `def ${problem.function_name}():\n    pass\n`;
}

export function generateLevel2Scaffold(problem, language = 'python') {
  if (!problem) return '';
  if (language && language !== 'python') {
    return generateLanguageStarter(problem, language, getPatternScaffoldSteps(problem));
  }
  if (!problem?.solution_code) return '';
  const lines = problem.solution_code.split('\n');
  const targetDef = lines.find(l => l.trim().startsWith(`def ${problem.function_name}(`)) ||
                    lines.find(l => l.trim().startsWith('def ')) ||
                    `def ${problem.function_name}():`;

  const steps = getPatternScaffoldSteps(problem).map((s) => `    # ${s}`);
  return `${targetDef}\n${steps.join('\n')}\n    pass\n`;
}

export function generateLevel1Faded(solutionCode) {
  if (!solutionCode) return '';
  const lines = solutionCode.split('\n');

  const fadedLines = lines.map((line) => {
    const trimmed = line.trim();
    // Keep function definitions, imports, and docstrings intact
    if (trimmed.startsWith('def ') || trimmed.startsWith('class ') || trimmed.startsWith('import ') || trimmed.startsWith('from ') || trimmed.startsWith('#')) {
      return line;
    }

    const indent = line.substring(0, line.indexOf(trimmed));

    // Mask while loop conditions
    if (trimmed.startsWith('while ') && trimmed.endsWith(':')) {
      return `${indent}while ______:  # TODO: Loop condition`;
    }

    // Mask if condition expressions
    if (trimmed.startsWith('if ') && trimmed.endsWith(':')) {
      return `${indent}if ______:  # TODO: Invariant check condition`;
    }

    // Mask return statements with calculations
    if (trimmed.startsWith('return ') && trimmed.length > 10) {
      return `${indent}return ______  # TODO: Final return value`;
    }

    // Mask pointer increments/decrements
    if (trimmed.includes('+= 1') || trimmed.includes('-= 1')) {
      const varName = trimmed.split(/\+|-/)[0].trim();
      return `${indent}______  # TODO: Update ${varName} pointer`;
    }

    // Mask key assignment updates inside loops (e.g., max_len = max(...))
    if (
      (trimmed.includes('max(') || trimmed.includes('min(')) &&
      trimmed.includes('=') &&
      !trimmed.startsWith('if ') &&
      !trimmed.startsWith('elif ') &&
      !trimmed.startsWith('return ') &&
      !trimmed.startsWith('while ')
    ) {
      const eqIdx = trimmed.indexOf('=');
      const leftPart = trimmed.slice(0, eqIdx).trim();
      if (leftPart && !leftPart.includes('(')) {
        return `${indent}${leftPart} = ______  # TODO: Update ${leftPart}`;
      }
    }

    return line;
  });

  return fadedLines.join('\n');
}

/**
 * Incremental Hint: Compares user code against solution and finds the next unwritten line
 */
export function peekNextCodeLine(userCode, solutionCode) {
  if (!solutionCode) return null;

  const solLines = solutionCode.split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0 && !l.startsWith('#') && !l.startsWith('pass'));

  const userLines = (userCode || '').split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0 && !l.startsWith('#') && !l.startsWith('pass'));

  // Find the first solution line not matched in sequence
  let userIdx = 0;
  for (let solIdx = 0; solIdx < solLines.length; solIdx++) {
    const sol = solLines[solIdx];
    if (userIdx < userLines.length && userLines[userIdx] === sol) {
      userIdx++;
    } else {
      return {
        stepNumber: solIdx + 1,
        totalSteps: solLines.length,
        lineText: sol,
        rawLine: solutionCode.split('\n').find(l => l.trim() === sol) || sol
      };
    }
  }

  return null; // All lines written
}

// ---------------------------------------------------------------------------
// SQL Formatter & Faded Generators
// ---------------------------------------------------------------------------

/**
 * Formats single-line or dense SQL queries into clean multi-line indented clauses.
 * Respects nested parentheses and string literals so commas inside functions stay inline.
 */
export function formatSqlReadable(sqlText) {
  if (!sqlText) return '';
  const trimmed = sqlText.trim();
  // Preserve already-clean multi-line queries unless a single line exceeds 110 chars
  const rawLines = trimmed.split('\n');
  if (rawLines.length > 2 && Math.max(...rawLines.map(l => l.length)) <= 110) {
    return trimmed;
  }

  // Collapse whitespace outside quotes first when normalizing dense queries
  const s = trimmed.replace(/\s+/g, ' ');
  const n = s.length;
  let depth = 0;
  let inQuote = false;
  let quoteCh = '';
  let currentClause = '';
  let out = '';

  const kwRegex = /^(LEFT\s+JOIN|RIGHT\s+JOIN|INNER\s+JOIN|CROSS\s+JOIN|FULL\s+JOIN|FROM|JOIN|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|LIMIT|UNION\s+ALL|UNION)\b/i;

  for (let i = 0; i < n; i++) {
    const ch = s[i];
    if (inQuote) {
      out += ch;
      if (ch === quoteCh) {
        if (i + 1 < n && s[i + 1] === quoteCh) {
          out += s[i + 1];
          i++;
        } else {
          inQuote = false;
        }
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      inQuote = true;
      quoteCh = ch;
      out += ch;
      continue;
    }

    if (ch === '(') {
      depth++;
      out += ch;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      out += ch;
      continue;
    }

    if (depth === 0) {
      if (s.slice(i, i + 7).toUpperCase() === 'SELECT ' && (i === 0 || /\s|\)/.test(s[i - 1]))) {
        currentClause = 'SELECT';
        out = out.trimEnd();
        out += (out ? '\n' : '') + 'SELECT\n    ';
        i += 6;
        while (i + 1 < n && s[i + 1] === ' ') i++;
        continue;
      }

      if (ch === ',' && currentClause === 'SELECT') {
        out += ',\n    ';
        while (i + 1 < n && s[i + 1] === ' ') i++;
        continue;
      }

      const kwMatch = kwRegex.exec(s.slice(i));
      if (kwMatch && (i === 0 || /\s|\)/.test(s[i - 1]))) {
        const kw = kwMatch[1].replace(/\s+/g, ' ').toUpperCase();
        currentClause = kw;
        out = out.trimEnd() + '\n' + kw + ' ';
        i += kwMatch[0].length - 1;
        while (i + 1 < n && s[i + 1] === ' ') i++;
        continue;
      }
    }

    out += ch;
  }

  return out.trim();
}

export function generateSqlLevel3Blank(starterQuery) {
  if (!starterQuery) return 'SELECT\n    \nFROM ...;\n';
  // Drop noisy marathon single-line header comments while keeping short hints
  const cleanLines = starterQuery
    .split('\n')
    .filter(line => {
      const t = line.trim();
      if (t.startsWith('-- Practice Functions:')) return false;
      if (t.startsWith('-- Expected Columns:')) return false;
      if (t.startsWith('-- Write your SQL')) return false;
      return true;
    });
  const result = cleanLines.join('\n').trim();
  return result ? `${result}\n` : 'SELECT\n    \nFROM ...;\n';
}

export function generateSqlLevel2Scaffold(question) {
  const funcs = question?.functions_covered?.slice(0, 3).join(', ') || question?.pattern || 'SQL';
  const mainTable = question?.tables_used?.[0] || 'table';
  return [
    `-- Goal: Use ${funcs}`,
    `-- Step 1: Pick required columns inside SELECT`,
    `-- Step 2: Join or filter rows if needed`,
    `SELECT`,
    `    -- write columns here`,
    `FROM ${mainTable};`,
    ``
  ].join('\n');
}

export function generateSqlLevel1Faded(optimalQuery) {
  if (!optimalQuery) return 'SELECT\n    ...\n;';
  const readable = formatSqlReadable(optimalQuery);
  return readable
    .replace(/OVER\s*\(([^)]+)\)/gi, 'OVER (______ /* Window spec */)')
    .replace(/\bON\s+[^\n;]+/gi, 'ON ______ /* Join key */')
    .replace(/^\s*WHERE\s+[^\n;]+/gim, 'WHERE ______ /* Filter */')
    .replace(/^\s*HAVING\s+[^\n;]+/gim, 'HAVING ______ /* Group filter */')
    .replace(/^\s*ORDER BY\s+[^\n;]+/gim, 'ORDER BY ______ /* Sort */');
}

function splitSqlClauses(optimalQuery) {
  const readable = formatSqlReadable(optimalQuery);
  return readable.split('\n').map(l => l.trim()).filter(Boolean);
}

export function peekNextSqlClause(userQuery, optimalQuery) {
  if (!optimalQuery) return null;
  const optLines = splitSqlClauses(optimalQuery);
  const userNorm = (userQuery || '').toLowerCase().replace(/\s+/g, ' ');

  for (let i = 0; i < optLines.length; i++) {
    const line = optLines[i];
    if (line.toUpperCase() === 'SELECT') continue;
    const normLine = line.toLowerCase().replace(/[,;]/g, '').replace(/\s+/g, ' ').trim();
    if (normLine && !userNorm.includes(normLine)) {
      return {
        clauseNumber: i + 1,
        totalClauses: optLines.length,
        clauseText: line
      };
    }
  }
  return null;
}

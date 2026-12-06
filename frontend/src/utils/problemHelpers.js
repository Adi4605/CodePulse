import { generateLanguageSignature } from './languages.js';

export function extractProblemSignature(problem, language = 'python') {
  if (language && language !== 'python') {
    return generateLanguageSignature(problem, language);
  }
  if (!problem) return 'def solution():';
  const lines = (problem.solution_code || '').split('\n');
  const targetDef =
    lines.find((l) => l.trim().startsWith(`def ${problem.function_name}(`)) ||
    lines.find((l) => l.trim().startsWith('def '));
  if (targetDef) return targetDef.trim();
  const params = problem.test_cases?.[0]?.input
    ? Object.keys(problem.test_cases[0].input).join(', ')
    : '';
  return `def ${problem.function_name || 'solution'}(${params}):`;
}

export function getProblemRefLabel(problem) {
  if (!problem) return '';
  if (
    problem.type === 'sql' ||
    problem.id?.startsWith?.('sql_') ||
    problem.problem_id?.startsWith?.('sql_')
  ) {
    return 'SQL Studio';
  }
  const plat = String(problem.platform || '').toLowerCase();
  if (plat === 'hackerrank') return problem.platform_ref || 'HackerRank';
  if (plat === 'codeforces') return problem.platform_ref || 'Codeforces';
  if (Number(problem.lc_number) > 0) return `#${problem.lc_number}`;
  if (problem.platform_ref) return problem.platform_ref;
  return `#${problem.problem_id || problem.id || 'Custom'}`;
}

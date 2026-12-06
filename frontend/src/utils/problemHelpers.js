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

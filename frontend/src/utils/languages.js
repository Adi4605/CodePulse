/**
 * languages.js – Multi-language metadata, schema inference, starter templates,
 * and backward-compatible draft storage keys for Python, JS, TS, Java, and C++.
 */

export const LANGUAGES = {
  python: {
    id: 'python',
    label: 'Python 3.12',
    shortLabel: 'Python',
    filename: 'solution.py',
    execution: 'browser',
    runtimeBadge: 'Pyodide WASM',
    supportsDryRun: true,
    supportsPeek: true,
    commentPrefix: '#',
  },
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    filename: 'solution.js',
    execution: 'browser',
    runtimeBadge: 'Browser JS',
    supportsDryRun: true,
    supportsPeek: false,
    commentPrefix: '//',
  },
  typescript: {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    filename: 'solution.ts',
    execution: 'browser',
    runtimeBadge: 'Browser TS',
    supportsDryRun: true,
    supportsPeek: false,
    commentPrefix: '//',
  },
  java: {
    id: 'java',
    label: 'Java 17',
    shortLabel: 'Java',
    filename: 'Solution.java',
    execution: 'judge0',
    runtimeBadge: 'Free Cloud Runner',
    supportsDryRun: true,
    supportsPeek: false,
    commentPrefix: '//',
  },
  cpp: {
    id: 'cpp',
    label: 'C++17',
    shortLabel: 'C++',
    filename: 'solution.cpp',
    execution: 'judge0',
    runtimeBadge: 'Free Cloud Runner',
    supportsDryRun: true,
    supportsPeek: false,
    commentPrefix: '//',
  },
};

export const UNORDERED_PROBLEM_IDS = new Set(['p002', 'p003', 'p016', 'p050', 'p052']);

export const LANGUAGE_LIST = [
  LANGUAGES.python,
  LANGUAGES.javascript,
  LANGUAGES.typescript,
  LANGUAGES.java,
  LANGUAGES.cpp,
];

export function normalizeLanguage(lang) {
  const key = String(lang || 'python').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(LANGUAGES, key) ? key : 'python';
}

export function getLanguageMeta(lang) {
  return LANGUAGES[normalizeLanguage(lang)];
}

/**
 * Preserves legacy `problemId` keys for Python so existing local/cloud drafts never break.
 */
export function getDraftStorageKey(problemId, language = 'python') {
  if (!problemId) return '';
  const lang = normalizeLanguage(language);
  return lang === 'python' ? problemId : `${problemId}::${lang}`;
}

function inferValueType(values) {
  if (!values || values.length === 0) return 'int';
  let hasNull = false;
  const nonNull = [];
  for (const v of values) {
    if (v === null || v === undefined) {
      hasNull = true;
    } else {
      nonNull.push(v);
    }
  }
  if (nonNull.length === 0) return 'int';

  const allBool = nonNull.every((v) => typeof v === 'boolean');
  if (allBool) return hasNull ? 'nullable_bool' : 'bool';

  const allNum = nonNull.every((v) => typeof v === 'number');
  if (allNum) {
    const anyFloat = nonNull.some((v) => !Number.isInteger(v));
    if (anyFloat) return hasNull ? 'nullable_double' : 'double';
    return hasNull ? 'nullable_int' : 'int';
  }

  const allStr = nonNull.every((v) => typeof v === 'string');
  if (allStr) return hasNull ? 'nullable_string' : 'string';

  const allArr = nonNull.every((v) => Array.isArray(v));
  if (allArr) {
    const flat = [];
    for (const sub of nonNull) {
      for (const item of sub) flat.push(item);
    }
    if (flat.length === 0) return 'list<int>';
    return `list<${inferValueType(flat)}>`;
  }

  return 'string';
}

export function inferProblemSchema(problem) {
  const fn = (problem?.function_name || 'solution').trim() || 'solution';
  const testCases = problem?.test_cases || [];
  const paramOrder = [];
  const paramSamples = {};
  const expectedSamples = [];

  for (const tc of testCases) {
    if (!tc || typeof tc !== 'object') continue;
    const inp = tc.input || {};
    for (const [k, v] of Object.entries(inp)) {
      if (!Object.prototype.hasOwnProperty.call(paramSamples, k)) {
        paramOrder.push(k);
        paramSamples[k] = [];
      }
      paramSamples[k].push(v);
    }
    if (Object.prototype.hasOwnProperty.call(tc, 'expected')) {
      expectedSamples.push(tc.expected);
    }
  }

  // Fallback: extract param names from Python def line when problem has no test_cases
  if (paramOrder.length === 0 && problem?.solution_code) {
    const defLine = problem.solution_code
      .split('\n')
      .find((l) => l.trim().startsWith(`def ${fn}(`)) ||
      problem.solution_code.split('\n').find((l) => l.trim().startsWith('def '));
    const match = defLine?.match(/\(([^)]*)\)/);
    if (match && match[1]) {
      match[1].split(',').forEach((rawParam) => {
        const clean = rawParam.split('=')[0].split(':')[0].trim();
        if (clean && clean !== 'self') {
          paramOrder.push(clean);
          paramSamples[clean] = [];
        }
      });
    }
  }

  return {
    functionName: fn,
    params: paramOrder.map((name) => ({ name, type: inferValueType(paramSamples[name]) })),
    returnType: expectedSamples.length > 0 ? inferValueType(expectedSamples) : 'int',
  };
}

function mapTsType(t) {
  switch (t) {
    case 'int':
    case 'double':
      return 'number';
    case 'bool':
      return 'boolean';
    case 'string':
      return 'string';
    case 'nullable_int':
    case 'nullable_double':
      return 'number | null';
    case 'nullable_bool':
      return 'boolean | null';
    case 'nullable_string':
      return 'string | null';
    case 'list<int>':
    case 'list<double>':
      return 'number[]';
    case 'list<bool>':
      return 'boolean[]';
    case 'list<string>':
      return 'string[]';
    case 'list<nullable_int>':
    case 'list<nullable_double>':
      return '(number | null)[]';
    case 'list<nullable_string>':
      return '(string | null)[]';
    case 'list<list<int>>':
    case 'list<list<double>>':
      return 'number[][]';
    case 'list<list<string>>':
      return 'string[][]';
    default:
      return 'any';
  }
}

function mapJavaType(t, isReturn = false) {
  switch (t) {
    case 'int':
      return 'int';
    case 'double':
      return 'double';
    case 'bool':
      return 'boolean';
    case 'string':
      return 'String';
    case 'nullable_int':
      return 'Integer';
    case 'nullable_double':
      return 'Double';
    case 'nullable_bool':
      return 'Boolean';
    case 'nullable_string':
      return 'String';
    case 'list<int>':
      return 'int[]';
    case 'list<double>':
      return 'double[]';
    case 'list<bool>':
      return 'boolean[]';
    case 'list<string>':
      return 'String[]';
    case 'list<nullable_int>':
      return 'List<Integer>';
    case 'list<nullable_string>':
      return 'List<String>';
    case 'list<list<int>>':
      return isReturn ? 'List<List<Integer>>' : 'int[][]';
    case 'list<list<string>>':
      return isReturn ? 'List<List<String>>' : 'String[][]';
    default:
      return 'String';
  }
}

function mapCppType(t) {
  switch (t) {
    case 'int':
      return 'int';
    case 'double':
      return 'double';
    case 'bool':
      return 'bool';
    case 'string':
      return 'string';
    case 'nullable_int':
      return 'optional<int>';
    case 'nullable_double':
      return 'optional<double>';
    case 'nullable_bool':
      return 'optional<bool>';
    case 'nullable_string':
      return 'optional<string>';
    case 'list<int>':
      return 'vector<int>';
    case 'list<double>':
      return 'vector<double>';
    case 'list<bool>':
      return 'vector<bool>';
    case 'list<string>':
      return 'vector<string>';
    case 'list<nullable_int>':
      return 'vector<optional<int>>';
    case 'list<nullable_string>':
      return 'vector<optional<string>>';
    case 'list<list<int>>':
      return 'vector<vector<int>>';
    case 'list<list<string>>':
      return 'vector<vector<string>>';
    default:
      return 'string';
  }
}

function defaultReturnStatement(retType, lang) {
  if (lang === 'javascript' || lang === 'typescript') {
    if (retType.startsWith('list<')) return 'return [];';
    if (retType === 'bool') return 'return false;';
    if (retType === 'string') return 'return "";';
    return 'return 0;';
  }
  if (lang === 'java') {
    if (retType === 'int') return 'return 0;';
    if (retType === 'double') return 'return 0.0;';
    if (retType === 'bool') return 'return false;';
    if (retType === 'string' || retType === 'nullable_string') return 'return "";';
    if (retType === 'list<int>') return 'return new int[0];';
    if (retType === 'list<double>') return 'return new double[0];';
    if (retType === 'list<bool>') return 'return new boolean[0];';
    if (retType === 'list<string>') return 'return new String[0];';
    if (retType.startsWith('list<')) return 'return new ArrayList<>();';
    return 'return null;';
  }
  if (lang === 'cpp') {
    if (retType === 'int') return 'return 0;';
    if (retType === 'double') return 'return 0.0;';
    if (retType === 'bool') return 'return false;';
    if (retType === 'string') return 'return "";';
    if (retType.startsWith('nullable_')) return 'return nullopt;';
    if (retType.startsWith('list<')) return 'return {};';
    return 'return {};';
  }
  return 'pass';
}

export function generateLanguageSignature(problem, language = 'python') {
  const lang = normalizeLanguage(language);
  if (!problem) return lang === 'python' ? 'def solution():' : 'function solution()';
  const schema = inferProblemSchema(problem);
  const fn = schema.functionName;

  if (lang === 'python') {
    const lines = (problem.solution_code || '').split('\n');
    const targetDef =
      lines.find((l) => l.trim().startsWith(`def ${fn}(`)) ||
      lines.find((l) => l.trim().startsWith('def '));
    if (targetDef) return targetDef.trim();
    const names = schema.params.map((p) => p.name).join(', ');
    return `def ${fn}(${names}):`;
  }

  if (lang === 'javascript') {
    const params = schema.params.map((p) => p.name).join(', ');
    return `function ${fn}(${params})`;
  }

  if (lang === 'typescript') {
    const params = schema.params.map((p) => `${p.name}: ${mapTsType(p.type)}`).join(', ');
    return `function ${fn}(${params}): ${mapTsType(schema.returnType)}`;
  }

  if (lang === 'java') {
    const params = schema.params.map((p) => `${mapJavaType(p.type, false)} ${p.name}`).join(', ');
    return `public ${mapJavaType(schema.returnType, true)} ${fn}(${params})`;
  }

  if (lang === 'cpp') {
    const params = schema.params
      .map((p) => {
        const t = mapCppType(p.type);
        const byRef = t.startsWith('vector<') || t === 'string';
        return byRef ? `${t}& ${p.name}` : `${t} ${p.name}`;
      })
      .join(', ');
    return `${mapCppType(schema.returnType)} ${fn}(${params})`;
  }

  return '';
}

export function generateLanguageStarter(problem, language = 'python', scaffoldSteps = null) {
  const lang = normalizeLanguage(language);
  if (!problem) return '';
  const schema = inferProblemSchema(problem);
  const sig = generateLanguageSignature(problem, lang);
  const retStmt = defaultReturnStatement(schema.returnType, lang);

  const commentLines = Array.isArray(scaffoldSteps) && scaffoldSteps.length > 0
    ? scaffoldSteps
    : null;

  if (lang === 'python') {
    const body = commentLines
      ? commentLines.map((s) => `    # ${s}`).join('\n')
      : '';
    return body ? `${sig}\n${body}\n    pass\n` : `${sig}\n    pass\n`;
  }

  if (lang === 'javascript' || lang === 'typescript') {
    const bodyComments = commentLines
      ? commentLines.map((s) => `    // ${s}`).join('\n')
      : '    // Write your solution here';
    return `${sig} {\n${bodyComments}\n    ${retStmt}\n}\n`;
  }

  if (lang === 'java') {
    const bodyComments = commentLines
      ? commentLines.map((s) => `        // ${s}`).join('\n')
      : '        // Write your solution here';
    return [
      'import java.util.*;',
      '',
      'class Solution {',
      `    ${sig} {`,
      bodyComments,
      `        ${retStmt}`,
      '    }',
      '}',
      '',
    ].join('\n');
  }

  if (lang === 'cpp') {
    const bodyComments = commentLines
      ? commentLines.map((s) => `        // ${s}`).join('\n')
      : '        // Write your solution here';
    return [
      '#include <vector>',
      '#include <string>',
      '#include <optional>',
      '#include <unordered_map>',
      '#include <algorithm>',
      'using namespace std;',
      '',
      'class Solution {',
      'public:',
      `    ${sig} {`,
      bodyComments,
      `        ${retStmt}`,
      '    }',
      '};',
      '',
    ].join('\n');
  }

  return '';
}

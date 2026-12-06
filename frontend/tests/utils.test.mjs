import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatSqlReadable,
  generateLevel2Scaffold,
  generateLevel3Blank,
  generateSqlLevel1Faded,
  generateSqlLevel3Blank,
  peekNextCodeLine,
  peekNextSqlClause,
} from '../src/utils/fadedCodeGenerator.js';
import { extractProblemSignature } from '../src/utils/problemHelpers.js';
import {
  getDraftStorageKey,
  generateLanguageSignature,
  generateLanguageStarter,
  inferProblemSchema,
} from '../src/utils/languages.js';
import { transform } from 'sucrase';
import {
  extractDeclaredJsVars,
  formatTraceStepDiff,
  instrumentJsForTrace,
  serializeTraceVars,
  splitSingleLineIfReturn,
} from '../src/utils/jsTraceUtils.js';

test('formatSqlReadable formats dense single-line SQL into clean indented lines', () => {
  const input =
    "SELECT p.category, COUNT(*) AS total, ROUND(AVG(p.price), 2) AS avg_p FROM products p JOIN product_specs ps ON p.id = ps.product_id WHERE p.price > 10 GROUP BY p.category ORDER BY total DESC;";
  const out = formatSqlReadable(input);
  assert.match(out, /^SELECT\n {4}p\.category,/);
  assert.ok(out.includes('ROUND(AVG(p.price), 2) AS avg_p'), 'keeps function commas inline');
  assert.ok(out.includes('\nFROM products p\nJOIN product_specs ps'));
  assert.ok(out.includes('\nORDER BY total DESC;'));
});

test('generateSqlLevel1Faded blanks top-level clauses while preserving nested OVER clause cleanly', () => {
  const sql = "SELECT id, ROW_NUMBER() OVER (ORDER BY price DESC) AS rn FROM products WHERE price > 50 ORDER BY id ASC;";
  const faded = generateSqlLevel1Faded(sql);
  assert.ok(faded.includes('OVER (______ /* Window spec */)'));
  assert.ok(faded.includes('WHERE ______ /* Filter */'));
  assert.ok(faded.includes('ORDER BY ______ /* Sort */'));
});

test('generateSqlLevel3Blank returns a clean blank SQL canvas without leaking query clauses', () => {
  const starter = "SELECT\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nORDER BY price DESC;\n";
  const cleaned = generateSqlLevel3Blank(starter);
  assert.equal(cleaned, '-- Write your SQL query below\n');
  assert.ok(!cleaned.includes('JOIN'));
  assert.ok(!cleaned.includes('FROM'));
  assert.ok(!cleaned.includes('ORDER BY'));
});

test('peekNextSqlClause skips standalone SELECT header and finds first unwritten column', () => {
  const optimal = "SELECT\n    category,\n    COUNT(*) AS n\nFROM products;";
  const hint = peekNextSqlClause("SELECT\nFROM products;", optimal);
  assert.equal(hint.clauseText, 'category,');
});

test('peekNextCodeLine finds next unwritten Python step', () => {
  const sol = "def twoSum(nums, target):\n    seen = {}\n    return []";
  const hint = peekNextCodeLine("def twoSum(nums, target):\n    pass", sol);
  assert.equal(hint.lineText, 'seen = {}');
});

test('extractProblemSignature extracts exact def signature or synthesizes from test params', () => {
  assert.equal(
    extractProblemSignature({ function_name: 'twoSum', solution_code: 'def twoSum(nums, target):\n    return []' }),
    'def twoSum(nums, target):'
  );
  assert.equal(
    extractProblemSignature({ function_name: 'solve', solution_code: '', test_cases: [{ input: { n: 5, queries: [] } }] }),
    'def solve(n, queries):'
  );
});

test('multi-language draft keys preserve Python keys and namespace other languages', () => {
  assert.equal(getDraftStorageKey('p001', 'python'), 'p001');
  assert.equal(getDraftStorageKey('p001', 'javascript'), 'p001::javascript');
  assert.equal(getDraftStorageKey('p001', 'typescript'), 'p001::typescript');
  assert.equal(getDraftStorageKey('p001', 'java'), 'p001::java');
  assert.equal(getDraftStorageKey('p001', 'cpp'), 'p001::cpp');
});

test('multi-language schema inference, signatures, starters & scaffolds handle primitives, lists & nullables', () => {
  const minStackProblem = {
    id: 'p023',
    function_name: 'minStackDemo',
    pattern: 'Stack',
    solution_code: 'def minStackDemo(operations, values):\n    return []\n',
    test_cases: [
      {
        input: { operations: ['push', 'getMin'], values: [-2, 0] },
        expected: [null, -2],
      },
    ],
  };

  const schema = inferProblemSchema(minStackProblem);
  assert.equal(schema.returnType, 'list<nullable_int>');
  assert.equal(
    generateLanguageSignature(minStackProblem, 'typescript'),
    'function minStackDemo(operations: string[], values: number[]): (number | null)[]'
  );
  assert.equal(
    generateLanguageSignature(minStackProblem, 'java'),
    'public List<Integer> minStackDemo(String[] operations, int[] values)'
  );
  assert.equal(
    generateLanguageSignature(minStackProblem, 'cpp'),
    'vector<optional<int>> minStackDemo(vector<string>& operations, vector<int>& values)'
  );

  const javaScaffold = generateLevel2Scaffold(minStackProblem, 'java');
  assert.ok(javaScaffold.includes('class Solution'), 'wraps Java signature in Solution class');
  assert.ok(javaScaffold.includes('// Step 1:'), 'uses Java line comments in scaffold');
  assert.ok(!javaScaffold.includes('# Step 1:'), 'does not emit Python comments in Java');

  const jsBlank = generateLevel3Blank(minStackProblem, 'javascript');
  assert.ok(jsBlank.includes('function minStackDemo(operations, values)'));

  const cppStarter = generateLanguageStarter(minStackProblem, 'cpp');
  assert.ok(cppStarter.includes('#include <optional>'));
  assert.ok(cppStarter.includes('return {};'));
});

test('sucrase strips TypeScript types cleanly for browser worker execution', () => {
  const tsCode = 'function twoSum(nums: number[], target: number): number[] { const m = new Map<number, number>(); return [0, 1]; }';
  const compiled = transform(tsCode, { transforms: ['typescript'] }).code;
  assert.ok(compiled.includes('function twoSum(nums, target)'));
  assert.ok(!compiled.includes(': number[]'));
});

test('jsTraceUtils handles multi-var declarations, destructuring, typed serialization, diffs, and TS tracing', () => {
  assert.deepEqual(extractDeclaredJsVars('let l = 0, r = nums.length - 1;'), ['l', 'r']);
  assert.deepEqual(extractDeclaredJsVars('const [a, b] = [1, 2];'), ['a', 'b']);
  assert.deepEqual(extractDeclaredJsVars('for (const x of nums) {'), ['x']);
  assert.deepEqual(splitSingleLineIfReturn('if (l >= r) return true;'), {
    cond: 'l >= r',
    returnStmt: 'return true;',
  });

  const norm = serializeTraceVars({
    l: 0,
    nums: [2, 7, 11],
    seen: new Map([[2, 0]]),
    visited: new Set([1, 2]),
  });
  assert.deepEqual(norm.l, { type: 'primitive', value: 0 });
  assert.equal(norm.nums.type, 'array');
  assert.equal(norm.seen.type, 'hashmap');
  assert.equal(norm.seen.entries[0].key.value, 2);
  assert.equal(norm.visited.type, 'set');

  const diffMsg = formatTraceStepDiff(
    { l: { type: 'primitive', value: 0 }, seen: { type: 'hashmap', entries: [] } },
    {
      l: { type: 'primitive', value: 1 },
      seen: { type: 'hashmap', entries: [{ key: { type: 'primitive', value: 2 }, value: { type: 'primitive', value: 0 } }] },
    },
    'l++;'
  );
  assert.ok(diffMsg.includes('l: 0 → 1'), diffMsg);
  assert.ok(diffMsg.includes('seen: {} → {2: 0}'), diffMsg);

  const tsTwoSum = [
    'function twoSum(nums: number[], target: number): number[] {',
    '  const seen = new Map<number, number>();',
    '  for (let i = 0; i < nums.length; i++) {',
    '    const comp = target - nums[i];',
    '    if (seen.has(comp)) return [seen.get(comp)!, i];',
    '    seen.set(nums[i], i);',
    '  }',
    '  return [];',
    '}',
  ].join('\n');
  const transpiled = transform(tsTwoSum, { transforms: ['typescript'] }).code;
  const instrumented = instrumentJsForTrace(transpiled, 'twoSum', ['nums', 'target']);
  const events = [];
  const runner = new Function(
    '__cpSnap',
    `return (function() { ${instrumented}\n return twoSum; })();`
  );
  const fn = runner((line, code, vars) => events.push({ line, code, vars }));
  const out = fn([2, 7, 11, 15], 9);
  assert.deepEqual(out, [0, 1]);
  assert.ok(events.length >= 4);
  assert.equal(events[0].line, 1);
  assert.ok(events.some((e) => e.vars?.seen instanceof Map && e.vars.seen.get(2) === 0));
  assert.equal(events.at(-1).line, 5);
});

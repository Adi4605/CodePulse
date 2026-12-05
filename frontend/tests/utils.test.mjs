import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatSqlReadable,
  generateSqlLevel1Faded,
  generateSqlLevel3Blank,
  peekNextCodeLine,
  peekNextSqlClause,
} from '../src/utils/fadedCodeGenerator.js';
import { extractProblemSignature } from '../src/utils/problemHelpers.js';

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

test('generateSqlLevel3Blank strips marathon header comments cleanly', () => {
  const starter = "-- Practice Functions: COUNT()\n-- Expected Columns: a, b\n-- Write your SQL here\nSELECT\nFROM t;\n";
  const cleaned = generateSqlLevel3Blank(starter);
  assert.ok(!cleaned.includes('Practice Functions:'));
  assert.ok(!cleaned.includes('Expected Columns:'));
  assert.ok(cleaned.includes('SELECT\nFROM t;'));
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

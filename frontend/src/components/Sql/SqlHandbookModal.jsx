import { useState } from 'react';
import Modal from '../Common/Modal';
import {
  X, BookOpen, Layers, Clock, Type, Calculator, Calendar,
  ShieldCheck, Braces, GitBranch
} from 'lucide-react';

const CHAPTERS = [
  { id: 'aggregates', title: '1. Aggregate', icon: Layers },
  { id: 'window', title: '2. Window', icon: Clock },
  { id: 'string', title: '3. String', icon: Type },
  { id: 'math', title: '4. Math', icon: Calculator },
  { id: 'datetime', title: '5. Date & Time', icon: Calendar },
  { id: 'conditional', title: '6. NULL & Cond', icon: GitBranch },
  { id: 'casting', title: '7. Casting', icon: BookOpen },
  { id: 'json', title: '8. JSON & Array', icon: Braces },
  { id: 'security', title: '9. Metadata & Security', icon: ShieldCheck },
];

const CHAPTER_CONTENT = {
  aggregates: {
    heading: '1. Aggregate Functions',
    summary: 'Collapse grouped rows into metrics, lists, variances, and exact/interpolated percentiles.',
    sections: [
      {
        title: 'Core Totals & Counts',
        items: [
          'COUNT(*) — Counts all physical rows including NULLs.',
          'COUNT(col) — Counts only non-NULL values in col.',
          'SUM(col), AVG(col), MIN(col), MAX(col) — Ignore NULLs automatically.'
        ],
        snippet: 'SELECT category, COUNT(*), ROUND(AVG(price), 2), MIN(price), MAX(price) FROM products GROUP BY category;'
      },
      {
        title: 'Collection & Statistical Aggregates',
        items: [
          'STRING_AGG(col, sep) / GROUP_CONCAT(col, sep) / LISTAGG(col, sep) — Roll strings into delimited lists.',
          'ARRAY_AGG(col) / JSON_AGG(col) — Collect row values into a JSON array.',
          'STDDEV() / STDEV(), VARIANCE() / VAR(), MEDIAN(), PERCENTILE_CONT(p), PERCENTILE_DISC(p).'
        ],
        snippet: 'SELECT MEDIAN(price) AS med, PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY price) AS p90 FROM products;'
      }
    ]
  },
  window: {
    heading: '2. Window (Analytic) Functions',
    summary: 'Analyze rankings, offsets, and cumulative totals while keeping every detail row intact.',
    sections: [
      {
        title: 'Ranking Functions',
        items: [
          'ROW_NUMBER() — Strictly sequential 1, 2, 3, 4 (no ties).',
          'RANK() — Ties share rank, next rank skips (1, 2, 2, 4).',
          'DENSE_RANK() — Ties share rank, NO gaps (1, 2, 2, 3).',
          'NTILE(n), PERCENT_RANK(), CUME_DIST() — Buckets & relative positions.'
        ],
        snippet: 'SELECT name, salary, DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rnk FROM employees;'
      },
      {
        title: 'Value Offsets & Windowed Aggregates',
        items: [
          'LAG(col), LEAD(col) — Compare previous or next row in partition.',
          'FIRST_VALUE(), LAST_VALUE(), NTH_VALUE(col, n) — Use ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING for LAST_VALUE!',
          'SUM() OVER(), AVG() OVER(), COUNT() OVER(), MIN() OVER(), MAX() OVER().'
        ],
        snippet: 'SELECT order_date, SUM(total_amount) OVER (ORDER BY order_date) AS running_total FROM orders;'
      }
    ]
  },
  string: {
    heading: '3. String Functions',
    summary: 'Clean messy whitespace, transform cases, split tokens, search positions, and apply regex.',
    sections: [
      {
        title: 'Joining, Casing & Trimming',
        items: [
          'CONCAT(a, b, ...), CONCAT_WS(sep, a, b, ...)',
          'UPPER() / UCASE(), LOWER() / LCASE(), INITCAP()',
          'TRIM(), LTRIM(), RTRIM(), LPAD(s, n, ch), RPAD(s, n, ch)'
        ],
        snippet: "SELECT UPPER(TRIM(sku)), LPAD(product_id, 6, '0'), CONCAT_WS('-', 'SKU', product_id) FROM product_specs;"
      },
      {
        title: 'Slicing, Searching, Regex & ASCII',
        items: [
          'SUBSTRING() / SUBSTR(), LEFT(s, n), RIGHT(s, n), SPLIT_PART(s, delim, idx)',
          'LENGTH() / LEN() / CHAR_LENGTH(), POSITION(sub IN s), STRPOS(s, sub), INSTR(s, sub), CHARINDEX(sub, s)',
          'REPLACE(), REGEXP_REPLACE(), REGEXP_MATCH(), REGEXP_SUBSTR(), REVERSE(), REPEAT() / REPLICATE(), TRANSLATE(), FORMAT(), ASCII(), CHR() / CHAR().'
        ],
        snippet: "SELECT SPLIT_PART(TRIM(sku), '-', 2), REGEXP_REPLACE(sku, '[0-9]+', '#') FROM product_specs;"
      }
    ]
  },
  math: {
    heading: '4. Numeric & Mathematical Functions',
    summary: 'Rounding modes, logarithms, powers, remainders, bounds, and coordinate trigonometry.',
    sections: [
      {
        title: 'Rounding, Powers & Logarithms',
        items: [
          'ROUND(x, d), CEIL() / CEILING(), FLOOR(), TRUNC() / TRUNCATE(x, d), ABS(), SIGN()',
          'POWER() / POW(), SQRT(), CBRT(), EXP(), LN(), LOG(), LOG10(), LOG2()'
        ],
        snippet: 'SELECT ROUND(weight_kg, 1), CEIL(weight_kg), TRUNCATE(weight_kg, 1), CBRT(27), LOG2(8) FROM product_specs;'
      },
      {
        title: 'Modulo, Random, Comparison & Trig',
        items: [
          'MOD(a, b), DIV(a, b), RAND() / RANDOM(), GREATEST(a, b, ...), LEAST(a, b, ...)',
          'SIN(), COS(), TAN(), ASIN(), ACOS(), ATAN(), ATAN2(y, x), DEGREES(), RADIANS(), PI().'
        ],
        snippet: 'SELECT MOD(stock_quantity, 25), GREATEST(price, 50), DEGREES(ATAN2(latitude, longitude)) FROM products JOIN product_specs ON id = product_id;'
      }
    ]
  },
  datetime: {
    heading: '5. Date & Time Functions',
    summary: 'Extract calendar parts, shift intervals, truncate periods, and parse formatted dates.',
    sections: [
      {
        title: 'Clocks & Component Extraction',
        items: [
          'CURRENT_DATE, CURRENT_TIME, CURRENT_TIMESTAMP, NOW(), GETDATE(), SYSDATE, LOCALTIME',
          'EXTRACT(part FROM ts), DATE_PART(), YEAR(), MONTH(), DAY(), HOUR(), MINUTE(), SECOND(), DAYOFWEEK(), DAYOFYEAR(), WEEK(), QUARTER().'
        ],
        snippet: "SELECT EXTRACT(YEAR FROM event_timestamp), QUARTER(event_timestamp), DAYOFWEEK(event_timestamp) FROM security_audit_logs;"
      },
      {
        title: 'Arithmetic, Boundaries & Formatting',
        items: [
          'DATEADD() / DATE_ADD(), DATEDIFF() / DATE_DIFF(), DATE_SUB(), TIMESTAMPADD(), TIMESTAMPDIFF(), AGE(), INTERVAL',
          'DATE_TRUNC(unit, dt), MAKEDATE(y, doy), MAKETIME(h, m, s), LAST_DAY(), EOMONTH()',
          'TO_DATE(), TO_TIMESTAMP(), DATE_FORMAT(), STR_TO_DATE(), STRFTIME().'
        ],
        snippet: "SELECT DATE_TRUNC('month', order_date), LAST_DAY(order_date), DATE_ADD(order_date, INTERVAL 7 DAY) FROM orders;"
      }
    ]
  },
  conditional: {
    heading: '6. Conditional & NULL-Handling Functions',
    summary: 'Eliminate unexpected NULL propagation and ZeroDivisionError crashes cleanly.',
    sections: [
      {
        title: 'Branching & Fallback Expressions',
        items: [
          'CASE WHEN cond THEN a ELSE b END, IIF(cond, a, b) / IF(cond, a, b), DECODE(expr, k1, v1, ..., def)',
          'COALESCE(a, b, ...), IFNULL(a, b) / ISNULL(a, b) / NVL(a, b), NVL2(val, not_null, is_null)'
        ],
        snippet: "SELECT id, COALESCE(bonus_discount, 0), NVL2(bonus_discount, 'Active', 'None') FROM product_specs;"
      },
      {
        title: 'Zero-Division Protectors',
        items: [
          'NULLIF(a, b) — Returns NULL if a = b (use inside denominators!).',
          'ZEROIFNULL(x) — Replaces NULL with 0.',
          'NULLIFZERO(x) — Turns 0 into NULL cleanly.'
        ],
        snippet: 'SELECT price / NULLIF(bonus_discount, 0) AS ratio FROM products JOIN product_specs ON id = product_id;'
      }
    ]
  },
  casting: {
    heading: '7. Type Conversion & Formatting',
    summary: 'Cast cleanly between text, numeric, and date representations with fault tolerance.',
    sections: [
      {
        title: 'Strict vs Safe Casting',
        items: [
          'CAST(expr AS type), CONVERT(type, expr) — Strict conversion.',
          'TRY_CAST(expr AS type), TRY_CONVERT(), PARSE(expr AS type), TRY_PARSE() — Safe conversion returning NULL on corrupt strings.'
        ],
        snippet: "SELECT product_id, TRY_CAST(raw_price_text AS REAL), TO_NUMBER(raw_price_text), TO_CHAR(1299.5, '$9,999.99') FROM product_specs;"
      }
    ]
  },
  json: {
    heading: '8. JSON & Array Functions',
    summary: 'Build, extract, patch, merge JSON objects and unnest arrays into queryable rows.',
    sections: [
      {
        title: 'JSON Construction, Extraction & Modification',
        items: [
          'Build: JSON_OBJECT(), JSON_ARRAY(), TO_JSON(), JSON_BUILD_OBJECT()',
          'Extract: JSON_EXTRACT(), JSON_VALUE(), JSON_QUERY(), JSON_EXISTS(), JSON_EACH(), JSON_ARRAY_ELEMENTS()',
          'Mutate: JSON_SET(), JSON_INSERT(), JSON_REPLACE(), JSON_REMOVE(), JSON_MERGE()'
        ],
        snippet: "SELECT JSON_VALUE(attributes_json, '$.brand'), JSON_SET(attributes_json, '$.verified', true) FROM product_specs;"
      },
      {
        title: 'Array Manipulation & Unnesting',
        items: [
          'ARRAY_LENGTH(arr), ARRAY_APPEND(arr, val), ARRAY_REMOVE(arr, val), ARRAY_CONTAINS(arr, val)',
          'UNNEST(arr) — Explodes JSON array elements into individual rows.'
        ],
        snippet: "SELECT p.product_id, u.value AS tag FROM product_specs p, UNNEST(p.tags_json) AS u WHERE ARRAY_CONTAINS(p.tags_json, 'wireless') = 1;"
      }
    ]
  },
  security: {
    heading: '9. System, Metadata & Security Functions',
    summary: 'Inspect session identity, mint v4 UUIDs, encode payloads, and hash tokens securely.',
    sections: [
      {
        title: 'Session & Environment Introspection',
        items: [
          'CURRENT_USER, SESSION_USER, SYSTEM_USER',
          'DATABASE() / CURRENT_DATABASE(), SCHEMA() / CURRENT_SCHEMA(), VERSION()'
        ],
        snippet: 'SELECT CURRENT_USER, CURRENT_DATABASE(), CURRENT_SCHEMA(), VERSION();'
      },
      {
        title: 'UUIDs, Encoding & Cryptographic Hashes',
        items: [
          'UUID() / NEWID() / GEN_RANDOM_UUID() — Generate unique 36-char UUIDs.',
          'ENCODE(str, "base64"|"hex"), DECODE(str, "base64"|"hex") — Reversible encoding.',
          'MD5(), SHA1(), SHA2(str, bits) / SHA256(), HASHBYTES(algo, str) — One-way digests.'
        ],
        snippet: "SELECT UUID(), SHA256(raw_token), DECODE(encoded_payload, 'base64') FROM security_audit_logs;"
      }
    ]
  }
};

export default function SqlHandbookModal({ onClose }) {
  const [activeChapter, setActiveChapter] = useState('aggregates');
  const content = CHAPTER_CONTENT[activeChapter];

  return (
    <Modal isOpen={true} onClose={onClose} labelledBy="sql-handbook-title">
      <div className="bg-[#161b22] border border-[#30363d] rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#30363d] bg-[#0d1117] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#58a6ff]/15 text-[#58a6ff] rounded-xl border border-[#58a6ff]/30">
              <BookOpen size={18} />
            </div>
            <div>
              <h2 id="sql-handbook-title" className="text-base font-bold text-white">Complete SQL Functions Reference Handbook</h2>
              <p className="text-xs text-gray-400">All 9 SQL function categories runnable directly in the Studio</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#21262d] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Chapter Switcher Tabs */}
        <div className="flex border-b border-[#30363d] bg-[#0d1117]/60 px-3 overflow-x-auto">
          {CHAPTERS.map(({ id, title, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveChapter(id)}
              className={`flex items-center gap-1.5 px-3 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-all ${
                activeChapter === id
                  ? 'border-[#58a6ff] text-[#58a6ff] bg-[#161b22]'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              <Icon size={13} />
              {title}
            </button>
          ))}
        </div>

        {/* Chapter Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-gray-200">
          <div className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4">
            <h3 className="text-sm font-bold text-white mb-1">{content.heading}</h3>
            <p className="text-xs text-gray-400 leading-relaxed">{content.summary}</p>
          </div>

          {content.sections.map((sec, idx) => (
            <div key={idx} className="bg-[#0d1117] border border-[#30363d] rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#ffa116]">{sec.title}</h4>
              <ul className="space-y-1.5 text-xs text-gray-300">
                {sec.items.map((it, i) => (
                  <li key={i} className="leading-relaxed">• {it}</li>
                ))}
              </ul>
              <pre className="p-3 bg-[#161b22] rounded-lg text-xs font-mono text-[#00b8a3] border border-[#30363d] overflow-x-auto">
                {sec.snippet}
              </pre>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#30363d] bg-[#0d1117] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#238636] hover:bg-[#2ea043] text-white rounded-xl text-xs font-bold transition-all"
          >
            Got it, Back to SQL Practice!
          </button>
        </div>
      </div>
    </Modal>
  );
}

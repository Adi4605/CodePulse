"""
backend/seed_data/sql_study_guides.py — Pedagogical Study Guides for all 9 SQL Function Categories
"""

SQL_STUDY_GUIDES = {
    "Core Aggregates (COUNT, SUM, AVG, MIN, MAX)": {
        "concept_title": "Core Aggregate Functions & Summary Metrics",
        "syntax_template": (
            "SELECT\n"
            "    category,\n"
            "    COUNT(*) AS total_rows,\n"
            "    COUNT(bonus_discount) AS non_null_rows,\n"
            "    ROUND(AVG(price), 2) AS avg_price,\n"
            "    MIN(price) AS min_price,\n"
            "    MAX(price) AS max_price\n"
            "FROM products\n"
            "GROUP BY category;"
        ),
        "core_explanation": (
            "Aggregate functions collapse groups of rows into a single summary value per group:\n"
            "• `COUNT(*)` counts every row (including NULLs), while `COUNT(col)` ignores NULLs.\n"
            "• `SUM()`, `AVG()`, `MIN()`, `MAX()` ignore NULL values automatically during calculation."
        ),
        "visual_diagram": (
            "Category Bucket [Electronics]: prices [49.99, 139.99, 39.99]\n"
            "  COUNT(*) -> 3  |  SUM -> 229.97  |  AVG -> 76.66  |  MIN -> 39.99  |  MAX -> 139.99"
        ),
        "common_pitfalls": [
            "Every non-aggregated column in `SELECT` MUST appear in `GROUP BY`.",
            "Remember `AVG(col)` skips NULL rows; wrap `COALESCE(col, 0)` inside `AVG()` if missing values should count as zero."
        ],
        "warm_up_example": {
            "query": "SELECT category, COUNT(*) AS items, ROUND(AVG(price), 2) AS avg_p FROM products GROUP BY category;",
            "takeaway": "Use `COUNT(*)` for row count and `ROUND(AVG(x), 2)` for clean financial averages."
        }
    },

    "Collection Aggregates (STRING_AGG, ARRAY_AGG, JSON_AGG, LISTAGG)": {
        "concept_title": "Concatenating & Collecting Values Across Rows",
        "syntax_template": (
            "SELECT\n"
            "    category,\n"
            "    STRING_AGG(title, ', ') AS title_list,\n"
            "    ARRAY_AGG(id) AS id_array\n"
            "FROM products\n"
            "GROUP BY category;"
        ),
        "core_explanation": (
            "Instead of returning numeric summaries, collection aggregates roll multiple row values into a single string or array:\n"
            "• PostgreSQL / SQL Server / SQLite 3.44+: `STRING_AGG(col, sep)`\n"
            "• MySQL / SQLite: `GROUP_CONCAT(col, sep)` • Oracle / Snowflake: `LISTAGG(col, sep)`\n"
            "• Array/JSON builders: `ARRAY_AGG(col)` / `JSON_AGG(col)`."
        ),
        "visual_diagram": (
            "Rows: ('Audio', 'Headphones') -> Collection: STRING_AGG -> 'Headphones' | ARRAY_AGG -> [104]"
        ),
        "common_pitfalls": [
            "`NULL` values are skipped by `STRING_AGG` and `LISTAGG`, whereas `JSON_AGG` / `ARRAY_AGG` may preserve NULLs depending on the dialect.",
            "Sort values beforehand in a subquery or `WITHIN GROUP (ORDER BY ...)` for deterministic output."
        ],
        "warm_up_example": {
            "query": "SELECT category, STRING_AGG(title, ' | ') AS catalog FROM products GROUP BY category;",
            "takeaway": "`STRING_AGG`, `GROUP_CONCAT`, and `LISTAGG` turn vertical row lists into readable horizontal summaries."
        }
    },

    "Statistical Aggregates (STDDEV, VARIANCE, MEDIAN, PERCENTILE)": {
        "concept_title": "Statistical Dispersion, Median & Percentiles",
        "syntax_template": (
            "SELECT\n"
            "    ROUND(AVG(price), 2) AS mean_price,\n"
            "    ROUND(STDDEV(price), 2) AS price_stddev,\n"
            "    MEDIAN(price) AS median_price,\n"
            "    PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY price) AS p90_price\n"
            "FROM products;"
        ),
        "core_explanation": (
            "Averages (`AVG`) are easily skewed by outliers. Production analytics relies on spread and percentile functions:\n"
            "• `VARIANCE()` / `VAR()` & `STDDEV()` / `STDEV()` measure how spread out values are from the mean.\n"
            "• `MEDIAN()` finds the true 50th percentile.\n"
            "• `PERCENTILE_CONT(p)` interpolates continuous percentiles, while `PERCENTILE_DISC(p)` picks an exact existing value."
        ),
        "visual_diagram": (
            "Sorted prices: [14.99, 18.50, 24.99, 39.99, 49.99 | 59.99, 89.99, 119.99, 139.99, 299.99]\n"
            "  MEDIAN = (49.99 + 59.99) / 2 = 54.99   |   PERCENTILE_DISC(0.5) = 49.99"
        ),
        "common_pitfalls": [
            "`PERCENTILE_CONT` interpolates between two values (may produce a value not in the table), whereas `PERCENTILE_DISC` always returns an actual value from the column.",
            "Variance returns 0 or NULL when a group has fewer than 2 non-null rows."
        ],
        "warm_up_example": {
            "query": "SELECT MEDIAN(salary) AS med_sal, ROUND(STDDEV(salary), 2) AS spread FROM employees;",
            "takeaway": "Combine `MEDIAN()` with `STDDEV()` to diagnose skewed salary or revenue distributions."
        }
    },

    "Window Ranking (ROW_NUMBER, RANK, DENSE_RANK, NTILE, PERCENT_RANK, CUME_DIST)": {
        "concept_title": "Analytic Window Rankings & Relative Position",
        "syntax_template": (
            "SELECT\n"
            "    name,\n"
            "    department_id,\n"
            "    salary,\n"
            "    ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rn,\n"
            "    DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS drnk,\n"
            "    NTILE(4) OVER (ORDER BY salary DESC) AS quartile\n"
            "FROM employees;"
        ),
        "core_explanation": (
            "Ranking window functions number rows within partitions without collapsing rows:\n"
            "• `ROW_NUMBER()`: unique sequence 1, 2, 3, 4 (breaks ties arbitrarily)\n"
            "• `RANK()`: ties share rank with gaps (1, 2, 2, 4)\n"
            "• `DENSE_RANK()`: ties share rank with NO gaps (1, 2, 2, 3)\n"
            "• `NTILE(n)`: splits ordered rows into `n` nearly equal buckets\n"
            "• `PERCENT_RANK()` `(rank-1)/(N-1)` & `CUME_DIST()` fraction of rows `<=` current."
        ),
        "visual_diagram": (
            "Salaries [100, 90, 90, 80]:\n"
            "  ROW_NUMBER: 1, 2, 3, 4\n"
            "  RANK:       1, 2, 2, 4\n"
            "  DENSE_RANK: 1, 2, 2, 3"
        ),
        "common_pitfalls": [
            "Window functions execute AFTER `WHERE` and `GROUP BY`. Wrap them inside a CTE (`WITH Ranked AS (...)`) before filtering `WHERE rnk <= 3`."
        ],
        "warm_up_example": {
            "query": "SELECT name, salary, RANK() OVER (ORDER BY salary DESC) AS rnk, ROUND(CUME_DIST() OVER (ORDER BY salary), 2) AS cdf FROM employees;",
            "takeaway": "Use `DENSE_RANK()` for top-N salaries without skipping ranks on ties."
        }
    },

    "Window Offsets & Running Frames (LAG, LEAD, FIRST_VALUE, LAST_VALUE, NTH_VALUE, OVER)": {
        "concept_title": "Cross-Row Lookups & Running Window Frames",
        "syntax_template": (
            "SELECT\n"
            "    order_date,\n"
            "    total_amount,\n"
            "    LAG(total_amount) OVER (ORDER BY order_date) AS prev_amt,\n"
            "    LEAD(total_amount) OVER (ORDER BY order_date) AS next_amt,\n"
            "    SUM(total_amount) OVER (ORDER BY order_date) AS running_sum\n"
            "FROM orders;"
        ),
        "core_explanation": (
            "Offset and framed window functions analyze neighbor rows and cumulative frames:\n"
            "• `LAG(col, offset, default)` peeks backward; `LEAD(col, offset, default)` peeks forward.\n"
            "• `FIRST_VALUE()`, `LAST_VALUE()`, `NTH_VALUE(col, n)` return boundary or Nth values in the window frame.\n"
            "• `SUM() OVER (...)`, `AVG() OVER (...)`, `COUNT() OVER (...)`, `MIN()/MAX() OVER (...)` compute running or partitioned stats."
        ),
        "visual_diagram": (
            "Row[i]: LAG <--- [Current Row] ---> LEAD\n"
            "Frame trap for LAST_VALUE: default frame ends at CURRENT ROW!\n"
            "Fix: ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING"
        ),
        "common_pitfalls": [
            "`LAST_VALUE()` & `NTH_VALUE()` default window frame stops at `CURRENT ROW`, returning the current row unless you specify `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`."
        ],
        "warm_up_example": {
            "query": "SELECT id, customer_id, order_date, LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date) AS prev_order FROM orders;",
            "takeaway": "Always partition by entity (e.g. `customer_id`) when comparing consecutive events per user."
        }
    },

    "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)": {
        "concept_title": "String Normalization, Slicing, Searching & Regex",
        "syntax_template": (
            "SELECT\n"
            "    UPPER(TRIM(sku)) AS clean_sku,\n"
            "    SPLIT_PART(TRIM(sku), '-', 2) AS product_num,\n"
            "    LPAD(product_id, 5, '0') AS padded_id,\n"
            "    REGEXP_REPLACE(sku, '[^A-Za-z0-9-]', '') AS sanitized\n"
            "FROM product_specs;"
        ),
        "core_explanation": (
            "Real-world text pipelines sanitize messy user/SKU inputs with five string toolkits:\n"
            "1. Join & Case: `CONCAT()`, `CONCAT_WS()`, `UPPER()`/`UCASE()`, `LOWER()`/`LCASE()`, `INITCAP()`\n"
            "2. Trim & Pad: `TRIM()`, `LTRIM()`, `RTRIM()`, `LPAD()`, `RPAD()`\n"
            "3. Slice & Split: `SUBSTRING()`/`SUBSTR()`, `LEFT()`, `RIGHT()`, `SPLIT_PART()`\n"
            "4. Measure & Search: `LENGTH()`/`LEN()`/`CHAR_LENGTH()`, `POSITION()`, `STRPOS()`, `INSTR()`, `CHARINDEX()`\n"
            "5. Replace & Regex & ASCII: `REPLACE()`, `REGEXP_REPLACE()`, `REGEXP_MATCH()`, `REGEXP_SUBSTR()`, `REVERSE()`, `REPEAT()`/`REPLICATE()`, `TRANSLATE()`, `FORMAT()`, `ASCII()`, `CHR()`/`CHAR()`."
        ),
        "visual_diagram": (
            "'  elec-101-us  ' -> TRIM -> 'elec-101-us' -> SPLIT_PART(..., '-', 2) -> '101' -> LPAD(..., 5, '0') -> '00101'"
        ),
        "common_pitfalls": [
            "SQL string positions in `SUBSTR`, `INSTR`, `STRPOS`, `POSITION`, `CHARINDEX`, and `SPLIT_PART` are 1-indexed (not 0-indexed like Python!).",
            "In `REGEXP_REPLACE`, remember to `TRIM()` surrounding whitespace before extracting structured tokens."
        ],
        "warm_up_example": {
            "query": "SELECT CONCAT_WS(' - ', UPPER(TRIM(sku)), INITCAP(title)) FROM product_specs ps JOIN products p ON ps.product_id = p.id;",
            "takeaway": "`CONCAT_WS(sep, ...)` inserts a separator automatically between arguments while skipping NULLs."
        }
    },

    "Numeric, Math & Trigonometry (ROUND, CEIL, POWER, LOG, MOD, ATAN2, GREATEST)": {
        "concept_title": "Mathematical Precision, Scaling & Geospatial Trig",
        "syntax_template": (
            "SELECT\n"
            "    ROUND(weight_kg, 1) AS rounded_kg,\n"
            "    CEIL(weight_kg) AS billed_kg,\n"
            "    POWER(weight_kg, 2) AS sq_val,\n"
            "    MOD(id, 3) AS shard_bucket,\n"
            "    GREATEST(price, 50.0) AS floor_price\n"
            "FROM products;"
        ),
        "core_explanation": (
            "• Rounding: `ROUND(x, d)`, `CEIL()`/`CEILING()`, `FLOOR()`, `TRUNC()`/`TRUNCATE()`\n"
            "• Roots/Powers/Logs: `ABS()`, `SIGN()`, `POWER()`/`POW()`, `SQRT()`, `CBRT()`, `EXP()`, `LN()`, `LOG()`, `LOG10()`, `LOG2()`\n"
            "• Remainder & Bounds: `MOD(a, b)`, `DIV(a, b)`, `RAND()`/`RANDOM()`, `GREATEST()`, `LEAST()`\n"
            "• Trigonometry: `SIN()`, `COS()`, `TAN()`, `ASIN()`, `ACOS()`, `ATAN()`, `ATAN2()`, `DEGREES()`, `RADIANS()`, `PI()`."
        ),
        "visual_diagram": (
            "x = 4.65:  ROUND(4.65, 1) -> 4.7  |  CEIL -> 5  |  FLOOR -> 4  |  TRUNC(4.65, 1) -> 4.6"
        ),
        "common_pitfalls": [
            "`TRUNC()` drops decimal digits toward zero (never rounds up), whereas `FLOOR()` rounds toward negative infinity.",
            "Trigonometric functions expect **radians**, not degrees! Always convert with `RADIANS(deg)` first."
        ],
        "warm_up_example": {
            "query": "SELECT id, DEGREES(ATAN2(latitude, longitude)) AS bearing_deg FROM product_specs;",
            "takeaway": "`ATAN2(y, x)` handles all four quadrants safely without division-by-zero errors."
        }
    },

    "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)": {
        "concept_title": "Temporal Extraction, Arithmetic & Formatting",
        "syntax_template": (
            "SELECT\n"
            "    order_date,\n"
            "    EXTRACT(YEAR FROM order_date) AS yr,\n"
            "    DATE_TRUNC('month', order_date) AS month_start,\n"
            "    LAST_DAY(order_date) AS month_end,\n"
            "    DATE_ADD(order_date, INTERVAL 7 DAY) AS plus_7d\n"
            "FROM orders;"
        ),
        "core_explanation": (
            "Date & Time tooling breaks into 5 operations:\n"
            "1. Clock: `CURRENT_DATE`, `CURRENT_TIME`, `CURRENT_TIMESTAMP`, `NOW()`, `GETDATE()`, `SYSDATE`, `LOCALTIME`\n"
            "2. Parts: `EXTRACT()`, `DATE_PART()`, `YEAR()`, `MONTH()`, `DAY()`, `HOUR()`, `MINUTE()`, `SECOND()`, `DAYOFWEEK()`, `DAYOFYEAR()`, `WEEK()`, `QUARTER()`\n"
            "3. Arithmetic: `DATEADD()`/`DATE_ADD()`, `DATEDIFF()`/`DATE_DIFF()`, `DATE_SUB()`, `TIMESTAMPADD()`, `TIMESTAMPDIFF()`, `AGE()`, `INTERVAL`\n"
            "4. Boundaries: `DATE_TRUNC()`, `MAKEDATE()`, `MAKETIME()`, `LAST_DAY()`, `EOMONTH()`\n"
            "5. Parse & Format: `TO_DATE()`, `TO_TIMESTAMP()`, `DATE_FORMAT()`, `STR_TO_DATE()`, `STRFTIME()`."
        ),
        "visual_diagram": (
            "'2024-02-15' --> DATE_TRUNC('month') -> '2024-02-01'\n"
            "'2024-02-15' --> LAST_DAY()          -> '2024-02-29' (Leap Year aware!)"
        ),
        "common_pitfalls": [
            "`DATEDIFF(d1, d2)` parameter order varies between MySQL (end, start) and SQL Server (`DATEDIFF(day, start, end)`). Check argument sign!",
            "Avoid formatting dates to strings inside `WHERE` filters when range comparisons (`>= '2024-01-01'`) can leverage indexes."
        ],
        "warm_up_example": {
            "query": "SELECT id, QUARTER(order_date) AS qtr, EOMONTH(order_date) AS billing_close FROM orders;",
            "takeaway": "`DATE_TRUNC('month', dt)` and `EOMONTH(dt)` cleanly align arbitrary event timestamps to reporting cycles."
        }
    },

    "Conditional & NULL-Handling (CASE, COALESCE, NULLIF, NVL, IIF, DECODE)": {
        "concept_title": "Defensive NULL Handling & Branching Logic",
        "syntax_template": (
            "SELECT\n"
            "    product_id,\n"
            "    COALESCE(bonus_discount, 0) AS effective_discount,\n"
            "    NULLIF(bonus_discount, 0) AS non_zero_discount,\n"
            "    CASE WHEN bonus_discount >= 10 THEN 'High' ELSE 'Standard' END AS tier\n"
            "FROM product_specs;"
        ),
        "core_explanation": (
            "SQL protects pipelines against missing data and zero-division errors using:\n"
            "• Multi-branching: `CASE WHEN ... THEN ... ELSE ... END`, `IIF()`/`IF()`, Oracle `DECODE(expr, k1, v1, ..., default)`\n"
            "• Null Fallbacks: `COALESCE(a, b, ...)` (ANSI standard, accepts N args), `IFNULL()`, `ISNULL()`, `NVL()`, `NVL2(val, if_not_null, if_null)`\n"
            "• Zero Safety: `NULLIF(a, b)` returns NULL when `a = b` (prevents ZeroDivisionError in `x / NULLIF(denom, 0)`!), `ZEROIFNULL()`, `NULLIFZERO()`."
        ),
        "visual_diagram": (
            "Zero Division Guard:  total / NULLIF(discount, 0) --> if discount=0, returns NULL instead of crashing!"
        ),
        "common_pitfalls": [
            "`NVL` / `IFNULL` only take 2 arguments, whereas `COALESCE` is ANSI-standard and checks N arguments left-to-right.",
            "Putting `x / NULLIF(y, 0)` without outer `COALESCE(..., 0)` yields `NULL` when `y = 0`."
        ],
        "warm_up_example": {
            "query": "SELECT product_id, NVL2(bonus_discount, 'Has Promo Field', 'Missing') AS status, ZEROIFNULL(bonus_discount) AS safe_val FROM product_specs;",
            "takeaway": "`ZEROIFNULL` + `NULLIFZERO` act as inverse safety toggles for numeric analytics."
        }
    },

    "Type Conversion & Formatting (CAST, CONVERT, TRY_CAST, TO_CHAR, TO_NUMBER)": {
        "concept_title": "Strict vs Fault-Tolerant Casting & Number Formatting",
        "syntax_template": (
            "SELECT\n"
            "    product_id,\n"
            "    raw_price_text,\n"
            "    TRY_CAST(raw_price_text AS REAL) AS safe_casted,\n"
            "    TO_NUMBER(raw_price_text) AS parsed_num\n"
            "FROM product_specs;"
        ),
        "core_explanation": (
            "ETL and API ingestion frequently store numbers/dates as dirty strings:\n"
            "• Standard strict conversion: `CAST(expr AS type)` & `CONVERT(type, expr)` (throws errors on bad strings!).\n"
            "• Safe conversion: `TRY_CAST(expr AS type)`, `TRY_CONVERT()`, `TRY_PARSE()` return `NULL` instead of crashing the whole query when encountering `'INVALID'`!\n"
            "• Formatted parsing/printing: `TO_NUMBER('$1,299.50')` strips symbols; `TO_CHAR(1299.5, '$9,999.99')` outputs currency/date text; `PARSE()` parses formatted values."
        ),
        "visual_diagram": (
            "'INVALID' --> CAST('INVALID' AS INT)      ==> ERROR!\n"
            "'INVALID' --> TRY_CAST('INVALID' AS INT)  ==> NULL (Pipeline stays alive!)"
        ),
        "common_pitfalls": [
            "Using `CAST()` directly on uncleaned string columns fails the entire query on the first malformed row. Use `TRY_CAST` or `TO_NUMBER` in staging layers."
        ],
        "warm_up_example": {
            "query": "SELECT product_id, TO_CHAR(ROUND(TO_NUMBER(raw_price_text), 2), '$9,999.99') AS formatted FROM product_specs WHERE raw_price_text IS NOT NULL;",
            "takeaway": "Combine `TO_NUMBER()` + `COALESCE()` to turn messy string price columns into reliable math."
        }
    },

    "JSON & Array Functions (JSON_OBJECT, JSON_VALUE, JSON_SET, UNNEST, ARRAY_LENGTH)": {
        "concept_title": "Semi-Structured JSON Querying, Mutation & Arrays",
        "syntax_template": (
            "SELECT\n"
            "    product_id,\n"
            "    JSON_VALUE(attributes_json, '$.brand') AS brand,\n"
            "    JSON_VALUE(attributes_json, '$.specs.color') AS color,\n"
            "    ARRAY_LENGTH(tags_json) AS tag_count\n"
            "FROM product_specs;"
        ),
        "core_explanation": (
            "Modern databases store nested metadata in JSON & Array columns:\n"
            "• Build: `JSON_OBJECT()`, `JSON_ARRAY()`, `TO_JSON()`, `JSON_BUILD_OBJECT()`\n"
            "• Query: `JSON_EXTRACT()`, `JSON_VALUE()` (scalars), `JSON_QUERY()` (sub-objects/arrays), `JSON_EXISTS()`, `JSON_EACH()`, `JSON_ARRAY_ELEMENTS()`\n"
            "• Mutate: `JSON_SET()` (insert or update), `JSON_INSERT()` (insert only if missing), `JSON_REPLACE()` (update only if existing), `JSON_REMOVE()`, `JSON_MERGE()`\n"
            "• Arrays: `ARRAY_LENGTH()`, `UNNEST()`, `ARRAY_APPEND()`, `ARRAY_REMOVE()`, `ARRAY_CONTAINS()`."
        ),
        "visual_diagram": (
            "tags_json: '[\"audio\",\"anc\"]'\n"
            "  ARRAY_CONTAINS(tags_json, 'anc') -> 1\n"
            "  FROM product_specs, UNNEST(tags_json) AS u -> Explodes into 2 separate rows!"
        ),
        "common_pitfalls": [
            "`JSON_INSERT` ignores keys that already exist, `JSON_REPLACE` ignores keys that don't exist, and `JSON_SET` handles both (upsert).",
            "`UNNEST()` / `JSON_EACH()` multiplies row counts — aggregate back or filter carefully when joining."
        ],
        "warm_up_example": {
            "query": "SELECT p.product_id, u.value AS tag FROM product_specs p, UNNEST(p.tags_json) AS u;",
            "takeaway": "`UNNEST()` pivots JSON arrays into relational rows ready for `GROUP BY`."
        }
    },

    "System, Metadata & Security (CURRENT_USER, UUID, MD5, SHA256, ENCODE)": {
        "concept_title": "Environment Introspection, UUIDs & Cryptographic Hashing",
        "syntax_template": (
            "SELECT\n"
            "    CURRENT_USER AS actor,\n"
            "    CURRENT_DATABASE() AS db_name,\n"
            "    UUID() AS trace_id,\n"
            "    SHA256(raw_token) AS token_digest,\n"
            "    DECODE(encoded_payload, 'base64') AS plain_payload\n"
            "FROM security_audit_logs;"
        ),
        "core_explanation": (
            "Security & observability queries rely on runtime metadata, unique identifiers, and hashing:\n"
            "• Environment: `CURRENT_USER`, `SESSION_USER`, `SYSTEM_USER`, `DATABASE()`/`CURRENT_DATABASE()`, `SCHEMA()`/`CURRENT_SCHEMA()`, `VERSION()`\n"
            "• IDs: `UUID()`, `NEWID()`, `GEN_RANDOM_UUID()` generate globally unique 36-char v4 UUIDs\n"
            "• Crypto & Encoding: `MD5()`, `SHA1()`, `SHA2()`/`SHA256()`, `HASHBYTES()`, `ENCODE(str, 'base64'|'hex')`, `DECODE(str, 'base64'|'hex')`."
        ),
        "visual_diagram": (
            "'sess_sarah_001' --> SHA256() --> 64-char one-way hex digest (safe to store in audit logs)\n"
            "'cm9sZT1hZG1pbg==' --> DECODE(..., 'base64') --> 'role=admin' (reversible encoding)"
        ),
        "common_pitfalls": [
            "**Encoding is NOT encryption!** `ENCODE`/`DECODE` (Base64/Hex) can be trivially reversed by anyone; always use `SHA256()` / `SHA2()` / `HASHBYTES('SHA2_256', ...)` for sensitive tokens.",
            "`MD5()` and `SHA1()` are deprecated for cryptographic security due to collision attacks—prefer `SHA256()` for PII tokenization."
        ],
        "warm_up_example": {
            "query": "SELECT id, SHA256(raw_token) AS digest, DECODE(encoded_payload, 'base64') AS decoded FROM security_audit_logs;",
            "takeaway": "Combine `SHA256` for token anonymization with `ENCODE`/`DECODE` for transport serialization."
        }
    }
}

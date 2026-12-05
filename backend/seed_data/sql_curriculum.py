"""
backend/seed_data/sql_curriculum.py — Complete 9-Category SQL Functions Mastery Curriculum
Covers all Aggregate, Window, String, Numeric/Math, Date/Time, Conditional/NULL,
Type Conversion, JSON/Array, and System/Metadata/Security SQL functions.
"""
from seed_data.sql_study_guides import SQL_STUDY_GUIDES

SQL_CURRICULUM = [
    # =========================================================================
    # PHASE 1: AGGREGATE FUNCTIONS
    # COUNT(), COUNT(*), SUM(), AVG(), MIN(), MAX(), STRING_AGG(), GROUP_CONCAT(),
    # LISTAGG(), ARRAY_AGG(), JSON_AGG(), STDDEV()/STDEV(), VARIANCE()/VAR(),
    # MEDIAN(), PERCENTILE_CONT(), PERCENTILE_DISC()
    # =========================================================================
    {
        "id": "sql_f001",
        "title": "Core Category Inventory Summary (COUNT, SUM, AVG, MIN, MAX)",
        "phase": 1,
        "phase_name": "Phase 1: Aggregate Functions",
        "difficulty": "Easy",
        "pattern": "Core Aggregates (COUNT, SUM, AVG, MIN, MAX)",
        "functions_covered": ["COUNT()", "COUNT(*)", "SUM()", "AVG()", "MIN()", "MAX()"],
        "task_description": "Before the holiday sale, the merchandising lead wants a category-level snapshot joining `products` with `product_specs` by product ID.\n\nSummarize each `category` with:\n• `total_products`: total number of products listed\n• `promo_eligible`: count of products that actually have a `bonus_discount` configured (skip missing values)\n• `total_stock`: combined inventory units on hand\n• `avg_price`: average item price (2 decimal places)\n• `min_price`: lowest price in the category\n• `max_price`: highest price in the category\n\nSort by highest `total_products` first, then `category` A–Z.",
        "business_context": "Inventory analysts compare total row counts vs non-null promo counts alongside min, max, and average category prices.",
        "explanation_30sec": "`COUNT(*)` counts every row in a group while `COUNT(col)` counts non-null values. Combine with `SUM()`, `AVG()`, `MIN()`, and `MAX()` inside `GROUP BY`.",
        "tables_used": ["products", "product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nGROUP BY p.category\nORDER BY total_products DESC, p.category ASC;\n",
        "optimal_solution": "SELECT\n    p.category,\n    COUNT(*) AS total_products,\n    COUNT(ps.bonus_discount) AS promo_eligible,\n    SUM(p.stock_quantity) AS total_stock,\n    ROUND(AVG(p.price), 2) AS avg_price,\n    MIN(p.price) AS min_price,\n    MAX(p.price) AS max_price\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nGROUP BY p.category\nORDER BY total_products DESC, p.category ASC;",
        "hints": [
            "`COUNT(ps.bonus_discount)` skips NULL values automatically.",
            "Remember to include `p.category` in `GROUP BY`."
        ]
    },
    {
        "id": "sql_f002",
        "title": "Rollup Product Catalog Lists (STRING_AGG, GROUP_CONCAT, LISTAGG, ARRAY_AGG, JSON_AGG)",
        "phase": 1,
        "phase_name": "Phase 1: Aggregate Functions",
        "difficulty": "Medium",
        "pattern": "Collection Aggregates (STRING_AGG, ARRAY_AGG, JSON_AGG, LISTAGG)",
        "functions_covered": ["STRING_AGG()", "GROUP_CONCAT()", "LISTAGG()", "ARRAY_AGG()", "JSON_AGG()"],
        "task_description": "Your catalog API team wants to compress `products` into one compact summary row per `category` (collecting values in ascending product `id` order).\n\nGroup by `category` and build:\n• `titles_str`: product titles joined by `' | '`\n• `ids_listagg`: product IDs joined by commas (using list aggregation)\n• `ids_group_concat`: product IDs joined by semicolons (using group concatenation)\n• `id_array`: product IDs collected as an array\n• `price_json`: prices collected as a JSON array\n\nSort results by `category` A–Z.",
        "business_context": "Reporting APIs often bundle multiple rows from a category into comma/pipe strings or JSON arrays in a single row.",
        "explanation_30sec": "`STRING_AGG`, `GROUP_CONCAT`, and `LISTAGG` concatenate text values across rows; `ARRAY_AGG` and `JSON_AGG` build JSON arrays.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM (SELECT * FROM products ORDER BY id)\nGROUP BY category\nORDER BY category ASC;\n",
        "optimal_solution": "SELECT\n    category,\n    STRING_AGG(title, ' | ') AS titles_str,\n    LISTAGG(id, ',') AS ids_listagg,\n    GROUP_CONCAT(id, ';') AS ids_group_concat,\n    ARRAY_AGG(id) AS id_array,\n    JSON_AGG(price) AS price_json\nFROM (SELECT * FROM products ORDER BY id)\nGROUP BY category\nORDER BY category ASC;",
        "hints": [
            "Wrap `SELECT * FROM products ORDER BY id` as a subquery so concatenation happens in deterministic ID order.",
            "Notice how `STRING_AGG`, `LISTAGG`, and `GROUP_CONCAT` handle delimiter strings identically here."
        ]
    },
    {
        "id": "sql_f003",
        "title": "Salary Dispersion & Variance Audit (STDDEV, STDEV, VARIANCE, VAR)",
        "phase": 1,
        "phase_name": "Phase 1: Aggregate Functions",
        "difficulty": "Medium",
        "pattern": "Statistical Aggregates (STDDEV, VARIANCE, MEDIAN, PERCENTILE)",
        "functions_covered": ["STDDEV()", "STDEV()", "VARIANCE()", "VAR()"],
        "task_description": "Compensation analysts are auditing whether pay bands within any team in `departments` and `employees` vary wildly.\n\nJoin both tables, group by department name as `department_name`, and report (all rounded to 2 decimals):\n• `avg_salary`: mean departmental salary\n• `salary_stddev`: standard deviation (`STDDEV`)\n• `salary_stdev_alias`: T-SQL style standard deviation (`STDEV`)\n• `salary_variance`: pay variance (`VARIANCE`)\n• `salary_var_alias`: T-SQL style variance (`VAR`)\n\nOrder from the widest `salary_stddev` spread down to the tightest.",
        "business_context": "HR Compensation uses standard deviation and variance to spot departments with unusually wide pay bands.",
        "explanation_30sec": "`VARIANCE()` / `VAR()` measures average squared spread from the mean; `STDDEV()` / `STDEV()` is its square root in salary units.",
        "tables_used": ["departments", "employees"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM departments d\nJOIN employees e ON d.id = e.department_id\nGROUP BY d.name\nORDER BY salary_stddev DESC;\n",
        "optimal_solution": "SELECT\n    d.name AS department_name,\n    ROUND(AVG(e.salary), 2) AS avg_salary,\n    ROUND(STDDEV(e.salary), 2) AS salary_stddev,\n    ROUND(STDEV(e.salary), 2) AS salary_stdev_alias,\n    ROUND(VARIANCE(e.salary), 2) AS salary_variance,\n    ROUND(VAR(e.salary), 2) AS salary_var_alias\nFROM departments d\nJOIN employees e ON d.id = e.department_id\nGROUP BY d.name\nORDER BY salary_stddev DESC;",
        "hints": [
            "`STDDEV()` is standard PostgreSQL/MySQL naming while `STDEV()` / `VAR()` come from T-SQL.",
            "Sort by `salary_stddev DESC` to place the widest pay spread first."
        ]
    },
    {
        "id": "sql_f004",
        "title": "Median & Percentile Order Benchmarks (MEDIAN, PERCENTILE_CONT, PERCENTILE_DISC)",
        "phase": 1,
        "phase_name": "Phase 1: Aggregate Functions",
        "difficulty": "Hard",
        "pattern": "Statistical Aggregates (STDDEV, VARIANCE, MEDIAN, PERCENTILE)",
        "functions_covered": ["MEDIAN()", "PERCENTILE_CONT()", "PERCENTILE_DISC()"],
        "task_description": "Executive finance suspects a few massive corporate baskets in `orders` are pulling up our average order size.\n\nLooking only at completed orders, produce a single benchmark row (rounded to 2 decimals) showing:\n• `avg_order`: simple arithmetic mean of order total\n• `median_order`: exact middle order amount\n• `p75_continuous`: interpolated 75th percentile basket value\n• `p75_discrete`: discrete 75th percentile snapped to an actual order value",
        "business_context": "Product analytics contrasts exact median and interpolated continuous vs discrete 75th percentile basket sizes.",
        "explanation_30sec": "`MEDIAN()` equals `PERCENTILE_CONT(0.5)`. `PERCENTILE_CONT` interpolates linearly between neighbors; `PERCENTILE_DISC` snaps to an actual value.",
        "tables_used": ["orders"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM orders\nWHERE status = 'completed';\n",
        "optimal_solution": "SELECT\n    ROUND(AVG(total_amount), 2) AS avg_order,\n    ROUND(MEDIAN(total_amount), 2) AS median_order,\n    ROUND(PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY total_amount), 2) AS p75_continuous,\n    ROUND(PERCENTILE_DISC(0.75) WITHIN GROUP (ORDER BY total_amount), 2) AS p75_discrete\nFROM orders\nWHERE status = 'completed';",
        "hints": [
            "Filter `WHERE status = 'completed'` first.",
            "Both ANSI `WITHIN GROUP (ORDER BY total_amount)` and `MEDIAN(total_amount)` work natively here."
        ]
    },

    # =========================================================================
    # PHASE 2: WINDOW (ANALYTIC) FUNCTIONS
    # ROW_NUMBER(), RANK(), DENSE_RANK(), NTILE(), PERCENT_RANK(), CUME_DIST(),
    # LAG(), LEAD(), FIRST_VALUE(), LAST_VALUE(), NTH_VALUE(),
    # SUM() OVER(), AVG() OVER(), COUNT() OVER(), MIN() OVER(), MAX() OVER()
    # =========================================================================
    {
        "id": "sql_f005",
        "title": "Department Pay Leaderboard (ROW_NUMBER, RANK, DENSE_RANK)",
        "phase": 2,
        "phase_name": "Phase 2: Window (Analytic) Functions",
        "difficulty": "Medium",
        "pattern": "Window Ranking (ROW_NUMBER, RANK, DENSE_RANK, NTILE, PERCENT_RANK, CUME_DIST)",
        "functions_covered": ["ROW_NUMBER()", "RANK()", "DENSE_RANK()"],
        "task_description": "Storefront designers want multiple ranking badges for our `products` catalog without collapsing rows into groups.\n\nReturn `id`, `title`, `category`, and `price`, plus three rankings ordered from highest price down:\n• `row_num`: strictly unique sequence inside each category\n• `cat_rank`: within-category price rank that leaves gaps after ties\n• `global_dense_rank`: storewide price rank with zero gaps on ties\n\nSort by `global_dense_rank` ascending, then `id` ascending.",
        "business_context": "Catalog merchandising compares sequential numbering vs tie-aware ranking within categories and across the whole store.",
        "explanation_30sec": "`ROW_NUMBER()` assigns unique numbers `1..N`, `RANK()` leaves gaps on ties, and `DENSE_RANK()` has zero gaps on ties.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY global_dense_rank ASC, id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    title,\n    category,\n    price,\n    ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC) AS row_num,\n    RANK() OVER (PARTITION BY category ORDER BY price DESC) AS cat_rank,\n    DENSE_RANK() OVER (ORDER BY price DESC) AS global_dense_rank\nFROM products\nORDER BY global_dense_rank ASC, id ASC;",
        "hints": [
            "`PARTITION BY category` resets counters for each product category.",
            "Omitting `PARTITION BY` computes rank across the entire table."
        ]
    },
    {
        "id": "sql_f006",
        "title": "Employee Salary Quartiles & Percentiles (NTILE, PERCENT_RANK, CUME_DIST)",
        "phase": 2,
        "phase_name": "Phase 2: Window (Analytic) Functions",
        "difficulty": "Hard",
        "pattern": "Window Ranking (ROW_NUMBER, RANK, DENSE_RANK, NTILE, PERCENT_RANK, CUME_DIST)",
        "functions_covered": ["NTILE()", "PERCENT_RANK()", "CUME_DIST()"],
        "task_description": "People Ops is preparing an annual pay equity review across `employees` ordered from lowest salary upward.\n\nFor each person, return `name`, `salary`, and:\n• `quartile`: divide everyone into 4 equal salary tiers (breaking salary ties by lower `id`)\n• `pct_rank`: relative percentage standing from `0.0` to `1.0` (2 decimals)\n• `cume_dist`: cumulative fraction of employees earning at or below their salary (2 decimals)\n\nSort by `salary` ascending, then `id` ascending.",
        "business_context": "Compensation teams compute exact cumulative distribution and salary quartiles to verify equitable pay positioning.",
        "explanation_30sec": "`NTILE(4)` splits ordered rows into 4 buckets; `PERCENT_RANK()` computes `(rank - 1)/(total - 1)`; `CUME_DIST()` gives the fraction of rows `<=` current.",
        "tables_used": ["employees"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM employees\nORDER BY salary ASC, id ASC;\n",
        "optimal_solution": "SELECT\n    name,\n    salary,\n    NTILE(4) OVER (ORDER BY salary ASC, id ASC) AS quartile,\n    ROUND(PERCENT_RANK() OVER (ORDER BY salary ASC), 2) AS pct_rank,\n    ROUND(CUME_DIST() OVER (ORDER BY salary ASC), 2) AS cume_dist\nFROM employees\nORDER BY salary ASC, id ASC;",
        "hints": [
            "Notice `PERCENT_RANK()` starts at `0.0` for the lowest salary while `CUME_DIST()` starts at `1/N` (`0.1` for 10 employees)."
        ]
    },
    {
        "id": "sql_f007",
        "title": "Customer Order Timeline & Milestones (LAG, LEAD, FIRST_VALUE, LAST_VALUE, NTH_VALUE)",
        "phase": 2,
        "phase_name": "Phase 2: Window (Analytic) Functions",
        "difficulty": "Hard",
        "pattern": "Window Offsets & Running Frames (LAG, LEAD, FIRST_VALUE, LAST_VALUE, NTH_VALUE, OVER)",
        "functions_covered": ["LAG()", "LEAD()", "FIRST_VALUE()", "LAST_VALUE()", "NTH_VALUE()"],
        "task_description": "Customer #1 is a loyal VIP whose spending trajectory in `orders` is being featured in a retention case study.\n\nInspect only customer `1`'s `'completed'` orders chronologically by `order_date`. Return `id` as `order_id`, `order_date`, `total_amount`, plus:\n• `prev_amount`: spending on their prior order\n• `next_amount`: spending on their following order\n• `first_order_amt`: how much they spent on their very first order\n• `last_order_amt`: how much they spent on their most recent order overall\n• `second_order_amt`: how much they spent on their second order milestone\n\nSort chronologically by `order_date`.",
        "business_context": "Retention analysts inspect each customer's previous, next, first, latest, and milestone orders side-by-side.",
        "explanation_30sec": "Always include `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` for `LAST_VALUE` and `NTH_VALUE` so the frame covers the whole partition!",
        "tables_used": ["orders"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM orders\nWHERE customer_id = 1 AND status = 'completed'\nORDER BY order_date ASC;\n",
        "optimal_solution": "SELECT\n    id AS order_id,\n    order_date,\n    total_amount,\n    LAG(total_amount) OVER (ORDER BY order_date) AS prev_amount,\n    LEAD(total_amount) OVER (ORDER BY order_date) AS next_amount,\n    FIRST_VALUE(total_amount) OVER (ORDER BY order_date) AS first_order_amt,\n    LAST_VALUE(total_amount) OVER (ORDER BY order_date ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_order_amt,\n    NTH_VALUE(total_amount, 2) OVER (ORDER BY order_date ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS second_order_amt\nFROM orders\nWHERE customer_id = 1 AND status = 'completed'\nORDER BY order_date ASC;",
        "hints": [
            "Without `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, `LAST_VALUE` stops at the current row."
        ]
    },
    {
        "id": "sql_f008",
        "title": "Running Metrics & Department Benchmarks (SUM/AVG/COUNT/MIN/MAX OVER)",
        "phase": 2,
        "phase_name": "Phase 2: Window (Analytic) Functions",
        "difficulty": "Medium",
        "pattern": "Window Offsets & Running Frames (LAG, LEAD, FIRST_VALUE, LAST_VALUE, NTH_VALUE, OVER)",
        "functions_covered": ["SUM() OVER()", "AVG() OVER()", "COUNT() OVER()", "MIN() OVER()", "MAX() OVER()"],
        "task_description": "Managers want a team compensation sheet from `employees` showing how each person's pay compares with their department's totals — keeping every employee row visible.\n\nReturn `id`, `name`, `department_id`, `salary`, and across each employee's department:\n• `dept_payroll`: combined salary budget\n• `dept_avg`: average department salary (2 decimals)\n• `dept_size`: total headcount\n• `dept_min`: lowest salary on the team\n• `dept_max`: highest salary on the team\n\nOrder by `id` ascending.",
        "business_context": "HR dashboards display each employee row alongside departmental payroll total, average, headcount, floor, and ceiling.",
        "explanation_30sec": "Adding `OVER (PARTITION BY col)` turns any standard aggregate (`SUM`, `AVG`, `COUNT`, `MIN`, `MAX`) into a non-collapsing analytic calculation.",
        "tables_used": ["employees"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM employees\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    name,\n    department_id,\n    salary,\n    SUM(salary) OVER (PARTITION BY department_id) AS dept_payroll,\n    ROUND(AVG(salary) OVER (PARTITION BY department_id), 2) AS dept_avg,\n    COUNT(*) OVER (PARTITION BY department_id) AS dept_size,\n    MIN(salary) OVER (PARTITION BY department_id) AS dept_min,\n    MAX(salary) OVER (PARTITION BY department_id) AS dept_max\nFROM employees\nORDER BY id ASC;",
        "hints": [
            "You do not need `GROUP BY` when using windowed aggregates."
        ]
    },

    # =========================================================================
    # PHASE 3: STRING FUNCTIONS
    # CONCAT(), CONCAT_WS(), UPPER()/UCASE(), LOWER()/LCASE(), INITCAP(),
    # TRIM(), LTRIM(), RTRIM(), LPAD(), RPAD(), SUBSTRING()/SUBSTR(), LEFT(), RIGHT(), SPLIT_PART(),
    # LENGTH()/LEN(), CHAR_LENGTH(), POSITION(), STRPOS(), INSTR(), CHARINDEX(),
    # REPLACE(), REGEXP_REPLACE(), REGEXP_MATCH(), REGEXP_SUBSTR(), REVERSE(), REPEAT(), REPLICATE(),
    # TRANSLATE(), FORMAT(), ASCII(), CHR()/CHAR()
    # =========================================================================
    {
        "id": "sql_f009",
        "title": "Concatenation & Case Standardization (CONCAT, CONCAT_WS, UPPER/UCASE, LOWER/LCASE, INITCAP)",
        "phase": 3,
        "phase_name": "Phase 3: String Functions",
        "difficulty": "Easy",
        "pattern": "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)",
        "functions_covered": ["CONCAT()", "CONCAT_WS()", "UPPER()", "UCASE()", "LOWER()", "LCASE()", "INITCAP()"],
        "task_description": "Email ops needs cleanly formatted mailing labels and consistent country casing from `customers`.\n\nReturn `id` along with:\n• `basic_label`: `Name <email>` format\n• `dash_label`: uppercase country and lowercase email joined by `' - '`\n• `ucase_country`: country in all caps (`UCASE`)\n• `lower_country`: country in all lowercase\n• `title_country`: properly capitalized Title Case country\n\nOrder by `id` ascending.",
        "business_context": "CRM exports standardize customer contact badges and normalize inconsistent country casing across regional systems.",
        "explanation_30sec": "`CONCAT` joins strings sequentially; `CONCAT_WS` joins with a separator; `UPPER`/`UCASE`, `LOWER`/`LCASE`, and `INITCAP` normalize casing.",
        "tables_used": ["customers"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM customers\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    CONCAT(name, ' <', email, '>') AS basic_label,\n    CONCAT_WS(' - ', UPPER(country), LCASE(email)) AS dash_label,\n    UCASE(country) AS ucase_country,\n    LOWER(country) AS lower_country,\n    INITCAP(LOWER(country)) AS title_country\nFROM customers\nORDER BY id ASC;",
        "hints": [
            "`CONCAT_WS(' - ', ...)` passes the separator as its first argument.",
            "`INITCAP` capitalizes the first character of every word."
        ]
    },
    {
        "id": "sql_f010",
        "title": "Trimming Dirty Whitespace & Zero-Padding SKUs (TRIM, LTRIM, RTRIM, LPAD, RPAD)",
        "phase": 3,
        "phase_name": "Phase 3: String Functions",
        "difficulty": "Easy",
        "pattern": "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)",
        "functions_covered": ["TRIM()", "LTRIM()", "RTRIM()", "LPAD()", "RPAD()"],
        "task_description": "Legacy warehouse imports left ugly extra spaces around SKU codes in `product_specs`.\n\nClean up the catalog by returning `product_id` and:\n• `trimmed_sku`: `sku` with whitespace stripped from both ends\n• `left_trimmed`: leading spaces removed only\n• `right_trimmed`: trailing spaces removed only\n• `padded_id`: `product_id` zero-padded on the left to 6 characters\n• `fixed_sku`: cleaned uppercase `sku` padded on the right with `'_'` up to 16 characters\n\nOrder by `product_id` ascending.",
        "business_context": "Warehouse barcode printers require stripped whitespace and fixed-width padded SKU tags.",
        "explanation_30sec": "`TRIM`, `LTRIM`, and `RTRIM` strip whitespace; `LPAD` and `RPAD` pad values on the left or right up to an exact length.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    TRIM(sku) AS trimmed_sku,\n    LTRIM(sku) AS left_trimmed,\n    RTRIM(sku) AS right_trimmed,\n    LPAD(product_id, 6, '0') AS padded_id,\n    RPAD(UPPER(TRIM(sku)), 16, '_') AS fixed_sku\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "`LPAD(product_id, 6, '0')` turns `101` into `'000101'`.",
            "Always `TRIM(sku)` before passing to `RPAD(...)`."
        ]
    },
    {
        "id": "sql_f011",
        "title": "SKU Token Extraction & Slicing (SUBSTRING, SUBSTR, LEFT, RIGHT, SPLIT_PART)",
        "phase": 3,
        "phase_name": "Phase 3: String Functions",
        "difficulty": "Medium",
        "pattern": "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)",
        "functions_covered": ["SUBSTRING()", "SUBSTR()", "LEFT()", "RIGHT()", "SPLIT_PART()"],
        "task_description": "Every trimmed SKU in `product_specs` encodes three segments like `elec-101-us` (department, item code, and region).\n\nSlice the cleaned `sku` values and return `product_id` plus:\n• `dept_left`: first 4 characters (department prefix)\n• `suffix_right`: last 2 characters (region code)\n• `code_substr`: 3-digit middle code starting at position 6 (`SUBSTR`)\n• `full_mid_substring`: same 3-character slice using `SUBSTRING`\n• `region_token`: the 3rd hyphen-delimited segment\n\nOrder by `product_id` ascending.",
        "business_context": "Analytics parses composite SKU strings into department prefixes, ID numbers, and region tokens without regular expressions.",
        "explanation_30sec": "`LEFT(s, n)` and `RIGHT(s, n)` grab ends; `SUBSTR`/`SUBSTRING(s, start, len)` slices mid-string (1-based); `SPLIT_PART(s, delim, idx)` splits on delimiters.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    LEFT(TRIM(sku), 4) AS dept_left,\n    RIGHT(TRIM(sku), 2) AS suffix_right,\n    SUBSTR(TRIM(sku), 6, 3) AS code_substr,\n    SUBSTRING(TRIM(sku), 6, 3) AS full_mid_substring,\n    SPLIT_PART(TRIM(sku), '-', 3) AS region_token\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "Remember SQL 1-based indexing: character 6 in `'elec-101-us'` is `'1'`."
        ]
    },
    {
        "id": "sql_f012",
        "title": "Email Lengths & Substring Locator Matrix (LENGTH, LEN, CHAR_LENGTH, POSITION, STRPOS, INSTR, CHARINDEX)",
        "phase": 3,
        "phase_name": "Phase 3: String Functions",
        "difficulty": "Medium",
        "pattern": "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)",
        "functions_covered": ["LENGTH()", "LEN()", "CHAR_LENGTH()", "POSITION()", "STRPOS()", "INSTR()", "CHARINDEX()"],
        "task_description": "Your QA team is verifying email validation rules across SQL dialects on `customers.email`.\n\nReturn `id`, `email`, and confirm length plus `'@'` symbol position across dialects:\n• `len_a`, `len_b`, `len_c`: character length via ANSI `LENGTH`, T-SQL `LEN`, and `CHAR_LENGTH`\n• `at_pos`, `at_strpos`, `at_instr`, `at_charindex`: 1-based index of `'@'` via `POSITION`, `STRPOS`, `INSTR`, and `CHARINDEX`\n\nOrder by `id` ascending.",
        "business_context": "Comparing string length and position functions across SQL dialects helps write portable email validation checks.",
        "explanation_30sec": "`POSITION('@' IN col)` (ANSI), `STRPOS(col, '@')` (Postgres), `INSTR(col, '@')` (MySQL/SQLite), and `CHARINDEX('@', col)` (SQL Server) all return the 1-based index of `'@'`.",
        "tables_used": ["customers"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM customers\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    email,\n    LENGTH(email) AS len_a,\n    LEN(email) AS len_b,\n    CHAR_LENGTH(email) AS len_c,\n    POSITION('@' IN email) AS at_pos,\n    STRPOS(email, '@') AS at_strpos,\n    INSTR(email, '@') AS at_instr,\n    CHARINDEX('@', email) AS at_charindex\nFROM customers\nORDER BY id ASC;",
        "hints": [
            "Notice the argument order difference: `CHARINDEX(sub, str)` takes substring first, while `STRPOS(str, sub)` and `INSTR(str, sub)` take source string first!"
        ]
    },
    {
        "id": "sql_f013",
        "title": "Regex Cleanup, Character Translation & ASCII Codes (REPLACE, REGEXP_*, REVERSE, REPEAT, REPLICATE, TRANSLATE, FORMAT, ASCII, CHR, CHAR)",
        "phase": 3,
        "phase_name": "Phase 3: String Functions",
        "difficulty": "Hard",
        "pattern": "String Cleaning, Slicing & Regex (CONCAT, TRIM, LPAD, SPLIT_PART, REGEXP)",
        "functions_covered": ["REPLACE()", "REGEXP_REPLACE()", "REGEXP_MATCH()", "REGEXP_SUBSTR()", "REVERSE()", "REPEAT()", "REPLICATE()", "TRANSLATE()", "FORMAT()", "ASCII()", "CHR()", "CHAR()"],
        "task_description": "Security engineering wants to sanitize and tokenize SKU identifiers from the first 5 rows of `product_specs` (`ORDER BY product_id ASC`).\n\nFor each row return `product_id` and:\n• `replaced_dash`: trimmed SKU with `-` swapped for `_`\n• `digits_masked`: numeric runs in trimmed SKU replaced with `'###'`\n• `has_digits`: whether `sku` contains any digit match (`\\d+`)\n• `extracted_digits`: first number sequence extracted from `sku`\n• `reversed_sku`: trimmed SKU spelled backwards\n• `divider` & `repl_tag`: `'***'` (`REPEAT`) and `'!!'` (`REPLICATE`)\n• `ciphered`: `'123'` mapped character-by-character to `'ABC'`\n• `formatted_id`: formatted badge `'ID-0001'` style (`ID-%04d`)\n• `first_ascii` & `ascii_char`: ASCII code of uppercase trimmed SKU's first letter, plus codes `65` & `90` combined into `'AZ'`",
        "business_context": "Security and formatting scripts leverage regex masking, character translation, printf-style `FORMAT`, and ASCII conversions.",
        "explanation_30sec": "`REGEXP_*` handles regex matching/replacing/extraction; `TRANSLATE` maps char-by-char; `ASCII()` & `CHR()`/`CHAR()` convert between characters and code points.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 5;\n",
        "optimal_solution": "SELECT\n    product_id,\n    REPLACE(TRIM(sku), '-', '_') AS replaced_dash,\n    REGEXP_REPLACE(TRIM(sku), '[0-9]+', '###') AS digits_masked,\n    REGEXP_MATCH(sku, '\\d+') AS has_digits,\n    REGEXP_SUBSTR(sku, '\\d+') AS extracted_digits,\n    REVERSE(TRIM(sku)) AS reversed_sku,\n    REPEAT('*', 3) AS divider,\n    REPLICATE('!', 2) AS repl_tag,\n    TRANSLATE('123', '123', 'ABC') AS ciphered,\n    FORMAT('ID-%04d', product_id) AS formatted_id,\n    ASCII(UPPER(TRIM(sku))) AS first_ascii,\n    CONCAT(CHR(65), CHAR(90)) AS ascii_char\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 5;",
        "hints": [
            "`ASCII('E')` = 69, `CHR(65)` = `'A'`, and `CHAR(90)` = `'Z'`.",
            "`TRANSLATE(str, from, to)` substitutes characters 1-for-1 rather than matching whole substrings like `REPLACE`."
        ]
    },

    # =========================================================================
    # PHASE 4: NUMERIC & MATHEMATICAL FUNCTIONS
    # ROUND(), CEIL()/CEILING(), FLOOR(), TRUNC()/TRUNCATE(), ABS(), SIGN(),
    # POWER()/POW(), SQRT(), CBRT(), EXP(), LN(), LOG(), LOG10(), LOG2(),
    # MOD(), DIV(), RAND()/RANDOM(), SIN(), COS(), TAN(), ASIN(), ACOS(), ATAN(), ATAN2(),
    # DEGREES(), RADIANS(), PI(), GREATEST(), LEAST()
    # =========================================================================
    {
        "id": "sql_f014",
        "title": "Shipping Weight Rounding & Coordinate Signs (ROUND, CEIL, CEILING, FLOOR, TRUNC, TRUNCATE, ABS, SIGN)",
        "phase": 4,
        "phase_name": "Phase 4: Numeric & Mathematical Functions",
        "difficulty": "Easy",
        "pattern": "Numeric, Math & Trigonometry (ROUND, CEIL, POWER, LOG, MOD, ATAN2, GREATEST)",
        "functions_covered": ["ROUND()", "CEIL()", "CEILING()", "FLOOR()", "TRUNC()", "TRUNCATE()", "ABS()", "SIGN()"],
        "task_description": "Freight carriers use different rounding policies for parcel weights and warehouse coordinates in `product_specs`.\n\nReturn `product_id`, `weight_kg`, and:\n• `rounded_1`: weight rounded to 1 decimal place\n• `ceil_kg` & `ceiling_kg`: weight rounded strictly up (`CEIL` and `CEILING`)\n• `floor_kg`: weight rounded strictly down\n• `trunc_int` & `trunc_1dec`: weight truncated to whole integer (`TRUNC`) and 1 decimal (`TRUNCATE`)\n• `abs_lon`: positive distance magnitude of `longitude` (2 decimals)\n• `lon_hemisphere`: `-1`, `0`, or `+1` direction sign of `longitude`\n\nOrder by `product_id` ascending.",
        "business_context": "Carriers bill rounded-up whole kilograms (`CEIL`), while geolocation analytics checks East/West hemisphere using `SIGN(longitude)`.",
        "explanation_30sec": "`CEIL`/`CEILING` always rounds up, `FLOOR` rounds down, `TRUNC`/`TRUNCATE` chops digits toward zero, and `ABS` / `SIGN` extract magnitude and `-1/0/+1` sign.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    weight_kg,\n    ROUND(weight_kg, 1) AS rounded_1,\n    CEIL(weight_kg) AS ceil_kg,\n    CEILING(weight_kg) AS ceiling_kg,\n    FLOOR(weight_kg) AS floor_kg,\n    TRUNC(weight_kg) AS trunc_int,\n    TRUNCATE(weight_kg, 1) AS trunc_1dec,\n    ROUND(ABS(longitude), 2) AS abs_lon,\n    SIGN(longitude) AS lon_hemisphere\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "Compare `ROUND(4.65, 1)` -> `4.7` vs `TRUNCATE(4.65, 1)` -> `4.6`."
        ]
    },
    {
        "id": "sql_f015",
        "title": "Exponential Decay & Logarithmic Scaling (POWER, POW, SQRT, CBRT, EXP, LN, LOG, LOG10, LOG2)",
        "phase": 4,
        "phase_name": "Phase 4: Numeric & Mathematical Functions",
        "difficulty": "Medium",
        "pattern": "Numeric, Math & Trigonometry (ROUND, CEIL, POWER, LOG, MOD, ATAN2, GREATEST)",
        "functions_covered": ["POWER()", "POW()", "SQRT()", "CBRT()", "EXP()", "LN()", "LOG()", "LOG10()", "LOG2()"],
        "task_description": "Data scientists are building pricing elasticity curves on the first 5 rows of `products` (`ORDER BY id ASC`).\n\nReturn `id`, `price`, and curve values (square to 2 decimals; roots/exponents/logs to 3 decimals):\n• `sq_price`: `price` squared (`POWER`)\n• `half_pow`: `price` to the `0.5` power (`POW`)\n• `sqrt_price` & `cube_root`: square root and cube root\n• `exp_unit`: Euler's constant `e^1`\n• `nat_log`, `log_10`, `log_def`, `log_2`: natural log, base-10 log (`LOG10`), default `LOG`, and base-2 log\n\nKeep results ordered by `id` ascending.",
        "business_context": "Data science pipelines use logarithmic transformations (`LN`, `LOG10`, `LOG2`) and roots (`SQRT`, `CBRT`) to normalize skewed product prices.",
        "explanation_30sec": "`POWER`/`POW` raises bases, `SQRT` & `CBRT` compute 2nd & 3rd roots, `EXP` computes $e^x$, while `LN`, `LOG`/`LOG10`, and `LOG2` compute logs.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY id ASC\nLIMIT 5;\n",
        "optimal_solution": "SELECT\n    id,\n    price,\n    ROUND(POWER(price, 2), 2) AS sq_price,\n    ROUND(POW(price, 0.5), 3) AS half_pow,\n    ROUND(SQRT(price), 3) AS sqrt_price,\n    ROUND(CBRT(price), 3) AS cube_root,\n    ROUND(EXP(1), 3) AS exp_unit,\n    ROUND(LN(price), 3) AS nat_log,\n    ROUND(LOG10(price), 3) AS log_10,\n    ROUND(LOG(price), 3) AS log_def,\n    ROUND(LOG2(price), 3) AS log_2\nFROM products\nORDER BY id ASC\nLIMIT 5;",
        "hints": [
            "`POW(price, 0.5)` gives the exact same value as `SQRT(price)`."
        ]
    },
    {
        "id": "sql_f016",
        "title": "Carton Batching, Deterministic Sampling & Price Clamping (MOD, DIV, RAND, RANDOM, GREATEST, LEAST)",
        "phase": 4,
        "phase_name": "Phase 4: Numeric & Mathematical Functions",
        "difficulty": "Easy",
        "pattern": "Numeric, Math & Trigonometry (ROUND, CEIL, POWER, LOG, MOD, ATAN2, GREATEST)",
        "functions_covered": ["MOD()", "DIV()", "RAND()", "RANDOM()", "GREATEST()", "LEAST()"],
        "task_description": "Warehouse packers load 25 units into each standard shipping carton, while pricing rules enforce strict floor and ceiling guardrails on `products`.\n\nFor every product (`ORDER BY id ASC`), determine:\n• `id` and `stock_quantity`\n• `full_cartons` & `loose_units`: whole 25-unit cartons and leftover units\n• `clamped_min_50`: item price raised to at least `$50.00`\n• `capped_at_100`: item price capped at `$100.00`\n• `seeded_rand`: reproducible sample float using seed `42`\n• `has_rng_int`: `1` if `RANDOM()` produces a non-null integer, else `0`",
        "business_context": "Fulfillment ops splits inventory into full cartons + remainder units, and pricing guards clamp prices within floor/cap thresholds.",
        "explanation_30sec": "`DIV(a, b)` gives integer quotient; `MOD(a, b)` gives remainder; `GREATEST()`/`LEAST()` pick row-wise max/min across multiple arguments!",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    stock_quantity,\n    DIV(stock_quantity, 25) AS full_cartons,\n    MOD(stock_quantity, 25) AS loose_units,\n    GREATEST(price, 50.0) AS clamped_min_50,\n    LEAST(price, 100.0) AS capped_at_100,\n    RAND(42) AS seeded_rand,\n    CASE WHEN RANDOM() IS NOT NULL THEN 1 ELSE 0 END AS has_rng_int\nFROM products\nORDER BY id ASC;",
        "hints": [
            "`MAX(a, b)` is vertical across rows unless passed multiple args; `GREATEST(a, b, ...)` works horizontally across columns everywhere."
        ]
    },
    {
        "id": "sql_f017",
        "title": "Geospatial Trigonometry & Warehouse Bearings (SIN, COS, TAN, ASIN, ACOS, ATAN, ATAN2, DEGREES, RADIANS, PI)",
        "phase": 4,
        "phase_name": "Phase 4: Numeric & Mathematical Functions",
        "difficulty": "Hard",
        "pattern": "Numeric, Math & Trigonometry (ROUND, CEIL, POWER, LOG, MOD, ATAN2, GREATEST)",
        "functions_covered": ["SIN()", "COS()", "TAN()", "ASIN()", "ACOS()", "ATAN()", "ATAN2()", "DEGREES()", "RADIANS()", "PI()"],
        "task_description": "Logistics planners are calculating spherical geometry vectors for the first 5 warehouse locations in `product_specs` (`ORDER BY product_id ASC`).\n\nReturn `product_id` and compute (radians/trig to 4 decimals; degrees to 2 decimals):\n• `lat_rad`, `sin_lat`, `cos_lat`: latitude in radians plus its sine and cosine\n• `tan_45`: tangent of `PI() / 4`\n• `inv_check`: arcsine check recovering degrees from `30` degrees\n• `acos_zero` & `atan_one`: `ACOS(0)` and `ATAN(1)` converted back to degrees\n• `bearing_deg`: directional angle in degrees from `(latitude, longitude)`",
        "business_context": "Logistics engines calculate Haversine distances and directional bearings from warehouse latitude/longitude coordinates.",
        "explanation_30sec": "Convert degrees to radians via `RADIANS()` before calling `SIN`/`COS`/`TAN`, and use `DEGREES()` + `PI()` to convert inverse results back.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 5;\n",
        "optimal_solution": "SELECT\n    product_id,\n    ROUND(RADIANS(latitude), 4) AS lat_rad,\n    ROUND(SIN(RADIANS(latitude)), 4) AS sin_lat,\n    ROUND(COS(RADIANS(latitude)), 4) AS cos_lat,\n    ROUND(TAN(PI() / 4), 4) AS tan_45,\n    ROUND(DEGREES(ASIN(SIN(RADIANS(30)))), 2) AS inv_check,\n    ROUND(DEGREES(ACOS(0)), 2) AS acos_zero,\n    ROUND(DEGREES(ATAN(1)), 2) AS atan_one,\n    ROUND(DEGREES(ATAN2(latitude, longitude)), 2) AS bearing_deg\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 5;",
        "hints": [
            "`TAN(PI()/4)` equals `1.0` and `DEGREES(ACOS(0))` equals `90.0`."
        ]
    },

    # =========================================================================
    # PHASE 5: DATE & TIME FUNCTIONS
    # CURRENT_DATE, CURRENT_TIME, CURRENT_TIMESTAMP, NOW(), GETDATE(), SYSDATE, LOCALTIME,
    # EXTRACT(), DATE_PART(), YEAR(), MONTH(), DAY(), HOUR(), MINUTE(), SECOND(),
    # DAYOFWEEK(), DAYOFYEAR(), WEEK(), QUARTER(),
    # DATEADD()/DATE_ADD(), DATEDIFF()/DATE_DIFF(), DATE_SUB(), TIMESTAMPADD(), TIMESTAMPDIFF(), AGE(), INTERVAL,
    # DATE_TRUNC(), MAKEDATE(), MAKETIME(), LAST_DAY(), EOMONTH(),
    # TO_DATE(), TO_TIMESTAMP(), DATE_FORMAT(), STR_TO_DATE(), STRFTIME()
    # =========================================================================
    {
        "id": "sql_f018",
        "title": "Audit Event Timestamp Anatomy (EXTRACT, DATE_PART, YEAR, MONTH, DAY, HOUR, MINUTE, SECOND, DAYOFWEEK, DAYOFYEAR, WEEK, QUARTER)",
        "phase": 5,
        "phase_name": "Phase 5: Date & Time Functions",
        "difficulty": "Easy",
        "pattern": "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)",
        "functions_covered": ["EXTRACT()", "DATE_PART()", "YEAR()", "MONTH()", "DAY()", "HOUR()", "MINUTE()", "SECOND()", "DAYOFWEEK()", "DAYOFYEAR()", "WEEK()", "QUARTER()"],
        "task_description": "Incident responders need to break down every event timestamp in `security_audit_logs` into granular calendar and clock components.\n\nReturn `id` along with: `yr_ext` (`EXTRACT` year), `mo_part` (`DATE_PART` month), plus `yr`, `mo`, `dy`, `hr`, `mi`, `sc`, `dow` (day of week), `doy` (day of year), `wk`, and `qtr`.\n\nOrder by `id` ascending.",
        "business_context": "Security analytics groups login bursts by hour-of-day, day-of-week, week number, and fiscal quarter.",
        "explanation_30sec": "Use `EXTRACT(part FROM ts)` (ANSI/Postgres), `DATE_PART('part', ts)` (Postgres), or shorthand helpers `YEAR()`, `HOUR()`, `QUARTER()`, etc.",
        "tables_used": ["security_audit_logs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM security_audit_logs\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    EXTRACT(YEAR FROM event_timestamp) AS yr_ext,\n    DATE_PART('month', event_timestamp) AS mo_part,\n    YEAR(event_timestamp) AS yr,\n    MONTH(event_timestamp) AS mo,\n    DAY(event_timestamp) AS dy,\n    HOUR(event_timestamp) AS hr,\n    MINUTE(event_timestamp) AS mi,\n    SECOND(event_timestamp) AS sc,\n    DAYOFWEEK(event_timestamp) AS dow,\n    DAYOFYEAR(event_timestamp) AS doy,\n    WEEK(event_timestamp) AS wk,\n    QUARTER(event_timestamp) AS qtr\nFROM security_audit_logs\nORDER BY id ASC;",
        "hints": [
            "All 12 extraction functions accept standard `YYYY-MM-DD HH:MM:SS` datetime columns."
        ]
    },
    {
        "id": "sql_f019",
        "title": "Delivery SLA & Timestamp Arithmetic (DATEADD, DATE_ADD, DATEDIFF, DATE_DIFF, DATE_SUB, TIMESTAMPADD, TIMESTAMPDIFF, AGE, INTERVAL)",
        "phase": 5,
        "phase_name": "Phase 5: Date & Time Functions",
        "difficulty": "Medium",
        "pattern": "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)",
        "functions_covered": ["DATEADD()", "DATE_ADD()", "DATEDIFF()", "DATE_DIFF()", "DATE_SUB()", "TIMESTAMPADD()", "TIMESTAMPDIFF()", "AGE()", "INTERVAL"],
        "task_description": "Operations promises 2-day delivery SLAs and wants to audit exact transit times for all completed shipments in `deliveries` (where `delivery_time` is present).\n\nReturn `id` and calculate:\n• `sla_deadline`: 2 days after `dispatch_time` (`DATE_ADD`)\n• `plus_1_day` & `minus_1_day`: dispatch shifted by +1 day (`DATEADD`) and -1 day\n• `plus_4_hrs`: 4 hours after dispatch\n• `hours_elapsed`: whole hours between dispatch and delivery\n• `days_diff` & `signed_days`: days elapsed via `DATE_DIFF` and `DATEDIFF`\n• `exact_age`: full elapsed interval string between delivery and dispatch\n\nOrder by `id` ascending.",
        "business_context": "PrimeLogistics verifies whether drivers delivered packages within a 48-hour SLA window using calendar and hour diffs.",
        "explanation_30sec": "`DATE_ADD`/`DATEADD`/`TIMESTAMPADD` shift timestamps forward (`DATE_SUB` backward), while `DATEDIFF`/`TIMESTAMPDIFF`/`AGE` compute elapsed spans.",
        "tables_used": ["deliveries"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM deliveries\nWHERE delivery_time IS NOT NULL\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    DATE_ADD(dispatch_time, INTERVAL 2 DAY) AS sla_deadline,\n    DATEADD('day', 1, dispatch_time) AS plus_1_day,\n    DATE_SUB(dispatch_time, INTERVAL 1 DAY) AS minus_1_day,\n    TIMESTAMPADD('hour', 4, dispatch_time) AS plus_4_hrs,\n    TIMESTAMPDIFF('hour', dispatch_time, delivery_time) AS hours_elapsed,\n    DATE_DIFF('day', dispatch_time, delivery_time) AS days_diff,\n    DATEDIFF(delivery_time, dispatch_time) AS signed_days,\n    AGE(delivery_time, dispatch_time) AS exact_age\nFROM deliveries\nWHERE delivery_time IS NOT NULL\nORDER BY id ASC;",
        "hints": [
            "`AGE(end_ts, start_ts)` outputs human-readable `'0 years 0 mons 1 days'` intervals."
        ]
    },
    {
        "id": "sql_f020",
        "title": "Billing Windows & Calendar Construction (DATE_TRUNC, MAKEDATE, MAKETIME, LAST_DAY, EOMONTH)",
        "phase": 5,
        "phase_name": "Phase 5: Date & Time Functions",
        "difficulty": "Medium",
        "pattern": "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)",
        "functions_covered": ["DATE_TRUNC()", "MAKEDATE()", "MAKETIME()", "LAST_DAY()", "EOMONTH()"],
        "task_description": "Accounting aligns invoices in `orders` (first 6 rows ordered by `id` ASC) to monthly and quarterly billing boundaries.\n\nReturn `id`, `order_date`, and compute:\n• `month_start` & `quarter_start`: truncate `order_date` to start of month and quarter\n• `month_end` & `next_month_end`: last calendar day of the order's month and next month\n• `leap_day_2024`: construct the 60th day of year `2024`\n• `cutoff_time`: build end-of-day timestamp `'23:59:59'`",
        "business_context": "Financial month-end close scripts snap mid-month invoices to exact month starts (`DATE_TRUNC`) and leap-year month ends (`LAST_DAY`/`EOMONTH`).",
        "explanation_30sec": "`DATE_TRUNC` snaps dates down to period starts; `LAST_DAY`/`EOMONTH` find month-end dates automatically; `MAKEDATE`/`MAKETIME` assemble dates/times from numbers.",
        "tables_used": ["orders"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM orders\nORDER BY id ASC\nLIMIT 6;\n",
        "optimal_solution": "SELECT\n    id,\n    order_date,\n    DATE_TRUNC('month', order_date) AS month_start,\n    DATE_TRUNC('quarter', order_date) AS quarter_start,\n    LAST_DAY(order_date) AS month_end,\n    EOMONTH(order_date, 1) AS next_month_end,\n    MAKEDATE(2024, 60) AS leap_day_2024,\n    MAKETIME(23, 59, 59) AS cutoff_time\nFROM orders\nORDER BY id ASC\nLIMIT 6;",
        "hints": [
            "`EOMONTH(order_date, 1)` shifts forward 1 month before finding the end of that month."
        ]
    },
    {
        "id": "sql_f021",
        "title": "Cross-Dialect Date Formatting & Parsing (TO_DATE, TO_TIMESTAMP, DATE_FORMAT, STR_TO_DATE, STRFTIME)",
        "phase": 5,
        "phase_name": "Phase 5: Date & Time Functions",
        "difficulty": "Medium",
        "pattern": "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)",
        "functions_covered": ["TO_DATE()", "TO_TIMESTAMP()", "DATE_FORMAT()", "STR_TO_DATE()", "STRFTIME()"],
        "task_description": "SIEM log shippers normalize `security_audit_logs` timestamps and test parsing third-party date strings across dialect conventions.\n\nReturn `id` (`ORDER BY id ASC`) plus:\n• `mysql_fmt`: `event_timestamp` formatted as `'%Y/%m/%d %H:%M'`\n• `sqlite_fmt`: `event_timestamp` formatted as `'%Y-%m'`\n• `parsed_date`: parse `'15-04-2024'` (`%d-%m-%Y`)\n• `parsed_ts`: parse `'2024-04-15 09:42:18'` (`YYYY-MM-DD HH24:MI:SS`)\n• `mysql_parsed`: parse `'15/04/2024 09:42:18'` (`%d/%m/%Y %H:%M:%S`)",
        "business_context": "Log ingestion converts European/US string formats into canonical ISO timestamps and reporting month keys.",
        "explanation_30sec": "`DATE_FORMAT` & `STRFTIME` convert dates into custom strings; `TO_DATE`, `TO_TIMESTAMP`, & `STR_TO_DATE` parse strings back into structured dates/timestamps.",
        "tables_used": ["security_audit_logs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM security_audit_logs\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    DATE_FORMAT(event_timestamp, '%Y/%m/%d %H:%M') AS mysql_fmt,\n    STRFTIME('%Y-%m', event_timestamp) AS sqlite_fmt,\n    TO_DATE('15-04-2024', '%d-%m-%Y') AS parsed_date,\n    TO_TIMESTAMP('2024-04-15 09:42:18', 'YYYY-MM-DD HH24:MI:SS') AS parsed_ts,\n    STR_TO_DATE('15/04/2024 09:42:18', '%d/%m/%Y %H:%M:%S') AS mysql_parsed\nFROM security_audit_logs\nORDER BY id ASC;",
        "hints": [
            "`STRFTIME('%Y-%m', ts)` puts the format specifier first, while `DATE_FORMAT(ts, '%Y-%m')` puts the column first!"
        ]
    },
    {
        "id": "sql_f022",
        "title": "System Clocks Across Dialects (CURRENT_DATE, CURRENT_TIME, CURRENT_TIMESTAMP, NOW, GETDATE, SYSDATE, LOCALTIME)",
        "phase": 5,
        "phase_name": "Phase 5: Date & Time Functions",
        "difficulty": "Easy",
        "pattern": "Date & Time Functions (NOW, EXTRACT, DATEDIFF, DATE_TRUNC, STRFTIME)",
        "functions_covered": ["CURRENT_DATE", "CURRENT_TIME", "CURRENT_TIMESTAMP", "NOW()", "GETDATE()", "SYSDATE", "LOCALTIME"],
        "task_description": "Your cross-database abstraction layer needs to verify that all 7 SQL engine clock keywords resolve consistently inside a single query.\n\nReturn one live-clock row containing: `ansi_date`, `ansi_time`, `ansi_ts`, `pg_mysql_now`, `mssql_now`, `oracle_now`, and `local_now`.",
        "business_context": "Distributed ETL pipelines stamp ingestion times across Postgres (`NOW()`), SQL Server (`GETDATE()`), Oracle (`SYSDATE`), and ANSI SQL.",
        "explanation_30sec": "ANSI `CURRENT_DATE`/`CURRENT_TIME`/`CURRENT_TIMESTAMP` require no parentheses, whereas `NOW()` & `GETDATE()` take empty `()`.",
        "tables_used": ["departments"],
        "starter_query": "SELECT\n    -- Add the required columns here\n;\n",
        "optimal_solution": "SELECT\n    CURRENT_DATE AS ansi_date,\n    CURRENT_TIME AS ansi_time,\n    CURRENT_TIMESTAMP AS ansi_ts,\n    NOW() AS pg_mysql_now,\n    GETDATE() AS mssql_now,\n    SYSDATE AS oracle_now,\n    LOCALTIME AS local_now;",
        "hints": [
            "All seven timestamps execute against the exact same synchronized UTC query clock."
        ]
    },

    # =========================================================================
    # PHASE 6: CONDITIONAL & NULL-HANDLING FUNCTIONS
    # CASE WHEN ... THEN ... ELSE ... END, COALESCE(), NULLIF(),
    # IFNULL() / ISNULL() / NVL() / NVL2(), IIF() / IF(), DECODE(), ZEROIFNULL() / NULLIFZERO()
    # =========================================================================
    {
        "id": "sql_f023",
        "title": "Product Tier Branching & Mapping (CASE WHEN, IIF, IF, DECODE)",
        "phase": 6,
        "phase_name": "Phase 6: Conditional & NULL-Handling Functions",
        "difficulty": "Easy",
        "pattern": "Conditional & NULL-Handling (CASE, COALESCE, NULLIF, NVL, IIF, DECODE)",
        "functions_covered": ["CASE WHEN", "IIF()", "IF()", "DECODE()"],
        "task_description": "Merchandising is rolling out storefront badges and warehouse department codes for every item in `products` (`ORDER BY id ASC`).\n\nReturn `id`, `title`, and classify:\n• `price_tier`: `'Premium'` when price >= 100, `'Mid'` when >= 40, otherwise `'Budget'`\n• `stock_flag_iif`: `'In Stock'` or `'Out of Stock'` based on positive inventory (`IIF`)\n• `stock_flag_if`: `1` if in stock else `0` (`IF`)\n• `dept_code`: map `'Electronics'` -> `'EL'`, `'Computers'` -> `'CP'`, `'Home'` -> `'HM'`, anything else -> `'OT'` (`DECODE`)",
        "business_context": "Pricing rules tag items into Budget/Mid/Premium buckets and map verbose categories into short warehouse codes.",
        "explanation_30sec": "`CASE WHEN` handles arbitrary multi-branch logic; `IIF`/`IF` handles binary conditions; Oracle `DECODE` performs compact equality mapping.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    title,\n    CASE WHEN price >= 100 THEN 'Premium' WHEN price >= 40 THEN 'Mid' ELSE 'Budget' END AS price_tier,\n    IIF(stock_quantity > 0, 'In Stock', 'Out of Stock') AS stock_flag_iif,\n    IF(stock_quantity > 0, 1, 0) AS stock_flag_if,\n    DECODE(category, 'Electronics', 'EL', 'Computers', 'CP', 'Home', 'HM', 'OT') AS dept_code\nFROM products\nORDER BY id ASC;",
        "hints": [
            "`CASE WHEN` conditions are evaluated top-to-bottom and stop at the first match."
        ]
    },
    {
        "id": "sql_f024",
        "title": "Fallback Chains Across Dialects (COALESCE, IFNULL, ISNULL, NVL, NVL2)",
        "phase": 6,
        "phase_name": "Phase 6: Conditional & NULL-Handling Functions",
        "difficulty": "Easy",
        "pattern": "Conditional & NULL-Handling (CASE, COALESCE, NULLIF, NVL, IIF, DECODE)",
        "functions_covered": ["COALESCE()", "IFNULL()", "ISNULL()", "NVL()", "NVL2()"],
        "task_description": "Not every product in `product_specs` has an assigned promotional discount, and missing values need safe defaults across SQL dialects.\n\nReturn `product_id`, `bonus_discount` (`ORDER BY product_id ASC`), plus:\n• `coalesced`, `ifnull_val`, `isnull_val`, `nvl_val`: fallback to `0.0` when `bonus_discount` is NULL\n• `promo_state`: `'Configured'` when `bonus_discount` exists, or `'Unassigned'` when missing (`NVL2`)",
        "business_context": "Cross-cloud ETL teams translate NULL fallbacks cleanly across Snowflake/Oracle (`NVL`/`NVL2`), SQL Server (`ISNULL`), MySQL (`IFNULL`), and ANSI (`COALESCE`).",
        "explanation_30sec": "`COALESCE` accepts 2+ fallbacks; `IFNULL`/`ISNULL`/`NVL` accept 2 args; `NVL2(x, not_null_val, null_val)` checks presence cleanly.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    bonus_discount,\n    COALESCE(bonus_discount, 0.0) AS coalesced,\n    IFNULL(bonus_discount, 0.0) AS ifnull_val,\n    ISNULL(bonus_discount, 0.0) AS isnull_val,\n    NVL(bonus_discount, 0.0) AS nvl_val,\n    NVL2(bonus_discount, 'Configured', 'Unassigned') AS promo_state\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "`NVL2` returns its 2nd argument if `bonus_discount` is NOT NULL, and its 3rd argument if NULL!"
        ]
    },
    {
        "id": "sql_f025",
        "title": "Zero-Division Guards & Null Toggles (NULLIF, ZEROIFNULL, NULLIFZERO)",
        "phase": 6,
        "phase_name": "Phase 6: Conditional & NULL-Handling Functions",
        "difficulty": "Medium",
        "pattern": "Conditional & NULL-Handling (CASE, COALESCE, NULLIF, NVL, IIF, DECODE)",
        "functions_covered": ["NULLIF()", "ZEROIFNULL()", "NULLIFZERO()"],
        "task_description": "Finance calculates unit price per discount percentage by joining `products` and `product_specs` (`ORDER BY p.id ASC`), but `0` discounts cause crash-prone divide-by-zero errors.\n\nSafely return `p.id`, `ps.bonus_discount`, and:\n• `zero_safe`: replace NULL discount with `0` (`ZEROIFNULL`)\n• `null_if_zero_a` & `null_if_zero_b`: turn `0` discounts into `NULL` (`NULLIF` and `NULLIFZERO`)\n• `price_per_discount_unit`: `p.price / bonus_discount` guarded against zero, rounded to 2 decimals, falling back to `0.0` on NULL",
        "business_context": "Dividing revenue by zero discounts or zero stock crashes queries in Postgres/Snowflake unless guarded with `NULLIF(denom, 0)`!",
        "explanation_30sec": "`NULLIF(x, 0)` / `NULLIFZERO(x)` returns `NULL` when `x = 0` so division produces `NULL` safely instead of raising ZeroDivisionError.",
        "tables_used": ["products", "product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nORDER BY p.id ASC;\n",
        "optimal_solution": "SELECT\n    p.id,\n    ps.bonus_discount,\n    ZEROIFNULL(ps.bonus_discount) AS zero_safe,\n    NULLIF(ps.bonus_discount, 0) AS null_if_zero_a,\n    NULLIFZERO(ps.bonus_discount) AS null_if_zero_b,\n    COALESCE(ROUND(p.price / NULLIF(ps.bonus_discount, 0), 2), 0.0) AS price_per_discount_unit\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nORDER BY p.id ASC;",
        "hints": [
            "Notice how wrapping `NULLIF(ps.bonus_discount, 0)` inside `COALESCE(..., 0.0)` returns `0.0` for both zero and NULL discounts."
        ]
    },

    # =========================================================================
    # PHASE 7: TYPE CONVERSION & FORMATTING FUNCTIONS
    # CAST(), CONVERT(), TRY_CAST() / TRY_CONVERT(), TO_CHAR(), TO_NUMBER(), PARSE() / TRY_PARSE()
    # =========================================================================
    {
        "id": "sql_f026",
        "title": "Explicit Strict Type Casting (CAST, CONVERT)",
        "phase": 7,
        "phase_name": "Phase 7: Type Conversion & Formatting",
        "difficulty": "Easy",
        "pattern": "Type Conversion & Formatting (CAST, CONVERT, TRY_CAST, TO_CHAR, TO_NUMBER)",
        "functions_covered": ["CAST()", "CONVERT()"],
        "task_description": "Strict ETL pipelines convert mixed numeric fields in `products` (first 6 rows ordered by `id` ASC) before exporting to downstream typed tables.\n\nReturn `id`, `price`, and explicitly convert:\n• `int_price_cast` & `int_price_convert`: whole-integer `price` via ANSI `CAST` and T-SQL `CONVERT`\n• `rating_text`: `rating` converted to text\n• `stock_decimal`: `stock_quantity` converted to floating-point `REAL`",
        "business_context": "Preparing exports for typed schemas requires explicit casting between integers, decimals, and strings.",
        "explanation_30sec": "`CAST(val AS type)` is ANSI standard; `CONVERT(type, val)` / `CONVERT(val, type)` is popular in T-SQL & MySQL.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY id ASC\nLIMIT 6;\n",
        "optimal_solution": "SELECT\n    id,\n    price,\n    CAST(price AS INTEGER) AS int_price_cast,\n    CONVERT(INT, price) AS int_price_convert,\n    CAST(rating AS TEXT) AS rating_text,\n    CONVERT(REAL, stock_quantity) AS stock_decimal\nFROM products\nORDER BY id ASC\nLIMIT 6;",
        "hints": [
            "`CAST(49.99 AS INTEGER)` truncates decimals to `49`."
        ]
    },
    {
        "id": "sql_f027",
        "title": "Fault-Tolerant Casting on Dirty Data (TRY_CAST, TRY_CONVERT, PARSE, TRY_PARSE)",
        "phase": 7,
        "phase_name": "Phase 7: Type Conversion & Formatting",
        "difficulty": "Medium",
        "pattern": "Type Conversion & Formatting (CAST, CONVERT, TRY_CAST, TO_CHAR, TO_NUMBER)",
        "functions_covered": ["TRY_CAST()", "TRY_CONVERT()", "PARSE()", "TRY_PARSE()"],
        "task_description": "Supplier feeds wrote messy strings like `'INVALID'` and `NULL` inside `product_specs.raw_price_text` — ordinary casts would abort the whole job.\n\nSafely query `product_specs` (`ORDER BY product_id ASC`) returning `product_id`, `raw_price_text`, and:\n• `safe_cast_real` & `safe_conv_real`: fault-tolerant conversion to `REAL` (returning NULL on bad text)\n• `parsed_weight`: numeric `weight_kg` parsed from text\n• `safe_parsed_raw`: fault-tolerant `TRY_PARSE` of `raw_price_text` as `REAL`",
        "business_context": "Data engineers protect ingestion pipelines from corrupt `'INVALID'` strings using `TRY_CAST`/`TRY_CONVERT`/`TRY_PARSE`, which yield NULL instead of crashing.",
        "explanation_30sec": "`TRY_CAST`, `TRY_CONVERT`, and `TRY_PARSE` swallow format exceptions on malformed values (like `'INVALID'`) and cleanly output `NULL`.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    raw_price_text,\n    TRY_CAST(raw_price_text AS REAL) AS safe_cast_real,\n    TRY_CONVERT(REAL, raw_price_text) AS safe_conv_real,\n    PARSE(CAST(weight_kg AS TEXT) AS REAL) AS parsed_weight,\n    TRY_PARSE(raw_price_text AS REAL) AS safe_parsed_raw\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "Look at row 106 (`'INVALID'`): all `TRY_*` calls safely emit `NULL`."
        ]
    },
    {
        "id": "sql_f028",
        "title": "Formatted Currency Strings & Parsing (TO_CHAR, TO_NUMBER)",
        "phase": 7,
        "phase_name": "Phase 7: Type Conversion & Formatting",
        "difficulty": "Medium",
        "pattern": "Type Conversion & Formatting (CAST, CONVERT, TRY_CAST, TO_CHAR, TO_NUMBER)",
        "functions_covered": ["TO_CHAR()", "TO_NUMBER()"],
        "task_description": "Billing exports join `products` and `product_specs` (`ORDER BY p.id ASC`) to parse raw supplier price strings and format polished currency displays.\n\nReturn `p.id`, `ps.raw_price_text`, and:\n• `parsed_num`: numeric value extracted from `ps.raw_price_text`\n• `currency_str`: `p.price` formatted with `'$9,999.99'` mask\n• `compact_price`: `p.price` formatted with `'999.0'` mask",
        "business_context": "Financial pipelines parse currency-formatted strings (`'$49.99'`) via `TO_NUMBER()` and render executive figures via `TO_CHAR()`.",
        "explanation_30sec": "`TO_NUMBER` strips `$` and commas into numbers; `TO_CHAR` formats numbers and dates using templates like `'$9,999.99'` or `'YYYY-MM-DD'`.",
        "tables_used": ["products", "product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nORDER BY p.id ASC;\n",
        "optimal_solution": "SELECT\n    p.id,\n    ps.raw_price_text,\n    TO_NUMBER(ps.raw_price_text) AS parsed_num,\n    TO_CHAR(p.price, '$9,999.99') AS currency_str,\n    TO_CHAR(p.price, '999.0') AS compact_price\nFROM products p\nJOIN product_specs ps ON p.id = ps.product_id\nORDER BY p.id ASC;",
        "hints": [
            "Notice `TO_NUMBER('$299.99')` converts smoothly even with the `$` symbol!"
        ]
    },

    # =========================================================================
    # PHASE 8: JSON & ARRAY FUNCTIONS
    # JSON_OBJECT(), JSON_ARRAY(), TO_JSON(), JSON_BUILD_OBJECT(),
    # JSON_EXTRACT(), JSON_VALUE(), JSON_QUERY(), JSON_EXISTS(), JSON_EACH(), JSON_ARRAY_ELEMENTS(),
    # JSON_SET(), JSON_INSERT(), JSON_REPLACE(), JSON_REMOVE(), JSON_MERGE(),
    # ARRAY_LENGTH(), UNNEST(), ARRAY_APPEND(), ARRAY_REMOVE(), ARRAY_CONTAINS()
    # =========================================================================
    {
        "id": "sql_f029",
        "title": "Constructing API JSON Payloads (JSON_OBJECT, JSON_ARRAY, TO_JSON, JSON_BUILD_OBJECT)",
        "phase": 8,
        "phase_name": "Phase 8: JSON & Array Functions",
        "difficulty": "Easy",
        "pattern": "JSON & Array Functions (JSON_OBJECT, JSON_VALUE, JSON_SET, UNNEST, ARRAY_LENGTH)",
        "functions_covered": ["JSON_OBJECT()", "JSON_ARRAY()", "TO_JSON()", "JSON_BUILD_OBJECT()"],
        "task_description": "Microservice endpoints serialize catalog rows from the first 5 items in `products` (`ORDER BY id ASC`) straight into JSON responses.\n\nReturn `id` along with:\n• `product_json`: JSON object with keys `'id'`, `'title'`, `'price'` (`JSON_OBJECT`)\n• `built_obj`: JSON object with keys `'cat'` (category) and `'rating'` (`JSON_BUILD_OBJECT`)\n• `tuple_arr`: JSON array containing `[id, category, price]`\n• `json_title`: JSON-encoded product title string",
        "business_context": "Backend SQL queries frequently serialize rows straight into REST JSON objects so application code doesn't need extra mapping.",
        "explanation_30sec": "`JSON_OBJECT`/`JSON_BUILD_OBJECT` alternate key-value pairs into JSON objects; `JSON_ARRAY` packs arrays; `TO_JSON` quotes scalar values cleanly.",
        "tables_used": ["products"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM products\nORDER BY id ASC\nLIMIT 5;\n",
        "optimal_solution": "SELECT\n    id,\n    JSON_OBJECT('id', id, 'title', title, 'price', price) AS product_json,\n    JSON_BUILD_OBJECT('cat', category, 'rating', rating) AS built_obj,\n    JSON_ARRAY(id, category, price) AS tuple_arr,\n    TO_JSON(title) AS json_title\nFROM products\nORDER BY id ASC\nLIMIT 5;",
        "hints": [
            "`JSON_OBJECT` expects even number of arguments: `key1, val1, key2, val2, ...`."
        ]
    },
    {
        "id": "sql_f030",
        "title": "Querying Nested JSON Attributes (JSON_EXTRACT, JSON_VALUE, JSON_QUERY, JSON_EXISTS)",
        "phase": 8,
        "phase_name": "Phase 8: JSON & Array Functions",
        "difficulty": "Medium",
        "pattern": "JSON & Array Functions (JSON_OBJECT, JSON_VALUE, JSON_SET, UNNEST, ARRAY_LENGTH)",
        "functions_covered": ["JSON_EXTRACT()", "JSON_VALUE()", "JSON_QUERY()", "JSON_EXISTS()"],
        "task_description": "Hardware metadata such as brand, warranty period, and wattage lives inside the nested `attributes_json` column of `product_specs` (`ORDER BY product_id ASC`).\n\nExtract and inspect:\n• `product_id`\n• `brand_ext` & `brand_val`: brand extracted via `JSON_EXTRACT` vs `JSON_VALUE`\n• `warranty`: scalar value at `$.warranty_months`\n• `specs_subobj`: nested `$.specs` JSON sub-object\n• `has_watts`: boolean/flag checking whether `$.specs.watts` exists",
        "business_context": "Product catalog teams inspect nested brand, warranty, and nested `specs` attributes stored inside semi-structured JSON blobs.",
        "explanation_30sec": "`JSON_VALUE` extracts scalar fields cleanly; `JSON_QUERY` extracts sub-objects/arrays; `JSON_EXISTS` checks if a path exists (`1` or `0`).",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC;\n",
        "optimal_solution": "SELECT\n    product_id,\n    JSON_EXTRACT(attributes_json, '$.brand') AS brand_ext,\n    JSON_VALUE(attributes_json, '$.brand') AS brand_val,\n    JSON_VALUE(attributes_json, '$.warranty_months') AS warranty,\n    JSON_QUERY(attributes_json, '$.specs') AS specs_subobj,\n    JSON_EXISTS(attributes_json, '$.specs.watts') AS has_watts\nFROM product_specs\nORDER BY product_id ASC;",
        "hints": [
            "Notice `JSON_VALUE` returns `NULL` on sub-objects like `$.specs`, whereas `JSON_QUERY` returns only sub-objects/arrays!"
        ]
    },
    {
        "id": "sql_f031",
        "title": "Mutating & Merging JSON Objects (JSON_SET, JSON_INSERT, JSON_REPLACE, JSON_REMOVE, JSON_MERGE)",
        "phase": 8,
        "phase_name": "Phase 8: JSON & Array Functions",
        "difficulty": "Hard",
        "pattern": "JSON & Array Functions (JSON_OBJECT, JSON_VALUE, JSON_SET, UNNEST, ARRAY_LENGTH)",
        "functions_covered": ["JSON_SET()", "JSON_INSERT()", "JSON_REPLACE()", "JSON_REMOVE()", "JSON_MERGE()"],
        "task_description": "Catalog ops needs to preview non-destructive JSON metadata updates on the first 4 items in `product_specs` (`ORDER BY product_id ASC`).\n\nReturn `product_id` and test five JSON mutations on `attributes_json`:\n• `upserted`: set `'$.warranty_months'` to `36` and `'$.verified'` to `true` (`JSON_SET`)\n• `inserted_only`: insert `'$.brand'` = `'IgnoredIfExists'` and `'$.tier'` = `'gold'` only if absent\n• `replaced_only`: replace existing `'$.brand'` with `'OmniUpdated'` and ignore missing `'$.missing'` = `1`\n• `removed_specs`: strip out `'$.specs'`\n• `merged_flags`: merge `'{\"in_catalog\": true}'` into the object",
        "business_context": "Schema evolution pipelines patch existing JSON columns cleanly without overwriting missing/existing keys unintentionally.",
        "explanation_30sec": "`JSON_INSERT` only adds missing paths; `JSON_REPLACE` only updates existing paths; `JSON_SET` does both; `JSON_REMOVE` deletes keys; `JSON_MERGE` combines docs.",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 4;\n",
        "optimal_solution": "SELECT\n    product_id,\n    JSON_SET(attributes_json, '$.warranty_months', 36, '$.verified', true) AS upserted,\n    JSON_INSERT(attributes_json, '$.brand', 'IgnoredIfExists', '$.tier', 'gold') AS inserted_only,\n    JSON_REPLACE(attributes_json, '$.brand', 'OmniUpdated', '$.missing', 1) AS replaced_only,\n    JSON_REMOVE(attributes_json, '$.specs') AS removed_specs,\n    JSON_MERGE(attributes_json, '{\"in_catalog\": true}') AS merged_flags\nFROM product_specs\nORDER BY product_id ASC\nLIMIT 4;",
        "hints": [
            "Check `inserted_only` output: `'$.brand'` stays unchanged because `'brand'` already existed, while `'$.tier'` gets inserted!"
        ]
    },
    {
        "id": "sql_f032",
        "title": "Array Ops & Unnesting Tags (ARRAY_LENGTH, ARRAY_APPEND, ARRAY_REMOVE, ARRAY_CONTAINS, UNNEST, JSON_EACH, JSON_ARRAY_ELEMENTS)",
        "phase": 8,
        "phase_name": "Phase 8: JSON & Array Functions",
        "difficulty": "Hard",
        "pattern": "JSON & Array Functions (JSON_OBJECT, JSON_VALUE, JSON_SET, UNNEST, ARRAY_LENGTH)",
        "functions_covered": ["ARRAY_LENGTH()", "UNNEST()", "JSON_EACH()", "JSON_ARRAY_ELEMENTS()", "ARRAY_APPEND()", "ARRAY_REMOVE()", "ARRAY_CONTAINS()"],
        "task_description": "Search indexing wants to transform product tag arrays (`tags_json`) on the first 5 rows of `product_specs` (`ORDER BY product_id ASC`), then flatten every tag onto its own row.\n\nFirst prepare a CTE `ArrayOps` measuring `tag_count`, `is_wireless` (contains `'wireless'`), `appended` (adding `'2025'`), and `removed` (dropping `'voice'`). Then unnest `tags_json` and return:\n• `a.product_id`, `u.value` as `tag`, `a.tag_count`, `a.is_wireless`, `a.appended`, and `a.removed`\n\nOrder by `a.product_id` ascending, then `u.value` ascending.",
        "business_context": "Search indexing unnest product tag arrays into searchable tag-to-product rows while modifying tag arrays dynamically.",
        "explanation_30sec": "`UNNEST(arr)` / `JSON_ARRAY_ELEMENTS(arr)` / `JSON_EACH(arr)` turn JSON arrays into table rows (`.value`), enabling `GROUP BY` on array elements!",
        "tables_used": ["product_specs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM ArrayOps a, UNNEST(a.tags_json) AS u\nORDER BY a.product_id ASC, u.value ASC;\n",
        "optimal_solution": "WITH ArrayOps AS (\n    SELECT\n        product_id,\n        tags_json,\n        ARRAY_LENGTH(tags_json) AS tag_count,\n        ARRAY_CONTAINS(tags_json, 'wireless') AS is_wireless,\n        ARRAY_APPEND(tags_json, '2025') AS appended,\n        ARRAY_REMOVE(tags_json, 'voice') AS removed\n    FROM product_specs\n    ORDER BY product_id ASC\n    LIMIT 5\n)\nSELECT\n    a.product_id,\n    u.value AS tag,\n    a.tag_count,\n    a.is_wireless,\n    a.appended,\n    a.removed\nFROM ArrayOps a, UNNEST(a.tags_json) AS u\nORDER BY a.product_id ASC, u.value ASC;",
        "hints": [
            "Comma join `, UNNEST(a.tags_json) AS u` expands every element cleanly (alias `u.value` holds the element)."
        ]
    },

    # =========================================================================
    # PHASE 9: SYSTEM, METADATA & SECURITY FUNCTIONS
    # CURRENT_USER, SESSION_USER, SYSTEM_USER, DATABASE() / CURRENT_DATABASE(),
    # SCHEMA() / CURRENT_SCHEMA(), VERSION(),
    # UUID() / NEWID() / GEN_RANDOM_UUID(),
    # MD5(), SHA1(), SHA2() / SHA256(), ENCODE(), DECODE(), HASHBYTES()
    # =========================================================================
    {
        "id": "sql_f033",
        "title": "Database Session & Environment Audit (CURRENT_USER, SESSION_USER, SYSTEM_USER, DATABASE, CURRENT_DATABASE, SCHEMA, CURRENT_SCHEMA, VERSION)",
        "phase": 9,
        "phase_name": "Phase 9: System, Metadata & Security",
        "difficulty": "Easy",
        "pattern": "System, Metadata & Security (CURRENT_USER, UUID, MD5, SHA256, ENCODE)",
        "functions_covered": ["CURRENT_USER", "SESSION_USER", "SYSTEM_USER", "DATABASE()", "CURRENT_DATABASE()", "SCHEMA()", "CURRENT_SCHEMA()", "VERSION()"],
        "task_description": "Before running sensitive database migrations, audit scripts inspect who is connected, which database/schema is active, and what engine version is running.\n\nQuery all 8 environment metadata probes in one row: `curr_user`, `sess_user`, `sys_user`, `db_mysql`, `db_pg`, `schema_name`, `curr_schema`, and `engine_version`.",
        "business_context": "Compliance scripts log active database identity, schema, and engine version before executing privileged migrations.",
        "explanation_30sec": "Use `CURRENT_USER`, `CURRENT_DATABASE()`/`DATABASE()`, `CURRENT_SCHEMA()`/`SCHEMA()`, and `VERSION()` to inspect runtime execution metadata.",
        "tables_used": ["security_audit_logs"],
        "starter_query": "SELECT\n    -- Add the required columns here\n;\n",
        "optimal_solution": "SELECT\n    CURRENT_USER AS curr_user,\n    SESSION_USER AS sess_user,\n    SYSTEM_USER AS sys_user,\n    DATABASE() AS db_mysql,\n    CURRENT_DATABASE() AS db_pg,\n    SCHEMA() AS schema_name,\n    CURRENT_SCHEMA() AS curr_schema,\n    VERSION() AS engine_version;",
        "hints": [
            "ANSI user keywords (`CURRENT_USER`, `SESSION_USER`, `SYSTEM_USER`) work without parentheses."
        ]
    },
    {
        "id": "sql_f034",
        "title": "Cryptographic Token Hashing (MD5, SHA1, SHA2, SHA256, HASHBYTES)",
        "phase": 9,
        "phase_name": "Phase 9: System, Metadata & Security",
        "difficulty": "Medium",
        "pattern": "System, Metadata & Security (CURRENT_USER, UUID, MD5, SHA256, ENCODE)",
        "functions_covered": ["MD5()", "SHA1()", "SHA2()", "SHA256()", "HASHBYTES()"],
        "task_description": "Privacy compliance requires one-way cryptographic digests of `raw_token` in `security_audit_logs` (`ORDER BY id ASC`) before shipping logs to external analytics.\n\nReturn `id` along with five hash columns:\n• `md5_hex`, `sha1_hex`, `sha256_hex`, `sha2_512` (SHA-2 512-bit), and `mssql_hashbytes` (`HASHBYTES` `'SHA2_256'`)",
        "business_context": "Privacy pipelines hash session tokens and PII identifiers via SHA-256 / SHA-512 before shipping telemetry to analytics warehouses.",
        "explanation_30sec": "`MD5()` gives 32 hex chars, `SHA1()` gives 40, `SHA256()`/`SHA2(x, 256)` give 64, and T-SQL `HASHBYTES('SHA2_256', x)` gives uppercase hex.",
        "tables_used": ["security_audit_logs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM security_audit_logs\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    MD5(raw_token) AS md5_hex,\n    SHA1(raw_token) AS sha1_hex,\n    SHA256(raw_token) AS sha256_hex,\n    SHA2(raw_token, 512) AS sha2_512,\n    HASHBYTES('SHA2_256', raw_token) AS mssql_hashbytes\nFROM security_audit_logs\nORDER BY id ASC;",
        "hints": [
            "Cryptographic hashes are one-way digests; identical inputs always produce the exact same hex digest."
        ]
    },
    {
        "id": "sql_f035",
        "title": "Base64/Hex Encoding & UUID Identifiers (ENCODE, DECODE, UUID, NEWID, GEN_RANDOM_UUID)",
        "phase": 9,
        "phase_name": "Phase 9: System, Metadata & Security",
        "difficulty": "Medium",
        "pattern": "System, Metadata & Security (CURRENT_USER, UUID, MD5, SHA256, ENCODE)",
        "functions_covered": ["ENCODE()", "DECODE()", "UUID()", "NEWID()", "GEN_RANDOM_UUID()"],
        "task_description": "Auth services decode Base64 token claims, hex-encode raw session tokens, and verify that distributed UUID generators emit 36-character IDs across `security_audit_logs` (`ORDER BY id ASC`).\n\nReturn `id` and compute:\n• `decoded_payload`: Base64-decoded `encoded_payload`\n• `re_encoded_b64`: `decoded_payload` encoded back to Base64\n• `hex_token`: `raw_token` encoded as hex\n• `uuid_len`, `newid_len`, `pg_uuid_len`: character lengths of `UUID()`, `NEWID()`, and `GEN_RANDOM_UUID()`",
        "business_context": "Distributed microservices decode serialized Base64 claims while minting v4 UUID trace IDs for request correlation.",
        "explanation_30sec": "`ENCODE`/`DECODE` cleanly transform payloads (`'base64'`/`'hex'`), while `UUID()`, `NEWID()`, and `GEN_RANDOM_UUID()` generate standard 36-char UUIDs.",
        "tables_used": ["security_audit_logs"],
        "starter_query": "SELECT\n    -- Add the required columns here\nFROM security_audit_logs\nORDER BY id ASC;\n",
        "optimal_solution": "SELECT\n    id,\n    DECODE(encoded_payload, 'base64') AS decoded_payload,\n    ENCODE(DECODE(encoded_payload, 'base64'), 'base64') AS re_encoded_b64,\n    ENCODE(raw_token, 'hex') AS hex_token,\n    LENGTH(UUID()) AS uuid_len,\n    LENGTH(NEWID()) AS newid_len,\n    LENGTH(GEN_RANDOM_UUID()) AS pg_uuid_len\nFROM security_audit_logs\nORDER BY id ASC;",
        "hints": [
            "`DECODE(encoded_payload, 'base64')` reveals the hidden `role=...&tier=...` claim strings!"
        ]
    }
]

# Attach rich pedagogical study guide to each question based on pattern
for q in SQL_CURRICULUM:
    guide = SQL_STUDY_GUIDES.get(q.get("pattern"))
    if not guide:
        guide = next(iter(SQL_STUDY_GUIDES.values()))
    q["study_guide"] = guide

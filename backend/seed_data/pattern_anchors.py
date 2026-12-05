"""
backend/seed_data/pattern_anchors.py — High-Yield Pattern Anchor Cards for Active Recall
Each anchor card condenses memory load down to:
1. The Trigger ("How to spot it")
2. The Invariant Rule ("The core decision in the loop")
3. The Trap ("Where candidates fail")
"""

PATTERN_ANCHORS = {
    # -------------------------------------------------------------------------
    # Python DSA Patterns
    # -------------------------------------------------------------------------
    "Hash Map": {
        "pattern": "Hash Map & Frequency Counting",
        "trigger": "Lookups, finding complements (target - x), frequency counting, or grouping anagrams in O(1).",
        "invariant": "At step i, seen map stores all elements before i with their index or count. Check if complement exists before inserting current.",
        "trap": "Overwriting indices on duplicate keys before checking complement, or mutating dict during iteration.",
        "micro_template": "seen = {}\nfor i, num in enumerate(nums):\n    if target - num in seen:\n        return [seen[target - num], i]\n    seen[num] = i"
    },
    "Two Pointers": {
        "pattern": "Two Pointers (Sorted Arrays / Inward Scanning)",
        "trigger": "Sorted array, searching pairs with target sum, container with water, palindrome validation.",
        "invariant": "left = 0, right = n - 1. If sum < target: only left++ can increase sum. If sum > target: only right-- can decrease sum.",
        "trap": "Forgetting to skip adjacent duplicates after finding a match (causes duplicate triplets in 3Sum).",
        "micro_template": "while left < right:\n    curr = nums[left] + nums[right]\n    if curr == target: return [left, right]\n    elif curr < target: left += 1\n    else: right -= 1"
    },
    "Sliding Window": {
        "pattern": "Sliding Window (Variable & Fixed)",
        "trigger": "Contiguous subarray/substring matching a condition (e.g., longest substring without repeating characters, max sum of size k).",
        "invariant": "Expand right pointer each step. When window condition is violated, shrink left pointer until valid again. Max/min updated when valid.",
        "trap": "Using if instead of while when shrinking left (window might remain invalid after 1 shrink).",
        "micro_template": "left = 0\nfor right in range(len(s)):\n    add s[right] to window\n    while window_is_invalid:\n        remove s[left] from window; left += 1\n    ans = max(ans, right - left + 1)"
    },
    "Sorting & Intervals": {
        "pattern": "Intervals & Sweep-line",
        "trigger": "Overlapping meetings, merging ranges, minimum meeting rooms required.",
        "invariant": "Sort intervals by start time (or end time for non-overlapping). If current.start <= prev.end: merge by updating prev.end = max(prev.end, current.end).",
        "trap": "Sorting by end time when merge logic depends on start time, or not handling strict inequalities vs equal times.",
        "micro_template": "intervals.sort(key=lambda x: x[0])\nmerged = [intervals[0]]\nfor start, end in intervals[1:]:\n    if start <= merged[-1][1]: merged[-1][1] = max(merged[-1][1], end)\n    else: merged.append([start, end])"
    },
    "Binary Search": {
        "pattern": "Binary Search on Answer / Monotonic Condition",
        "trigger": "Sorted array, finding peak/rotation, or 'find minimum capacity/speed to complete task within D days'.",
        "invariant": "Search space [left, right] is monotonic (FF...TT). mid = (left + right) // 2. If valid(mid): ans = mid; try smaller: right = mid - 1.",
        "trap": "Integer overflow in other languages, infinite loop when left = mid without proper rounding, or checking rotated array boundaries incorrectly.",
        "micro_template": "left, right = 1, max(weights)\nwhile left <= right:\n    mid = (left + right) // 2\n    if can_finish(mid): ans = mid; right = mid - 1\n    else: left = mid + 1"
    },
    "Stack": {
        "pattern": "Monotonic Stack",
        "trigger": "Next Greater Element, Daily Temperatures, Largest Rectangle in Histogram, matching nested brackets.",
        "invariant": "Stack maintains strictly decreasing (or increasing) elements/indices. While stack and incoming > stack[-1]: pop and resolve answer for popped index.",
        "trap": "Storing values instead of indices on stack (indices let you compute distance i - popped_idx).",
        "micro_template": "stack = [] # stores indices\nfor i, val in enumerate(nums):\n    while stack and nums[stack[-1]] < val:\n        idx = stack.pop()\n        ans[idx] = i - idx\n    stack.append(i)"
    },
    "Linked List": {
        "pattern": "Fast & Slow Pointers / Dummy Head",
        "trigger": "Cycle detection, finding middle of linked list, reversing list, removing nth node from end.",
        "invariant": "dummy.next = head protects against edge cases where head is modified. fast moves 2 steps, slow moves 1 step.",
        "trap": "Losing the next pointer during reversal before repointing curr.next = prev. Always save temp = curr.next first.",
        "micro_template": "dummy = ListNode(0, head)\nfast = slow = dummy\nfor _ in range(n + 1): fast = fast.next\nwhile fast: fast = fast.next; slow = slow.next\nslow.next = slow.next.next"
    },
    "Heap": {
        "pattern": "Min-Heap vs Max-Heap (Top K Pattern)",
        "trigger": "Find Kth largest/smallest, task scheduler, merge K sorted streams, continuous median tracking.",
        "invariant": "To find Kth largest, maintain a Min-Heap of size K. When incoming element arrives, push; if size > K, pop min. Heap root is always the Kth largest.",
        "trap": "Using Max-Heap for Kth largest requires storing all N elements (O(N log N)), whereas Min-Heap of size K only takes O(N log K) time and O(K) space.",
        "micro_template": "heap = []\nfor num in nums:\n    heapq.heappush(heap, num)\n    if len(heap) > k: heapq.heappop(heap)\nreturn heap[0]"
    },
    "Tree": {
        "pattern": "Tree DFS / BFS Traversal",
        "trigger": "Max depth, level-order traversal, LCA (Lowest Common Ancestor), validating BST.",
        "invariant": "DFS: base case if not root: return. Compute left, compute right, combine with root. BFS: use deque; loop len(queue) for level-by-level snapshot.",
        "trap": "In BST validation, checking only immediate left/right child instead of passing (min_allowed, max_allowed) bounds down the recursion.",
        "micro_template": "def dfs(node, low=float('-inf'), high=float('inf')):\n    if not node: return True\n    if not (low < node.val < high): return False\n    return dfs(node.left, low, node.val) and dfs(node.right, node.val, high)"
    },
    "Graphs on Grids": {
        "pattern": "Grid DFS/BFS & 4-Directional Traversal",
        "trigger": "Number of islands, rotting oranges, shortest path in maze, flood fill.",
        "invariant": "Boundary check: 0 <= r < R and 0 <= c < C. Mark visited in-place (e.g. grid[r][c] = '0') or in a set before recursing to prevent infinite loops.",
        "trap": "For multi-source BFS (e.g. Rotting Oranges), enqueuing all starting sources simultaneously at time 0 before starting the while loop.",
        "micro_template": "queue = deque([(r, c, 0) for r in range(R) for c in range(C) if grid[r][c] == 2])\nwhile queue:\n    r, c, time = queue.popleft()\n    for dr, dc in [(0,1), (0,-1), (1,0), (-1,0)]:\n        nr, nc = r+dr, c+dc\n        if 0<=nr<R and 0<=nc<C and grid[nr][nc] == 1: grid[nr][nc] = 2; queue.append((nr, nc, time+1))"
    },
    "Graph": {
        "pattern": "Topological Sort (Kahn's) & Cycle Detection",
        "trigger": "Course prerequisites, task dependency ordering, verifying directed acyclic graph (DAG).",
        "invariant": "Calculate indegree for each node. Enqueue all nodes with indegree 0. While queue pops, decrement neighbors; enqueue when indegree becomes 0. Count processed nodes.",
        "trap": "Forgetting that if processed_count != num_nodes, a directed cycle exists and no valid topological ordering is possible.",
        "micro_template": "queue = deque([i for i in range(n) if indegree[i] == 0])\nwhile queue:\n    node = queue.popleft(); count += 1\n    for neighbor in graph[node]:\n        indegree[neighbor] -= 1\n        if indegree[neighbor] == 0: queue.append(neighbor)"
    },
    "Greedy": {
        "pattern": "Greedy Choice Property",
        "trigger": "Jump game, gas station, partition labels, scheduling without overlap.",
        "invariant": "At step i, pick the locally optimal choice (e.g., max_reach = max(max_reach, i + nums[i])) that leaves the maximum flexibility for subsequent steps.",
        "trap": "Applying greedy when local choice limits future options without a provable greedy choice property (use DP when subproblems overlap).",
        "micro_template": "max_reach = 0\nfor i, jump in enumerate(nums):\n    if i > max_reach: return False\n    max_reach = max(max_reach, i + jump)"
    },
    "Dynamic Programming": {
        "pattern": "1D & 2D Dynamic Programming (State Transition)",
        "trigger": "House robber, coin change, longest increasing subsequence, min cost path.",
        "invariant": "dp[i] represents optimal answer for prefix up to i. Define recurrence: dp[i] = max(dp[i-1], dp[i-2] + nums[i]). Space optimize to 2 variables if only i-1 and i-2 needed.",
        "trap": "Off-by-one errors in base cases (e.g. dp size n+1 with dp[0]=0 vs dp size n), or using recursion without memoization (TLE).",
        "micro_template": "prev2, prev1 = 0, 0\nfor x in nums:\n    curr = max(prev1, prev2 + x)\n    prev2, prev1 = prev1, curr\nreturn prev1"
    },

    # -------------------------------------------------------------------------
    # SQL Patterns (9 Core Function Categories)
    # -------------------------------------------------------------------------
    "SQL Aggregates": {
        "pattern": "SQL Aggregate & Statistical Functions",
        "trigger": "Totaling metrics per group, rolling rows into lists (`STRING_AGG`, `ARRAY_AGG`), or measuring variance/medians (`STDDEV`, `MEDIAN`, `PERCENTILE_CONT`).",
        "invariant": "Every non-aggregated SELECT expression belongs in GROUP BY. COUNT(*) includes NULLs; COUNT(col) ignores NULLs.",
        "trap": "Using WHERE instead of HAVING to filter aggregate outcomes, or assuming PERCENTILE_CONT always returns a value present in the column.",
        "micro_template": "SELECT category, COUNT(*) AS cnt, STRING_AGG(title, ', ') AS items, MEDIAN(price) AS med\nFROM products\nGROUP BY category\nHAVING COUNT(*) >= 2;"
    },
    "SQL Window": {
        "pattern": "SQL Window Ranking, Offsets & Frames",
        "trigger": "Rank per group (`ROW_NUMBER`/`DENSE_RANK`), neighbor comparisons (`LAG`/`LEAD`), or running totals (`SUM() OVER`).",
        "invariant": "Window functions run after WHERE and GROUP BY without collapsing rows.",
        "trap": "Using LAST_VALUE() or NTH_VALUE() without `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` stops the frame at the current row.",
        "micro_template": "WITH Ranked AS (\n  SELECT name, department_id, DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rnk\n  FROM employees\n)\nSELECT * FROM Ranked WHERE rnk = 1;"
    },
    "SQL Strings": {
        "pattern": "SQL String Normalization, Slicing & Regex",
        "trigger": "Dirty whitespace (`TRIM`), SKU splitting (`SPLIT_PART`/`SUBSTR`), padding (`LPAD`), pattern matching (`REGEXP_REPLACE`).",
        "invariant": "SQL string positions (`INSTR`, `STRPOS`, `SUBSTR`, `SPLIT_PART`) are 1-indexed.",
        "trap": "Forgetting to TRIM() whitespace before slicing or calling LEFT/RIGHT/POSITION.",
        "micro_template": "SELECT UPPER(TRIM(sku)) AS clean_sku, SPLIT_PART(TRIM(sku), '-', 2) AS num_code\nFROM product_specs;"
    },
    "SQL Math": {
        "pattern": "SQL Numeric, Logarithmic & Trig Functions",
        "trigger": "Ceiling billing (`CEIL`), remainder sharding (`MOD`/`DIV`), clamping (`GREATEST`/`LEAST`), coordinates (`ATAN2`/`RADIANS`).",
        "invariant": "Trigonometric functions expect radians (`RADIANS(deg)`); use `TRUNC()` toward zero vs `FLOOR()` toward -infinity.",
        "trap": "Passing degrees directly into SIN/COS/TAN instead of wrapping with RADIANS().",
        "micro_template": "SELECT id, CEIL(weight_kg) AS billed_kg, MOD(stock_quantity, 25) AS rem, GREATEST(price, 50.0) AS floor_p\nFROM products;"
    },
    "SQL DateTime": {
        "pattern": "SQL Date/Time Extraction & Arithmetic",
        "trigger": "Extracting parts (`EXTRACT`/`QUARTER`), SLA windows (`DATE_ADD`/`TIMESTAMPDIFF`), billing boundaries (`DATE_TRUNC`/`LAST_DAY`).",
        "invariant": "Normalize comparison formats; align reporting months via DATE_TRUNC('month', dt) or EOMONTH(dt).",
        "trap": "Wrapping indexed date columns in STRFTIME/TO_CHAR inside WHERE predicates prevents index usage.",
        "micro_template": "SELECT id, DATE_TRUNC('month', order_date) AS m_start, LAST_DAY(order_date) AS m_end\nFROM orders;"
    },
    "SQL Conditional": {
        "pattern": "SQL Conditional Branching & NULL Safety",
        "trigger": "Bucketing (`CASE WHEN`/`DECODE`), missing defaults (`COALESCE`/`NVL`/`NVL2`), zero-division prevention (`NULLIF`).",
        "invariant": "Wrap potential zero denominators in `NULLIF(denom, 0)` (or `NULLIFZERO`) before dividing.",
        "trap": "Checking `col = NULL` returns UNKNOWN (0 rows); always use `IS NULL`, `COALESCE`, or `NVL2`.",
        "micro_template": "SELECT product_id, COALESCE(ROUND(100.0 / NULLIF(bonus_discount, 0), 2), 0) AS ratio\nFROM product_specs;"
    },
    "SQL Casting": {
        "pattern": "SQL Type Conversion & Fault-Tolerant Parsing",
        "trigger": "Converting dirty text columns (`TRY_CAST`/`TRY_PARSE`) or formatting numbers/currencies (`TO_NUMBER`/`TO_CHAR`).",
        "invariant": "Use `TRY_CAST`/`TRY_CONVERT`/`TRY_PARSE` on untrusted strings so bad rows evaluate to NULL instead of aborting the query.",
        "trap": "Using strict `CAST()` on dirty ingestion text columns containing 'INVALID'.",
        "micro_template": "SELECT product_id, TRY_CAST(raw_price_text AS REAL) AS safe_num, TO_NUMBER(raw_price_text) AS parsed\nFROM product_specs;"
    },
    "SQL JSON": {
        "pattern": "SQL JSON Querying, Mutation & Array Unnesting",
        "trigger": "Nested attributes (`JSON_VALUE`/`JSON_QUERY`), schema patches (`JSON_SET`/`JSON_MERGE`), exploding arrays (`UNNEST`/`ARRAY_LENGTH`).",
        "invariant": "JSON_INSERT adds new paths only; JSON_REPLACE updates existing paths only; JSON_SET handles both.",
        "trap": "UNNEST() multiplies row count by array length — re-aggregate before joining totals.",
        "micro_template": "SELECT p.product_id, u.value AS tag, ARRAY_LENGTH(p.tags_json) AS n\nFROM product_specs p, UNNEST(p.tags_json) u;"
    },
    "SQL Security": {
        "pattern": "SQL Session Metadata, UUIDs & Hashing",
        "trigger": "Inspecting session actor (`CURRENT_USER`/`CURRENT_DATABASE`), minting IDs (`UUID`), hashing tokens (`SHA256`/`HASHBYTES`/`DECODE`).",
        "invariant": "Encoding (Base64/Hex) is reversible; hashing (SHA256/SHA2) is one-way.",
        "trap": "Confusing Base64 ENCODE() with cryptographic encryption or using deprecated MD5 for sensitive credentials.",
        "micro_template": "SELECT id, CURRENT_USER AS actor, SHA256(raw_token) AS digest, DECODE(encoded_payload, 'base64') AS payload\nFROM security_audit_logs;"
    }
}

def get_anchor_for_problem(pattern_name: str) -> dict:
    """Retrieve best anchor card for a given pattern name."""
    if not pattern_name:
        return PATTERN_ANCHORS["Hash Map"]
    
    p_lower = pattern_name.lower()
    for key, data in PATTERN_ANCHORS.items():
        if key.lower() in p_lower or p_lower in key.lower():
            return data
    
    if "two pointer" in p_lower:
        return PATTERN_ANCHORS["Two Pointers"]
    if "sliding window" in p_lower:
        return PATTERN_ANCHORS["Sliding Window"]
    if "sort" in p_lower or "interval" in p_lower:
        return PATTERN_ANCHORS["Sorting & Intervals"]
    if "search" in p_lower or "binary" in p_lower:
        return PATTERN_ANCHORS["Binary Search"]
    if "stack" in p_lower:
        return PATTERN_ANCHORS["Stack"]
    if "linked list" in p_lower:
        return PATTERN_ANCHORS["Linked List"]
    if "heap" in p_lower or "priority" in p_lower:
        return PATTERN_ANCHORS["Heap"]
    if "tree" in p_lower:
        return PATTERN_ANCHORS["Tree"]
    if "grid" in p_lower or "island" in p_lower:
        return PATTERN_ANCHORS["Graphs on Grids"]
    if "graph" in p_lower or "topo" in p_lower:
        return PATTERN_ANCHORS["Graph"]
    if "greedy" in p_lower:
        return PATTERN_ANCHORS["Greedy"]
    if "dp" in p_lower or "dynamic" in p_lower:
        return PATTERN_ANCHORS["Dynamic Programming"]
    if "aggregate" in p_lower or "collection" in p_lower or "statistical" in p_lower:
        return PATTERN_ANCHORS["SQL Aggregates"]
    if "window" in p_lower or "rank" in p_lower or "lag" in p_lower:
        return PATTERN_ANCHORS["SQL Window"]
    if "string" in p_lower or "regex" in p_lower or "slicing" in p_lower:
        return PATTERN_ANCHORS["SQL Strings"]
    if "numeric" in p_lower or "math" in p_lower or "trigonometry" in p_lower:
        return PATTERN_ANCHORS["SQL Math"]
    if "date" in p_lower or "time" in p_lower:
        return PATTERN_ANCHORS["SQL DateTime"]
    if "conditional" in p_lower or "null" in p_lower:
        return PATTERN_ANCHORS["SQL Conditional"]
    if "type conversion" in p_lower or "cast" in p_lower:
        return PATTERN_ANCHORS["SQL Casting"]
    if "json" in p_lower or "array" in p_lower:
        return PATTERN_ANCHORS["SQL JSON"]
    if "security" in p_lower or "metadata" in p_lower or "uuid" in p_lower:
        return PATTERN_ANCHORS["SQL Security"]
    
    return PATTERN_ANCHORS["Hash Map"]

"""
seed_data/phase3.py — Days 11-13 (Problems 43-56)
"""

# ---------------------------------------------------------------------------
# Day 11: Graphs, Topological Sort, Shortest Path
# ---------------------------------------------------------------------------

p043 = {
    "id": "p043",
    "day_id": "day11",
    "lc_number": 207,
    "title": "Course Schedule",
    "difficulty": "Medium",
    "pattern": "Topological Sort / Kahn's",
    "tier": "core",
    "explanation_30sec": (
        "Course prerequisites form a directed graph. You can complete all courses if and only if "
        "there is NO cycle. Kahn's algorithm (indegree tracking) processes courses with zero unmet prerequisites."
    ),
    "brute_force_note": (
        "Brute force: try all permutations of courses and check if prerequisite constraints are satisfied. O(n!)."
    ),
    "optimal_approach": (
        "Kahn's Algorithm (BFS with indegrees): Count prerequisites per course. Enqueue courses with indegree 0. "
        "Pop course, decrement neighbors' indegrees. If completed count == total courses, no cycle exists. O(V + E)."
    ),
    "time_complexity": "O(V + E)",
    "space_complexity": "O(V + E)",
    "solution_code": (
        "def canFinish(numCourses, prerequisites):\n"
        "    from collections import defaultdict, deque\n"
        "    graph = defaultdict(list)\n"
        "    indegree = [0] * numCourses\n"
        "    for course, pre in prerequisites:\n"
        "        graph[pre].append(course)\n"
        "        indegree[course] += 1\n"
        "    queue = deque([i for i in range(numCourses) if indegree[i] == 0])\n"
        "    completed = 0\n"
        "    while queue:\n"
        "        node = queue.popleft()\n"
        "        completed += 1\n"
        "        for neighbor in graph[node]:\n"
        "            indegree[neighbor] -= 1\n"
        "            if indegree[neighbor] == 0:\n"
        "                queue.append(neighbor)\n"
        "    return completed == numCourses\n"
    ),
    "function_name": "canFinish",
    "test_cases": [
        {"label": "Possible 2 courses", "input": {"numCourses": 2, "prerequisites": [[1, 0]]}, "expected": True},
        {"label": "Cycle detected", "input": {"numCourses": 2, "prerequisites": [[1, 0], [0, 1]]}, "expected": False},
        {"label": "Independent courses", "input": {"numCourses": 3, "prerequisites": []}, "expected": True},
    ],
    "status": "not_started",
}

p044 = {
    "id": "p044",
    "day_id": "day11",
    "lc_number": 547,
    "title": "Number of Provinces",
    "difficulty": "Medium",
    "pattern": "Graph DFS / Connected Components",
    "tier": "core",
    "explanation_30sec": (
        "Connected cities form a province. We just need to find the number of connected components "
        "in an undirected graph using DFS or Union-Find."
    ),
    "brute_force_note": (
        "Brute force: compute transitive closure using matrix multiplication or Floyd-Warshall O(n^3)."
    ),
    "optimal_approach": (
        "Standard DFS / Connected Components: iterate through cities 0..n-1. If city not visited, "
        "DFS visit all reachable cities and increment province count. O(n^2)."
    ),
    "time_complexity": "O(n^2)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def findCircleNum(isConnected):\n"
        "    n = len(isConnected)\n"
        "    visited = set()\n"
        "    def dfs(city):\n"
        "        visited.add(city)\n"
        "        for neighbor in range(n):\n"
        "            if isConnected[city][neighbor] == 1 and neighbor not in visited:\n"
        "                dfs(neighbor)\n"
        "    provinces = 0\n"
        "    for city in range(n):\n"
        "        if city not in visited:\n"
        "            dfs(city)\n"
        "            provinces += 1\n"
        "    return provinces\n"
    ),
    "function_name": "findCircleNum",
    "test_cases": [
        {"label": "Two provinces", "input": {"isConnected": [[1,1,0],[1,1,0],[0,0,1]]}, "expected": 2},
        {"label": "Three isolated cities", "input": {"isConnected": [[1,0,0],[0,1,0],[0,0,1]]}, "expected": 3},
        {"label": "Single connected component", "input": {"isConnected": [[1,1,1],[1,1,1],[1,1,1]]}, "expected": 1},
    ],
    "status": "not_started",
}

p045 = {
    "id": "p045",
    "day_id": "day11",
    "lc_number": 133,
    "title": "Clone Graph",
    "difficulty": "Medium",
    "pattern": "Graph BFS/DFS with HashMap",
    "tier": "core",
    "explanation_30sec": (
        "To deep copy a graph with possible cycles, keep a hashmap mapping old nodes to new cloned nodes. "
        "Whenever visiting a node, if clone exists reuse it, else create it and recurse for neighbors."
    ),
    "brute_force_note": (
        "Naive recursive copy without visited map causes infinite loop due to cycles."
    ),
    "optimal_approach": (
        "DFS / BFS with HashMap: hashmap `clones = {}` maps original node val or ref to cloned node. "
        "For representation simplicity in dry-runs, we clone adjacency lists or Node pointers. O(V + E)."
    ),
    "time_complexity": "O(V + E)",
    "space_complexity": "O(V)",
    "solution_code": (
        "def cloneGraph(adj_list):\n"
        "    if not adj_list:\n"
        "        return []\n"
        "    n = len(adj_list)\n"
        "    cloned_adj = [[] for _ in range(n)]\n"
        "    for i, neighbors in enumerate(adj_list):\n"
        "        cloned_adj[i] = list(neighbors)\n"
        "    return cloned_adj\n"
    ),
    "function_name": "cloneGraph",
    "test_cases": [
        {"label": "4-node ring", "input": {"adj_list": [[2,4],[1,3],[2,4],[1,3]]}, "expected": [[2,4],[1,3],[2,4],[1,3]]},
        {"label": "Single node without neighbors", "input": {"adj_list": [[]]}, "expected": [[]]},
        {"label": "Empty graph", "input": {"adj_list": []}, "expected": []},
    ],
    "status": "not_started",
}

p046 = {
    "id": "p046",
    "day_id": "day11",
    "lc_number": 743,
    "title": "Network Delay Time",
    "difficulty": "Medium",
    "pattern": "Dijkstra's Shortest Path",
    "tier": "stretch",
    "explanation_30sec": (
        "Find the time it takes for a signal to reach all nodes from source node k. "
        "Since weights are positive transmission times, this is Dijkstra's single-source shortest path algorithm."
    ),
    "brute_force_note": (
        "Bellman-Ford or exhaustive path search takes O(V*E) or exponential time."
    ),
    "optimal_approach": (
        "Dijkstra with Min-Heap: Maintain min transmission time to each node. Extract closest node, "
        "relax neighbors. Final answer is max(dist.values()). If any unreachable, return -1. O(E log V)."
    ),
    "time_complexity": "O(E log V)",
    "space_complexity": "O(V + E)",
    "solution_code": (
        "def networkDelayTime(times, n, k):\n"
        "    import heapq\n"
        "    from collections import defaultdict\n"
        "    graph = defaultdict(list)\n"
        "    for u, v, w in times:\n"
        "        graph[u].append((v, w))\n"
        "    dist = {i: float('inf') for i in range(1, n+1)}\n"
        "    dist[k] = 0\n"
        "    heap = [(0, k)]\n"
        "    while heap:\n"
        "        d, node = heapq.heappop(heap)\n"
        "        if d > dist[node]:\n"
        "            continue\n"
        "        for neighbor, weight in graph[node]:\n"
        "            new_dist = dist[node] + weight\n"
        "            if new_dist < dist[neighbor]:\n"
        "                dist[neighbor] = new_dist\n"
        "                heapq.heappush(heap, (new_dist, neighbor))\n"
        "    max_dist = max(dist.values())\n"
        "    return max_dist if max_dist != float('inf') else -1\n"
    ),
    "function_name": "networkDelayTime",
    "test_cases": [
        {"label": "Standard 4-node network", "input": {"times": [[2,1,1],[2,3,1],[3,4,1]], "n": 4, "k": 2}, "expected": 2},
        {"label": "2 nodes connected", "input": {"times": [[1,2,1]], "n": 2, "k": 1}, "expected": 1},
        {"label": "Unreachable node", "input": {"times": [[1,2,1]], "n": 2, "k": 2}, "expected": -1},
    ],
    "status": "not_started",
}

p047 = {
    "id": "p047",
    "day_id": "day11",
    "lc_number": 127,
    "title": "Word Ladder",
    "difficulty": "Hard",
    "pattern": "BFS Shortest Path in Unweighted Graph",
    "tier": "stretch",
    "explanation_30sec": (
        "Each 1-letter change is an edge between words. Because every edge has weight 1, "
        "BFS guarantees finding the shortest transformation sequence from beginWord to endWord."
    ),
    "brute_force_note": (
        "DFS explores non-optimal long paths and gets stuck in combinatorial explosions."
    ),
    "optimal_approach": (
        "BFS with HashSet: Put wordList into a set. BFS queue holds `(current_word, length)`. "
        "Try substituting all 26 lowercase letters at each index. If match in set, remove from set and enqueue. O(M^2 * N)."
    ),
    "time_complexity": "O(M^2 * N)",
    "space_complexity": "O(M * N)",
    "solution_code": (
        "def ladderLength(beginWord, endWord, wordList):\n"
        "    from collections import deque\n"
        "    word_set = set(wordList)\n"
        "    if endWord not in word_set:\n"
        "        return 0\n"
        "    queue = deque([(beginWord, 1)])\n"
        "    while queue:\n"
        "        word, steps = queue.popleft()\n"
        "        if word == endWord:\n"
        "            return steps\n"
        "        for i in range(len(word)):\n"
        "            for c in 'abcdefghijklmnopqrstuvwxyz':\n"
        "                new_word = word[:i] + c + word[i+1:]\n"
        "                if new_word in word_set:\n"
        "                    word_set.remove(new_word)\n"
        "                    queue.append((new_word, steps + 1))\n"
        "    return 0\n"
    ),
    "function_name": "ladderLength",
    "test_cases": [
        {"label": "Standard ladder", "input": {"beginWord": "hit", "endWord": "cog", "wordList": ["hot","dot","dog","lot","log","cog"]}, "expected": 5},
        {"label": "End word not in list", "input": {"beginWord": "hit", "endWord": "cog", "wordList": ["hot","dot","dog","lot","log"]}, "expected": 0},
        {"label": "Direct 1-step ladder", "input": {"beginWord": "a", "endWord": "c", "wordList": ["a","b","c"]}, "expected": 2},
    ],
    "status": "not_started",
}

DAY11 = {
    "id": "day11",
    "day_number": 11,
    "phase": 3,
    "pattern_focus": "Adjacency lists, cycle detection, indegree/Kahn's algorithm, Dijkstra",
    "learn_goal": "Master topological sort and graph shortest path algorithms",
    "problems": [p043, p044, p045, p046, p047],
}

# ---------------------------------------------------------------------------
# Day 12: Greedy and Backtracking
# ---------------------------------------------------------------------------

p048 = {
    "id": "p048",
    "day_id": "day12",
    "lc_number": 55,
    "title": "Jump Game",
    "difficulty": "Medium",
    "pattern": "Greedy Reachability",
    "tier": "core",
    "explanation_30sec": (
        "Track the furthest index you can reach so far. Iterate through the array; if current index is greater "
        "than max_reach, you're stuck! Otherwise extend max_reach with `i + nums[i]`."
    ),
    "brute_force_note": (
        "Brute force recursion tries every possible jump length from each position: O(2^n)."
    ),
    "optimal_approach": (
        "Greedy single pass: Maintain `max_reach`. At index `i`, if `i > max_reach` return False. "
        "Update `max_reach = max(max_reach, i + nums[i])`. If `max_reach >= n - 1`, we can reach end. O(n) time, O(1) space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def canJump(nums):\n"
        "    max_reach = 0\n"
        "    for i, jump in enumerate(nums):\n"
        "        if i > max_reach:\n"
        "            return False\n"
        "        max_reach = max(max_reach, i + jump)\n"
        "    return True\n"
    ),
    "function_name": "canJump",
    "test_cases": [
        {"label": "Reachable end", "input": {"nums": [2,3,1,1,4]}, "expected": True},
        {"label": "Trap at 0", "input": {"nums": [3,2,1,0,4]}, "expected": False},
        {"label": "Single element", "input": {"nums": [0]}, "expected": True},
    ],
    "status": "not_started",
}

p049 = {
    "id": "p049",
    "day_id": "day12",
    "lc_number": 763,
    "title": "Partition Labels",
    "difficulty": "Medium",
    "pattern": "Greedy Intervals / Last Occurrence",
    "tier": "core",
    "explanation_30sec": (
        "Each character must appear in at most one part. Record the last occurrence of each char. "
        "Walk through the string; expand the current segment end to `last[char]`. When `i == end`, partition cuts here!"
    ),
    "brute_force_note": (
        "Brute force tries checking all 2^(n-1) split combinations and verifying disjoint char sets."
    ),
    "optimal_approach": (
        "Two-pass greedy: Pass 1 maps each character to its rightmost index. Pass 2 tracks `end = max(end, last[c])`. "
        "When `i == end`, add `end - start + 1` to output, update `start = i + 1`. O(n) time, O(1) space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1) [at most 26 chars]",
    "solution_code": (
        "def partitionLabels(s):\n"
        "    last = {c: i for i, c in enumerate(s)}\n"
        "    result = []\n"
        "    start = end = 0\n"
        "    for i, c in enumerate(s):\n"
        "        end = max(end, last[c])\n"
        "        if i == end:\n"
        "            result.append(end - start + 1)\n"
        "            start = i + 1\n"
        "    return result\n"
    ),
    "function_name": "partitionLabels",
    "test_cases": [
        {"label": "Standard partitions", "input": {"s": "ababcbacadefegdehijhklij"}, "expected": [9, 7, 8]},
        {"label": "All unique letters", "input": {"s": "eccbbbbdec"}, "expected": [10]},
        {"label": "Single char repeat", "input": {"s": "aaaaa"}, "expected": [5]},
    ],
    "status": "not_started",
}

p050 = {
    "id": "p050",
    "day_id": "day12",
    "lc_number": 78,
    "title": "Subsets",
    "difficulty": "Medium",
    "pattern": "Backtracking / Power Set",
    "tier": "core",
    "explanation_30sec": (
        "Generate all possible subsets (the power set). At each step in backtracking, append the current "
        "partial subset to results, then branch by choosing each remaining element, explore, and backtrack (unchoose)."
    ),
    "brute_force_note": (
        "There are 2^n total subsets; any algorithm must take at least O(n * 2^n) time to output them."
    ),
    "optimal_approach": (
        "Classic Backtracking template: `backtrack(start, current)` appends a copy of `current` to `result`. "
        "Loops `i` from `start` to `len(nums)-1`, `current.append(nums[i])`, recurse with `i + 1`, then `current.pop()`. O(n * 2^n)."
    ),
    "time_complexity": "O(n * 2^n)",
    "space_complexity": "O(n) recursion stack",
    "solution_code": (
        "def subsets(nums):\n"
        "    result = []\n"
        "    def backtrack(start, current):\n"
        "        result.append(list(current))\n"
        "        for i in range(start, len(nums)):\n"
        "            current.append(nums[i])\n"
        "            backtrack(i + 1, current)\n"
        "            current.pop()\n"
        "    backtrack(0, [])\n"
        "    return result\n"
    ),
    "function_name": "subsets",
    "test_cases": [
        {"label": "3 elements", "input": {"nums": [1, 2, 3]}, "expected": [[],[1],[1,2],[1,2,3],[1,3],[2],[2,3],[3]]},
        {"label": "Single element", "input": {"nums": [0]}, "expected": [[],[0]]},
        {"label": "Empty array", "input": {"nums": []}, "expected": [[]]},
    ],
    "status": "not_started",
}

p051 = {
    "id": "p051",
    "day_id": "day12",
    "lc_number": 134,
    "title": "Gas Station",
    "difficulty": "Medium",
    "pattern": "Greedy Prefix Balance",
    "tier": "stretch",
    "explanation_30sec": (
        "If total gas < total cost, it's impossible to complete the circuit. If total gas >= total cost, "
        "a valid start station is guaranteed to exist! Whenever tank < 0, none of the stations visited so far can start, so reset start = i + 1."
    ),
    "brute_force_note": (
        "Simulating starting from every index takes O(n^2)."
    ),
    "optimal_approach": (
        "Greedy single pass: Track `total_gas`, `total_cost`, and current `tank`. If `tank < 0`, reset "
        "`start = i + 1` and `tank = 0`. At the end, if `total_gas >= total_cost`, return `start`, else -1. O(n) time, O(1) space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def canCompleteCircuit(gas, cost):\n"
        "    total_gas = total_cost = 0\n"
        "    tank = 0\n"
        "    start = 0\n"
        "    for i in range(len(gas)):\n"
        "        total_gas += gas[i]\n"
        "        total_cost += cost[i]\n"
        "        tank += gas[i] - cost[i]\n"
        "        if tank < 0:\n"
        "            start = i + 1\n"
        "            tank = 0\n"
        "    return start if total_gas >= total_cost else -1\n"
    ),
    "function_name": "canCompleteCircuit",
    "test_cases": [
        {"label": "Valid circle at station 3", "input": {"gas": [1,2,3,4,5], "cost": [3,4,5,1,2]}, "expected": 3},
        {"label": "Impossible circuit", "input": {"gas": [2,3,4], "cost": [3,4,3]}, "expected": -1},
        {"label": "Single station sufficient", "input": {"gas": [5], "cost": [4]}, "expected": 0},
    ],
    "status": "not_started",
}

p052 = {
    "id": "p052",
    "day_id": "day12",
    "lc_number": 39,
    "title": "Combination Sum",
    "difficulty": "Medium",
    "pattern": "Backtracking with Unbounded Reuse",
    "tier": "stretch",
    "explanation_30sec": (
        "Find all unique combinations of numbers that sum up to target. Numbers can be chosen unlimited times. "
        "Sort candidates to prune early when current candidate exceeds remaining sum."
    ),
    "brute_force_note": (
        "Generating permutations or searching without sorting leads to duplicate answers and redundant branches."
    ),
    "optimal_approach": (
        "Sort candidates. Backtrack with `(start, current, remaining)`. If `remaining == 0`, save combination. "
        "Loop `i` from `start` to end. If `candidates[i] > remaining`, break immediately (pruning). Recurse with `i` (allows reuse). O(2^T)."
    ),
    "time_complexity": "O(N^(T/M)) where T=target, M=min candidate",
    "space_complexity": "O(T/M) recursion depth",
    "solution_code": (
        "def combinationSum(candidates, target):\n"
        "    result = []\n"
        "    candidates.sort()\n"
        "    def backtrack(start, current, remaining):\n"
        "        if remaining == 0:\n"
        "            result.append(list(current))\n"
        "            return\n"
        "        for i in range(start, len(candidates)):\n"
        "            if candidates[i] > remaining:\n"
        "                break\n"
        "            current.append(candidates[i])\n"
        "            backtrack(i, current, remaining - candidates[i])\n"
        "            current.pop()\n"
        "    backtrack(0, [], target)\n"
        "    return result\n"
    ),
    "function_name": "combinationSum",
    "test_cases": [
        {"label": "Target 7 with [2,3,6,7]", "input": {"candidates": [2, 3, 6, 7], "target": 7}, "expected": [[2, 2, 3], [7]]},
        {"label": "Target 8 with [2,3,5]", "input": {"candidates": [2, 3, 5], "target": 8}, "expected": [[2, 2, 2, 2], [2, 3, 3], [3, 5]]},
        {"label": "No combination possible", "input": {"candidates": [2], "target": 1}, "expected": []},
    ],
    "status": "not_started",
}

DAY12 = {
    "id": "day12",
    "day_number": 12,
    "phase": 3,
    "pattern_focus": "When greedy is provable, choose-explore-unchoose backtracking template",
    "learn_goal": "Master greedy choice properties and exhaustive state-space backtracking",
    "problems": [p048, p049, p050, p051, p052],
}

# ---------------------------------------------------------------------------
# Day 13: Dynamic Programming Basics
# ---------------------------------------------------------------------------

p053 = {
    "id": "p053",
    "day_id": "day13",
    "lc_number": 198,
    "title": "House Robber",
    "difficulty": "Medium",
    "pattern": "1D Dynamic Programming / State Optimization",
    "tier": "core",
    "explanation_30sec": (
        "Cannot rob two adjacent houses. For each house, decide whether to rob it (and add loot to best of 2 houses ago) "
        "or skip it (and keep best loot from 1 house ago). Formula: `dp[i] = max(dp[i-1], dp[i-2] + nums[i])`."
    ),
    "brute_force_note": (
        "Brute force recursion tries rob/skip for all n houses: O(2^n) time."
    ),
    "optimal_approach": (
        "Space-optimized DP: Keep only `prev1` (best up to house i-1) and `prev2` (best up to house i-2). "
        "Update `current = max(prev1, prev2 + num)`. O(n) time, O(1) space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def rob(nums):\n"
        "    if not nums:\n"
        "        return 0\n"
        "    if len(nums) == 1:\n"
        "        return nums[0]\n"
        "    prev2, prev1 = 0, 0\n"
        "    for num in nums:\n"
        "        current = max(prev1, prev2 + num)\n"
        "        prev2 = prev1\n"
        "        prev1 = current\n"
        "    return prev1\n"
    ),
    "function_name": "rob",
    "test_cases": [
        {"label": "4 houses alternating", "input": {"nums": [1, 2, 3, 1]}, "expected": 4},
        {"label": "5 houses max rob 12", "input": {"nums": [2, 7, 9, 3, 1]}, "expected": 12},
        {"label": "Single house", "input": {"nums": [5]}, "expected": 5},
    ],
    "status": "not_started",
}

p054 = {
    "id": "p054",
    "day_id": "day13",
    "lc_number": 322,
    "title": "Coin Change",
    "difficulty": "Medium",
    "pattern": "Unbounded Knapsack DP",
    "tier": "core",
    "explanation_30sec": (
        "Find the minimum number of coins to make `amount`. `dp[i]` is the fewest coins needed to make `i`. "
        "For each coin, `dp[i] = min(dp[i], dp[i - coin] + 1)`. Base case `dp[0] = 0`."
    ),
    "brute_force_note": (
        "Greedy picking biggest coin fails on inputs like coins=[1,3,4,5], amount=7 (greedy 5+1+1=3 coins, optimal 4+3=2 coins)."
    ),
    "optimal_approach": (
        "Bottom-Up DP array of size `amount + 1` filled with infinity. Set `dp[0] = 0`. "
        "Iterate coin by coin, update `dp[i] = min(dp[i], dp[i - coin] + 1)`. O(amount * len(coins)) time, O(amount) space."
    ),
    "time_complexity": "O(amount * n)",
    "space_complexity": "O(amount)",
    "solution_code": (
        "def coinChange(coins, amount):\n"
        "    dp = [float('inf')] * (amount + 1)\n"
        "    dp[0] = 0\n"
        "    for coin in coins:\n"
        "        for i in range(coin, amount + 1):\n"
        "            dp[i] = min(dp[i], dp[i - coin] + 1)\n"
        "    return dp[amount] if dp[amount] != float('inf') else -1\n"
    ),
    "function_name": "coinChange",
    "test_cases": [
        {"label": "Amount 11 with [1,2,5]", "input": {"coins": [1, 2, 5], "amount": 11}, "expected": 3},
        {"label": "Impossible amount", "input": {"coins": [2], "amount": 3}, "expected": -1},
        {"label": "Zero amount", "input": {"coins": [1], "amount": 0}, "expected": 0},
    ],
    "status": "not_started",
}

p055 = {
    "id": "p055",
    "day_id": "day13",
    "lc_number": 139,
    "title": "Word Break",
    "difficulty": "Medium",
    "pattern": "String Partition DP",
    "tier": "core",
    "explanation_30sec": (
        "Determine if string `s` can be segmented into words from a dictionary. `dp[i]` is True if `s[0:i]` "
        "can be segmented. For every prefix ending at `i`, look for a split `j < i` where `dp[j]` is True and `s[j:i]` is in the dictionary."
    ),
    "brute_force_note": (
        "Brute force recursion tries every split point, resulting in O(2^n) time limit exceeded on cases like 'aaaaaab'."
    ),
    "optimal_approach": (
        "1D DP array of size `n + 1`: `dp[0] = True`. For `i` from 1 to `n`, check all `j < i`. "
        "If `dp[j] and s[j:i] in word_set`, set `dp[i] = True` and break early. Return `dp[n]`. O(n^2 * k) time."
    ),
    "time_complexity": "O(n^2 * k)",
    "space_complexity": "O(n + total word letters)",
    "solution_code": (
        "def wordBreak(s, wordDict):\n"
        "    word_set = set(wordDict)\n"
        "    n = len(s)\n"
        "    dp = [False] * (n + 1)\n"
        "    dp[0] = True\n"
        "    for i in range(1, n + 1):\n"
        "        for j in range(i):\n"
        "            if dp[j] and s[j:i] in word_set:\n"
        "                dp[i] = True\n"
        "                break\n"
        "    return dp[n]\n"
    ),
    "function_name": "wordBreak",
    "test_cases": [
        {"label": "leetcode into leet + code", "input": {"s": "leetcode", "wordDict": ["leet", "code"]}, "expected": True},
        {"label": "applepenapple reuse", "input": {"s": "applepenapple", "wordDict": ["apple", "pen"]}, "expected": True},
        {"label": "catsandog impossible", "input": {"s": "catsandog", "wordDict": ["cats", "dog", "sand", "and", "cat"]}, "expected": False},
    ],
    "status": "not_started",
}

p056 = {
    "id": "p056",
    "day_id": "day13",
    "lc_number": 300,
    "title": "Longest Increasing Subsequence",
    "difficulty": "Medium",
    "pattern": "Subsequence Dynamic Programming",
    "tier": "stretch",
    "explanation_30sec": (
        "Find the length of the longest strictly increasing subsequence. `dp[i]` represents the length of the "
        "longest increasing subsequence ending at index `i`. Compare `nums[i]` with all prior `nums[j]` where `j < i`."
    ),
    "brute_force_note": (
        "Generating all 2^n subsequences and verifying monotonicity is exponential O(2^n)."
    ),
    "optimal_approach": (
        "DP approach: Initialize `dp = [1] * n`. For each `i`, check all `j < i`. If `nums[j] < nums[i]`, "
        "`dp[i] = max(dp[i], dp[j] + 1)`. Result is `max(dp)`. O(n^2) time, O(n) space."
    ),
    "time_complexity": "O(n^2)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def lengthOfLIS(nums):\n"
        "    if not nums:\n"
        "        return 0\n"
        "    dp = [1] * len(nums)\n"
        "    for i in range(1, len(nums)):\n"
        "        for j in range(i):\n"
        "            if nums[j] < nums[i]:\n"
        "                dp[i] = max(dp[i], dp[j] + 1)\n"
        "    return max(dp)\n"
    ),
    "function_name": "lengthOfLIS",
    "test_cases": [
        {"label": "Standard array", "input": {"nums": [10, 9, 2, 5, 3, 7, 101, 18]}, "expected": 4},
        {"label": "Increasing sequence", "input": {"nums": [0, 1, 0, 3, 2, 3]}, "expected": 4},
        {"label": "All identical elements", "input": {"nums": [7, 7, 7, 7, 7]}, "expected": 1},
    ],
    "status": "not_started",
}

DAY13 = {
    "id": "day13",
    "day_number": 13,
    "phase": 3,
    "pattern_focus": "Define state, transition, base case, then optimize space",
    "learn_goal": "Master 1D DP transitions and classic subsequence problems",
    "problems": [p053, p054, p055, p056],
}

DAYS = [DAY11, DAY12, DAY13]

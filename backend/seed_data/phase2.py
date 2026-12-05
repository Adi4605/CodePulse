"""
seed_data/phase2.py – Days 6-10 (Problems 21-42)
"""

# ---------------------------------------------------------------------------
# Day 6: Stack and Queue
# ---------------------------------------------------------------------------

p021 = {
    "id": "p021",
    "day_id": "day6",
    "lc_number": 20,
    "title": "Valid Parentheses",
    "difficulty": "Easy",
    "pattern": "Stack",
    "tier": "core",
    "explanation_30sec": (
        "Use a stack. Push open brackets. On close bracket, check if top of stack is the matching open. "
        "At the end, stack must be empty."
    ),
    "brute_force_note": (
        "Brute force: repeatedly find and remove matched pairs until none found. O(n^2)."
    ),
    "optimal_approach": (
        "Stack-based O(n): push opens, pop and match closes."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def isValid(s):\n"
        "    stack = []\n"
        "    mapping = {')': '(', '}': '{', ']': '['}\n"
        "    for char in s:\n"
        "        if char in mapping:\n"
        "            top = stack.pop() if stack else '#'\n"
        "            if mapping[char] != top:\n"
        "                return False\n"
        "        else:\n"
        "            stack.append(char)\n"
        "    return not stack\n"
    ),
    "function_name": "isValid",
    "test_cases": [
        {"label": "Standard valid", "input": {"s": "()[]{}"}, "expected": True},
        {"label": "Invalid nested", "input": {"s": "(]"}, "expected": False},
        {"label": "Deep nesting", "input": {"s": "{[]}"}, "expected": True},
    ],
    "status": "not_started",
}

p022 = {
    "id": "p022",
    "day_id": "day6",
    "lc_number": 739,
    "title": "Daily Temperatures",
    "difficulty": "Medium",
    "pattern": "Monotonic Stack",
    "tier": "core",
    "explanation_30sec": (
        "Monotonic stack (decreasing). Push indices. When you see a higher temperature, "
        "pop all smaller temperatures from stack and record the distance (i - popped_idx)."
    ),
    "brute_force_note": (
        "Brute force: for each day, scan forward until a hotter day is found. O(n^2)."
    ),
    "optimal_approach": (
        "Monotonic decreasing stack of indices. O(n) — each index is pushed and popped once."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def dailyTemperatures(temperatures):\n"
        "    result = [0] * len(temperatures)\n"
        "    stack = []\n"
        "    for i, temp in enumerate(temperatures):\n"
        "        while stack and temperatures[stack[-1]] < temp:\n"
        "            idx = stack.pop()\n"
        "            result[idx] = i - idx\n"
        "        stack.append(i)\n"
        "    return result\n"
    ),
    "function_name": "dailyTemperatures",
    "test_cases": [
        {"label": "Standard", "input": {"temperatures": [73,74,75,71,69,72,76,73]}, "expected": [1,1,4,2,1,1,0,0]},
        {"label": "Decreasing", "input": {"temperatures": [30,20,10]}, "expected": [0,0,0]},
        {"label": "Increasing", "input": {"temperatures": [30,40,50,60]}, "expected": [1,1,1,0]},
    ],
    "status": "not_started",
}

p023 = {
    "id": "p023",
    "day_id": "day6",
    "lc_number": 155,
    "title": "Min Stack",
    "difficulty": "Medium",
    "pattern": "Stack",
    "tier": "core",
    "explanation_30sec": (
        "Maintain two stacks: the main stack and a parallel min_stack. "
        "min_stack[i] = minimum of all elements from bottom up to i. "
        "Push min(new_val, min_stack.top()) in sync with main stack."
    ),
    "brute_force_note": (
        "Brute force: scan entire stack for getMin. O(n) per getMin call."
    ),
    "optimal_approach": (
        "Parallel min-tracking stack. O(1) all operations."
    ),
    "time_complexity": "O(1) per operation",
    "space_complexity": "O(n)",
    "solution_code": (
        "def minStackDemo(operations, values):\n"
        "    class MinStack:\n"
        "        def __init__(self):\n"
        "            self.stack = []\n"
        "            self.min_stack = []\n"
        "        def push(self, val):\n"
        "            self.stack.append(val)\n"
        "            min_val = min(val, self.min_stack[-1] if self.min_stack else val)\n"
        "            self.min_stack.append(min_val)\n"
        "        def pop(self):\n"
        "            self.stack.pop()\n"
        "            self.min_stack.pop()\n"
        "        def top(self):\n"
        "            return self.stack[-1]\n"
        "        def getMin(self):\n"
        "            return self.min_stack[-1]\n"
        "    ms = MinStack()\n"
        "    results = []\n"
        "    for op, val in zip(operations, values):\n"
        "        if op == 'push':\n"
        "            ms.push(val)\n"
        "            results.append(None)\n"
        "        elif op == 'pop':\n"
        "            ms.pop()\n"
        "            results.append(None)\n"
        "        elif op == 'top':\n"
        "            results.append(ms.top())\n"
        "        elif op == 'getMin':\n"
        "            results.append(ms.getMin())\n"
        "    return results\n"
    ),
    "function_name": "minStackDemo",
    "test_cases": [
        {
            "label": "Standard",
            "input": {
                "operations": ["push","push","push","getMin","pop","top","getMin"],
                "values": [-2, 0, -3, 0, 0, 0, 0]
            },
            "expected": [None, None, None, -3, None, 0, -2],
        },
        {
            "label": "Single push getMin",
            "input": {"operations": ["push","getMin"], "values": [5, 0]},
            "expected": [None, 5],
        },
        {
            "label": "Ascending push",
            "input": {"operations": ["push","push","push","getMin"], "values": [1,2,3,0]},
            "expected": [None, None, None, 1],
        },
    ],
    "status": "not_started",
}

p024 = {
    "id": "p024",
    "day_id": "day6",
    "lc_number": 394,
    "title": "Decode String",
    "difficulty": "Medium",
    "pattern": "Stack",
    "tier": "stretch",
    "explanation_30sec": (
        "Stack holds (previous_string, repeat_count) tuples. "
        "When '[' is seen, push and reset. When ']' is seen, pop and repeat current string. "
        "Digits accumulate into the current number (supports multi-digit)."
    ),
    "brute_force_note": (
        "Brute force: recursion or repeated string replacement. O(n * max_k)."
    ),
    "optimal_approach": (
        "Iterative stack: push context on '[', pop and expand on ']'. O(output length)."
    ),
    "time_complexity": "O(n * max_k) where n=length, max_k=max repeat",
    "space_complexity": "O(n)",
    "solution_code": (
        "def decodeString(s):\n"
        "    stack = []\n"
        "    current_str = ''\n"
        "    current_num = 0\n"
        "    for char in s:\n"
        "        if char.isdigit():\n"
        "            current_num = current_num * 10 + int(char)\n"
        "        elif char == '[':\n"
        "            stack.append((current_str, current_num))\n"
        "            current_str, current_num = '', 0\n"
        "        elif char == ']':\n"
        "            prev_str, num = stack.pop()\n"
        "            current_str = prev_str + num * current_str\n"
        "        else:\n"
        "            current_str += char\n"
        "    return current_str\n"
    ),
    "function_name": "decodeString",
    "test_cases": [
        {"label": "Standard", "input": {"s": "3[a]2[bc]"}, "expected": "aaabcbc"},
        {"label": "Nested", "input": {"s": "3[a2[c]]"}, "expected": "accaccacc"},
        {"label": "Multi-digit", "input": {"s": "2[abc]3[cd]ef"}, "expected": "abcabccdcdcdef"},
    ],
    "status": "not_started",
}

DAY6 = {
    "id": "day6",
    "day_number": 6,
    "phase": 2,
    "pattern_focus": "Monotonic stack, stack-based simulation",
    "learn_goal": "Use stacks for next-greater-element patterns and bracket matching",
    "problems": [p021, p022, p023, p024],
}


# ---------------------------------------------------------------------------
# Day 7: Linked List
# ---------------------------------------------------------------------------

p025 = {
    "id": "p025",
    "day_id": "day7",
    "lc_number": 206,
    "title": "Reverse Linked List",
    "difficulty": "Easy",
    "pattern": "Linked List",
    "tier": "core",
    "explanation_30sec": (
        "Walk the list with prev=None and curr=head. "
        "At each node save next, point curr.next = prev, advance prev=curr, curr=next. "
        "When curr is None, prev is the new head."
    ),
    "brute_force_note": (
        "Store all values in a list, rebuild reversed. O(n) space."
    ),
    "optimal_approach": (
        "In-place three-pointer reversal. O(n) time, O(1) space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def reverseList(head_vals):\n"
        "    class ListNode:\n"
        "        def __init__(self, val=0, next=None):\n"
        "            self.val = val\n"
        "            self.next = next\n"
        "    if not head_vals:\n"
        "        return []\n"
        "    nodes = [ListNode(v) for v in head_vals]\n"
        "    for i in range(len(nodes)-1):\n"
        "        nodes[i].next = nodes[i+1]\n"
        "    head = nodes[0]\n"
        "    prev = None\n"
        "    curr = head\n"
        "    while curr:\n"
        "        next_node = curr.next\n"
        "        curr.next = prev\n"
        "        prev = curr\n"
        "        curr = next_node\n"
        "    result = []\n"
        "    while prev:\n"
        "        result.append(prev.val)\n"
        "        prev = prev.next\n"
        "    return result\n"
    ),
    "function_name": "reverseList",
    "test_cases": [
        {"label": "Standard", "input": {"head_vals": [1, 2, 3, 4, 5]}, "expected": [5, 4, 3, 2, 1]},
        {"label": "Two nodes", "input": {"head_vals": [1, 2]}, "expected": [2, 1]},
        {"label": "Single node", "input": {"head_vals": [1]}, "expected": [1]},
    ],
    "status": "not_started",
}

p026 = {
    "id": "p026",
    "day_id": "day7",
    "lc_number": 141,
    "title": "Linked List Cycle",
    "difficulty": "Easy",
    "pattern": "Fast & Slow Pointers",
    "tier": "core",
    "explanation_30sec": (
        "Floyd's cycle detection: slow moves 1 step, fast moves 2. "
        "If there's a cycle they must meet. If fast reaches null, no cycle."
    ),
    "brute_force_note": (
        "Brute force: use a HashSet of visited nodes. O(n) space."
    ),
    "optimal_approach": (
        "Floyd's two-pointer: O(1) space, O(n) time."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def hasCycle(head_vals):\n"
        "    class ListNode:\n"
        "        def __init__(self, val=0, next=None):\n"
        "            self.val = val\n"
        "            self.next = next\n"
        "    if not head_vals:\n"
        "        return False\n"
        "    nodes = [ListNode(v) for v in head_vals]\n"
        "    for i in range(len(nodes)-1):\n"
        "        nodes[i].next = nodes[i+1]\n"
        "    slow = fast = nodes[0]\n"
        "    while fast and fast.next:\n"
        "        slow = slow.next\n"
        "        fast = fast.next.next\n"
        "        if slow is fast:\n"
        "            return True\n"
        "    return False\n"
    ),
    "function_name": "hasCycle",
    "test_cases": [
        {"label": "No cycle", "input": {"head_vals": [3, 2, 0, -4]}, "expected": False},
        {"label": "Single node", "input": {"head_vals": [1]}, "expected": False},
        {"label": "Two nodes no cycle", "input": {"head_vals": [1, 2]}, "expected": False},
    ],
    "status": "not_started",
}

p027 = {
    "id": "p027",
    "day_id": "day7",
    "lc_number": 146,
    "title": "LRU Cache",
    "difficulty": "Medium",
    "pattern": "Linked List + Hash Map",
    "tier": "core",
    "explanation_30sec": (
        "Use Python's OrderedDict. On get, move key to end (most recent). "
        "On put, move to end; if over capacity, remove first item (least recent). "
        "O(1) average for all operations."
    ),
    "brute_force_note": (
        "Brute force: list of (key, value) pairs, O(n) per get/put."
    ),
    "optimal_approach": (
        "OrderedDict (doubly-linked list + hashmap): O(1) get and put."
    ),
    "time_complexity": "O(1) per operation",
    "space_complexity": "O(capacity)",
    "solution_code": (
        "def lruCacheDemo(capacity, operations, keys, values):\n"
        "    from collections import OrderedDict\n"
        "    cache = OrderedDict()\n"
        "    cap = capacity\n"
        "    results = []\n"
        "    for op, key, val in zip(operations, keys, values):\n"
        "        if op == 'get':\n"
        "            if key in cache:\n"
        "                cache.move_to_end(key)\n"
        "                results.append(cache[key])\n"
        "            else:\n"
        "                results.append(-1)\n"
        "        elif op == 'put':\n"
        "            if key in cache:\n"
        "                cache.move_to_end(key)\n"
        "            cache[key] = val\n"
        "            if len(cache) > cap:\n"
        "                cache.popitem(last=False)\n"
        "            results.append(None)\n"
        "    return results\n"
    ),
    "function_name": "lruCacheDemo",
    "test_cases": [
        {
            "label": "Standard",
            "input": {
                "capacity": 2,
                "operations": ["put","put","get","put","get","put","get","get","get"],
                "keys": [1, 2, 1, 3, 2, 4, 1, 3, 4],
                "values": [1, 2, 0, 3, 0, 4, 0, 0, 0]
            },
            "expected": [None, None, 1, None, -1, None, -1, 3, 4],
        },
        {
            "label": "Capacity 1",
            "input": {
                "capacity": 1,
                "operations": ["put","put","get"],
                "keys": [1, 2, 1],
                "values": [1, 2, 0]
            },
            "expected": [None, None, -1],
        },
        {
            "label": "Get miss",
            "input": {
                "capacity": 2,
                "operations": ["get","put","get"],
                "keys": [1, 1, 1],
                "values": [0, 10, 0]
            },
            "expected": [-1, None, 10],
        },
    ],
    "status": "not_started",
}

p028 = {
    "id": "p028",
    "day_id": "day7",
    "lc_number": 19,
    "title": "Remove Nth Node From End of List",
    "difficulty": "Medium",
    "pattern": "Fast & Slow Pointers",
    "tier": "stretch",
    "explanation_30sec": (
        "Two pointers: advance fast by n+1. Then move both until fast is null. "
        "Slow is now just before the node to remove. Update slow.next = slow.next.next."
    ),
    "brute_force_note": (
        "Brute force: find length, then remove (length-n)th node. Two passes."
    ),
    "optimal_approach": (
        "One-pass with two pointers offset by n+1. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def removeNthFromEnd(head_vals, n):\n"
        "    class ListNode:\n"
        "        def __init__(self, val=0, next=None):\n"
        "            self.val = val\n"
        "            self.next = next\n"
        "    nodes = [ListNode(v) for v in head_vals]\n"
        "    for i in range(len(nodes)-1):\n"
        "        nodes[i].next = nodes[i+1]\n"
        "    dummy = ListNode(0)\n"
        "    dummy.next = nodes[0] if nodes else None\n"
        "    fast = slow = dummy\n"
        "    for _ in range(n + 1):\n"
        "        if fast:\n"
        "            fast = fast.next\n"
        "    while fast:\n"
        "        fast = fast.next\n"
        "        slow = slow.next\n"
        "    if slow.next:\n"
        "        slow.next = slow.next.next\n"
        "    result = []\n"
        "    curr = dummy.next\n"
        "    while curr:\n"
        "        result.append(curr.val)\n"
        "        curr = curr.next\n"
        "    return result\n"
    ),
    "function_name": "removeNthFromEnd",
    "test_cases": [
        {"label": "Standard", "input": {"head_vals": [1,2,3,4,5], "n": 2}, "expected": [1,2,3,5]},
        {"label": "Remove head", "input": {"head_vals": [1,2], "n": 2}, "expected": [2]},
        {"label": "Single node", "input": {"head_vals": [1], "n": 1}, "expected": []},
    ],
    "status": "not_started",
}

DAY7 = {
    "id": "day7",
    "day_number": 7,
    "phase": 2,
    "pattern_focus": "Fast/slow pointers, dummy head nodes, in-place reversal",
    "learn_goal": "Manipulate linked lists with O(1) space using pointer tricks",
    "problems": [p025, p026, p027, p028],
}


# ---------------------------------------------------------------------------
# Day 8: Heap and Priority Queue
# ---------------------------------------------------------------------------

p029 = {
    "id": "p029",
    "day_id": "day8",
    "lc_number": 215,
    "title": "Kth Largest Element in an Array",
    "difficulty": "Medium",
    "pattern": "Heap",
    "tier": "core",
    "explanation_30sec": (
        "Maintain a min-heap of size k. For each element, push it. "
        "If heap exceeds k, pop the smallest. After all elements, heap[0] is the kth largest."
    ),
    "brute_force_note": (
        "Brute force: sort descending, return index k-1. O(n log n)."
    ),
    "optimal_approach": (
        "Min-heap of size k. O(n log k)."
    ),
    "time_complexity": "O(n log k)",
    "space_complexity": "O(k)",
    "solution_code": (
        "def findKthLargest(nums, k):\n"
        "    import heapq\n"
        "    heap = []\n"
        "    for num in nums:\n"
        "        heapq.heappush(heap, num)\n"
        "        if len(heap) > k:\n"
        "            heapq.heappop(heap)\n"
        "    return heap[0]\n"
    ),
    "function_name": "findKthLargest",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [3,2,1,5,6,4], "k": 2}, "expected": 5},
        {"label": "Duplicates", "input": {"nums": [3,2,3,1,2,4,5,5,6], "k": 4}, "expected": 4},
        {"label": "Single", "input": {"nums": [1], "k": 1}, "expected": 1},
    ],
    "status": "not_started",
}

p030 = {
    "id": "p030",
    "day_id": "day8",
    "lc_number": 621,
    "title": "Task Scheduler",
    "difficulty": "Medium",
    "pattern": "Greedy + Math",
    "tier": "core",
    "explanation_30sec": (
        "The most frequent task determines the frame count. "
        "result = (max_freq - 1) * (n + 1) + number_of_tasks_with_max_freq. "
        "But can't do less than total tasks."
    ),
    "brute_force_note": (
        "Brute force: simulate the scheduler with a priority queue. O(result) time."
    ),
    "optimal_approach": (
        "Math formula: gaps = (max_freq - 1) * (n + 1), add tasks sharing max_freq. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1) (at most 26 distinct tasks)",
    "solution_code": (
        "def leastInterval(tasks, n):\n"
        "    from collections import Counter\n"
        "    count = Counter(tasks)\n"
        "    max_freq = max(count.values())\n"
        "    max_count = sum(1 for v in count.values() if v == max_freq)\n"
        "    result = (max_freq - 1) * (n + 1) + max_count\n"
        "    return max(result, len(tasks))\n"
    ),
    "function_name": "leastInterval",
    "test_cases": [
        {"label": "Standard", "input": {"tasks": ["A","A","A","B","B","B"], "n": 2}, "expected": 8},
        {"label": "No cooldown", "input": {"tasks": ["A","A","A","B","B","B"], "n": 0}, "expected": 6},
        {"label": "Single task", "input": {"tasks": ["A","A","A","A","A","A"], "n": 2}, "expected": 16},
    ],
    "status": "not_started",
}

p031 = {
    "id": "p031",
    "day_id": "day8",
    "lc_number": 1046,
    "title": "Last Stone Weight",
    "difficulty": "Easy",
    "pattern": "Heap",
    "tier": "core",
    "explanation_30sec": (
        "Use a max-heap (negate values for Python min-heap). "
        "Each round, pop two heaviest. If different, push the difference back. "
        "Repeat until 0 or 1 stone remains."
    ),
    "brute_force_note": (
        "Brute force: use a sorted list and pop two max, O(n^2)."
    ),
    "optimal_approach": (
        "Max-heap. Each smash is O(log n). Total O(n log n)."
    ),
    "time_complexity": "O(n log n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def lastStoneWeight(stones):\n"
        "    import heapq\n"
        "    heap = [-s for s in stones]\n"
        "    heapq.heapify(heap)\n"
        "    while len(heap) > 1:\n"
        "        y = -heapq.heappop(heap)\n"
        "        x = -heapq.heappop(heap)\n"
        "        if x != y:\n"
        "            heapq.heappush(heap, -(y - x))\n"
        "    return -heap[0] if heap else 0\n"
    ),
    "function_name": "lastStoneWeight",
    "test_cases": [
        {"label": "Standard", "input": {"stones": [2,7,4,1,8,1]}, "expected": 1},
        {"label": "Single stone", "input": {"stones": [1]}, "expected": 1},
        {"label": "Two equal", "input": {"stones": [3,3]}, "expected": 0},
    ],
    "status": "not_started",
}

p032 = {
    "id": "p032",
    "day_id": "day8",
    "lc_number": 23,
    "title": "Merge K Sorted Lists",
    "difficulty": "Hard",
    "pattern": "Heap",
    "tier": "stretch",
    "explanation_30sec": (
        "Push all values from all lists into a min-heap. "
        "Pop one by one to get the merged sorted result. "
        "For real ListNode problems, push (val, list_index, node) tuples to handle ties."
    ),
    "brute_force_note": (
        "Brute force: collect all values, sort, rebuild. O(N log N) where N = total nodes."
    ),
    "optimal_approach": (
        "Min-heap of size k: push head of each list. Pop min, push its next. O(N log k)."
    ),
    "time_complexity": "O(N log k)",
    "space_complexity": "O(k)",
    "solution_code": (
        "def mergeKLists(lists_vals):\n"
        "    import heapq\n"
        "    heap = []\n"
        "    for i, lst in enumerate(lists_vals):\n"
        "        for j, val in enumerate(lst):\n"
        "            heapq.heappush(heap, (val, i, j))\n"
        "    result = []\n"
        "    while heap:\n"
        "        val, _, _ = heapq.heappop(heap)\n"
        "        result.append(val)\n"
        "    return result\n"
    ),
    "function_name": "mergeKLists",
    "test_cases": [
        {"label": "Standard", "input": {"lists_vals": [[1,4,5],[1,3,4],[2,6]]}, "expected": [1,1,2,3,4,4,5,6]},
        {"label": "Empty lists", "input": {"lists_vals": []}, "expected": []},
        {"label": "Single list", "input": {"lists_vals": [[1,2,3]]}, "expected": [1,2,3]},
    ],
    "status": "not_started",
}

p033 = {
    "id": "p033",
    "day_id": "day8",
    "lc_number": 295,
    "title": "Find Median from Data Stream",
    "difficulty": "Hard",
    "pattern": "Two Heaps",
    "tier": "stretch",
    "explanation_30sec": (
        "Two heaps: max-heap for lower half, min-heap for upper half. "
        "Always balance so |small| - |large| <= 1. "
        "Median = top of larger heap, or average of both tops if equal size."
    ),
    "brute_force_note": (
        "Brute force: maintain sorted array, find median each time. O(n) insertion, O(1) median."
    ),
    "optimal_approach": (
        "Two heaps. O(log n) per add, O(1) per findMedian."
    ),
    "time_complexity": "O(n log n) total",
    "space_complexity": "O(n)",
    "solution_code": (
        "def findMedianDemo(nums):\n"
        "    import heapq\n"
        "    small = []\n"
        "    large = []\n"
        "    medians = []\n"
        "    for num in nums:\n"
        "        heapq.heappush(small, -num)\n"
        "        if small and large and (-small[0]) > large[0]:\n"
        "            heapq.heappush(large, -heapq.heappop(small))\n"
        "        if len(small) > len(large) + 1:\n"
        "            heapq.heappush(large, -heapq.heappop(small))\n"
        "        elif len(large) > len(small):\n"
        "            heapq.heappush(small, -heapq.heappop(large))\n"
        "        if len(small) == len(large):\n"
        "            medians.append((-small[0] + large[0]) / 2)\n"
        "        else:\n"
        "            medians.append(float(-small[0]))\n"
        "    return medians\n"
    ),
    "function_name": "findMedianDemo",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [1, 2]}, "expected": [1.0, 1.5]},
        {"label": "Three elements", "input": {"nums": [1, 2, 3]}, "expected": [1.0, 1.5, 2.0]},
        {"label": "Single", "input": {"nums": [5]}, "expected": [5.0]},
    ],
    "status": "not_started",
}

DAY8 = {
    "id": "day8",
    "day_number": 8,
    "phase": 2,
    "pattern_focus": "Min/max heaps for dynamic ordered data",
    "learn_goal": "Use heaps for top-k, streaming, and scheduling problems",
    "problems": [p029, p030, p031, p032, p033],
}


# ---------------------------------------------------------------------------
# Day 9: Trees
# ---------------------------------------------------------------------------

p034 = {
    "id": "p034",
    "day_id": "day9",
    "lc_number": 104,
    "title": "Maximum Depth of Binary Tree",
    "difficulty": "Easy",
    "pattern": "DFS Tree",
    "tier": "core",
    "explanation_30sec": (
        "DFS: depth of a node = 1 + max(depth(left), depth(right)). Base case: null node returns 0."
    ),
    "brute_force_note": (
        "No simpler brute force — recursion is already optimal."
    ),
    "optimal_approach": (
        "Recursive DFS or BFS level count. O(n) time."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(h) where h is tree height",
    "solution_code": (
        "def maxDepth(tree_vals):\n"
        "    class TreeNode:\n"
        "        def __init__(self, val=0, left=None, right=None):\n"
        "            self.val = val; self.left = left; self.right = right\n"
        "    def build(vals, i=0):\n"
        "        if i >= len(vals) or vals[i] is None: return None\n"
        "        node = TreeNode(vals[i])\n"
        "        node.left = build(vals, 2*i+1)\n"
        "        node.right = build(vals, 2*i+2)\n"
        "        return node\n"
        "    root = build(tree_vals)\n"
        "    def depth(node):\n"
        "        if not node: return 0\n"
        "        return 1 + max(depth(node.left), depth(node.right))\n"
        "    return depth(root)\n"
    ),
    "function_name": "maxDepth",
    "test_cases": [
        {"label": "Standard", "input": {"tree_vals": [3,9,20,None,None,15,7]}, "expected": 3},
        {"label": "Single node", "input": {"tree_vals": [1]}, "expected": 1},
        {"label": "Linear", "input": {"tree_vals": [1,2,None,3]}, "expected": 3},
    ],
    "status": "not_started",
}

p035 = {
    "id": "p035",
    "day_id": "day9",
    "lc_number": 102,
    "title": "Binary Tree Level Order Traversal",
    "difficulty": "Medium",
    "pattern": "BFS Tree",
    "tier": "core",
    "explanation_30sec": (
        "BFS with a queue. Process all nodes level by level. "
        "For each level, record the size, dequeue that many nodes, collect values, enqueue children."
    ),
    "brute_force_note": (
        "No brute force simpler than BFS — DFS with level tracking also works."
    ),
    "optimal_approach": (
        "BFS with deque. O(n) time and space."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def levelOrder(tree_vals):\n"
        "    from collections import deque\n"
        "    class TreeNode:\n"
        "        def __init__(self, val=0, left=None, right=None):\n"
        "            self.val = val; self.left = left; self.right = right\n"
        "    def build(vals, i=0):\n"
        "        if i >= len(vals) or vals[i] is None: return None\n"
        "        node = TreeNode(vals[i])\n"
        "        node.left = build(vals, 2*i+1)\n"
        "        node.right = build(vals, 2*i+2)\n"
        "        return node\n"
        "    root = build(tree_vals)\n"
        "    if not root: return []\n"
        "    result = []\n"
        "    queue = deque([root])\n"
        "    while queue:\n"
        "        level = []\n"
        "        for _ in range(len(queue)):\n"
        "            node = queue.popleft()\n"
        "            level.append(node.val)\n"
        "            if node.left: queue.append(node.left)\n"
        "            if node.right: queue.append(node.right)\n"
        "        result.append(level)\n"
        "    return result\n"
    ),
    "function_name": "levelOrder",
    "test_cases": [
        {"label": "Standard", "input": {"tree_vals": [3,9,20,None,None,15,7]}, "expected": [[3],[9,20],[15,7]]},
        {"label": "Single node", "input": {"tree_vals": [1]}, "expected": [[1]]},
        {"label": "Empty", "input": {"tree_vals": []}, "expected": []},
    ],
    "status": "not_started",
}

p036 = {
    "id": "p036",
    "day_id": "day9",
    "lc_number": 236,
    "title": "Lowest Common Ancestor of a Binary Tree",
    "difficulty": "Medium",
    "pattern": "DFS Tree",
    "tier": "core",
    "explanation_30sec": (
        "Recursively search left and right subtrees. "
        "If current node is p or q, return it. "
        "If both sides return non-null, current node is the LCA."
    ),
    "brute_force_note": (
        "Brute force: find root-to-p and root-to-q paths, find last common node. O(n)."
    ),
    "optimal_approach": (
        "Single-pass DFS. When both left and right return non-null, current node is LCA. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(h)",
    "solution_code": (
        "def lowestCommonAncestor(tree_vals, p_val, q_val):\n"
        "    class TreeNode:\n"
        "        def __init__(self, val=0, left=None, right=None):\n"
        "            self.val = val; self.left = left; self.right = right\n"
        "    def build(vals, i=0):\n"
        "        if i >= len(vals) or vals[i] is None: return None\n"
        "        node = TreeNode(vals[i])\n"
        "        node.left = build(vals, 2*i+1)\n"
        "        node.right = build(vals, 2*i+2)\n"
        "        return node\n"
        "    root = build(tree_vals)\n"
        "    def lca(node, p, q):\n"
        "        if not node or node.val == p or node.val == q:\n"
        "            return node\n"
        "        left = lca(node.left, p, q)\n"
        "        right = lca(node.right, p, q)\n"
        "        if left and right: return node\n"
        "        return left or right\n"
        "    result = lca(root, p_val, q_val)\n"
        "    return result.val if result else None\n"
    ),
    "function_name": "lowestCommonAncestor",
    "test_cases": [
        {"label": "Standard", "input": {"tree_vals": [3,5,1,6,2,0,8,None,None,7,4], "p_val": 5, "q_val": 1}, "expected": 3},
        {"label": "Ancestor", "input": {"tree_vals": [3,5,1,6,2,0,8,None,None,7,4], "p_val": 5, "q_val": 4}, "expected": 5},
        {"label": "Root LCA", "input": {"tree_vals": [1,2,3], "p_val": 2, "q_val": 3}, "expected": 1},
    ],
    "status": "not_started",
}

p037 = {
    "id": "p037",
    "day_id": "day9",
    "lc_number": 98,
    "title": "Validate Binary Search Tree",
    "difficulty": "Medium",
    "pattern": "DFS Tree",
    "tier": "stretch",
    "explanation_30sec": (
        "Pass valid range (min_val, max_val) to each recursive call. "
        "Left child must have val < current; right must have val > current. "
        "Narrow the range at each level."
    ),
    "brute_force_note": (
        "Brute force: inorder traversal to list, check if list is strictly increasing."
    ),
    "optimal_approach": (
        "DFS with range constraints passed down. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(h)",
    "solution_code": (
        "def isValidBST(tree_vals):\n"
        "    class TreeNode:\n"
        "        def __init__(self, val=0, left=None, right=None):\n"
        "            self.val = val; self.left = left; self.right = right\n"
        "    def build(vals, i=0):\n"
        "        if i >= len(vals) or vals[i] is None: return None\n"
        "        node = TreeNode(vals[i])\n"
        "        node.left = build(vals, 2*i+1)\n"
        "        node.right = build(vals, 2*i+2)\n"
        "        return node\n"
        "    root = build(tree_vals)\n"
        "    def validate(node, min_val=float('-inf'), max_val=float('inf')):\n"
        "        if not node: return True\n"
        "        if node.val <= min_val or node.val >= max_val: return False\n"
        "        return validate(node.left, min_val, node.val) and validate(node.right, node.val, max_val)\n"
        "    return validate(root)\n"
    ),
    "function_name": "isValidBST",
    "test_cases": [
        {"label": "Valid BST", "input": {"tree_vals": [2,1,3]}, "expected": True},
        {"label": "Invalid BST", "input": {"tree_vals": [5,1,4,None,None,3,6]}, "expected": False},
        {"label": "Tricky", "input": {"tree_vals": [5,4,6,None,None,3,7]}, "expected": False},
    ],
    "status": "not_started",
}

p038 = {
    "id": "p038",
    "day_id": "day9",
    "lc_number": 199,
    "title": "Binary Tree Right Side View",
    "difficulty": "Medium",
    "pattern": "BFS Tree",
    "tier": "stretch",
    "explanation_30sec": (
        "BFS level-order traversal. At each level, the last node visible from the right. "
        "Alternatively DFS: visit right child first, record first node seen at each depth."
    ),
    "brute_force_note": (
        "No simpler approach — BFS is already optimal."
    ),
    "optimal_approach": (
        "BFS: append the first dequeued node at each level (process right-to-left). O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def rightSideView(tree_vals):\n"
        "    from collections import deque\n"
        "    class TreeNode:\n"
        "        def __init__(self, val=0, left=None, right=None):\n"
        "            self.val = val; self.left = left; self.right = right\n"
        "    def build(vals, i=0):\n"
        "        if i >= len(vals) or vals[i] is None: return None\n"
        "        node = TreeNode(vals[i])\n"
        "        node.left = build(vals, 2*i+1)\n"
        "        node.right = build(vals, 2*i+2)\n"
        "        return node\n"
        "    root = build(tree_vals)\n"
        "    if not root: return []\n"
        "    result = []\n"
        "    queue = deque([root])\n"
        "    while queue:\n"
        "        for i in range(len(queue)):\n"
        "            node = queue.popleft()\n"
        "            if i == 0: result.append(node.val)\n"
        "            if node.right: queue.append(node.right)\n"
        "            if node.left: queue.append(node.left)\n"
        "    return result\n"
    ),
    "function_name": "rightSideView",
    "test_cases": [
        {"label": "Standard", "input": {"tree_vals": [1,2,3,None,5,None,4]}, "expected": [1,3,4]},
        {"label": "Single node", "input": {"tree_vals": [1]}, "expected": [1]},
        {"label": "Left skewed", "input": {"tree_vals": [1,2,None,3]}, "expected": [1,2,3]},
    ],
    "status": "not_started",
}

DAY9 = {
    "id": "day9",
    "day_number": 9,
    "phase": 2,
    "pattern_focus": "DFS/BFS on trees, range constraints for BST",
    "learn_goal": "Traverse trees recursively and iteratively; solve path/level problems",
    "problems": [p034, p035, p036, p037, p038],
}


# ---------------------------------------------------------------------------
# Day 10: Graphs on Grids
# ---------------------------------------------------------------------------

p039 = {
    "id": "p039",
    "day_id": "day10",
    "lc_number": 200,
    "title": "Number of Islands",
    "difficulty": "Medium",
    "pattern": "DFS Graph",
    "tier": "core",
    "explanation_30sec": (
        "DFS flood-fill: whenever you find an unvisited '1', increment count and DFS to mark the whole island. "
        "Use a visited set or overwrite grid with '0'."
    ),
    "brute_force_note": (
        "No simpler approach — DFS/BFS is already optimal O(m*n)."
    ),
    "optimal_approach": (
        "DFS from each unvisited '1', marking connected land. O(m*n)."
    ),
    "time_complexity": "O(m * n)",
    "space_complexity": "O(m * n) recursion stack",
    "solution_code": (
        "def numIslands(grid):\n"
        "    if not grid: return 0\n"
        "    rows, cols = len(grid), len(grid[0])\n"
        "    visited = set()\n"
        "    count = 0\n"
        "    def dfs(r, c):\n"
        "        if r < 0 or r >= rows or c < 0 or c >= cols: return\n"
        "        if grid[r][c] == '0' or (r, c) in visited: return\n"
        "        visited.add((r, c))\n"
        "        for dr, dc in [(0,1),(0,-1),(1,0),(-1,0)]:\n"
        "            dfs(r+dr, c+dc)\n"
        "    for r in range(rows):\n"
        "        for c in range(cols):\n"
        "            if grid[r][c] == '1' and (r,c) not in visited:\n"
        "                dfs(r, c)\n"
        "                count += 1\n"
        "    return count\n"
    ),
    "function_name": "numIslands",
    "test_cases": [
        {
            "label": "Standard",
            "input": {"grid": [["1","1","1","1","0"],["1","1","0","1","0"],["1","1","0","0","0"],["0","0","0","0","0"]]},
            "expected": 1,
        },
        {
            "label": "Multiple islands",
            "input": {"grid": [["1","1","0","0","0"],["1","1","0","0","0"],["0","0","1","0","0"],["0","0","0","1","1"]]},
            "expected": 3,
        },
        {"label": "No land", "input": {"grid": [["0","0"],["0","0"]]}, "expected": 0},
    ],
    "status": "not_started",
}

p040 = {
    "id": "p040",
    "day_id": "day10",
    "lc_number": 994,
    "title": "Rotting Oranges",
    "difficulty": "Medium",
    "pattern": "BFS Graph",
    "tier": "core",
    "explanation_30sec": (
        "Multi-source BFS: start from all rotten oranges simultaneously. "
        "Each BFS level = 1 minute. Track fresh count. If fresh > 0 at end, return -1."
    ),
    "brute_force_note": (
        "Brute force: simulate minute by minute, scanning full grid each time. O(m*n * minutes)."
    ),
    "optimal_approach": (
        "Multi-source BFS. O(m*n)."
    ),
    "time_complexity": "O(m * n)",
    "space_complexity": "O(m * n)",
    "solution_code": (
        "def orangesRotting(grid):\n"
        "    from collections import deque\n"
        "    rows, cols = len(grid), len(grid[0])\n"
        "    queue = deque()\n"
        "    fresh = 0\n"
        "    for r in range(rows):\n"
        "        for c in range(cols):\n"
        "            if grid[r][c] == 2:\n"
        "                queue.append((r, c, 0))\n"
        "            elif grid[r][c] == 1:\n"
        "                fresh += 1\n"
        "    minutes = 0\n"
        "    while queue:\n"
        "        r, c, time = queue.popleft()\n"
        "        for dr, dc in [(0,1),(0,-1),(1,0),(-1,0)]:\n"
        "            nr, nc = r+dr, c+dc\n"
        "            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:\n"
        "                grid[nr][nc] = 2\n"
        "                fresh -= 1\n"
        "                minutes = max(minutes, time + 1)\n"
        "                queue.append((nr, nc, time + 1))\n"
        "    return minutes if fresh == 0 else -1\n"
    ),
    "function_name": "orangesRotting",
    "test_cases": [
        {"label": "Standard", "input": {"grid": [[2,1,1],[1,1,0],[0,1,1]]}, "expected": 4},
        {"label": "Impossible", "input": {"grid": [[2,1,1],[0,1,1],[1,0,1]]}, "expected": -1},
        {"label": "Already done", "input": {"grid": [[0,2]]}, "expected": 0},
    ],
    "status": "not_started",
}

p041 = {
    "id": "p041",
    "day_id": "day10",
    "lc_number": 695,
    "title": "Max Area of Island",
    "difficulty": "Medium",
    "pattern": "DFS Graph",
    "tier": "core",
    "explanation_30sec": (
        "DFS flood-fill returning the area of each island. "
        "For each unvisited 1, run DFS that returns 1 + area of all 4 neighbors. "
        "Track global maximum."
    ),
    "brute_force_note": (
        "No simpler approach — DFS is already optimal."
    ),
    "optimal_approach": (
        "DFS returning island area. O(m*n)."
    ),
    "time_complexity": "O(m * n)",
    "space_complexity": "O(m * n)",
    "solution_code": (
        "def maxAreaOfIsland(grid):\n"
        "    rows, cols = len(grid), len(grid[0])\n"
        "    visited = set()\n"
        "    def dfs(r, c):\n"
        "        if r < 0 or r >= rows or c < 0 or c >= cols: return 0\n"
        "        if grid[r][c] == 0 or (r, c) in visited: return 0\n"
        "        visited.add((r, c))\n"
        "        return 1 + dfs(r+1,c) + dfs(r-1,c) + dfs(r,c+1) + dfs(r,c-1)\n"
        "    return max(dfs(r, c) for r in range(rows) for c in range(cols))\n"
    ),
    "function_name": "maxAreaOfIsland",
    "test_cases": [
        {
            "label": "Standard",
            "input": {"grid": [[0,0,1,0,0,0,0,1,0,0,0,0,0],[0,0,0,0,0,0,0,1,1,1,0,0,0],[0,1,1,0,1,0,0,0,0,0,0,0,0],[0,1,0,0,1,1,0,0,1,0,1,0,0],[0,1,0,0,1,1,0,0,1,1,1,0,0],[0,0,0,0,0,0,0,0,0,0,1,0,0],[0,0,0,0,0,0,0,1,1,1,0,0,0],[0,0,0,0,0,0,0,1,1,0,0,0,0]]},
            "expected": 6,
        },
        {"label": "No island", "input": {"grid": [[0,0,0,0,0,0,0,0]]}, "expected": 0},
        {"label": "Single cell", "input": {"grid": [[1]]}, "expected": 1},
    ],
    "status": "not_started",
}

p042 = {
    "id": "p042",
    "day_id": "day10",
    "lc_number": 542,
    "title": "01 Matrix",
    "difficulty": "Medium",
    "pattern": "BFS Graph",
    "tier": "stretch",
    "explanation_30sec": (
        "Multi-source BFS starting from all 0-cells. "
        "Initialize dist[0-cells]=0, dist[1-cells]=inf. "
        "BFS propagates shortest distances outward from every 0 simultaneously."
    ),
    "brute_force_note": (
        "Brute force: for each 1-cell, BFS to find nearest 0. O(m^2 * n^2)."
    ),
    "optimal_approach": (
        "Multi-source BFS from all zeros at once. O(m*n)."
    ),
    "time_complexity": "O(m * n)",
    "space_complexity": "O(m * n)",
    "solution_code": (
        "def updateMatrix(mat):\n"
        "    from collections import deque\n"
        "    rows, cols = len(mat), len(mat[0])\n"
        "    dist = [[float('inf')] * cols for _ in range(rows)]\n"
        "    queue = deque()\n"
        "    for r in range(rows):\n"
        "        for c in range(cols):\n"
        "            if mat[r][c] == 0:\n"
        "                dist[r][c] = 0\n"
        "                queue.append((r, c))\n"
        "    while queue:\n"
        "        r, c = queue.popleft()\n"
        "        for dr, dc in [(0,1),(0,-1),(1,0),(-1,0)]:\n"
        "            nr, nc = r+dr, c+dc\n"
        "            if 0 <= nr < rows and 0 <= nc < cols:\n"
        "                if dist[r][c] + 1 < dist[nr][nc]:\n"
        "                    dist[nr][nc] = dist[r][c] + 1\n"
        "                    queue.append((nr, nc))\n"
        "    return dist\n"
    ),
    "function_name": "updateMatrix",
    "test_cases": [
        {"label": "Standard", "input": {"mat": [[0,0,0],[0,1,0],[0,0,0]]}, "expected": [[0,0,0],[0,1,0],[0,0,0]]},
        {"label": "Corner 1s", "input": {"mat": [[0,0,0],[0,1,0],[1,1,1]]}, "expected": [[0,0,0],[0,1,0],[1,2,1]]},
        {"label": "All zeros", "input": {"mat": [[0]]}, "expected": [[0]]},
    ],
    "status": "not_started",
}

DAY10 = {
    "id": "day10",
    "day_number": 10,
    "phase": 2,
    "pattern_focus": "Grid DFS/BFS, multi-source BFS",
    "learn_goal": "Apply graph traversal techniques to 2D grid problems",
    "problems": [p039, p040, p041, p042],
}


DAYS = [DAY6, DAY7, DAY8, DAY9, DAY10]

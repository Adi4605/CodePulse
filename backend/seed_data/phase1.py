"""
seed_data/phase1.py – Days 1-5 (Problems 1-20)
"""

# ---------------------------------------------------------------------------
# Day 1: Arrays and Hashing
# ---------------------------------------------------------------------------

p001 = {
    "id": "p001",
    "day_id": "day1",
    "lc_number": 1,
    "title": "Two Sum",
    "difficulty": "Easy",
    "pattern": "Hash Map",
    "tier": "core",
    "explanation_30sec": (
        "You're looking for two numbers that add up to target. As you walk through the array, "
        "for each number, you check 'have I seen target-thisNumber before?' HashMap does that lookup in O(1). "
        "Store each number's index as you go, and check the complement before inserting."
    ),
    "brute_force_note": (
        "Brute force: nested loops — for each i, scan all j>i to find nums[i]+nums[j]==target. O(n^2) time."
    ),
    "optimal_approach": (
        "One-pass HashMap: iterate once, compute complement = target - num. "
        "If complement is in the map, return [map[complement], i]. Otherwise store num→i."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def twoSum(nums, target):\n"
        "    seen = {}\n"
        "    for i, num in enumerate(nums):\n"
        "        complement = target - num\n"
        "        if complement in seen:\n"
        "            return [seen[complement], i]\n"
        "        seen[num] = i\n"
        "    return []\n"
    ),
    "function_name": "twoSum",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [2, 7, 11, 15], "target": 9}, "expected": [0, 1]},
        {"label": "Duplicate values", "input": {"nums": [3, 3], "target": 6}, "expected": [0, 1]},
        {"label": "Answer not at start", "input": {"nums": [3, 2, 4], "target": 6}, "expected": [1, 2]},
    ],
    "status": "not_started",
}

p002 = {
    "id": "p002",
    "day_id": "day1",
    "lc_number": 49,
    "title": "Group Anagrams",
    "difficulty": "Medium",
    "pattern": "Hash Map",
    "tier": "core",
    "explanation_30sec": (
        "Sort each word's letters — anagrams produce the same sorted string, so use that as a HashMap key. "
        "Group all words sharing the same key together."
    ),
    "brute_force_note": (
        "Brute force: for every pair of strings check if they are anagrams by sorting both — O(n^2 * k log k)."
    ),
    "optimal_approach": (
        "Use a defaultdict(list). For each word, compute key = tuple(sorted(word)). "
        "Append the original word to groups[key]. Return list(groups.values())."
    ),
    "time_complexity": "O(n * k log k) where k is max word length",
    "space_complexity": "O(n * k)",
    "solution_code": (
        "def groupAnagrams(strs):\n"
        "    from collections import defaultdict\n"
        "    groups = defaultdict(list)\n"
        "    for s in strs:\n"
        "        key = tuple(sorted(s))\n"
        "        groups[key].append(s)\n"
        "    return list(groups.values())\n"
    ),
    "function_name": "groupAnagrams",
    "test_cases": [
        {
            "label": "Standard",
            "input": {"strs": ["eat", "tea", "tan", "ate", "nat", "bat"]},
            "expected": [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]],
        },
        {"label": "Empty input", "input": {"strs": [""]}, "expected": [[""]]},
        {"label": "Single string", "input": {"strs": ["a"]}, "expected": [["a"]]},
    ],
    "status": "not_started",
}

p003 = {
    "id": "p003",
    "day_id": "day1",
    "lc_number": 347,
    "title": "Top K Frequent Elements",
    "difficulty": "Medium",
    "pattern": "Bucket Sort",
    "tier": "core",
    "explanation_30sec": (
        "Count frequencies with a Counter. Then use bucket sort: create an array of size n+1 where index = frequency. "
        "Scan buckets from highest frequency downward until you collect k elements."
    ),
    "brute_force_note": (
        "Brute force: count frequencies, sort by frequency descending, take first k. O(n log n)."
    ),
    "optimal_approach": (
        "Bucket sort by frequency. Bucket[freq] = list of numbers with that frequency. "
        "Then read from high to low frequency until k elements collected. O(n) time."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def topKFrequent(nums, k):\n"
        "    from collections import Counter\n"
        "    count = Counter(nums)\n"
        "    bucket = [[] for _ in range(len(nums) + 1)]\n"
        "    for num, freq in count.items():\n"
        "        bucket[freq].append(num)\n"
        "    result = []\n"
        "    for i in range(len(bucket) - 1, 0, -1):\n"
        "        result.extend(bucket[i])\n"
        "        if len(result) >= k:\n"
        "            break\n"
        "    return result[:k]\n"
    ),
    "function_name": "topKFrequent",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [1, 1, 1, 2, 2, 3], "k": 2}, "expected": [1, 2]},
        {"label": "Single element", "input": {"nums": [1], "k": 1}, "expected": [1]},
        {"label": "All unique", "input": {"nums": [4, 1, -1, 2, -1, 2, 3], "k": 2}, "expected": [-1, 2]},
    ],
    "status": "not_started",
}

p004 = {
    "id": "p004",
    "day_id": "day1",
    "lc_number": 238,
    "title": "Product of Array Except Self",
    "difficulty": "Medium",
    "pattern": "Prefix / Suffix Product",
    "tier": "stretch",
    "explanation_30sec": (
        "For each position, the answer is (product of everything to the left) * (product of everything to the right). "
        "First pass builds left products; second pass (right-to-left) multiplies in right products in-place."
    ),
    "brute_force_note": (
        "Brute force: for each index i, multiply all elements except nums[i]. O(n^2)."
    ),
    "optimal_approach": (
        "Two-pass O(n): result[i] = left product up to i-1. "
        "Then multiply right product from right side in a single pass."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1) extra (output array not counted)",
    "solution_code": (
        "def productExceptSelf(nums):\n"
        "    n = len(nums)\n"
        "    result = [1] * n\n"
        "    left = 1\n"
        "    for i in range(n):\n"
        "        result[i] = left\n"
        "        left *= nums[i]\n"
        "    right = 1\n"
        "    for i in range(n - 1, -1, -1):\n"
        "        result[i] *= right\n"
        "        right *= nums[i]\n"
        "    return result\n"
    ),
    "function_name": "productExceptSelf",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [1, 2, 3, 4]}, "expected": [24, 12, 8, 6]},
        {"label": "Contains zero", "input": {"nums": [-1, 1, 0, -3, 3]}, "expected": [0, 0, 9, 0, 0]},
        {"label": "Two elements", "input": {"nums": [2, 3]}, "expected": [3, 2]},
    ],
    "status": "not_started",
}

DAY1 = {
    "id": "day1",
    "day_number": 1,
    "phase": 1,
    "pattern_focus": "HashMap frequency counting, bucket sort idea",
    "learn_goal": "Master HashMap for O(1) lookups and frequency counting",
    "problems": [p001, p002, p003, p004],
}


# ---------------------------------------------------------------------------
# Day 2: Two Pointers and Strings
# ---------------------------------------------------------------------------

p005 = {
    "id": "p005",
    "day_id": "day2",
    "lc_number": 125,
    "title": "Valid Palindrome",
    "difficulty": "Easy",
    "pattern": "Two Pointers",
    "tier": "core",
    "explanation_30sec": (
        "Use two pointers from both ends. Skip non-alphanumeric characters, then compare lowercased chars. "
        "If they ever differ, it's not a palindrome."
    ),
    "brute_force_note": (
        "Brute force: filter out non-alnum, make lowercase, compare string to its reverse. O(n) but uses extra space."
    ),
    "optimal_approach": (
        "Two pointers inward: left and right. Skip non-alnum on each side. Compare lowercased. Move inward."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def isPalindrome(s):\n"
        "    left, right = 0, len(s) - 1\n"
        "    while left < right:\n"
        "        while left < right and not s[left].isalnum():\n"
        "            left += 1\n"
        "        while left < right and not s[right].isalnum():\n"
        "            right -= 1\n"
        "        if s[left].lower() != s[right].lower():\n"
        "            return False\n"
        "        left += 1\n"
        "        right -= 1\n"
        "    return True\n"
    ),
    "function_name": "isPalindrome",
    "test_cases": [
        {"label": "Standard palindrome", "input": {"s": "A man, a plan, a canal: Panama"}, "expected": True},
        {"label": "Not a palindrome", "input": {"s": "race a car"}, "expected": False},
        {"label": "Empty string", "input": {"s": " "}, "expected": True},
    ],
    "status": "not_started",
}

p006 = {
    "id": "p006",
    "day_id": "day2",
    "lc_number": 15,
    "title": "3Sum",
    "difficulty": "Medium",
    "pattern": "Two Pointers",
    "tier": "core",
    "explanation_30sec": (
        "Sort the array. For each element i, use two pointers (left=i+1, right=end) to find pairs summing to -nums[i]. "
        "Skip duplicates to avoid repeated triplets."
    ),
    "brute_force_note": (
        "Brute force: three nested loops O(n^3). Check all triplets."
    ),
    "optimal_approach": (
        "Sort → iterate i → two pointers for remaining. Skip duplicates at i and after finding a triplet. O(n^2)."
    ),
    "time_complexity": "O(n^2)",
    "space_complexity": "O(n) for output",
    "solution_code": (
        "def threeSum(nums):\n"
        "    nums.sort()\n"
        "    result = []\n"
        "    for i in range(len(nums) - 2):\n"
        "        if i > 0 and nums[i] == nums[i-1]:\n"
        "            continue\n"
        "        left, right = i + 1, len(nums) - 1\n"
        "        while left < right:\n"
        "            total = nums[i] + nums[left] + nums[right]\n"
        "            if total == 0:\n"
        "                result.append([nums[i], nums[left], nums[right]])\n"
        "                while left < right and nums[left] == nums[left+1]:\n"
        "                    left += 1\n"
        "                while left < right and nums[right] == nums[right-1]:\n"
        "                    right -= 1\n"
        "                left += 1\n"
        "                right -= 1\n"
        "            elif total < 0:\n"
        "                left += 1\n"
        "            else:\n"
        "                right -= 1\n"
        "    return result\n"
    ),
    "function_name": "threeSum",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [-1, 0, 1, 2, -1, -4]}, "expected": [[-1, -1, 2], [-1, 0, 1]]},
        {"label": "No triplet", "input": {"nums": [0, 1, 1]}, "expected": []},
        {"label": "All zeros", "input": {"nums": [0, 0, 0]}, "expected": [[0, 0, 0]]},
    ],
    "status": "not_started",
}

p007 = {
    "id": "p007",
    "day_id": "day2",
    "lc_number": 11,
    "title": "Container With Most Water",
    "difficulty": "Medium",
    "pattern": "Two Pointers",
    "tier": "core",
    "explanation_30sec": (
        "Two pointers at both ends. Area = min(height[l], height[r]) * (r - l). "
        "Always move the pointer with the shorter bar inward — a taller bar could yield more area."
    ),
    "brute_force_note": (
        "Brute force: check every pair (i, j). O(n^2)."
    ),
    "optimal_approach": (
        "Two pointer greedy: always move the shorter side. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def maxArea(height):\n"
        "    left, right = 0, len(height) - 1\n"
        "    max_water = 0\n"
        "    while left < right:\n"
        "        water = min(height[left], height[right]) * (right - left)\n"
        "        max_water = max(max_water, water)\n"
        "        if height[left] < height[right]:\n"
        "            left += 1\n"
        "        else:\n"
        "            right -= 1\n"
        "    return max_water\n"
    ),
    "function_name": "maxArea",
    "test_cases": [
        {"label": "Standard", "input": {"height": [1, 8, 6, 2, 5, 4, 8, 3, 7]}, "expected": 49},
        {"label": "Two bars", "input": {"height": [1, 1]}, "expected": 1},
        {"label": "Increasing heights", "input": {"height": [1, 2, 3, 4, 5]}, "expected": 6},
    ],
    "status": "not_started",
}

p008 = {
    "id": "p008",
    "day_id": "day2",
    "lc_number": 42,
    "title": "Trapping Rain Water",
    "difficulty": "Hard",
    "pattern": "Two Pointers",
    "tier": "stretch",
    "explanation_30sec": (
        "Water trapped at position i = min(maxLeft, maxRight) - height[i]. "
        "Use two pointers: process whichever side has the smaller max. "
        "The smaller side's contribution is bounded by itself, not the other side."
    ),
    "brute_force_note": (
        "Brute force: for each position, find maxLeft and maxRight. O(n^2)."
    ),
    "optimal_approach": (
        "Two-pointer O(n): track left_max and right_max. "
        "If height[left] < height[right], process left side (bounded by left_max). Else process right."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def trap(height):\n"
        "    left, right = 0, len(height) - 1\n"
        "    left_max = right_max = 0\n"
        "    water = 0\n"
        "    while left < right:\n"
        "        if height[left] < height[right]:\n"
        "            if height[left] >= left_max:\n"
        "                left_max = height[left]\n"
        "            else:\n"
        "                water += left_max - height[left]\n"
        "            left += 1\n"
        "        else:\n"
        "            if height[right] >= right_max:\n"
        "                right_max = height[right]\n"
        "            else:\n"
        "                water += right_max - height[right]\n"
        "            right -= 1\n"
        "    return water\n"
    ),
    "function_name": "trap",
    "test_cases": [
        {"label": "Standard", "input": {"height": [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]}, "expected": 6},
        {"label": "Two valleys", "input": {"height": [3, 1, 2, 4, 0, 1, 3, 2]}, "expected": 8},
        {"label": "Flat", "input": {"height": [4, 2, 0, 3, 2, 5]}, "expected": 9},
    ],
    "status": "not_started",
}

DAY2 = {
    "id": "day2",
    "day_number": 2,
    "phase": 1,
    "pattern_focus": "Two pointers on sorted arrays, skipping duplicates",
    "learn_goal": "Solve O(n) problems by converging two pointers from both ends",
    "problems": [p005, p006, p007, p008],
}


# ---------------------------------------------------------------------------
# Day 3: Sliding Window and Prefix Sum
# ---------------------------------------------------------------------------

p009 = {
    "id": "p009",
    "day_id": "day3",
    "lc_number": 3,
    "title": "Longest Substring Without Repeating Characters",
    "difficulty": "Medium",
    "pattern": "Sliding Window",
    "tier": "core",
    "explanation_30sec": (
        "Maintain a window [left, right]. Track last seen index of each character. "
        "When a repeat is found inside the window, jump left past the previous occurrence. "
        "Update max window length each step."
    ),
    "brute_force_note": (
        "Brute force: check every substring for uniqueness. O(n^3) or O(n^2) with a set."
    ),
    "optimal_approach": (
        "Sliding window with a HashMap storing last seen index. "
        "Only move left forward (never backward) — O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(min(n, charset))",
    "solution_code": (
        "def lengthOfLongestSubstring(s):\n"
        "    char_index = {}\n"
        "    left = 0\n"
        "    max_len = 0\n"
        "    for right, char in enumerate(s):\n"
        "        if char in char_index and char_index[char] >= left:\n"
        "            left = char_index[char] + 1\n"
        "        char_index[char] = right\n"
        "        max_len = max(max_len, right - left + 1)\n"
        "    return max_len\n"
    ),
    "function_name": "lengthOfLongestSubstring",
    "test_cases": [
        {"label": "Standard", "input": {"s": "abcabcbb"}, "expected": 3},
        {"label": "All same", "input": {"s": "bbbbb"}, "expected": 1},
        {"label": "No repeat", "input": {"s": "pwwkew"}, "expected": 3},
    ],
    "status": "not_started",
}

p010 = {
    "id": "p010",
    "day_id": "day3",
    "lc_number": 560,
    "title": "Subarray Sum Equals K",
    "difficulty": "Medium",
    "pattern": "Prefix Sum + Hash Map",
    "tier": "core",
    "explanation_30sec": (
        "Prefix sum trick: if prefix[j] - prefix[i] = k, then subarray [i+1..j] sums to k. "
        "Store prefix sum counts in a HashMap. For each new prefix sum, check if (sum - k) was seen before."
    ),
    "brute_force_note": (
        "Brute force: compute sum of every subarray. O(n^2)."
    ),
    "optimal_approach": (
        "One-pass prefix sum with HashMap. "
        "prefix_count[0] = 1. For each position, count += prefix_count[running_sum - k]. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def subarraySum(nums, k):\n"
        "    from collections import defaultdict\n"
        "    prefix_count = defaultdict(int)\n"
        "    prefix_count[0] = 1\n"
        "    count = 0\n"
        "    running_sum = 0\n"
        "    for num in nums:\n"
        "        running_sum += num\n"
        "        count += prefix_count[running_sum - k]\n"
        "        prefix_count[running_sum] += 1\n"
        "    return count\n"
    ),
    "function_name": "subarraySum",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [1, 1, 1], "k": 2}, "expected": 2},
        {"label": "Single match", "input": {"nums": [1, 2, 3], "k": 3}, "expected": 2},
        {"label": "Negative numbers", "input": {"nums": [1, -1, 1, 1], "k": 2}, "expected": 2},
    ],
    "status": "not_started",
}

p011 = {
    "id": "p011",
    "day_id": "day3",
    "lc_number": 424,
    "title": "Longest Repeating Character Replacement",
    "difficulty": "Medium",
    "pattern": "Sliding Window",
    "tier": "core",
    "explanation_30sec": (
        "Sliding window: track the count of the most frequent character in the window. "
        "If window_size - max_count > k (too many replacements needed), shrink from left. "
        "Keep growing the window whenever valid."
    ),
    "brute_force_note": (
        "Brute force: try all substrings, check if replaceable. O(n^3)."
    ),
    "optimal_approach": (
        "Sliding window tracking max_count (most frequent char in window). "
        "When (right-left+1) - max_count > k, slide left. O(n)."
    ),
    "time_complexity": "O(n)",
    "space_complexity": "O(1) — at most 26 chars in map",
    "solution_code": (
        "def characterReplacement(s, k):\n"
        "    count = {}\n"
        "    left = 0\n"
        "    max_count = 0\n"
        "    result = 0\n"
        "    for right in range(len(s)):\n"
        "        count[s[right]] = count.get(s[right], 0) + 1\n"
        "        max_count = max(max_count, count[s[right]])\n"
        "        while (right - left + 1) - max_count > k:\n"
        "            count[s[left]] -= 1\n"
        "            left += 1\n"
        "        result = max(result, right - left + 1)\n"
        "    return result\n"
    ),
    "function_name": "characterReplacement",
    "test_cases": [
        {"label": "Standard", "input": {"s": "ABAB", "k": 2}, "expected": 4},
        {"label": "All same", "input": {"s": "AABABBA", "k": 1}, "expected": 4},
        {"label": "No replacement", "input": {"s": "AAAA", "k": 0}, "expected": 4},
    ],
    "status": "not_started",
}

p012 = {
    "id": "p012",
    "day_id": "day3",
    "lc_number": 76,
    "title": "Minimum Window Substring",
    "difficulty": "Hard",
    "pattern": "Sliding Window",
    "tier": "stretch",
    "explanation_30sec": (
        "Sliding window: expand right until you have all chars of t. "
        "Then shrink from left while still satisfying the requirement. "
        "Record the minimum valid window each time all chars are covered."
    ),
    "brute_force_note": (
        "Brute force: check every substring whether it contains all chars of t. O(n^2 * m)."
    ),
    "optimal_approach": (
        "Two-pointer sliding window with need-counter and have-counter. "
        "When have == total, try to shrink. O(n + m)."
    ),
    "time_complexity": "O(n + m)",
    "space_complexity": "O(m) where m = |t|",
    "solution_code": (
        "def minWindow(s, t):\n"
        "    from collections import Counter\n"
        "    need = Counter(t)\n"
        "    window = {}\n"
        "    have, total = 0, len(need)\n"
        "    left = 0\n"
        "    result = ''\n"
        "    result_len = float('inf')\n"
        "    for right, c in enumerate(s):\n"
        "        window[c] = window.get(c, 0) + 1\n"
        "        if c in need and window[c] == need[c]:\n"
        "            have += 1\n"
        "        while have == total:\n"
        "            if (right - left + 1) < result_len:\n"
        "                result_len = right - left + 1\n"
        "                result = s[left:right+1]\n"
        "            window[s[left]] -= 1\n"
        "            if s[left] in need and window[s[left]] < need[s[left]]:\n"
        "                have -= 1\n"
        "            left += 1\n"
        "    return result\n"
    ),
    "function_name": "minWindow",
    "test_cases": [
        {"label": "Standard", "input": {"s": "ADOBECODEBANC", "t": "ABC"}, "expected": "BANC"},
        {"label": "Same string", "input": {"s": "a", "t": "a"}, "expected": "a"},
        {"label": "Impossible", "input": {"s": "a", "t": "aa"}, "expected": ""},
    ],
    "status": "not_started",
}

DAY3 = {
    "id": "day3",
    "day_number": 3,
    "phase": 1,
    "pattern_focus": "Sliding window expand/shrink, prefix sum trick",
    "learn_goal": "Use sliding windows for contiguous subarray/substring problems",
    "problems": [p009, p010, p011, p012],
}


# ---------------------------------------------------------------------------
# Day 4: Sorting and Intervals
# ---------------------------------------------------------------------------

p013 = {
    "id": "p013",
    "day_id": "day4",
    "lc_number": 56,
    "title": "Merge Intervals",
    "difficulty": "Medium",
    "pattern": "Sorting + Intervals",
    "tier": "core",
    "explanation_30sec": (
        "Sort intervals by start time. Iterate and merge: if current start <= last merged end, "
        "extend the end; otherwise start a new interval."
    ),
    "brute_force_note": (
        "Brute force: repeatedly scan for overlapping pairs. O(n^2)."
    ),
    "optimal_approach": (
        "Sort by start. One linear scan merging overlapping intervals. O(n log n)."
    ),
    "time_complexity": "O(n log n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def merge(intervals):\n"
        "    intervals.sort(key=lambda x: x[0])\n"
        "    merged = [intervals[0]]\n"
        "    for start, end in intervals[1:]:\n"
        "        if start <= merged[-1][1]:\n"
        "            merged[-1][1] = max(merged[-1][1], end)\n"
        "        else:\n"
        "            merged.append([start, end])\n"
        "    return merged\n"
    ),
    "function_name": "merge",
    "test_cases": [
        {"label": "Standard", "input": {"intervals": [[1,3],[2,6],[8,10],[15,18]]}, "expected": [[1,6],[8,10],[15,18]]},
        {"label": "All overlap", "input": {"intervals": [[1,4],[4,5]]}, "expected": [[1,5]]},
        {"label": "No overlap", "input": {"intervals": [[1,2],[3,4],[5,6]]}, "expected": [[1,2],[3,4],[5,6]]},
    ],
    "status": "not_started",
}

p014 = {
    "id": "p014",
    "day_id": "day4",
    "lc_number": 253,
    "title": "Meeting Rooms II",
    "difficulty": "Medium",
    "pattern": "Heap + Sorting",
    "tier": "core",
    "explanation_30sec": (
        "Sort meetings by start time. Use a min-heap of end times. "
        "For each meeting, if it can reuse a room (heap top <= start), pop and push new end. "
        "Otherwise add a new room. Heap size = number of rooms needed."
    ),
    "brute_force_note": (
        "Brute force: simulate with a list of rooms, find first available room. O(n^2)."
    ),
    "optimal_approach": (
        "Sort + min-heap. O(n log n). At each new meeting, check if earliest-ending room is free."
    ),
    "time_complexity": "O(n log n)",
    "space_complexity": "O(n)",
    "solution_code": (
        "def minMeetingRooms(intervals):\n"
        "    import heapq\n"
        "    intervals.sort(key=lambda x: x[0])\n"
        "    heap = []\n"
        "    for start, end in intervals:\n"
        "        if heap and heap[0] <= start:\n"
        "            heapq.heapreplace(heap, end)\n"
        "        else:\n"
        "            heapq.heappush(heap, end)\n"
        "    return len(heap)\n"
    ),
    "function_name": "minMeetingRooms",
    "test_cases": [
        {"label": "Standard", "input": {"intervals": [[0,30],[5,10],[15,20]]}, "expected": 2},
        {"label": "No overlap", "input": {"intervals": [[7,10],[2,4]]}, "expected": 1},
        {"label": "All overlap", "input": {"intervals": [[1,5],[2,6],[3,7]]}, "expected": 3},
    ],
    "status": "not_started",
}

p015 = {
    "id": "p015",
    "day_id": "day4",
    "lc_number": 435,
    "title": "Non-overlapping Intervals",
    "difficulty": "Medium",
    "pattern": "Greedy + Intervals",
    "tier": "core",
    "explanation_30sec": (
        "Greedy: sort by end time. Keep each interval if it doesn't overlap with the previous kept one. "
        "Count how many must be removed (overlapping ones)."
    ),
    "brute_force_note": (
        "Brute force: try removing every subset to find minimum removal. Exponential."
    ),
    "optimal_approach": (
        "Sort by end time. Greedily keep intervals with earliest ends. Count removed intervals. O(n log n)."
    ),
    "time_complexity": "O(n log n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def eraseOverlapIntervals(intervals):\n"
        "    intervals.sort(key=lambda x: x[1])\n"
        "    removed = 0\n"
        "    prev_end = float('-inf')\n"
        "    for start, end in intervals:\n"
        "        if start >= prev_end:\n"
        "            prev_end = end\n"
        "        else:\n"
        "            removed += 1\n"
        "    return removed\n"
    ),
    "function_name": "eraseOverlapIntervals",
    "test_cases": [
        {"label": "Standard", "input": {"intervals": [[1,2],[2,3],[3,4],[1,3]]}, "expected": 1},
        {"label": "No overlap", "input": {"intervals": [[1,2],[1,2],[1,2]]}, "expected": 2},
        {"label": "Already clean", "input": {"intervals": [[1,2],[2,3]]}, "expected": 0},
    ],
    "status": "not_started",
}

p016 = {
    "id": "p016",
    "day_id": "day4",
    "lc_number": 973,
    "title": "K Closest Points to Origin",
    "difficulty": "Medium",
    "pattern": "Heap",
    "tier": "stretch",
    "explanation_30sec": (
        "Use a max-heap of size k (store negative distances). "
        "For each point, push; if heap exceeds k, pop the farthest. "
        "Remaining heap = k closest points."
    ),
    "brute_force_note": (
        "Brute force: compute all distances, sort, return first k. O(n log n)."
    ),
    "optimal_approach": (
        "Max-heap of size k: maintain the k smallest seen so far. O(n log k)."
    ),
    "time_complexity": "O(n log k)",
    "space_complexity": "O(k)",
    "solution_code": (
        "def kClosest(points, k):\n"
        "    import heapq\n"
        "    heap = [(-x**2 - y**2, x, y) for x, y in points]\n"
        "    heapq.heapify(heap)\n"
        "    return [[x, y] for _, x, y in heapq.nlargest(k, heap)]\n"
    ),
    "function_name": "kClosest",
    "test_cases": [
        {"label": "Standard", "input": {"points": [[1,3],[-2,2]], "k": 1}, "expected": [[-2, 2]]},
        {"label": "Multiple", "input": {"points": [[3,3],[5,-1],[-2,4]], "k": 2}, "expected": [[3,3],[-2,4]]},
        {"label": "All points", "input": {"points": [[1,0],[0,1]], "k": 2}, "expected": [[1,0],[0,1]]},
    ],
    "status": "not_started",
}

DAY4 = {
    "id": "day4",
    "day_number": 4,
    "phase": 1,
    "pattern_focus": "Sort intervals by start/end, greedy keep/remove decisions",
    "learn_goal": "Apply interval sorting and heap-based selection to scheduling problems",
    "problems": [p013, p014, p015, p016],
}


# ---------------------------------------------------------------------------
# Day 5: Binary Search
# ---------------------------------------------------------------------------

p017 = {
    "id": "p017",
    "day_id": "day5",
    "lc_number": 33,
    "title": "Search in Rotated Sorted Array",
    "difficulty": "Medium",
    "pattern": "Binary Search",
    "tier": "core",
    "explanation_30sec": (
        "At every mid, one half is guaranteed sorted. "
        "Check if the target falls in the sorted half; if yes, search there. Otherwise search the other half."
    ),
    "brute_force_note": (
        "Brute force: linear scan O(n)."
    ),
    "optimal_approach": (
        "Modified binary search: at each step determine which half is sorted, then decide which half to search. O(log n)."
    ),
    "time_complexity": "O(log n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def search(nums, target):\n"
        "    left, right = 0, len(nums) - 1\n"
        "    while left <= right:\n"
        "        mid = (left + right) // 2\n"
        "        if nums[mid] == target:\n"
        "            return mid\n"
        "        if nums[left] <= nums[mid]:\n"
        "            if nums[left] <= target < nums[mid]:\n"
        "                right = mid - 1\n"
        "            else:\n"
        "                left = mid + 1\n"
        "        else:\n"
        "            if nums[mid] < target <= nums[right]:\n"
        "                left = mid + 1\n"
        "            else:\n"
        "                right = mid - 1\n"
        "    return -1\n"
    ),
    "function_name": "search",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [4,5,6,7,0,1,2], "target": 0}, "expected": 4},
        {"label": "Not found", "input": {"nums": [4,5,6,7,0,1,2], "target": 3}, "expected": -1},
        {"label": "Single element", "input": {"nums": [1], "target": 0}, "expected": -1},
    ],
    "status": "not_started",
}

p018 = {
    "id": "p018",
    "day_id": "day5",
    "lc_number": 875,
    "title": "Koko Eating Bananas",
    "difficulty": "Medium",
    "pattern": "Binary Search on Answer",
    "tier": "core",
    "explanation_30sec": (
        "Binary search on the eating speed k in range [1, max(piles)]. "
        "For a given k, compute total hours needed. If <= h, try slower. Else try faster."
    ),
    "brute_force_note": (
        "Brute force: try every speed from 1 to max(piles). O(n * max(piles))."
    ),
    "optimal_approach": (
        "Binary search on answer space [1, max(piles)]. O(n log max(piles))."
    ),
    "time_complexity": "O(n log max(piles))",
    "space_complexity": "O(1)",
    "solution_code": (
        "def minEatingSpeed(piles, h):\n"
        "    import math\n"
        "    left, right = 1, max(piles)\n"
        "    result = right\n"
        "    while left <= right:\n"
        "        mid = (left + right) // 2\n"
        "        hours = sum(math.ceil(p / mid) for p in piles)\n"
        "        if hours <= h:\n"
        "            result = mid\n"
        "            right = mid - 1\n"
        "        else:\n"
        "            left = mid + 1\n"
        "    return result\n"
    ),
    "function_name": "minEatingSpeed",
    "test_cases": [
        {"label": "Standard", "input": {"piles": [3,6,7,11], "h": 8}, "expected": 4},
        {"label": "Plenty of hours", "input": {"piles": [30,11,23,4,20], "h": 5}, "expected": 30},
        {"label": "Tight hours", "input": {"piles": [30,11,23,4,20], "h": 6}, "expected": 23},
    ],
    "status": "not_started",
}

p019 = {
    "id": "p019",
    "day_id": "day5",
    "lc_number": 1011,
    "title": "Capacity To Ship Packages Within D Days",
    "difficulty": "Medium",
    "pattern": "Binary Search on Answer",
    "tier": "core",
    "explanation_30sec": (
        "Binary search on ship capacity between max(weights) and sum(weights). "
        "For a given capacity, simulate loading and count days needed."
    ),
    "brute_force_note": (
        "Brute force: try every capacity from max(w) to sum(w). O(n * sum)."
    ),
    "optimal_approach": (
        "Binary search: left=max(weights), right=sum(weights). Simulate each candidate capacity. O(n log(sum-max))."
    ),
    "time_complexity": "O(n log(sum(weights)))",
    "space_complexity": "O(1)",
    "solution_code": (
        "def shipWithinDays(weights, days):\n"
        "    def can_ship(capacity):\n"
        "        current_load = 0\n"
        "        ships_needed = 1\n"
        "        for w in weights:\n"
        "            if current_load + w > capacity:\n"
        "                ships_needed += 1\n"
        "                current_load = 0\n"
        "            current_load += w\n"
        "        return ships_needed <= days\n"
        "    left, right = max(weights), sum(weights)\n"
        "    result = right\n"
        "    while left <= right:\n"
        "        mid = (left + right) // 2\n"
        "        if can_ship(mid):\n"
        "            result = mid\n"
        "            right = mid - 1\n"
        "        else:\n"
        "            left = mid + 1\n"
        "    return result\n"
    ),
    "function_name": "shipWithinDays",
    "test_cases": [
        {"label": "Standard", "input": {"weights": [1,2,3,4,5,6,7,8,9,10], "days": 5}, "expected": 15},
        {"label": "Min capacity", "input": {"weights": [3,2,2,4,1,4], "days": 3}, "expected": 6},
        {"label": "One day", "input": {"weights": [1,2,3,1,1], "days": 4}, "expected": 3},
    ],
    "status": "not_started",
}

p020 = {
    "id": "p020",
    "day_id": "day5",
    "lc_number": 153,
    "title": "Find Minimum in Rotated Sorted Array",
    "difficulty": "Medium",
    "pattern": "Binary Search",
    "tier": "stretch",
    "explanation_30sec": (
        "The minimum is in the unsorted half. "
        "If nums[left] < nums[right], the current range is sorted — minimum is nums[left]. "
        "Else check mid: if nums[mid] >= nums[left], minimum is in right half."
    ),
    "brute_force_note": (
        "Brute force: scan linearly O(n)."
    ),
    "optimal_approach": (
        "Binary search: always go to the unsorted half where the minimum must reside. O(log n)."
    ),
    "time_complexity": "O(log n)",
    "space_complexity": "O(1)",
    "solution_code": (
        "def findMin(nums):\n"
        "    left, right = 0, len(nums) - 1\n"
        "    result = nums[0]\n"
        "    while left <= right:\n"
        "        if nums[left] < nums[right]:\n"
        "            result = min(result, nums[left])\n"
        "            break\n"
        "        mid = (left + right) // 2\n"
        "        result = min(result, nums[mid])\n"
        "        if nums[mid] >= nums[left]:\n"
        "            left = mid + 1\n"
        "        else:\n"
        "            right = mid - 1\n"
        "    return result\n"
    ),
    "function_name": "findMin",
    "test_cases": [
        {"label": "Standard", "input": {"nums": [3,4,5,1,2]}, "expected": 1},
        {"label": "Two element", "input": {"nums": [4,5,6,7,0,1,2]}, "expected": 0},
        {"label": "Not rotated", "input": {"nums": [11,13,15,17]}, "expected": 11},
    ],
    "status": "not_started",
}

DAY5 = {
    "id": "day5",
    "day_number": 5,
    "phase": 1,
    "pattern_focus": "Binary search on value space, not just index",
    "learn_goal": "Apply binary search to answer-space problems (monotone predicate)",
    "problems": [p017, p018, p019, p020],
}


DAYS = [DAY1, DAY2, DAY3, DAY4, DAY5]

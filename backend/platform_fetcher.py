"""
backend/platform_fetcher.py — Unified Coding Platform Search & Importer
Supports LeetCode, HackerRank, and Codeforces with automatic curriculum categorization.
"""
from __future__ import annotations

import json
import re
import threading
import urllib.parse
import urllib.request
from html import unescape
from typing import Any, Dict, List, Optional, Tuple

from database import DAY_TOPICS
from leetcode_fetcher import (
    clean_solution_code,
    fetch_leetcode_question,
    html_to_readable_statement,
    map_tags_to_curriculum as map_lc_tags_to_curriculum,
    search_leetcode_graphql,
)

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"

# In-memory caches guarded by lock
_CATALOG_LOCK = threading.Lock()
_CF_CATALOG: Optional[List[Dict[str, Any]]] = None
_HR_CATALOG: Optional[List[Dict[str, Any]]] = None


# ---------------------------------------------------------------------------
# Unified Curriculum Category Mapper (13 Topics)
# ---------------------------------------------------------------------------

def map_tags_to_category(tags: List[str], text: str = "") -> Tuple[str, str]:
    """
    Maps tags/categories/text from any platform (LeetCode, HackerRank, Codeforces)
    into one of the 13 OA-Forge curriculum days and a clean pattern label.
    """
    tag_set = {t.strip().lower() for t in (tags or []) if t}
    lower_text = (text or "").lower()
    joined = " ".join(tag_set) + " " + lower_text

    # Dynamic Programming
    if any(t in tag_set for t in ("dp", "dynamic programming", "memoization")) or "knapsack" in joined or "dp " in lower_text:
        return "day13", "Dynamic Programming"

    # Sliding Window & Prefix Sum
    if any(t in tag_set for t in ("sliding window", "prefix sum")) or "sliding window" in lower_text or "prefix sum" in lower_text:
        return "day3", "Sliding Window"

    # Binary Search
    if any(t in tag_set for t in ("binary search", "ternary search", "search")) or "binary search" in lower_text:
        return "day5", "Binary Search"

    # Stack & Monotonic Queue
    if any(t in tag_set for t in ("stack", "monotonic stack", "stacks", "queues", "expression parsing")) or "parenthes" in lower_text or "bracket" in lower_text:
        return "day6", "Stack"

    # Linked Lists
    if any(t in tag_set for t in ("linked list", "linked lists", "doubly-linked list")) or "linked list" in lower_text:
        return "day7", "Linked List"

    # Heaps & Priority Queues
    if any(t in tag_set for t in ("heap", "heap (priority queue)", "priority queue", "data structures")):
        if "tree" not in tag_set and "trees" not in tag_set:
            return "day8", "Heap"

    # Binary Trees & BST
    if any(t in tag_set for t in ("tree", "trees", "binary tree", "binary search tree", "balanced trees", "trie")):
        return "day9", "Tree"

    # Graphs on Grids
    if ("matrix" in tag_set or "2d array" in tag_set or "grid" in lower_text) and any(
        x in tag_set for x in ("dfs", "dfs and similar", "bfs", "graphs", "graph theory", "flood fill")
    ):
        return "day10", "Graphs on Grids"

    # Graph Algorithms & Topo Sort
    if any(t in tag_set for t in ("graph", "graphs", "graph theory", "topological sort", "shortest paths", "dfs and similar", "dsu", "disjoint set", "union find")):
        return "day11", "Graph"

    # Two Pointers & Strings
    if any(t in tag_set for t in ("two pointers", "strings", "string")) or "palindrome" in lower_text or "anagram" in lower_text:
        return "day2", "Two Pointers"

    # Intervals & Sorting
    if any(t in tag_set for t in ("sorting", "sortings", "intervals")) or "interval" in lower_text or "meeting" in lower_text:
        return "day4", "Sorting & Intervals"

    # Greedy & Backtracking
    if any(t in tag_set for t in ("greedy", "backtracking", "recursion", "combinatorics", "math", "number theory", "brute force", "constructive algorithms")):
        if "backtrack" in joined or "recursion" in tag_set:
            return "day12", "Backtracking"
        return "day12", "Greedy"

    # Arrays & Hashing (Default foundation)
    if any(t in tag_set for t in ("arrays", "array", "hash table", "hashing", "warmup", "implementation", "counting")):
        return "day1", "Hash Map"

    return map_lc_tags_to_curriculum(tags, text)


# ---------------------------------------------------------------------------
# Codeforces Catalog & Fetcher
# ---------------------------------------------------------------------------

def _cf_rating_to_difficulty(rating: Optional[int]) -> str:
    if not rating:
        return "Medium"
    if rating <= 1200:
        return "Easy"
    if rating <= 1800:
        return "Medium"
    return "Hard"


def get_codeforces_catalog() -> List[Dict[str, Any]]:
    global _CF_CATALOG
    if _CF_CATALOG is not None:
        return _CF_CATALOG
    with _CATALOG_LOCK:
        if _CF_CATALOG is not None:
            return _CF_CATALOG

    try:
        url = "https://codeforces.com/api/problemset.problems"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data.get("status") != "OK":
            return []

        result = data.get("result", {})
        problems = result.get("problems", [])
        stats = result.get("problemStatistics", [])
        solved_map = {
            f"{s.get('contestId')}{s.get('index')}": s.get("solvedCount", 0)
            for s in stats
        }

        catalog = []
        for p in problems:
            cid = p.get("contestId")
            idx = p.get("index", "")
            if not cid or not idx:
                continue
            ref = f"{cid}{idx}"
            tags = p.get("tags") or []
            name = p.get("name", ref)
            rating = p.get("rating")
            day_id, pattern = map_tags_to_category(tags, name)
            catalog.append({
                "platform": "codeforces",
                "platform_ref": ref,
                "contest_id": cid,
                "index": idx,
                "title": name,
                "difficulty": _cf_rating_to_difficulty(rating),
                "rating": rating,
                "tags": tags,
                "solved_count": solved_map.get(ref, 0),
                "suggested_day_id": day_id,
                "suggested_topic": DAY_TOPICS.get(day_id, "Arrays & Hashing"),
                "suggested_pattern": pattern,
                "external_url": f"https://codeforces.com/problemset/problem/{cid}/{idx}",
                "query_key": ref,
                "paid_only": False,
            })

        with _CATALOG_LOCK:
            _CF_CATALOG = catalog
            return _CF_CATALOG
    except Exception as exc:
        print(f"[PlatformFetcher] Codeforces catalog error: {exc}")
        return []


def _fetch_cf_statement(ext_url: str) -> str:
    """Attempt best-effort fetch of public Codeforces problem statement text."""
    try:
        req = urllib.request.Request(ext_url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=8) as resp:
            page = resp.read().decode("utf-8", errors="ignore")
        stmt_match = re.search(
            r'<div class="problem-statement">(.*?)<div class="input-file"|'
            r'<div class="problem-statement">(.*?)</div>\s*</div>\s*<script',
            page,
            flags=re.S | re.I,
        )
        raw_block = ""
        if stmt_match:
            raw_block = stmt_match.group(1) or stmt_match.group(2) or ""
        else:
            fallback = re.search(r'<div class="problem-statement">(.*)', page, flags=re.S | re.I)
            if fallback:
                raw_block = fallback.group(1)[:12000]
        if raw_block:
            cleaned = html_to_readable_statement(raw_block)
            if len(cleaned) > 60:
                return cleaned
    except Exception:
        pass
    return ""


def fetch_codeforces_question(query: str) -> Dict[str, Any]:
    raw_q = query.strip()
    if not raw_q:
        raise ValueError("Please provide a Codeforces problem ID (e.g. 4A), title, or URL.")

    ref_match = re.search(r'codeforces\.com/(?:problemset/problem|contest)/(\d+)/(?:problem/)?([A-Za-z]\w*)', raw_q)
    target_ref = ""
    if ref_match:
        target_ref = f"{ref_match.group(1)}{ref_match.group(2).upper()}"
    else:
        compact = re.match(r'^#?\s*(\d+)\s*[-/]?\s*([A-Za-z]\w*)$', raw_q)
        if compact:
            target_ref = f"{compact.group(1)}{compact.group(2).upper()}"

    catalog = get_codeforces_catalog()
    matched = None

    if target_ref:
        for item in catalog:
            if item["platform_ref"].upper() == target_ref:
                matched = item
                break
    else:
        q_lower = raw_q.lower()
        exact = [c for c in catalog if c["title"].lower() == q_lower]
        if exact:
            matched = max(exact, key=lambda x: x["solved_count"])
        else:
            partial = [c for c in catalog if q_lower in c["title"].lower()]
            if partial:
                matched = max(partial, key=lambda x: x["solved_count"])

    if not matched:
        raise ValueError(f"Could not find Codeforces problem matching '{query}'. Try e.g. '4A', '158A', or 'Watermelon'.")

    tags = matched.get("tags") or []
    day_id = matched["suggested_day_id"]
    pattern = matched["suggested_pattern"]
    rating_str = f"Rating {matched['rating']}" if matched.get("rating") else "Unrated"
    ref = matched["platform_ref"]


    # Clean Python solve template for Codeforces problems
    solution_code = (
        f"def solve(data=None):\n"
        f"    # Codeforces {ref}: {matched['title']} ({rating_str})\n"
        f"    # Open full problem statement: {matched['external_url']}\n"
        f"    # Tags: {', '.join(tags) if tags else 'General'}\n"
        f"    if data is None:\n"
        f"        return None\n"
        f"    # Write your {pattern} logic below:\n"
        f"    return data\n"
    )

    cf_statement = _fetch_cf_statement(matched["external_url"])
    desc = cf_statement or (
        f"Codeforces Problem {ref} ({rating_str}, Solved by {matched['solved_count']:,} users).\n\n"
        f"Topics: {', '.join(tags) if tags else 'General'}.\n\n"
        f"Click 'Open on Codeforces' above to view full problem constraints & sample test cases."
    )

    return {
        "platform": "codeforces",
        "platform_ref": ref,
        "external_url": matched["external_url"],
        "lc_number": 0,
        "title": matched["title"],
        "title_slug": ref.lower(),
        "difficulty": matched["difficulty"],
        "day_id": day_id,
        "pattern": pattern,
        "tags": tags,
        "function_name": "solve",
        "solution_code": solution_code,
        "test_cases": [
            {
                "label": "Custom Sample Test",
                "input": {"data": "sample_input"},
                "expected": "sample_input",
            }
        ],
        "explanation_30sec": f"Codeforces {ref} ({rating_str}) — Category: {DAY_TOPICS.get(day_id)}. Focus pattern: {pattern}.",
        "brute_force_note": "Evaluate constraints (typically N <= 10^5 requires O(n) or O(n log n)).",
        "optimal_approach": f"Use {pattern} ({', '.join(tags[:3]) if tags else 'standard algorithm'}) respecting Codeforces time limits.",
        "tier": "custom",
        "status": "not_started",
        "time_complexity": "O(n log n)" if "sortings" in tags or "binary search" in tags else "O(n)",
        "space_complexity": "O(n)",
        "description_preview": desc,
        "rating": matched.get("rating"),
    }


# ---------------------------------------------------------------------------
# HackerRank Catalog & Fetcher
# ---------------------------------------------------------------------------

def _hr_normalize_difficulty(diff: Optional[str]) -> str:
    d = (diff or "Medium").strip().title()
    if d in ("Easy", "Medium", "Hard"):
        return d
    if d in ("Advanced", "Expert"):
        return "Hard"
    return "Medium"


def get_hackerrank_catalog() -> List[Dict[str, Any]]:
    global _HR_CATALOG
    if _HR_CATALOG is not None:
        return _HR_CATALOG

    catalog_map: Dict[str, Dict[str, Any]] = {}
    tracks = [("algorithms", 100, 3), ("data-structures", 100, 2)]

    for track_slug, page_size, max_pages in tracks:
        for page in range(max_pages):
            offset = page * page_size
            url = f"https://www.hackerrank.com/rest/contests/master/tracks/{track_slug}/challenges?offset={offset}&limit={page_size}"
            try:
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                )
                with urllib.request.urlopen(req, timeout=10) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                models = data.get("models") or []
                if not models:
                    break

                for m in models:
                    slug = m.get("slug")
                    if not slug or slug in catalog_map:
                        continue
                    sub_track = (m.get("track") or {}).get("name") or track_slug.replace("-", " ").title()
                    title = m.get("name") or slug
                    preview = m.get("preview") or ""
                    tags = [sub_track, track_slug.replace("-", " ").title()]
                    day_id, pattern = map_tags_to_category(tags, f"{title} {preview}")
                    catalog_map[slug] = {
                        "platform": "hackerrank",
                        "platform_ref": slug,
                        "title": title,
                        "difficulty": _hr_normalize_difficulty(m.get("difficulty_name")),
                        "tags": tags,
                        "preview": preview,
                        "suggested_day_id": day_id,
                        "suggested_topic": DAY_TOPICS.get(day_id, "Arrays & Hashing"),
                        "suggested_pattern": pattern,
                        "external_url": f"https://www.hackerrank.com/challenges/{slug}/problem",
                        "query_key": slug,
                        "paid_only": False,
                    }
                if len(models) < page_size:
                    break
            except Exception as exc:
                print(f"[PlatformFetcher] HackerRank track {track_slug} offset {offset} err: {exc}")
                break

    with _CATALOG_LOCK:
        if _HR_CATALOG is None and catalog_map:
            _HR_CATALOG = list(catalog_map.values())
    return _HR_CATALOG or []


def _parse_hr_tokens(raw_str: str) -> Any:
    s = raw_str.strip()
    if not s:
        return ""
    lines = [ln.strip() for ln in s.splitlines() if ln.strip()]
    if len(lines) == 1:
        parts = lines[0].split()
        if len(parts) == 1:
            try:
                return int(parts[0])
            except ValueError:
                try:
                    return float(parts[0])
                except ValueError:
                    return parts[0]
        # List of ints/floats/strings on single line
        nums = []
        for p in parts:
            try:
                nums.append(int(p))
            except ValueError:
                return lines[0]
        return nums
    return s


def fetch_hackerrank_question(query: str) -> Dict[str, Any]:
    raw_q = query.strip()
    if not raw_q:
        raise ValueError("Please provide a HackerRank challenge slug, title, or URL.")

    slug = ""
    url_match = re.search(r"hackerrank\.com/challenges/([a-zA-Z0-9_\-]+)", raw_q)
    if url_match:
        slug = url_match.group(1).lower()
    else:
        # Check catalog first by exact slug or title
        catalog = get_hackerrank_catalog()
        q_lower = raw_q.lower()
        for item in catalog:
            if item["platform_ref"].lower() == q_lower or item["title"].lower() == q_lower:
                slug = item["platform_ref"]
                break
        if not slug:
            for item in catalog:
                if q_lower in item["title"].lower() or q_lower in item["platform_ref"].lower():
                    slug = item["platform_ref"]
                    break
        if not slug:
            slug = re.sub(r"[^a-z0-9\-]+", "-", q_lower).strip("-")

    detail_url = f"https://www.hackerrank.com/rest/contests/master/challenges/{slug}"
    try:
        req = urllib.request.Request(
            detail_url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise ValueError(f"Could not find HackerRank challenge '{query}' ({exc}).")

    model = payload.get("model") or {}
    if not model or not model.get("name"):
        raise ValueError(f"HackerRank challenge '{slug}' returned no details.")

    title = model.get("name", slug)
    difficulty = _hr_normalize_difficulty(model.get("difficulty_name"))
    track_info = model.get("track") or {}
    tags = [t for t in [track_info.get("name"), track_info.get("track_name")] if t]
    body_html = model.get("body_html") or ""
    clean_desc = html_to_readable_statement(body_html) or model.get("preview") or ""

    py_template = model.get("python3_template") or ""
    function_name = "solve"
    param_names: List[str] = []

    if py_template:
        func_match = re.search(r"def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)", py_template)
        if func_match:
            function_name = func_match.group(1)
            raw_params = [p.strip() for p in func_match.group(2).split(",") if p.strip()]
            param_names = [p.split(":")[0].strip() for p in raw_params if p != "self"]
        solution_code = clean_solution_code(py_template, function_name)
        if not solution_code.rstrip().endswith("pass") and "# Write your code here" in solution_code:
            solution_code = solution_code.rstrip() + "\n    pass\n"
    else:
        solution_code = (
            f"def {function_name}(arr):\n"
            f"    # HackerRank: {title}\n"
            f"    pass\n"
        )
        param_names = ["arr"]

    # Extract sample <pre> blocks if present
    clean_no_style = re.sub(r"<style[^>]*>.*?</style>", "", body_html, flags=re.S | re.I)
    pres = [
        re.sub(r"<[^>]+>", "", p).strip()
        for p in re.findall(r"<pre[^>]*>(.*?)</pre>", clean_no_style, flags=re.S | re.I)
    ]
    pres = [unescape(p) for p in pres if p]

    test_cases: List[Dict[str, Any]] = []
    # In HackerRank body_html, the last 2 <pre> blocks before Explanation are often Sample Input & Sample Output
    if len(pres) >= 2:
        sample_in = _parse_hr_tokens(pres[-2])
        sample_out = _parse_hr_tokens(pres[-1])
        first_param = param_names[0] if param_names else "arr"
        test_cases.append({
            "label": "Sample Case 0",
            "input": {first_param: sample_in},
            "expected": sample_out,
        })
    else:
        first_param = param_names[0] if param_names else "arr"
        test_cases.append({
            "label": "Sample Case 0",
            "input": {first_param: [1, 2, 3, 4, 5]},
            "expected": "",
        })

    day_id, pattern = map_tags_to_category(tags, f"{title} {clean_desc}")
    ext_url = f"https://www.hackerrank.com/challenges/{slug}/problem"

    return {
        "platform": "hackerrank",
        "platform_ref": slug,
        "external_url": ext_url,
        "lc_number": 0,
        "title": title,
        "title_slug": slug,
        "difficulty": difficulty,
        "day_id": day_id,
        "pattern": pattern,
        "tags": tags,
        "function_name": function_name,
        "solution_code": solution_code,
        "test_cases": test_cases,
        "explanation_30sec": f"HackerRank ({', '.join(tags) if tags else 'Challenge'}) — Category: {DAY_TOPICS.get(day_id)}. Focus pattern: {pattern}.",
        "brute_force_note": "Simulate constraints directly to check time bounds.",
        "optimal_approach": f"Apply {pattern} to solve within HackerRank execution limits.",
        "tier": "custom",
        "status": "not_started",
        "time_complexity": "O(n)",
        "space_complexity": "O(1)",
        "description_preview": clean_desc,
    }


# ---------------------------------------------------------------------------
# Unified Search & Dispatch Across All 3 Platforms
# ---------------------------------------------------------------------------

def _search_leetcode(query: str, limit: int = 20) -> List[Dict[str, Any]]:
    questions = search_leetcode_graphql(query, limit=limit)
    results = []
    for q in questions:
        fid = str(q.get("frontendQuestionId") or "")
        title = q.get("title") or ""
        slug = q.get("titleSlug") or ""
        diff = q.get("difficulty") or "Medium"
        tags = [t.get("name") for t in (q.get("topicTags") or []) if t.get("name")]
        day_id, _ = map_tags_to_category(tags, title)
        results.append({
            "platform": "leetcode",
            "platform_ref": fid,
            "title": title,
            "difficulty": diff,
            "tags": tags,
            "suggested_day_id": day_id,
            "suggested_topic": DAY_TOPICS.get(day_id, "Arrays & Hashing"),
            "external_url": f"https://leetcode.com/problems/{slug}/",
            "query_key": fid or slug,
            "paid_only": bool(q.get("paidOnly")),
        })
    return results


def _search_hackerrank(query: str, limit: int = 20) -> List[Dict[str, Any]]:
    catalog = get_hackerrank_catalog()
    q = (query or "").strip().lower()
    if not q:
        return catalog[:limit]

    exact = []
    partial = []
    for item in catalog:
        t_lower = item["title"].lower()
        ref_lower = item["platform_ref"].lower()
        tags_str = " ".join(item.get("tags", [])).lower()
        if t_lower == q or ref_lower == q:
            exact.append(item)
        elif q in t_lower or q in ref_lower or q in tags_str:
            partial.append(item)
    return (exact + partial)[:limit]


def _search_codeforces(query: str, limit: int = 20) -> List[Dict[str, Any]]:
    catalog = get_codeforces_catalog()
    q = (query or "").strip().lower()
    if not q:
        top = sorted(catalog, key=lambda x: x["solved_count"], reverse=True)
        return top[:limit]

    exact = []
    partial = []
    for item in catalog:
        ref_lower = item["platform_ref"].lower()
        title_lower = item["title"].lower()
        tags_str = " ".join(item.get("tags", [])).lower()
        if ref_lower == q or title_lower == q:
            exact.append(item)
        elif q in ref_lower or q in title_lower or q in tags_str:
            partial.append(item)
    partial.sort(key=lambda x: x["solved_count"], reverse=True)
    return (exact + partial)[:limit]


def search_platform_questions(platform: str = "all", query: str = "", limit: int = 24) -> List[Dict[str, Any]]:
    plat = (platform or "all").strip().lower()
    if plat == "leetcode":
        return _search_leetcode(query, limit)
    if plat == "hackerrank":
        return _search_hackerrank(query, limit)
    if plat == "codeforces":
        return _search_codeforces(query, limit)

    per = max(6, limit // 3)
    lc = _search_leetcode(query, per)
    hr = _search_hackerrank(query, per)
    cf = _search_codeforces(query, per)

    # Interleave results cleanly when searching all 3 platforms
    combined = []
    for i in range(max(len(lc), len(hr), len(cf))):
        if i < len(lc):
            combined.append(lc[i])
        if i < len(hr):
            combined.append(hr[i])
        if i < len(cf):
            combined.append(cf[i])
    return combined[:limit]


def fetch_platform_question(platform: str, query: str) -> Dict[str, Any]:
    plat = (platform or "").strip().lower()
    raw_q = (query or "").strip().lower()

    # Auto-detect from URL if user pasted one
    if "hackerrank.com" in raw_q:
        plat = "hackerrank"
    elif "codeforces.com" in raw_q:
        plat = "codeforces"
    elif "leetcode.com" in raw_q:
        plat = "leetcode"

    if plat == "hackerrank":
        return fetch_hackerrank_question(query)
    if plat == "codeforces":
        return fetch_codeforces_question(query)
    return fetch_leetcode_question(query)

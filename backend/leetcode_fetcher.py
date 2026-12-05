import urllib.request
import urllib.parse
import json
import re
from html import unescape
from typing import Dict, Any, Optional, List


def html_to_readable_statement(raw_html: str) -> str:
    """Convert LeetCode / HackerRank / Codeforces HTML problem statements into readable structured plain text."""
    if not raw_html:
        return ""
    text = re.sub(r"<style[^>]*>.*?</style>", "", raw_html, flags=re.S | re.I)
    text = re.sub(r"<script[^>]*>.*?</script>", "", text, flags=re.S | re.I)
    text = re.sub(r"<sup>(.*?)</sup>", r"^\1", text, flags=re.S | re.I)
    text = re.sub(r"<sub>(.*?)</sub>", r"_\1", text, flags=re.S | re.I)
    text = re.sub(r"<li[^>]*>\s*", "\n• ", text, flags=re.I)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    text = re.sub(r"</(?:p|div|h[1-6]|pre|blockquote|tr)>", "\n\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = unescape(text).replace("\u00a0", " ")
    # Clean Codeforces inline TeX markers ($$$x$$$) and common LaTeX operators
    text = text.replace("$$$", "")
    for latex, plain in (
        ("\\le ", "<= "), ("\\leq ", "<= "), ("\\le", "<="), ("\\leq", "<="),
        ("\\ge ", ">= "), ("\\geq ", ">= "), ("\\ge", ">="), ("\\geq", ">="),
        ("\\neq", "!="), ("\\ne ", "!= "), ("\\cdot", "*"), ("\\times", "*"),
        ("\\dots", "..."), ("\\ldots", "..."), ("\\rightarrow", "->"),
    ):
        text = text.replace(latex, plain)
    # Collapse horizontal runs on each line while preserving paragraph structure
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    out_lines: List[str] = []
    blank_run = 0
    for ln in lines:
        if not ln:
            blank_run += 1
            if blank_run <= 1 and out_lines:
                out_lines.append("")
        else:
            blank_run = 0
            out_lines.append(ln)
    return "\n".join(out_lines).strip()

# Cache problem catalog in memory
_PROBLEMS_CATALOG = None

def _query_leetcode_graphql(gql_query: str, variables: Dict[str, Any]) -> Dict[str, Any]:
    payload = json.dumps({"query": gql_query, "variables": variables}).encode("utf-8")
    req = urllib.request.Request(
        "https://leetcode.com/graphql",
        data=payload,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            "Content-Type": "application/json",
            "Referer": "https://leetcode.com/problemset/",
        },
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def search_leetcode_graphql(query: str = "", limit: int = 20) -> List[Dict[str, Any]]:
    """Search LeetCode problems via official GraphQL questionList."""
    gql = """
    query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
      problemsetQuestionList: questionList(categorySlug: $categorySlug, limit: $limit, skip: $skip, filters: $filters) {
        total: totalNum
        questions: data {
          frontendQuestionId: questionFrontendId
          title
          titleSlug
          difficulty
          paidOnly: isPaidOnly
          topicTags { name slug }
        }
      }
    }
    """
    kw = (query or "").strip()
    if kw.startswith("#"):
        kw = kw[1:].strip()
    filters = {"searchKeywords": kw} if kw else {}
    try:
        data = _query_leetcode_graphql(
            gql,
            {"categorySlug": "", "skip": 0, "limit": limit, "filters": filters},
        )
        return (
            data.get("data", {})
            .get("problemsetQuestionList", {})
            .get("questions", [])
        ) or []
    except Exception as e:
        print(f"[LeetCodeFetcher] GraphQL search error: {e}")
        return []


def get_problems_catalog() -> List[Dict[str, Any]]:
    global _PROBLEMS_CATALOG
    if _PROBLEMS_CATALOG is not None:
        return _PROBLEMS_CATALOG

    questions = search_leetcode_graphql("", limit=100)
    if questions:
        _PROBLEMS_CATALOG = questions
        return _PROBLEMS_CATALOG
    return []


def map_tags_to_curriculum(tags: List[str], text_content: str = "") -> tuple[str, str]:
    tag_set = {t.lower() for t in tags}
    lower_text = text_content.lower()

    if 'sliding window' in tag_set or 'sliding window' in lower_text:
        return 'day3', 'Sliding Window'
    if 'binary search' in tag_set or 'binary search' in lower_text:
        return 'day5', 'Binary Search'
    if 'monotonic stack' in tag_set or 'stack' in tag_set or 'stack' in lower_text:
        return 'day6', 'Stack'
    if 'linked list' in tag_set or 'doubly-linked list' in tag_set:
        return 'day7', 'Linked List'
    if 'heap (priority queue)' in tag_set:
        return 'day8', 'Heap'
    if 'tree' in tag_set or 'binary tree' in tag_set or 'binary search tree' in tag_set:
        return 'day9', 'Tree'
    if ('matrix' in tag_set or 'grid' in lower_text) and any(x in tag_set for x in ['depth-first search', 'breadth-first search', 'union find']):
        return 'day10', 'Graphs on Grids'
    if 'topological sort' in tag_set or 'shortest path' in tag_set or 'graph' in tag_set:
        return 'day11', 'Graph'
    if 'two pointers' in tag_set or 'two pointers' in lower_text:
        return 'day2', 'Two Pointers'
    if 'greedy' in tag_set:
        return 'day12', 'Greedy'
    if 'backtracking' in tag_set:
        return 'day12', 'Backtracking'
    if 'dynamic programming' in tag_set or 'memoization' in tag_set:
        return 'day13', 'Dynamic Programming'
    if 'hash table' in tag_set or 'hash function' in tag_set or 'counting' in tag_set:
        return 'day1', 'Hash Map'

    # Fallback checks on text
    if 'interval' in lower_text:
        return 'day4', 'Sorting & Intervals'
    if 'window' in lower_text:
        return 'day3', 'Sliding Window'
    if 'pointer' in lower_text:
        return 'day2', 'Two Pointers'

    return 'day1', 'Hash Map'


def get_doocs_solution(lc_num: int, title: str) -> Optional[str]:
    """Fetches clean reference Python solution from Doocs LeetCode repo."""
    lower = ((lc_num - 1) // 100) * 100
    upper = lower + 99
    folder = f"{lower:04d}-{upper:04d}"
    
    # Try title variations
    title_clean = title.strip()
    variations = [
        f"{lc_num:04d}.{title_clean}",
        f"{lc_num:04d}. {title_clean}"
    ]
    
    for var in variations:
        encoded = urllib.parse.quote(var)
        url = f"https://raw.githubusercontent.com/doocs/leetcode/main/solution/{folder}/{encoded}/Solution.py"
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=5) as r:
                code = r.read().decode('utf-8').strip()
                if code and 'class Solution' in code:
                    return code
        except Exception:
            continue
            
    return None


def clean_solution_code(code: str, function_name: str) -> str:
    """Cleans class Solution and self parameter for trace runner compatibility."""
    lines = code.split('\n')
    cleaned_lines = []
    
    # Check if code is wrapped in class Solution:
    has_class = any(line.strip().startswith('class Solution') for line in lines)
    
    for line in lines:
        # Skip import lines that we handle internally or class line if flattening
        if line.strip().startswith('class Solution'):
            continue
        # Un-indent 4 spaces if inside class
        if has_class and line.startswith('    '):
            unindented = line[4:]
        elif has_class and line.startswith('\t'):
            unindented = line[1:]
        else:
            unindented = line
            
        # Clean `def func(self, ...)` -> `def func(...)`
        unindented = re.sub(r'def\s+' + re.escape(function_name) + r'\s*\(\s*self\s*,\s*', f'def {function_name}(', unindented)
        unindented = re.sub(r'def\s+' + re.escape(function_name) + r'\s*\(\s*self\s*\)', f'def {function_name}()', unindented)
        cleaned_lines.append(unindented)
        
    res = '\n'.join(cleaned_lines).strip()
    return res


def parse_value_literal(val_str: str) -> Any:
    """Parses Python/JSON literal string safely."""
    val_str = val_str.strip()
    if not val_str:
        return ""
    if val_str.lower() == 'true':
        return True
    if val_str.lower() == 'false':
        return False
    if val_str.lower() == 'null' or val_str.lower() == 'none':
        return None
    try:
        return json.loads(val_str)
    except Exception:
        # Fallback to int or float or string
        try:
            if '.' in val_str:
                return float(val_str)
            return int(val_str)
        except Exception:
            return val_str.strip('"\'' )


def extract_test_cases(content_html: str, example_list: List[str], param_names: List[str]) -> List[Dict[str, Any]]:
    """Extracts test cases combining exampleTestcaseList and HTML output examples."""
    test_cases = []
    
    # Extract outputs from HTML description
    # Pattern: Output: with optional tags like </strong>, <code>, whitespace
    raw_outputs = re.findall(r'Output:\s*(?:</strong>)?\s*(?:<code>)?\s*([^\n<]+)', content_html, flags=re.IGNORECASE)
    cleaned_outputs = [parse_value_literal(o.strip().rstrip('`')) for o in raw_outputs]
    
    if example_list:
        for idx, ex in enumerate(example_list):
            lines = [l.strip() for l in ex.strip().split('\n') if l.strip()]
            input_dict = {}
            for p_idx, line in enumerate(lines):
                p_name = param_names[p_idx] if p_idx < len(param_names) else f"arg{p_idx+1}"
                input_dict[p_name] = parse_value_literal(line)
                
            expected = cleaned_outputs[idx] if idx < len(cleaned_outputs) else ""
            test_cases.append({
                "label": f"Example {idx + 1}",
                "input": input_dict,
                "expected": expected
            })
            
    # Fallback to regex parsing if example_list was empty
    if not test_cases:
        # Parse: Input: nums = [2,7,11,15], target = 9
        matches = re.findall(r'(?:Input:|<strong[^>]*>Input:</strong>)\s*([^\n<]+)', content_html)
        for idx, m in enumerate(matches):
            input_dict = {}
            # Split assignments like a = 1, b = 2
            pairs = re.findall(r'([a-zA-Z_]\w*)\s*=\s*([^,=]+(?:\[.*?\]|\(.*?\))?)', m)
            for k, v in pairs:
                input_dict[k] = parse_value_literal(v)
            expected = cleaned_outputs[idx] if idx < len(cleaned_outputs) else ""
            if input_dict:
                test_cases.append({
                    "label": f"Example {idx + 1}",
                    "input": input_dict,
                    "expected": expected
                })

    return test_cases


def fetch_leetcode_question(query: str) -> Dict[str, Any]:
    """
    Given a query (LC number, title, slug, or full URL),
    queries LeetCode API & GraphQL, finds the optimal solution,
    and returns a structured problem dictionary ready for the Studio.
    """
    raw_q = query.strip()
    if not raw_q:
        raise ValueError("Please provide a LeetCode problem number, name, or URL.")

    # 1. Normalize query
    slug_query = ""
    num_query = 0

    # Extract slug from URL if pasted as URL
    if 'leetcode.com/problems/' in raw_q:
        match = re.search(r'leetcode\.com/problems/([a-zA-Z0-9_\-]+)', raw_q)
        if match:
            slug_query = match.group(1).lower()

    if not slug_query:
        # Check if pure number or #number
        clean_num_match = re.match(r'^#?\s*(\d+)$', raw_q)
        if clean_num_match:
            num_query = int(clean_num_match.group(1))
        else:
            slug_query = raw_q.lower().replace(' ', '-')

    # 2. Resolve titleSlug via LeetCode GraphQL (or direct slug)
    title_slug = ""
    frontend_id = num_query
    title = raw_q

    if slug_query and ('leetcode.com/problems/' in raw_q or ('-' in raw_q and ' ' not in raw_q)):
        title_slug = slug_query
    else:
        search_key = str(num_query) if num_query > 0 else raw_q
        matches = search_leetcode_graphql(search_key, limit=25)
        matched = None
        if num_query > 0:
            for item in matches:
                if str(item.get('frontendQuestionId', '')).strip() == str(num_query):
                    matched = item
                    break
        else:
            q_lower = raw_q.lower()
            for item in matches:
                if item.get('title', '').lower() == q_lower or item.get('titleSlug', '').lower() == slug_query:
                    matched = item
                    break
            if not matched and matches:
                matched = matches[0]

        if matched:
            title_slug = matched['titleSlug']
            frontend_id = int(matched.get('frontendQuestionId') or 0)
            title = matched.get('title') or raw_q
        elif slug_query:
            title_slug = slug_query

    if not title_slug:
        raise ValueError(f"Could not find LeetCode problem matching '{query}'. Check the number or title.")

    # 3. Query LeetCode GraphQL for details
    gql_query = """
    query getQuestionDetail($titleSlug: String!) {
      question(titleSlug: $titleSlug) {
        questionId
        questionFrontendId
        title
        difficulty
        content
        topicTags {
          name
          slug
        }
        codeSnippets {
          langSlug
          code
        }
        exampleTestcaseList
      }
    }
    """

    gql_data = _query_leetcode_graphql(gql_query, {'titleSlug': title_slug})

    q_data = gql_data.get('data', {}).get('question') or {}
    if not q_data:
        raise ValueError(f"Failed to fetch details for problem '{title_slug}' from LeetCode.")

    frontend_id = int(q_data.get('questionFrontendId') or q_data.get('questionId') or frontend_id or 0)
    title = q_data.get('title') or title

    difficulty = q_data.get('difficulty') or 'Medium'
    tags = [t['name'] for t in (q_data.get('topicTags') or [])]
    content_html = q_data.get('content') or ''
    example_list = q_data.get('exampleTestcaseList') or []

    # Extract Python 3 starter snippet
    snippets = q_data.get('codeSnippets') or []
    py3_snippet = next((s['code'] for s in snippets if s['langSlug'] == 'python3'), '')
    if not py3_snippet:
        py3_snippet = next((s['code'] for s in snippets if s['langSlug'] == 'python'), '')

    # Extract function name and param names from starter snippet
    function_name = 'solution'
    param_names = []
    if py3_snippet:
        func_match = re.search(r'def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)', py3_snippet)
        if func_match:
            function_name = func_match.group(1)
            raw_params = func_match.group(2).split(',')
            for rp in raw_params:
                p = rp.split(':')[0].strip()
                if p and p != 'self':
                    param_names.append(p)

    # 4. Fetch optimal solution from GitHub repository
    optimal_code = get_doocs_solution(frontend_id, title)
    if optimal_code:
        cleaned_code = clean_solution_code(optimal_code, function_name)
    elif py3_snippet:
        # Fallback to starter snippet with pass
        cleaned_code = clean_solution_code(py3_snippet, function_name)
    else:
        cleaned_code = f"def {function_name}(*args):\n    # Write your solution here\n    pass"

    # 5. Map to 13 Curriculum Topics
    day_id, pattern = map_tags_to_curriculum(tags, content_html)

    # 6. Extract test cases
    test_cases = extract_test_cases(content_html, example_list, param_names)
    if not test_cases:
        test_cases = [
            {"label": "Example 1", "input": {}, "expected": ""}
        ]

    # Full structured plain-text description (no truncation)
    clean_desc = html_to_readable_statement(content_html)
    explanation_30sec = f"Solved using optimal {pattern} approach for {title}."
    optimal_approach = f"Leverage {pattern} with {', '.join(tags[:3]) if tags else 'efficient traversal'}."

    return {
        "platform": "leetcode",
        "platform_ref": str(frontend_id),
        "external_url": f"https://leetcode.com/problems/{title_slug}/",
        "lc_number": frontend_id,
        "title": title,
        "title_slug": title_slug,
        "difficulty": difficulty,
        "day_id": day_id,
        "pattern": pattern,
        "tags": tags,
        "function_name": function_name,
        "solution_code": cleaned_code,
        "test_cases": test_cases,
        "explanation_30sec": explanation_30sec,
        "brute_force_note": "Exhaustive brute force simulation or linear check.",
        "optimal_approach": optimal_approach,
        "tier": "custom",
        "status": "not_started",
        "time_complexity": "O(n)",
        "space_complexity": "O(1)",
        "description_preview": clean_desc
    }

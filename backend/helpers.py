"""
helpers.py – LeetCode data-structure helpers + universal serialize_value().
"""
from __future__ import annotations
from typing import Any


# ---------------------------------------------------------------------------
# Linked List
# ---------------------------------------------------------------------------

class ListNode:
    def __init__(self, val: int = 0, next: "ListNode | None" = None):
        self.val = val
        self.next = next

    def __repr__(self) -> str:  # pragma: no cover
        return f"ListNode({self.val})"


def list_to_listnode(arr: list[int]) -> ListNode | None:
    """Convert a plain Python list to a singly-linked list."""
    if not arr:
        return None
    head = ListNode(arr[0])
    current = head
    for val in arr[1:]:
        current.next = ListNode(val)
        current = current.next
    return head


def listnode_to_list(node: ListNode | None) -> list[int]:
    """Convert a linked list to a plain Python list."""
    result: list[int] = []
    seen = set()
    while node is not None:
        if id(node) in seen:
            result.append(f"<cycle back to {node.val}>")  # type: ignore[arg-type]
            break
        seen.add(id(node))
        result.append(node.val)
        node = node.next
    return result


# ---------------------------------------------------------------------------
# Binary Tree
# ---------------------------------------------------------------------------

class TreeNode:
    def __init__(self, val: int = 0, left: "TreeNode | None" = None, right: "TreeNode | None" = None):
        self.val = val
        self.left = left
        self.right = right

    def __repr__(self) -> str:  # pragma: no cover
        return f"TreeNode({self.val})"


def list_to_treenode(arr: list[int | None]) -> TreeNode | None:
    """Build a binary tree from BFS-level-order list (None = missing node)."""
    if not arr or arr[0] is None:
        return None
    from collections import deque
    root = TreeNode(arr[0])
    queue: deque[TreeNode] = deque([root])
    i = 1
    while queue and i < len(arr):
        node = queue.popleft()
        if i < len(arr) and arr[i] is not None:
            node.left = TreeNode(arr[i])  # type: ignore[arg-type]
            queue.append(node.left)
        i += 1
        if i < len(arr) and arr[i] is not None:
            node.right = TreeNode(arr[i])  # type: ignore[arg-type]
            queue.append(node.right)
        i += 1
    return root


def treenode_to_dict(node: TreeNode | None, _visited: set[int] | None = None) -> dict | None:
    """Recursively convert a tree into a serializable dict with cycle protection."""
    if node is None:
        return None
    visited = _visited if _visited is not None else set()
    nid = id(node)
    if nid in visited or len(visited) >= 2000:
        return {"val": "<cycle>", "left": None, "right": None}
    branch_visited = visited | {nid}
    return {
        "val": node.val,
        "left": treenode_to_dict(node.left, branch_visited),
        "right": treenode_to_dict(node.right, branch_visited),
    }


def treenode_to_list(node: TreeNode | None) -> list[int | None]:
    """Convert a binary tree to BFS level-order list matching LeetCode format."""
    if node is None:
        return []
    from collections import deque
    out: list[int | None] = []
    q: deque[TreeNode | None] = deque([node])
    seen: set[int] = set()
    while q and len(out) < 2000:
        cur = q.popleft()
        if cur is None:
            out.append(None)
        elif id(cur) in seen:
            out.append(None)
        else:
            seen.add(id(cur))
            out.append(cur.val)
            q.append(cur.left)
            q.append(cur.right)
    while out and out[-1] is None:
        out.pop()
    return out


# ---------------------------------------------------------------------------
# Graph Node
# ---------------------------------------------------------------------------

class GraphNode:
    def __init__(self, val: int = 0, neighbors: list["GraphNode"] | None = None):
        self.val = val
        self.neighbors: list[GraphNode] = neighbors if neighbors is not None else []

    def __repr__(self) -> str:  # pragma: no cover
        return f"GraphNode({self.val})"


def build_graph_from_adj(adj_list: list[list[int]]) -> GraphNode | None:
    """
    Build a graph from a 1-indexed adjacency list.
    adj_list[0] = neighbors of node-1, etc.
    """
    if not adj_list:
        return None
    nodes = [GraphNode(i + 1) for i in range(len(adj_list))]
    for i, neighbors in enumerate(adj_list):
        nodes[i].neighbors = [nodes[n - 1] for n in neighbors if isinstance(n, int) and 1 <= n <= len(nodes)]
    return nodes[0]


def serialize_graph(node: GraphNode | None) -> list[list[int]]:
    """Return adjacency list (1-indexed) for a graph starting from `node`."""
    if node is None:
        return []
    visited: dict[int, GraphNode] = {}
    queue = [node]
    while queue:
        current = queue.pop(0)
        if current.val not in visited:
            visited[current.val] = current
            queue.extend(current.neighbors)
    adj: list[list[int]] = []
    for i in range(1, len(visited) + 1):
        if i in visited:
            adj.append([n.val for n in visited[i].neighbors])
        else:
            adj.append([])
    return adj


# ---------------------------------------------------------------------------
# Universal serializer
# ---------------------------------------------------------------------------

def _json_safe_float(val: float) -> float | str:
    import math
    if math.isfinite(val):
        return val
    if math.isnan(val):
        return "NaN"
    return "Infinity" if val > 0 else "-Infinity"


def serialize_value(val: Any) -> dict:
    """
    Convert ANY Python value into a JSON-safe dict with a 'type' hint
    suitable for the frontend dry-run visualizer.
    """
    if isinstance(val, ListNode):
        return {"type": "linked_list", "values": listnode_to_list(val)}

    if isinstance(val, TreeNode):
        return {"type": "tree", "root": treenode_to_dict(val)}

    if isinstance(val, GraphNode):
        return {"type": "graph", "adj": serialize_graph(val)}

    if isinstance(val, bool):
        # bool must come before int (bool is subclass of int in Python)
        return {"type": "primitive", "value": val}

    if isinstance(val, float):
        return {"type": "primitive", "value": _json_safe_float(val)}

    if isinstance(val, (int, str, type(None))):
        return {"type": "primitive", "value": val}

    if isinstance(val, set):
        return {"type": "set", "values": [serialize_value(v) for v in sorted(val, key=str)]}

    if isinstance(val, tuple):
        return {"type": "tuple", "values": [serialize_value(v) for v in val]}

    if isinstance(val, list):
        return {"type": "array", "values": [serialize_value(v) for v in val]}

    if isinstance(val, dict):
        return {
            "type": "hashmap",
            "entries": [{"key": serialize_value(k), "value": serialize_value(v)} for k, v in val.items()],
        }

    # Fallback: repr as primitive string
    return {"type": "primitive", "value": repr(val)}


def normalize_output(val: Any) -> Any:
    """Convert returned LeetCode data structures to JSON-comparable primitives/lists."""
    if isinstance(val, ListNode):
        return listnode_to_list(val)
    if isinstance(val, TreeNode):
        return treenode_to_list(val)
    if isinstance(val, GraphNode):
        return serialize_graph(val)
    if isinstance(val, float):
        return _json_safe_float(val)
    if isinstance(val, tuple):
        return [normalize_output(v) for v in val]
    if isinstance(val, list):
        return [normalize_output(v) for v in val]
    if isinstance(val, set):
        items = [normalize_output(v) for v in val]
        try:
            return sorted(items)
        except TypeError:
            return sorted(items, key=lambda x: (type(x).__name__, repr(x)))
    if isinstance(val, dict):
        return {str(k): normalize_output(v) for k, v in val.items()}
    return val

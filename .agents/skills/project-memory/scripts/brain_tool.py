#!/usr/bin/env python3
"""
brain_tool.py — Deterministic CLI for .project-brain/ (v2 Harness)

Commands:
  init      Scaffold a fresh .project-brain/ directory
  new       Create a new memory file (session|adr|bug|insight|plan) with a collision-free unique ID
  claim     Register an active parallel session claim (warns on overlapping files, never forces git branches)
  release   Release an active session claim (or prune stale claims)
  status    Print compact hot-memory, active claims, and archive status
  search    Fast selective search across .project-brain/ (cold retrieval)
  index     Deterministically regenerate .project-brain/INDEX.md (atomic write)
  archive   Roll older sessions into archive/milestone_<uid>.md and move raw files
  validate  Validate STATE.json, unique IDs, key_files paths, hot-tier budgets, and archive threshold
  sync      Run index + validate in one step

Python 3.9+ stdlib only. Cross-platform (Windows / macOS / Linux).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import secrets
import shutil
import sys
from pathlib import Path
from typing import Any

# Pragmatic defaults for hot-tier context hygiene (documented in project-memory SKILL.md)
DEFAULT_KEEP_SESSIONS = 10  # Keeps active sessions/ bounded so warm memory stays fast
DEFAULT_CONTEXT_MAX_LINES = 80  # Keeps CONTEXT.md inside the <=2-3k token hot budget
DEFAULT_SEARCH_LIMIT = 15  # Prevents flooding the main agent context with raw matches
UID_RANDOM_BYTES = 2  # 4 hex chars (65,536 combos/sec) combined with UTC second timestamp + O_EXCL retry
STALE_CLAIM_HOURS = 24  # Warn / allow pruning claims older than 24h (likely crashed/abandoned chat)

KIND_CONFIG: dict[str, tuple[str, str]] = {
    "session": ("sessions", "session"),
    "adr": ("decisions", "adr"),
    "bug": ("bugs", "bug"),
    "insight": ("insights", "insight"),
    "plan": ("plans", "plan"),
}


def resolve_brain_dir(root: str | None) -> Path:
    base = Path(root).resolve() if root else Path.cwd().resolve()
    if base.name == ".project-brain":
        return base
    return base / ".project-brain"


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower()).strip("-")
    return cleaned[:48] or "entry"


def make_unique_id(prefix: str) -> str:
    """Generate a lexicographically sortable, collision-safe unique ID (UTC timestamp + random hex)."""
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
    rand = secrets.token_hex(UID_RANDOM_BYTES)
    return f"{prefix}_{now}_{rand}"


def atomic_write_text(path: Path, content: str) -> None:
    """Write text atomically via a same-directory temp file + os.replace to prevent torn writes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / f".{path.name}.{os.getpid()}.{secrets.token_hex(3)}.tmp"
    try:
        tmp.write_text(content, encoding="utf-8")
        os.replace(str(tmp), str(path))
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def parse_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    """Minimal YAML-subset frontmatter parser (stdlib only, no PyYAML required)."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    end_idx = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_idx = idx
            break
    if end_idx is None:
        return {}, text

    meta: dict[str, Any] = {}
    for raw in lines[1:end_idx]:
        line = raw.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, val = line.split(":", 1)
        key = key.strip()
        val = val.strip()
        if val and not (val.startswith('"') or val.startswith("'") or val.startswith("[")):
            val = val.split(" #", 1)[0].strip()
        if val.startswith("[") and val.endswith("]"):
            inner = val[1:-1].strip()
            items = [x.strip().strip('"').strip("'") for x in inner.split(",") if x.strip()]
            meta[key] = items
        else:
            meta[key] = val.strip('"').strip("'")
    body = "\n".join(lines[end_idx + 1 :])
    return meta, body


def extract_title(text: str, fallback: str) -> str:
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("# "):
            return s[2:].strip()
    return fallback


def extract_section(body: str, heading_prefix: str) -> list[str]:
    """Extract non-empty lines under a `## <heading_prefix>...` section."""
    lines = body.splitlines()
    capturing = False
    out: list[str] = []
    prefix_low = heading_prefix.lower()
    for line in lines:
        s = line.strip()
        if s.startswith("## "):
            if capturing:
                break
            if s[3:].strip().lower().startswith(prefix_low):
                capturing = True
            continue
        if capturing and s:
            out.append(s)
    return out


def session_sort_key(path: Path) -> tuple[int, str]:
    """Sort both legacy `session_NNN_` and new `session_YYYYMMDD-HHMMSS_xxxx_` chronologically."""
    name = path.name
    m_ts = re.match(r"session_(\d{8}-\d{6})_", name)
    if m_ts:
        return (1, m_ts.group(1) + "_" + name)
    m_num = re.match(r"session_(\d+)_", name)
    if m_num:
        return (0, f"{int(m_num.group(1)):08d}_{name}")
    return (2, name)


def render_new_template(kind: str, uid: str, title: str, tags: list[str]) -> str:
    today = dt.date.today().isoformat()
    tags_yaml = ", ".join(tags) if tags else kind

    if kind == "session":
        return (
            f"---\n"
            f"id: {uid}\n"
            f"date: {today}\n"
            f"tags: [{tags_yaml}]\n"
            f"commit: \"wip\"\n"
            f"---\n\n"
            f"# Session {uid} — {title}\n\n"
            f"## Task Intent\n"
            f"[One-line goal; note achieved / partial / deferred]\n\n"
            f"## Key Decisions & Provenance\n"
            f"- [decision]: [why] `[user|inferred|assumed|external]`\n\n"
            f"## Constants & Magic Values Introduced\n"
            f"- None\n\n"
            f"## Dead Ends & Conditional Approaches\n"
            f"- ⛔ Hard dead end (do not retry unless invariant changes): None\n"
            f"- 🔄 Conditional / revisit later (failed under current setup; revisit when X changes): None\n\n"
            f"## Verification Evidence\n"
            f"- [command -> observed output]\n\n"
            f"## Links\n"
            f"- ADRs: none | Bugs: none | Insights: none\n"
        )
    if kind == "adr":
        return (
            f"---\n"
            f"id: {uid}\n"
            f"date: {today}\n"
            f"status: active\n"
            f"superseded_by: \"\"\n"
            f"supersedes: \"\"\n"
            f"source: user\n"
            f"confidence: HIGH\n"
            f"tags: [{tags_yaml}]\n"
            f"---\n\n"
            f"# ADR ({uid}): {title}\n\n"
            f"## Context\n\n"
            f"## Options Considered\n"
            f"| Option | Pros | Cons |\n"
            f"|---|---|---|\n\n"
            f"## Decision\n"
            f"[Chosen option + primary reason] — Source: `[user]`\n\n"
            f"## Consequences\n"
            f"- ✅ [Enables]\n"
            f"- ⚠️ [Trade-offs]\n\n"
            f"## Revisit When\n"
        )
    if kind == "bug":
        return (
            f"---\n"
            f"id: {uid}\n"
            f"date: {today}\n"
            f"status: open\n"
            f"severity: high\n"
            f"tags: [{tags_yaml}]\n"
            f"---\n\n"
            f"# BUG ({uid}): {title}\n\n"
            f"## Symptom\n\n"
            f"## Minimal Reproduction\n1. \n\n"
            f"## Root Cause\n\n"
            f"## Attempts & Alternatives\n"
            f"- ⛔ Hard dead ends: \n"
            f"- 🔄 Conditional / revisit later (revisit when ...): \n\n"
            f"## Fix & Verification Evidence\n\n"
            f"## Prevention (Regression Test / Lint / Rule)\n"
        )
    if kind == "insight":
        return (
            f"---\n"
            f"id: {uid}\n"
            f"date: {today}\n"
            f"category: pattern\n"
            f"tags: [{tags_yaml}]\n"
            f"---\n\n"
            f"# INSIGHT ({uid}): {title}\n\n"
            f"## Finding\n\n"
            f"## Evidence\n\n"
            f"## Action Taken\n\n"
            f"## Applies When / Does NOT Apply When\n"
            f"- **Applies:** \n"
            f"- **Does NOT apply:** \n"
        )
    # plan
    return (
        f"---\n"
        f"id: {uid}\n"
        f"date: {today}\n"
        f"status: in-progress\n"
        f"tags: [{tags_yaml}]\n"
        f"---\n\n"
        f"# PLAN ({uid}): {title}\n\n"
        f"## Goal & Acceptance Criteria\n\n"
        f"## Steps\n"
        f"- [ ] Step 1: [action] → verify: [check]\n\n"
        f"## Out of Scope\n"
    )


def cmd_new(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print(f"ERROR: {brain} does not exist. Run `brain_tool.py init` first.", file=sys.stderr)
        return 1

    subdir, prefix = KIND_CONFIG[args.kind]
    target_dir = brain / subdir
    target_dir.mkdir(parents=True, exist_ok=True)

    slug = slugify(args.slug)
    title = args.title or args.slug.replace("-", " ").replace("_", " ").strip().capitalize()
    tags = [t.strip().lower() for t in (args.tags or "").split(",") if t.strip()]

    # Exclusive create (`"x"`) guarantees zero overwrite even under concurrent parallel sessions
    for _ in range(10):
        uid = make_unique_id(prefix)
        path = target_dir / f"{uid}_{slug}.md"
        content = render_new_template(args.kind, uid, title, tags)
        try:
            with open(path, "x", encoding="utf-8") as fh:
                fh.write(content)
            print(f"CREATED: {path}")
            print(f"ID: {uid}")
            return 0
        except FileExistsError:
            continue

    print("ERROR: Could not allocate a unique filename after retries.", file=sys.stderr)
    return 1


def cmd_init(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    today = dt.date.today().isoformat()
    project_name = args.project or brain.parent.name

    for sub in ["sessions", "decisions", "bugs", "insights", "plans", "active", "archive/sessions"]:
        (brain / sub).mkdir(parents=True, exist_ok=True)

    state_path = brain / "STATE.json"
    if not state_path.exists() or args.force:
        state = {
            "project": project_name,
            "updated": today,
            "revision": 1,
            "status": "initialized",
            "stack": [],
            "task_intent_last": "Initial project setup",
            "active_sessions": {},
            "open_bugs": [],
            "open_tasks": [],
            "pending_verification": [],
            "last_change": "Initialized .project-brain/ v2",
            "key_files": {},
        }
        atomic_write_text(state_path, json.dumps(state, indent=2, ensure_ascii=False) + "\n")

    context_path = brain / "CONTEXT.md"
    if not context_path.exists() or args.force:
        atomic_write_text(
            context_path,
            f"# PROJECT CONTEXT — {project_name}\n"
            f"_Updated: {today}_\n\n"
            f"## What This Project Is\n"
            f"[2 sentences max — fill after user kickoff interview.]\n\n"
            f"## Current State\n"
            f"- Freshly initialized.\n\n"
            f"## Active Decisions Affecting All Code\n"
            f"- (None yet — tag every entry `[user]` / `[inferred]` / `[assumed]` / `[external]`)\n\n"
            f"## Known Landmines\n"
            f"- (None yet)\n",
        )

    open_path = brain / "OPEN.md"
    if not open_path.exists() or args.force:
        atomic_write_text(
            open_path,
            f"# OPEN ITEMS — {project_name}\n"
            f"_Updated: {today}_\n\n"
            f"## In Progress\n\n"
            f"## TODO\n\n"
            f"## Open Bugs\n\n"
            f"## Pending Verification\n\n"
            f"## Unverified Assumptions (Assumption Ledger)\n"
            f"- (Log every `[assumed]` constant or design guess here until confirmed.)\n",
        )

    harness_cfg = brain / "harness.json"
    if not harness_cfg.exists() or args.force:
        cfg = {
            "verifyCommand": "",
            "keepActiveSessions": DEFAULT_KEEP_SESSIONS,
            "contextMaxLines": DEFAULT_CONTEXT_MAX_LINES,
            "note": "Set verifyCommand (e.g. 'pytest -q') to enable deterministic Stop-hook verification.",
        }
        atomic_write_text(harness_cfg, json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")

    build_index(brain)
    print(f"Initialized .project-brain/ at {brain}")
    return 0


def build_index(brain: Path) -> Path:
    """Deterministically build .project-brain/INDEX.md from file frontmatter and headers."""
    today = dt.date.today().isoformat()
    by_tag: dict[str, list[str]] = {}
    adr_rows: list[tuple[str, str, str, str, str]] = []
    bug_rows: list[tuple[str, str, str, str, str]] = []
    insight_rows: list[tuple[str, str, str, str]] = []
    session_rows: list[tuple[str, str, str, str]] = []
    milestone_rows: list[tuple[str, str, str]] = []

    def register_tags(meta: dict[str, Any], rel_path: str) -> None:
        tags = meta.get("tags", [])
        if isinstance(tags, str):
            tags = [tags]
        for t in tags:
            t_clean = t.strip().lower()
            if t_clean:
                by_tag.setdefault(t_clean, []).append(rel_path)

    dec_dir = brain / "decisions"
    if dec_dir.exists():
        for p in sorted(dec_dir.glob("*.md")):
            text = p.read_text(encoding="utf-8", errors="replace")
            meta, _ = parse_frontmatter(text)
            rel = f"decisions/{p.name}"
            register_tags(meta, rel)
            title = extract_title(text, p.stem)
            status = str(meta.get("status", "active"))
            if meta.get("superseded_by"):
                status = f"superseded by {meta['superseded_by']}"
            elif meta.get("supersedes"):
                status = f"{status} (supersedes {meta['supersedes']})"
            source = str(meta.get("source", "-"))
            adr_rows.append((str(meta.get("id", p.stem)), rel, title, status, source))

    bugs_dir = brain / "bugs"
    if bugs_dir.exists():
        for p in sorted(bugs_dir.glob("*.md")):
            text = p.read_text(encoding="utf-8", errors="replace")
            meta, _ = parse_frontmatter(text)
            rel = f"bugs/{p.name}"
            register_tags(meta, rel)
            title = extract_title(text, p.stem)
            status = str(meta.get("status", "unknown"))
            sev = str(meta.get("severity", "-"))
            bug_rows.append((str(meta.get("id", p.stem)), rel, title, sev, status))

    ins_dir = brain / "insights"
    if ins_dir.exists():
        for p in sorted(ins_dir.glob("*.md")):
            text = p.read_text(encoding="utf-8", errors="replace")
            meta, _ = parse_frontmatter(text)
            rel = f"insights/{p.name}"
            register_tags(meta, rel)
            title = extract_title(text, p.stem)
            cat = str(meta.get("category", "-"))
            insight_rows.append((str(meta.get("id", p.stem)), rel, cat, title))

    sess_dir = brain / "sessions"
    if sess_dir.exists():
        for p in sorted(sess_dir.glob("*.md"), key=session_sort_key, reverse=True):
            text = p.read_text(encoding="utf-8", errors="replace")
            meta, _ = parse_frontmatter(text)
            rel = f"sessions/{p.name}"
            register_tags(meta, rel)
            date_s = str(meta.get("date", "-"))
            title = extract_title(text, p.stem)
            session_rows.append((str(meta.get("id", p.stem)), rel, date_s, title))

    arch_dir = brain / "archive"
    if arch_dir.exists():
        for p in sorted(arch_dir.glob("milestone_*.md")):
            text = p.read_text(encoding="utf-8", errors="replace")
            meta, _ = parse_frontmatter(text)
            rel = f"archive/{p.name}"
            register_tags(meta, rel)
            title = extract_title(text, p.stem)
            milestone_rows.append((str(meta.get("id", p.stem)), rel, title))

    out: list[str] = [
        "# MEMORY INDEX (Auto-Generated)",
        f"_Generated by `brain_tool.py index` on {today}. Do not edit by hand._",
        "",
    ]

    if by_tag:
        out.append("## By Topic / Tag")
        out.append("| Tag | Files |")
        out.append("|---|---|")
        for tag in sorted(by_tag):
            files_str = ", ".join(f"`{f}`" for f in sorted(set(by_tag[tag])))
            out.append(f"| `{tag}` | {files_str} |")
        out.append("")

    out.append("## Decisions (ADRs)")
    if adr_rows:
        out.append("| ID | File | Title | Status | Source |")
        out.append("|---|---|---|---|---|")
        for uid, rel, title, status, source in adr_rows:
            out.append(f"| `{uid}` | `{rel}` | {title} | {status} | `{source}` |")
    else:
        out.append("_None_")
    out.append("")

    out.append("## Bugs")
    if bug_rows:
        out.append("| ID | File | Title | Severity | Status |")
        out.append("|---|---|---|---|---|")
        for uid, rel, title, sev, status in bug_rows:
            out.append(f"| `{uid}` | `{rel}` | {title} | {sev} | `{status}` |")
    else:
        out.append("_None_")
    out.append("")

    out.append("## Insights")
    if insight_rows:
        out.append("| ID | File | Category | Title |")
        out.append("|---|---|---|---|")
        for uid, rel, cat, title in insight_rows:
            out.append(f"| `{uid}` | `{rel}` | {cat} | {title} |")
    else:
        out.append("_None_")
    out.append("")

    out.append(f"## Active Sessions ({len(session_rows)})")
    if session_rows:
        out.append("| ID | File | Date | Title |")
        out.append("|---|---|---|---|")
        for uid, rel, date_s, title in session_rows:
            out.append(f"| `{uid}` | `{rel}` | {date_s} | {title} |")
    else:
        out.append("_None_")
    out.append("")

    if milestone_rows:
        out.append(f"## Archived Milestones ({len(milestone_rows)})")
        out.append("| ID | File | Summary |")
        out.append("|---|---|---|")
        for uid, rel, title in milestone_rows:
            out.append(f"| `{uid}` | `{rel}` | {title} |")
        out.append("")

    index_path = brain / "INDEX.md"
    atomic_write_text(index_path, "\n".join(out))
    return index_path


def load_active_claims(brain: Path) -> list[dict[str, Any]]:
    active_dir = brain / "active"
    if not active_dir.exists():
        return []
    claims: list[dict[str, Any]] = []
    for p in sorted(active_dir.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            data["_file"] = p.name
            claims.append(data)
        except Exception:
            claims.append({"id": p.stem, "intent": "<corrupted claim json>", "files": [], "_file": p.name})
    return claims


def is_claim_stale(claim: dict[str, Any], max_hours: int = STALE_CLAIM_HOURS) -> bool:
    started = str(claim.get("started_at") or "")
    if not started:
        return False
    try:
        ts = dt.datetime.fromisoformat(started.replace("Z", "+00:00"))
        age = dt.datetime.now(dt.timezone.utc) - ts
        return age.total_seconds() > max_hours * 3600
    except Exception:
        return False


def cmd_claim(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print(f"ERROR: {brain} does not exist. Run `brain_tool.py init` first.", file=sys.stderr)
        return 1

    active_dir = brain / "active"
    active_dir.mkdir(parents=True, exist_ok=True)

    files = [f.strip().replace("\\", "/") for f in (args.files or "").split(",") if f.strip()]
    existing = load_active_claims(brain)

    # Warn on concurrent sessions and file/directory overlaps (let the user decide on branching)
    if existing:
        print(f"NOTICE: {len(existing)} other active session(s) detected in .project-brain/active/:")
        for c in existing:
            other_files = [str(x).replace("\\", "/") for x in (c.get("files") or [])]
            overlap = sorted(set(files) & set(other_files))
            stale_tag = " [STALE]" if is_claim_stale(c) else ""
            print(f"  - {c.get('id', '?')}{stale_tag}: {c.get('intent', '?')} | files={other_files}")
            if overlap:
                print(f"    ⚠️ OVERLAP on: {', '.join(overlap)} — coordinate or ask the user if they want a separate git branch.")

    uid = args.id or make_unique_id("active")
    claim_data = {
        "id": uid,
        "started_at": dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z"),
        "intent": args.intent,
        "files": files,
    }
    claim_path = active_dir / f"{uid}.json"
    atomic_write_text(claim_path, json.dumps(claim_data, indent=2, ensure_ascii=False) + "\n")
    print(f"CLAIMED: {uid} ({claim_path})")
    return 0


def cmd_release(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    active_dir = brain / "active"
    if not active_dir.exists():
        print("No active claims directory.")
        return 0

    if args.prune_stale:
        removed = 0
        for c in load_active_claims(brain):
            if is_claim_stale(c, max_hours=args.stale_hours):
                p = active_dir / c["_file"]
                if p.exists():
                    p.unlink()
                    removed += 1
                    print(f"PRUNED stale claim: {c.get('id', p.stem)}")
        print(f"Pruned {removed} stale claim(s).")
        return 0

    if not args.claim_id:
        print("ERROR: provide a claim_id or pass --prune-stale.", file=sys.stderr)
        return 1

    target = active_dir / f"{args.claim_id}.json"
    if not target.exists():
        print(f"Claim '{args.claim_id}' not found (already released).")
        return 0
    target.unlink()
    print(f"RELEASED: {args.claim_id}")
    return 0


def cmd_index(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print(f"ERROR: {brain} does not exist. Run `brain_tool.py init` first.", file=sys.stderr)
        return 1
    p = build_index(brain)
    print(f"Regenerated {p}")
    return 0


def cmd_search(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print(f"ERROR: {brain} does not exist.", file=sys.stderr)
        return 1

    terms = [t.lower() for t in re.split(r"\s+", args.query.strip()) if t]
    if not terms:
        print("Empty query.", file=sys.stderr)
        return 1

    candidates: list[Path] = []
    for p in sorted(brain.rglob("*.md")):
        rel = p.relative_to(brain).as_posix()
        if rel == "INDEX.md":
            continue
        if rel.startswith("archive/sessions/") and not args.include_archive:
            continue
        candidates.append(p)

    scored: list[tuple[int, str, list[tuple[int, str]]]] = []
    for p in candidates:
        text = p.read_text(encoding="utf-8", errors="replace")
        rel = p.relative_to(brain).as_posix()
        low_text = text.lower()
        low_name = rel.lower()
        score = 0
        for term in terms:
            if term in low_name:
                score += 5
            count = low_text.count(term)
            if count:
                score += min(count, 5)
        if score == 0:
            continue
        snippets: list[tuple[int, str]] = []
        for idx, line in enumerate(text.splitlines(), start=1):
            ll = line.lower()
            if any(term in ll for term in terms):
                snippets.append((idx, line.strip()[:140]))
                if len(snippets) >= 3:
                    break
        scored.append((score, rel, snippets))

    scored.sort(key=lambda x: (-x[0], x[1]))
    if not scored:
        hint = "" if args.include_archive else " (try adding --include-archive)"
        print(f"No matches for '{args.query}'{hint}.")
        return 0

    for score, rel, snippets in scored[: args.limit]:
        print(f"[{score:>2}] .project-brain/{rel}")
        for ln, txt in snippets:
            print(f"     L{ln}: {txt}")
    if len(scored) > args.limit:
        print(f"... and {len(scored) - args.limit} more matching files (narrow your query or raise --limit).")
    return 0


def cmd_archive(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    sess_dir = brain / "sessions"
    if not sess_dir.exists():
        print("No sessions/ directory found.")
        return 0

    keep = args.keep
    if keep is None:
        cfg_path = brain / "harness.json"
        if cfg_path.exists():
            try:
                cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
                keep = int(cfg.get("keepActiveSessions", DEFAULT_KEEP_SESSIONS))
            except Exception:
                keep = DEFAULT_KEEP_SESSIONS
        else:
            keep = DEFAULT_KEEP_SESSIONS

    sessions = sorted(sess_dir.glob("*.md"), key=session_sort_key)
    if len(sessions) <= keep:
        print(f"Active sessions: {len(sessions)} (<= {keep}). Nothing to archive.")
        return 0

    to_archive = sessions[: len(sessions) - keep]
    milestone_uid = make_unique_id("milestone")
    arch_dir = brain / "archive"
    arch_sessions_dir = arch_dir / "sessions"
    milestone_path = arch_dir / f"{milestone_uid}.md"

    all_tags: set[str] = set()
    entries: list[str] = []
    first_id = ""
    last_id = ""
    for p in to_archive:
        text = p.read_text(encoding="utf-8", errors="replace")
        meta, body = parse_frontmatter(text)
        sid = str(meta.get("id", p.stem))
        if not first_id:
            first_id = sid
        last_id = sid
        tags = meta.get("tags", [])
        if isinstance(tags, str):
            tags = [tags]
        all_tags.update(t.strip().lower() for t in tags if t.strip())
        title = extract_title(text, p.stem)
        intent = extract_section(body, "task intent") or extract_section(body, "session intent")
        decisions = extract_section(body, "key decisions") or extract_section(body, "decisions")
        constants = extract_section(body, "constants") or extract_section(body, "magic values")
        dead_ends = extract_section(body, "dead ends") or extract_section(body, "what we tried")

        block = [f"### {title} (`{sid}` · `archive/sessions/{p.name}`)"]
        if intent:
            block.append(f"- **Intent:** {intent[0]}")
        if decisions:
            block.append("- **Decisions:** " + " | ".join(decisions[:4]))
        if constants:
            block.append("- **Constants:** " + " | ".join(constants[:4]))
        if dead_ends:
            block.append("- **Dead ends:** " + " | ".join(dead_ends[:4]))
        entries.append("\n".join(block))

    today = dt.date.today().isoformat()
    tags_yaml = ", ".join(sorted(all_tags)) if all_tags else "archive"
    digest = (
        f"---\n"
        f"id: {milestone_uid}\n"
        f"date: {today}\n"
        f"sessions_count: {len(to_archive)}\n"
        f"range: \"{first_id} .. {last_id}\"\n"
        f"tags: [{tags_yaml}]\n"
        f"---\n\n"
        f"# Archived Milestone ({milestone_uid}): {len(to_archive)} sessions\n\n"
        f"_Range: `{first_id}` .. `{last_id}`. Auto-rolled up by `brain_tool.py archive` on {today}._\n\n"
        + "\n\n".join(entries)
        + "\n"
    )

    if args.dry_run:
        print(f"[DRY RUN] Would archive {len(to_archive)} sessions into {milestone_path}:")
        for p in to_archive:
            print(f"  - {p.name}")
        return 0

    arch_sessions_dir.mkdir(parents=True, exist_ok=True)
    atomic_write_text(milestone_path, digest)
    for p in to_archive:
        dest = arch_sessions_dir / p.name
        if dest.exists():
            dest = arch_sessions_dir / f"{p.stem}_{secrets.token_hex(2)}{p.suffix}"
        shutil.move(str(p), str(dest))

    build_index(brain)
    print(f"Archived {len(to_archive)} sessions -> {milestone_path}")
    print(f"Remaining active sessions: {len(sessions) - len(to_archive)}")
    return 0


def validate_brain(brain: Path) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    if not brain.exists():
        return [f"Missing {brain}"], warnings

    keep_limit = DEFAULT_KEEP_SESSIONS
    context_limit = DEFAULT_CONTEXT_MAX_LINES
    cfg_path = brain / "harness.json"
    if cfg_path.exists():
        try:
            cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
            keep_limit = int(cfg.get("keepActiveSessions", DEFAULT_KEEP_SESSIONS))
            context_limit = int(cfg.get("contextMaxLines", DEFAULT_CONTEXT_MAX_LINES))
        except Exception as exc:
            errors.append(f"Invalid JSON in harness.json: {exc}")

    state_path = brain / "STATE.json"
    if not state_path.exists():
        errors.append("Missing required hot file: STATE.json")
    else:
        try:
            state = json.loads(state_path.read_text(encoding="utf-8-sig"))
            for field in ("project", "updated", "status"):
                if field not in state:
                    errors.append(f"STATE.json missing required key: '{field}'")
        except Exception as exc:
            errors.append(f"STATE.json is invalid JSON: {exc}")
            state = {}

        # Verify key_files paths in STATE.json actually exist on disk (anti-stale docs)
        key_files = state.get("key_files")
        if isinstance(key_files, dict):
            project_root = brain.parent
            for rel_path in key_files:
                candidate = project_root / str(rel_path)
                if not candidate.exists():
                    warnings.append(
                        f"Stale key_files path in STATE.json: '{rel_path}' does not exist on disk."
                    )

    context_path = brain / "CONTEXT.md"
    if not context_path.exists():
        errors.append("Missing required hot file: CONTEXT.md")
    else:
        line_count = len(context_path.read_text(encoding="utf-8", errors="replace").splitlines())
        if line_count > context_limit:
            warnings.append(
                f"CONTEXT.md has {line_count} lines (budget <= {context_limit}). Trim stale history to prevent hot-tier bloat."
            )

    if not (brain / "OPEN.md").exists():
        errors.append("Missing required hot file: OPEN.md")

    sess_dir = brain / "sessions"
    if sess_dir.exists():
        active_count = len(list(sess_dir.glob("*.md")))
        if active_count > keep_limit:
            warnings.append(
                f"sessions/ has {active_count} active files (> {keep_limit}). Run `brain_tool.py archive --keep {keep_limit}`."
            )

    # Check globally unique frontmatter `id` across all memory artifact folders
    seen_ids: dict[str, str] = {}
    missing_id_active: list[str] = []
    id_folders = ["sessions", "decisions", "bugs", "insights", "plans", "archive", "archive/sessions"]
    for folder in id_folders:
        d = brain / folder
        if not d.exists():
            continue
        for p in sorted(d.glob("*.md")):
            rel = p.relative_to(brain).as_posix()
            text = p.read_text(encoding="utf-8-sig", errors="replace")
            meta, _ = parse_frontmatter(text)
            uid = str(meta.get("id", "")).strip()
            if not uid:
                if folder != "archive/sessions":
                    missing_id_active.append(rel)
                continue
            if uid in seen_ids:
                errors.append(f"Duplicate memory ID '{uid}' in {rel} (already used by {seen_ids[uid]}).")
            else:
                seen_ids[uid] = rel

    if missing_id_active:
        warnings.append(
            f"{len(missing_id_active)} legacy file(s) lack frontmatter `id:` (create new files via `brain_tool.py new` for collision-free unique IDs)."
        )

    # Warn on stale active session claims
    for c in load_active_claims(brain):
        if is_claim_stale(c):
            warnings.append(
                f"Stale active claim '{c.get('id', '?')}' (> {STALE_CLAIM_HOURS}h old). Run `brain_tool.py release --prune-stale`."
            )

    return errors, warnings


def cmd_validate(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    errors, warnings = validate_brain(brain)
    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERROR: {e}", file=sys.stderr)
    if not errors and not warnings:
        print("OK: .project-brain/ passed all checks.")
    elif not errors:
        print(f"OK with {len(warnings)} warning(s).")
    return 1 if errors else 0


def cmd_status(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print("No .project-brain/ found.")
        return 0

    state = {}
    state_path = brain / "STATE.json"
    if state_path.exists():
        try:
            state = json.loads(state_path.read_text(encoding="utf-8-sig"))
        except Exception as exc:
            print(f"ERROR reading STATE.json: {exc}", file=sys.stderr)
            return 1

    active_sessions = len(list((brain / "sessions").glob("*.md"))) if (brain / "sessions").exists() else 0
    archived_sessions = (
        len(list((brain / "archive" / "sessions").glob("*.md")))
        if (brain / "archive" / "sessions").exists()
        else 0
    )
    adrs = len(list((brain / "decisions").glob("*.md"))) if (brain / "decisions").exists() else 0
    bugs = len(list((brain / "bugs").glob("*.md"))) if (brain / "bugs").exists() else 0

    print(f"Project: {state.get('project', '?')} | Status: {state.get('status', '?')} | Updated: {state.get('updated', '?')}")
    print(f"Last change: {state.get('last_change', '-')}")
    print(
        f"Memory counts: active_sessions={active_sessions}, archived_sessions={archived_sessions}, "
        f"adrs={adrs}, bugs={bugs}"
    )
    print(
        f"Open: bugs={len(state.get('open_bugs', []))}, tasks={len(state.get('open_tasks', []))}, "
        f"pending_verification={len(state.get('pending_verification', []))}"
    )
    claims = load_active_claims(brain)
    if claims:
        print(f"Active parallel claims ({len(claims)}):")
        for c in claims:
            print(f"  - {c.get('id', '?')}: {c.get('intent', '?')} | files={c.get('files', [])}")
    _, warnings = validate_brain(brain)
    for w in warnings:
        print(f"WARN: {w}")
    return 0


def cmd_sync(args: argparse.Namespace) -> int:
    brain = resolve_brain_dir(args.root)
    if not brain.exists():
        print(f"ERROR: {brain} does not exist.", file=sys.stderr)
        return 1
    build_index(brain)
    print(f"Updated {brain / 'INDEX.md'}")
    return cmd_validate(args)


def main() -> int:
    # Shared parent parser so `--root` works both before AND after the subcommand
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--root", default=argparse.SUPPRESS, help="Project root (or .project-brain path). Defaults to CWD.")

    parser = argparse.ArgumentParser(description="Deterministic CLI for .project-brain/ (v2 Harness)", parents=[common])
    sub = parser.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser("init", parents=[common], help="Initialize .project-brain/ structure")
    p_init.add_argument("--project", default=None, help="Project name")
    p_init.add_argument("--force", action="store_true", help="Overwrite existing starter files")
    p_init.set_defaults(func=cmd_init)

    p_new = sub.add_parser("new", parents=[common], help="Create a memory entry with a collision-free unique ID")
    p_new.add_argument("kind", choices=list(KIND_CONFIG.keys()), help="Memory entry type")
    p_new.add_argument("--slug", required=True, help="Short searchable slug (e.g. auth-timeout)")
    p_new.add_argument("--title", default=None, help="Human-readable title")
    p_new.add_argument("--tags", default="", help="Comma-separated tags (e.g. auth,backend)")
    p_new.set_defaults(func=cmd_new)

    p_claim = sub.add_parser("claim", parents=[common], help="Register an active session claim to avoid parallel overwrites")
    p_claim.add_argument("--intent", required=True, help="One-line task intent for this session")
    p_claim.add_argument("--files", default="", help="Comma-separated files/dirs this session plans to edit")
    p_claim.add_argument("--id", default=None, help="Optional explicit claim ID")
    p_claim.set_defaults(func=cmd_claim)

    p_rel = sub.add_parser("release", parents=[common], help="Release an active session claim or prune stale claims")
    p_rel.add_argument("claim_id", nargs="?", default=None, help="Claim ID returned by `claim`")
    p_rel.add_argument("--prune-stale", action="store_true", help="Remove claims older than --stale-hours")
    p_rel.add_argument("--stale-hours", type=int, default=STALE_CLAIM_HOURS, help=f"Hours before a claim is stale (default: {STALE_CLAIM_HOURS})")
    p_rel.set_defaults(func=cmd_release)

    p_status = sub.add_parser("status", parents=[common], help="Show compact memory status")
    p_status.set_defaults(func=cmd_status)

    p_search = sub.add_parser("search", parents=[common], help="Search .project-brain/ selectively")
    p_search.add_argument("query", help="Search keywords")
    p_search.add_argument("--include-archive", action="store_true", help="Also search raw archive/sessions/")
    p_search.add_argument("--limit", type=int, default=DEFAULT_SEARCH_LIMIT, help="Max files to return")
    p_search.set_defaults(func=cmd_search)

    p_index = sub.add_parser("index", parents=[common], help="Regenerate .project-brain/INDEX.md")
    p_index.set_defaults(func=cmd_index)

    p_archive = sub.add_parser("archive", parents=[common], help="Archive older sessions into a milestone digest")
    p_archive.add_argument("--keep", type=int, default=None, help=f"Recent sessions to keep active (default: {DEFAULT_KEEP_SESSIONS})")
    p_archive.add_argument("--dry-run", action="store_true", help="Preview without moving files")
    p_archive.set_defaults(func=cmd_archive)

    p_val = sub.add_parser("validate", parents=[common], help="Validate STATE.json, unique IDs, and memory hygiene")
    p_val.set_defaults(func=cmd_validate)

    p_sync = sub.add_parser("sync", parents=[common], help="Regenerate INDEX.md and validate memory")
    p_sync.set_defaults(func=cmd_sync)

    args = parser.parse_args()
    if not hasattr(args, "root"):
        args.root = None
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())

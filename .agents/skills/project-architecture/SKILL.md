---
name: project-architecture
description: >
  Maintains .project-brain/architecture.md as a living architectural map with Mermaid diagrams
  and append-only Change History. Trigger when system structure changes (component/service/layer
  added or removed), tech stack changes, major refactors happen, or data flows / external
  dependencies change. Do NOT trigger for routine bug fixes or minor in-file refactors.
---

# Project Architecture

Maintains `.project-brain/architecture.md` so any AI agent or engineer can understand the whole system topology in a single read. Uses Mermaid for diagrams (clean diffs, renders natively).

Rules: 🔴 HARD GATE | 🟡 GUIDANCE.

---

## When to Update

- **Update:** component/service/layer added or removed, stack or DB change, primary data flow change, new cross-cutting pattern, external dependency added/removed, major refactor.
- **Skip:** routine bug fixes, single helper functions, minor in-file refactors.

---

## Update Protocol

1. Read current `.project-brain/architecture.md`.
2. Update only the affected sections and Mermaid diagrams.
3. 🔴 **Append** a new row to **Change History** — never delete or rewrite historical rows.
4. For major topology shifts, keep a brief before/after note (or old Mermaid snapshot) in Change History so architectural evolution stays visible.
5. Tag every cross-cutting pattern with provenance (`[user]`, `[inferred]`, `[assumed]`, `[external]`).
6. Update `_Last updated: YYYY-MM-DD (session NNN)_` and note the update in the session worklog.

---

## `architecture.md` Template

```markdown
---
id: architecture
updated: YYYY-MM-DD
tags: [architecture, topology, stack]
---

# Architecture — [PROJECT NAME]
_Last updated: YYYY-MM-DD (session NNN)_

## What this system does
[2 sentences max: problem solved + high-level mechanism]

## System Diagram
```mermaid
graph TD
    Client[Client] --> API[API Layer]
    API --> Service[Domain Service]
    Service --> DB[(Database)]
```

## Components

### [ComponentName]
- **Responsibility:** [single clear purpose]
- **Location:** `src/path/`
- **Key files:** `file1`, `file2`
- **Depends on / Used by:** [upstream / downstream]
- **Non-obvious ⚠️:** [critical gotchas that will confuse a cold reader]

## Primary Data Flow
```mermaid
sequenceDiagram
    Client->>API: Request
    API->>Service: Validate & execute
    Service->>DB: Persist
    DB-->>Client: Response
```

## Cross-Cutting Patterns (Apply Everywhere)
- [pattern]: [rule] `[user|inferred|assumed|external]`

## Tech Stack
| Layer | Tech | Version | Why (if non-default) |
|---|---|---|---|

## External Services & Limits
| Service | Purpose | Auth | Rate Limits / Gotchas |
|---|---|---|---|

## What NOT To Do (Learned the Hard Way)
- [anti-pattern]: [why it fails here] → `session_NNN` / `ADR NNN`

## Known Technical Debt
- [debt]: [why it exists, trigger to pay it down]

---

## Change History (Append-Only)
| Date | Session | What Changed | Why |
|---|---|---|---|
| YYYY-MM-DD | 001 | Initial architecture | Kickoff |
```

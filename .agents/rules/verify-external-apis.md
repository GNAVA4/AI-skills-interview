---
trigger: model_decision
description: Apply before writing code against external SDKs, libraries, frameworks, CLI tools, or cloud/AI APIs.
---

# Verify External APIs & Library Versions Before Coding

Never rely blindly on memorized signatures or CLI flags for fast-moving libraries, frameworks, or AI/cloud SDKs.

1. **Check the actual installed version first:** inspect `pyproject.toml`, `requirements.txt`, `package.json`, lockfiles, or run a fast local check (`pip show <pkg>`, `python -c "import pkg; print(pkg.__version__)"`, `npm ls <pkg>`).
2. **Verify signatures and flags from ground truth:** inspect installed docstrings/types, run `<cli> --help`, or consult official current documentation before writing integration code.
3. **Never guess deprecated vs. current parameters:** if a method, option, or config schema might have changed across major/minor versions, verify it in 10 seconds upfront rather than debugging hallucinated flags later.
4. **Record real SDK gotchas:** if an installed library behaves unexpectedly or diverges from common docs, file a concise `insight` via `brain_tool.py new insight`.

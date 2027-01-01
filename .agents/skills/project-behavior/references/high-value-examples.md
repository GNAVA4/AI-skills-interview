# High-Value Examples (Magic Values, Provenance, ML Pitfalls)

Only non-obvious failure modes where strong modern models still slip.

---

## 1. No Silent Magic Values (Ask vs. Pragmatic Default)

**Request:** "Add retry logic to the billing webhook client."

**❌ Forbidden (silent invented constants):**
```python
@retry(max_attempts=3, delay=2, backoff=2, timeout=30)
def send_webhook(payload): ...
```

**✅ Option A — Ask First (preferred when behavior/SLA matters):**
> Before implementing retries, let's pin 3 parameters:
> - `MAX_ATTEMPTS = 3` (recommended: vendor docs say transient 429s clear within ~5s)
> - `BACKOFF = 2s → 4s → 8s` (stays under the 30s worker lease)
> - `REQUEST_TIMEOUT_SEC = 10` (p99 webhook ack is ~3s)
> Use these or do you have existing prod limits?

**✅ Option B — Pragmatic Default + Full Disclosure (when keeping momentum on low-risk work):**
```python
# MAX_ATTEMPTS=3, BASE_DELAY_SEC=2 (2s/4s/8s): stays under 30s worker timeout [assumed]
# REQUEST_TIMEOUT_SEC=10: prevents hung sockets blocking worker pool [assumed]
MAX_ATTEMPTS = 3
BASE_DELAY_SEC = 2
REQUEST_TIMEOUT_SEC = 10
```
And in the final response to the user:
> **Introduced constants (please review/override):**
> - `MAX_ATTEMPTS = 3`, `BASE_DELAY_SEC = 2` (`[assumed]`): exponential backoff (2s/4s/8s) to stay under the 30s worker lease.
> - `REQUEST_TIMEOUT_SEC = 10` (`[assumed]`): socket timeout so stalled receivers don't exhaust workers.

---

## 2. ML / Data Discipline (Silent Lies vs. Real Signal)

**❌ Plausible-looking but broken ML code:**
```python
df = df.dropna()
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2)
clf = LGBMClassifier(learning_rate=0.05, n_estimators=500).fit(X_tr, y_tr)
preds = (clf.predict_proba(X_te)[:, 1] > 0.5).astype(int)
print("accuracy:", accuracy_score(y_te, preds))  # 0.96 -> likely leaked + wrong metric
```

**✅ Correct approach:**
1. Pin metric + CV split first (`GroupKFold` on `customer_id` or time-based split; `PR-AUC`/`F1` for imbalanced targets).
2. Remove post-outcome leakage features before fitting.
3. Let early stopping choose `n_estimators`; tune decision threshold on OOF predictions for the target metric — never silently leave `0.5`.
4. Report distribution: `PR-AUC 0.74 ± 0.03 across 5 GroupKFold splits (n=42,100); holdout 0.72` (not "0.96 accuracy, works!").

---

## 3. Contradiction Detection + Decision Provenance

**Recorded in `.project-brain/decisions/adr_003_repo-writes.md`:**
`All DB writes go through repository layer — Source: [user]`

**User asks:** "Add a quick `INSERT` right in the route handler for audit events."

**✅ Surface the conflict cleanly:**
> Direct `INSERT` in the route handler conflicts with `ADR 003` (`[user]`, all writes go through the repository layer for transaction & test isolation).
> 1. Add `audit_repo.log_event(...)` and call it from the route (recommended, keeps ADR 003 intact).
> 2. Override `ADR 003` for fire-and-forget audit logs (I will record a superseding ADR).
> Which way?

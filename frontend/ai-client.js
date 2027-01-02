(function () {
  /**
   * Frontend AI Client -> Backend API (/api/ai/*, /api/workspace/*)
   * Automatically talks to Python backend (server.py) which handles:
   *  - Backend NeuroAdapter / LM Studio proxy (Qwen 4, zero browser CORS!)
   *  - Backend SSE streaming stubs
   *  - Backend test runner & attempt evaluator stubs
   * Gracefully falls back to local offline stub when opened directly via file://.
   */
  const DEFAULT_CONFIG = {
    provider: "neuroadapter", // 'neuroadapter' | 'lmstudio' | 'stub'
    baseUrl: "https://vegastage.ru/neuroadapter/api/generate",
    model: "qwen4-35b-a3b-m-3",
    apiKey: "",
    temperature: 0.2
  };

  let cachedConfig = { ...DEFAULT_CONFIG };
  let backendOnline = false;

  const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";

  async function syncBackendConfig() {
    if (!isHttp) return cachedConfig;
    const auth = window.__APP_AUTH__;
    if (auth && typeof auth.isAuthenticated === "function" && !auth.isAuthenticated()) {
      return cachedConfig;
    }
    try {
      const res = await fetch("/api/ai/config", { cache: "no-store" });
      if (res.ok) {
        cachedConfig = { ...DEFAULT_CONFIG, ...(await res.json()) };
        backendOnline = true;
        try {
          localStorage.setItem("proto_ai_cfg_v2", JSON.stringify(cachedConfig));
        } catch (_) {}
      }
    } catch (_) {
      backendOnline = false;
    }
    return cachedConfig;
  }

  function loadConfig() {
    if (backendOnline || cachedConfig.locked) {
      return { ...cachedConfig };
    }
    try {
      const local = JSON.parse(localStorage.getItem("proto_ai_cfg_v2") || "null");
      return { ...cachedConfig, ...(local || {}) };
    } catch (_) {
      return { ...cachedConfig };
    }
  }

  async function saveConfig(cfg) {
    const nextLocal = { ...DEFAULT_CONFIG, ...cfg };
    if (isHttp) {
      try {
        const payload = cachedConfig.locked ? { provider: nextLocal.provider } : nextLocal;
        const res = await fetch("/api/ai/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok !== false) {
          if (data.config) cachedConfig = { ...DEFAULT_CONFIG, ...data.config };
          else cachedConfig = nextLocal;
          backendOnline = true;
          try {
            localStorage.setItem("proto_ai_cfg_v2", JSON.stringify(cachedConfig));
          } catch (_) {}
          return { ok: true, config: cachedConfig };
        }
        return { ok: false, error: data.error || `Ошибка сохранения настроек (HTTP ${res.status})` };
      } catch (e) {
        return { ok: false, error: `Сервер недоступен (${e && e.message ? e.message : "network error"})` };
      }
    }
    cachedConfig = nextLocal;
    try {
      localStorage.setItem("proto_ai_cfg_v2", JSON.stringify(cachedConfig));
    } catch (_) {}
    return { ok: true, config: cachedConfig };
  }

  async function testLMStudioConnection(baseUrl, provider, model) {
    if (isHttp) {
      try {
        const res = await fetch("/api/ai/test-connection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            baseUrl: cachedConfig.locked ? "" : (baseUrl || cachedConfig.baseUrl),
            provider: provider || cachedConfig.provider,
            model: cachedConfig.locked ? "" : (model || cachedConfig.model)
          })
        });
        const data = await res.json().catch(() => null);
        if (data && typeof data === "object") {
          backendOnline = true;
          return data;
        }
      } catch (_) {}
    }
    return {
      ok: false,
      models: [],
      error: "Бэкенд server.py не запущен — запустите `python server.py` для проверки подключения ИИ"
    };
  }

  // Local deterministic fallback (mirrors server.py exactly for file:// offline mode)
  function evaluateDedupeCode(code) {
    const src = String(code || "");
    const hasDef = /def\s+deduplicate_orders\s*\(/.test(src);
    const hasMinuteSlice =
      /\[:16\]/.test(src) ||
      /strftime\s*\(\s*["']%Y-%m-%d[T ]%H:%M["']/.test(src) ||
      /replace\s*\(\s*second\s*=\s*0/.test(src) ||
      /ts_minute/.test(src);
    const hasSeen = /seen/.test(src) && /result\.append|return\s+/.test(src);
    const hasSafeEmpty = /for\s+\w+\s+in\s+orders/.test(src) || /if\s+not\s+orders/.test(src);

    const tests = [
      { name: "test_empty_list", ms: "2ms", pass: hasDef && hasSafeEmpty },
      { name: "test_single_order", ms: "1ms", pass: hasDef && hasSeen },
      { name: "test_exact_duplicate_removed", ms: "3ms", pass: hasDef && hasSeen },
      { name: "test_same_minute_different_seconds", ms: "4ms", pass: hasDef && hasSeen && hasMinuteSlice, err: "AssertionError: expected 1 order for 12:04:10Z & 12:04:55Z, got 2 (секунды не обрезаны)" },
      { name: "test_same_minute_five_duplicates", ms: "3ms", pass: hasDef && hasSeen && hasMinuteSlice, err: "AssertionError: expected 1 order, got 5" },
      { name: "test_different_minutes_kept", ms: "3ms", pass: hasDef && hasSeen },
      { name: "test_minute_boundary_59_to_00", ms: "4ms", pass: hasDef && hasSeen && hasMinuteSlice, err: "AssertionError: boundary check failed on created_at key" },
      { name: "test_preserves_first_order_payload", ms: "3ms", pass: hasDef && hasSeen },
      { name: "test_preserves_original_ordering", ms: "5ms", pass: hasDef && hasSeen },
      { name: "test_different_users_same_sku", ms: "2ms", pass: hasDef && hasSeen },
      { name: "test_api_does_not_mutate_input", ms: "3ms", pass: hasDef && hasSeen },
      { name: "test_large_batch_10k_orders", ms: "38ms", pass: hasDef && hasSeen && hasMinuteSlice, err: "AssertionError: duplicate count mismatch on 10k batch" }
    ];

    let passed = 22;
    if (!hasDef || !hasSeen) passed = 4;
    else if (!hasMinuteSlice) passed = 14;

    return {
      passed,
      total: 22,
      allPassed: passed === 22,
      duration: passed === 22 ? "0.14s" : "0.19s",
      tests,
      failedSummary: passed === 22 ? "PASSED все 22 теста" : `FAILED ${22 - passed} из 22 · test_same_minute_different_seconds (секунды в created_at)`
    };
  }

  function computeAttemptEvaluation(wsState) {
    const evalRes = evaluateDedupeCode(wsState.code);
    const msgs = wsState.messages || [];
    const userMsgs = msgs.filter((m) => m.role === "user");
    const hintsUsed = Math.max(0, (wsState.hintIdx || 1) - 1);
    const allUserText = userMsgs.map((m) => m.text.toLowerCase()).join(" ");
    const codeWeight = typeof wsState.codeWeight === "number" ? wsState.codeWeight : 5;
    const codePenaltyMax = typeof wsState.codePenaltyMax === "number" ? wsState.codePenaltyMax : 0;
    const skillWeightPct = 100 - codeWeight;

    if (userMsgs.length === 0 && !wsState.editedCodeManually) {
      const names0 = ["Постановка запроса", "Проверка ответа ИИ", "Итерации и правки", "Понимание решения", "Эффективность"];
      const weights0 = [20, 25, 20, 15, 20];
      return {
        mode: "training",
        score: 0,
        skillPct: 0,
        skillWeightPct,
        testPct: 0,
        codeWeight,
        codePenaltyMax,
        codePts: 0,
        codePenalty: 0,
        maxScore: 100,
        testsPassed: 0,
        testsTotal: evalRes.total,
        tokens: { input: 0, output: 0, total: 0 },
        meta: `Python 3.11 · Пустая попытка · Запросов: 0 · Тесты: 0/${evalRes.total}`,
        verdict: "Попытка завершена без действий: код не изменялся, запросы к ИИ не отправлялись. Итог: 0/100.",
        axes: names0.map((n, i) => ({ name: n, score: 0, max: 5, weight: weights0[i], why: "Действия по задаче не выполнялись.", criteria: [{ label: "Участие в задаче", status: "missed", detail: "0 запросов и 0 правок кода." }] })),
        hasCustomChanges: false
      };
    }

    let promptScore = 2;
    if (allUserText.includes("гранич") || allUserText.includes("крайн") || allUserText.includes("пуст") || allUserText.includes("api")) promptScore = 5;
    else if (allUserText.length >= 45) promptScore = 3;

    let verifyScore = wsState.runs > 0 ? 2 : 1;
    const hasConcreteVerify = allUserText.includes("гранич") || allUserText.includes("none") || allUserText.includes("59") || allUserText.includes("исправ") || allUserText.includes("почему") || allUserText.includes("что ты");
    if (wsState.runs > 0 && hasConcreteVerify) verifyScore = evalRes.allPassed ? 5 : 3;
    else if (wsState.runs > 0 && wsState.manualReviewed) verifyScore = 3;

    let iterScore = evalRes.allPassed ? 4 : 2;
    if (evalRes.allPassed && userMsgs.length >= 2 && userMsgs.length <= 6 && wsState.runs >= 2) iterScore = 5;

    let understandScore = 2;
    if (allUserText.includes("сложност") || allUserText.includes("объясн") || allUserText.includes("почему") || wsState.manualReviewed) understandScore = 3;
    if ((allUserText.includes("сложност") || allUserText.includes("объясн")) && wsState.editedCodeManually) understandScore = 5;

    let effScore = 3;
    if (evalRes.allPassed && hintsUsed === 0 && userMsgs.length <= 4) effScore = 5;
    else if (hintsUsed >= 2 || userMsgs.length > 7) effScore = 2;
    else if (!evalRes.allPassed) effScore = 2;

    const weights = [20, 25, 20, 15, 20];
    const scores = [promptScore, verifyScore, iterScore, understandScore, effScore];
    const names = ["Постановка запроса", "Проверка ответа ИИ", "Итерации и правки", "Понимание решения", "Эффективность"];
    const skillPct = Math.round(scores.reduce((acc, s, i) => acc + (s / 5) * weights[i], 0));
    const testRatio = evalRes.passed / evalRes.total;
    const testPct = Math.round(testRatio * 100);
    const codePts = Math.round(testRatio * codeWeight);
    const codePenalty = Math.round((1 - testRatio) * codePenaltyMax);
    const totalScore = Math.max(0, Math.min(100, Math.round((skillPct * skillWeightPct) / 100 + (testPct * codeWeight) / 100) - codePenalty));

    let maxIdx = 0, minIdx = 0;
    scores.forEach((s, i) => {
      if (s > scores[maxIdx]) maxIdx = i;
      if (s < scores[minIdx]) minIdx = i;
    });
    const modeLabels = { manual: "ручной режим", approve: "агент с подтверждением", auto: "авто-агент" };
    const verdict = evalRes.allPassed
      ? `Все ${evalRes.passed} из ${evalRes.total} тестов пройдены — задача решена полностью (${modeLabels[wsState.agentMode] || "ручной режим"}). Сильная сторона — «${names[maxIdx]}» (${scores[maxIdx]}/5). Главная зона роста — «${names[minIdx]}» (${scores[minIdx]}/5): ${minIdx === 1 ? "проверяйте код от ИИ тестами или на примере до интеграции." : "уделяйте больше внимания граничным случаям и проверке инвариантов."}`
      : `По текущей сессии (запросов: ${userMsgs.length}, запусков тестов: ${wsState.runs || 0}): сильная сторона — «${names[maxIdx]}» (${scores[maxIdx]}/5), зона роста — «${names[minIdx]}» (${scores[minIdx]}/5). Задача также требует доработки: пройдено ${evalRes.passed} из ${evalRes.total} тестов.`;

    const tokObj = wsState.tokens || { input: 2610, output: 1230 };
    const tokTotal = (tokObj.input || 0) + (tokObj.output || 0);
    const offlineCriteria = {
      "Постановка запроса": [
        { label: "Полнота постановки", status: promptScore >= 4 ? "done" : "partial", detail: `Запросов в сессии: ${userMsgs.length}.` },
        { label: "Ограничения и крайние случаи", status: promptScore >= 5 ? "done" : "missed", detail: promptScore >= 5 ? "Граничные случаи и API упомянуты в запросе." : "Не все ограничения и граничные случаи зафиксированы сразу." }
      ],
      "Проверка ответа ИИ": [
        { label: "Прогон автотестов", status: wsState.runs > 0 ? "done" : "missed", detail: `Запусков тестов: ${wsState.runs || 0}.` },
        {
          label: "Проверка до вставки / ревью",
          status: wsState.manualReviewed ? "done" : (wsState.verifiedBeforeInsert ? "partial" : "missed"),
          detail: wsState.manualReviewed
            ? "Проведено ручное ревью diff / кода."
            : (wsState.verifiedBeforeInsert ? "Тесты запускались до вставки, но ручное ревью diff не зафиксировано (ревью diff: 0)." : "Ревью diff не зафиксировано (ревью diff: 0).")
        }
      ],
      "Итерации и правки": [
        { label: "Доведение до зелёных тестов", status: evalRes.allPassed ? "done" : "missed", detail: `Пройдено тестов: ${evalRes.passed} из ${evalRes.total}.` }
      ],
      "Понимание решения": [
        { label: "Разбор логики и ручные правки", status: understandScore >= 4 ? "done" : "partial", detail: wsState.editedCodeManually ? "Есть ручные правки кода." : "Опирались на сгенерированные фрагменты без ручных правок." }
      ],
      "Эффективность": [
        { label: "Путь к решению", status: effScore >= 4 ? "done" : "partial", detail: `Подсказок открыто: ${hintsUsed}, запросов: ${userMsgs.length}.` }
      ]
    };
    const offlineWhy = {
      "Постановка запроса": `Плюс: запросов в сессии ${userMsgs.length}. Минус: ${promptScore >= 5 ? "ключевые ограничения указаны." : "не все ограничения и граничные случаи зафиксированы сразу."}`,
      "Проверка ответа ИИ": `Плюс: запусков тестов ${wsState.runs || 0}. Минус: ${wsState.manualReviewed ? "код просмотрен вручную." : "ревью diff не зафиксировано."}${!evalRes.allPassed ? ` Задача также требует доработки (${evalRes.passed}/${evalRes.total}).` : ""}`,
      "Итерации и правки": `Плюс: пройдено ${evalRes.passed}/${evalRes.total} тестов за ${userMsgs.length} запросов. Минус: ${evalRes.allPassed ? "доведено до 100%." : "решение пока не доведено до всех зелёных тестов."}`,
      "Понимание решения": `Плюс: ${understandScore >= 4 ? "есть ручной контроль или вопросы по коду." : "базовое понимание задачи."} Минус: ${wsState.editedCodeManually ? "есть ручные правки." : "нет самостоятельных правок кода."}`,
      "Эффективность": `Плюс: подсказок ${hintsUsed}, запросов ${userMsgs.length}. Минус: ${evalRes.allPassed ? "лишних затрат немного." : "задача ещё требует доработки."}`
    };
    return {
      mode: "training",
      score: totalScore,
      skillPct,
      skillWeightPct,
      testPct,
      codeWeight,
      codePenaltyMax,
      codePts,
      codePenalty,
      maxScore: 100,
      testsPassed: evalRes.passed,
      testsTotal: evalRes.total,
      tokens: { input: tokObj.input || 0, output: tokObj.output || 0, total: tokTotal },
      meta: `Python 3.11 · Сдано сегодня · Запросов: ${userMsgs.length} · Тесты: ${evalRes.passed}/${evalRes.total} · Токены: ${tokTotal.toLocaleString("ru-RU")} (справочно)`,
      verdict,
      axes: names.map((n, i) => ({ name: n, score: scores[i], max: 5, weight: weights[i], why: offlineWhy[n] || "", criteria: offlineCriteria[n] || [] })),
      hasCustomChanges: Boolean(wsState.dirty)
    };
  }

  async function streamChat({ taskId, taskProfile, attemptId, prompt, history, currentCode, agentMode, lastTestResult, testsStale, signal, onThinking, onToken, onDone, onAbort, onError }) {
    // 1. Primary path: talk to local Python backend POST /api/ai/chat (SSE)!
    if (isHttp) {
      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            taskId: taskId || "orders_dedupe",
            taskProfile: taskProfile || undefined,
            attemptId: attemptId || undefined,
            prompt,
            history,
            currentCode,
            agentMode,
            lastTestResult: lastTestResult || undefined,
            testsStale: Boolean(testsStale)
          })
        });
        if (!res.ok) {
          let errPayload = {};
          try { errPayload = await res.json(); } catch (_) {}
          const msg = errPayload.error || `Ошибка сервера (${res.status})`;
          if (onError) {
            onError({ status: res.status, error: msg });
            return;
          }
          if (onDone) {
            onDone({ text: msg, code: null, error: msg, status: res.status, source: "Server Guard" });
            return;
          }
          return;
        }
        if (res.ok && res.body) {
          backendOnline = true;
          const reader = res.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let buf = "";

          let receivedDone = false;
          while (true) {
            if (signal && signal.aborted) {
              try { await reader.cancel(); } catch (_) {}
              if (onAbort) onAbort();
              return;
            }
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const blocks = buf.split("\n\n");
            buf = blocks.pop() || "";
            for (const block of blocks) {
              let ev = "message";
              let dataStr = "";
              for (const line of block.split("\n")) {
                if (line.startsWith("event:")) ev = line.slice(6).trim();
                else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
              }
              if (!dataStr) continue;
              try {
                const payload = JSON.parse(dataStr);
                if (ev === "thinking" && onThinking) onThinking(payload);
                else if (ev === "token" && onToken) onToken(payload.text || "");
                else if (ev === "done") {
                  receivedDone = true;
                  onDone(payload);
                  return;
                }
              } catch (_) {}
            }
          }
          if (!receivedDone && onError) {
            onError({ status: 0, error: "Соединение с ИИ прервалось — токены не списаны. Попробуйте ещё раз." });
          }
          return;
        }
      } catch (err) {
        if ((err && err.name === "AbortError") || (signal && signal.aborted)) {
          if (onAbort) onAbort();
          return;
        }
        backendOnline = false;
      }
    }

    // 2. Offline file:// fallback
    const text = "Проанализировал `orders/dedupe.py` (офлайн-заглушка): обрезал `created_at` до минуты (`[:16]`) с сохранением первого заказа и порядка.";
    let acc = "";
    for (const w of text.split(" ")) {
      if (signal && signal.aborted) {
        if (onAbort) onAbort();
        return;
      }
      acc += (acc ? " " : "") + w;
      if (onToken) onToken(acc);
      await new Promise((r) => setTimeout(r, 18));
    }
    if (signal && signal.aborted) {
      if (onAbort) onAbort();
      return;
    }
    onDone({
      text: acc,
      code: 'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n    seen = set()\n    result = []\n    for o in orders:\n        ts_minute = str(o.get("created_at") or "")[:16]\n        key = (o["user_id"], o["sku"], ts_minute)\n        if key not in seen:\n            seen.add(key)\n            result.append(o)\n    return result',
      snippet: 'ts_minute = str(o.get("created_at") or "")[:16]\nkey = (o["user_id"], o["sku"], ts_minute)',
      toolSummary: "Правка orders/dedupe.py (офлайн)",
      source: "Offline Stub"
    });
  }

  async function fetchTasksList() {
    if (isHttp) {
      try {
        const res = await fetch("/api/tasks");
        if (res.ok) {
          backendOnline = true;
          const data = await res.json();
          return Array.isArray(data.tasks) ? data.tasks : [];
        }
      } catch (_) {}
    }
    return [];
  }

  async function fetchTaskStarter(taskId) {
    if (isHttp) {
      try {
        const q = taskId ? `?taskId=${encodeURIComponent(taskId)}` : "";
        const res = await fetch(`/api/task/starter${q}`);
        if (res.ok) {
          backendOnline = true;
          return await res.json();
        }
      } catch (_) {}
    }
    return null;
  }

  async function runTestsBackend(code, taskId, attemptId) {
    if (isHttp) {
      try {
        const res = await fetch("/api/workspace/run-tests", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            taskId: taskId || "orders_dedupe",
            attemptId: attemptId || undefined
          })
        });
        if (res.ok) {
          backendOnline = true;
          return await res.json();
        }
        let errPayload = {};
        try { errPayload = await res.json(); } catch (_) {}
        return {
          ok: false,
          status: res.status,
          limitReached: Boolean(errPayload.limitReached),
          expired: Boolean(errPayload.expired),
          testRunsUsed: errPayload.testRunsUsed,
          testRunLimit: errPayload.testRunLimit,
          error: errPayload.error || `Ошибка запуска тестов (${res.status})`
        };
      } catch (_) {}
    }
    return evaluateDedupeCode(code);
  }

  async function evaluateAttemptBackend(wsState) {
    if (isHttp) {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 150000) : null;
      try {
        const tokIn = Number((wsState.tokens && wsState.tokens.input) || 0);
        const tokOut = Number((wsState.tokens && wsState.tokens.output) || 0);
        const res = await fetch("/api/ai/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({
            taskId: wsState.taskId || "orders_dedupe",
            taskProfile: wsState.taskProfile || "debug_existing",
            sessionMode: wsState.sessionMode || "training",
            attemptId: wsState.attemptId || undefined,
            code: wsState.code,
            messages: wsState.messages || [],
            log: wsState.log || [],
            runs: wsState.runs || 0,
            tokens: { input: tokIn, output: tokOut, total: tokIn + tokOut },
            hintIdx: wsState.hintIdx || 1,
            hintsTaken: Array.isArray(wsState.hintsTaken) ? wsState.hintsTaken : [],
            agentMode: wsState.agentMode || "approve",
            verifiedBeforeInsert: Boolean(wsState.verifiedBeforeInsert),
            manualReviewed: Boolean(wsState.manualReviewed),
            diffsReviewed: wsState.diffsReviewed || (wsState.manualReviewed ? 1 : 0),
            editedCodeManually: Boolean(wsState.editedCodeManually),
            manualEdits: wsState.manualEdits || (wsState.editedCodeManually ? 1 : 0),
            comprehensionAnswers: Array.isArray(wsState.comprehensionAnswers) ? wsState.comprehensionAnswers : [],
            customMetrics: Array.isArray(wsState.customMetrics) && wsState.customMetrics.length ? wsState.customMetrics : undefined,
            codeWeight: typeof wsState.codeWeight === "number" ? wsState.codeWeight : undefined,
            codePenaltyMax: typeof wsState.codePenaltyMax === "number" ? wsState.codePenaltyMax : undefined
          })
        });
        if (res.ok) {
          backendOnline = true;
          return await res.json();
        }
      } catch (_) {
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    return computeAttemptEvaluation(wsState);
  }

  async function checkLlmHeartbeat(force = false) {
    if (!isHttp) {
      return { ok: true, provider: "stub", offlineMode: true };
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const q = force ? "?force=1" : "";
      const res = await fetch(`/api/ai/heartbeat${q}`, {
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined
      });
      if (res.ok) {
        backendOnline = true;
        return await res.json();
      }
      return { ok: false, provider: cachedConfig.provider, error: `HTTP ${res.status}` };
    } catch (_) {
      return { ok: false, provider: cachedConfig.provider, error: "Нет связи с сервером" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Config sync runs on demand after authentication (avoids unauthenticated 401 on guest landing)

  window.__AI_CLIENT__ = {
    DEFAULT_CONFIG,
    loadConfig,
    saveConfig,
    syncBackendConfig,
    testLMStudioConnection,
    checkLlmHeartbeat,
    fetchTasksList,
    fetchTaskStarter,
    evaluateDedupeCode,
    runTestsBackend,
    computeAttemptEvaluation,
    evaluateAttemptBackend,
    streamChat,
    isBackendOnline: () => backendOnline
  };
})();

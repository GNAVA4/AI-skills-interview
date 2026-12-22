/* ==========================================================================
   native-engines.js — Package 4: Native Shells for Complex Engine-Backed Screens
   5.3 Rubric Builder, 4.5 Comparison, 2.4 & 4.3 Reports, 2.3 / 2.5 / 3.5 IDE
   Mounts existing enhancements.js engines directly — zero Figma .fn/.ft DOM!
   ========================================================================== */

(function () {
  function enh() { return window.__PROTO_ENHANCE__ || {}; }
  function dash() { return window.__NATIVE_DASHBOARD__ || {}; }
  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  const HISTORY_ICON = `<svg class="ui-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 1 0 1.4-3.65L2.5 5.8"/><path d="M2.5 2.75v3.05h3.05"/><path d="M8 5v3.25l2.25 1.3"/></svg>`;

  function fmtHistoryDateTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    const datePart = d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
    const timePart = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    return `${datePart}, ${timePart}`;
  }

  function scoreBandClass(score) {
    const n = Number(score);
    if (!Number.isFinite(n)) return "mid";
    if (n >= 75) return "hi";
    if (n >= 50) return "mid";
    return "lo";
  }

  // =========================================================================
  // LeetCode-style Task Attempt History Modal (shared by 2.2, 2.3/2.5, 2.4, 2.6)
  // =========================================================================
  function openTaskHistoryModal(opts = {}) {
    const {
      taskId,
      taskTitle,
      currentAttemptId = null,
      initialHistory = null,
      inWorkspace = false,
      onLoadCodeToWorkspace = null,
      onOpenAttemptReport = null
    } = opts;

    const authApi = window.__APP_AUTH__;
    const enhApi = enh();
    if (!enhApi || !enhApi.openRichModal) return;

    const tid = String(taskId || (enhApi.getActiveTaskId && enhApi.getActiveTaskId()) || "orders_dedupe");
    let resolvedTitle = taskTitle || tid;
    let history = Array.isArray(initialHistory)
      ? initialHistory.map((h) => ({ ...h, isCurrent: Boolean(currentAttemptId && h.id === currentAttemptId) }))
      : null;
    if (!history && authApi && authApi.getCachedTaskHistory) {
      const cached = authApi.getCachedTaskHistory(tid);
      if (cached && Array.isArray(cached.history)) {
        history = cached.history.map((h) => ({ ...h, isCurrent: Boolean(currentAttemptId && h.id === currentAttemptId) }));
        if (cached.taskTitle && (!taskTitle || taskTitle === tid)) resolvedTitle = cached.taskTitle;
      }
    }

    let loadingList = !history;
    let selectedId = (currentAttemptId && history && history.some((h) => h.id === currentAttemptId))
      ? currentAttemptId
      : (history && history[0] ? history[0].id : null);
    let activeTab = "code"; // "code" | "metrics"
    let detailCacheLocal = new Map();
    let detailLoadingId = null;
    let modalToken = Date.now() + Math.random();

    enhApi.openRichModal(`
      <div class="rm-card th-modal" data-th-token="${modalToken}" onclick="event.stopPropagation()">
        <div class="rm-head" style="padding:16px 20px 14px;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="color:var(--t-data-accent);display:inline-flex;">${HISTORY_ICON}</span>
              <h3 class="rm-title" style="margin:0;">История решений</h3>
            </div>
            <div id="th-subtitle" style="font-size:13px;color:var(--t-text-muted);margin-top:3px;">${esc(resolvedTitle)}</div>
            <div id="th-head-stats" class="th-head-stats"></div>
          </div>
          <button type="button" class="rm-close" data-rm-close aria-label="Закрыть">✕</button>
        </div>
        <div id="th-body" class="th-body"></div>
      </div>
    `);

    function getModalEl() {
      const el = document.querySelector(`[data-th-token="${modalToken}"]`);
      return el && document.contains(el) ? el : null;
    }

    function renderHeadStats(modalEl) {
      const statsEl = modalEl.querySelector("#th-head-stats");
      const subEl = modalEl.querySelector("#th-subtitle");
      if (subEl) subEl.textContent = resolvedTitle;
      if (!statsEl) return;
      if (!history || !history.length) {
        statsEl.innerHTML = "";
        return;
      }
      const scores = history.map((h) => Number(h.score)).filter((n) => Number.isFinite(n));
      const best = scores.length ? Math.max(...scores) : null;
      const chron = [...history].reverse(); // oldest -> newest
      const delta = chron.length >= 2 && Number.isFinite(Number(chron[0].score)) && Number.isFinite(Number(chron[chron.length - 1].score))
        ? Number(chron[chron.length - 1].score) - Number(chron[0].score)
        : null;

      const sparkHtml = chron.length >= 2 ? `
        <div class="th-spark" title="Динамика баллов по попыткам (от #1 до #${chron.length})">
          ${chron.map((h) => {
            const sc = Math.max(8, Math.min(100, Number(h.score) || 0));
            const hPx = Math.max(4, Math.round((sc / 100) * 16));
            return `<button type="button" class="th-spark-bar ${h.id === selectedId ? "active" : ""}" data-th-pick="${esc(h.id)}" style="height:${hPx}px;" title="Попытка #${h.attemptNumber}: ${h.score ?? "—"}/100"></button>`;
          }).join("")}
        </div>
      ` : "";

      statsEl.innerHTML = `
        <span class="th-stat-chip">Попыток: <strong>${history.length}</strong></span>
        ${best !== null ? `<span class="th-stat-chip is-pos">Лучший: <strong>${best}/100</strong></span>` : ""}
        ${delta !== null ? `<span class="th-stat-chip ${delta > 0 ? "is-pos" : delta < 0 ? "is-neg" : ""}">Динамика: <strong>${delta > 0 ? "+" : ""}${delta}</strong></span>` : ""}
        ${sparkHtml}
      `;
      statsEl.querySelectorAll("[data-th-pick]").forEach((btn) => {
        btn.addEventListener("click", () => selectAttempt(btn.dataset.thPick));
      });
    }

    function renderModal() {
      const modalEl = getModalEl();
      if (!modalEl) return;
      renderHeadStats(modalEl);
      const bodyEl = modalEl.querySelector("#th-body");
      if (!bodyEl) return;

      if (loadingList) {
        bodyEl.innerHTML = `<div style="grid-column:1 / -1;padding:48px 20px;text-align:center;color:var(--t-text-muted);font-size:14px;">Загружаем историю ваших решений из базы…</div>`;
        return;
      }

      if (!history || !history.length) {
        bodyEl.innerHTML = `
          <div style="grid-column:1 / -1;padding:52px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
            <div style="width:44px;height:44px;border-radius:12px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);display:flex;align-items:center;justify-content:center;color:var(--t-text-muted);">${HISTORY_ICON}</div>
            <div style="font-size:15.5px;font-weight:600;color:var(--t-text-primary);">По этой задаче ещё нет завершённых решений</div>
            <div style="max-width:420px;font-size:13.5px;color:var(--t-text-muted);line-height:1.5;">
              Решите задачу в режиме тренировки и нажмите «Завершить» — здесь появится история всех ваших попыток с кодом, тестами и динамикой метрик, как на LeetCode.
            </div>
          </div>
        `;
        return;
      }

      const listHtml = history.map((h) => {
        const isSel = h.id === selectedId;
        const band = scoreBandClass(h.score);
        const testsTxt = h.testsTotal ? `Тесты ${h.testsPassed ?? 0}/${h.testsTotal}` : "Без автотестов";
        const tokTxt = h.tokensTotal ? ` · ${Number(h.tokensTotal).toLocaleString("ru-RU")} ток.` : "";
        const hintTxt = h.hintsCount ? ` · ${h.hintsCount} подск.` : "";
        return `
          <button type="button" class="th-item ${isSel ? "active" : ""}" data-th-item="${esc(h.id)}">
            <div class="th-item-top">
              <div>
                <span class="th-item-num">Попытка #${h.attemptNumber}</span>
                <span class="th-item-date"> · ${esc(fmtHistoryDateTime(h.submittedAt || h.createdAt))}</span>
              </div>
              <span class="th-score-badge ${band}">${h.score != null ? `${h.score}/100` : "—"}</span>
            </div>
            ${(h.isBest || h.isCurrent) ? `
              <div class="th-item-tags">
                ${h.isBest ? `<span class="th-mini-tag best">★ Лучший балл</span>` : ""}
                ${h.isCurrent ? `<span class="th-mini-tag">✓ Текущий отчёт</span>` : ""}
              </div>
            ` : ""}
            <div class="th-item-meta">${esc(testsTxt + tokTxt + hintTxt)}</div>
          </button>
        `;
      }).join("");

      const curSummary = history.find((h) => h.id === selectedId) || history[0];
      const detail = curSummary ? detailCacheLocal.get(curSummary.id) : null;
      const isDetailLoading = Boolean(curSummary && detailLoadingId === curSummary.id && !detail);

      let detailHtml = "";
      if (isDetailLoading) {
        detailHtml = `
          <div class="th-detail-scroll" style="justify-content:center;align-items:center;color:var(--t-text-muted);font-size:13.5px;">
            Загружаем код и метрики попытки #${curSummary.attemptNumber}…
          </div>
        `;
      } else if (curSummary) {
        const att = (detail && detail.attempt) || curSummary;
        const ev = (detail && detail.evaluation) || null;
        const blob = (detail && detail.blob) || null;
        const tMeta = (detail && detail.taskMeta) || {};
        const fname = tMeta.file || "solution.py";
        const starter = (blob && blob.starterCode) || "";
        const finalCode = (blob && (blob.finalCode || blob.currentCode)) || "";
        const axes = (ev && Array.isArray(ev.axes)) ? ev.axes : [];
        const msgsCount = detail && Array.isArray(detail.messages) ? detail.messages.filter((m) => m.role === "user").length : null;
        const verdictText = (ev && ev.verdict) || curSummary.verdictShort || "";

        let tabBodyHtml = "";
        if (activeTab === "code") {
          if (blob && window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
            tabBodyHtml = `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:13px;font-weight:600;color:var(--t-text-primary);">Файл: <code>${esc(fname)}</code></span>
                <button type="button" id="th-copy-code" class="ns-btn ns-btn-outline" style="height:30px;padding:0 10px;font-size:12px;">Копировать код</button>
              </div>
              <div id="th-code-viewer">${window.__CODE_VIEW__.renderDiffHtml(starter, finalCode, { title: fname, defaultMode: "code" })}</div>
            `;
          } else if (finalCode) {
            tabBodyHtml = `<pre style="margin:0;padding:12px;border-radius:10px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);overflow:auto;font-family:'IBM Plex Mono',monospace;font-size:12.5px;line-height:1.5;">${esc(finalCode)}</pre>`;
          } else {
            tabBodyHtml = `<div style="padding:24px;text-align:center;color:var(--t-text-muted);font-size:13px;">Код решения недоступен для этой попытки.</div>`;
          }
        } else {
          tabBodyHtml = axes.length ? `
            <div class="th-axis-list">
              ${axes.map((ax) => {
                const val = Number(ax.score || 0);
                const pct = Math.max(0, Math.min(100, (val / 5) * 100));
                const low = val < 3;
                return `
                  <div class="th-axis-row">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                      <strong style="font-size:13.5px;">${esc(ax.name)}</strong>
                      <span style="font-size:12.5px;font-variant-numeric:tabular-nums;color:var(--t-text-muted);">
                        <strong style="color:${low ? "var(--t-status-negative)" : "var(--t-text-primary)"};">${val}/5</strong>${ax.weight ? ` · вес ${ax.weight}%` : ""}
                      </span>
                    </div>
                    <div class="ns-skill-track" style="height:6px;margin-bottom:${ax.summary || ax.comment ? "6px" : "0"};">
                      <div class="ns-skill-fill ${low ? "low" : ""}" style="width:${pct}%;"></div>
                    </div>
                    ${(ax.summary || ax.comment) ? `<div style="font-size:12.5px;color:var(--t-text-muted);line-height:1.45;">${esc(ax.summary || ax.comment)}</div>` : ""}
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<div style="padding:24px;text-align:center;color:var(--t-text-muted);font-size:13px;">Детализация по навыкам не сохранена для этой попытки.</div>`;
        }

        const isViewingSameInReport = Boolean(currentAttemptId && curSummary.id === currentAttemptId);
        const footRightHtml = isViewingSameInReport
          ? `<span style="font-size:12.5px;color:var(--t-text-muted);">Вы сейчас просматриваете этот отчёт</span>`
          : `<button type="button" id="th-open-report" class="ns-btn ns-btn-primary" style="height:36px;padding:0 14px;font-size:13px;">${currentAttemptId ? "Переключиться на этот отчёт →" : "Открыть полный отчёт →"}</button>`;

        const loadToIdeBtnHtml = inWorkspace && finalCode && typeof onLoadCodeToWorkspace === "function"
          ? `<button type="button" id="th-load-ide" class="ns-btn ns-btn-outline" style="height:36px;padding:0 14px;font-size:13px;">Загрузить код в редактор</button>`
          : "";

        detailHtml = `
          <div class="th-detail-scroll">
            <div class="th-detail-hero">
              <div>
                <div style="display:flex;align-items:baseline;gap:8px;">
                  <span class="th-detail-score">${curSummary.score != null ? curSummary.score : "—"}</span>
                  <span style="font-size:13px;color:var(--t-text-muted);">/ 100 · Попытка #${curSummary.attemptNumber}</span>
                </div>
                <div style="font-size:12px;color:var(--t-text-faint);margin-top:3px;">${esc(fmtHistoryDateTime(curSummary.submittedAt || curSummary.createdAt))}</div>
              </div>
              <div class="th-detail-kpis">
                <span>Тесты: <strong>${curSummary.testsTotal ? `${curSummary.testsPassed ?? 0}/${curSummary.testsTotal}` : "—"}</strong></span>
                <span>Токены: <strong>${Number(curSummary.tokensTotal || 0).toLocaleString("ru-RU")}</strong></span>
                <span>Запусков: <strong>${att.testRunsUsed ?? curSummary.testRunsUsed ?? 0}</strong></span>
                ${msgsCount !== null ? `<span>Запросов к ИИ: <strong>${msgsCount}</strong></span>` : ""}
                ${(curSummary.hintsCount || 0) > 0 ? `<span>Подсказок: <strong>${curSummary.hintsCount}</strong></span>` : ""}
              </div>
              ${verdictText ? `<div style="width:100%;font-size:13px;color:var(--t-text-muted);line-height:1.45;padding-top:6px;border-top:1px solid var(--t-border-rule);">${esc(verdictText)}</div>` : ""}
            </div>

            <div class="th-detail-tabs" role="tablist">
              <button type="button" class="th-detail-tab ${activeTab === "code" ? "active" : ""}" data-th-tab="code">Код решения</button>
              <button type="button" class="th-detail-tab ${activeTab === "metrics" ? "active" : ""}" data-th-tab="metrics">Метрики (${axes.length})</button>
            </div>

            ${tabBodyHtml}
          </div>
          <div class="th-detail-foot">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">${loadToIdeBtnHtml}</div>
            <div>${footRightHtml}</div>
          </div>
        `;
      }

      bodyEl.innerHTML = `
        <div class="th-list-col">${listHtml}</div>
        <div class="th-detail-col">${detailHtml}</div>
      `;

      bodyEl.querySelectorAll("[data-th-item]").forEach((btn) => {
        btn.addEventListener("click", () => selectAttempt(btn.dataset.thItem));
      });
      bodyEl.querySelectorAll("[data-th-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.thTab;
          renderModal();
        });
      });

      const viewer = bodyEl.querySelector("#th-code-viewer");
      if (viewer && window.__CODE_VIEW__ && window.__CODE_VIEW__.bindCodeViewToggles) {
        window.__CODE_VIEW__.bindCodeViewToggles(viewer);
      }

      const copyBtn = bodyEl.querySelector("#th-copy-code");
      if (copyBtn && detail && detail.blob) {
        copyBtn.addEventListener("click", async () => {
          const codeTxt = detail.blob.finalCode || detail.blob.currentCode || "";
          try {
            await navigator.clipboard.writeText(codeTxt);
            if (enhApi.showToast) enhApi.showToast("Код решения скопирован");
          } catch (_) {
            if (enhApi.showToast) enhApi.showToast("Не удалось скопировать в буфер");
          }
        });
      }

      const loadIdeBtn = bodyEl.querySelector("#th-load-ide");
      if (loadIdeBtn && detail && detail.blob && typeof onLoadCodeToWorkspace === "function") {
        loadIdeBtn.addEventListener("click", () => {
          const codeTxt = detail.blob.finalCode || detail.blob.currentCode || "";
          onLoadCodeToWorkspace(codeTxt, curSummary);
          if (enhApi.closeRichModal) enhApi.closeRichModal();
        });
      }

      const openRepBtn = bodyEl.querySelector("#th-open-report");
      if (openRepBtn && curSummary) {
        openRepBtn.addEventListener("click", () => {
          if (enhApi.closeRichModal) enhApi.closeRichModal();
          if (typeof onOpenAttemptReport === "function") {
            onOpenAttemptReport(curSummary.id);
          } else if (authApi && authApi.setViewingAttemptId) {
            authApi.setViewingAttemptId(curSummary.id);
            if (window.__APP_NAVIGATE__) window.__APP_NAVIGATE__("1:2542");
          }
        });
      }
    }

    async function loadDetail(attId) {
      if (!attId || !authApi || !authApi.getAttemptDetail) return;
      if (detailCacheLocal.has(attId)) {
        renderModal();
        return;
      }
      detailLoadingId = attId;
      renderModal();
      const res = await authApi.getAttemptDetail(attId, { useCache: true });
      if (!getModalEl()) return;
      if (res && res.ok) {
        detailCacheLocal.set(attId, res);
      }
      if (detailLoadingId === attId) detailLoadingId = null;
      renderModal();
    }

    function selectAttempt(attId) {
      if (!attId) return;
      selectedId = attId;
      renderModal();
      loadDetail(attId);
    }

    renderModal();

    if (!history && authApi && authApi.isHttp && authApi.getTaskHistory) {
      authApi.getTaskHistory(tid).then((res) => {
        if (!getModalEl()) return;
        loadingList = false;
        if (res && res.ok) {
          history = (res.history || []).map((h) => ({
            ...h,
            isCurrent: Boolean(currentAttemptId && h.id === currentAttemptId)
          }));
          if (res.taskTitle && (!taskTitle || taskTitle === tid)) resolvedTitle = res.taskTitle;
          selectedId = (currentAttemptId && history.some((h) => h.id === currentAttemptId))
            ? currentAttemptId
            : (history[0] ? history[0].id : null);
        } else {
          history = [];
        }
        renderModal();
        if (selectedId) loadDetail(selectedId);
      });
    } else if (selectedId) {
      loadDetail(selectedId);
    }
  }

  window.__TASK_HISTORY__ = {
    openTaskHistoryModal,
    HISTORY_ICON
  };

  // =========================================================================
  // 5.3 Конструктор оценки (1:5537, 25:6871, 25:6962) — Real Team Rubric Profiles
  // =========================================================================
  function renderRubricBuilder({ navigateTo }) {
    const auth = window.__APP_AUTH__ || null;
    let profiles = [];
    let activeProfile = null;

    const root = dash().makeDashboardShell({
      activeNav: "rubric",
      crumbs: [{ label: "Найм" }, { label: "Конструктор оценки" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-engine-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Конструктор оценки</h1>
              <p class="ns-page-sub">
                Соберите профиль оценки команды: что проверять у кандидата и сколько весит каждая метрика.<br/>
                Сохранённые профили доступны команде в мастере приглашений.
              </p>
            </div>
            <div class="ns-head-actions">
              <button type="button" id="ns-rb-save" class="ns-btn ns-btn-primary">Сохранить профиль</button>
            </div>
          </div>

          <div class="ns-rubric-profbar">
            <div class="ns-field">
              <label class="ns-label">Профиль оценки</label>
              <select id="ns-rb-prof" class="ns-select" style="width:100%;height:42px;">
                <option>Загрузка профилей…</option>
              </select>
            </div>
            <div id="ns-rb-prof-hint" style="font-size:13px;line-height:1.45;color:var(--t-text-muted);">
              Профили команды сохраняются в базе данных и применяются при отправке приглашений.
            </div>
            <button type="button" id="ns-rb-new" class="ns-link-action" style="font-weight:600;">+ Новый профиль</button>
          </div>

          <div data-nm="Колонки" style="width:100%;">
            <div style="display:flex;flex-direction:column;gap:18px;width:100%;">
              <div id="ns-rb-metrics-slot" class="ns-rb-slot"></div>
              <div id="ns-rb-impact-slot" class="ns-rb-slot"></div>
            </div>
          </div>
        </div>
      `
    });

    const selEl = root.querySelector("#ns-rb-prof");
    const hintEl = root.querySelector("#ns-rb-prof-hint");
    const saveBtn = root.querySelector("#ns-rb-save");
    const newBtn = root.querySelector("#ns-rb-new");

    function applyProfileToBuilder(prof) {
      activeProfile = prof || null;
      const st = enh().getState ? enh().getState() : null;
      if (st && prof && Array.isArray(prof.metrics) && prof.metrics.length) {
        st.rubricMetrics = prof.metrics.map((m) => ({ name: m.name, weight: Number(m.weight) || 0 }));
        st.codeWeight = typeof prof.codeWeight === "number" ? prof.codeWeight : 5;
        st.rubricThreshold = typeof prof.passThreshold === "number" ? prof.passThreshold : 75;
        st.useCustomRubric = true;
        if (enh().persistState) enh().persistState();
      }
      if (hintEl && prof) {
        hintEl.textContent = prof.isSystem
          ? "Системный пресет. При сохранении будет создана копия профиля для вашей команды."
          : `Сохранённый профиль вашей команды · порог рекомендации ${prof.passThreshold} · вес кода ${prof.codeWeight}%.`;
      }
      if (enh().mountRubricBuilder) enh().mountRubricBuilder(root);
    }

    function drawOptions() {
      if (!profiles.length) {
        selEl.innerHTML = `<option value="">Базовый профиль</option>`;
        return;
      }
      selEl.innerHTML = profiles.map((p) => {
        const tag = p.isSystem ? " (пресет)" : " (команда)";
        const sel = activeProfile && activeProfile.id === p.id ? "selected" : "";
        return `<option value="${esc(p.id)}" ${sel}>${esc(p.name + tag)}</option>`;
      }).join("");
    }

    async function loadProfiles(selectId) {
      if (!auth || !auth.isHttp || !auth.getRubricProfiles) {
        if (enh().mountRubricBuilder) enh().mountRubricBuilder(root);
        return;
      }
      const res = await auth.getRubricProfiles();
      if (!res.ok) {
        if (enh().mountRubricBuilder) enh().mountRubricBuilder(root);
        return;
      }
      profiles = res.profiles || [];
      const chosen = (selectId && profiles.find((p) => p.id === selectId))
        || profiles.find((p) => !p.isSystem)
        || profiles[0]
        || null;
      activeProfile = chosen;
      drawOptions();
      if (chosen) applyProfileToBuilder(chosen);
      else if (enh().mountRubricBuilder) enh().mountRubricBuilder(root);
    }

    selEl.addEventListener("change", () => {
      const found = profiles.find((p) => p.id === selEl.value);
      if (found) applyProfileToBuilder(found);
    });

    newBtn.addEventListener("click", async () => {
      const name = window.prompt("Название нового профиля метрик команды:", "Бэкенд-разработчик, senior");
      if (!name || !name.trim()) return;
      const st = enh().getState ? enh().getState() : {};
      const metrics = Array.isArray(st.rubricMetrics) && st.rubricMetrics.length
        ? st.rubricMetrics
        : [{ name: "Постановка запроса", weight: 25 }, { name: "Проверка ответа ИИ", weight: 25 }, { name: "Итерации и правки", weight: 25 }, { name: "Понимание решения", weight: 25 }];
      if (!auth || !auth.createRubricProfile) return;
      const res = await auth.createRubricProfile({
        name: name.trim(),
        metrics,
        codeWeight: typeof st.codeWeight === "number" ? st.codeWeight : 5,
        passThreshold: typeof st.rubricThreshold === "number" ? st.rubricThreshold : 75
      });
      if (!res.ok) {
        if (enh().showToast) enh().showToast(res.error || "Не удалось создать профиль");
        return;
      }
      if (enh().showToast) enh().showToast(`Создан профиль: ${res.profile.name}`);
      await loadProfiles(res.profile.id);
    });

    saveBtn.addEventListener("click", async () => {
      const st = enh().getState ? enh().getState() : {};
      const metrics = Array.isArray(st.rubricMetrics) ? st.rubricMetrics : [];
      const totalW = metrics.reduce((acc, m) => acc + (Number(m.weight) || 0), 0);
      if (totalW !== 100) {
        if (enh().showToast) enh().showToast(`Сумма весов должна быть 100% (сейчас ${totalW}%)`);
        return;
      }
      if (!auth || !auth.isHttp) {
        if (enh().showToast) enh().showToast("Профиль оценки сохранён");
        return;
      }
      saveBtn.disabled = true;
      let res;
      if (activeProfile && !activeProfile.isSystem) {
        res = await auth.updateRubricProfile(activeProfile.id, {
          name: activeProfile.name,
          metrics,
          codeWeight: typeof st.codeWeight === "number" ? st.codeWeight : 5,
          passThreshold: typeof st.rubricThreshold === "number" ? st.rubricThreshold : 75
        });
      } else {
        const defaultName = activeProfile ? `${activeProfile.name} (команда)` : "Профиль команды";
        const customName = window.prompt("Сохранить как профиль команды:", defaultName);
        if (!customName || !customName.trim()) {
          saveBtn.disabled = false;
          return;
        }
        res = await auth.createRubricProfile({
          name: customName.trim(),
          metrics,
          codeWeight: typeof st.codeWeight === "number" ? st.codeWeight : 5,
          passThreshold: typeof st.rubricThreshold === "number" ? st.rubricThreshold : 75
        });
      }
      saveBtn.disabled = false;
      if (!res || !res.ok) {
        if (enh().showToast) enh().showToast((res && res.error) || "Не удалось сохранить профиль");
        return;
      }
      if (enh().showToast) enh().showToast(`Профиль сохранён в БД: ${res.profile.name}`);
      await loadProfiles(res.profile.id);
    });

    loadProfiles();
    return root;
  }

  // =========================================================================
  // 4.5 Сравнение кандидатов (65:8652) — Live DB Dynamic Axes & Task Filter
  // =========================================================================
  function buildComparisonRadarSvg(axes, selectedCandidates, colors) {
    if (!axes.length || axes.length < 3) {
      return `<div style="padding:24px;text-align:center;color:var(--t-text-muted);font-size:13px;">Для радара нужно минимум 3 метрики оценки.</div>`;
    }
    const W = 440, H = 290, cx = 220, cy = 148, maxR = 92;
    const N = axes.length;
    const pt = (idx, ratio) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / N;
      return [cx + Math.cos(ang) * maxR * ratio, cy + Math.sin(ang) * maxR * ratio];
    };
    const rings = [1, 2, 3, 4, 5].map((r) => {
      const pts = axes.map((_, i) => pt(i, r / 5).map((n) => n.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${pts}" fill="none" stroke="var(--t-border-default)" stroke-width="1" opacity="${r === 5 ? "0.9" : "0.45"}"/>`;
    }).join("");
    const spokes = axes.map((ax, i) => {
      const [x2, y2] = pt(i, 1);
      const [lx, ly] = pt(i, 1.24);
      const anchor = Math.abs(lx - cx) < 16 ? "middle" : (lx > cx ? "start" : "end");
      const shortName = ax.name.length > 18 ? ax.name.slice(0, 17) + "…" : ax.name;
      return `
        <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--t-border-default)" stroke-width="1" opacity="0.5"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" fill="var(--t-text-muted)" font-size="11" font-family="IBM Plex Sans, sans-serif">${esc(shortName)}</text>
      `;
    }).join("");
    const polys = selectedCandidates.map((c, cIdx) => {
      const col = colors[cIdx % colors.length];
      const vals = c.axesValues || [];
      const pts = axes.map((_, i) => pt(i, Math.max(0, Math.min(5, Number(vals[i] || 0))) / 5).map((n) => n.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${pts}" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-width="2.2"/>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:460px;height:auto;display:block;margin:0 auto;">${rings}${spokes}${polys}</svg>`;
  }

  function renderComparison({ navigateTo }) {
    const authApi = window.__APP_AUTH__;
    if (!authApi || !authApi.isHttp || !authApi.getComparison) {
      const root = dash().makeDashboardShell({
        activeNav: "candidates",
        backTo: "1:4154",
        crumbs: [{ label: "Найм" }, { label: "Кандидаты", go: "1:4154" }, { label: "Сравнение" }],
        navigateTo,
        bodyHtml: `
          <div class="ns-engine-page">
            <div data-nm="Содержимое" class="report-flow-content" style="display:flex;flex-direction:column;gap:20px;width:100%;">
              <div data-nm="Заголовок"></div>
              <div data-nm="Сравнение"></div>
            </div>
          </div>
        `
      });
      if (enh().mountComparison) enh().mountComparison(root);
      return root;
    }

    const PALETTE = ["#1b6c80", "#d97706", "#7c3aed", "#059669", "#dc2626"];
    let selectedTaskId = "";
    let data = { availableTasks: [], axes: [], candidates: [] };
    let selectedIds = new Set();
    let loading = true;

    const root = dash().makeDashboardShell({
      activeNav: "candidates",
      backTo: "1:4154",
      crumbs: [{ label: "Найм" }, { label: "Кандидаты", go: "1:4154" }, { label: "Сравнение" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Сравнение кандидатов</h1>
              <p id="ns-cmp-sub" class="ns-page-sub">Динамическое сравнение по реальным метрикам выбранной задачи</p>
            </div>
            <div class="ns-head-actions">
              <select id="ns-cmp-task" class="ns-select" aria-label="Задача для сравнения">
                <option value="">Загрузка задач…</option>
              </select>
            </div>
          </div>
          <div id="ns-cmp-body"><div class="ns-card" style="padding:32px;text-align:center;color:var(--t-text-muted);">Загрузка оценок из базы…</div></div>
        </div>
      `
    });

    const taskSel = root.querySelector("#ns-cmp-task");
    const bodyEl = root.querySelector("#ns-cmp-body");
    const subEl = root.querySelector("#ns-cmp-sub");

    function draw() {
      const tasks = data.availableTasks || [];
      if (tasks.length) {
        taskSel.innerHTML = tasks.map((t) =>
          `<option value="${esc(t.id)}" ${t.id === data.selectedTaskId ? "selected" : ""}>${esc(t.title)} (${t.count})</option>`
        ).join("");
        taskSel.style.display = "";
      } else {
        taskSel.innerHTML = `<option value="">Нет оценённых задач</option>`;
      }

      if (loading) {
        bodyEl.innerHTML = `<div class="ns-card" style="padding:32px;text-align:center;color:var(--t-text-muted);">Загрузка оценок…</div>`;
        return;
      }

      const cands = data.candidates || [];
      const axes = data.axes || [];
      if (!cands.length) {
        subEl.textContent = "Пока нет оценённых попыток кандидатов в вашей команде.";
        bodyEl.innerHTML = `
          <div class="ns-card" style="padding:36px;text-align:center;color:var(--t-text-muted);">
            Как только кандидаты сдадут задачи, здесь появится сравнение по всем метрикам выбранной задачи.
            <div style="margin-top:16px;"><button type="button" class="ns-btn ns-btn-primary" data-go="1:4348">Пригласить кандидата</button></div>
          </div>
        `;
        bodyEl.querySelector("[data-go]")?.addEventListener("click", () => navigateTo("1:4348"));
        return;
      }

      const picked = cands.filter((c) => selectedIds.has(c.attemptId));
      subEl.textContent = `${data.selectedTaskTitle || data.selectedTaskId} · ${cands.length} ${cands.length === 1 ? "кандидат" : cands.length < 5 ? "кандидата" : "кандидатов"} · ${axes.length} метрик`;

      const chipsHtml = cands.map((c, idx) => {
        const isSel = selectedIds.has(c.attemptId);
        const col = PALETTE[idx % PALETTE.length];
        return `
          <button type="button" data-cmp-pick="${esc(c.attemptId)}" class="ns-btn ${isSel ? "ns-btn-primary" : "ns-btn-outline"}" style="height:34px;padding:0 12px;font-size:13px;${isSel ? `background:${col};border-color:${col};color:#fff;` : ""}">
            ${esc(c.fullName)} · ${c.score}
          </button>
        `;
      }).join("");

      const statusLabel = (s) => s === "accepted_hire" ? "Принят" : s === "rejected" ? "Отклонён" : "Ждёт решения";

      const tableRows = cands.map((c, idx) => {
        const col = PALETTE[idx % PALETTE.length];
        return `
          <tr style="border-bottom:1px solid var(--t-border-rule);">
            <td style="padding:12px 10px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="width:10px;height:10px;border-radius:999px;background:${col};flex-shrink:0;"></span>
                <div>
                  <div style="font-weight:600;font-size:13.5px;">${esc(c.fullName)}</div>
                  <div style="font-size:12px;color:var(--t-text-faint);">${esc(c.candidateCode)} · ${esc(statusLabel(c.invitationStatus))}</div>
                </div>
              </div>
            </td>
            <td style="padding:12px 10px;font-weight:700;font-variant-numeric:tabular-nums;">${c.score}</td>
            <td style="padding:12px 10px;font-size:13px;color:var(--t-text-muted);font-variant-numeric:tabular-nums;">${c.testsPassed}/${c.testsTotal}</td>
            ${axes.map((ax) => {
              const v = c.scoresByMetric ? c.scoresByMetric[ax.name] : null;
              return `<td style="padding:12px 8px;text-align:center;font-size:13px;font-variant-numeric:tabular-nums;${v != null && v <= 2 ? "color:var(--t-status-negative);font-weight:600;" : ""}">${v != null ? `${v}/5` : "—"}</td>`;
            }).join("")}
            <td style="padding:12px 10px;text-align:right;">
              <button type="button" class="ns-link-action" data-cmp-open="${esc(c.attemptId)}">Отчёт →</button>
            </td>
          </tr>
        `;
      }).join("");

      bodyEl.innerHTML = `
        <div class="ns-card" style="margin-bottom:18px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <strong style="font-size:15.5px;">Выберите кандидатов для наложения на радар (до 5)</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">${chipsHtml}</div>
          </div>
          ${buildComparisonRadarSvg(axes, picked.length ? picked : cands.slice(0, 3), PALETTE)}
        </div>

        <div class="ns-card" style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;min-width:640px;">
            <thead>
              <tr style="border-bottom:1px solid var(--t-border-default);text-align:left;font-size:12px;color:var(--t-text-faint);">
                <th style="padding:8px 10px;">Кандидат</th>
                <th style="padding:8px 10px;">Итог</th>
                <th style="padding:8px 10px;">Тесты</th>
                ${axes.map((ax) => `<th style="padding:8px;text-align:center;">${esc(ax.name)}<div style="font-weight:400;">${ax.weight}%</div></th>`).join("")}
                <th style="padding:8px 10px;"></th>
              </tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      `;

      bodyEl.querySelectorAll("[data-cmp-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.cmpPick;
          if (selectedIds.has(id)) {
            if (selectedIds.size > 1) selectedIds.delete(id);
          } else if (selectedIds.size < 5) {
            selectedIds.add(id);
          }
          draw();
        });
      });

      bodyEl.querySelectorAll("[data-cmp-open]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (authApi.setViewingAttemptId) authApi.setViewingAttemptId(btn.dataset.cmpOpen);
          navigateTo("1:4757");
        });
      });
    }

    async function load(tid) {
      loading = true;
      draw();
      const res = await authApi.getComparison({ taskId: tid || undefined });
      loading = false;
      if (res.ok) {
        data = res;
        selectedTaskId = res.selectedTaskId || "";
        selectedIds = new Set((res.candidates || []).slice(0, 3).map((c) => c.attemptId));
      }
      draw();
    }

    taskSel.addEventListener("change", () => load(taskSel.value));
    load("");
    return root;
  }

  // =========================================================================
  // 2.4 Разбор попытки & 4.3 Отчёт по кандидату
  // (1:2542, 99:15900, 99:14307, 99:16164, 1:4757, 65:10840, 25:3577, 25:3851)
  // =========================================================================
  function fmtReportDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  }

  function buildRealPathConfig(dbData) {
    const att = (dbData && dbData.attempt) || {};
    const msgs = Array.isArray(dbData && dbData.messages) ? dbData.messages : [];
    const logs = Array.isArray(dbData && dbData.blob && dbData.blob.log) ? dbData.blob.log : [];
    const steps = [];
    if (logs.length) {
      logs.slice(0, 14).forEach((l) => {
        steps.push({
          t: l.time || "—",
          ok: !String(l.text || "").toLowerCase().includes("failed"),
          title: l.tag ? `${l.tag}: ${l.text || ""}` : (l.text || "Событие")
        });
      });
    } else if (msgs.length) {
      msgs.slice(0, 12).forEach((m, idx) => {
        steps.push({
          t: m.time || `#${idx + 1}`,
          ok: true,
          title: m.role === "user"
            ? `Запрос к ИИ: ${String(m.text || "").slice(0, 90)}${String(m.text || "").length > 90 ? "…" : ""}`
            : `Ответ ИИ${m.code ? " (предложен код)" : ""}`
        });
      });
    }
    if (!steps.length) {
      steps.push({
        t: fmtReportDate(att.submittedAt || att.createdAt) || "—",
        ok: att.testsTotal ? att.testsPassed === att.testsTotal : true,
        title: att.testsTotal
          ? `Сдано: ${att.testsPassed ?? 0} из ${att.testsTotal} тестов · запусков: ${att.testRunsUsed ?? 0}`
          : "Попытка зафиксирована и оценена сервером"
      });
    }
    return {
      sub: `${steps.length} ${steps.length === 1 ? "шаг" : steps.length < 5 ? "шага" : "шагов"} · реальная история из БД`,
      steps
    };
  }

  function renderReport({ screenId, navigateTo }) {
    const is43 = screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851";
    const isCodeTab = screenId === "99:14307" || screenId === "99:16164";
    const effId = isCodeTab ? "1:2542" : screenId;
    const authApi = window.__APP_AUTH__;
    const targetAttId = authApi && authApi.getViewingAttemptId ? authApi.getViewingAttemptId() : null;
    const cachedData = authApi && authApi.getViewingAttemptData ? authApi.getViewingAttemptData() : null;
    const hasFreshDbData = Boolean(
      targetAttId && cachedData && cachedData.attempt && cachedData.attempt.id === targetAttId
    );

    if (targetAttId && !hasFreshDbData && authApi && authApi.isHttp && authApi.getAttemptDetail) {
      const loadingRoot = dash().makeDashboardShell({
        activeNav: is43 ? "candidates" : "results",
        backTo: is43 ? "1:4154" : "1:1992",
        crumbs: is43
          ? [{ label: "Найм" }, { label: "Кандидаты", go: "1:4154" }, { label: "Загрузка отчёта…" }]
          : [{ label: "Практика" }, { label: "Результаты", go: "1:1992" }, { label: "Разбор попытки" }],
        navigateTo,
        bodyHtml: `<div class="ns-engine-page"><div class="ns-card" style="padding:36px;text-align:center;color:var(--t-text-muted);">Загружаем реальный отчёт из базы данных…</div></div>`
      });
      authApi.getAttemptDetail(targetAttId).then((res) => {
        if (!document.contains(loadingRoot)) return;
        if (!res.ok) {
          const card = loadingRoot.querySelector(".ns-card");
          if (card) card.textContent = res.error || "Не удалось загрузить отчёт.";
          return;
        }
        if (authApi.setViewingAttemptData) authApi.setViewingAttemptData(res);
        const built = buildReportDom({ screenId, navigateTo, is43, isCodeTab, effId, dbData: res });
        loadingRoot.replaceWith(built);
      });
      return loadingRoot;
    }

    return buildReportDom({
      screenId,
      navigateTo,
      is43,
      isCodeTab,
      effId,
      dbData: hasFreshDbData ? cachedData : null
    });
  }

  function buildReportDom({ screenId, navigateTo, is43, isCodeTab, effId, dbData }) {
    const authApi = window.__APP_AUTH__;
    const report = (enh().getEffectiveReport && enh().getEffectiveReport(effId)) || {
      title: "Разбор попытки",
      axes: []
    };
    const st = (enh().getState && enh().getState()) || {};

    const candMetaMap = {
      "1:4757":  { name: "Алексей Морозов", sub: "Сервис заказов: дедупликация · бэкенд, мидл · сдано 17 октября", pct: "Лучше, чем 72% из 418 кандидатов, решавших эту задачу на платформе →" },
      "65:10840":{ name: "Алексей Морозов", sub: "Сервис заказов: дедупликация · бэкенд, мидл · сдано 17 октября", pct: "Лучше, чем 72% из 418 кандидатов, решавших эту задачу на платформе →" },
      "25:3577": { name: "Денис Ларин", sub: "Выгрузка отчёта в CSV · аналитика, мидл · сдано 14 октября", pct: "Лучше, чем 91% из 312 кандидатов, решавших эту задачу на платформе →" },
      "25:3851": { name: "Полина Орлова", sub: "Тест-кейсы для формы регистрации · QA, мидл · сдано 12 октября", pct: "Лучше, чем 76% из 265 кандидатов, решавших эту задачу на платформе →" }
    };

    let cm;
    if (dbData && dbData.attempt) {
      const att = dbData.attempt;
      const cand = dbData.candidate;
      const inv = dbData.invitation;
      const tMeta = dbData.taskMeta || {};
      const dateStr = fmtReportDate(att.submittedAt || att.createdAt);
      if (is43 && cand) {
        const subParts = [
          tMeta.title || att.taskTitle || att.taskId,
          cand.candidateCode,
          (inv && inv.vacancy) || cand.primaryVacancy || cand.track,
          dateStr ? `сдано ${dateStr}` : ""
        ].filter(Boolean);
        cm = {
          name: cand.fullName,
          sub: subParts.join(" · "),
          pct: `Итог: ${att.score ?? report.score ?? 0}/100 · тесты ${att.testsPassed ?? 0}/${att.testsTotal ?? 0} · распределение →`
        };
      } else {
        const isPubInt = att.mode === "interview";
        const teamLbl = dbData.teamName ? `команда «${dbData.teamName}»` : "";
        const subParts = [
          tMeta.title || att.taskTitle || att.taskId,
          isPubInt ? (teamLbl || "собеседование") : "тренировка",
          isPubInt ? "оценка принята командой" : "",
          dateStr ? `сдано ${dateStr}` : ""
        ].filter(Boolean);
        cm = {
          name: isPubInt ? "Оценка собеседования" : "Разбор попытки",
          sub: subParts.join(" · "),
          pct: `Итог: ${att.score ?? report.score ?? 0}/100 · тесты ${att.testsPassed ?? 0}/${att.testsTotal ?? 0} · распределение →`
        };
      }
    } else {
      cm = candMetaMap[screenId] || {
        name: "Разбор попытки",
        sub: (st.wsTaskMeta && st.wsTaskMeta.title) || "Сервис заказов: дедупликация",
        pct: "Лучше, чем 64% из 3 572 решивших →"
      };
    }

    const isCandidatePublishedInterview = Boolean(!is43 && dbData && dbData.attempt && dbData.attempt.mode === "interview");
    const siblings = (is43 && dbData && Array.isArray(dbData.siblingAttempts)) ? dbData.siblingAttempts : [];
    const taskHistory = (!is43 && dbData && Array.isArray(dbData.taskHistory)) ? dbData.taskHistory : null;
    const reportTaskId = (dbData && dbData.attempt && dbData.attempt.taskId)
      || (dbData && dbData.taskMeta && dbData.taskMeta.id)
      || (st.wsTaskId || "orders_dedupe");
    const reportTaskTitle = (dbData && dbData.taskMeta && dbData.taskMeta.title)
      || (dbData && dbData.attempt && dbData.attempt.taskTitle)
      || (st.wsTaskMeta && st.wsTaskMeta.title)
      || reportTaskId;
    const reportHistoryCount = taskHistory ? taskHistory.length : null;
    const siblingDropdownHtml = siblings.length > 1 ? `
      <div class="ns-head-actions" style="position:relative;">
        <button type="button" id="ns-sib-toggle" class="ns-btn ns-btn-outline" style="height:36px;padding:0 14px;font-size:13px;">
          Все задачи кандидата (${siblings.length}) ▾
        </button>
        <div id="ns-sib-menu" style="display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:40;min-width:290px;max-width:360px;max-height:320px;overflow-y:auto;background:var(--t-bg-sheet);border:1px solid var(--t-border-default);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,0.14);padding:6px;">
          ${siblings.map((s) => {
            const canOpen = Boolean(s.attemptId && (s.attemptStatus === "graded" || s.score != null));
            const active = Boolean(s.isCurrent);
            const rightTxt = s.score != null ? `${s.score}/100` : (s.invitationStatus === "solving" ? "Решает" : "Не начал");
            return `
              <button type="button" ${canOpen && !active ? `data-sib-att="${esc(s.attemptId)}"` : "disabled"} style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 10px;border:none;border-radius:8px;text-align:left;font-size:13px;background:${active ? "var(--t-bg-raised)" : "transparent"};color:var(--t-text-primary);cursor:${canOpen && !active ? "pointer" : "default"};opacity:${canOpen || active ? "1" : "0.6"};">
                <span style="font-weight:${active ? "600" : "400"};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${active ? "✓ " : ""}${esc(s.taskTitle)}</span>
                <span style="font-size:12px;color:var(--t-text-muted);font-variant-numeric:tabular-nums;flex-shrink:0;">${esc(rightTxt)}</span>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    const axesRowsHtml = (report.axes || []).map((ax) => `
      <div data-nm="Навык / ${esc(ax.name)}" style="padding:12px 0;border-bottom:1px solid var(--t-border-rule);">
        <div></div>
      </div>
    `).join("");

    const pathConfigByScreen = {
      "1:4757": {
        sub: "6 шагов · сравнение с эталоном",
        candDots: [{ pct: 10 }, { pct: 30, err: true, tag: "Вставили без проверки" }, { pct: 40 }, { pct: 55 }, { pct: 75 }, { pct: 95 }],
        refDots:  [{ pct: 10 }, { pct: 25, miss: true, tag: "Проверка — пропущена" }, { pct: 35 }, { pct: 50 }, { pct: 68 }],
        steps: [
          { t: "2 мин", ok: true, title: "Запрос к ИИ" },
          { t: "6 мин", ok: false, title: "Вставили код без проверки" },
          { t: "8 мин", ok: true, title: "Запуск тестов: 14 из 22" },
          { t: "11 мин", ok: true, title: "Уточнили запрос по причине падения" },
          { t: "15 мин", ok: true, title: "Ручная проверка на примере" },
          { t: "19 мин", ok: true, title: "Тесты 22 из 22, сдача" }
        ],
        callout: { kind: "err", time: "6 мин", title: "Вставка кода без проверки", text: "Код ИИ вставлен через четыре минуты после запроса. Ответ не запускался и не обсуждался. В эталоне перед вставкой есть ручная проверка на примере." }
      },
      "25:3577": {
        sub: "6 шагов · без отклонений от эталона",
        candDots: [{ pct: 10 }, { pct: 25 }, { pct: 32 }, { pct: 42 }, { pct: 56 }, { pct: 94 }],
        refDots:  [{ pct: 10 }, { pct: 25 }, { pct: 35 }, { pct: 50 }, { pct: 68 }],
        steps: [
          { t: "2 мин", ok: true, title: "Запрос к ИИ" },
          { t: "5 мин", ok: true, title: "Попросили ИИ назвать крайние случаи" },
          { t: "6 мин", ok: true, title: "Вставили код и дописали два теста" },
          { t: "8 мин", ok: true, title: "Запуск тестов: 21 из 22" },
          { t: "11 мин", ok: true, title: "Уточнили запрос по одному падению" },
          { t: "19 мин", ok: true, title: "Тесты 22 из 22, сдача" }
        ],
        callout: { kind: "ok", time: "5 мин", title: "Проверка до вставки", text: "Перед вставкой попросил ИИ перечислить крайние случаи: пустой список, одинаковое время до секунды, разные часовые пояса. Два случая сам дописал тестами." }
      },
      "25:3851": {
        sub: "5 шагов · 1 пропущенный шаг эталона",
        candDots: [{ pct: 10 }, { pct: 25 }, { pct: 32 }, { pct: 55 }, { pct: 95 }],
        refDots:  [{ pct: 10 }, { pct: 25 }, { pct: 42, miss: true, tag: "Запуск тестов — пропущен" }, { pct: 55 }, { pct: 70 }],
        steps: [
          { t: "2 мин", ok: true, title: "Запрос к ИИ" },
          { t: "5 мин", ok: true, title: "Сверили ответ ИИ с условием" },
          { t: "6 мин", ok: true, title: "Вставили код" },
          { t: "11 мин", ok: true, title: "Уточнили формат дат" },
          { t: "19 мин", ok: true, title: "Первый запуск тестов: 21 из 22, сдача" }
        ],
        callout: { kind: "info", time: "5 мин", title: "Сверка с условием", text: "Сравнила ответ ИИ с условием и заметила, что он не сохраняет порядок заказов. Попросила исправить до вставки. Тесты при этом запустила только в конце." }
      }
    };
    const pCfg = dbData
      ? buildRealPathConfig(dbData)
      : (pathConfigByScreen[screenId === "65:10840" ? "1:4757" : screenId] || {
          sub: "6 шагов · 1 отличие от эталона",
          steps: [
            { t: "2 мин", ok: true, title: "Запрос к ИИ" },
            { t: "6 мин", ok: false, title: "Вставили код без проверки", desc: "По эталону здесь сначала проверка ответа: запуск тестов или пример руками." },
            { t: "8 мин", ok: true, title: "Запуск тестов: 14 из 22" },
            { t: "11 мин", ok: true, title: "Уточнили запрос по причине падения" },
            { t: "15 мин", ok: true, title: "Ручная проверка на примере" },
            { t: "19 мин", ok: true, title: "Тесты 22 из 22, сдача" }
          ]
        });
    const timelineHtml = is43 && pCfg.candDots ? `
      <div class="ns-tl-wrap">
        <div class="ns-tl-row">
          <span class="ns-tl-label">Кандидат</span>
          <div class="ns-tl-line">
            ${pCfg.candDots.map((d) => `
              ${d.tag ? `<span class="ns-tl-tag" style="left:${d.pct}%;">${esc(d.tag)}</span>` : ""}
              <span class="ns-tl-dot ${d.err ? "err" : ""}" style="left:${d.pct}%;"></span>
            `).join("")}
          </div>
        </div>
        <div class="ns-tl-row">
          <span class="ns-tl-label">Эталон</span>
          <div class="ns-tl-line">
            ${pCfg.refDots.map((d) => `
              ${d.tag ? `<span class="ns-tl-tag" style="left:${d.pct}%;">${esc(d.tag)}</span>` : ""}
              <span class="ns-tl-dot ${d.miss ? "miss" : ""}" style="left:${d.pct}%;"></span>
            `).join("")}
          </div>
        </div>
        <div class="ns-tl-scale">
          <span></span>
          <div class="ns-tl-ticks"><span>0</span><span>5</span><span>10</span><span>15</span><span>20 мин</span></div>
        </div>
        <div class="ns-tl-legend">Шкала — минуты от начала решения. Красным отмечена ошибка, пунктиром — шаг эталона, который кандидат пропустил.</div>
      </div>
    ` : "";

    const decKey = screenId === "65:10840" ? "1:4757" : screenId;
    const isRealDbReport = Boolean(dbData && dbData.attempt);
    const invInfo = (dbData && dbData.invitation) || null;
    const evalInfo = (dbData && dbData.evaluation) || null;
    const isLocked = Boolean(evalInfo && evalInfo.isLocked);
    const invStatus = invInfo ? invInfo.status : "";
    const teamRole = (dbData && dbData.teamRole) || "member";
    const dbComments = (dbData && Array.isArray(dbData.comments)) ? dbData.comments : [];
    const curDec = isRealDbReport
      ? (invStatus === "accepted_hire" ? "Принято" : invStatus === "rejected" ? "Отклонено" : "")
      : ((st.candidateDecisions && st.candidateDecisions[decKey]) || "");
    const savedComments = (st.candidateComments && st.candidateComments[screenId]) || [];

    const badgeClass = invStatus === "accepted_hire" || (!isRealDbReport && curDec)
      ? "ns-pill-positive"
      : invStatus === "rejected"
      ? "ns-pill-negative"
      : "ns-pill-warning";
    const badgeLabel = invStatus === "accepted_hire"
      ? "✓ Принято"
      : invStatus === "rejected"
      ? "✕ Отклонено"
      : (curDec ? `✓ ${curDec}` : "• Ожидает");

    const roleRu = (r) => r === "team_lead" ? "тимлид" : "участник";
    const commentsHtml = isRealDbReport
      ? (dbComments.length
          ? dbComments.map((c) => `
              <div style="font-size:13px;line-height:1.45;">
                <div><strong>${esc(c.authorName)}</strong> <span style="color:var(--t-text-faint);font-size:12px;">${esc(roleRu(c.authorRole))} · ${esc(fmtReportDate(c.createdAt) || "только что")}</span></div>
                <div style="color:var(--t-text-muted);margin-top:2px;">${esc(c.body)}</div>
              </div>
            `).join("")
          : `<div id="ns-comm-empty" style="font-size:13px;color:var(--t-text-faint);">Пока нет комментариев команды.</div>`)
      : `
          <div style="font-size:13px;line-height:1.45;">
            <div><strong>Мария Власова</strong> <span style="color:var(--t-text-faint);font-size:12px;">тимлид · вчера</span></div>
            <div style="color:var(--t-text-muted);margin-top:2px;">Хорошая работа с итерациями. Стоит обсудить проверку кода до вставки.</div>
          </div>
          <div style="font-size:13px;line-height:1.45;">
            <div><strong>Алексей Волков</strong> <span style="color:var(--t-text-faint);font-size:12px;">нанимающий · сегодня</span></div>
            <div style="color:var(--t-text-muted);margin-top:2px;">Берём на техническое интервью в четверг.</div>
          </div>
          ${savedComments.map((c) => `
            <div style="font-size:13px;line-height:1.45;">
              <div><strong>Вы</strong> <span style="color:var(--t-text-faint);font-size:12px;">только что</span></div>
              <div style="color:var(--t-text-muted);margin-top:2px;">${esc(c)}</div>
            </div>
          `).join("")}
        `;

    const asideHtml = is43 ? `
      <aside class="ns-report-aside" ${isRealDbReport ? 'data-db-sidebar="1"' : ""}>
        <div class="ns-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
            <strong style="font-size:15.5px;">Ваше решение</strong>
            <span id="ns-dec-badge" class="ns-pill ${badgeClass}">${esc(badgeLabel)}</span>
          </div>
          ${isLocked ? `
            <p style="margin:0 0 12px;font-size:13px;color:var(--t-text-muted);line-height:1.45;">
              Оценка зафиксирована решением команды${invInfo && invInfo.decisionNote ? `: «${esc(invInfo.decisionNote)}»` : "."}
            </p>
            ${teamRole === "team_lead" ? `<button type="button" id="ns-dec-reopen" class="ns-btn ns-btn-outline ns-btn-block" style="margin-bottom:8px;">Снять блокировку (тимлид)</button>` : ""}
          ` : `
            <label class="ns-check-row" style="margin-bottom:14px;">
              <input type="checkbox" id="ns-dec-reviewed" checked />
              <span>Путь и разбор по навыкам просмотрены</span>
            </label>
            <button type="button" id="ns-dec-accept" class="ns-btn ns-btn-primary ns-btn-block">Принять оценку</button>
            <button type="button" id="ns-dec-change" class="ns-btn ns-btn-block" style="margin-top:8px;border:1px solid var(--t-border-default);background:var(--t-bg-raised);color:var(--t-text-primary);">Изменить оценку</button>
          `}
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--t-border-rule);">
            <button type="button" class="ns-link-back" style="margin-bottom:0;color:var(--t-text-primary);" data-go="65:8652">
              ${dash().ICONS.compare}<span>Сравнить с другими</span>
            </button>
          </div>
        </div>

        <div class="ns-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <strong style="font-size:15.5px;">Комментарии</strong>
            <span id="ns-comm-cnt" style="font-size:12.5px;color:var(--t-text-faint);">${isRealDbReport ? dbComments.length : (2 + savedComments.length)}</span>
          </div>
          <div id="ns-comm-list" style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px;">
            ${commentsHtml}
          </div>
          <div style="display:flex;gap:6px;">
            <input id="ns-comm-inp" class="ns-input" style="height:36px;font-size:13px;" placeholder="Добавить заметку команды..." />
            <button type="button" id="ns-comm-add" class="ns-btn ns-btn-outline" style="height:36px;padding:0 12px;font-size:13px;">+</button>
          </div>
        </div>
      </aside>
    ` : "";

    const root = dash().makeDashboardShell({
      activeNav: is43 ? "candidates" : "results",
      backTo: is43 ? "1:4154" : "1:1992",
      crumbs: is43
        ? [{ label: "Найм" }, { label: "Кандидаты", go: "1:4154" }, { label: cm.name }]
        : [{ label: "Практика" }, { label: "Результаты", go: "1:1992" }, { label: "Разбор попытки" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-engine-page">
          <div data-nm="Содержимое" class="report-flow-content" style="display:flex;flex-direction:column;gap:18px;width:100%;max-width:1126px;">
            <div class="ns-page-head" style="margin-bottom:4px;">
              <div>
                <h1 class="ns-page-title">${esc(cm.name)}</h1>
                <p class="ns-page-sub">${esc(cm.sub)}</p>
                <button type="button" id="ns-rep-dist" class="ns-link-back" style="margin:6px 0 0;font-size:13.5px;text-decoration:underline;">${esc(cm.pct)}</button>
              </div>
              ${!is43 ? (isCandidatePublishedInterview ? `
                <div class="ns-head-actions">
                  <span class="ns-pill ns-pill-positive" style="height:32px;display:inline-flex;align-items:center;padding:0 12px;">✓ Принято командой</span>
                  <button type="button" data-nm="Кнопка / Решить заново" class="ns-btn ns-btn-outline">Потренироваться</button>
                </div>
              ` : `
                <div class="ns-head-actions">
                  <button type="button" id="ns-rep-history" class="ns-btn ns-btn-outline" style="display:inline-flex;align-items:center;gap:6px;">
                    ${HISTORY_ICON}<span>История решений${reportHistoryCount != null ? ` (${reportHistoryCount})` : ""}</span>
                  </button>
                  <button type="button" data-nm="Кнопка / Решить заново" class="ns-btn ns-btn-outline">Решить заново</button>
                </div>
              `) : siblingDropdownHtml}
            </div>

            <div class="ns-utabs" data-nm="Вкладки" style="margin-bottom:0;">
              <button type="button" class="ns-utab ${!isCodeTab ? "active" : ""}" data-nm="Вкладка / Разбор">Разбор</button>
              <button type="button" class="ns-utab ${isCodeTab ? "active" : ""}" data-nm="Вкладка / Код решения">Код решения</button>
            </div>

            <div data-nm="Колонки" class="ns-report-cols ${is43 ? "has-aside" : ""}">
              <div class="ns-report-main-col">
                ${isCodeTab ? `
                  <div data-nm="Код решения" class="ns-report-card"></div>
                ` : `
                  <div data-nm="Навыки" class="ns-report-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:4px;">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <div style="font-size:18px;font-weight:600;color:var(--t-text-primary);">Навыки</div>
                        ${is43 && typeof report.origScore === "number" && report.origScore !== report.score ? `<span class="ns-pill ns-pill-info">${report.aiRecalculated ? `Пересчитано ИИ (было ${report.origScore})` : `Скорректировано командой (было ${report.origScore})`}</span>` : ""}
                      </div>
                      ${isCandidatePublishedInterview ? "" : `<button type="button" id="ns-rep-edit-metrics" class="rb-btn-outline" style="font-size:12.5px;padding:6px 12px;">Настроить метрики (ИИ)</button>`}
                    </div>
                    ${is43 && report.overrideReason ? `<div style="font-size:12.5px;color:var(--t-text-muted);background:var(--t-bg-raised);padding:8px 12px;border-radius:8px;margin-bottom:6px;">${report.aiRecalculated ? "ИИ-пересчёт" : "Причина корректировки"}: ${esc(report.overrideReason)}</div>` : ""}
                    <div data-nm="Список">${axesRowsHtml}</div>
                  </div>

                  <div data-nm="Путь решения" class="ns-path-card">
                    <div>
                      <span class="ft">Путь решения</span>
                      <span class="ft">${esc(pCfg.sub)}</span>
                    </div>
                    ${timelineHtml}
                    <div>
                      ${is43 ? `
                        <div class="ns-utabs" style="margin-bottom:12px;">
                          <button type="button" class="ns-utab active" data-nm="Вкладка / Путь кандидата">Путь кандидата</button>
                          <button type="button" class="ns-utab" data-nm="Вкладка / Эталонный путь">Эталонный путь</button>
                        </div>
                      ` : ""}
                      <div style="display:flex;flex-direction:column;gap:4px;">
                        ${pCfg.steps.map((s) => `
                          <div style="display:grid;grid-template-columns:54px 20px minmax(0,1fr);gap:8px;padding:10px 12px;border-radius:8px;${s.ok ? "border-bottom:1px solid var(--t-border-rule);" : "background:var(--t-pill-negative-bg);color:var(--t-pill-negative-ink);"}font-size:13.5px;align-items:start;">
                            <span style="color:var(--t-text-faint);font-size:12.5px;">${esc(s.t)}</span>
                            <span style="font-weight:700;color:${s.ok ? "var(--t-status-positive)" : "var(--t-status-negative)"};">${s.ok ? "✓" : "!"}</span>
                            <div>
                              <div class="ft" style="position:relative;font-weight:${s.ok ? "400" : "600"};">${esc(s.title)}</div>
                              ${s.desc ? `<div style="font-size:12.5px;opacity:.85;margin-top:3px;">${esc(s.desc)}</div>` : ""}
                            </div>
                          </div>
                        `).join("")}
                      </div>
                      ${pCfg.callout ? `
                        <div class="ns-tl-callout ${esc(pCfg.callout.kind)}">
                          <div style="font-weight:600;margin-bottom:4px;">${esc(pCfg.callout.time)} · ${esc(pCfg.callout.title)}</div>
                          <div>${esc(pCfg.callout.text)}</div>
                        </div>
                      ` : ""}
                    </div>
                  </div>
                `}
              </div>
              ${asideHtml}
            </div>
          </div>
        </div>
      `
    });

    // Compact "Все задачи кандидата" dropdown bindings
    const sibToggle = root.querySelector("#ns-sib-toggle");
    const sibMenu = root.querySelector("#ns-sib-menu");
    if (sibToggle && sibMenu) {
      sibToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = sibMenu.style.display === "block";
        sibMenu.style.display = isOpen ? "none" : "block";
      });
      document.addEventListener("click", (e) => {
        if (!document.contains(sibMenu)) return;
        if (!sibMenu.contains(e.target) && e.target !== sibToggle) {
          sibMenu.style.display = "none";
        }
      });
    }
    root.querySelectorAll("[data-sib-att]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.dataset.sibAtt;
        if (nextId && authApi && authApi.setViewingAttemptId) {
          authApi.setViewingAttemptId(nextId);
          navigateTo(screenId);
        }
      });
    });

    // 2.4 Task Attempt History button (LeetCode-style Submissions switcher)
    const repHistoryBtn = root.querySelector("#ns-rep-history");
    if (repHistoryBtn) {
      let cachedTaskHist = taskHistory;
      if (!cachedTaskHist && authApi && authApi.isHttp && authApi.getTaskHistory) {
        authApi.getTaskHistory(reportTaskId).then((res) => {
          if (!document.contains(repHistoryBtn)) return;
          if (res && res.ok) {
            cachedTaskHist = res.history || [];
            const lbl = repHistoryBtn.querySelector("span");
            if (lbl) lbl.textContent = `История решений (${cachedTaskHist.length})`;
          }
        });
      }
      repHistoryBtn.addEventListener("click", () => {
        openTaskHistoryModal({
          taskId: reportTaskId,
          taskTitle: reportTaskTitle,
          currentAttemptId: (dbData && dbData.attempt && dbData.attempt.id) || null,
          initialHistory: cachedTaskHist,
          inWorkspace: false,
          onOpenAttemptReport: (nextAttId) => {
            if (nextAttId && authApi && authApi.setViewingAttemptId) {
              authApi.setViewingAttemptId(nextAttId);
              navigateTo(screenId);
            }
          }
        });
      });
    }

    // Distribution modal link
    root.querySelector("#ns-rep-dist").addEventListener("click", () => {
      if (enh().openOverlay) enh().openOverlay("114:12673");
    });

    // 4.3 Decision & Comments interactive bindings (real DB-backed when viewing a DB attempt!)
    if (is43) {
      const accBtn = root.querySelector("#ns-dec-accept");
      const rejBtn = root.querySelector("#ns-dec-reject");
      const reopenBtn = root.querySelector("#ns-dec-reopen");
      const chgBtn = root.querySelector("#ns-dec-change");
      const badge = root.querySelector("#ns-dec-badge");
      const revCb = root.querySelector("#ns-dec-reviewed");
      const noteInp = root.querySelector("#ns-dec-note");

      async function applyDecision(decisionType) {
        if (!isRealDbReport || !invInfo || !authApi || !authApi.submitDecision) {
          const s = (enh().getState && enh().getState()) || {};
          s.candidateDecisions = s.candidateDecisions || {};
          s.candidateDecisions[decKey] = decisionType === "rejected" ? "Отклонено" : "Принято";
          if (enh().persistState) enh().persistState();
          if (badge) { badge.className = "ns-pill ns-pill-positive"; badge.textContent = "✓ Принято"; }
          if (enh().showToast) enh().showToast("Оценка кандидата принята");
          return;
        }
        if (decisionType !== "reopen" && revCb && !revCb.checked) {
          if (enh().showToast) enh().showToast("Подтвердите, что путь решения и разбор просмотрены");
          return;
        }
        const res = await authApi.submitDecision(invInfo.id, {
          decision: decisionType,
          reviewedBeforeDecision: revCb ? revCb.checked : true,
          note: noteInp ? noteInp.value.trim() : ""
        });
        if (!res.ok) {
          if (enh().showToast) enh().showToast(res.error || "Не удалось сохранить решение");
          return;
        }
        if (enh().showToast) {
          enh().showToast(
            decisionType === "accepted_hire" ? "✓ Оценка принята и зафиксирована"
            : decisionType === "rejected" ? "Решение «Отклонён» зафиксировано"
            : "Блокировка снята — оценка открыта для правки"
          );
        }
        if (authApi.setViewingAttemptData) authApi.setViewingAttemptData(null);
        navigateTo(screenId);
      }

      if (accBtn) accBtn.addEventListener("click", () => applyDecision("accepted_hire"));
      if (rejBtn) rejBtn.addEventListener("click", () => applyDecision("rejected"));
      if (reopenBtn) reopenBtn.addEventListener("click", () => applyDecision("reopen"));
      if (chgBtn) {
        chgBtn.addEventListener("click", () => {
          if (enh().openReportMetricsModal) enh().openReportMetricsModal("manual");
          else if (enh().openOverlay) enh().openOverlay("114:12554");
        });
      }

      const addComm = root.querySelector("#ns-comm-add");
      const inpComm = root.querySelector("#ns-comm-inp");
      if (addComm && inpComm) {
        const submitComment = async () => {
          const txt = inpComm.value.trim();
          if (!txt) return;
          if (isRealDbReport && authApi && authApi.addAttemptComment) {
            addComm.disabled = true;
            const res = await authApi.addAttemptComment(dbData.attempt.id, txt);
            addComm.disabled = false;
            if (!res.ok) {
              if (enh().showToast) enh().showToast(res.error || "Ошибка сохранения комментария");
              return;
            }
            const c = res.comment;
            dbData.comments = dbData.comments || [];
            dbData.comments.push(c);
            const emptyEl = root.querySelector("#ns-comm-empty");
            if (emptyEl) emptyEl.remove();
            const row = document.createElement("div");
            row.style.cssText = "font-size:13px;line-height:1.45;";
            row.innerHTML = `<div><strong>${esc(c.authorName)}</strong> <span style="color:var(--t-text-faint);font-size:12px;">${esc(roleRu(c.authorRole))} · только что</span></div><div style="color:var(--t-text-muted);margin-top:2px;">${esc(c.body)}</div>`;
            root.querySelector("#ns-comm-list").appendChild(row);
            inpComm.value = "";
            const cnt = root.querySelector("#ns-comm-cnt");
            if (cnt) cnt.textContent = String(dbData.comments.length);
            if (enh().showToast) enh().showToast("Комментарий сохранён в базе");
            return;
          }
          const s = (enh().getState && enh().getState()) || {};
          s.candidateComments = s.candidateComments || {};
          s.candidateComments[screenId] = s.candidateComments[screenId] || [];
          s.candidateComments[screenId].push(txt);
          if (enh().persistState) enh().persistState();
          const row = document.createElement("div");
          row.style.cssText = "font-size:13px;line-height:1.45;";
          row.innerHTML = `<div><strong>Вы</strong> <span style="color:var(--t-text-faint);font-size:12px;">только что</span></div><div style="color:var(--t-text-muted);margin-top:2px;">${esc(txt)}</div>`;
          root.querySelector("#ns-comm-list").appendChild(row);
          inpComm.value = "";
          const cnt = root.querySelector("#ns-comm-cnt");
          if (cnt) cnt.textContent = String(2 + s.candidateComments[screenId].length);
          if (enh().showToast) enh().showToast("Комментарий добавлен");
        };
        addComm.addEventListener("click", submitComment);
        inpComm.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); submitComment(); }
        });
      }
    }

    // Bind "Настроить метрики (ИИ)" on both 2.4 and 4.3 reports (hide if locked)
    const editMetricsBtn = root.querySelector("#ns-rep-edit-metrics");
    if (editMetricsBtn) {
      if (isLocked) {
        editMetricsBtn.disabled = true;
        editMetricsBtn.title = "Оценка зафиксирована принятым решением команды";
        editMetricsBtn.style.opacity = "0.5";
      } else {
        editMetricsBtn.addEventListener("click", () => {
          if (enh().openReportMetricsModal) enh().openReportMetricsModal("metrics");
          else if (enh().openOverlay) enh().openOverlay("114:12554");
        });
      }
    }

    if (enh().mountReport) enh().mountReport(root, screenId);
    return root;
  }

  // =========================================================================
  // 2.3 / 2.5 / 3.5 IDE Workspace
  // (1:3955, 65:10492, 113:11214, 113:11354, 113:11532, 1:3329, 1:4039)
  // =========================================================================
  function renderWorkspace({ screenId, navigateTo }) {
    const isInterview = screenId === "1:4039";
    const isGuided = screenId === "113:11214" || screenId === "113:11354" || screenId === "113:11532" || screenId === "1:3329";
    const modeLabel = isInterview ? "режим собеседования" : isGuided ? "обучение с подсказками" : "тренировка";
    const finishName = isInterview ? "Кнопка / Сдать решение" : "Кнопка / Завершить";
    const finishText = isInterview ? "Сдать решение" : "Завершить";
    const backTarget = isInterview ? "1:2313" : "1:1872";
    const st = (enh().getState && enh().getState()) || {};
    const taskTitle = (st.wsTaskMeta && st.wsTaskMeta.title) || "Сервис заказов: дедупликация";
    const isDarkInit = document.getElementById("stage")?.classList.contains("theme-dark");

    const root = document.createElement("div");
    root.className = "ns-ws-root";
    root.dataset.mobPane = "dialog";
    root.innerHTML = `
      <header class="ns-ws-topbar ws-topbar">
        <div class="ns-ws-top-left">
          <button type="button" class="ns-ws-back" data-go="${esc(backTarget)}" title="Назад" aria-label="Назад">‹</button>
          <span class="ns-ws-title ft">${esc(taskTitle)}</span>
          <span class="ns-ws-mode-pill">${esc(modeLabel)}</span>
        </div>
        <div class="ns-ws-top-right">
          ${isInterview ? `<div class="ns-ws-timer" data-nm="Таймер"><span class="ft">3:00:00</span></div>` : `<button type="button" id="ns-ws-history-btn" class="th-ws-btn" title="История ваших прошлых решений по этой задаче">${HISTORY_ICON}<span class="th-ws-label">История</span><span id="ns-ws-history-cnt" class="th-ws-cnt" style="display:none;">0</span></button>`}
          <button type="button" class="ns-theme-btn" id="ns-ws-theme-btn" title="Переключить тему" aria-label="Переключить тему">${isDarkInit ? dash().ICONS.sun : dash().ICONS.moon}</button>
          <button type="button" class="ns-btn ns-btn-primary" data-nm="${esc(finishName)}">${esc(finishText)}</button>
        </div>
      </header>

      <div class="ns-ws-mob-tabs" role="tablist">
        <button type="button" class="ns-ws-mob-tab" data-mpane="cond">Условие</button>
        <button type="button" class="ns-ws-mob-tab active" data-mpane="dialog">Чат с ИИ</button>
        <button type="button" class="ns-ws-mob-tab" data-mpane="right">Код и тесты</button>
      </div>

      <div class="ns-ws-body">
        <div class="ns-ws-sheet">
          <section class="ns-ws-pane-cond" data-nm="Условие">
            <div class="ns-ws-pane-head">
              <strong class="ft" style="font-size:15.5px;">Условие</strong>
              <button type="button" data-nm="Кнопка / Свернуть" class="ns-link-action" style="padding:2px 6px;"><span class="ft">Свернуть</span></button>
            </div>
            <div class="ns-ws-cond-scroll" data-nm="Текст условия"></div>
          </section>

          <section class="ns-ws-pane-dialog" data-nm="Диалог">
            <div class="ns-ws-pane-head" style="padding:0;"></div>
            <div class="ns-ws-msg-scroll" data-nm="Сообщения"></div>
            <div data-nm="Запрос" style="position:relative;flex-shrink:0;"></div>
          </section>

          <section class="ns-ws-pane-right" data-nm="Файлы и тесты">
            <div style="flex-shrink:0;">
              <div class="ws-right-tabbar" data-nm="Вкладки">
                <button type="button" class="ws-right-tab" data-nm="Вкладка / Файлы"><span class="ft">Файлы</span></button>
                <button type="button" class="ws-right-tab active" data-nm="Вкладка / Тесты"><span class="ft">Тесты</span><span class="ft">14/22</span></button>
                <button type="button" class="ws-right-tab" data-nm="Вкладка / Журнал"><span class="ft">Журнал</span><span class="ft">0</span></button>
              </div>
            </div>
            <div class="ns-ws-tab-body" data-nm="Содержимое вкладки"></div>
            <div data-nm="Запуски" style="position:relative;flex-shrink:0;">
              <span class="ft">Запусков: 0</span>
              <button type="button" class="ns-btn ns-btn-outline" data-nm="Кнопка / Запустить тесты">Запустить тесты</button>
            </div>
          </section>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-go]").forEach((b) => {
      b.addEventListener("click", () => navigateTo(b.dataset.go));
    });

    root.querySelectorAll("[data-mpane]").forEach((b) => {
      b.addEventListener("click", () => {
        root.dataset.mobPane = b.dataset.mpane;
        root.querySelectorAll("[data-mpane]").forEach((x) => x.classList.toggle("active", x.dataset.mpane === b.dataset.mpane));
      });
    });

    // Light / Dark theme toggle in IDE topbar
    const wsThemeBtn = root.querySelector("#ns-ws-theme-btn");
    if (wsThemeBtn) {
      wsThemeBtn.addEventListener("click", () => {
        const stg = document.getElementById("stage");
        const nextDark = !stg?.classList.contains("theme-dark");
        const s = (enh().getState && enh().getState()) || {};
        s.themeMode = nextDark ? "dark" : "light";
        if (enh().persistState) enh().persistState();
        if (enh().applyTheme) enh().applyTheme(nextDark);
        else {
          stg?.classList.toggle("theme-dark", nextDark);
          document.body.classList.toggle("page-dark", nextDark);
        }
        wsThemeBtn.innerHTML = nextDark ? dash().ICONS.sun : dash().ICONS.moon;
        if (enh().showToast) enh().showToast("Тема: " + (nextDark ? "Тёмная" : "Светлая"));
      });
    }

    // Finish / Submit click handler -> opens existing confirmation modal
    const finBtn = root.querySelector(`[data-nm="${finishName}"]`);
    if (finBtn) {
      finBtn.addEventListener("click", () => {
        if (enh().openOverlay) enh().openOverlay(isInterview ? "1:4128" : "1:4110");
      });
    }

    if (enh().mountWorkspace) enh().mountWorkspace(root, screenId);
    const restartBtn = root.querySelector("#ws-restart-task-btn");
    const topRight = root.querySelector(".ns-ws-top-right");
    if (restartBtn && topRight) topRight.appendChild(restartBtn);

    // LeetCode-style Task History button inside Training/Guided IDE (strictly hidden in Interview)
    const wsHistBtn = root.querySelector("#ns-ws-history-btn");
    const wsHistCnt = root.querySelector("#ns-ws-history-cnt");
    if (wsHistBtn && !isInterview) {
      const authApi = window.__APP_AUTH__;
      const refreshWsHistoryBadge = (tidOverride) => {
        const curTid = tidOverride || (enh().getActiveTaskId && enh().getActiveTaskId()) || "orders_dedupe";
        if (!authApi || !authApi.isHttp || !authApi.getTaskHistory) return;
        const cached = authApi.getCachedTaskHistory && authApi.getCachedTaskHistory(curTid);
        if (cached && wsHistCnt) {
          wsHistCnt.textContent = String(cached.totalCount || 0);
          wsHistCnt.style.display = cached.totalCount > 0 ? "inline-flex" : "none";
        }
        authApi.getTaskHistory(curTid).then((res) => {
          if (!document.contains(wsHistBtn) || !wsHistCnt) return;
          if (res && res.ok) {
            wsHistCnt.textContent = String(res.totalCount || 0);
            wsHistCnt.style.display = res.totalCount > 0 ? "inline-flex" : "none";
          }
        });
      };
      root.__refreshWsHistoryBadge = refreshWsHistoryBadge;
      refreshWsHistoryBadge();

      wsHistBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const curSt = (enh().getState && enh().getState()) || {};
        const curTid = curSt.wsTaskId || (enh().getActiveTaskId && enh().getActiveTaskId()) || "orders_dedupe";
        const curTitle = (curSt.wsTaskMeta && curSt.wsTaskMeta.title) || taskTitle;
        openTaskHistoryModal({
          taskId: curTid,
          taskTitle: curTitle,
          currentAttemptId: null,
          inWorkspace: true,
          onLoadCodeToWorkspace: (codeTxt, summary) => {
            if (enh().applyCodeToWorkspace) {
              enh().applyCodeToWorkspace(codeTxt, summary);
            }
          },
          onOpenAttemptReport: (attId) => {
            if (attId && authApi && authApi.setViewingAttemptId) {
              authApi.setViewingAttemptId(attId);
              navigateTo("1:2542");
            }
          }
        });
      });
    }
    return root;
  }

  // =========================================================================
  // Register ALL Package 4 Screen IDs (including all dark & variant IDs!)
  // =========================================================================
  window.__NATIVE_SCREENS__ = window.__NATIVE_SCREENS__ || {};
  const reg = (ids, fn) => ids.forEach((id) => { window.__NATIVE_SCREENS__[id] = fn; });

  reg(["1:5537", "25:6871", "25:6962"], renderRubricBuilder);
  reg(["65:8652"], renderComparison);
  reg(["1:2542", "99:15900", "99:14307", "99:16164", "1:4757", "65:10840", "25:3577", "25:3851"], renderReport);
  reg(["1:3955", "65:10492", "113:11214", "113:11354", "113:11532", "1:3329", "1:4039"], renderWorkspace);
})();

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
  // 4.5 Сравнение кандидатов (65:8652)
  // =========================================================================
  function renderComparison({ navigateTo }) {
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

  // =========================================================================
  // 2.4 Разбор попытки & 4.3 Отчёт по кандидату
  // (1:2542, 99:15900, 99:14307, 99:16164, 1:4757, 65:10840, 25:3577, 25:3851)
  // =========================================================================
  function renderReport({ screenId, navigateTo }) {
    const is43 = screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851";
    const isCodeTab = screenId === "99:14307" || screenId === "99:16164";
    const effId = isCodeTab ? "1:2542" : screenId;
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
    const cm = candMetaMap[screenId] || {
      name: "Разбор попытки",
      sub: (st.wsTaskMeta && st.wsTaskMeta.title) || "Сервис заказов: дедупликация",
      pct: "Лучше, чем 64% из 3 572 решивших →"
    };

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
    const pCfg = pathConfigByScreen[screenId === "65:10840" ? "1:4757" : screenId] || {
      sub: "6 шагов · 1 отличие от эталона",
      steps: [
        { t: "2 мин", ok: true, title: "Запрос к ИИ" },
        { t: "6 мин", ok: false, title: "Вставили код без проверки", desc: "По эталону здесь сначала проверка ответа: запуск тестов или пример руками." },
        { t: "8 мин", ok: true, title: "Запуск тестов: 14 из 22" },
        { t: "11 мин", ok: true, title: "Уточнили запрос по причине падения" },
        { t: "15 мин", ok: true, title: "Ручная проверка на примере" },
        { t: "19 мин", ok: true, title: "Тесты 22 из 22, сдача" }
      ]
    };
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
    const curDec = (st.candidateDecisions && st.candidateDecisions[decKey]) || "";
    const savedComments = (st.candidateComments && st.candidateComments[screenId]) || [];

    const asideHtml = is43 ? `
      <aside class="ns-report-aside">
        <div class="ns-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
            <strong style="font-size:15.5px;">Ваше решение</strong>
            <span id="ns-dec-badge" class="ns-pill ${curDec ? "ns-pill-positive" : "ns-pill-warning"}">
              ${curDec ? `✓ ${esc(curDec)}` : "• Ожидает"}
            </span>
          </div>
          <label class="ns-check-row" style="margin-bottom:14px;">
            <input type="checkbox" id="ns-dec-reviewed" checked />
            <span>Путь и разбор по навыкам просмотрены</span>
          </label>
          <button type="button" id="ns-dec-accept" class="ns-btn ns-btn-primary ns-btn-block">Принять оценку</button>
          <button type="button" id="ns-dec-change" class="ns-btn ns-btn-block" style="margin-top:8px;border:1px solid var(--t-border-default);background:var(--t-bg-raised);color:var(--t-text-primary);">Изменить оценку</button>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--t-border-rule);">
            <button type="button" class="ns-link-back" style="margin-bottom:0;color:var(--t-text-primary);" data-go="65:8652">
              ${dash().ICONS.compare}<span>Сравнить с другими</span>
            </button>
          </div>
        </div>

        <div class="ns-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <strong style="font-size:15.5px;">Комментарии</strong>
            <span id="ns-comm-cnt" style="font-size:12.5px;color:var(--t-text-faint);">${2 + savedComments.length}</span>
          </div>
          <div id="ns-comm-list" style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px;">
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
          </div>
          <div style="display:flex;gap:6px;">
            <input id="ns-comm-inp" class="ns-input" style="height:36px;font-size:13px;" placeholder="Добавить заметку..." />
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
              ${!is43 ? `<div class="ns-head-actions"><button type="button" data-nm="Кнопка / Решить заново" class="ns-btn ns-btn-outline">Решить заново</button></div>` : ""}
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
                      <button type="button" id="ns-rep-edit-metrics" class="rb-btn-outline" style="font-size:12.5px;padding:6px 12px;">Настроить метрики (ИИ)</button>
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

    // Distribution modal link
    root.querySelector("#ns-rep-dist").addEventListener("click", () => {
      if (enh().openOverlay) enh().openOverlay("114:12673");
    });

    // 4.3 Decision & Comments interactive bindings
    if (is43) {
      const accBtn = root.querySelector("#ns-dec-accept");
      const chgBtn = root.querySelector("#ns-dec-change");
      const badge = root.querySelector("#ns-dec-badge");
      if (accBtn) {
        accBtn.addEventListener("click", () => {
          const s = (enh().getState && enh().getState()) || {};
          s.candidateDecisions = s.candidateDecisions || {};
          s.candidateDecisions[decKey] = "Принято";
          if (enh().persistState) enh().persistState();
          if (badge) { badge.className = "ns-pill ns-pill-positive"; badge.textContent = "✓ Принято"; }
          if (enh().showToast) enh().showToast("Оценка кандидата принята");
        });
      }
      if (chgBtn) {
        chgBtn.addEventListener("click", () => {
          if (enh().openReportMetricsModal) enh().openReportMetricsModal("manual");
          else if (enh().openOverlay) enh().openOverlay("114:12554");
        });
      }
      const addComm = root.querySelector("#ns-comm-add");
      const inpComm = root.querySelector("#ns-comm-inp");
      if (addComm && inpComm) {
        addComm.addEventListener("click", () => {
          const txt = inpComm.value.trim();
          if (!txt) return;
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
        });
      }
    }

    // Bind "Настроить метрики (ИИ)" on both 2.4 and 4.3 reports
    const editMetricsBtn = root.querySelector("#ns-rep-edit-metrics");
    if (editMetricsBtn) {
      editMetricsBtn.addEventListener("click", () => {
        if (enh().openReportMetricsModal) enh().openReportMetricsModal("metrics");
        else if (enh().openOverlay) enh().openOverlay("114:12554");
      });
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
          ${isInterview ? `<div class="ns-ws-timer" data-nm="Таймер"><span class="ft">3:00:00</span></div>` : ""}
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

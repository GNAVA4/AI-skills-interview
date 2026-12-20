/* ==========================================================================
   native-screens.js — 1-to-1 Native HTML/CSS Screen Renderers
   Zero Figma .fn/.ft coordinates, 100% parity with original design & enhancements.js
   ========================================================================== */

(function () {
  const BRAND_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--t-data-accent)" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="17" r="2.2" fill="var(--t-data-accent)"/><circle cx="12" cy="7" r="2.2" fill="var(--t-data-accent)"/><circle cx="19" cy="15" r="2.2" fill="var(--t-data-accent)"/><path d="M6.4 15.2L10.8 8.8M13.4 8.8L17.6 13.4"/></svg>`;
  const MOON_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 9.5A5.2 5.2 0 0 1 6.5 3a5.2 5.2 0 1 0 6.5 6.5z"/></svg>`;
  const SUN_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1"/></svg>`;
  const EYE_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4z"/><circle cx="8" cy="8" r="1.8"/></svg>`;
  const SEARCH_SVG = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M13.5 13.5l-3-3"/></svg>`;
  const GITHUB_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>`;
  const YANDEX_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10.5" fill="#FC3F1D"/><path d="M13.3 7.1h-.9c-1.5 0-2.3.8-2.3 2 0 1.4.6 2 1.9 2.9l1 .7-3 4.4H8l2.6-3.9c-1.5-1.1-2.4-2.1-2.4-4 0-2.3 1.6-3.8 4.2-3.8H15V17h-1.7V7.1z" fill="#fff"/></svg>`;

  const TASK_SPECS = {
    orders_dedupe: {
      title: "Сервис заказов: дедупликация",
      meta: "Бэкенд · средняя · 2 файла · около 1 часа · 12 автотестов",
      diff: "Средняя",
      summary: "В проекте orders-service из-за ретраев клиента приходят дубликаты заказов.",
      desc: "Дубликат: совпадают user_id, sku и время создания до минуты (created_at — ISO-8601 UTC). Остаётся первый заказ, исходный порядок и API не меняются.",
      files: "orders/dedupe.py (редактируемый)\ntests/test_dedupe.py (12 unit-тестов)",
      tests: "12 видимых автотестов: повторы, одинаковая минута, граница 59→00, порядок, пустой список, не-мутация входа",
      constraints: "Только стандартная библиотека Python. Сигнатуру deduplicate_orders(orders) менять нельзя",
      tags: ["Временные окна", "Сложность O(n)", "Сохранение контракта API"],
      checks: [
        "Реализацию дедупликации по <strong>составному ключу и временному окну (до минуты)</strong>",
        "Обработку <strong>формата времени с секундами и границы минут (<code>:59</code> → <code>:00</code>)</strong>",
        "Сохранение <strong>исходного порядка элементов</strong> и payload первого заказа",
        "Соблюдение <strong>обратной совместимости API</strong> и запрет мутации входного списка",
        "Достижение <strong>линейной сложности O(n)</strong> на батчах из 10 000+ записей",
        "Проверку сгенерированного ИИ кода на <strong>edge-cases до вставки в файл</strong>"
      ]
    },
    data_cleaning: {
      title: "Очистка датасета заказов",
      meta: "Данные и ML · средняя · ноутбук и 2 файла · около 1 часа · 10 автотестов",
      diff: "Средняя",
      summary: "В выгрузке заказов сломаны форматы дат, валют и присутствуют отрицательные цены и дубли.",
      desc: "Постройте воспроизводимый пайплайн очистки без потери валидных записей, приведите даты к UTC и сохраните схему.",
      files: "pipeline/clean.py (редактируемый)\ntests/test_clean.py (10 автотестов)",
      tests: "10 автотестов: пропуски, выбросы, формат валют, сохранение схемы и детерминизм",
      constraints: "Pandas / стандартная библиотека Python. Нельзя удалять строки с валидным nullable promo_code.",
      tags: ["Data Cleaning", "Pandas", "Edge cases"],
      checks: [
        "Корректную <strong>нормализацию дат и валютных сумм</strong>",
        "Разделение <strong>критических и допустимых пропусков (NaN)</strong>",
        "Проверку на <strong>искажение распределений и утечку</strong> после очистки"
      ]
    },
    ml_leakage_cv: {
      title: "Утечка признаков в модели",
      meta: "Данные и ML · сложная · ноутбук и 4 файла · около 3 часов · 3 smoke + 10 скрытых",
      diff: "Сложная",
      summary: "Модель оттока показывает ROC-AUC 0.98 на кросс-валидации, но 0.61 в продакшене.",
      desc: "Найдите все источники data leakage (target encoding до сплита, временная утечка, скейлер на всём датасете) и перестройте валидацию.",
      files: "ml/train.py (редактируемый)\ntests/test_cv.py (3 smoke + 10 скрытых)",
      tests: "3 smoke-теста + 10 скрытых проверок на отсутствие утечки и воспроизводимость",
      constraints: "Fit препроцессинга строго внутри фолда. Фиксированный random_state.",
      tags: ["ML", "Data Leakage", "Cross-Validation"],
      checks: [
        "Обнаружение <strong>target leakage и fit_transform до split</strong>",
        "Переход на корректную <strong>временную/групповую валидацию</strong>",
        "Сравнение <strong>честного скора до и после исправления</strong>"
      ]
    },
    django_prod_500: {
      title: "Прод упал с 500: инцидент Django + PostgreSQL",
      meta: "Бэкенд · сложная · 7 файлов · около 3 часов · 3 smoke + 10 скрытых",
      diff: "Сложная",
      summary: "После ночного релиза API заказов возвращает 500 и смешивает данные между тенантами.",
      desc: "Разберите логи PostgreSQL и стектрейсы Django, найдите 3 независимых причины (упавшая миграция, приоритет AND/OR, SQLi / NULL-агрегат) и исправьте без даунтайма.",
      files: "logs/postgres_prod.log (только чтение)\nbilling/views.py (редактируемый)\ntests/test_incident.py",
      tests: "3 smoke-теста + 10 скрытых тестов на изоляцию тенантов и SQL-безопасность",
      constraints: "Запрещены raw f-string SQL. Миграция должна быть безопасной для 42M строк.",
      tags: ["Django", "PostgreSQL", "Incident", "Security"],
      checks: [
        "Диагностику <strong>первопричин по логам</strong> до генерации кода",
        "Устранение <strong>SQL-инъекции и утечки между тенантами</strong>",
        "Безопасную обработку <strong>NULL и совместимость со схемой БД</strong>"
      ]
    },
    wallet_concurrency: {
      title: "Гонки и утечки в Django-кошельке",
      meta: "Бэкенд · сложная · 4 файла · около 2 часов · 4 smoke + 8 скрытых",
      diff: "Сложная",
      summary: "При высокой нагрузке в платёжном модуле теряются деньги, баланс уходит в минус, а встречные переводы ловят deadlock.",
      desc: "Устраните TOCTOU race conditions, deadlock при A↔B переводах, двойные списания (idempotency_key + 409), float-дрейф без LedgerEntry, hold/capture/release и зависшие pending-транзакции.",
      files: "wallet/operations.py (редактируемый)\nwallet/models.py (только чтение)\nlogs/wallet_prod.log\ntests/test_operations.py",
      tests: "4 smoke-теста + 8 скрытых тестов (20 параллельных потоков, deadlock A↔B, idempotency/409, Decimal/Ledger, hold/capture)",
      constraints: "Только Django ORM фасад (wallet/models.py) и stdlib. Контракт process_transaction менять нельзя.",
      tags: ["Django", "Concurrency", "Deadlock", "Idempotency"],
      checks: [
        "Потокобезопасность <strong>select_for_update + порядок блокировки</strong> (20 потоков без deadlock)",
        "Идемпотентность <strong>idempotency_key с защитой 409 Conflict</strong>",
        "Точность <strong>Decimal + LedgerEntry и hold/capture/release</strong>"
      ]
    },
    demand_forecast: {
      title: "Прогноз спроса в Магнит Косметик",
      meta: "Данные и ML · сложная · 4 файла · около 2 часов · 3 smoke + 7 скрытых",
      diff: "Сложная",
      summary: "Модель прогноза спроса показывает R² = 0.92, но склады пустые, залеживается неликвид, а после промо модель «сходит с ума».",
      desc: "Устраните спираль stockout (censored demand), пост-промо перепрогноз, утечку в случайной валидации, замените R² на асимметричную бизнес-метрику и добавьте cold-start + MOQ.",
      files: "analytics/demand_forecast.py (редактируемый)\nanalytics/features.py (только чтение)\nlogs/inventory_audit.log\ntests/test_forecast.py",
      tests: "3 smoke-теста + 7 скрытых тестов (stockout, пост-промо, walk-forward CV, асимметричный бизнес-лосс, cold-start, MOQ)",
      constraints: "Только стандартная библиотека Python. Контракт forecast_demand(stores_df, sku_df, promo_calendar, horizon_days=14) менять нельзя.",
      tags: ["Time Series", "Retail ML", "Censored Demand", "Business Metrics"],
      checks: [
        "Восстановление <strong>цензурированного спроса при stockout</strong>",
        "Декомпозицию <strong>baseline vs promo_lift и пост-промо спад</strong>",
        "Строгую <strong>walk-forward валидацию и асимметричную бизнес-метрику</strong> вместо R²"
      ]
    }
  };

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function makeShell({ showAuthBtns = false, bodyHtml, navigateTo }) {
    const root = document.createElement("div");
    root.className = "ns-root";
    const isDark = document.getElementById("stage")?.classList.contains("theme-dark");
    root.innerHTML = `
      <header class="ns-topbar">
        <div class="ns-topbar-inner">
          <button type="button" class="ns-brand" data-go="1:1246">
            ${BRAND_SVG}
            <span>Контест по промптингу</span>
          </button>
          <div class="ns-topbar-actions">
            <button type="button" class="ns-theme-btn" data-ns-theme title="Сменить тему" aria-label="Сменить тему">${isDark ? SUN_SVG : MOON_SVG}</button>
            ${showAuthBtns ? `
              <button type="button" class="ns-btn ns-btn-outline" data-go="1:1424">Войти</button>
              <button type="button" class="ns-btn ns-btn-primary" data-go="1:1480">Создать аккаунт</button>
            ` : ""}
          </div>
        </div>
      </header>
      <div class="ns-body">${bodyHtml}</div>
    `;

    root.querySelectorAll("[data-go]").forEach((b) => {
      b.addEventListener("click", () => navigateTo(b.dataset.go));
    });
    const themeBtn = root.querySelector("[data-ns-theme]");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const st = document.getElementById("stage");
        const nextDark = !st.classList.contains("theme-dark");
        st.classList.toggle("theme-dark", nextDark);
        document.body.classList.toggle("page-dark", nextDark);
        try { localStorage.setItem("proto_theme_v1", nextDark ? "dark" : "light"); } catch (_) {}
        themeBtn.innerHTML = nextDark ? SUN_SVG : MOON_SVG;
      });
    }
    return root;
  }

  function bindOAuth(root, navigateTo) {
    root.querySelectorAll("[data-oauth]").forEach((b) => {
      b.addEventListener("click", () => navigateTo("1:1671"));
    });
  }

  // === 1.1 Guest Catalog (1:1246) ===
  function renderGuestCatalog({ navigateTo }) {
    const tasks = [
      { id: "data_cleaning", title: "Очистка датасета заказов", track: "Данные и ML", meta: "Данные и ML · ноутбук и 2 файла · 1 ч", diff: "Средняя" },
      { id: "orders_dedupe", title: "Сервис заказов: дедупликация", track: "Бэкенд", meta: "Бэкенд · 6 файлов · 3 ч", diff: "Средняя" },
      { id: "ml_leakage_cv", title: "Утечка признаков в модели", track: "Данные и ML", meta: "Данные и ML · ноутбук и 4 файла · 3 ч", diff: "Сложная" },
      { id: "django_prod_500", title: "Прод упал с 500: инцидент Django + PostgreSQL", track: "Бэкенд", meta: "Бэкенд · 7 файлов · 3 smoke + 10 скрытых", diff: "Сложная" },
      { id: "wallet_concurrency", title: "Гонки и утечки в Django-кошельке", track: "Бэкенд", meta: "Бэкенд · 4 файла · 4 smoke + 8 скрытых", diff: "Сложная" },
      { id: "demand_forecast", title: "Прогноз спроса в Магнит Косметик", track: "Данные и ML", meta: "Данные и ML · 4 файла · 3 smoke + 7 скрытых", diff: "Сложная" }
    ];

    const root = makeShell({
      showAuthBtns: true,
      navigateTo,
      bodyHtml: `
        <div class="ns-catalog-wrap">
          <div class="ns-hero">
            <div>
              <h1 class="ns-hero-title">Тренируйтесь работать с ИИ на реальных задачах</h1>
              <p class="ns-hero-sub">Проекты из нескольких файлов и ИИ-помощник рядом. После задачи вы видите свой путь решения рядом с эталонным.</p>
            </div>
            <div class="ns-invite-box">
              <div class="ns-label">Код приглашения от компании</div>
              <div class="ns-invite-row">
                <input id="ns-inv-code" class="ns-input" style="width:186px;" value="K7-4FQ" placeholder="K7-4FQ" />
                <button id="ns-inv-go" type="button" class="ns-btn ns-btn-outline" style="height:44px;padding:0 22px;">Принять</button>
              </div>
            </div>
          </div>

          <h2 style="margin:0;font-size:18px;font-weight:600;">Каталог задач</h2>

          <div class="ns-filter-row">
            <div class="ns-pill-search">
              ${SEARCH_SVG}
              <input id="ns-gc-q" placeholder="Название задачи" />
            </div>
            <select id="ns-gc-diff" class="ns-select">
              <option value="all">Любая сложность</option>
              <option value="Средняя">Средняя</option>
              <option value="Сложная">Сложная</option>
            </select>
            <select id="ns-gc-track" class="ns-select">
              <option value="all">Все направления (${tasks.length})</option>
              <option value="Бэкенд">Бэкенд</option>
              <option value="Данные и ML">Данные и ML</option>
            </select>
            <span id="ns-gc-cnt" style="margin-left:auto;font-size:13px;color:var(--t-text-faint);">${tasks.length} задачи</span>
          </div>

          <div class="ns-table-head">
            <span>Задача</span>
            <span>Сложность</span>
          </div>
          <div id="ns-gc-list"></div>
        </div>
      `
    });

    const listEl = root.querySelector("#ns-gc-list");
    const cntEl = root.querySelector("#ns-gc-cnt");
    function drawList() {
      const q = root.querySelector("#ns-gc-q").value.trim().toLowerCase();
      const diff = root.querySelector("#ns-gc-diff").value;
      const track = root.querySelector("#ns-gc-track").value;
      const filtered = tasks.filter((t) => {
        if (diff !== "all" && t.diff !== diff) return false;
        if (track !== "all" && t.track !== track) return false;
        if (q && !`${t.title} ${t.meta}`.toLowerCase().includes(q)) return false;
        return true;
      });
      cntEl.textContent = `${filtered.length} ${filtered.length === 1 ? "задача" : filtered.length < 5 ? "задачи" : "задач"}`;
      listEl.innerHTML = filtered.length
        ? filtered.map((t) => `
            <div class="ns-task-row" data-tid="${esc(t.id)}">
              <div>
                <div class="ns-task-title">${esc(t.title)}</div>
                <div class="ns-task-meta">${esc(t.meta)}</div>
              </div>
              <div class="ns-task-diff">${esc(t.diff)}</div>
            </div>
          `).join("")
        : `<div style="padding:28px;text-align:center;color:var(--t-text-muted);">По вашему запросу задач не найдено</div>`;
      listEl.querySelectorAll("[data-tid]").forEach((row) => {
        row.addEventListener("click", () => {
          if (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.selectTaskId) {
            window.__PROTO_ENHANCE__.selectTaskId(row.dataset.tid);
          }
          navigateTo("1:1371");
        });
      });
    }

    root.querySelector("#ns-gc-q").addEventListener("input", drawList);
    root.querySelector("#ns-gc-diff").addEventListener("change", drawList);
    root.querySelector("#ns-gc-track").addEventListener("change", drawList);
    root.querySelector("#ns-inv-go").addEventListener("click", () => navigateTo("1:1612"));
    drawList();
    return root;
  }

  // === 1.2 Guest Task Condition (1:1371) — 1-to-1 2-column layout + dynamic active task ===
  function renderGuestTask({ navigateTo }) {
    const activeId = (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.getActiveTaskId)
      ? window.__PROTO_ENHANCE__.getActiveTaskId()
      : "orders_dedupe";
    const t = TASK_SPECS[activeId] || TASK_SPECS.orders_dedupe;

    const root = makeShell({
      showAuthBtns: true,
      navigateTo,
      bodyHtml: `
        <div class="ns-cond-grid">
          <div>
            <button type="button" class="ns-link-back" style="color:var(--t-text-muted);margin-bottom:14px;" data-go="1:1246">‹ Все задачи</button>
            <h1 class="ns-auth-title" style="margin-bottom:6px;">${esc(t.title)}</h1>
            <div style="font-size:13.5px;color:var(--t-text-muted);margin-bottom:20px;">${esc(t.meta)}</div>

            <p style="margin:0 0 12px;font-size:15px;line-height:1.55;">${esc(t.summary)}</p>
            <p style="margin:0 0 22px;font-size:14.5px;line-height:1.55;color:var(--t-text-muted);">${esc(t.desc)}</p>

            <div class="ns-kv-list">
              <div class="ns-kv-row"><span class="ns-kv-key">Файлы проекта</span><span style="font-family:'IBM Plex Mono',monospace;font-size:13px;white-space:pre-line;">${esc(t.files)}</span></div>
              <div class="ns-kv-row"><span class="ns-kv-key">Тесты</span><span>${esc(t.tests)}</span></div>
              <div class="ns-kv-row"><span class="ns-kv-key">Ограничения</span><span>${esc(t.constraints)}</span></div>
            </div>

            <div class="ns-checks-card">
              <div class="ns-checks-head">
                <span style="font-weight:600;font-size:14px;">Что проверяет эта задача</span>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${t.tags.map((tag) => `<span style="padding:3px 9px;border-radius:6px;font-size:12px;background:var(--t-bg-sheet);border:1px solid var(--t-border-default);color:var(--t-text-muted);">${esc(tag)}</span>`).join("")}
                </div>
              </div>
              <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:7px;font-size:13.5px;line-height:1.45;color:var(--t-text-primary);">
                ${t.checks.map((c) => `<li>${c}</li>`).join("")}
              </ul>
            </div>
            <div id="ns-guest-rubric-slot" style="margin-top:16px;"></div>
          </div>

          <aside class="ns-cta-card">
            <h2 style="margin:0 0 8px;font-size:17px;font-weight:600;">Решить задачу</h2>
            <p style="margin:0 0 16px;font-size:13.5px;color:var(--t-text-muted);">Решить задачу можно после регистрации.</p>
            <button type="button" class="ns-btn ns-btn-primary ns-btn-block" data-go="1:1480">Зарегистрироваться</button>
            <div class="ns-auth-foot" style="text-align:center;margin-top:12px;font-size:13px;">
              Уже есть аккаунт? <button type="button" style="color:var(--t-text-link);" data-go="1:1424">Войти</button>
            </div>
            <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--t-border-rule);display:flex;flex-direction:column;gap:9px;font-size:13.5px;">
              <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Таймер</span><strong>Нет</strong></div>
              <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Подсказки</span><strong>3, без штрафа</strong></div>
              <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Сложность</span><strong>${esc(t.diff)}</strong></div>
            </div>
          </aside>
        </div>
      `
    });
    const rubSlot = root.querySelector("#ns-guest-rubric-slot");
    if (rubSlot && window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.mountTaskRubricCard) {
      window.__PROTO_ENHANCE__.mountTaskRubricCard(rubSlot, activeId);
    }
    return root;
  }

  // === 1.3 Login (1:1424) — 1-to-1 with Почта / Код приглашения tabs + Eye + OAuth ===
  function renderLogin({ navigateTo }) {
    let tab = "email";
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <h1 class="ns-auth-title">Вход</h1>
          <div class="ns-tabs">
            <button type="button" class="ns-tab active" data-ltab="email">Почта</button>
            <button type="button" class="ns-tab" data-ltab="code">Код приглашения</button>
          </div>

          <form id="ns-login-email" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Почта</label>
              <input type="email" class="ns-input" placeholder="name@mail.ru" value="a.volkov@company.ru" required />
            </div>
            <div class="ns-field">
              <div class="ns-label-row">
                <label class="ns-label">Пароль</label>
                <button type="button" class="ns-text-link" style="font-size:13px;" data-go="1:1581">Забыли пароль?</button>
              </div>
              <div class="ns-input-wrap">
                <input id="ns-lg-pass" type="password" class="ns-input" style="padding-right:42px;" value="••••••••" required />
                <button type="button" id="ns-lg-eye" class="ns-input-eye" aria-label="Показать пароль">${EYE_SVG}</button>
              </div>
            </div>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Войти</button>
          </form>

          <form id="ns-login-code" style="display:none;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Код приглашения от компании</label>
              <input class="ns-input" placeholder="K7-4FQ" value="K7-4FQ" required />
            </div>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block">Принять приглашение</button>
          </form>

          <div class="ns-oauth-div">или войти через</div>
          <div class="ns-oauth-row">
            <button type="button" class="ns-oauth-btn" data-oauth="github" title="Войти через GitHub">${GITHUB_SVG}</button>
            <button type="button" class="ns-oauth-btn" data-oauth="yandex" title="Войти через Яндекс">${YANDEX_SVG}</button>
          </div>
          <div class="ns-auth-foot">Нет аккаунта? <button type="button" data-go="1:1480">Создать</button></div>
        </div>
      `
    });

    root.querySelectorAll("[data-ltab]").forEach((b) => {
      b.addEventListener("click", () => {
        tab = b.dataset.ltab;
        root.querySelectorAll("[data-ltab]").forEach((x) => x.classList.toggle("active", x === b));
        root.querySelector("#ns-login-email").style.display = tab === "email" ? "flex" : "none";
        root.querySelector("#ns-login-code").style.display = tab === "code" ? "flex" : "none";
      });
    });
    root.querySelector("#ns-lg-eye").addEventListener("click", () => {
      const inp = root.querySelector("#ns-lg-pass");
      inp.type = inp.type === "password" ? "text" : "password";
    });
    root.querySelector("#ns-login-email").addEventListener("submit", (e) => { e.preventDefault(); navigateTo("1:1671"); });
    root.querySelector("#ns-login-code").addEventListener("submit", (e) => { e.preventDefault(); navigateTo("1:1612"); });
    bindOAuth(root, navigateTo);
    return root;
  }

  // === 1.4a Register Step 1 (1:1480) ===
  function renderRegister1({ navigateTo }) {
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <div class="ns-auth-step">Шаг 1 из 2</div>
          <h1 class="ns-auth-title">Создайте аккаунт</h1>
          <form id="ns-reg1" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Имя и фамилия</label>
              <input class="ns-input" placeholder="Алексей Волков" value="Алексей Волков" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Почта</label>
              <input type="email" class="ns-input" placeholder="name@mail.ru" value="a.volkov@company.ru" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Пароль</label>
              <input type="password" class="ns-input" placeholder="Не меньше 8 символов" value="password123" required />
            </div>
            <label class="ns-check-row">
              <input type="checkbox" checked required />
              <span>Принимаю условия сервиса и политику обработки данных</span>
            </label>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Продолжить</button>
          </form>

          <div class="ns-oauth-div">или войти через</div>
          <div class="ns-oauth-row">
            <button type="button" class="ns-oauth-btn" data-oauth="github" title="Войти через GitHub">${GITHUB_SVG}</button>
            <button type="button" class="ns-oauth-btn" data-oauth="yandex" title="Войти через Яндекс">${YANDEX_SVG}</button>
          </div>
          <div class="ns-auth-foot">Уже есть аккаунт? <button type="button" data-go="1:1424">Войти</button></div>
        </div>
      `
    });
    root.querySelector("#ns-reg1").addEventListener("submit", (e) => { e.preventDefault(); navigateTo("1:1534"); });
    bindOAuth(root, navigateTo);
    return root;
  }

  // === 1.4b Register Step 2 (1:1534) ===
  function renderRegister2({ navigateTo }) {
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <div class="ns-auth-step">Шаг 2 из 2</div>
          <h1 class="ns-auth-title">Что вы хотите делать?</h1>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <label class="ns-role-card active">
              <input type="checkbox" checked data-rcard />
              <div>
                <div style="font-weight:600;margin-bottom:3px;">Тренироваться</div>
                <div class="ns-hint" style="font-size:13.5px;">Задачи с подсказками и разбором</div>
              </div>
            </label>
            <label class="ns-role-card">
              <input type="checkbox" data-rcard />
              <div>
                <div style="font-weight:600;margin-bottom:3px;">Нанимать</div>
                <div class="ns-hint" style="font-size:13.5px;">Приглашать кандидатов и читать отчёты</div>
              </div>
            </label>
          </div>
          <button type="button" id="ns-reg2-go" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:20px;">Создать аккаунт</button>
          <div class="ns-hint" style="margin-top:8px;">Дальше: каталог задач</div>
          <button type="button" class="ns-link-back" style="margin-top:20px;color:var(--t-text-muted);" data-go="1:1480">‹ Назад</button>
        </div>
      `
    });
    root.querySelectorAll("[data-rcard]").forEach((chk) => {
      chk.addEventListener("change", () => chk.closest(".ns-role-card").classList.toggle("active", chk.checked));
    });
    root.querySelector("#ns-reg2-go").addEventListener("click", () => navigateTo("1:1671"));
    return root;
  }

  // === 1.5 Forgot Password (1:1581) — exact copy & layout ===
  function renderForgot({ navigateTo }) {
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <h1 class="ns-auth-title" style="margin-bottom:8px;">Восстановление пароля</h1>
          <p class="ns-hint" style="font-size:14px;margin:0 0 22px;">Пришлём ссылку, она действует час.</p>
          <form id="ns-fg" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Почта аккаунта</label>
              <input type="email" class="ns-input" placeholder="name@company.ru" required />
            </div>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block">Отправить ссылку</button>
          </form>
          <button type="button" class="ns-link-back" style="margin-top:22px;color:var(--t-text-muted);" data-go="1:1424">‹ Назад ко входу</button>
        </div>
      `
    });
    root.querySelector("#ns-fg").addEventListener("submit", (e) => { e.preventDefault(); navigateTo("1:1424"); });
    return root;
  }

  // === 3.3 Accept Invite (1:1612) — 1-to-1 borderless 2-col desktop, clean 1-col mobile ===
  function renderAcceptInvite({ navigateTo }) {
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-invite-grid">
          <div>
            <button type="button" class="ns-link-back" data-go="1:1246">← Назад</button>
            <div style="font-size:13.5px;color:var(--t-text-muted);margin-bottom:6px;">Приглашение от команды «Заказы»</div>
            <h1 class="ns-auth-title" style="margin-bottom:10px;">Сервис заказов: дедупликация</h1>
            <p style="margin:0;font-size:14.5px;line-height:1.55;color:var(--t-text-muted);">
              Алексей Волков, тимлид команды «Заказы», приглашает вас решить задачу. Проект из шести файлов, ИИ-помощник разрешён.
            </p>
            <div class="ns-kv-list">
              <div class="ns-kv-row"><span class="ns-kv-key">Вакансия</span><span>Бэкенд-разработчик, middle</span></div>
              <div class="ns-kv-row"><span class="ns-kv-key">Время</span><span>3 часа</span></div>
              <div class="ns-kv-row"><span class="ns-kv-key">Запусков тестов</span><span>10 проверочных, свои — без ограничений</span></div>
              <div class="ns-kv-row"><span class="ns-kv-key">Срок</span><span>до 24 октября</span></div>
            </div>
          </div>

          <form id="ns-acc-form" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Имя и фамилия</label>
              <input class="ns-input" value="Мария Власова" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Почта</label>
              <input type="email" class="ns-input" value="maria@mail.ru" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Пароль</label>
              <input type="password" class="ns-input" value="••••••••" required />
              <span class="ns-hint">Не меньше 8 символов. Пригодится, чтобы вернуться к результату.</span>
            </div>
            <label class="ns-check-row">
              <input type="checkbox" checked required />
              <span>Соглашаюсь, что мои действия в задаче записываются и доступны команде «Заказы»</span>
            </label>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Принять и продолжить</button>
            <div class="ns-auth-foot">Уже есть аккаунт? <button type="button" data-go="1:1424">Войти</button></div>
          </form>
        </div>
      `
    });
    root.querySelector("#ns-acc-form").addEventListener("submit", (e) => { e.preventDefault(); navigateTo("1:3442"); });
    return root;
  }

  window.__NATIVE_SCREENS__ = {
    "1:1246": renderGuestCatalog,
    "65:10096": renderGuestCatalog,
    "1:1371": renderGuestTask,
    "1:1424": renderLogin,
    "1:1480": renderRegister1,
    "1:1534": renderRegister2,
    "1:1581": renderForgot,
    "1:1612": renderAcceptInvite
  };
})();

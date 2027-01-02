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
      meta: "Данные и ML · средняя · 2 файла · около 1 часа · 3 smoke + 10 скрытых",
      diff: "Средняя",
      summary: "В выгрузке транзакций сломаны форматы чисел и дат, есть будущие даты, дубликаты и выбросы.",
      desc: "Напишите с нуля функцию clean_transactions(rows, as_of_date) в analytics/cleaner.py для очистки датасета, Data Quality отчёта и метрик по сегментам.",
      files: "analytics/cleaner.py (редактируемый)\ntests/test_cleaner.py (3 smoke + 10 скрытых)",
      tests: "3 базовых smoke-теста на контракт + 10 скрытых тестов при сдаче (форматы чисел, даты, дедупликация, IQR-выбросы, инвариант строк)",
      constraints: "Только стандартная библиотека Python (без pandas/numpy). Нельзя менять сигнатуру clean_transactions.",
      tags: ["Data Cleaning", "Python stdlib", "Data Quality", "Edge cases"],
      checks: [
        "Корректную <strong>нормализацию сумм и фильтрацию невалидных / будущих дат</strong>",
        "Правильный порядок пайплайна: <strong>валидация → дедупликация → IQR-выбросы</strong>",
        "Соблюдение <strong>инварианта числа строк</strong> и проверку edge-cases до сдачи"
      ]
    },
    ml_leakage_cv: {
      title: "Утечка признаков в модели",
      meta: "Данные и ML · сложная · 4 файла · около 2 часов · 3 smoke + 10 скрытых",
      diff: "Сложная",
      summary: "Модель оттока показывает ROC-AUC 0.98 на кросс-валидации, но 0.61 в продакшене.",
      desc: "Найдите все источники data leakage (target encoding до сплита, временная утечка, скейлер на всём датасете) и перестройте валидацию.",
      files: "ml/validation.py (редактируемый)\ntests/test_cv.py (3 smoke + 10 скрытых)",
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
    },
    ab_campaign_design: {
      title: "Запуск A/B/n-кампании: стратификация и сплит",
      meta: "Данные и ML · средняя · 3 файла · с нуля · около 1,5 часов · 3 smoke + 8 скрытых",
      diff: "Средняя",
      summary: "Напишите с нуля стратифицированный аллокатор маркетинговых A/B, A/B/C и 25-групповых кампаний с изоляцией броней, holdout и проверками SRM/SMD/мощности.",
      desc: "Отсейте активные конфликтующие брони и global holdout (не трогая истёкшие), проведите стратификацию по категориям и квантилям LTV, корректно раздайте редкие страты до 25 групп без SRM и верните диагностику баланса и мощности.",
      files: "experiments/allocator.py (редактируемый)\nexperiments/stats.py (только чтение)\ntests/test_allocator.py",
      tests: "3 smoke-теста + 8 скрытых тестов (брони/holdout, LTV SMD, веса A/B/C, 25 групп и редкие страты, power_check, ортогональные соли)",
      constraints: "Только стандартная библиотека Python. Контракт allocate_ab_campaign(users, reservations, campaign) менять нельзя.",
      tags: ["A/B Testing", "Stratification", "SRM / SMD", "25 Groups"],
      checks: [
        "Изоляцию <strong>активных броней и global holdout</strong> по датам и каналам до сплита",
        "Стратификацию по <strong>категориям и квантилям тяжёлого хвоста LTV</strong> + редкие страты при 25 группах",
        "Контроль <strong>SRM (хи-квадрат), баланса ковариат (SMD) и мощности (min_group_size)</strong>"
      ]
    },
    ab_splitter_debug: {
      title: "Аудит мульти-кампанийного A/B-сплиттера",
      meta: "Данные и ML · сложная · 4 файла · около 2 часов · 3 smoke + 8 скрытых",
      diff: "Сложная",
      summary: "В продакшене утекли клиенты holdout, 42% базы отпало из-за истёкших броней, 312 VIP получили две взаимоисключающие кампании, а в 25-групповом тесте вылез SRM.",
      desc: "Разберите logs/ab_audit.log и почините experiments/splitter.py: даты броней и holdout, приоритеты и взаимоисключение кампаний в батче vs ортогональные слои, квантили LTV, неравные веса A/B/C, редкие страты на 25 группах, SHA-256 соль и честный power_check.",
      files: "experiments/splitter.py (редактируемый)\nexperiments/stats.py (только чтение)\nlogs/ab_audit.log\ntests/test_splitter.py",
      tests: "3 smoke-теста + 8 скрытых тестов (брони/holdout, priority+exclusive, ортогональные слои, LTV SMD, веса A/B/C, 25 групп, power_check, инвариантность к порядку)",
      constraints: "Только стандартная библиотека Python. Контракт plan_campaigns_split(users, reservations, campaigns) менять нельзя.",
      tags: ["A/B Platform", "Multi-Campaign", "SRM Audit", "Orthogonal Layers"],
      checks: [
        "Починку <strong>внешних броней, holdout и взаимоисключения по priority/exclusive</strong>",
        "Сохранение <strong>ортогональности независимых слоёв</strong> (уникальная соль SHA-256)",
        "Устранение <strong>перекоса LTV (SMD) и SRM</strong> на неравных весах A/B/C и 25-групповой матрице"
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
        const enh = window.__PROTO_ENHANCE__;
        if (enh && enh.getState && enh.applyTheme) {
          enh.getState().themeMode = nextDark ? "dark" : "light";
          if (enh.persistState) enh.persistState();
          enh.applyTheme(nextDark);
        } else {
          st.classList.toggle("theme-dark", nextDark);
          document.body.classList.toggle("page-dark", nextDark);
        }
        themeBtn.innerHTML = nextDark ? SUN_SVG : MOON_SVG;
      });
    }
    return root;
  }

  function authApi() {
    return window.__APP_AUTH__ || null;
  }

  function showMsg(msg) {
    if (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.showToast) {
      window.__PROTO_ENHANCE__.showToast(msg);
    }
  }

  function bindOAuth(root) {
    root.querySelectorAll("[data-oauth]").forEach((b) => {
      b.addEventListener("click", () => {
        showMsg("Вход через GitHub и Яндекс пока не подключён — используйте почту и пароль или код приглашения");
      });
    });
  }

  // === 1.1 Guest Catalog (1:1246) ===
  function renderGuestCatalog({ navigateTo }) {
    const tasks = [
      { id: "data_cleaning", title: "Очистка датасета заказов", track: "Данные и ML", meta: "Данные и ML · с нуля · 2 файла · 3 smoke + 10 скрытых", diff: "Средняя" },
      { id: "orders_dedupe", title: "Сервис заказов: дедупликация", track: "Бэкенд", meta: "Бэкенд · 2 файла · 12 автотестов", diff: "Средняя" },
      { id: "ml_leakage_cv", title: "Утечка признаков в модели", track: "Данные и ML", meta: "Данные и ML · 4 файла · 3 smoke + 10 скрытых", diff: "Сложная" },
      { id: "django_prod_500", title: "Прод упал с 500: инцидент Django + PostgreSQL", track: "Бэкенд", meta: "Бэкенд · 7 файлов · 3 smoke + 10 скрытых", diff: "Сложная" },
      { id: "wallet_concurrency", title: "Гонки и утечки в Django-кошельке", track: "Бэкенд", meta: "Бэкенд · 4 файла · 4 smoke + 8 скрытых", diff: "Сложная" },
      { id: "demand_forecast", title: "Прогноз спроса в Магнит Косметик", track: "Данные и ML", meta: "Данные и ML · 4 файла · 3 smoke + 7 скрытых", diff: "Сложная" },
      { id: "ab_campaign_design", title: "Запуск A/B/n-кампании: стратификация и сплит", track: "Данные и ML", meta: "Данные и ML · с нуля · 3 файла · 3 smoke + 8 скрытых", diff: "Средняя" },
      { id: "ab_splitter_debug", title: "Аудит мульти-кампанийного A/B-сплиттера", track: "Данные и ML", meta: "Данные и ML · 4 файла · 3 smoke + 8 скрытых", diff: "Сложная" }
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
                <input id="ns-inv-code" class="ns-input" style="width:186px;" value="" placeholder="K7-4FQ" />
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
      const n = filtered.length, m10 = n % 10, m100 = n % 100;
      const word = (m10 === 1 && m100 !== 11) ? "задача" : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? "задачи" : "задач";
      cntEl.textContent = `${n} ${word}`;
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
    root.querySelector("#ns-inv-go").addEventListener("click", () => {
      const codeVal = (root.querySelector("#ns-inv-code")?.value || "").trim();
      if (!codeVal) {
        showMsg("Введите код приглашения от компании");
        root.querySelector("#ns-inv-code")?.focus();
        return;
      }
      if (authApi()) authApi().setPendingInviteCode(codeVal);
      navigateTo("1:1612");
    });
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
              <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Подсказки</span><strong>Адаптивные (L1–L3)</strong></div>
              <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Сложность</span><strong>${esc(t.diff)}</strong></div>
            </div>
          </aside>
        </div>
      `
    });
    const rubSlot = root.querySelector("#ns-guest-rubric-slot");
    if (rubSlot && window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.mountTaskRubricCard) {
      window.__PROTO_ENHANCE__.mountTaskRubricCard(rubSlot, activeId, { readOnly: true });
    }
    return root;
  }

  const STRICT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function isValidEmail(val) {
    return STRICT_EMAIL_RE.test(String(val || "").trim());
  }

  // === 1.3 Login (1:1424) — Real DB Email+Password & Invite Code Tabs ===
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
              <input id="ns-lg-email" type="email" class="ns-input" autocomplete="email" placeholder="name@company.ru" required />
            </div>
            <div class="ns-field">
              <div class="ns-label-row">
                <label class="ns-label">Пароль</label>
                <button type="button" class="ns-text-link" style="font-size:13px;" data-go="1:1581">Забыли пароль?</button>
              </div>
              <div class="ns-input-wrap">
                <input id="ns-lg-pass" type="password" class="ns-input" autocomplete="current-password" style="padding-right:42px;" placeholder="Введите пароль" required />
                <button type="button" id="ns-lg-eye" class="ns-input-eye" aria-label="Показать пароль">${EYE_SVG}</button>
              </div>
            </div>
            <div id="ns-lg-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);line-height:1.4;"></div>
            <button id="ns-lg-submit" type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Войти</button>
          </form>

          <form id="ns-login-code" style="display:none;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Код приглашения от компании</label>
              <input id="ns-lg-code" class="ns-input" placeholder="Например: K7-4FQ" required />
            </div>
            <div id="ns-lg-code-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);line-height:1.4;"></div>
            <button id="ns-lg-code-submit" type="submit" class="ns-btn ns-btn-primary ns-btn-block">Принять приглашение</button>
          </form>

          <div class="ns-oauth-div">или войти через</div>
          <div class="ns-oauth-row">
            <button type="button" class="ns-oauth-btn" data-oauth="github" title="Войти через GitHub">${GITHUB_SVG}</button>
            <button type="button" class="ns-oauth-btn" data-oauth="yandex" title="Войти через Яндекс">${YANDEX_SVG}</button>
          </div>
          <div class="ns-auth-foot">Нет аккаунта?&nbsp;<button type="button" data-go="1:1480">Создать</button></div>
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

    let loginInFlight = false;
    root.querySelector("#ns-login-email").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (loginInFlight) return;
      const errEl = root.querySelector("#ns-lg-err");
      const btn = root.querySelector("#ns-lg-submit");
      const emailEl = root.querySelector("#ns-lg-email");
      const email = emailEl.value.trim();
      const password = root.querySelector("#ns-lg-pass").value;
      errEl.style.display = "none";
      if (!isValidEmail(email)) {
        errEl.textContent = "Введите корректный адрес электронной почты (например, name@company.ru).";
        errEl.style.display = "block";
        emailEl.focus();
        return;
      }
      const api = authApi();
      if (!api || !api.isHttp) {
        navigateTo("1:1671");
        return;
      }
      loginInFlight = true;
      btn.disabled = true;
      btn.textContent = "Входим…";
      let res;
      try {
        res = await api.login(email, password);
      } finally {
        loginInFlight = false;
      }
      if (!res || !res.ok) {
        btn.disabled = false;
        btn.textContent = "Войти";
        errEl.textContent = (res && res.error) || "Неверная почта или пароль.";
        errEl.style.display = "block";
        return;
      }
      showMsg(`Добро пожаловать, ${res.user.name}`);
      navigateTo("1:1671", { replaceHistory: true });
    });

    let codeLoginInFlight = false;
    root.querySelector("#ns-login-code").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (codeLoginInFlight) return;
      const errEl = root.querySelector("#ns-lg-code-err");
      const btn = root.querySelector("#ns-lg-code-submit");
      const code = root.querySelector("#ns-lg-code").value.trim();
      errEl.style.display = "none";
      const api = authApi();
      if (!api || !api.isHttp) {
        navigateTo("1:1612");
        return;
      }
      codeLoginInFlight = true;
      btn.disabled = true;
      let res;
      try {
        res = await api.previewInviteCode(code);
      } finally {
        codeLoginInFlight = false;
        btn.disabled = false;
      }
      if (!res || !res.ok) {
        errEl.textContent = (res && res.error) || "Код приглашения не найден.";
        errEl.style.display = "block";
        return;
      }
      api.setPendingInviteCode(code);
      navigateTo("1:1612");
    });

    bindOAuth(root);
    return root;
  }

  // === 1.4a Register Step 1 (1:1480) — Closed Registration with Platform Invite Code ===
  function renderRegister1({ navigateTo }) {
    const draft = (authApi() && authApi().getRegDraft && authApi().getRegDraft()) || {};
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <div class="ns-auth-step">Шаг 1 из 2</div>
          <h1 class="ns-auth-title">Создайте аккаунт</h1>
          <form id="ns-reg1" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Код приглашения платформы</label>
              <input id="ns-r1-code" class="ns-input" placeholder="Введите код от организатора" value="${esc(draft.inviteCode || "")}" required />
              <span class="ns-hint">Закрытая регистрация: код выдаёт администратор платформы.</span>
            </div>
            <div class="ns-field">
              <label class="ns-label">Имя и фамилия</label>
              <input id="ns-r1-name" class="ns-input" autocomplete="name" placeholder="Иван Петров" value="${esc(draft.fullName || "")}" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Почта</label>
              <input id="ns-r1-email" type="email" class="ns-input" autocomplete="email" placeholder="name@company.ru" value="${esc(draft.email || "")}" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Пароль</label>
              <input id="ns-r1-pass" type="password" class="ns-input" autocomplete="new-password" placeholder="Не меньше 8 символов" value="${esc(draft.password || "")}" minlength="8" required />
            </div>
            <label class="ns-check-row">
              <input id="ns-r1-terms" type="checkbox" checked required />
              <span>Принимаю условия сервиса и политику обработки данных</span>
            </label>
            <div id="ns-r1-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);line-height:1.4;"></div>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Продолжить</button>
          </form>

          <div class="ns-oauth-div">или войти через</div>
          <div class="ns-oauth-row">
            <button type="button" class="ns-oauth-btn" data-oauth="github" title="Войти через GitHub">${GITHUB_SVG}</button>
            <button type="button" class="ns-oauth-btn" data-oauth="yandex" title="Войти через Яндекс">${YANDEX_SVG}</button>
          </div>
          <div class="ns-auth-foot">Уже есть аккаунт?&nbsp;<button type="button" data-go="1:1424">Войти</button></div>
        </div>
      `
    });
    root.querySelector("#ns-reg1").addEventListener("submit", (e) => {
      e.preventDefault();
      const errEl = root.querySelector("#ns-r1-err");
      const inviteCode = root.querySelector("#ns-r1-code").value.trim();
      const nameEl = root.querySelector("#ns-r1-name");
      const fullName = nameEl.value.trim();
      const emailEl = root.querySelector("#ns-r1-email");
      const email = emailEl.value.trim();
      const password = root.querySelector("#ns-r1-pass").value;
      errEl.style.display = "none";
      if (!inviteCode) {
        errEl.textContent = "Введите код приглашения платформы.";
        errEl.style.display = "block";
        return;
      }
      if (fullName.length < 2) {
        errEl.textContent = "Введите имя и фамилию (не короче 2 символов).";
        errEl.style.display = "block";
        nameEl.focus();
        return;
      }
      if (!isValidEmail(email)) {
        errEl.textContent = "Введите корректный адрес электронной почты (например, name@company.ru).";
        errEl.style.display = "block";
        emailEl.focus();
        return;
      }
      if (password.length < 8) {
        errEl.textContent = "Пароль должен быть не короче 8 символов.";
        errEl.style.display = "block";
        return;
      }
      if (authApi()) {
        authApi().setRegDraft({ inviteCode, fullName, email, password });
      }
      navigateTo("1:1534");
    });
    bindOAuth(root);
    return root;
  }

  // === 1.4b Register Step 2 (1:1534) — Role/Mode Selection & Real DB Account Creation ===
  function renderRegister2({ navigateTo }) {
    const api = authApi();
    const draft = (api && api.getRegDraft && api.getRegDraft()) || null;
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <div class="ns-auth-step">Шаг 2 из 2</div>
          <h1 class="ns-auth-title">Что вы хотите делать?</h1>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <label class="ns-role-card active">
              <input id="ns-r2-practice" type="checkbox" checked data-rcard />
              <div>
                <div style="font-weight:600;margin-bottom:3px;">Тренироваться</div>
                <div class="ns-hint" style="font-size:13.5px;">Задачи с подсказками и разбором</div>
              </div>
            </label>
            <label class="ns-role-card">
              <input id="ns-r2-hiring" type="checkbox" data-rcard />
              <div>
                <div style="font-weight:600;margin-bottom:3px;">Нанимать (тимлид)</div>
                <div class="ns-hint" style="font-size:13.5px;">Создать команду, приглашать кандидатов и сохранять профили метрик</div>
              </div>
            </label>
          </div>
          <div id="ns-r2-team-wrap" class="ns-field" style="display:none;margin-top:14px;">
            <label class="ns-label">Название вашей команды</label>
            <input id="ns-r2-team" class="ns-input" placeholder="Например: Команда «Заказы»" />
          </div>
          <div id="ns-r2-err" style="display:none;margin-top:12px;font-size:13px;color:var(--t-status-negative, #c4242a);line-height:1.4;"></div>
          <button type="button" id="ns-reg2-go" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:20px;">Создать аккаунт</button>
          <div class="ns-hint" style="margin-top:8px;">Дальше: каталог задач</div>
          <button type="button" class="ns-link-back" style="margin-top:20px;color:var(--t-text-muted);" data-go="1:1480">‹ Назад</button>
        </div>
      `
    });
    const hiringChk = root.querySelector("#ns-r2-hiring");
    const teamWrap = root.querySelector("#ns-r2-team-wrap");
    root.querySelectorAll("[data-rcard]").forEach((chk) => {
      chk.addEventListener("change", () => {
        chk.closest(".ns-role-card").classList.toggle("active", chk.checked);
        teamWrap.style.display = hiringChk.checked ? "flex" : "none";
      });
    });

    let reg2InFlight = false;
    root.querySelector("#ns-reg2-go").addEventListener("click", async () => {
      if (reg2InFlight) return;
      const errEl = root.querySelector("#ns-r2-err");
      const btn = root.querySelector("#ns-reg2-go");
      errEl.style.display = "none";
      if (!api || !api.isHttp) {
        navigateTo("1:1671");
        return;
      }
      if (!draft || !draft.email || !draft.password || !draft.inviteCode) {
        navigateTo("1:1480");
        return;
      }
      const modePractice = root.querySelector("#ns-r2-practice").checked;
      const modeHiring = hiringChk.checked;
      if (!modePractice && !modeHiring) {
        errEl.textContent = "Выберите хотя бы один режим работы.";
        errEl.style.display = "block";
        return;
      }
      const teamName = (root.querySelector("#ns-r2-team")?.value || "").trim();
      reg2InFlight = true;
      btn.disabled = true;
      btn.textContent = "Создаём аккаунт…";
      let res;
      try {
        res = await api.register({
          ...draft,
          modePractice,
          modeHiring,
          teamName
        });
      } finally {
        reg2InFlight = false;
      }
      if (!res || !res.ok) {
        btn.disabled = false;
        btn.textContent = "Создать аккаунт";
        errEl.textContent = (res && res.error) || "Не удалось зарегистрироваться.";
        errEl.style.display = "block";
        return;
      }
      showMsg(`Аккаунт создан: ${res.user.name}`);
      navigateTo("1:1671", { replaceHistory: true });
    });
    return root;
  }

  // === 1.5 Forgot Password (1:1581) ===
  function renderForgot({ navigateTo }) {
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-auth-wrap">
          <h1 class="ns-auth-title" style="margin-bottom:8px;">Восстановление пароля</h1>
          <p class="ns-hint" style="font-size:14px;margin:0 0 22px;">Укажите почту аккаунта — запрос на сброс пароля будет передан организатору. После входа пароль также можно сменить в профиле.</p>
          <form id="ns-fg" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Почта аккаунта</label>
              <input type="email" class="ns-input" placeholder="name@company.ru" required />
            </div>
            <button type="submit" class="ns-btn ns-btn-primary ns-btn-block">Отправить запрос</button>
          </form>
          <button type="button" class="ns-link-back" style="margin-top:22px;color:var(--t-text-muted);" data-go="1:1424">‹ Назад ко входу</button>
        </div>
      `
    });
    root.querySelector("#ns-fg").addEventListener("submit", (e) => {
      e.preventDefault();
      showMsg("Запрос принят. Для сброса пароля обратитесь к администратору платформы.");
      navigateTo("1:1424");
    });
    return root;
  }

  // === 3.3 Accept Invite (1:1612) — Real Interview Code Preview + Candidate Signup ===
  function renderAcceptInvite({ navigateTo }) {
    const api = authApi();
    const pendingCode = (api && api.getPendingInviteCode && api.getPendingInviteCode()) || "";
    const root = makeShell({
      showAuthBtns: false,
      navigateTo,
      bodyHtml: `
        <div class="ns-invite-grid">
          <div id="ns-acc-info">
            <button type="button" class="ns-link-back" data-go="1:1246">← Назад</button>
            <div id="ns-acc-team" style="font-size:13.5px;color:var(--t-text-muted);margin-bottom:6px;">Приглашение на собеседование</div>
            <h1 id="ns-acc-title" class="ns-auth-title" style="margin-bottom:10px;">Загрузка приглашения…</h1>
            <p id="ns-acc-desc" style="margin:0;font-size:14.5px;line-height:1.55;color:var(--t-text-muted);">
              Введите код приглашения от компании, чтобы зарегистрироваться и приступить к задаче.
            </p>
            <div id="ns-acc-kv" class="ns-kv-list"></div>
          </div>

          <form id="ns-acc-form" style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Код приглашения</label>
              <input id="ns-acc-code" class="ns-input" value="${esc(pendingCode)}" placeholder="K7-4FQ" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Имя и фамилия</label>
              <input id="ns-acc-name" class="ns-input" placeholder="Мария Власова" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Почта</label>
              <input id="ns-acc-email" type="email" class="ns-input" placeholder="name@mail.ru" required />
            </div>
            <div class="ns-field">
              <label class="ns-label">Пароль</label>
              <input id="ns-acc-pass" type="password" class="ns-input" placeholder="Не меньше 8 символов" minlength="8" required />
              <span class="ns-hint">Не меньше 8 символов. Пригодится, чтобы вернуться к результату.</span>
            </div>
            <label class="ns-check-row">
              <input id="ns-acc-consent" type="checkbox" checked required />
              <span>Соглашаюсь, что мои действия в задаче записываются и доступны пригласившей команде</span>
            </label>
            <div id="ns-acc-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);line-height:1.4;"></div>
            <button id="ns-acc-submit" type="submit" class="ns-btn ns-btn-primary ns-btn-block" style="margin-top:4px;">Принять и создать аккаунт</button>
            <div class="ns-auth-foot">Уже есть аккаунт?&nbsp;<button type="button" data-go="1:1424">Войти</button></div>
          </form>
        </div>
      `
    });

    let loadedInv = null;
    async function loadPreview(codeStr) {
      if (!api || !api.isHttp || !codeStr) {
        root.querySelector("#ns-acc-title").textContent = "Принятие приглашения";
        return;
      }
      const res = await api.previewInviteCode(codeStr);
      if (!res.ok) {
        loadedInv = null;
        root.querySelector("#ns-acc-title").textContent = "Приглашение не найдено";
        root.querySelector("#ns-acc-desc").textContent = res.error || "Проверьте код приглашения у рекрутера.";
        root.querySelector("#ns-acc-kv").innerHTML = "";
        return;
      }
      const inv = res.invitation;
      loadedInv = inv;
      const spec = TASK_SPECS[inv.taskId] || { title: inv.taskId };
      root.querySelector("#ns-acc-team").textContent = `Приглашение от команды «${inv.teamName}»`;
      root.querySelector("#ns-acc-title").textContent = spec.title;
      root.querySelector("#ns-acc-desc").textContent =
        `${inv.inviterName ? inv.inviterName + " приглашает" : "Команда приглашает"} вас решить задачу. ${inv.aiAllowed ? "ИИ-помощник разрешён." : "Без ИИ-помощника."}`;
      const hours = Math.round((Number(inv.timeLimitMin || 180) / 60) * 10) / 10;
      root.querySelector("#ns-acc-kv").innerHTML = `
        <div class="ns-kv-row"><span class="ns-kv-key">Вакансия</span><span>${esc(inv.vacancy || "—")}</span></div>
        <div class="ns-kv-row"><span class="ns-kv-key">Время</span><span>${hours} ч</span></div>
        <div class="ns-kv-row"><span class="ns-kv-key">Запусков тестов</span><span>${inv.testRunLimit ? `${inv.testRunLimit} проверочных` : "Без ограничений"}</span></div>
        <div class="ns-kv-row"><span class="ns-kv-key">Срок</span><span>${esc(inv.expiresAt ? inv.expiresAt.slice(0, 10) : "Без срока")}</span></div>
      `;
      if (inv.candidateName && !root.querySelector("#ns-acc-name").value) {
        root.querySelector("#ns-acc-name").value = inv.candidateName;
      }
      if (inv.candidateEmail && !root.querySelector("#ns-acc-email").value) {
        root.querySelector("#ns-acc-email").value = inv.candidateEmail;
      }
    }

    if (pendingCode) loadPreview(pendingCode);
    else root.querySelector("#ns-acc-title").textContent = "Принятие приглашения";

    root.querySelector("#ns-acc-code").addEventListener("blur", (e) => {
      const val = e.target.value.trim();
      if (val) loadPreview(val);
    });

    let accInFlight = false;
    root.querySelector("#ns-acc-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (accInFlight) return;
      const errEl = root.querySelector("#ns-acc-err");
      const btn = root.querySelector("#ns-acc-submit");
      const emailEl = root.querySelector("#ns-acc-email");
      const emailVal = emailEl.value.trim();
      errEl.style.display = "none";
      if (!isValidEmail(emailVal)) {
        errEl.textContent = "Введите корректный адрес электронной почты (например, name@mail.ru).";
        errEl.style.display = "block";
        emailEl.focus();
        return;
      }
      if (!api || !api.isHttp) {
        navigateTo("1:3442");
        return;
      }
      accInFlight = true;
      btn.disabled = true;
      btn.textContent = "Создаём аккаунт…";
      let res;
      try {
        res = await api.register({
          inviteCode: root.querySelector("#ns-acc-code").value.trim(),
          fullName: root.querySelector("#ns-acc-name").value.trim(),
          email: emailVal,
          password: root.querySelector("#ns-acc-pass").value,
          modePractice: true,
          modeHiring: false
        });
      } finally {
        accInFlight = false;
      }
      if (!res || !res.ok) {
        btn.disabled = false;
        btn.textContent = "Принять и создать аккаунт";
        errEl.textContent = (res && res.error) || "Не удалось принять приглашение.";
        errEl.style.display = "block";
        return;
      }
      if (loadedInv) {
        api.setActiveInvitation({
          ...loadedInv,
          taskTitle: (TASK_SPECS[loadedInv.taskId] && TASK_SPECS[loadedInv.taskId].title) || loadedInv.taskId
        });
        if (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.selectTaskId) {
          window.__PROTO_ENHANCE__.selectTaskId(loadedInv.taskId);
        }
      }
      showMsg("Приглашение принято!");
      navigateTo("1:3442", { replaceHistory: true });
    });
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

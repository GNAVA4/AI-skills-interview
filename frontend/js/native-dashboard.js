/* ==========================================================================
   native-dashboard.js — Package 2 (Candidate) & Package 3 (Hiring & Account)
   1-to-1 Native HTML/CSS Screens with Dashboard Shell + 100% enhancements.js sync
   ========================================================================== */

(function () {
  const ICONS = {
    brand: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--t-data-accent)" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="17" r="2.2" fill="var(--t-data-accent)"/><circle cx="12" cy="7" r="2.2" fill="var(--t-data-accent)"/><circle cx="19" cy="15" r="2.2" fill="var(--t-data-accent)"/><path d="M6.4 15.2L10.8 8.8M13.4 8.8L17.6 13.4"/></svg>`,
    tasks: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 4h10M3 8h10M3 12h7"/></svg>`,
    mail: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="2" y="3.5" width="12" height="9" rx="1.5"/><path d="M2.5 4.5L8 8.8l5.5-4.3"/></svg>`,
    chart: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 13V9M8 13V4M13 13V7M2 13h12"/></svg>`,
    users: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="6" cy="5.5" r="2.2"/><path d="M2 13c.4-2.2 2-3.5 4-3.5s3.6 1.3 4 3.5"/><circle cx="11.5" cy="6.2" r="1.6"/><path d="M11 9.8c1.5.2 2.7 1.2 3 3.2"/></svg>`,
    folder: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6.6l1.3 1.5h4.6A1.5 1.5 0 0 1 14 6v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12V4.5z"/></svg>`,
    sliders: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 4.5h12M2 8h12M2 11.5h12"/><circle cx="5.5" cy="4.5" r="1.4" fill="var(--t-bg-frame)"/><circle cx="10.5" cy="8" r="1.4" fill="var(--t-bg-frame)"/><circle cx="6.5" cy="11.5" r="1.4" fill="var(--t-bg-frame)"/></svg>`,
    sun: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1"/></svg>`,
    moon: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 9.5A5.2 5.2 0 0 1 6.5 3a5.2 5.2 0 1 0 6.5 6.5z"/></svg>`,
    monitor: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.8" width="12" height="8.2" rx="1.4"/><path d="M5.5 13.5h5M8 11v2.5"/></svg>`,
    help: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M6.3 6.2a1.8 1.8 0 0 1 3.4.7c0 1.2-1.7 1.5-1.7 2.4"/><circle cx="8" cy="11.6" r=".6" fill="currentColor" stroke="none"/></svg>`,
    logout: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5H3.5A1.5 1.5 0 0 0 2 4v8a1.5 1.5 0 0 0 1.5 1.5H6M10.5 11.2L13.7 8l-3.2-3.2M13.5 8H6"/></svg>`,
    search: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M13.5 13.5l-3-3"/></svg>`,
    burger: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4.5h13M2.5 9h13M2.5 13.5h13"/></svg>`,
    compare: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="2" y="3" width="4.5" height="10" rx="1"/><rect x="9.5" y="3" width="4.5" height="10" rx="1"/></svg>`
  };

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function enh() {
    return window.__PROTO_ENHANCE__ || {};
  }

  function getState() {
    return (enh().getState && enh().getState()) || {};
  }

  function toast(msg) {
    if (enh().showToast) enh().showToast(msg);
  }

  function authApi() {
    return window.__APP_AUTH__ || null;
  }

  function isDemoAccount() {
    const api = authApi();
    if (api && api.isHttp) return api.isDemoAccount();
    return true; // file:// offline prototype fallback
  }

  function ruPlural(n, one, few, many) {
    const abs = Math.abs(Number(n) || 0);
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function formatTeamPhrase(teamName) {
    const raw = String(teamName || "").trim();
    if (!raw) return "Команда найма";
    if (/^команда\b/i.test(raw)) return raw;
    return `Команда «${raw}»`;
  }

  function getProfile() {
    const api = authApi();
    const u = api && api.getUser ? api.getUser() : null;
    if (u) {
      return {
        id: u.id,
        name: u.name || u.email,
        initials: u.initials || "П",
        email: u.email || "",
        team: u.team || "",
        activeTeamId: u.activeTeamId || (u.teams && u.teams[0] && u.teams[0].id) || null,
        activeTeamRole: u.activeTeamRole || (u.teams && u.teams[0] && u.teams[0].role) || "member",
        track: u.track || "Бэкенд",
        notifyResult: u.notifyResult !== false,
        notifyDeadline: u.notifyDeadline !== false,
        modePractice: u.modePractice !== false,
        modeHiring: Boolean(u.modeHiring),
        isAdmin: Boolean(u.isAdmin),
        isDemo: Boolean(u.isDemo),
        pendingInvitesCount: Number(u.pendingInvitesCount || 0)
      };
    }
    const st = getState();
    const p = st.userProfile || {};
    const name = p.name || "Пользователь";
    const initials = p.initials || name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "П";
    return {
      name,
      initials,
      email: p.email || "",
      team: p.team || "",
      track: p.track || "Бэкенд",
      notifyResult: p.notifyResult !== false,
      notifyDeadline: p.notifyDeadline !== false,
      modePractice: p.modePractice !== false,
      modeHiring: p.modeHiring !== false,
      isAdmin: Boolean(p.isAdmin),
      isDemo: Boolean(p.isDemo),
      pendingInvitesCount: Number(p.pendingInvitesCount || 0)
    };
  }

  const TASK_LIST = [
    {
      id: "data_cleaning",
      title: "Очистка датасета заказов",
      track: "Данные и ML",
      meta: "Данные и ML · ноутбук и 2 файла · 1 ч",
      bankMeta: "Данные и ML · с нуля · 2 файла · 3 smoke + 10 скрытых",
      diff: "Средняя",
      condMeta: "Данные и ML · средняя · 2 файла · около 1 часа · 3 smoke + 10 скрытых тестов",
      summary: "Напишите с нуля функцию clean_transactions(rows, as_of_date='2026-10-15') в analytics/cleaner.py для очистки сырого датасета транзакций.",
      desc: "Распарсите грязные форматы чисел, отфильтруйте невалидные/будущие даты, дедуплицируйте по tx_id, удалите верхние IQR-выбросы и соберите Data Quality отчёт + метрики по сегментам.",
      files: "analytics/cleaner.py (редактируемый)\ntests/test_cleaner.py (3 smoke-теста; 10 скрытых при сдаче)",
      tests: "3 базовых smoke-теста на контракт + 10 скрытых проверок на парсинг сумм, даты, дедупликацию, IQR-выбросы, median/p95 и не-мутацию при сдаче",
      constraints: "Только стандартная библиотека Python (без pandas/numpy). Сохраняйте инвариант числа строк и не мутируйте вход",
      tags: ["Data Cleaning", "IQR-выбросы", "Контракт API"],
      checks: [
        "Корректную <strong>нормализацию сумм, валют и дат</strong>",
        "Дедупликацию по <code>tx_id</code> и обработку <strong>IQR-выбросов</strong>",
        "Проверку на <strong>сохранение инварианта и не-мутацию входа</strong>"
      ]
    },
    {
      id: "orders_dedupe",
      title: "Сервис заказов: дедупликация",
      track: "Бэкенд",
      meta: "Бэкенд · 6 файлов · 3 ч",
      bankMeta: "Бэкенд · 2 файла · 12 автотестов",
      diff: "Средняя",
      condMeta: "Бэкенд · средняя · 2 файла · около 1 часа · 12 автотестов",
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
    {
      id: "ml_leakage_cv",
      title: "Утечка признаков в модели",
      track: "Данные и ML",
      meta: "Данные и ML · 4 файла · 3 smoke + 10 скрытых",
      bankMeta: "Данные и ML · 4 файла · 3 smoke + 10 скрытых",
      diff: "Сложная",
      condMeta: "Данные и ML · сложная · 2 файла · около 2 часов · 3 smoke + 10 скрытых тестов",
      summary: "Команда ML собрала пайплайн оценки модели оттока клиентов (ml/validation.py), но в продакшене качество резко ниже оффлайн-метрик.",
      desc: "Найдите и устраните все источники утечки данных (target leakage и global fit до сплита), постройте временную expanding-window CV и сохраните контракт evaluate_churn_pipeline(records, n_splits=3).",
      files: "ml/validation.py (редактируемый)\ntests/test_validation.py (3 smoke-теста; 10 скрытых при сдаче)",
      tests: "3 базовых smoke-теста в процессе работы + 10 скрытых проверок на утечки, временной порядок, unseen-категории и честный ROC-AUC при сдаче",
      constraints: "Только стандартная библиотека Python (без numpy/sklearn). Контракт evaluate_churn_pipeline менять нельзя",
      tags: ["ML", "Data Leakage", "Cross-Validation"],
      checks: [
        "Обнаружение <strong>target leakage и fit_transform до split</strong>",
        "Переход на корректную <strong>временную expanding-window валидацию</strong>",
        "Сравнение <strong>честного ROC-AUC до и после исправления</strong>"
      ]
    },
    {
      id: "django_prod_500",
      title: "Прод упал с 500: инцидент Django + PostgreSQL",
      track: "Бэкенд",
      meta: "Бэкенд · 7 файлов · 3 smoke + 10 скрытых",
      bankMeta: "Бэкенд · 7 файлов · 3 smoke + 10 скрытых",
      diff: "Сложная",
      condMeta: "Бэкенд · сложная · 7 файлов · около 3 часов · 3 smoke + 10 скрытых",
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
    {
      id: "wallet_concurrency",
      title: "Гонки и утечки в Django-кошельке",
      track: "Бэкенд",
      meta: "Бэкенд · 4 файла · 4 smoke + 8 скрытых",
      bankMeta: "Бэкенд · 4 файла · 4 smoke + 8 скрытых",
      diff: "Сложная",
      condMeta: "Бэкенд · сложная · 4 файла · около 2 часов · 4 smoke + 8 скрытых",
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
    {
      id: "demand_forecast",
      title: "Прогноз спроса в Магнит Косметик",
      track: "Данные и ML",
      meta: "Данные и ML · 4 файла · 3 smoke + 7 скрытых",
      bankMeta: "Данные и ML · 4 файла · 3 smoke + 7 скрытых",
      diff: "Сложная",
      condMeta: "Данные и ML · сложная · 4 файла · около 2 часов · 3 smoke + 7 скрытых",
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
    {
      id: "ab_campaign_design",
      title: "Запуск A/B/n-кампании: стратификация и сплит",
      track: "Данные и ML",
      meta: "Данные и ML · 3 файла · 3 smoke + 8 скрытых",
      bankMeta: "Данные и ML · 3 файла · 3 smoke + 8 скрытых",
      diff: "Средняя",
      condMeta: "Данные и ML · средняя · 3 файла · с нуля · около 1,5 часов · 3 smoke + 8 скрытых",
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
    {
      id: "ab_splitter_debug",
      title: "Аудит мульти-кампанийного A/B-сплиттера",
      track: "Данные и ML",
      meta: "Данные и ML · 4 файла · 3 smoke + 8 скрытых",
      bankMeta: "Данные и ML · 4 файла · 3 smoke + 8 скрытых",
      diff: "Сложная",
      condMeta: "Данные и ML · сложная · 4 файла · около 2 часов · 3 smoke + 8 скрытых",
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
  ];

  // =========================================================================
  // Reusable Native Dashboard Shell (Exact 240px Sidebar + Topbar + Sheet)
  // =========================================================================
  function makeDashboardShell({ activeNav, crumbs, backTo, bodyHtml, navigateTo }) {
    const prof = getProfile();
    const st = getState();
    const isDark = document.getElementById("stage")?.classList.contains("theme-dark");
    const themeMode = st.themeMode || (isDark ? "dark" : "light");

    const root = document.createElement("div");
    root.className = "ns-dash";

    const crumbsHtml = (crumbs || []).map((c, idx) => {
      const isLast = idx === crumbs.length - 1;
      const sep = idx > 0 ? `<span style="opacity:.45;">/</span>` : "";
      if (isLast || !c.go) {
        return `${sep}<span class="${isLast ? "ns-crumb-cur" : ""}">${esc(c.label)}</span>`;
      }
      return `${sep}<button type="button" class="ns-crumb-btn" data-go="${esc(c.go)}">${esc(c.label)}</button>`;
    }).join("");

    root.innerHTML = `
      <div class="ns-drawer-backdrop" data-ns-close-drawer></div>
      <aside class="ns-sidebar" aria-label="Навигация">
        <button type="button" class="ns-sidebar-brand" data-go="1:1671">
          ${ICONS.brand}
          <span>Контест по промптингу</span>
        </button>

        ${prof.modePractice ? `
          <div class="ns-nav-section">Практика</div>
          <button type="button" class="ns-nav-item ${activeNav === "tasks" ? "active" : ""}" data-go="1:1671">
            ${ICONS.tasks}<span>Задачи</span>
          </button>
          <button type="button" class="ns-nav-item ${activeNav === "invites" ? "active" : ""}" data-go="1:2313">
            ${ICONS.mail}<span>Приглашения</span>${prof.pendingInvitesCount > 0 ? `<span class="ns-nav-badge">${prof.pendingInvitesCount}</span>` : ""}
          </button>
          <button type="button" class="ns-nav-item ${activeNav === "results" ? "active" : ""}" data-go="1:1992">
            ${ICONS.chart}<span>Результаты</span>
          </button>
        ` : ""}

        ${prof.modeHiring ? `
          <div class="ns-nav-section">Найм</div>
          <button type="button" class="ns-nav-item ${activeNav === "candidates" ? "active" : ""}" data-go="1:4154">
            ${ICONS.users}<span>Кандидаты</span>
          </button>
          <button type="button" class="ns-nav-item ${activeNav === "bank" ? "active" : ""}" data-go="1:5172">
            ${ICONS.folder}<span>Банк задач</span>
          </button>
          <button type="button" class="ns-nav-item ${activeNav === "rubric" ? "active" : ""}" data-go="1:5537">
            ${ICONS.sliders}<span>Конструктор оценки</span>
          </button>
        ` : ""}

        <div class="ns-sidebar-bottom">
          <div class="ns-theme-switch" role="group" aria-label="Выбор темы">
            <button type="button" class="ns-theme-opt ${themeMode === "light" ? "active" : ""}" data-theme-set="light" title="Светлая">${ICONS.sun}</button>
            <button type="button" class="ns-theme-opt ${themeMode === "dark" ? "active" : ""}" data-theme-set="dark" title="Тёмная">${ICONS.moon}</button>
            <button type="button" class="ns-theme-opt ${themeMode === "system" ? "active" : ""}" data-theme-set="system" title="Как в системе">${ICONS.monitor}</button>
          </div>
          <button type="button" class="ns-nav-item ${activeNav === "help" ? "active" : ""}" data-go="1:3829">
            ${ICONS.help}<span>Как считается оценка</span>
          </button>
          <button type="button" class="ns-nav-item ${activeNav === "settings" ? "active" : ""}" data-ns-settings>
            ${ICONS.sliders}<span>Настройки</span>
          </button>
        </div>
      </aside>

      <div class="ns-dash-main">
        <header class="ns-dash-topbar">
          <div class="ns-dash-top-left">
            <button type="button" class="ns-burger-btn" data-ns-open-drawer aria-label="Меню">${ICONS.burger}</button>
            ${backTo ? `<button type="button" class="ns-top-back" data-go="${esc(backTo)}">‹ Назад</button>` : ""}
            <nav class="ns-crumbs" aria-label="Хлебные крошки">${crumbsHtml}</nav>
          </div>
          <div class="ns-dash-top-right">
            ${prof.isDemo ? `<span class="ns-pill ns-pill-info" style="font-size:11.5px;">Демо</span>` : ""}
            <button type="button" class="ns-user-pill" data-go="1:3668" title="Профиль и настройки аккаунта">
              <span class="ns-user-avatar">${esc(prof.initials)}</span>
              <span class="ns-user-name">${esc(prof.name)}</span>
            </button>
            <button type="button" class="ns-icon-btn" data-ns-logout title="Выйти из аккаунта" aria-label="Выйти">${ICONS.logout}</button>
          </div>
        </header>
        <main class="ns-sheet">${bodyHtml}</main>
      </div>
    `;

    // Navigation & drawer bindings
    root.querySelectorAll("[data-go]").forEach((el) => {
      el.addEventListener("click", () => {
        root.classList.remove("drawer-open");
        navigateTo(el.dataset.go);
      });
    });

    const openBtn = root.querySelector("[data-ns-open-drawer]");
    if (openBtn) openBtn.addEventListener("click", () => root.classList.toggle("drawer-open"));
    const closeBd = root.querySelector("[data-ns-close-drawer]");
    if (closeBd) closeBd.addEventListener("click", () => root.classList.remove("drawer-open"));

    const logoutBtn = root.querySelector("[data-ns-logout]");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        const api = authApi();
        if (api && api.logout) {
          await api.logout();
        }
        toast("Вы вышли из аккаунта");
        navigateTo("1:1424", { replaceHistory: true });
      });
    }

    const settingsBtn = root.querySelector("[data-ns-settings]");
    if (settingsBtn) {
      settingsBtn.addEventListener("click", () => {
        root.classList.remove("drawer-open");
        if (enh().openInterfaceSettingsModal) enh().openInterfaceSettingsModal();
        else navigateTo("1:3668");
      });
    }

    // Working 3-state theme switcher (fixes stuck Sun icon in Dark Mode!)
    const syncThemeOpts = (mode) => {
      root.querySelectorAll("[data-theme-set]").forEach((b) => {
        b.classList.toggle("active", b.dataset.themeSet === mode);
      });
    };
    root.querySelectorAll("[data-theme-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.themeSet;
        const s = getState();
        s.themeMode = mode;
        if (enh().persistState) enh().persistState();
        const wantDark = mode === "dark" || (mode === "system" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
        if (enh().applyTheme) {
          enh().applyTheme(wantDark);
        } else {
          document.getElementById("stage")?.classList.toggle("theme-dark", wantDark);
          document.body.classList.toggle("page-dark", wantDark);
        }
        syncThemeOpts(mode);
        const labels = { light: "Светлая", dark: "Тёмная", system: "Как в системе" };
        toast("Тема: " + (labels[mode] || mode));
      });
    });

    return root;
  }

  // =========================================================================
  // PACKAGE 2 — 8 Candidate Screens (2.1, 2.2, 2.6, 2.7, 3.2, 3.4, 3.6, 3.7)
  // =========================================================================

  // --- 2.1 Каталог задач (1:1671 + 11 variants) — Live DB Solved / In-Progress Statuses ---
  function renderTasksCatalog({ screenId, navigateTo }) {
    const presetTrack = screenId === "99:10420" ? "Бэкенд" : screenId === "99:11129" ? "Данные и ML" : "all";
    const presetDiff = screenId === "99:11869" ? "Средняя" : screenId === "99:12101" ? "Сложная" : "all";
    const st = getState();
    let dbTaskStatuses = {};

    const root = makeDashboardShell({
      activeNav: "tasks",
      crumbs: [{ label: "Практика" }, { label: "Задачи" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Задачи</h1>
              <p id="ns-t-sub" class="ns-page-sub">Решено 0 из ${TASK_LIST.length}</p>
            </div>
          </div>

          <div class="ns-filter-row">
            <div class="ns-pill-search">
              ${ICONS.search}
              <input id="ns-t-q" placeholder="Название задачи" />
            </div>
            <select id="ns-t-diff" class="ns-select">
              <option value="all" ${presetDiff === "all" ? "selected" : ""}>Любая сложность</option>
              <option value="Средняя" ${presetDiff === "Средняя" ? "selected" : ""}>Средняя</option>
              <option value="Сложная" ${presetDiff === "Сложная" ? "selected" : ""}>Сложная</option>
            </select>
            <select id="ns-t-track" class="ns-select">
              <option value="all" ${presetTrack === "all" ? "selected" : ""}>Все направления (${TASK_LIST.length})</option>
              <option value="Бэкенд" ${presetTrack === "Бэкенд" ? "selected" : ""}>Бэкенд</option>
              <option value="Данные и ML" ${presetTrack === "Данные и ML" ? "selected" : ""}>Данные и ML</option>
            </select>
            <span id="ns-t-cnt" style="margin-left:auto;font-size:13px;color:var(--t-text-faint);">${TASK_LIST.length} задачи</span>
          </div>

          <div class="ns-dtable-head ns-cols-tasks">
            <span>Задача</span>
            <span>Сложность</span>
            <span style="text-align:right;">Мой статус</span>
          </div>
          <div id="ns-t-list"></div>
        </div>
      `
    });

    const listEl = root.querySelector("#ns-t-list");
    const cntEl = root.querySelector("#ns-t-cnt");
    const subEl = root.querySelector("#ns-t-sub");
    function draw() {
      const q = root.querySelector("#ns-t-q").value.trim().toLowerCase();
      const diff = root.querySelector("#ns-t-diff").value;
      const track = root.querySelector("#ns-t-track").value;
      const solvedTotal = TASK_LIST.filter((t) => dbTaskStatuses[t.id] && dbTaskStatuses[t.id].status === "solved").length;
      if (subEl) subEl.textContent = `Решено ${solvedTotal} из ${TASK_LIST.length}`;
      const rows = TASK_LIST.filter((t) => {
        if (diff !== "all" && t.diff !== diff) return false;
        if (track !== "all" && t.track !== track) return false;
        if (q && !`${t.title} ${t.meta} ${t.tags.join(" ")}`.toLowerCase().includes(q)) return false;
        return true;
      });
      cntEl.textContent = `${rows.length} ${ruPlural(rows.length, "задача", "задачи", "задач")}`;
      listEl.innerHTML = rows.length ? rows.map((t) => {
        const ts = dbTaskStatuses[t.id];
        let statusHtml = "";
        if (ts && ts.status === "solved") {
          statusHtml = `<span class="ns-pill ns-pill-positive">Решена${ts.bestScore != null ? " · " + ts.bestScore : ""}</span>`;
        } else if (ts && ts.status === "in_progress") {
          statusHtml = `<span class="ns-pill ns-pill-info">В процессе</span>`;
        } else if (!authApi()?.isHttp && st.wsTaskId === t.id && st.wsLastTestResult && st.wsLastTestResult.passed === st.wsLastTestResult.total) {
          statusHtml = `<span class="ns-pill ns-pill-positive">Решена</span>`;
        }
        return `
          <div class="ns-dtable-row ns-cols-tasks clickable" data-tid="${esc(t.id)}">
            <div>
              <div class="ns-task-title">${esc(t.title)}</div>
              <div class="ns-task-meta">${esc(t.meta)}</div>
            </div>
            <div class="ns-task-diff">${esc(t.diff)}</div>
            <div style="text-align:right;">${statusHtml}</div>
          </div>
        `;
      }).join("") : `<div style="padding:32px;text-align:center;color:var(--t-text-muted);">По вашему запросу задач не найдено</div>`;

      listEl.querySelectorAll("[data-tid]").forEach((row) => {
        row.addEventListener("click", () => {
          if (enh().selectTaskId) enh().selectTaskId(row.dataset.tid);
          navigateTo("1:1872");
        });
      });
    }

    root.querySelector("#ns-t-q").addEventListener("input", draw);
    root.querySelector("#ns-t-diff").addEventListener("change", draw);
    root.querySelector("#ns-t-track").addEventListener("change", draw);
    draw();
    const api = authApi();
    if (api && api.isHttp && api.getMyAttempts) {
      api.getMyAttempts().then((res) => {
        if (res.ok && res.taskStatuses) {
          dbTaskStatuses = res.taskStatuses;
          draw();
        }
      });
    }
    return root;
  }

  // --- 2.2 Условие и выбор режима (1:1872) ---
  function renderTaskCondition({ navigateTo }) {
    const activeId = (enh().getActiveTaskId && enh().getActiveTaskId()) || "orders_dedupe";
    const t = TASK_LIST.find((x) => x.id === activeId) || TASK_LIST[1];

    const root = makeDashboardShell({
      activeNav: "tasks",
      backTo: "1:1671",
      crumbs: [{ label: "Практика" }, { label: "Задачи", go: "1:1671" }, { label: t.title }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-split-right">
            <div>
              <h1 class="ns-page-title">${esc(t.title)}</h1>
              <p class="ns-page-sub" style="margin-bottom:20px;">${esc(t.condMeta)}</p>
              <p style="margin:0 0 10px;font-size:15px;font-weight:500;line-height:1.5;">${esc(t.summary)}</p>
              <p style="margin:0;font-size:14.5px;color:var(--t-text-muted);line-height:1.58;">${esc(t.desc)}</p>

              <div class="ns-kv-list" style="margin-top:22px;">
                <div class="ns-kv-row"><span class="ns-kv-key">Файлы проекта</span><span style="font-family:'IBM Plex Mono',monospace;font-size:13px;white-space:pre-line;">${esc(t.files)}</span></div>
                <div class="ns-kv-row"><span class="ns-kv-key">Тесты</span><span>${esc(t.tests)}</span></div>
                <div class="ns-kv-row"><span class="ns-kv-key">Ограничения</span><span>${esc(t.constraints)}</span></div>
              </div>

              <div class="ns-checks-card">
                <div class="ns-checks-head">
                  <strong style="font-size:14.5px;">Что проверяет эта задача</strong>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${t.tags.map((tg) => `<span style="padding:3px 9px;border-radius:999px;font-size:12px;border:1px solid var(--t-border-default);background:var(--t-bg-sheet);color:var(--t-text-muted);">${esc(tg)}</span>`).join("")}
                  </div>
                </div>
                <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:13.5px;line-height:1.5;color:var(--t-text-primary);">
                  ${t.checks.map((c) => `<li>${c}</li>`).join("")}
                </ul>
              </div>
              <div id="ns-task-rubric-slot" style="margin-top:16px;"></div>
            </div>

            <aside class="ns-card">
              <h2 style="margin:0 0 8px;font-size:16px;font-weight:600;">Решить задачу</h2>
              <p style="margin:0 0 18px;font-size:13.5px;color:var(--t-text-muted);line-height:1.5;">
                Без таймера. Если задача застопорится, в тренировке можно открыть уровневую подсказку (L1–L3 со штрафом к баллу).
              </p>
              <button type="button" class="ns-btn ns-btn-primary ns-btn-block" data-go="1:3955">Начать задачу</button>
              <button type="button" id="ns-cond-history-btn" class="ns-btn ns-btn-outline ns-btn-block" style="margin-top:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                ${(window.__TASK_HISTORY__ && window.__TASK_HISTORY__.HISTORY_ICON) || ""}<span>История решений</span>
              </button>
              <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--t-border-rule);display:flex;flex-direction:column;gap:10px;font-size:13.5px;">
                <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Таймер</span><strong>Нет</strong></div>
                <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Подсказки</span><strong>Адаптивные (L1–L3)</strong></div>
                <div style="display:flex;justify-content:space-between;"><span style="color:var(--t-text-muted);">Сложность</span><strong>${esc(t.diff)}</strong></div>
              </div>
            </aside>
          </div>
        </div>
      `
    });
    const rubSlot = root.querySelector("#ns-task-rubric-slot");
    if (rubSlot && enh().mountTaskRubricCard) {
      enh().mountTaskRubricCard(rubSlot, t.id);
    }
    const condHistBtn = root.querySelector("#ns-cond-history-btn");
    if (condHistBtn) {
      let cachedHist = null;
      const api = authApi();
      if (api && api.isHttp && api.getTaskHistory) {
        api.getTaskHistory(t.id).then((res) => {
          if (!document.contains(condHistBtn)) return;
          if (res && res.ok) {
            cachedHist = res.history || [];
            const lbl = condHistBtn.querySelector("span");
            if (lbl) lbl.textContent = cachedHist.length ? `История решений (${cachedHist.length})` : "История решений";
          }
        });
      }
      condHistBtn.addEventListener("click", () => {
        const th = window.__TASK_HISTORY__;
        if (th && th.openTaskHistoryModal) {
          th.openTaskHistoryModal({
            taskId: t.id,
            taskTitle: t.title,
            initialHistory: cachedHist,
            inWorkspace: false,
            onOpenAttemptReport: (attId) => {
              const a = authApi();
              if (attId && a && a.setViewingAttemptId) {
                a.setViewingAttemptId(attId);
                navigateTo("1:2542");
              }
            }
          });
        }
      });
    }
    return root;
  }

  // --- 2.6 Мои результаты (1:1992, 99:6994, 99:7146) — Live DB Attempts & Skills ---
  function renderMyResults({ screenId, navigateTo }) {
    let tab = screenId === "99:6994" ? "training" : screenId === "99:7146" ? "interview" : "all";
    let items = [];
    let skills = [];
    let loading = true;

    const root = makeDashboardShell({
      activeNav: "results",
      crumbs: [{ label: "Практика" }, { label: "Результаты" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Мои результаты</h1>
              <p class="ns-page-sub">Тренировки видите только вы. Собеседования проверяет и оценивает команда, которая пригласила.</p>
            </div>
          </div>

          <div class="ns-split-right">
            <div>
              <div class="ns-utabs" id="ns-res-tabs">
                <button type="button" class="ns-utab ${tab === "all" ? "active" : ""}" data-tab="all">Все <span id="ns-res-cnt-all" class="ns-utab-cnt">0</span></button>
                <button type="button" class="ns-utab ${tab === "training" ? "active" : ""}" data-tab="training">Тренировки <span id="ns-res-cnt-trn" class="ns-utab-cnt">0</span></button>
                <button type="button" class="ns-utab ${tab === "interview" ? "active" : ""}" data-tab="interview">Собеседования <span id="ns-res-cnt-int" class="ns-utab-cnt">0</span></button>
              </div>
              <div class="ns-table-head">
                <span>Задача</span>
                <span>Итог</span>
              </div>
              <div id="ns-res-list"><div style="padding:24px;text-align:center;color:var(--t-text-muted);">Загрузка результатов…</div></div>
            </div>

            <aside class="ns-card">
              <h2 style="margin:0 0 12px;font-size:16px;font-weight:600;">Навыки по тренировкам</h2>
              <div id="ns-res-skills"><p style="margin:0;font-size:13px;color:var(--t-text-muted);">Загрузка…</p></div>
            </aside>
          </div>
        </div>
      `
    });

    const listEl = root.querySelector("#ns-res-list");
    const skillsEl = root.querySelector("#ns-res-skills");
    function draw() {
      const cntAll = items.length;
      const cntTrn = items.filter((x) => x.mode !== "interview").length;
      const cntInt = items.filter((x) => x.mode === "interview").length;
      root.querySelector("#ns-res-cnt-all").textContent = String(cntAll);
      root.querySelector("#ns-res-cnt-trn").textContent = String(cntTrn);
      root.querySelector("#ns-res-cnt-int").textContent = String(cntInt);

      if (loading) {
        listEl.innerHTML = `<div style="padding:24px;text-align:center;color:var(--t-text-muted);">Загрузка результатов…</div>`;
        return;
      }

      skillsEl.innerHTML = skills.length ? skills.map((s) => `
        <div class="ns-skill-row">
          <span>${esc(s.name)}</span>
          <div class="ns-skill-track"><div class="ns-skill-fill ${s.low ? "low" : ""}" style="width:${Math.min(100, (s.val / (s.max || 5)) * 100)}%;"></div></div>
          <span style="text-align:right;color:var(--t-text-muted);font-variant-numeric:tabular-nums;">${s.val}/${s.max || 5}</span>
        </div>
      `).join("") : `<p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">Решите первую задачу в каталоге, чтобы увидеть динамику навыков.</p>`;

      const filtered = tab === "all"
        ? items
        : tab === "interview"
        ? items.filter((i) => i.mode === "interview")
        : items.filter((i) => i.mode !== "interview");

      const gradedCountsByTask = {};
      items.forEach((x) => {
        if (x.mode !== "interview" && x.status === "graded") {
          gradedCountsByTask[x.taskId] = (gradedCountsByTask[x.taskId] || 0) + 1;
        }
      });

      listEl.innerHTML = filtered.length ? filtered.map((i) => {
        const isInt = i.mode === "interview";
        const dt = fmtShortDate(i.submittedAt || i.createdAt);
        const meta = isInt
          ? `Собеседование · «${i.teamName || "Команда"}»${dt ? " · " + dt : ""}`
          : `Тренировка${dt ? " · " + dt : ""}${i.testsTotal ? ` · тесты ${i.testsPassed ?? 0}/${i.testsTotal}` : ""}`;
        const histCount = !isInt && i.status === "graded" ? (gradedCountsByTask[i.taskId] || 0) : 0;
        const histBtnHtml = histCount >= 2
          ? `<button type="button" class="th-row-btn" data-res-history="${esc(i.taskId)}" data-res-title="${esc(i.taskTitle || i.taskId)}" title="Посмотреть все прошлые решения этой задачи">${(window.__TASK_HISTORY__ && window.__TASK_HISTORY__.HISTORY_ICON) || ""}<span>История (${histCount})</span></button>`
          : "";
        let rightHtml = "";
        const isIntInProgress = isInt && (i.status === "in_progress" || i.status === "comprehension");
        const isIntPublished = isInt && Boolean(i.resultPublished || i.invitationStatus === "accepted_hire") && i.score != null;
        if (isInt) {
          if (isIntInProgress) {
            rightHtml = `<span class="ns-pill ns-pill-warning">В процессе</span>`;
          } else if (isIntPublished) {
            rightHtml = `<div style="display:flex;align-items:center;gap:10px;"><span class="ns-pill ns-pill-positive">Принято командой</span><strong style="font-size:15px;font-variant-numeric:tabular-nums;">${i.score}</strong></div>`;
          } else {
            rightHtml = `<span class="ns-pill ns-pill-info">${esc(i.pill || "На проверке у команды")}</span>`;
          }
        } else if (i.status === "graded" && i.score != null) {
          rightHtml = `<div style="display:flex;align-items:center;gap:10px;">${histBtnHtml}<strong style="font-size:15px;font-variant-numeric:tabular-nums;">${i.score}</strong></div>`;
        } else {
          rightHtml = `<span class="ns-pill ns-pill-neutral">В процессе</span>`;
        }
        return `
          <div class="ns-task-row" data-my-att="${esc(i.id)}">
            <div>
              <div class="ns-task-title">${esc(i.taskTitle || i.taskId)}</div>
              <div class="ns-task-meta">${esc(meta)}</div>
            </div>
            <div>${rightHtml}</div>
          </div>
        `;
      }).join("") : `<div style="padding:32px 16px;text-align:center;color:var(--t-text-muted);border:1px dashed var(--t-border-subtle);border-radius:var(--t-radius-card, 12px);">Пока нет завершённых попыток. Выберите задачу в каталоге, чтобы начать.</div>`;

      listEl.querySelectorAll("[data-res-history]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const th = window.__TASK_HISTORY__;
          if (th && th.openTaskHistoryModal) {
            th.openTaskHistoryModal({
              taskId: btn.dataset.resHistory,
              taskTitle: btn.dataset.resTitle,
              inWorkspace: false,
              onOpenAttemptReport: (attId) => {
                const a = authApi();
                if (attId && a && a.setViewingAttemptId) {
                  a.setViewingAttemptId(attId);
                  navigateTo("1:2542");
                }
              }
            });
          }
        });
      });

      listEl.querySelectorAll("[data-my-att]").forEach((row) => {
        row.addEventListener("click", () => {
          const att = items.find((x) => x.id === row.dataset.myAtt);
          if (!att) return;
          const api = authApi();
          if (att.mode === "interview") {
            const isIntStillOpen = att.status === "in_progress" || att.status === "comprehension" || att.invitationStatus === "solving";
            if (isIntStillOpen) {
              if (api && api.setActiveInvitation && att.invitationId) {
                api.setActiveInvitation({
                  id: att.invitationId,
                  taskId: att.taskId,
                  taskTitle: att.taskTitle,
                  teamName: att.teamName,
                  status: att.invitationStatus || "solving"
                });
              }
              if (enh().selectTaskId) enh().selectTaskId(att.taskId);
              navigateTo(att.invitationId ? "1:4039" : "1:2313");
              return;
            }
            if ((att.resultPublished || att.invitationStatus === "accepted_hire") && att.id) {
              if (api && api.setViewingAttemptId) api.setViewingAttemptId(att.id);
              navigateTo("1:2542");
              return;
            }
            if (api && api.setLastSubmissionInfo) {
              api.setLastSubmissionInfo({
                attemptId: att.id,
                taskId: att.taskId,
                taskTitle: att.taskTitle,
                teamName: att.teamName,
                submittedAt: att.submittedAt || att.createdAt,
                invitationStatus: att.invitationStatus,
                score: att.score,
                resultPublished: Boolean(att.resultPublished)
              });
            }
            navigateTo("114:12321");
          } else if (att.status === "graded") {
            if (api && api.setViewingAttemptId) api.setViewingAttemptId(att.id);
            navigateTo("1:2542");
          } else {
            if (enh().selectTaskId) enh().selectTaskId(att.taskId);
            navigateTo("1:3955");
          }
        });
      });
    }

    root.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        tab = btn.dataset.tab;
        root.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
        draw();
      });
    });

    const api = authApi();
    if (api && api.isHttp && api.getMyAttempts) {
      api.getMyAttempts().then((res) => {
        loading = false;
        if (res.ok) {
          items = res.attempts || [];
          skills = res.skillAverages || [];
        }
        draw();
      });
    } else {
      loading = false;
      draw();
    }
    return root;
  }

  // --- 2.7 Собеседование на проверке (114:12321) & 3.7 Решение отправлено (114:12178) ---
  function renderSubmissionStatus({ isSent, navigateTo }) {
    const title = isSent ? "Решение отправлено" : "Собеседование на проверке";
    const activeNav = isSent ? "invites" : "results";
    const backTo = isSent ? "1:2313" : "1:1992";
    const backLabel = isSent ? "К приглашениям" : "К результатам";
    const parentCrumb = isSent ? { label: "Приглашения", go: "1:2313" } : { label: "Результаты", go: "1:1992" };
    const api = authApi();
    const info = (api && api.getLastSubmissionInfo && api.getLastSubmissionInfo())
      || (api && api.getActiveInvitation && api.getActiveInvitation())
      || {};
    const prof = getProfile();
    const taskTitle = info.taskTitle || "Задача собеседования";
    const teamName = info.teamName || "Команда";
    const submittedDate = info.submittedAt ? fmtShortDate(info.submittedAt) : "сегодня";
    const emailTxt = prof.email || "вашу почту";
    const invStatus = info.invitationStatus || info.status || "submitted";
    const isPublished = invStatus === "accepted_hire" && info.score != null;
    const step2Done = invStatus === "accepted_hire" || invStatus === "rejected";
    const effectiveTitle = isPublished ? "Оценка принята командой" : title;

    const root = makeDashboardShell({
      activeNav,
      backTo,
      crumbs: [{ label: "Практика" }, parentCrumb, { label: effectiveTitle }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page-narrow">
          <h1 class="ns-page-title">${esc(effectiveTitle)}</h1>
          <p class="ns-page-sub" style="margin-bottom:24px;">${esc(taskTitle)} · ${esc(formatTeamPhrase(teamName))} · сдано ${esc(submittedDate)}</p>

          ${isPublished ? `
            <div class="ns-card" style="margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;border-color:var(--t-status-positive, #15803d);">
              <div>
                <div style="font-size:12.5px;color:var(--t-text-muted);margin-bottom:4px;">Итоговая оценка команды «${esc(teamName)}»</div>
                <div style="display:flex;align-items:baseline;gap:8px;">
                  <strong style="font-size:32px;line-height:1.05;font-variant-numeric:tabular-nums;">${esc(info.score)}</strong>
                  <span style="font-size:14px;color:var(--t-text-muted);">/ 100 баллов</span>
                </div>
              </div>
              ${info.attemptId ? `<button type="button" id="ns-sub-open-report" class="ns-btn ns-btn-primary">Открыть подробный разбор →</button>` : ""}
            </div>
          ` : ""}

          <div class="ns-card" style="margin-bottom:22px;">
            <h2 style="margin:0 0 10px;font-size:16px;font-weight:600;">Что дальше</h2>
            <div class="ns-step-list">
              <div class="ns-step-item">
                <span class="ns-step-circle done">✓</span>
                <div>
                  <div style="font-size:14.5px;font-weight:600;">Решение и ответы отправлены команде</div>
                  <div style="font-size:13px;color:var(--t-text-muted);margin-top:2px;">Зафиксировано в базе · ${esc(submittedDate)}</div>
                </div>
              </div>
              <div class="ns-step-item">
                <span class="ns-step-circle ${step2Done ? "done" : ""}">${step2Done ? "✓" : "2"}</span>
                <div>
                  <div style="font-size:14.5px;font-weight:600;">Тимлид команды проверит работу</div>
                  <div style="font-size:13px;color:var(--t-text-muted);margin-top:2px;">${step2Done ? "Проверка завершена командой" : "Отчёт уже доступен команде в разделе «Кандидаты»"}</div>
                </div>
              </div>
              <div class="ns-step-item">
                <span class="ns-step-circle ${step2Done ? "done" : ""}">${step2Done ? "✓" : "3"}</span>
                <div>
                  <div style="font-size:14.5px;font-weight:600;">Команда напишет о решении</div>
                  <div style="font-size:13px;color:var(--t-text-muted);margin-top:2px;">На ${esc(emailTxt)} и здесь, в «Приглашениях»</div>
                </div>
              </div>
            </div>
          </div>

          <p style="margin:0 0 22px;font-size:14px;color:var(--t-text-muted);line-height:1.55;">
            ${isPublished
              ? "Тимлид принял и зафиксировал итоговую оценку. Вы можете открыть подробный разбор по навыкам или потренироваться на этой задаче самостоятельно."
              : "Оценку и разбор видит только команда, которая вас пригласила. Как только тимлид примет оценку, она появится здесь и в разделе «Результаты»."}
          </p>

          <div style="display:flex;gap:12px;flex-wrap:wrap;">
            <button type="button" class="ns-btn ns-btn-primary" data-go="${esc(backTo)}">${esc(backLabel)}</button>
            <button type="button" id="ns-sub-practice" class="ns-btn ns-btn-outline">Потренироваться на этой задаче</button>
          </div>
        </div>
      `
    });
    const openRepBtn = root.querySelector("#ns-sub-open-report");
    if (openRepBtn && info.attemptId) {
      openRepBtn.addEventListener("click", () => {
        if (api && api.setViewingAttemptId) api.setViewingAttemptId(info.attemptId);
        navigateTo("1:2542");
      });
    }
    const prBtn = root.querySelector("#ns-sub-practice");
    if (prBtn) {
      prBtn.addEventListener("click", () => {
        if (info.taskId && enh().selectTaskId) enh().selectTaskId(info.taskId);
        navigateTo("1:1872");
      });
    }
    return root;
  }

  function fmtShortDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  }

  // --- 3.2 Приглашения (1:2313, 1:2432) — Live DB-backed Candidate Invitations ---
  function renderInvitations({ screenId, navigateTo }) {
    let tab = screenId === "1:2432" ? "done" : "pending";
    let pendingList = [];
    let doneList = [];
    let loading = true;

    const root = makeDashboardShell({
      activeNav: "invites",
      crumbs: [{ label: "Практика" }, { label: "Приглашения" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page-narrow">
          <h1 class="ns-page-title">Приглашения</h1>
          <p class="ns-page-sub" style="margin-bottom:22px;">Задачи от компаний. Решаются один раз, с таймером.</p>

          <div class="ns-utabs">
            <button type="button" class="ns-utab ${tab === "pending" ? "active" : ""}" data-itab="pending">Ждут решения <span id="ns-inv-cnt-p" class="ns-utab-cnt">0</span></button>
            <button type="button" class="ns-utab ${tab === "done" ? "active" : ""}" data-itab="done">Сданы <span id="ns-inv-cnt-d" class="ns-utab-cnt">0</span></button>
          </div>

          <div id="ns-inv-body"><div style="padding:24px;text-align:center;color:var(--t-text-muted);">Загрузка приглашений…</div></div>

          <div style="margin-top:32px;">
            <div class="ns-label" style="margin-bottom:8px;">Новый код приглашения</div>
            <div class="ns-invite-row">
              <input id="ns-inv-new-code" class="ns-input" style="max-width:260px;" value="" placeholder="Например: K7-4FQ" />
              <button type="button" id="ns-inv-accept" class="ns-btn ns-btn-outline" style="height:44px;padding:0 22px;">Принять</button>
            </div>
            <div id="ns-inv-acc-err" style="display:none;margin-top:8px;font-size:13px;color:var(--t-status-negative, #c4242a);"></div>
          </div>
        </div>
      `
    });

    const bodyEl = root.querySelector("#ns-inv-body");
    const cntPEl = root.querySelector("#ns-inv-cnt-p");
    const cntDEl = root.querySelector("#ns-inv-cnt-d");

    function draw() {
      if (cntPEl) cntPEl.textContent = String(pendingList.length);
      if (cntDEl) cntDEl.textContent = String(doneList.length);
      const navBadge = root.querySelector('.ns-nav-item[data-go="1:2313"] .ns-nav-badge');
      if (navBadge) {
        navBadge.textContent = String(pendingList.length);
        navBadge.style.display = pendingList.length > 0 ? "" : "none";
      }

      if (loading) {
        bodyEl.innerHTML = `<div style="padding:24px;text-align:center;color:var(--t-text-muted);">Загрузка приглашений…</div>`;
        return;
      }

      const items = tab === "pending" ? pendingList : doneList;
      if (!items.length) {
        bodyEl.innerHTML = `<div style="padding:32px 16px;text-align:center;color:var(--t-text-muted);border:1px dashed var(--t-border-subtle);border-radius:var(--t-radius-card, 12px);">${tab === "pending" ? "Пока нет активных приглашений. Введите код ниже или дождитесь приглашения от компании." : "Пока нет сданных собеседований."}</div>`;
        return;
      }

      if (tab === "pending") {
        bodyEl.innerHTML = items.map((inv) => {
          const hrs = Math.round((Number(inv.timeLimitMin || 180) / 60) * 10) / 10;
          const parts = [
            `«${inv.teamName}»`,
            inv.vacancy ? `вакансия «${inv.vacancy}»` : "",
            inv.expiresAt ? `до ${fmtShortDate(inv.expiresAt)}` : "",
            `${hrs} ч на решение`
          ].filter(Boolean);
          const btnLabel = inv.status === "solving" ? "Продолжить" : "Открыть";
          return `
            <div class="ns-task-row" style="cursor:default;">
              <div>
                <div class="ns-task-title">${esc(inv.taskTitle)}</div>
                <div class="ns-task-meta">${esc(parts.join(" · "))}</div>
              </div>
              <button type="button" class="ns-btn ns-btn-primary" data-open-inv="${esc(inv.id)}">${btnLabel}</button>
            </div>
          `;
        }).join("");

        bodyEl.querySelectorAll("[data-open-inv]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const inv = pendingList.find((x) => x.id === btn.dataset.openInv);
            if (!inv) return;
            const api = authApi();
            if (api && api.setActiveInvitation) api.setActiveInvitation(inv);
            if (enh().selectTaskId) enh().selectTaskId(inv.taskId);
            // Already started interview -> resume directly in IDE (1:4039), skip rules screen!
            navigateTo(inv.status === "solving" ? "1:4039" : "1:3442");
          });
        });
      } else {
        bodyEl.innerHTML = items.map((inv) => {
          const isPublished = inv.status === "accepted_hire" && inv.score != null;
          const statusLbl = inv.status === "accepted_hire" ? "Принято командой"
            : inv.status === "rejected" ? "Рассмотрено"
            : inv.status === "expired" ? "Срок истёк"
            : "На проверке у команды";
          const parts = [
            `«${inv.teamName}»`,
            inv.vacancy ? `вакансия «${inv.vacancy}»` : "",
            inv.submittedAt ? `сдано ${fmtShortDate(inv.submittedAt)}` : ""
          ].filter(Boolean);
          const rightEl = isPublished
            ? `<div style="display:flex;align-items:center;gap:10px;"><span class="ns-pill ns-pill-positive">${esc(statusLbl)}</span><strong style="font-size:15px;font-variant-numeric:tabular-nums;">${inv.score}</strong></div>`
            : `<span class="ns-pill ns-pill-info">${esc(statusLbl)}</span>`;
          return `
            <div class="ns-task-row" data-done-inv="${esc(inv.id)}">
              <div>
                <div class="ns-task-title">${esc(inv.taskTitle)}</div>
                <div class="ns-task-meta">${esc(parts.join(" · "))}</div>
              </div>
              ${rightEl}
            </div>
          `;
        }).join("");
        bodyEl.querySelectorAll("[data-done-inv]").forEach((row) => {
          row.addEventListener("click", () => {
            const inv = doneList.find((x) => x.id === row.dataset.doneInv);
            const api = authApi();
            if (inv && inv.status === "accepted_hire" && inv.attemptId) {
              if (api && api.setViewingAttemptId) api.setViewingAttemptId(inv.attemptId);
              navigateTo("1:2542");
              return;
            }
            if (inv && api && api.setLastSubmissionInfo) {
              api.setLastSubmissionInfo({
                attemptId: inv.attemptId,
                taskId: inv.taskId,
                taskTitle: inv.taskTitle,
                teamName: inv.teamName,
                submittedAt: inv.submittedAt,
                invitationStatus: inv.status,
                score: inv.score,
                resultPublished: Boolean(inv.resultPublished)
              });
            }
            navigateTo("114:12321");
          });
        });
      }
    }

    async function loadData() {
      const api = authApi();
      if (!api || !api.isHttp || !api.getMyInvitations) {
        loading = false;
        draw();
        return;
      }
      const res = await api.getMyInvitations();
      loading = false;
      if (res.ok) {
        pendingList = res.pending || [];
        doneList = res.done || [];
      }
      draw();
    }

    root.querySelectorAll("[data-itab]").forEach((b) => {
      b.addEventListener("click", () => {
        tab = b.dataset.itab;
        root.querySelectorAll("[data-itab]").forEach((x) => x.classList.toggle("active", x.dataset.itab === tab));
        draw();
      });
    });

    root.querySelector("#ns-inv-accept").addEventListener("click", async () => {
      const errEl = root.querySelector("#ns-inv-acc-err");
      const btn = root.querySelector("#ns-inv-accept");
      const inp = root.querySelector("#ns-inv-new-code");
      const code = (inp?.value || "").trim();
      errEl.style.display = "none";
      if (!code) {
        toast("Введите код приглашения");
        return;
      }
      const api = authApi();
      if (!api || !api.isHttp || !api.acceptInviteCode) {
        if (api) api.setPendingInviteCode(code);
        navigateTo("1:1612");
        return;
      }
      btn.disabled = true;
      const res = await api.acceptInviteCode(code);
      btn.disabled = false;
      if (!res.ok) {
        errEl.textContent = res.error || "Код не найден.";
        errEl.style.display = "block";
        return;
      }
      inp.value = "";
      toast(`Приглашение принято: ${res.invitation.taskTitle}`);
      tab = "pending";
      root.querySelectorAll("[data-itab]").forEach((x) => x.classList.toggle("active", x.dataset.itab === "pending"));
      await loadData();
    });

    loadData();
    return root;
  }

  // --- 3.4 Правила перед стартом (1:3442) — Dynamic Active Invitation Rules ---
  function renderInterviewRules({ navigateTo }) {
    const api = authApi();
    const inv = (api && api.getActiveInvitation && api.getActiveInvitation()) || null;
    const taskTitle = (inv && inv.taskTitle) || (TASK_LIST.find((t) => t.id === (enh().getActiveTaskId && enh().getActiveTaskId()))?.title) || "Сервис заказов: дедупликация";
    const teamName = (inv && inv.teamName) || "Команда";
    const hrs = inv ? Math.round((Number(inv.timeLimitMin || 180) / 60) * 10) / 10 : 3;
    const runsTxt = inv
      ? (inv.testRunLimit ? `${inv.testRunLimit} запусков проверочных тестов на весь проект.` : "Без ограничений на запуски тестов.")
      : "10 запусков проверочных тестов на весь проект.";
    const aiTxt = inv && inv.aiAllowed === false
      ? "Отключён для этой задачи. Оценивается только код и тесты."
      : "Разрешён. Оценивается, как вы им пользуетесь";

    const root = makeDashboardShell({
      activeNav: "invites",
      backTo: "1:2313",
      crumbs: [{ label: "Практика" }, { label: "Приглашения", go: "1:2313" }, { label: "Правила перед стартом" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page-narrow">
          <h1 class="ns-page-title">Правила перед стартом</h1>
          <p class="ns-page-sub" style="margin-bottom:20px;">${esc(taskTitle)} · режим собеседования</p>

          <div class="ns-kv-list" style="margin-top:0;">
            <div class="ns-kv-row"><span class="ns-kv-key">Время</span><span>${hrs} ч. Когда время выйдет, решение сдастся само</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Тесты</span><span>${esc(runsTxt)} Свои скрипты и проверки запускайте сколько угодно.</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">ИИ-помощник</span><span>${esc(aiTxt)}</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Запись</span><span>Запросы, вставки кода и запуски тестов. Путь и оценку видит только ${esc(formatTeamPhrase(teamName))}</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Подсказки</span><span>Нет (отключены в режиме собеседования)</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Оценка</span><span>По профилю метрик команды: навыки работы с ИИ + поведение кода и скрытые тесты.</span></div>
          </div>

          <div style="margin-top:22px;">
            <button type="button" class="ns-link-back" style="margin-bottom:0;font-weight:500;" data-go="1:3829">
              ${ICONS.help}
              <span>Как считается оценка</span>
            </button>
          </div>

          <label class="ns-check-row" style="margin-top:22px;">
            <input type="checkbox" id="ns-rules-ok" checked />
            <span>Правила прочитаны и понятны</span>
          </label>

          <div style="margin-top:20px;">
            <button type="button" id="ns-rules-start" class="ns-btn ns-btn-primary">Начать и запустить таймер</button>
          </div>
        </div>
      `
    });

    const cb = root.querySelector("#ns-rules-ok");
    const startBtn = root.querySelector("#ns-rules-start");
    const sync = () => {
      startBtn.disabled = !cb.checked;
      startBtn.style.opacity = cb.checked ? "1" : "0.5";
      startBtn.style.cursor = cb.checked ? "pointer" : "not-allowed";
    };
    cb.addEventListener("change", sync);
    startBtn.addEventListener("click", async () => {
      if (!cb.checked) return;
      if (inv && inv.taskId && enh().selectTaskId) {
        enh().selectTaskId(inv.taskId);
      }
      if (api && api.isHttp && api.startAttempt && inv && inv.id) {
        startBtn.disabled = true;
        startBtn.textContent = "Запускаем попытку…";
        const res = await api.startAttempt({ invitationId: inv.id });
        startBtn.disabled = false;
        startBtn.textContent = "Начать и запустить таймер";
        if (!res.ok) {
          toast(res.error || "Не удалось запустить собеседование.");
          return;
        }
      }
      navigateTo("1:4039");
    });
    sync();
    return root;
  }

  // --- 3.6 Контрольные вопросы после сдачи (1:3559) — Dynamic Task Q&A + Server Grading ---
  function renderPostSubmitQuestions({ navigateTo }) {
    const api = authApi();
    const st = getState();
    const activeAtt = (api && api.getActiveAttempt && api.getActiveAttempt()) || null;
    const attemptId = (activeAtt && activeAtt.attempt && activeAtt.attempt.id) || st.wsAttemptId || null;
    let questions = [];
    let taskTitle = (activeAtt && activeAtt.attempt && activeAtt.attempt.taskTitle) || (st.wsTaskMeta && st.wsTaskMeta.title) || "Задача собеседования";

    const root = makeDashboardShell({
      activeNav: "invites",
      backTo: "1:2313",
      crumbs: [{ label: "Практика" }, { label: "Приглашения", go: "1:2313" }, { label: "Вопросы о решении" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page-narrow">
          <h1 class="ns-page-title">Контрольные вопросы о решении</h1>
          <p id="ns-q-sub" class="ns-page-sub" style="margin-bottom:24px;">${esc(taskTitle)} · ответьте своими словами: ответы входят в оценку команды.</p>

          <form id="ns-q-form" style="display:flex;flex-direction:column;gap:22px;">
            <div id="ns-q-fields" style="display:flex;flex-direction:column;gap:20px;">
              <div style="padding:24px;text-align:center;color:var(--t-text-muted);">Загрузка вопросов по задаче…</div>
            </div>
            <div id="ns-q-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);"></div>
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
              <button type="button" class="ns-btn ns-btn-outline" data-go="1:4039">← Вернуться к задаче</button>
              <button type="submit" id="ns-q-submit" class="ns-btn ns-btn-primary">Отправить решение команде</button>
            </div>
          </form>
        </div>
      `
    });

    const fieldsEl = root.querySelector("#ns-q-fields");
    const subEl = root.querySelector("#ns-q-sub");
    const errEl = root.querySelector("#ns-q-err");
    const btn = root.querySelector("#ns-q-submit");

    function validate() {
      const areas = Array.from(fieldsEl.querySelectorAll("textarea[data-qid]"));
      if (!areas.length) {
        btn.disabled = false;
        btn.style.opacity = "1";
        return;
      }
      let allOk = true;
      areas.forEach((ta) => {
        const stEl = fieldsEl.querySelector(`[data-qst="${ta.dataset.qid}"]`);
        const ok = ta.value.trim().length >= 1;
        if (!ok) allOk = false;
        if (stEl) {
          stEl.textContent = ok ? "Ответ заполнен" : "Напишите ответ своими словами";
          stEl.style.color = ok ? "var(--t-status-positive)" : "var(--t-text-faint)";
        }
      });
      btn.disabled = !allOk;
      btn.style.opacity = allOk ? "1" : "0.55";
    }

    function renderFields() {
      if (!questions.length) {
        fieldsEl.innerHTML = `<div style="padding:18px;border:1px solid var(--t-border-rule);border-radius:10px;font-size:14px;color:var(--t-text-muted);">Для этой задачи контрольных вопросов нет — нажмите кнопку ниже, чтобы отправить решение команде.</div>`;
        validate();
        return;
      }
      fieldsEl.innerHTML = questions.map((q, idx) => `
        <div class="ns-field">
          <label class="ns-label" style="font-size:15px;font-weight:600;user-select:none;" data-no-copy="1">${idx + 1}. ${esc(q.question)}</label>
          <textarea class="ns-textarea" data-qid="${esc(q.id)}" placeholder="Объясните своими словами (1–3 предложения)..." rows="4"></textarea>
          <span data-qst="${esc(q.id)}" style="font-size:12.5px;color:var(--t-text-faint);">Напишите ответ своими словами</span>
        </div>
      `).join("");
      fieldsEl.querySelectorAll("[data-no-copy]").forEach((lbl) => {
        lbl.addEventListener("copy", (e) => e.preventDefault());
        lbl.addEventListener("contextmenu", (e) => e.preventDefault());
      });
      fieldsEl.querySelectorAll("textarea[data-qid]").forEach((ta) => {
        ta.addEventListener("input", validate);
      });
      validate();
    }

    async function loadQuestions() {
      if (api && api.isHttp && attemptId && api.startComprehension) {
        const res = await api.startComprehension(attemptId, {
          currentCode: st.wsCode || undefined,
          log: Array.isArray(st.wsLog) ? st.wsLog : undefined
        });
        if (res.ok) {
          questions = Array.isArray(res.questions) ? res.questions : [];
          taskTitle = res.taskTitle || taskTitle;
          const lt = res.lastTestResult;
          const testsTxt = lt && typeof lt.passed === "number" ? ` · видимые тесты ${lt.passed} из ${lt.total}` : "";
          subEl.textContent = `${taskTitle}${testsTxt} · ответьте своими словами: ответы входят в оценку команды.`;
          renderFields();
          return;
        }
      }
      if (st.wsTaskMeta && Array.isArray(st.wsTaskMeta.comprehensionQuestions) && st.wsTaskMeta.comprehensionQuestions.length) {
        questions = st.wsTaskMeta.comprehensionQuestions;
      }
      renderFields();
    }

    root.querySelector("#ns-q-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      errEl.style.display = "none";
      const answers = Array.from(fieldsEl.querySelectorAll("textarea[data-qid]")).map((ta) => {
        const qObj = questions.find((q) => q.id === ta.dataset.qid);
        return { id: ta.dataset.qid, question: qObj ? qObj.question : "", answer: ta.value.trim() };
      });
      st.interviewAnswers = answers.map((a) => a.answer);
      st.wsComprehensionAnswers = answers;
      if (enh().persistState) enh().persistState();

      if (api && api.isHttp && attemptId && api.submitAttempt) {
        btn.disabled = true;
        btn.textContent = "Оцениваем и отправляем команде…";
        const loader = document.getElementById("calc-loader");
        if (loader) loader.classList.add("open");
        const res = await api.submitAttempt(attemptId, {
          code: st.wsCode || undefined,
          log: Array.isArray(st.wsLog) ? st.wsLog : undefined,
          comprehensionAnswers: answers,
          verifiedBeforeInsert: Boolean(st.wsVerifiedBeforeInsert),
          manualReviewed: Boolean(st.wsManualReviewed),
          diffsReviewed: Math.max(st.wsDiffsReviewedCount || 0, st.wsManualReviewed ? 1 : 0),
          editedCodeManually: Boolean(st.wsEditedManually)
        });
        if (loader) loader.classList.remove("open");
        btn.disabled = false;
        btn.textContent = "Отправить решение команде";
        if (!res.ok) {
          errEl.textContent = res.error || "Не удалось отправить решение.";
          errEl.style.display = "block";
          return;
        }
        if (api.setLastSubmissionInfo) {
          api.setLastSubmissionInfo({
            taskId: res.taskId,
            taskTitle: res.taskTitle || taskTitle,
            teamName: res.teamName || (api.getActiveInvitation && api.getActiveInvitation()?.teamName) || "Команда",
            submittedAt: res.submittedAt,
            invitationStatus: res.invitationStatus || "submitted"
          });
        }
        if (api.setActiveAttempt) api.setActiveAttempt(null);
        if (api.bootstrap) api.bootstrap().catch(() => {});
      }
      navigateTo("114:12178");
    });

    loadQuestions();
    return root;
  }

  // =========================================================================
  // PACKAGE 3 — 6 Hiring & Account Screens (4.1, 4.2, 5.1, 5.2, 6.1, 6.2)
  // =========================================================================

  // --- 4.1 Кандидаты (1:4154 + 4 filter variants) — Live 1:N Candidates & Task Filter ---
  function renderCandidates({ screenId, navigateTo }) {
    let tab = screenId === "25:4133" ? "waiting" : screenId === "25:4329" ? "solving" : screenId === "25:4523" ? "invited" : screenId === "25:4717" ? "accepted" : "all";
    let taskFilter = "all";
    let candFilter = "all";
    let allCandidates = [];
    let availableTasks = [];
    let availableCandidates = [];
    let expandedCandIds = new Set();
    let counts = { all: 0, waiting: 0, solving: 0, invited: 0, accepted: 0 };
    let loading = true;

    const statusMeta = {
      waiting:  { label: "Ждёт решения", dot: "ns-dot-orange", pill: "ns-st-waiting" },
      accepted: { label: "Принято", dot: "ns-dot-green", pill: "ns-st-accepted" },
      solving:  { label: "Решает задачу", dot: "ns-dot-blue", pill: "ns-st-solving" },
      invited:  { label: "Приглашение отправлено", dot: "ns-dot-gray", pill: "ns-st-invited" },
      rejected: { label: "Отклонён", dot: "ns-dot-red", pill: "ns-st-rejected" }
    };

    const root = makeDashboardShell({
      activeNav: "candidates",
      crumbs: [{ label: "Найм" }, { label: "Кандидаты" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Кандидаты</h1>
              <p id="ns-c-sub" class="ns-page-sub">Загрузка списка кандидатов…</p>
            </div>
            <div class="ns-head-actions">
              <button type="button" class="ns-btn ns-btn-outline" data-go="65:8652">${ICONS.compare}<span>Сравнить</span></button>
              <button type="button" class="ns-btn ns-btn-primary" data-go="1:4348">Пригласить кандидата</button>
            </div>
          </div>

          <div class="ns-utabs">
            <button type="button" class="ns-utab ${tab === "all" ? "active" : ""}" data-ctab="all">Все <span id="ns-ct-all" class="ns-utab-cnt">0</span></button>
            <button type="button" class="ns-utab ${tab === "waiting" ? "active" : ""}" data-ctab="waiting">Ждут решения <span id="ns-ct-waiting" class="ns-utab-cnt">0</span></button>
            <button type="button" class="ns-utab ${tab === "solving" ? "active" : ""}" data-ctab="solving">Решают <span id="ns-ct-solving" class="ns-utab-cnt">0</span></button>
            <button type="button" class="ns-utab ${tab === "invited" ? "active" : ""}" data-ctab="invited">Не начали <span id="ns-ct-invited" class="ns-utab-cnt">0</span></button>
            <button type="button" class="ns-utab ${tab === "accepted" ? "active" : ""}" data-ctab="accepted">Приняты <span id="ns-ct-accepted" class="ns-utab-cnt">0</span></button>
          </div>

          <div class="ns-filter-row" style="margin-top:0;flex-wrap:wrap;">
            <div class="ns-pill-search">
              ${ICONS.search}
              <input id="ns-c-q" placeholder="Поиск по имени, почте или коду" />
            </div>
            <select id="ns-c-cand" class="ns-select" aria-label="Фильтр по кандидату">
              <option value="all">Все кандидаты</option>
            </select>
            <select id="ns-c-task" class="ns-select" aria-label="Фильтр по задаче">
              <option value="all">Все задачи</option>
            </select>
            <span id="ns-c-cnt" style="margin-left:auto;font-size:13px;color:var(--t-text-faint);">0 из 0</span>
          </div>

          <div class="ns-dtable-head ns-cols-cands">
            <span>Кандидат</span>
            <span>Задача</span>
            <span>Статус</span>
            <span>Итог</span>
            <span></span>
          </div>
          <div id="ns-c-list"></div>
        </div>
      `
    });

    const listEl = root.querySelector("#ns-c-list");
    const cntEl = root.querySelector("#ns-c-cnt");
    const subEl = root.querySelector("#ns-c-sub");
    const taskSel = root.querySelector("#ns-c-task");
    const candSel = root.querySelector("#ns-c-cand");

    function demoFallbackScreen(attId) {
      if (attId === "att_demo_larin_1") return "25:3577";
      if (attId === "att_demo_orlova_1") return "25:3851";
      return "1:4757";
    }

    function updateFilterSelects() {
      const prevTask = taskFilter;
      taskSel.innerHTML = `<option value="all">Все задачи (${availableTasks.length})</option>` +
        availableTasks.map((t) => `<option value="${esc(t.id)}" ${t.id === prevTask ? "selected" : ""}>${esc(t.title)} (${t.count})</option>`).join("");

      const prevCand = candFilter;
      candSel.innerHTML = `<option value="all">Все кандидаты (${availableCandidates.length})</option>` +
        availableCandidates.map((c) => `<option value="${esc(c.id)}" ${c.id === prevCand ? "selected" : ""}>${esc(c.fullName)} (${c.tasksCount})</option>`).join("");
    }

    function formatCandMeta(c) {
      const parts = [
        c.candidateCode,
        c.isOpenCode ? "Открытый код · ожидает кандидата" : c.email,
        c.primaryVacancy
      ].filter(Boolean);
      return parts.join(" · ");
    }

    function renderSingleTaskRow(c, iv, isSubRow) {
      const sm = statusMeta[iv.bucket] || statusMeta.invited;
      const hasReport = iv.bucket === "waiting" || iv.bucket === "accepted" || iv.score != null;
      const scoreText = iv.score != null ? String(iv.score) : "—";
      const codeChip = `<span style="font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:var(--t-text-faint);margin-left:6px;">${esc(iv.code)}</span>`;
      return `
        <div class="ns-dtable-row ns-cols-cands ${hasReport ? "clickable" : ""}" style="${isSubRow ? "background:var(--t-bg-raised);padding-left:28px;" : ""}" ${hasReport ? `data-att-id="${esc(iv.attemptId || "")}"` : ""}>
          <div>
            ${isSubRow
              ? `<div style="font-size:12.5px;color:var(--t-text-faint);">↳ ${fmtShortDate(iv.createdAt)} ${codeChip}</div>`
              : `<div class="ns-task-title">${esc(c.fullName)}</div><div class="ns-task-meta">${esc(formatCandMeta(c))}</div>`
            }
          </div>
          <div style="font-size:13.5px;color:var(--t-text-muted);">${esc(iv.taskTitle)}${isSubRow ? "" : codeChip}</div>
          <div>
            <span class="ns-dot-status ${sm.pill}">
              <span class="ns-dot ${sm.dot}"></span>${esc(sm.label)}
            </span>
          </div>
          <div style="font-size:14px;font-weight:500;font-variant-numeric:tabular-nums;">${esc(scoreText)}</div>
          <div style="text-align:right;display:flex;justify-content:flex-end;gap:10px;">
            ${hasReport
              ? `<button type="button" class="ns-link-action" data-att-id="${esc(iv.attemptId || "")}">Отчёт</button>`
              : `<button type="button" class="ns-link-action" data-copy-code="${esc(iv.code)}" title="Скопировать код приглашения">Код</button>
                 <button type="button" class="ns-link-action" data-remind-id="${esc(iv.id)}" data-remind-name="${esc(c.fullName)}">Напомнить</button>`
            }
          </div>
        </div>
      `;
    }

    function draw() {
      root.querySelector("#ns-ct-all").textContent = String(counts.all || 0);
      root.querySelector("#ns-ct-waiting").textContent = String(counts.waiting || 0);
      root.querySelector("#ns-ct-solving").textContent = String(counts.solving || 0);
      root.querySelector("#ns-ct-invited").textContent = String(counts.invited || 0);
      root.querySelector("#ns-ct-accepted").textContent = String(counts.accepted || 0);
      subEl.textContent = counts.waiting === 0
        ? "Нет кандидатов, ожидающих вашего решения"
        : `${counts.waiting} ${ruPlural(counts.waiting, "кандидат ждёт", "кандидата ждут", "кандидатов ждут")} вашего решения`;

      if (loading) {
        listEl.innerHTML = `<div style="padding:32px;text-align:center;color:var(--t-text-muted);">Загрузка кандидатов…</div>`;
        return;
      }

      cntEl.textContent = `${allCandidates.length} из ${counts.all}`;
      if (!allCandidates.length) {
        listEl.innerHTML = `<div style="padding:32px;text-align:center;color:var(--t-text-muted);">${counts.all === 0 ? "Пока нет кандидатов. Нажмите «Пригласить кандидата», чтобы создать код приглашения." : "По выбранным фильтрам кандидатов не найдено."}</div>`;
        return;
      }

      listEl.innerHTML = allCandidates.map((c) => {
        const invs = c.invitations || [];
        if (invs.length <= 1) {
          return invs.length === 1 ? renderSingleTaskRow(c, invs[0], false) : "";
        }
        // Compact single row by default; expands on click or when filtered to this specific candidate
        const isExpanded = candFilter === c.id || expandedCandIds.has(c.id);
        const sm = statusMeta[c.primaryStatus] || statusMeta.invited;
        const avgTxt = c.avgScore != null ? `ср. ${c.avgScore}` : "—";
        const firstReport = invs.find((iv) => iv.attemptId && (iv.bucket === "waiting" || iv.bucket === "accepted" || iv.score != null));
        const header = `
          <div class="ns-dtable-row ns-cols-cands clickable" data-toggle-cand="${esc(c.id)}" style="font-weight:500;">
            <div>
              <div class="ns-task-title">${esc(c.fullName)}</div>
              <div class="ns-task-meta">${esc(formatCandMeta(c))}</div>
            </div>
            <div style="font-size:13px;color:var(--t-text-muted);display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="ns-pill ns-pill-info" data-toggle-cand="${esc(c.id)}" style="border:none;cursor:pointer;font-size:12px;">
                ${invs.length} ${invs.length < 5 ? "задачи" : "задач"} ${isExpanded ? "▴" : "▾"}
              </button>
              <span style="font-size:12px;color:var(--t-text-faint);">${c.completedCount} сдано</span>
            </div>
            <div>
              <span class="ns-dot-status ${sm.pill}">
                <span class="ns-dot ${sm.dot}"></span>${esc(sm.label)}
              </span>
            </div>
            <div style="font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;">${esc(avgTxt)}</div>
            <div style="text-align:right;display:flex;justify-content:flex-end;gap:10px;">
              ${firstReport ? `<button type="button" class="ns-link-action" data-att-id="${esc(firstReport.attemptId)}">Отчёт</button>` : `<button type="button" class="ns-link-action" data-toggle-cand="${esc(c.id)}">${isExpanded ? "Скрыть" : "Задачи"}</button>`}
            </div>
          </div>
        `;
        return header + (isExpanded ? invs.map((iv) => renderSingleTaskRow(c, iv, true)).join("") : "");
      }).join("");

      listEl.querySelectorAll("[data-toggle-cand]").forEach((el) => {
        el.addEventListener("click", (e) => {
          if (e.target.closest("[data-att-id], [data-copy-code], [data-remind-id]")) return;
          e.stopPropagation();
          const cid = el.dataset.toggleCand;
          if (expandedCandIds.has(cid)) expandedCandIds.delete(cid);
          else expandedCandIds.add(cid);
          draw();
        });
      });

      listEl.querySelectorAll("[data-att-id]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const attId = el.dataset.attId;
          const api = authApi();
          if (attId && api && api.setViewingAttemptId) {
            api.setViewingAttemptId(attId);
            navigateTo("1:4757");
            return;
          }
          navigateTo(demoFallbackScreen(attId));
        });
      });

      listEl.querySelectorAll("[data-copy-code]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const code = btn.dataset.copyCode;
          try { await navigator.clipboard.writeText(code); } catch (_) {}
          toast(`Код приглашения скопирован: ${code}`);
        });
      });

      listEl.querySelectorAll("[data-remind-id]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const api = authApi();
          btn.disabled = true;
          const res = api && api.remindInvitation ? await api.remindInvitation(btn.dataset.remindId) : { ok: true };
          btn.disabled = false;
          if (res.ok) {
            toast(`Напоминание зафиксировано: ${btn.dataset.remindName}`);
            btn.textContent = "Отправлено";
            btn.style.color = "var(--t-status-positive)";
          } else {
            toast(res.error || "Ошибка отправки напоминания");
          }
        });
      });
    }

    let loadSeq = 0;
    function applyCandidatesPayload(res) {
      allCandidates = res.candidates || [];
      availableTasks = res.availableTasks || [];
      availableCandidates = res.availableCandidates || [];
      counts = res.counts || counts;
      updateFilterSelects();
      loading = false;
      draw();
    }

    async function loadCandidates() {
      const seq = ++loadSeq;
      const api = authApi();
      if (!api || !api.isHttp || !api.getTeamCandidates) {
        loading = false;
        draw();
        return;
      }
      const q = (root.querySelector("#ns-c-q")?.value || "").trim();
      const params = { taskId: taskFilter, candidateId: candFilter, status: tab, q };

      // Instant render from stale-while-revalidate cache (0ms back navigation!)
      const cached = api.getCachedTeamCandidates ? api.getCachedTeamCandidates(params) : null;
      if (cached) {
        applyCandidatesPayload(cached);
      }

      const res = await api.getTeamCandidates(params);
      if (seq !== loadSeq || !document.contains(root)) return;
      loading = false;
      if (res.ok) {
        applyCandidatesPayload(res);
      } else if (!cached) {
        draw();
      }
    }

    root.querySelectorAll("[data-ctab]").forEach((b) => {
      b.addEventListener("click", () => {
        tab = b.dataset.ctab;
        root.querySelectorAll("[data-ctab]").forEach((x) => x.classList.toggle("active", x.dataset.ctab === tab));
        loadCandidates();
      });
    });
    taskSel.addEventListener("change", () => {
      taskFilter = taskSel.value;
      loadCandidates();
    });
    candSel.addEventListener("change", () => {
      candFilter = candSel.value;
      loadCandidates();
    });
    let searchTimer = null;
    root.querySelector("#ns-c-q").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadCandidates, 180);
    });

    loadCandidates();
    return root;
  }

  // --- 4.2 Приглашение кандидата (3-step wizard, all 15 variants, zero duplicates/clipping!) ---
  function renderInviteWizard({ screenId, navigateTo }) {
    const wizardTasks = [
      { id: "dedupe", rubricTaskId: "orders_dedupe", title: "Сервис заказов: дедупликация", track: "Бэкенд", meta: "Бэкенд · средняя · 2 файла · 1 час · 12 тестов", shortMeta: "Бэкенд · средняя · 2 файла · около 1 часа · 12 автотестов", checks: TASK_LIST[1].checks },
      { id: "django", rubricTaskId: "django_prod_500", title: "Прод упал с 500: инцидент Django + PostgreSQL", track: "Бэкенд", meta: "Бэкенд · сложная · 7 файлов · 3 smoke + 10 скрытых", shortMeta: "Бэкенд · сложная · 7 файлов · около 2 часов · 3 smoke + 10 скрытых", checks: TASK_LIST[3].checks },
      { id: "wallet", rubricTaskId: "wallet_concurrency", title: "Гонки и утечки в Django-кошельке", track: "Бэкенд", meta: "Бэкенд · сложная · 4 файла · 2 часа · 12 тестов", shortMeta: "Бэкенд · сложная · 4 файла · около 2 часов · 12 автотестов", checks: TASK_LIST[4].checks },
      { id: "ml", rubricTaskId: "ml_leakage_cv", title: "Утечка признаков в модели", track: "Данные и ML", meta: "Данные и ML · сложная · 2 файла · 1,5 часа · 13 тестов", shortMeta: "Данные и ML · сложная · 2 файла · около 1,5 часов · 13 автотестов", checks: TASK_LIST[2].checks },
      { id: "demand", rubricTaskId: "demand_forecast", title: "Прогноз спроса в Магнит Косметик", track: "Данные и ML", meta: "Данные и ML · сложная · 4 файла · 2 часа · 10 тестов", shortMeta: "Данные и ML · сложная · 4 файла · около 2 часов · 10 автотестов", checks: TASK_LIST[5].checks },
      { id: "cleaning", rubricTaskId: "data_cleaning", title: "Очистка датасета заказов", track: "Данные и ML", meta: "Данные и ML · средняя · 2 файла · 1 час · 13 тестов", shortMeta: "Данные и ML · средняя · 2 файла · около 1 часа · 13 автотестов", checks: TASK_LIST[0].checks },
      { id: "ab_design", rubricTaskId: "ab_campaign_design", title: "Запуск A/B/n-кампании: стратификация и сплит", track: "Данные и ML", meta: "Данные и ML · средняя · 3 файла · 1,5 часа · 11 тестов", shortMeta: "Данные и ML · средняя · 3 файла · около 1,5 часов · 11 автотестов", checks: TASK_LIST[6].checks },
      { id: "ab_debug", rubricTaskId: "ab_splitter_debug", title: "Аудит мульти-кампанийного A/B-сплиттера", track: "Данные и ML", meta: "Данные и ML · сложная · 4 файла · 2 часа · 11 тестов", shortMeta: "Данные и ML · сложная · 4 файла · около 2 часов · 11 автотестов", checks: TASK_LIST[7].checks }
    ];

    let step = (screenId === "1:4490" || screenId === "25:5226" || screenId === "25:5365" || screenId === "25:5504" || screenId === "25:5643") ? 2
      : (screenId === "1:4633" || screenId === "25:5265" || screenId === "25:5404" || screenId === "25:5543" || screenId === "25:5682") ? 3 : 1;

    const preTaskId = enh().getActiveTaskId ? enh().getActiveTaskId() : null;
    const preMatch = wizardTasks.find((wt) => wt.rubricTaskId === preTaskId);
    let selectedId = preMatch ? preMatch.id : "dedupe";
    const prof = getProfile();
    let dbRubricProfiles = [];
    let drawInviteRubricRef = null;

    // Fetch team-saved rubric profiles from DB for Step 2 dropdown
    const api0 = authApi();
    if (api0 && api0.isHttp && api0.getRubricProfiles) {
      api0.getRubricProfiles().then((res) => {
        if (!document.contains(root)) return;
        if (res && res.ok && Array.isArray(res.profiles)) {
          dbRubricProfiles = res.profiles;
          if (step === 2 && typeof drawInviteRubricRef === "function") {
            drawInviteRubricRef();
          }
        }
      });
    }

    const wizData = {
      vacancy: "Бэкенд-разработчик, middle",
      timeLimit: "3 часа",
      deadline: "7 дней",
      testRuns: "10 запусков",
      aiAllowed: true,
      candName: "",
      candEmail: "",
      note: "",
      code: "будет создан автоматически"
    };

    const root = makeDashboardShell({
      activeNav: "candidates",
      backTo: "1:4154",
      crumbs: [{ label: "Найм" }, { label: "Кандидаты", go: "1:4154" }, { label: "Пригласить кандидата" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <h1 class="ns-page-title">Пригласить кандидата</h1>
          <div id="ns-wiz-sub" style="margin-top:10px;font-size:14px;color:var(--t-text-muted);"></div>
          <div class="ns-wiz-bar"><div id="ns-wiz-fill" class="ns-wiz-fill"></div></div>

          <div class="ns-split-right">
            <div id="ns-wiz-left"></div>
            <aside style="display:flex;flex-direction:column;gap:16px;" id="ns-wiz-right"></aside>
          </div>
        </div>
      `
    });

    const leftEl = root.querySelector("#ns-wiz-left");
    const rightEl = root.querySelector("#ns-wiz-right");
    const subEl = root.querySelector("#ns-wiz-sub");
    const fillEl = root.querySelector("#ns-wiz-fill");

    function renderRight() {
      const t = wizardTasks.find((x) => x.id === selectedId) || wizardTasks[0];
      const rubCfg = enh().getTaskRubricConfig ? enh().getTaskRubricConfig(t.rubricTaskId) : null;
      const rubSummaryHtml = rubCfg && wizData.aiAllowed ? `
        <div class="ns-card-raised">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
            <span style="font-size:14px;font-weight:600;">Профиль оценки</span>
            <span class="ns-pill ${rubCfg.isCustom ? "ns-pill-info" : "ns-pill-neutral"}">${rubCfg.isCustom ? "Настроен" : "Рекомендован"}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            ${rubCfg.metrics.map((m) => `<span class="tr-pill"><span>${esc(m.name)}</span><strong>${m.weight}%</strong></span>`).join("")}
          </div>
          <div style="font-size:12px;color:var(--t-text-muted);">Навыки: <strong>${100 - rubCfg.codeWeight}%</strong> · Поведение кода и тесты: <strong>${rubCfg.codeWeight}%</strong></div>
        </div>
      ` : "";
      rightEl.innerHTML = `
        <div class="ns-card">
          <div style="font-size:12.5px;color:var(--t-text-faint);margin-bottom:8px;">Письмо кандидату</div>
          <div style="font-size:14.5px;font-weight:600;line-height:1.4;margin-bottom:6px;">Приглашение решить задачу: ${esc(t.title)}</div>
          <div style="font-size:12.5px;color:var(--t-text-muted);line-height:1.45;margin-bottom:14px;">${esc(t.shortMeta)}</div>
          <p style="margin:0 0 14px;font-size:13.5px;line-height:1.5;color:var(--t-text-primary);">
            Здравствуйте! ${esc(formatTeamPhrase(prof.team))} приглашает вас решить задачу в течение ${esc(wizData.deadline)}. ${wizData.aiAllowed ? "ИИ-помощник разрешён, действия записываются." : "Без ИИ-помощника."}
          </p>
          <div style="font-size:13px;color:var(--t-text-muted);font-family:'IBM Plex Mono',monospace;">Код: ${esc(wizData.code)}</div>
        </div>

        ${rubSummaryHtml}

        <div class="ns-card-raised">
          <div style="font-size:14px;font-weight:600;margin-bottom:8px;">Что проверяет выбранная задача</div>
          <span class="ns-pill ns-pill-info" style="margin-bottom:12px;">${esc(t.track)}</span>
          <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:13px;line-height:1.45;color:var(--t-text-primary);">
            ${t.checks.map((c) => `<li>${c}</li>`).join("")}
          </ul>
        </div>
      `;
    }

    function renderStep() {
      const titles = { 1: "Шаг 1 из 3: Задача", 2: "Шаг 2 из 3: Настройки", 3: "Шаг 3 из 3: Кому отправить" };
      subEl.textContent = titles[step];
      fillEl.style.width = `${(step / 3) * 100}%`;
      renderRight();

      if (step === 1) {
        leftEl.innerHTML = `
          <div class="ns-card-raised" style="margin-bottom:18px;">
            <label class="ns-label" style="display:block;margin-bottom:8px;">Найти задачу по теме или навыку</label>
            <input id="ns-w-search" class="ns-input" placeholder="Что хотите проверить: дедупликация, утечка, очистка, ML..." />
          </div>

          <div class="ns-card" style="border-color:var(--t-data-accent);">
            <h2 style="margin:0 0 16px;font-size:17px;font-weight:600;">Какую задачу решит кандидат</h2>
            <div id="ns-w-radios" style="display:flex;flex-direction:column;gap:10px;"></div>
            <div style="margin-top:20px;display:flex;justify-content:flex-end;">
              <button type="button" id="ns-w-next1" class="ns-btn ns-btn-primary">Далее: настройки →</button>
            </div>
          </div>
        `;
        const radEl = leftEl.querySelector("#ns-w-radios");
        const searchEl = leftEl.querySelector("#ns-w-search");
        function drawRadios() {
          const q = searchEl.value.trim().toLowerCase();
          const filtered = wizardTasks.filter((t) => !q || `${t.title} ${t.meta} ${t.track}`.toLowerCase().includes(q));
          radEl.innerHTML = filtered.map((t) => `
            <div class="ns-radio-card ${t.id === selectedId ? "selected" : ""}" data-wid="${esc(t.id)}">
              <span class="ns-radio-dot"></span>
              <div>
                <div style="font-size:14.5px;font-weight:600;">${esc(t.title)}</div>
                <div style="font-size:13px;color:var(--t-text-muted);margin-top:3px;">${esc(t.meta)}</div>
              </div>
            </div>
          `).join("");
          radEl.querySelectorAll("[data-wid]").forEach((card) => {
            card.addEventListener("click", () => {
              selectedId = card.dataset.wid;
              drawRadios();
              renderRight();
            });
          });
        }
        searchEl.addEventListener("input", drawRadios);
        leftEl.querySelector("#ns-w-next1").addEventListener("click", () => { step = 2; renderStep(); });
        drawRadios();
      } else if (step === 2) {
        leftEl.innerHTML = `
          <div class="ns-card" style="display:flex;flex-direction:column;gap:16px;">
            <h2 style="margin:0;font-size:17px;font-weight:600;">Настройки приглашения</h2>
            <div class="ns-field">
              <label class="ns-label">Вакансия</label>
              <input id="ns-w-vac" class="ns-input" value="${esc(wizData.vacancy)}" />
            </div>
            <div class="ns-grid-2">
              <div class="ns-field">
                <label class="ns-label">Время на решение</label>
                <select id="ns-w-time" class="ns-select" style="width:100%;height:44px;">
                  ${["1 час", "2 часа", "3 часа", "4 часа"].map((v) => `<option ${wizData.timeLimit === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
              <div class="ns-field">
                <label class="ns-label">Срок действия приглашения</label>
                <select id="ns-w-dead" class="ns-select" style="width:100%;height:44px;">
                  ${["3 дня", "7 дней", "14 дней"].map((v) => `<option ${wizData.deadline === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ns-field">
              <label class="ns-label">Лимит запусков проверочных тестов</label>
              <select id="ns-w-runs" class="ns-select" style="width:100%;height:44px;">
                ${["5 запусков", "10 запусков", "Без ограничений"].map((v) => `<option ${wizData.testRuns === v ? "selected" : ""}>${v}</option>`).join("")}
              </select>
            </div>
            <label class="ns-check-row">
              <input type="checkbox" id="ns-w-ai" ${wizData.aiAllowed ? "checked" : ""} />
              <span>ИИ-помощник разрешён (оценивается умение работать с ИИ)</span>
            </label>
            <div id="ns-w-rubric-slot"></div>
            <div style="display:flex;justify-content:space-between;gap:10px;margin-top:6px;">
              <button type="button" id="ns-w-prev2" class="ns-btn ns-btn-outline">← Назад</button>
              <button type="button" id="ns-w-next2" class="ns-btn ns-btn-primary">Далее: кому отправить →</button>
            </div>
          </div>
        `;
        const curTaskObj = wizardTasks.find((x) => x.id === selectedId) || wizardTasks[0];
        const rubSlot = leftEl.querySelector("#ns-w-rubric-slot");
        const drawInviteRubric = () => {
          if (!rubSlot) return;
          if (!wizData.aiAllowed) {
            rubSlot.innerHTML = `<div style="font-size:13px;color:var(--t-text-muted);padding:10px 12px;border-radius:10px;background:var(--t-bg-raised);">Без ИИ-помощника оценка строится только по результату кода и тестов.</div>`;
            return;
          }
          if (enh().mountTaskRubricCard) {
            enh().mountTaskRubricCard(rubSlot, curTaskObj.rubricTaskId, {
              expandedByDefault: true,
              showProfilePresets: true,
              teamProfiles: dbRubricProfiles,
              title: "Профиль метрик и веса оценки",
              onChange: () => renderRight()
            });
          }
        };
        drawInviteRubricRef = drawInviteRubric;
        drawInviteRubric();
        leftEl.querySelector("#ns-w-dead").addEventListener("change", (e) => { wizData.deadline = e.target.value; renderRight(); });
        leftEl.querySelector("#ns-w-ai").addEventListener("change", (e) => {
          wizData.aiAllowed = e.target.checked;
          drawInviteRubric();
          renderRight();
        });
        leftEl.querySelector("#ns-w-prev2").addEventListener("click", () => { step = 1; renderStep(); });
        leftEl.querySelector("#ns-w-next2").addEventListener("click", () => {
          wizData.vacancy = leftEl.querySelector("#ns-w-vac").value;
          wizData.timeLimit = leftEl.querySelector("#ns-w-time").value;
          wizData.testRuns = leftEl.querySelector("#ns-w-runs").value;
          step = 3;
          renderStep();
        });
      } else {
        leftEl.innerHTML = `
          <form id="ns-w-send-form" class="ns-card" style="display:flex;flex-direction:column;gap:16px;">
            <h2 style="margin:0;font-size:17px;font-weight:600;">Создать код приглашения</h2>
            <p style="margin:-6px 0 0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">
              Мы создадим одноразовый код — его можно отправить кандидату в мессенджер или на почту.
            </p>
            <div class="ns-field">
              <label class="ns-label">Имя кандидата (необязательно)</label>
              <input id="ns-w-cname" class="ns-input" placeholder="Иван Петров" value="${esc(wizData.candName)}" />
            </div>
            <div class="ns-field">
              <label class="ns-label">Почта кандидата (необязательно)</label>
              <input id="ns-w-cmail" type="email" class="ns-input" placeholder="name@company.ru — или оставьте пустым" value="${esc(wizData.candEmail)}" />
              <span class="ns-hint">С почтой код привязан к конкретному адресу; без почты сработает для первого вошедшего.</span>
            </div>
            <div class="ns-field">
              <label class="ns-label">Комментарий кандидату (необязательно)</label>
              <textarea id="ns-w-cnote" class="ns-textarea" placeholder="Например: будем рады видеть вас в нашей команде">${esc(wizData.note)}</textarea>
            </div>
            <div id="ns-w-send-err" style="display:none;font-size:13px;color:var(--t-status-negative, #c4242a);"></div>
            <div style="display:flex;justify-content:space-between;gap:10px;margin-top:6px;">
              <button type="button" id="ns-w-prev3" class="ns-btn ns-btn-outline">← Назад</button>
              <button id="ns-w-send-btn" type="submit" class="ns-btn ns-btn-primary">Сгенерировать код приглашения</button>
            </div>
          </form>
        `;
        leftEl.querySelector("#ns-w-prev3").addEventListener("click", () => { step = 2; renderStep(); });
        leftEl.querySelector("#ns-w-send-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const curT = wizardTasks.find((x) => x.id === selectedId) || wizardTasks[0];
          const rubCfg = enh().getTaskRubricConfig ? enh().getTaskRubricConfig(curT.rubricTaskId) : null;
          const cname = leftEl.querySelector("#ns-w-cname").value.trim();
          const cmail = leftEl.querySelector("#ns-w-cmail").value.trim();
          const cnote = leftEl.querySelector("#ns-w-cnote").value.trim();
          const errEl = leftEl.querySelector("#ns-w-send-err");
          const sendBtn = leftEl.querySelector("#ns-w-send-btn");
          errEl.style.display = "none";

          const timeMap = { "1 час": 60, "2 часа": 120, "3 часа": 180, "4 часа": 240 };
          const deadMap = { "3 дня": 3, "7 дней": 7, "14 дней": 14 };
          const runMap = { "5 запусков": 5, "10 запусков": 10, "Без ограничений": null };

          const api = authApi();
          if (api && api.isHttp && api.createInvitation) {
            sendBtn.disabled = true;
            sendBtn.textContent = "Генерируем код…";
            const res = await api.createInvitation({
              candidateName: cname,
              candidateEmail: cmail,
              taskId: curT.rubricTaskId,
              vacancy: wizData.vacancy,
              timeLimitMin: timeMap[wizData.timeLimit] || 180,
              deadlineDays: deadMap[wizData.deadline] || 7,
              testRunLimit: runMap[wizData.testRuns],
              aiAllowed: wizData.aiAllowed,
              rubric: rubCfg,
              note: cnote
            });
            sendBtn.disabled = false;
            sendBtn.textContent = "Сгенерировать код приглашения";
            if (!res.ok) {
              errEl.textContent = res.error || "Не удалось создать приглашение.";
              errEl.style.display = "block";
              return;
            }
            const inv = res.invitation;
            wizData.code = inv.code;
            renderRight();
            const siteUrl = window.location.origin + window.location.pathname;
            const shareText = `Здравствуйте! ${formatTeamPhrase(inv.teamName || prof.team)} приглашает вас решить задачу «${inv.taskTitle}».\n\nСсылка на платформу: ${siteUrl}\nКод приглашения: ${inv.code}\n\nВведите код на экране входа (вкладка «Код приглашения») или в разделе «Приглашения», если уже есть аккаунт.`;

            leftEl.innerHTML = `
              <div class="ns-card" style="display:flex;flex-direction:column;gap:16px;border-color:var(--t-status-positive, #15803d);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <h2 style="margin:0;font-size:18px;font-weight:600;">Код приглашения создан</h2>
                  <span class="ns-pill ns-pill-positive">Готов к отправке</span>
                </div>
                <p style="margin:0;font-size:13.5px;color:var(--t-text-muted);line-height:1.5;">
                  ${inv.isOpenCode
                    ? "Перешлите этот код кандидату в мессенджер или по почте. Когда он зарегистрируется или введёт код в «Приглашениях», он автоматически привяжется к вашей команде."
                    : `Код привязан к почте <strong>${esc(inv.candidateEmail)}</strong>${inv.candidateAccountLinked ? " — задача уже появилась у кандидата в разделе «Приглашения»" : ""}. Вы также можете переслать ему код вручную.`}
                </p>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-radius:12px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);">
                  <div>
                    <div style="font-size:11.5px;color:var(--t-text-faint);text-transform:uppercase;letter-spacing:0.04em;">Уникальный код задачи</div>
                    <div style="font-family:'IBM Plex Mono',monospace;font-size:26px;font-weight:700;letter-spacing:0.06em;margin-top:2px;">${esc(inv.code)}</div>
                  </div>
                  <button type="button" id="ns-w-copy-code" class="ns-btn ns-btn-primary">Копировать код</button>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;">
                  <button type="button" id="ns-w-copy-msg" class="ns-btn ns-btn-outline">Копировать сообщение для кандидата</button>
                  <button type="button" id="ns-w-go-cands" class="ns-btn ns-btn-outline" style="margin-left:auto;">К списку кандидатов →</button>
                </div>
              </div>
            `;
            leftEl.querySelector("#ns-w-copy-code").addEventListener("click", async () => {
              try { await navigator.clipboard.writeText(inv.code); } catch (_) {}
              toast(`Код скопирован: ${inv.code}`);
            });
            leftEl.querySelector("#ns-w-copy-msg").addEventListener("click", async () => {
              try { await navigator.clipboard.writeText(shareText); } catch (_) {}
              toast("Текст приглашения с кодом скопирован");
            });
            leftEl.querySelector("#ns-w-go-cands").addEventListener("click", () => navigateTo("1:4154"));
            toast(`Код приглашения создан: ${inv.code}`);
            return;
          }

          toast(`Приглашение создано: ${cname || "Кандидат"} (${curT.title})`);
          navigateTo("1:4154");
        });
      }
    }

    renderStep();
    return root;
  }

  // --- 5.1 Банк задач (1:5172) — all 8 runnable tasks + DB-saved team tasks/edits ---
  const LOCAL_TEAM_TASKS_KEY = "proto_team_tasks_v1";
  function readTeamTasksCache() {
    const api = authApi();
    const tid = getProfile().activeTeamId || "";
    if (api && api.isHttp) {
      const mem = window.__TEAM_TASKS_CACHE__;
      return (mem && mem.teamId === tid && Array.isArray(mem.tasks)) ? mem.tasks : [];
    }
    try {
      const raw = localStorage.getItem(LOCAL_TEAM_TASKS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }
  function writeTeamTasksCache(list) {
    const api = authApi();
    const tid = getProfile().activeTeamId || "";
    if (api && api.isHttp) {
      window.__TEAM_TASKS_CACHE__ = { teamId: tid, tasks: Array.isArray(list) ? list : [] };
      return;
    }
    try { localStorage.setItem(LOCAL_TEAM_TASKS_KEY, JSON.stringify(list || [])); } catch (_) {}
  }

  function renderTaskBank({ navigateTo }) {
    let dbTeamTasks = readTeamTasksCache();

    function getMergedBankTasks() {
      const byBase = new Map();
      const customOnly = [];
      dbTeamTasks.forEach((tt) => {
        if (tt.baseTaskId) byBase.set(tt.baseTaskId, tt);
        else customOnly.push(tt);
      });
      const baseMerged = TASK_LIST.map((t) => {
        const ov = byBase.get(t.id);
        if (!ov) return { ...t, status: "published", dbTask: null, isCustom: false };
        return {
          ...t,
          title: ov.title || t.title,
          track: ov.track || t.track,
          diff: ov.difficulty || t.diff,
          bankMeta: `${ov.track || t.track} · ${ov.timeLimitLabel || "2 часа"} · изменено командой`,
          status: ov.status || "draft",
          dbTask: ov,
          isCustom: false
        };
      });
      const customMapped = customOnly.map((ov) => ({
        id: ov.id,
        title: ov.title,
        track: ov.track || "Бэкенд",
        diff: ov.difficulty || "Средняя",
        bankMeta: `${ov.track || "Бэкенд"} · ${ov.timeLimitLabel || "2 часа"} · задача команды`,
        status: ov.status || "draft",
        dbTask: ov,
        isCustom: true
      }));
      return [...customMapped, ...baseMerged];
    }

    const root = makeDashboardShell({
      activeNav: "bank",
      crumbs: [{ label: "Найм" }, { label: "Банк задач" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title">Банк задач</h1>
              <p class="ns-page-sub">Эталонное решение, путь и тесты кандидат не видит</p>
            </div>
            <div class="ns-head-actions">
              <button type="button" id="ns-b-new" class="ns-btn ns-btn-outline">Новая задача</button>
            </div>
          </div>

          <div class="ns-filter-row" style="margin-top:0;">
            <div class="ns-pill-search">
              ${ICONS.search}
              <input id="ns-b-q" placeholder="Название задачи" />
            </div>
            <select id="ns-b-track" class="ns-select">
              <option value="all">Все направления</option>
              <option value="Бэкенд">Бэкенд</option>
              <option value="Данные и ML">Данные и ML</option>
              <option value="Фронтенд">Фронтенд</option>
              <option value="Аналитика">Аналитика</option>
              <option value="QA">QA</option>
            </select>
            <span id="ns-b-cnt" style="margin-left:auto;font-size:13px;color:var(--t-text-faint);">8 задач</span>
          </div>

          <div class="ns-dtable-head ns-cols-bank">
            <span>Задача</span>
            <span>Сложность</span>
            <span>Статус</span>
            <span style="text-align:right;">Сдавали</span>
            <span></span>
          </div>
          <div id="ns-b-list"></div>
        </div>
      `
    });

    const listEl = root.querySelector("#ns-b-list");
    const cntEl = root.querySelector("#ns-b-cnt");

    root.querySelector("#ns-b-new").addEventListener("click", () => {
      window.__EDITING_TEAM_TASK__ = { isNew: true };
      navigateTo("1:5360");
    });

    function draw() {
      const bankTasks = getMergedBankTasks();
      const q = root.querySelector("#ns-b-q").value.trim().toLowerCase();
      const track = root.querySelector("#ns-b-track").value;
      const rows = bankTasks.filter((t) => {
        if (track !== "all" && t.track !== track) return false;
        if (q && !`${t.title} ${t.bankMeta}`.toLowerCase().includes(q)) return false;
        return true;
      });
      cntEl.textContent = `${rows.length} ${ruPlural(rows.length, "задача", "задачи", "задач")}`;
      listEl.innerHTML = rows.length ? rows.map((t) => `
        <div class="ns-dtable-row ns-cols-bank clickable" data-edit="${esc(t.id)}">
          <div>
            <div class="ns-task-title">${esc(t.title)}</div>
            <div class="ns-task-meta">${esc(t.bankMeta)}</div>
          </div>
          <div class="ns-task-diff">${esc(t.diff)}</div>
          <div><span class="ns-pill ${t.status === "published" ? "ns-pill-positive" : "ns-pill-warning"}">${t.status === "published" ? "Опубликована" : "Черновик"}</span></div>
          <div style="text-align:right;font-size:14px;font-variant-numeric:tabular-nums;color:var(--t-text-muted);">—</div>
          <div style="text-align:right;">
            ${t.isCustom
              ? `<span style="font-size:12.5px;color:var(--t-text-faint);">Редактировать</span>`
              : `<button type="button" class="ns-link-action" data-inv="${esc(t.id)}">Пригласить</button>`}
          </div>
        </div>
      `).join("") : `<div style="padding:32px;text-align:center;color:var(--t-text-muted);">Задач не найдено</div>`;

      listEl.querySelectorAll("[data-edit]").forEach((row) => {
        row.addEventListener("click", () => {
          const item = bankTasks.find((x) => x.id === row.dataset.edit);
          window.__EDITING_TEAM_TASK__ = item
            ? { isNew: false, baseTaskId: item.isCustom ? "" : item.id, dbTask: item.dbTask || null }
            : null;
          if (item && !item.isCustom && enh().selectTaskId) enh().selectTaskId(item.id);
          navigateTo("1:5360");
        });
      });
      listEl.querySelectorAll("[data-inv]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (enh().selectTaskId) enh().selectTaskId(btn.dataset.inv);
          navigateTo("1:4348");
        });
      });
    }

    root.querySelector("#ns-b-q").addEventListener("input", draw);
    root.querySelector("#ns-b-track").addEventListener("change", draw);
    draw();

    const api = authApi();
    if (api && api.isHttp && api.getTeamTasks) {
      api.getTeamTasks().then((res) => {
        if (!document.contains(root)) return;
        if (res && res.ok && Array.isArray(res.tasks)) {
          dbTeamTasks = res.tasks;
          writeTeamTasksCache(dbTeamTasks);
          draw();
        }
      });
    }
    return root;
  }

  // --- 5.2 Редактор задачи (1:5360) — DB-backed persistence + live rubric profiles ---
  function renderTaskEditor({ navigateTo }) {
    let tab = "desc";
    const ctx = window.__EDITING_TEAM_TASK__ || null;
    window.__EDITING_TEAM_TASK__ = null;
    const activeBaseId = ctx && ctx.isNew
      ? ""
      : ((ctx && ctx.baseTaskId) || (enh().getActiveTaskId && enh().getActiveTaskId()) || "orders_dedupe");
    const baseTask = activeBaseId ? TASK_LIST.find((x) => x.id === activeBaseId) : null;
    const localSaved = readTeamTasksCache().find((x) =>
      (ctx && ctx.dbTask && x.id === ctx.dbTask.id) || (activeBaseId && x.baseTaskId === activeBaseId)
    );
    const seed = (ctx && ctx.dbTask) || localSaved || null;
    const defaultRefFile = baseTask
      ? (String(baseTask.files || "").split("\n")[0] || "").replace(/\s*\(.*?\)\s*/g, "").trim() || "solution.py"
      : "solution.py";
    const stripTags = (s) => String(s || "").replace(/<[^>]+>/g, "");

    const editorState = {
      id: (seed && seed.id) || "",
      baseTaskId: (seed && seed.baseTaskId) || activeBaseId || "",
      title: (seed && seed.title) || (baseTask ? baseTask.title : "Новая задача команды"),
      track: (seed && seed.track) || (baseTask ? baseTask.track : "Бэкенд"),
      diff: (seed && seed.difficulty) || (baseTask ? baseTask.diff : "Средняя"),
      time: (seed && seed.timeLimitLabel) || "2 часа",
      runs: (seed && seed.runsLimitLabel) || "10",
      cond: (seed && seed.conditionText) || (baseTask ? `${baseTask.summary}\n\n${baseTask.desc}` : ""),
      refFile: (seed && seed.referenceFile) || defaultRefFile,
      refCode: (seed && seed.referenceCode) || `# ${defaultRefFile}\ndef solve(data):\n    """Эталонная реализация решения."""\n    return data\n`,
      steps: (seed && Array.isArray(seed.steps) && seed.steps.length)
        ? seed.steps.slice()
        : (baseTask && Array.isArray(baseTask.checks) && baseTask.checks.length
            ? baseTask.checks.slice(0, 3).map(stripTags)
            : ["Сформулировать запрос к ИИ с контрактом и ограничениями", "Проверить граничные случаи до вставки кода"]),
      tests: (seed && Array.isArray(seed.tests) && seed.tests.length)
        ? seed.tests.slice()
        : ["test_smoke_contract — проверяет базовый контракт функции", "test_edge_cases — проверяет граничные случаи"],
      rubricProfileId: (seed && seed.rubricProfileId) || "",
      status: (seed && seed.status) || (baseTask ? "published" : "draft")
    };

    let rubricProfiles = [];

    const root = makeDashboardShell({
      activeNav: "bank",
      backTo: "1:5172",
      crumbs: [{ label: "Найм" }, { label: "Банк задач", go: "1:5172" }, { label: editorState.title }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <div class="ns-page-head">
            <div>
              <h1 class="ns-page-title" id="ns-ed-h1">${esc(editorState.title)}</h1>
              <p class="ns-page-sub" id="ns-ed-status">${editorState.status === "published" ? "Опубликована" : "Черновик"}</p>
            </div>
            <div class="ns-head-actions">
              <button type="button" id="ns-ed-save" class="ns-btn ns-btn-outline">Сохранить черновик</button>
            </div>
          </div>

          <div class="ns-split-right">
            <div>
              <div class="ns-utabs">
                <button type="button" class="ns-utab active" data-etab="desc">Описание</button>
                <button type="button" class="ns-utab" data-etab="ref">Эталонное решение</button>
                <button type="button" class="ns-utab" data-etab="path">Эталонный путь</button>
                <button type="button" class="ns-utab" data-etab="tests">Тесты</button>
              </div>
              <div id="ns-ed-body"></div>
            </div>

            <aside style="display:flex;flex-direction:column;gap:16px;">
              <div class="ns-card" id="ns-ed-ready"></div>
              <div class="ns-card">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
                  <strong style="font-size:15.5px;">Оценка задачи</strong>
                  <button type="button" class="ns-link-action" data-go="1:5537">Настроить</button>
                </div>
                <div class="ns-field">
                  <label class="ns-label">Профиль оценки</label>
                  <select id="ns-ed-rubric-prof" class="ns-select" style="width:100%;height:42px;">
                    <option value="">Рекомендованный для задачи</option>
                  </select>
                </div>
                <div id="ns-ed-rubric-meta" style="margin-top:10px;font-size:12.5px;color:var(--t-text-faint);">95% навыки · 5% поведение кода и тесты</div>
              </div>
            </aside>
          </div>
        </div>
      `
    });

    const bodyEl = root.querySelector("#ns-ed-body");
    const readyEl = root.querySelector("#ns-ed-ready");
    const statusEl = root.querySelector("#ns-ed-status");
    const saveBtn = root.querySelector("#ns-ed-save");
    const rpSel = root.querySelector("#ns-ed-rubric-prof");
    const rpMeta = root.querySelector("#ns-ed-rubric-meta");

    function drawRubricMeta() {
      const found = rubricProfiles.find((p) => p.id === editorState.rubricProfileId);
      if (found && Array.isArray(found.metrics)) {
        const wStr = found.metrics.map((m) => m.weight).join(" / ");
        rpMeta.textContent = `${found.metrics.length} ${ruPlural(found.metrics.length, "метрика", "метрики", "метрик")} · веса ${wStr} · код ${found.codeWeight}%`;
      } else {
        rpMeta.textContent = "95% навыки · 5% поведение кода и тесты (рекомендованный профиль)";
      }
    }

    function drawRubricSelect() {
      const opts = [`<option value="">Рекомендованный для задачи</option>`];
      rubricProfiles.forEach((p) => {
        const tag = p.isSystem ? " (пресет)" : " (команда)";
        opts.push(`<option value="${esc(p.id)}" ${editorState.rubricProfileId === p.id ? "selected" : ""}>${esc(p.name + tag)}</option>`);
      });
      rpSel.innerHTML = opts.join("");
      drawRubricMeta();
    }

    rpSel.addEventListener("change", () => {
      editorState.rubricProfileId = rpSel.value;
      drawRubricMeta();
    });

    async function persistEditorTask(nextStatus) {
      const title = editorState.title.trim();
      if (title.length < 2) {
        toast("Введите название задачи (минимум 2 символа)");
        return false;
      }
      const payload = {
        id: editorState.id || undefined,
        baseTaskId: editorState.baseTaskId || "",
        title,
        track: editorState.track,
        difficulty: editorState.diff,
        timeLimitLabel: editorState.time,
        runsLimitLabel: editorState.runs,
        conditionText: editorState.cond,
        referenceFile: editorState.refFile,
        referenceCode: editorState.refCode,
        steps: editorState.steps,
        tests: editorState.tests,
        rubricProfileId: editorState.rubricProfileId || null,
        status: nextStatus
      };
      const api = authApi();
      if (api && api.isHttp && api.saveTeamTask) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Сохраняем…";
        const res = await api.saveTeamTask(payload);
        saveBtn.disabled = false;
        saveBtn.textContent = "Сохранить черновик";
        if (!res.ok) {
          toast(res.error || "Не удалось сохранить задачу");
          return false;
        }
        editorState.id = res.task.id;
        editorState.status = res.task.status;
        const localList = readTeamTasksCache().filter((x) => x.id !== res.task.id && (!res.task.baseTaskId || x.baseTaskId !== res.task.baseTaskId));
        localList.unshift(res.task);
        writeTeamTasksCache(localList);
      } else {
        const localId = editorState.id || ("tt_local_" + Date.now());
        editorState.id = localId;
        editorState.status = nextStatus;
        const savedObj = { ...payload, id: localId, status: nextStatus, updatedAt: new Date().toISOString() };
        const localList = readTeamTasksCache().filter((x) => x.id !== localId && (!savedObj.baseTaskId || x.baseTaskId !== savedObj.baseTaskId));
        localList.unshift(savedObj);
        writeTeamTasksCache(localList);
      }
      statusEl.textContent = editorState.status === "published" ? "Опубликована · сохранено" : "Черновик · сохранено";
      toast(editorState.status === "published" ? "✓ Задача опубликована и сохранена в банке" : "✓ Черновик задачи сохранён");
      drawReady();
      return true;
    }

    function drawReady() {
      const descReady = Boolean(editorState.title.trim().length >= 2 && editorState.cond.trim().length >= 10);
      const refReady = Boolean(editorState.refCode.trim().length >= 10);
      const pathReady = editorState.steps.length >= 3;
      const testsReady = editorState.tests.length >= 2;
      const allReady = descReady && refReady && pathReady && testsReady;
      readyEl.innerHTML = `
        <h2 style="margin:0 0 12px;font-size:16px;font-weight:600;">Готовность</h2>
        <div class="ns-step-list" style="margin-bottom:16px;">
          <div class="ns-step-item" style="padding:8px 0;">
            <span class="ns-step-circle ${descReady ? "done" : ""}">${descReady ? "✓" : ""}</span>
            <div><div style="font-size:13.5px;font-weight:500;">Название и условие</div><div style="font-size:12.5px;color:var(--t-text-faint);">${descReady ? "Заполнено" : "Добавьте название и условие"}</div></div>
          </div>
          <div class="ns-step-item" style="padding:8px 0;">
            <span class="ns-step-circle ${refReady ? "done" : ""}">${refReady ? "✓" : ""}</span>
            <div><div style="font-size:13.5px;font-weight:500;">Эталонное решение</div><div style="font-size:12.5px;color:var(--t-text-faint);">${esc(editorState.refFile || "solution.py")}</div></div>
          </div>
          <div class="ns-step-item" style="padding:8px 0;">
            <span class="ns-step-circle ${pathReady ? "done" : ""}">${pathReady ? "✓" : ""}</span>
            <div><div style="font-size:13.5px;font-weight:500;">Эталонный путь</div><div style="font-size:12.5px;color:var(--t-text-faint);">${pathReady ? `${editorState.steps.length} ${ruPlural(editorState.steps.length, "шаг", "шага", "шагов")}` : `Нужно 3 шага, сейчас ${editorState.steps.length}`}</div></div>
          </div>
          <div class="ns-step-item" style="padding:8px 0;">
            <span class="ns-step-circle ${testsReady ? "done" : ""}">${testsReady ? "✓" : ""}</span>
            <div><div style="font-size:13.5px;font-weight:500;">Тесты</div><div style="font-size:12.5px;color:var(--t-text-faint);">${editorState.tests.length} ${ruPlural(editorState.tests.length, "тест", "теста", "тестов")}</div></div>
          </div>
        </div>
        <button type="button" id="ns-ed-pub" class="ns-btn ${allReady ? "ns-btn-primary" : ""} ns-btn-block" ${allReady ? "" : `disabled style="background:var(--t-bg-active);color:var(--t-text-faint);cursor:not-allowed;"`}>${editorState.status === "published" ? "Сохранить и обновить" : "Опубликовать"}</button>
        <p style="margin:10px 0 0;font-size:12.5px;color:var(--t-text-faint);line-height:1.45;">
          ${allReady ? "Все пункты готовы — задачу можно публиковать." : "Кнопка заработает, когда все четыре пункта готовы."}
        </p>
      `;
      const pubBtn = readyEl.querySelector("#ns-ed-pub");
      if (pubBtn && allReady) {
        pubBtn.addEventListener("click", () => persistEditorTask("published"));
      }
    }

    function drawTab() {
      if (tab === "desc") {
        bodyEl.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="ns-field">
              <label class="ns-label">Название</label>
              <input id="ns-ed-title" class="ns-input" value="${esc(editorState.title)}" />
            </div>
            <div class="ns-grid-2">
              <div class="ns-field">
                <label class="ns-label">Направление</label>
                <select id="ns-ed-track" class="ns-select" style="width:100%;height:44px;">
                  ${["Бэкенд", "Фронтенд", "Данные и ML", "Аналитика", "QA"].map((v) => `<option ${editorState.track === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
              <div class="ns-field">
                <label class="ns-label">Сложность</label>
                <select id="ns-ed-diff" class="ns-select" style="width:100%;height:44px;">
                  ${["Лёгкая", "Средняя", "Сложная"].map((v) => `<option ${editorState.diff === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ns-grid-2">
              <div class="ns-field">
                <label class="ns-label">Время на решение</label>
                <select id="ns-ed-time" class="ns-select" style="width:100%;height:44px;">
                  ${["1 час", "2 часа", "3 часа", "4 часа"].map((v) => `<option ${editorState.time === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
              <div class="ns-field">
                <label class="ns-label">Запусков тестов</label>
                <select id="ns-ed-runs" class="ns-select" style="width:100%;height:44px;">
                  ${["5", "10", "20", "Без ограничений"].map((v) => `<option ${editorState.runs === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ns-field">
              <label class="ns-label">Условие для кандидата</label>
              <textarea id="ns-ed-cond" class="ns-textarea" style="min-height:110px;">${esc(editorState.cond)}</textarea>
              <span class="ns-hint">Кандидат видит только условие</span>
            </div>
          </div>
        `;
        bodyEl.querySelector("#ns-ed-title").addEventListener("input", (e) => {
          editorState.title = e.target.value;
          root.querySelector("#ns-ed-h1").textContent = editorState.title || "Новая задача";
          drawReady();
        });
        bodyEl.querySelector("#ns-ed-track").addEventListener("change", (e) => { editorState.track = e.target.value; });
        bodyEl.querySelector("#ns-ed-diff").addEventListener("change", (e) => { editorState.diff = e.target.value; });
        bodyEl.querySelector("#ns-ed-time").addEventListener("change", (e) => { editorState.time = e.target.value; });
        bodyEl.querySelector("#ns-ed-runs").addEventListener("change", (e) => { editorState.runs = e.target.value; });
        bodyEl.querySelector("#ns-ed-cond").addEventListener("input", (e) => {
          editorState.cond = e.target.value;
          drawReady();
        });
      } else if (tab === "ref") {
        bodyEl.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:14px;">
            <div class="ns-field">
              <label class="ns-label">Основной файл эталонного решения</label>
              <input id="ns-ed-rfile" class="ns-input" style="font-family:'IBM Plex Mono',monospace;" value="${esc(editorState.refFile)}" />
            </div>
            <div class="ns-field">
              <label class="ns-label">Эталонный код (видит только команда)</label>
              <textarea id="ns-ed-rcode" class="ns-textarea" style="min-height:220px;font-family:'IBM Plex Mono',monospace;font-size:12.5px;line-height:1.55;">${esc(editorState.refCode)}</textarea>
            </div>
          </div>
        `;
        bodyEl.querySelector("#ns-ed-rfile").addEventListener("input", (e) => {
          editorState.refFile = e.target.value;
          drawReady();
        });
        bodyEl.querySelector("#ns-ed-rcode").addEventListener("input", (e) => {
          editorState.refCode = e.target.value;
          drawReady();
        });
      } else if (tab === "path") {
        bodyEl.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${editorState.steps.map((s, idx) => `
              <div class="ns-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                  <span class="ns-step-circle">${idx + 1}</span>
                  <span style="font-size:14px;">${esc(s)}</span>
                </div>
                <button type="button" class="rb-del-btn" data-ed-del-step="${idx}" title="Удалить шаг">✕</button>
              </div>
            `).join("")}
            <div style="display:flex;gap:8px;margin-top:6px;">
              <input id="ns-ed-new-step" class="ns-input" placeholder="Добавить шаг эталонного пути..." />
              <button type="button" id="ns-ed-add-step" class="ns-btn ns-btn-outline" style="height:44px;">Добавить</button>
            </div>
          </div>
        `;
        bodyEl.querySelectorAll("[data-ed-del-step]").forEach((b) => {
          b.addEventListener("click", () => {
            editorState.steps.splice(Number(b.dataset.edDelStep), 1);
            drawTab();
            drawReady();
          });
        });
        bodyEl.querySelector("#ns-ed-add-step").addEventListener("click", () => {
          const inp = bodyEl.querySelector("#ns-ed-new-step");
          const val = inp.value.trim();
          if (!val) return;
          editorState.steps.push(val);
          drawTab();
          drawReady();
        });
      } else {
        bodyEl.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${editorState.tests.map((t, idx) => `
              <div class="ns-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <span style="font-family:'IBM Plex Mono',monospace;font-size:13px;">${esc(t)}</span>
                <button type="button" class="rb-del-btn" data-ed-del-test="${idx}" title="Удалить тест">✕</button>
              </div>
            `).join("")}
            <div style="display:flex;gap:8px;margin-top:6px;">
              <input id="ns-ed-new-test" class="ns-input" style="font-family:'IBM Plex Mono',monospace;font-size:13px;" placeholder="test_edge_case — описание проверки..." />
              <button type="button" id="ns-ed-add-test" class="ns-btn ns-btn-outline" style="height:44px;">+ Добавить тест</button>
            </div>
          </div>
        `;
        bodyEl.querySelectorAll("[data-ed-del-test]").forEach((b) => {
          b.addEventListener("click", () => {
            editorState.tests.splice(Number(b.dataset.edDelTest), 1);
            drawTab();
            drawReady();
          });
        });
        bodyEl.querySelector("#ns-ed-add-test").addEventListener("click", () => {
          const inp = bodyEl.querySelector("#ns-ed-new-test");
          const val = inp.value.trim() || `test_extra_${editorState.tests.length + 1} — проверка граничного случая`;
          editorState.tests.push(val);
          drawTab();
          drawReady();
        });
      }
    }

    root.querySelectorAll("[data-etab]").forEach((b) => {
      b.addEventListener("click", () => {
        tab = b.dataset.etab;
        root.querySelectorAll("[data-etab]").forEach((x) => x.classList.toggle("active", x.dataset.etab === tab));
        drawTab();
      });
    });
    saveBtn.addEventListener("click", () => persistEditorTask("draft"));
    drawTab();
    drawReady();

    // Load real DB rubric profiles & any DB-saved override for direct reload of 1:5360
    const api = authApi();
    if (api && api.isHttp && api.getRubricProfiles) {
      api.getRubricProfiles().then((res) => {
        if (!document.contains(root)) return;
        if (res && res.ok && Array.isArray(res.profiles)) {
          rubricProfiles = res.profiles;
          drawRubricSelect();
        }
      });
    }
    if (api && api.isHttp && api.getTeamTasks && !(ctx && ctx.isNew) && !(ctx && ctx.dbTask) && activeBaseId) {
      api.getTeamTasks().then((res) => {
        if (!document.contains(root)) return;
        if (res && res.ok && Array.isArray(res.tasks)) {
          writeTeamTasksCache(res.tasks);
          const match = res.tasks.find((x) => x.baseTaskId === activeBaseId);
          if (match) {
            editorState.id = match.id;
            editorState.title = match.title || editorState.title;
            editorState.track = match.track || editorState.track;
            editorState.diff = match.difficulty || editorState.diff;
            editorState.time = match.timeLimitLabel || editorState.time;
            editorState.runs = match.runsLimitLabel || editorState.runs;
            editorState.cond = match.conditionText || editorState.cond;
            editorState.refFile = match.referenceFile || editorState.refFile;
            editorState.refCode = match.referenceCode || editorState.refCode;
            if (Array.isArray(match.steps) && match.steps.length) editorState.steps = match.steps.slice();
            if (Array.isArray(match.tests) && match.tests.length) editorState.tests = match.tests.slice();
            editorState.rubricProfileId = match.rubricProfileId || "";
            editorState.status = match.status || editorState.status;
            root.querySelector("#ns-ed-h1").textContent = editorState.title;
            statusEl.textContent = editorState.status === "published" ? "Опубликована" : "Черновик";
            drawRubricSelect();
            drawTab();
            drawReady();
          }
        }
      });
    }
    return root;
  }

  // --- 6.1 Профиль и режимы (1:3668) ---
  function renderProfile({ navigateTo }) {
    const prof = getProfile();

    const root = makeDashboardShell({
      activeNav: "profile",
      crumbs: [{ label: "Аккаунт" }, { label: "Профиль" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <h1 class="ns-page-title" style="margin-bottom:8px;">Профиль</h1>

          <form id="ns-prof-form">
            <div class="ns-prof-row">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Личные данные</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">Имя видят компании, которые вас пригласили.</p>
              </div>
              <div class="ns-prof-box">
                <div class="ns-grid-2">
                  <div class="ns-field">
                    <label class="ns-label">Имя и фамилия</label>
                    <input id="ns-p-name" class="ns-input" value="${esc(prof.name)}" />
                  </div>
                  <div class="ns-field">
                    <label class="ns-label">Почта</label>
                    <input id="ns-p-email" type="email" class="ns-input" value="${esc(prof.email)}" readonly style="opacity:0.75;cursor:not-allowed;" />
                  </div>
                </div>
              </div>
            </div>

            <div class="ns-prof-row">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Письма</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">Когда напоминать и о чём сообщать.</p>
              </div>
              <div class="ns-prof-box">
                <label class="ns-check-row"><input type="checkbox" id="ns-p-nr" ${prof.notifyResult ? "checked" : ""} /><span>Когда готов результат или отчёт</span></label>
                <label class="ns-check-row"><input type="checkbox" id="ns-p-nd" ${prof.notifyDeadline ? "checked" : ""} /><span>За день до срока приглашения</span></label>
              </div>
            </div>

            <div class="ns-prof-row">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Режимы работы</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">Оба режима видны в меню слева.</p>
              </div>
              <div class="ns-prof-box">
                <label class="ns-check-row"><input type="checkbox" id="ns-p-mp" ${prof.modePractice ? "checked" : ""} /><span>Практика: задачи, приглашения, результаты</span></label>
                <label class="ns-check-row"><input type="checkbox" id="ns-p-mh" ${prof.modeHiring ? "checked" : ""} /><span>Найм: кандидаты, банк задач, метрики</span></label>
                <div class="ns-grid-2" style="margin-top:4px;">
                  <div class="ns-field">
                    <label class="ns-label">Направление</label>
                    <select id="ns-p-track" class="ns-select" style="width:100%;height:44px;">
                      ${["Бэкенд", "Фронтенд", "Данные и ML", "Аналитика", "QA"].map((v) => `<option ${prof.track === v ? "selected" : ""}>${v}</option>`).join("")}
                    </select>
                  </div>
                  <div class="ns-field">
                    <label class="ns-label">Команда</label>
                    <input id="ns-p-team" class="ns-input" value="${esc(prof.team)}" />
                  </div>
                </div>
              </div>
            </div>

            <div class="ns-prof-row">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Пароль</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">Сменится после сохранения.</p>
              </div>
              <div class="ns-prof-box">
                <div class="ns-field" style="max-width:340px;">
                  <label class="ns-label">Новый пароль</label>
                  <input id="ns-p-pass" type="password" class="ns-input" placeholder="Не меньше 8 символов" />
                </div>
              </div>
            </div>

            <div id="ns-p-err" style="display:none;margin-top:12px;font-size:13px;color:var(--t-status-negative, #c4242a);"></div>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:20px;">
              <button id="ns-p-save" type="submit" class="ns-btn ns-btn-primary">Сохранить изменения</button>
              ${prof.isAdmin ? `<button type="button" id="ns-p-ai" class="ns-btn ns-btn-outline">Настройки ИИ-провайдера</button>` : ""}
              ${prof.isDemo ? `<button type="button" id="ns-p-demo-reset" class="ns-btn ns-btn-outline">Сбросить демо-данные</button>` : ""}
            </div>
          </form>

          ${prof.activeTeamId ? `
            <div class="ns-prof-row" style="margin-top:28px;padding-top:24px;border-top:1px solid var(--t-border-rule);">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Команда найма</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">
                  ${esc(formatTeamPhrase(prof.team))} · ваша роль: <strong>${prof.activeTeamRole === "team_lead" ? "Тимлид" : "Участник"}</strong>.<br/>
                  Участники команды видят всех кандидатов и их отчёты.
                </p>
              </div>
              <div class="ns-prof-box">
                <div id="ns-team-roster" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
                  <div style="font-size:13px;color:var(--t-text-muted);">Загрузка состава команды…</div>
                </div>
                ${(prof.activeTeamRole === "team_lead" || prof.isAdmin) ? `
                  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <input id="ns-tm-email" type="email" class="ns-input" style="flex:1 1 200px;height:40px;" placeholder="Почта зарегистрированного коллеги" />
                    <select id="ns-tm-role" class="ns-select" style="height:40px;">
                      <option value="member">Участник</option>
                      <option value="team_lead">Тимлид</option>
                    </select>
                    <button type="button" id="ns-tm-add" class="ns-btn ns-btn-outline" style="height:40px;">Добавить</button>
                  </div>
                  <div id="ns-tm-err" style="display:none;margin-top:6px;font-size:12.5px;color:var(--t-status-negative, #c4242a);"></div>
                ` : ""}
              </div>
            </div>
          ` : ""}

          ${prof.isAdmin ? `
            <div class="ns-prof-row" style="margin-top:24px;padding-top:24px;border-top:1px solid var(--t-border-rule);">
              <div>
                <h2 style="margin:0 0 6px;font-size:16px;font-weight:600;">Коды регистрации (админ)</h2>
                <p style="margin:0;font-size:13px;color:var(--t-text-muted);line-height:1.45;">
                  Регистрация на платформе закрыта. Создавайте одноразовые или многоразовые коды для нужных пользователей.
                </p>
              </div>
              <div class="ns-prof-box">
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                  <input id="ns-ac-label" class="ns-input" style="flex:1 1 180px;height:40px;" placeholder="Подпись (например: Для рекрутеров)" />
                  <input id="ns-ac-max" type="number" min="1" max="500" class="ns-input" style="width:110px;height:40px;" placeholder="Лимит" title="Оставьте пустым для безлимита" />
                  <button type="button" id="ns-ac-create" class="ns-btn ns-btn-primary" style="height:40px;">Создать код</button>
                </div>
                <div id="ns-ac-list" style="display:flex;flex-direction:column;gap:8px;">
                  <div style="font-size:13px;color:var(--t-text-muted);">Загрузка кодов…</div>
                </div>
              </div>
            </div>
          ` : ""}
        </div>
      `
    });

    const aiBtn = root.querySelector("#ns-p-ai");
    if (aiBtn) {
      aiBtn.addEventListener("click", () => {
        if (enh().openLMStudioModal) enh().openLMStudioModal();
      });
    }

    const resetDemoBtn = root.querySelector("#ns-p-demo-reset");
    if (resetDemoBtn) {
      resetDemoBtn.addEventListener("click", async () => {
        const api = authApi();
        if (!api || !api.resetDemoData) return;
        resetDemoBtn.disabled = true;
        const res = await api.resetDemoData();
        resetDemoBtn.disabled = false;
        if (res.ok) {
          toast("Демо-данные сброшены");
          navigateTo("1:3668", { replaceHistory: true, force: true });
        } else {
          toast(res.error || "Ошибка сброса");
        }
      });
    }

    root.querySelector("#ns-prof-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = root.querySelector("#ns-p-err");
      const saveBtn = root.querySelector("#ns-p-save");
      errEl.style.display = "none";

      const name = root.querySelector("#ns-p-name").value.trim();
      const team = root.querySelector("#ns-p-team").value.trim();
      const track = root.querySelector("#ns-p-track").value;
      const notifyResult = root.querySelector("#ns-p-nr").checked;
      const notifyDeadline = root.querySelector("#ns-p-nd").checked;
      const modePractice = root.querySelector("#ns-p-mp").checked;
      const modeHiring = root.querySelector("#ns-p-mh").checked;
      const newPassword = root.querySelector("#ns-p-pass").value.trim();

      const api = authApi();
      if (api && api.isHttp) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Сохраняем…";
        const res = await api.updateProfile({
          name,
          team,
          track,
          notifyResult,
          notifyDeadline,
          modePractice,
          modeHiring,
          newPassword: newPassword || undefined
        });
        saveBtn.disabled = false;
        saveBtn.textContent = "Сохранить изменения";
        if (!res.ok) {
          errEl.textContent = res.error || "Не удалось сохранить профиль.";
          errEl.style.display = "block";
          return;
        }
        root.querySelector("#ns-p-pass").value = "";
        toast(newPassword ? "Профиль и пароль сохранены" : "Профиль сохранён");
        if (window.__PROTO_ENHANCE__ && window.__PROTO_ENHANCE__.reloadCurrent) {
          window.__PROTO_ENHANCE__.reloadCurrent();
        } else {
          navigateTo("1:3668", { replaceHistory: true, force: true });
        }
        return;
      }

      const s = getState();
      const initials = (name || "П").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "П";
      s.userProfile = {
        ...(s.userProfile || {}),
        name: name || "Пользователь",
        initials,
        email: root.querySelector("#ns-p-email").value.trim(),
        team,
        track,
        notifyResult,
        notifyDeadline,
        modePractice,
        modeHiring
      };
      if (enh().persistState) enh().persistState();
      const av = root.querySelector(".ns-user-avatar");
      const nm = root.querySelector(".ns-user-name");
      if (av) av.textContent = initials;
      if (nm) nm.textContent = name;
      toast("Профиль сохранён");
    });

    // Live Team Roster management (GET/POST/DELETE /api/teams/:id/members)
    const rosterEl = root.querySelector("#ns-team-roster");
    const api61 = authApi();
    if (rosterEl && prof.activeTeamId && api61 && api61.isHttp && api61.getTeamMembers) {
      const canManage = prof.activeTeamRole === "team_lead" || prof.isAdmin;
      async function loadRoster() {
        const res = await api61.getTeamMembers(prof.activeTeamId);
        if (!res.ok) {
          rosterEl.innerHTML = `<div style="font-size:13px;color:var(--t-text-muted);">${esc(res.error || "Не удалось загрузить команду")}</div>`;
          return;
        }
        const members = res.members || [];
        rosterEl.innerHTML = members.length ? members.map((m) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--t-border-rule);border-radius:10px;">
            <div>
              <div style="font-size:13.5px;font-weight:600;">${esc(m.fullName)} <span class="ns-pill ${m.role === "team_lead" ? "ns-pill-info" : "ns-pill-neutral"}" style="font-size:11px;margin-left:6px;">${m.role === "team_lead" ? "Тимлид" : "Участник"}</span></div>
              <div style="font-size:12px;color:var(--t-text-faint);">${esc(m.email)}</div>
            </div>
            ${canManage && m.userId !== prof.id ? `<button type="button" class="ns-link-action" data-rm-uid="${esc(m.userId)}" style="color:var(--t-status-negative, #c4242a);">Убрать</button>` : ""}
          </div>
        `).join("") : `<div style="font-size:13px;color:var(--t-text-muted);">В команде пока нет участников.</div>`;

        rosterEl.querySelectorAll("[data-rm-uid]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            const r = await api61.removeTeamMember(prof.activeTeamId, btn.dataset.rmUid);
            if (r.ok) {
              toast("Участник убран из команды");
              loadRoster();
            } else {
              btn.disabled = false;
              toast(r.error || "Не удалось убрать участника");
            }
          });
        });
      }
      const addBtn = root.querySelector("#ns-tm-add");
      if (addBtn) {
        addBtn.addEventListener("click", async () => {
          const emailInp = root.querySelector("#ns-tm-email");
          const roleSel = root.querySelector("#ns-tm-role");
          const tmErr = root.querySelector("#ns-tm-err");
          if (tmErr) tmErr.style.display = "none";
          const email = (emailInp?.value || "").trim();
          if (!email) return;
          addBtn.disabled = true;
          const r = await api61.addTeamMember(prof.activeTeamId, email, roleSel?.value || "member");
          addBtn.disabled = false;
          if (!r.ok) {
            if (tmErr) { tmErr.textContent = r.error || "Ошибка"; tmErr.style.display = "block"; }
            return;
          }
          emailInp.value = "";
          toast("Участник добавлен в команду");
          loadRoster();
        });
      }
      loadRoster();
    }

    // Admin Platform Invite Codes manager (GET/POST /api/admin/invite-codes)
    const acListEl = root.querySelector("#ns-ac-list");
    if (acListEl && prof.isAdmin && api61 && api61.isHttp && api61.listAdminInviteCodes) {
      async function loadCodes() {
        const res = await api61.listAdminInviteCodes();
        if (!res.ok) {
          acListEl.innerHTML = `<div style="font-size:13px;color:var(--t-text-muted);">${esc(res.error || "Ошибка загрузки кодов")}</div>`;
          return;
        }
        const codes = res.codes || [];
        acListEl.innerHTML = codes.length ? codes.map((c) => {
          const limitTxt = c.maxUses ? `${c.usedCount}/${c.maxUses}` : `${c.usedCount} / ∞`;
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--t-border-rule);border-radius:10px;${c.isActive ? "" : "opacity:0.55;"}">
              <div>
                <div style="font-family:'IBM Plex Mono',monospace;font-size:13.5px;font-weight:600;">${esc(c.code)} <span class="ns-pill ${c.isActive ? "ns-pill-positive" : "ns-pill-neutral"}" style="font-family:'IBM Plex Sans',sans-serif;font-size:11px;margin-left:6px;">${c.isActive ? "Активен" : "Отозван"}</span></div>
                <div style="font-size:12px;color:var(--t-text-faint);">${esc(c.label || "Без подписи")} · использован: ${limitTxt}</div>
              </div>
              <div style="display:flex;gap:10px;">
                <button type="button" class="ns-link-action" data-ac-copy="${esc(c.code)}">Копировать</button>
                ${c.isActive ? `<button type="button" class="ns-link-action" data-ac-revoke="${esc(c.id)}" style="color:var(--t-status-negative, #c4242a);">Отозвать</button>` : ""}
              </div>
            </div>
          `;
        }).join("") : `<div style="font-size:13px;color:var(--t-text-muted);">Дополнительных кодов в БД пока нет (действует переменная PLATFORM_INVITE_CODE).</div>`;

        acListEl.querySelectorAll("[data-ac-copy]").forEach((b) => {
          b.addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(b.dataset.acCopy); } catch (_) {}
            toast(`Код скопирован: ${b.dataset.acCopy}`);
          });
        });
        acListEl.querySelectorAll("[data-ac-revoke]").forEach((b) => {
          b.addEventListener("click", async () => {
            b.disabled = true;
            const r = await api61.revokeAdminInviteCode(b.dataset.acRevoke);
            if (r.ok) {
              toast("Код отозван");
              loadCodes();
            } else {
              b.disabled = false;
              toast(r.error || "Ошибка");
            }
          });
        });
      }
      const createBtn = root.querySelector("#ns-ac-create");
      if (createBtn) {
        createBtn.addEventListener("click", async () => {
          const lbl = (root.querySelector("#ns-ac-label")?.value || "").trim();
          const maxRaw = (root.querySelector("#ns-ac-max")?.value || "").trim();
          createBtn.disabled = true;
          const r = await api61.createAdminInviteCode({
            label: lbl || "Инвайт-код",
            maxUses: maxRaw ? Number(maxRaw) : null
          });
          createBtn.disabled = false;
          if (!r.ok) {
            toast(r.error || "Не удалось создать код");
            return;
          }
          if (root.querySelector("#ns-ac-label")) root.querySelector("#ns-ac-label").value = "";
          if (root.querySelector("#ns-ac-max")) root.querySelector("#ns-ac-max").value = "";
          toast(`Создан код: ${r.inviteCode?.code || ""}`);
          loadCodes();
        });
      }
      loadCodes();
    }

    return root;
  }

  // --- 6.2 Как считается оценка (1:3829 + 5 variants) ---
  function renderHowScored({ screenId, navigateTo }) {
    const sections = [
      {
        id: "prompt", label: "Постановка запроса", weight: "25%",
        sub: "Насколько ясно человек объясняет задачу ИИ.",
        why: "От запроса зависит качество всего остального. Размытая просьба даёт размытый код, и потом приходится переделывать.",
        look: "В запросе есть контекст проекта и нужный файл. Названы ограничения. Указано, как понять, что готово.",
        strong: "«В orders/dedupe.py убери дубликаты: совпадают user_id, sku и время до минуты. Порядок сохрани, API не меняй.»",
        weak: "«Убери дубликаты»."
      },
      {
        id: "verify", label: "Проверка ответа ИИ", weight: "25%",
        sub: "Проверяет ли человек код от ИИ до вставки и сдачи.",
        why: "ИИ уверенно ошибается на граничных случаях. Слепая копипаста без проверки переносит баги прямо в прод.",
        look: "Запуск тестов или проверка примером до финальной вставки, чтение diff, проверка крайних случаев.",
        strong: "Проверил границу минут 59→00 и не-мутацию входного списка до коммита.",
        weak: "Вставил весь ответ ИИ без единого запуска и сразу нажал «Сдать»."
      },
      {
        id: "iter", label: "Итерации и правки", weight: "20%",
        sub: "Как человек исправляет ошибки, когда тесты падают.",
        why: "Умение точечно диагностировать причину падения и дать ИИ конкретный фидбек экономит часы.",
        look: "Прикрепление стектрейса или конкретного упавшего кейса вместо повторного «почини, не работает».",
        strong: "«Тест test_minute_boundary упал: 12:00:59 и 12:01:00 склеились. Покажи, почему срез строки ошибся.»",
        weak: "«Не работает, перепиши заново.»"
      },
      {
        id: "understand", label: "Понимание решения", weight: "15%",
        sub: "Понимает ли автор, как и почему работает сданный код.",
        why: "Код придётся поддерживать команде. Если автор не понимает компромиссы решения, он не сможет его отлаживать.",
        look: "Короткие, точные ответы на контрольные вопросы после сдачи своими словами.",
        strong: "Объяснил, почему обрезка до минуты нужна для окна и какой кейс проверил вручную.",
        weak: "«Так написал ИИ, тесты прошли.»"
      },
      {
        id: "eff", label: "Эффективность", weight: "15%",
        sub: "Чистота пути решения без лишних кругов и потерь контекста.",
        why: "Хороший инженер быстро сходится к рабочему решению и не тратит лимит тестов впустую.",
        look: "Последовательность шагов относительно эталонного пути, отсутствие бессмысленных повторов.",
        strong: "3 осмысленных промпта, локальная проверка примером, 2 запуска автотестов.",
        weak: "15 хаотичных запросов и 10 прогонов тестов без изменений в коде."
      },
      {
        id: "example", label: "Пример расчёта", weight: "",
        isExample: true,
        sub: "Как из оценок по пяти навыкам и доли пройденных тестов получается итоговый балл."
      }
    ];

    let activeId = screenId === "99:15142" ? "verify"
      : screenId === "99:15274" ? "iter"
      : screenId === "99:15406" ? "understand"
      : screenId === "99:15538" ? "eff"
      : screenId === "99:15670" ? "example" : "prompt";

    const root = makeDashboardShell({
      activeNav: "help",
      crumbs: [{ label: "Справка" }, { label: "Как считается оценка" }],
      navigateTo,
      bodyHtml: `
        <div class="ns-page">
          <h1 class="ns-page-title">Как считается оценка</h1>
          <p class="ns-page-sub" style="margin-bottom:24px;">
            Итог от 0 до 100 складывается из оценки навыков работы с ИИ (по умолчанию 95%) и поведения кода с автотестами (5%, вес настраивается в профиле оценки) с проверкой на ручную верификацию и понимание решения.
          </p>

          <div class="ns-split-left-nav">
            <nav id="ns-h-nav" style="display:flex;flex-direction:column;gap:4px;"></nav>
            <div class="ns-card" id="ns-h-card"></div>
          </div>

          <p style="margin:24px 0 0;font-size:13px;color:var(--t-text-faint);line-height:1.5;">
            Записываются запросы к ИИ, вставки кода, запуски тестов, правки и сдача. Мы не оцениваем, пользуется ли человек ИИ, только то, как.
          </p>
        </div>
      `
    });

    const navEl = root.querySelector("#ns-h-nav");
    const cardEl = root.querySelector("#ns-h-card");

    function draw() {
      navEl.innerHTML = sections.map((s) => `
        <button type="button" class="ns-help-item ${s.id === activeId ? "active" : ""}" data-hid="${esc(s.id)}">
          <span>${esc(s.label)}</span>
          ${s.weight ? `<span style="color:var(--t-text-faint);font-size:13px;">${esc(s.weight)}</span>` : ""}
        </button>
      `).join("");

      const cur = sections.find((s) => s.id === activeId) || sections[0];
      if (cur.isExample) {
        cardEl.innerHTML = `
          <h2 style="margin:0 0 6px;font-size:18px;font-weight:600;">Пример расчёта</h2>
          <p style="margin:0 0 18px;font-size:14px;color:var(--t-text-muted);">${esc(cur.sub)}</p>
          <div class="ns-kv-list" style="margin-top:0;">
            <div class="ns-kv-row"><span class="ns-kv-key">Навыки (95%)</span><span>Каждый навык оценивается по шкале 0–5 с весами профиля (например: Постановка 4/5 × 20% + Проверка 4/5 × 25% + Понимание 4/5 × 15% + … → <strong>80 / 100</strong>)</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Код и тесты (5%)</span><span>Smoke и скрытые автотесты + статический анализ качества кода (вес настраивается в профиле метрик)</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Итог</span><span>80 × 0.95 + 100 × 0.05 = 76 + 5 = <strong>81 из 100</strong> (проходной порог настраивается командой)</span></div>
          </div>
        `;
      } else {
        cardEl.innerHTML = `
          <h2 style="margin:0 0 6px;font-size:18px;font-weight:600;">${esc(cur.label)}</h2>
          <p style="margin:0 0 18px;font-size:14px;color:var(--t-text-muted);">${esc(cur.sub)}</p>
          <div class="ns-kv-list" style="margin-top:0;">
            <div class="ns-kv-row"><span class="ns-kv-key">Зачем</span><span>${esc(cur.why)}</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Что смотрим</span><span>${esc(cur.look)}</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Сильно</span><span>${esc(cur.strong)}</span></div>
            <div class="ns-kv-row"><span class="ns-kv-key">Слабо</span><span>${esc(cur.weak)}</span></div>
          </div>
        `;
      }

      navEl.querySelectorAll("[data-hid]").forEach((b) => {
        b.addEventListener("click", () => { activeId = b.dataset.hid; draw(); });
      });
    }

    draw();
    return root;
  }

  window.__NATIVE_DASHBOARD__ = { makeDashboardShell, ICONS, esc };

  // =========================================================================
  // Register ALL Package 2 & Package 3 Screen IDs (including all variants!)
  // =========================================================================
  window.__NATIVE_SCREENS__ = window.__NATIVE_SCREENS__ || {};
  const reg = (ids, fn) => ids.forEach((id) => { window.__NATIVE_SCREENS__[id] = fn; });

  // Package 2: Candidate Screens
  reg([
    "1:1671", "65:10256", "99:10182", "99:10420", "99:10657", "99:10893",
    "99:11129", "99:11365", "99:11637", "99:11869", "99:12101", "99:12347"
  ], renderTasksCatalog);
  reg(["1:1872"], renderTaskCondition);
  reg(["1:1992", "99:6994", "99:7146"], renderMyResults);
  reg(["114:12321"], (ctx) => renderSubmissionStatus({ ...ctx, isSent: false }));
  reg(["1:2313", "1:2432"], renderInvitations);
  reg(["1:3442"], renderInterviewRules);
  reg(["1:3559"], renderPostSubmitQuestions);
  reg(["114:12178"], (ctx) => renderSubmissionStatus({ ...ctx, isSent: true }));

  // Package 3: Hiring & Account Screens
  reg(["1:4154", "25:4133", "25:4329", "25:4523", "25:4717"], renderCandidates);
  reg([
    "1:4348", "1:4490", "1:4633",
    "25:5168", "25:5226", "25:5265",
    "25:5307", "25:5365", "25:5404",
    "25:5446", "25:5504", "25:5543",
    "25:5585", "25:5643", "25:5682"
  ], renderInviteWizard);
  reg(["1:5172"], renderTaskBank);
  reg(["1:5360"], renderTaskEditor);
  reg(["1:3668"], renderProfile);
  reg(["1:3829", "99:15142", "99:15274", "99:15406", "99:15538", "99:15670"], renderHowScored);

  // Also register remaining 1.1 filter variants in Package 1 for complete coverage!
  if (window.__NATIVE_SCREENS__["1:1246"]) {
    reg([
      "99:12631", "99:12795", "99:12959", "99:13123", "99:13287",
      "99:13451", "99:13611", "99:13771", "99:13931"
    ], window.__NATIVE_SCREENS__["1:1246"]);
  }
})();

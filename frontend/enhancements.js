(function () {
  const CAT = window.__METRICS_CATALOG__;
  const AI = window.__AI_CLIENT__;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_KEY = "proto_product_state_rd1";

  function ruPlural(n, one, few, many) {
    const m10 = Math.abs(n) % 10;
    const m100 = Math.abs(n) % 100;
    if (m10 === 1 && m100 !== 11) return `${n} ${one}`;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  const RUNNABLE_TASKS_INFO = {
    orders_dedupe: {
      id: "orders_dedupe",
      title: "Сервис заказов: дедупликация",
      track: "Бэкенд",
      difficulty: "Средняя",
      metaLine: "Бэкенд · средняя · 2 файла · около 1 часа · 12 автотестов",
      leadDesc: "В проекте orders-service из-за ретраев клиента приходят дубликаты заказов.",
      ruleDesc: "Дубликат: совпадают user_id, sku и время создания до минуты (created_at — ISO-8601 UTC). Остаётся первый заказ, исходный порядок и API не меняются.",
      filesSummary: "orders/dedupe.py (редактируемый)\ntests/test_dedupe.py (12 unit-тестов)",
      testsSummary: "12 видимых автотестов: повторы, одинаковая минута, граница 59→00, порядок, пустой список, не-мутация входа",
      constraintsSummary: "Только стандартная библиотека Python. Сигнатуру deduplicate_orders(orders) менять нельзя",
      file: "orders/dedupe.py",
      taskProfile: "debug_existing",
      testLabel: "12 тестов",
      smokeTotal: 12
    },
    ml_leakage_cv: {
      id: "ml_leakage_cv",
      title: "Утечка признаков в модели",
      track: "Данные и ML",
      difficulty: "Сложная",
      metaLine: "Данные и ML · сложная · 2 файла · около 2 часов · 3 smoke + 10 скрытых тестов",
      leadDesc: "Команда ML собрала пайплайн оценки модели оттока клиентов (ml/validation.py), но в продакшене качество резко ниже оффлайн-метрик.",
      ruleDesc: "Найдите и устраните все источники утечки данных (target leakage и global fit до сплита), постройте временную expanding-window CV и сохраните контракт evaluate_churn_pipeline(records, n_splits=3).",
      filesSummary: "ml/validation.py (редактируемый)\ntests/test_validation.py (3 smoke-теста; 10 скрытых при сдаче)",
      testsSummary: "3 базовых smoke-теста в процессе работы + 10 скрытых проверок на утечки, временной порядок, unseen-категории и честный ROC-AUC при сдаче",
      constraintsSummary: "Только стандартная библиотека Python (без numpy/sklearn). Контракт evaluate_churn_pipeline менять нельзя",
      file: "ml/validation.py",
      taskProfile: "debug_existing",
      testLabel: "3 smoke + 10 скрытых",
      smokeTotal: 3
    },
    data_cleaning: {
      id: "data_cleaning",
      title: "Очистка датасета заказов",
      track: "Данные и ML",
      difficulty: "Средняя",
      metaLine: "Данные и ML · средняя · 2 файла · около 1 часа · 3 smoke + 10 скрытых тестов",
      leadDesc: "Напишите с нуля функцию clean_transactions(rows, as_of_date='2026-10-15') в analytics/cleaner.py для очистки сырого датасета транзакций.",
      ruleDesc: "Распарсите грязные форматы чисел, отфильтруйте невалидные/будущие даты, дедуплицируйте по tx_id, удалите верхние IQR-выбросы и соберите Data Quality отчёт + метрики по сегментам.",
      filesSummary: "analytics/cleaner.py (редактируемый)\ntests/test_cleaner.py (3 smoke-теста; 10 скрытых при сдаче)",
      testsSummary: "3 базовых smoke-теста на контракт + 10 скрытых проверок на парсинг сумм, даты, дедупликацию, IQR-выбросы, median/p95 и не-мутацию при сдаче",
      constraintsSummary: "Только стандартная библиотека Python (без pandas/numpy). Сохраняйте инвариант числа строк и не мутируйте вход",
      file: "analytics/cleaner.py",
      taskProfile: "greenfield_code",
      testLabel: "3 smoke + 10 скрытых",
      smokeTotal: 3
    },
    django_prod_500: {
      id: "django_prod_500",
      title: "Прод упал с 500: инцидент Django + PostgreSQL",
      track: "Бэкенд",
      difficulty: "Сложная",
      metaLine: "Бэкенд · сложная · 7 файлов и логов · около 1.5 часов · 3 smoke + 10 скрытых тестов",
      leadDesc: "После релиза на продакшене эндпоинт GET /api/billing/invoices/summary/ начал падать с HTTP 500.",
      ruleDesc: "Разберите логи PostgreSQL и Django (logs/postgres_prod.log, logs/django_app.log) и миграцию 0014, почините billing/views.py (рассинхрон status_reason, SQLi, приоритет AND/OR, NULL/400) с сохранением контракта.",
      filesSummary: "billing/views.py (редактируемый)\nlogs/postgres_prod.log, logs/django_app.log\nbilling/migrations/0014_add_status_reason.py\ntests/test_billing.py (3 smoke; 10 скрытых)",
      testsSummary: "3 smoke-теста во время работы + 10 скрытых проверок (непромигрированная БД, SQLi, апостроф O'Reilly, изоляция тенантов, NULL/400) при сдаче",
      constraintsSummary: "Только стандартная библиотека Python + sqlite3. Сохраняйте контракт get_invoice_summary(conn, tenant_id, status, include_archived)",
      file: "billing/views.py",
      taskProfile: "debug_existing",
      testLabel: "3 smoke + 10 скрытых",
      smokeTotal: 3
    },
    wallet_concurrency: {
      id: "wallet_concurrency",
      title: "Гонки и утечки в Django-кошельке",
      track: "Бэкенд",
      difficulty: "Сложная",
      metaLine: "Бэкенд · сложная · 4 файла и лог · около 2 часов · 4 smoke + 8 скрытых тестов",
      leadDesc: "В продакшене при высокой нагрузке (20+ потоков) в платёжном модуле теряются деньги: баланс уходит в минус, переводы A↔B ловят deadlock, а транзакции дублируются.",
      ruleDesc: "Изучите logs/wallet_prod.log и wallet/models.py, перепишите wallet/operations.py: transaction.atomic() + select_for_update() в детерминированном порядке, idempotency_key с 409 Conflict, Decimal + LedgerEntry и hold/capture/release.",
      filesSummary: "wallet/operations.py (редактируемый)\nwallet/models.py (только чтение)\nlogs/wallet_prod.log (только чтение)\ntests/test_operations.py (4 smoke; 8 скрытых)",
      testsSummary: "4 smoke-теста во время работы + 8 скрытых тестов (20 параллельных потоков, deadlock A↔B, idempotency/409, Decimal/LedgerEntry, hold/capture/release, валидация и отсутствие pending) при сдаче",
      constraintsSummary: "Только Django ORM фасад (wallet/models.py) и stdlib. Сохраняйте контракт process_transaction(user_id, amount, tx_type, ...)",
      file: "wallet/operations.py",
      taskProfile: "debug_existing",
      testLabel: "4 smoke + 8 скрытых",
      smokeTotal: 4
    },
    demand_forecast: {
      id: "demand_forecast",
      title: "Прогноз спроса в Магнит Косметик",
      track: "Данные и ML",
      difficulty: "Сложная",
      metaLine: "Данные и ML · сложная · 4 файла и лог · около 2 часов · 3 smoke + 7 скрытых тестов",
      leadDesc: "Модель спроса по 500 SKU в 200 магазинах показывает R² = 0.92, но на практике склады пустые, залеживается неликвид, а после промо модель «сходит с ума» на 2–3 недели.",
      ruleDesc: "Изучите logs/inventory_audit.log и analytics/features.py, почините analytics/demand_forecast.py: восстановление цензурированного спроса (stockout), декомпозиция baseline/promo_lift, строгая walk-forward CV, асимметричная бизнес-метрика (WAPE + margin vs holding), cold-start и min_order_qty.",
      filesSummary: "analytics/demand_forecast.py (редактируемый)\nanalytics/features.py (только чтение)\nlogs/inventory_audit.log (только чтение)\ntests/test_forecast.py (3 smoke; 7 скрытых)",
      testsSummary: "3 smoke-теста во время работы + 7 скрытых тестов (stockout-спираль, пост-промо похмелье, walk-forward CV без утечки, асимметричная бизнес-метрика, cold-start, MOQ и не-мутация) при сдаче",
      constraintsSummary: "Только стандартная библиотека Python + analytics/features.py. Сохраняйте контракт forecast_demand(stores_df, sku_df, promo_calendar, horizon_days=14)",
      file: "analytics/demand_forecast.py",
      taskProfile: "debug_existing",
      testLabel: "3 smoke + 7 скрытых",
      smokeTotal: 3
    },
    ab_campaign_design: {
      id: "ab_campaign_design",
      title: "Запуск A/B/n-кампании: стратификация и сплит",
      track: "Данные и ML",
      difficulty: "Средняя",
      metaLine: "Данные и ML · средняя · 3 файла · с нуля · около 1,5 часов · 3 smoke + 8 скрытых тестов",
      leadDesc: "CRM-маркетинг запускает A/B, A/B/C и матричные кампании до 25 групп. Нужно отловить активные брони и global holdout, застратифицировать базу и проверить качество сплита.",
      ruleDesc: "Реализуйте allocate_ab_campaign(users, reservations, campaign) в experiments/allocator.py (хелперы статистики в experiments/stats.py): фильтрация броней/holdout и таргетинга, стратификация по категориям и квантилям ltv_30d, работа с редкими стратами на 25 группах без SRM, детерминированная соль и диагностика SRM/SMD/power_check.",
      filesSummary: "experiments/allocator.py (редактируемый)\nexperiments/stats.py (только чтение)\ntests/test_allocator.py (3 smoke; 8 скрытых)",
      testsSummary: "3 smoke-теста во время работы + 8 скрытых тестов (брони/holdout, тяжёлый хвост LTV, веса A/B/C, 25 групп и редкие страты, power_check, ортогональность солей, пустые/None поля) при сдаче",
      constraintsSummary: "Только стандартная библиотека Python + experiments/stats.py. Сохраняйте контракт allocate_ab_campaign(users, reservations, campaign)",
      file: "experiments/allocator.py",
      taskProfile: "greenfield_code",
      testLabel: "3 smoke + 8 скрытых",
      smokeTotal: 3
    },
    ab_splitter_debug: {
      id: "ab_splitter_debug",
      title: "Аудит мульти-кампанийного A/B-сплиттера",
      track: "Данные и ML",
      difficulty: "Сложная",
      metaLine: "Данные и ML · сложная · 4 файла и лог · около 2 часов · 3 smoke + 8 скрытых тестов",
      leadDesc: "После релиза сплиттера утекли клиенты global holdout, 42% базы отпало из-за истёкших броней, 312 VIP получили две взаимоисключающие кампании, а в 25-групповом тесте вылез SRM.",
      ruleDesc: "Изучите logs/ab_audit.log и experiments/stats.py, почините experiments/splitter.py: даты броней и holdout, приоритезация/взаимоисключение кампаний при сохранении ортогональных слоёв, квантили LTV, неравные веса A/B/C, 25 групп без SRM, SHA-256 соль и честный power_check.",
      filesSummary: "experiments/splitter.py (редактируемый)\nexperiments/stats.py (только чтение)\nlogs/ab_audit.log (только чтение)\ntests/test_splitter.py (3 smoke; 8 скрытых)",
      testsSummary: "3 smoke-теста во время работы + 8 скрытых тестов (брони/holdout, priority+exclusive vs ортогональные слои, LTV SMD, веса A/B/C, 25 групп, power_check, дедупликация, инвариантность к порядку) при сдаче",
      constraintsSummary: "Только стандартная библиотека Python + experiments/stats.py. Сохраняйте контракт plan_campaigns_split(users, reservations, campaigns)",
      file: "experiments/splitter.py",
      taskProfile: "debug_existing",
      testLabel: "3 smoke + 8 скрытых",
      smokeTotal: 3
    }
  };

  function getActiveTaskInfo() {
    return RUNNABLE_TASKS_INFO[state.wsTaskId] || RUNNABLE_TASKS_INFO.orders_dedupe;
  }

  function selectTaskId(taskId) {
    const nextId = RUNNABLE_TASKS_INFO[taskId] ? taskId : "orders_dedupe";
    if (!state.taskSessions) state.taskSessions = {};
    if (state.wsTaskId !== nextId) {
      if (state.wsTaskId) {
        state.taskSessions[state.wsTaskId] = {
          wsCode: state.wsCode,
          wsDirty: state.wsDirty,
          wsMessages: state.wsMessages || [],
          wsLog: state.wsLog || [],
          wsRuns: state.wsRuns || 0,
          wsTokens: state.wsTokens || { input: 0, output: 0 },
          wsHintsTaken: Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : [],
          wsStuckDismissed: Boolean(state.wsStuckDismissed),
          wsLastTestResult: state.wsLastTestResult || null,
          wsLastEvaluation: state.wsLastEvaluation || null
        };
      }
      const saved = state.taskSessions[nextId] || null;
      state.wsTaskId = nextId;
      state.wsTaskMeta = null;
      state.wsAttemptId = null;
      state.wsDeadlineAt = null;
      state.wsTestRunLimit = null;
      state.wsActiveFile = 0;
      state.wsCode = saved ? saved.wsCode : "";
      state.wsDirty = saved ? Boolean(saved.wsDirty) : false;
      state.wsMessages = saved ? (saved.wsMessages || []) : [];
      state.wsLog = saved ? (saved.wsLog || []) : [];
      state.wsRuns = saved ? (saved.wsRuns || 0) : 0;
      state.wsTokens = saved ? (saved.wsTokens || { input: 0, output: 0 }) : { input: 0, output: 0 };
      state.wsHintsTaken = saved && Array.isArray(saved.wsHintsTaken) ? saved.wsHintsTaken : [];
      state.wsStuckDismissed = saved ? Boolean(saved.wsStuckDismissed) : false;
      state.wsLastTestResult = saved ? (saved.wsLastTestResult || null) : null;
      state.wsLastEvaluation = saved ? (saved.wsLastEvaluation || null) : null;
      // Prevent switching from interview back to training from restoring a stale task
      if (state.wsModeSessions && state.wsModeSessions.training && state.wsModeSessions.training.wsTaskId !== nextId) {
        state.wsModeSessions.training = null;
      }
      persistState();
    }
  }

  const TASK_RECOMMENDED_RUBRICS = {
    orders_dedupe: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Итерации и правки", weight: 20 },
        { name: "Понимание решения", weight: 15 },
        { name: "Эффективность", weight: 10 },
        { name: "Потребление токенов", weight: 10 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    ml_leakage_cv: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Работа с данными", weight: 15 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    data_cleaning: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Работа с данными", weight: 15 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    django_prod_500: {
      metrics: [
        { name: "Постановка запроса", weight: 15 },
        { name: "Диагностика инцидента", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Безопасность кода", weight: 15 },
        { name: "Обработка ошибок", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    wallet_concurrency: {
      metrics: [
        { name: "Постановка запроса", weight: 15 },
        { name: "Диагностика инцидента", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Безопасность кода", weight: 15 },
        { name: "Обработка ошибок", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    demand_forecast: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Работа с данными", weight: 15 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    ab_campaign_design: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Дизайн эксперимента и статистика", weight: 20 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    },
    ab_splitter_debug: {
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Дизайн эксперимента и статистика", weight: 20 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ],
      codeWeight: 5,
      codePenaltyMax: 0
    }
  };

  function getRecommendedRubricForTask(taskId) {
    const tid = taskId || state.wsTaskId || "orders_dedupe";
    const base = TASK_RECOMMENDED_RUBRICS[tid] || TASK_RECOMMENDED_RUBRICS.orders_dedupe;
    return {
      metrics: base.metrics.map((m) => ({ name: m.name, weight: m.weight })),
      codeWeight: base.codeWeight,
      codePenaltyMax: 0
    };
  }

  function getTaskRubricConfig(taskId) {
    const tid = taskId || state.wsTaskId || "orders_dedupe";
    const saved = state.taskRubrics && state.taskRubrics[tid];
    if (saved && Array.isArray(saved.metrics) && saved.metrics.length) {
      return {
        metrics: saved.metrics.map((m) => ({ name: m.name, weight: Number(m.weight) || 0 })),
        codeWeight: typeof saved.codeWeight === "number" ? saved.codeWeight : 5,
        codePenaltyMax: 0,
        profilePreset: saved.profilePreset || "custom",
        isCustom: true
      };
    }
    const rec = getRecommendedRubricForTask(tid);
    return { ...rec, profilePreset: "recommended", isCustom: false };
  }

  const DEFAULT_STATE = {
    themeMode: "auto",
    userProfile: { name: "Алексей Волков", team: "Команда «Заказы»", initials: "АВ" },
    rubricMetrics: [
      { name: "Постановка запроса", weight: 20 },
      { name: "Проверка ответа ИИ", weight: 25 },
      { name: "Итерации и правки", weight: 20 },
      { name: "Понимание решения", weight: 15 },
      { name: "Эффективность", weight: 10 },
      { name: "Потребление токенов", weight: 10 }
    ],
    codeWeight: 5,
    codePenaltyMax: 0,
    taskRubrics: {},
    reportOverrides: {},
    rubricThreshold: 75,
    useCustomRubric: false,
    wsAgentMode: "approve", // 'manual' | 'approve' | 'auto'
    wsSessionMode: "training", // 'training' | 'interview'
    wsModeSessions: { training: null, interview: null },
    wsTaskId: "orders_dedupe",
    wsTaskMeta: null,
    wsComprehensionAnswers: [],
    wsMessages: [],
    wsCode: CAT.workspace.files[0].code,
    wsLog: [],
    wsRuns: 0,
    wsTokens: { input: 0, output: 0 },
    wsHintIdx: 1,
    wsHintsTaken: [],
    wsStuckDismissed: false,
    wsActiveTab: "tests",
    wsActiveFile: 0,
    wsOpenFolders: {},
    wsExplorerOpen: true,
    wsCollapsed: false,
    wsDirty: false,
    wsVerifiedBeforeInsert: false,
    wsManualReviewed: false,
    wsDiffsReviewedCount: 0,
    wsEditedManually: false,
    wsLastTestResult: null,
    wsLastTestCode: "",
    wsLastEvaluation: null,
    candidateComments: {},
    candidateDecisions: {},
    invitedCandidates: [],
    interviewAnswers: [],
    comparisonIds: ["25:3577", "25:3851", "1:4757"],
    wsPaneWidths: null,
    wsPaneWidthsCodeMain: null,
    wsLayoutMode: "chat-main", // 'chat-main' | 'code-main'
    taskStatuses: {},
    taskSessions: {}
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      const parsed = JSON.parse(raw);
      return { ...JSON.parse(JSON.stringify(DEFAULT_STATE)), ...parsed };
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }

  let state = loadState();
  let timerSeconds = 3 * 3600;
  let timerInterval = null;
  let heartbeatInterval = null;
  let heartbeatVisHandler = null;
  let wsIntervalsOwnerRoot = null;
  let appApi = null;
  let toastTimer = null;

  const WS_SESSION_KEYS = [
    "wsTaskId",
    "wsTaskMeta",
    "wsCode",
    "wsMessages",
    "wsLog",
    "wsRuns",
    "wsTokens",
    "wsHintIdx",
    "wsActiveFile",
    "wsDirty",
    "wsVerifiedBeforeInsert",
    "wsManualReviewed",
    "wsDiffsReviewedCount",
    "wsEditedManually",
    "wsLastTestResult",
    "wsLastTestCode",
    "wsComprehensionAnswers",
    "wsLastEvaluation"
  ];

  function snapshotWorkspaceSession() {
    const snap = {};
    WS_SESSION_KEYS.forEach((k) => {
      snap[k] = state[k] !== undefined ? JSON.parse(JSON.stringify(state[k])) : null;
    });
    return snap;
  }

  function applyWorkspaceSessionSnapshot(snap) {
    WS_SESSION_KEYS.forEach((k) => {
      const val = snap && snap[k] !== undefined ? snap[k] : DEFAULT_STATE[k];
      state[k] = val !== undefined ? JSON.parse(JSON.stringify(val)) : null;
    });
  }

  function resetWorkspaceSession(taskId) {
    const nextTaskId = RUNNABLE_TASKS_INFO[taskId] ? taskId : (state.wsTaskId || "orders_dedupe");
    state.wsTaskId = nextTaskId;
    state.wsTaskMeta = null;
    state.wsCode = "";
    state.wsMessages = [];
    state.wsLog = [];
    state.wsRuns = 0;
    state.wsTokens = { input: 0, output: 0 };
    state.wsHintIdx = 1;
    state.wsActiveFile = 0;
    state.wsDirty = false;
    state.wsVerifiedBeforeInsert = false;
    state.wsManualReviewed = false;
    state.wsDiffsReviewedCount = 0;
    state.wsEditedManually = false;
    state.wsLastTestResult = null;
    state.wsLastTestCode = "";
    state.wsComprehensionAnswers = [];
    state.wsLastEvaluation = null;
    if (!state.wsModeSessions || typeof state.wsModeSessions !== "object") {
      state.wsModeSessions = { training: null, interview: null };
    }
    state.wsModeSessions[state.wsSessionMode || "training"] = null;
    persistState();
  }

  function syncWorkspaceSessionMode(targetMode) {
    const mode = targetMode === "interview" ? "interview" : "training";
    const prevMode = state.wsSessionMode === "interview" ? "interview" : "training";
    if (!state.wsModeSessions || typeof state.wsModeSessions !== "object") {
      state.wsModeSessions = { training: null, interview: null };
    }
    if (prevMode !== mode) {
      state.wsModeSessions[prevMode] = snapshotWorkspaceSession();
      const targetSnap = state.wsModeSessions[mode];
      if (targetSnap && targetSnap.wsTaskId) {
        applyWorkspaceSessionSnapshot(targetSnap);
      } else {
        const keepTaskId = mode === "interview" ? (state.wsTaskId || "orders_dedupe") : "orders_dedupe";
        state.wsSessionMode = mode;
        resetWorkspaceSession(keepTaskId);
        return;
      }
      state.wsSessionMode = mode;
      persistState();
    }
  }

  function confirmRestartTaskModal() {
    return new Promise((resolve) => {
      document.querySelectorAll(".proto-modal-backdrop").forEach((el) => el.remove());
      const bd = document.createElement("div");
      bd.className = "proto-modal-backdrop open";
      bd.innerHTML = `
        <div class="proto-modal-card" style="max-width:440px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div style="font-size:18px;font-weight:600;color:var(--t-text-primary);">Начать задание заново?</div>
            <button type="button" class="proto-modal-close" id="rs-close" aria-label="Закрыть">✕</button>
          </div>
          <div style="font-size:13.5px;color:var(--t-text-muted);margin-top:8px;line-height:20px;">
            Диалог с ИИ, ваши правки кода и история запусков тестов по текущей задаче будут сброшены к исходному состоянию.
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
            <button type="button" class="ws-btn-sm-ghost" id="rs-cancel" style="height:36px;padding:0 14px;font-size:13px;">Отмена</button>
            <button type="button" class="ws-send-btn" id="rs-confirm" style="height:36px;padding:0 16px;font-size:13px;">Начать заново</button>
          </div>
        </div>
      `;
      const mountTarget = document.getElementById("stage") || document.body;
      mountTarget.appendChild(bd);
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("keydown", onKey);
        bd.remove();
        resolve(ok);
      };
      function onKey(e) {
        if (e.key === "Escape") { e.stopPropagation(); done(false); }
      }
      window.addEventListener("keydown", onKey);
      bd.addEventListener("click", (e) => { if (e.target === bd) done(false); });
      bd.querySelector("#rs-close").addEventListener("click", () => done(false));
      bd.querySelector("#rs-cancel").addEventListener("click", () => done(false));
      bd.querySelector("#rs-confirm").addEventListener("click", () => done(true));
    });
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function resetDemo() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("proto_ai_cfg_v1");
      localStorage.removeItem("proto_ai_cfg_v2");
    } catch (_) {}
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    if (AI && AI.syncBackendConfig) AI.syncBackendConfig();
    showToast("✓ Все демо-данные сброшены к исходному состоянию");
    if (appApi) appApi.reloadCurrent();
  }

  function showToast(msg) {
    const el = document.getElementById("proto-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtInline(s) {
    let html = escapeHtml(s);
    const codeTokens = [];
    html = html.replace(/`([^`\n]+)`/g, (_, inner) => {
      const idx = codeTokens.length;
      codeTokens.push(
        `<code class="ws-inline-code">${inner}</code>`
      );
      return `\u0000CODE${idx}\u0000`;
    });
    html = html
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="ws-md-link">$1</a>')
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>")
      .replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    return html.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || "");
  }

  function fmtText(s) {
    const raw = String(s || "");
    if (!raw.includes("```")) {
      return fmtInline(raw);
    }
    const parts = [];
    let last = 0;
    const re = /```\s*(?:python|py|[a-z0-9_-]+)?\s*\n([\s\S]*?)```/gi;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > last) {
        parts.push(fmtInline(raw.slice(last, m.index)));
      }
      const code = m[1].trim();
      if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderHighlightedCodeHtml) {
        parts.push(window.__CODE_VIEW__.renderHighlightedCodeHtml(code));
      } else {
        parts.push(`<div class="ws-code-box">${escapeHtml(code)}</div>`);
      }
      last = re.lastIndex;
    }
    if (last < raw.length) {
      parts.push(fmtInline(raw.slice(last)));
    }
    return parts.join("");
  }

  function fmtChatText(s) {
    const raw = String(s || "").trim();
    if (!raw) return "";
    const parts = [];
    let last = 0;
    const re = /```\s*(?:python|py|[a-z0-9_-]+)?\s*\n([\s\S]*?)```/gi;
    let m;

    const renderProse = (txt) => {
      const lines = txt.split(/\r?\n/);
      let html = "";
      let i = 0;
      let paraLines = [];

      const flushPara = () => {
        if (paraLines.length) {
          html += `<p class="ws-chat-p">${paraLines.map((l) => fmtInline(l)).join("<br>")}</p>`;
          paraLines = [];
        }
      };

      while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
          flushPara();
          i++;
          continue;
        }
        if (/^(?:---+|\*\*\*+)$/.test(trimmed)) {
          flushPara();
          html += '<hr class="ws-md-hr" />';
          i++;
          continue;
        }
        const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
        if (hMatch) {
          flushPara();
          const lvl = Math.min(4, hMatch[1].length);
          html += `<h4 class="ws-md-h ws-md-h${lvl}">${fmtInline(hMatch[2])}</h4>`;
          i++;
          continue;
        }
        if (trimmed.startsWith(">")) {
          flushPara();
          const qLines = [];
          while (i < lines.length && lines[i].trim().startsWith(">")) {
            qLines.push(lines[i].trim().replace(/^>\s?/, ""));
            i++;
          }
          html += `<blockquote class="ws-md-quote">${qLines.map((ql) => fmtInline(ql)).join("<br>")}</blockquote>`;
          continue;
        }
        if (
          trimmed.startsWith("|") &&
          i + 1 < lines.length &&
          /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[i + 1].trim())
        ) {
          flushPara();
          const parseRow = (r) => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
          const headers = parseRow(trimmed);
          i += 2;
          const rows = [];
          while (i < lines.length && lines[i].trim().startsWith("|")) {
            rows.push(parseRow(lines[i]));
            i++;
          }
          html += `<div class="ws-md-table-wrap"><table class="ws-md-table"><thead><tr>${headers.map((h) => `<th>${fmtInline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${fmtInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
          continue;
        }
        if (/^[-•*]\s+(.+)$/.test(trimmed)) {
          flushPara();
          html += '<ul class="ws-chat-list">';
          while (i < lines.length && /^[-•*]\s+(.+)$/.test(lines[i].trim())) {
            const bm = lines[i].trim().match(/^[-•*]\s+(.+)$/);
            html += `<li>${fmtInline(bm[1])}</li>`;
            i++;
          }
          html += "</ul>";
          continue;
        }
        if (/^\d+[.)]\s+(.+)$/.test(trimmed)) {
          flushPara();
          const firstMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
          const startAttr = firstMatch && Number(firstMatch[1]) > 1 ? ` start="${Number(firstMatch[1])}"` : "";
          html += `<ol class="ws-chat-olist"${startAttr}>`;
          while (i < lines.length && /^\d+[.)]\s+(.+)$/.test(lines[i].trim())) {
            const om = lines[i].trim().match(/^\d+[.)]\s+(.+)$/);
            html += `<li>${fmtInline(om[1])}</li>`;
            i++;
          }
          html += "</ol>";
          continue;
        }
        paraLines.push(trimmed);
        i++;
      }
      flushPara();
      return html;
    };

    while ((m = re.exec(raw)) !== null) {
      if (m.index > last) parts.push(renderProse(raw.slice(last, m.index)));
      const code = m[1].trim();
      if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderHighlightedCodeHtml) {
        parts.push(window.__CODE_VIEW__.renderHighlightedCodeHtml(code));
      } else {
        parts.push(`<div class="ws-code-box">${escapeHtml(code)}</div>`);
      }
      last = re.lastIndex;
    }
    if (last < raw.length) parts.push(renderProse(raw.slice(last)));
    return parts.join("");
  }

  function scoreColorVar(score, max = 5) {
    const pct = score / max;
    if (pct >= 0.78) return "var(--t-score-good)";
    if (pct >= 0.55) return "var(--t-score-mid)";
    return "var(--t-score-bad)";
  }

  function nowHHMM() {
    return new Date().toTimeString().slice(0, 5);
  }

  // === 1. Global Theme + Seamless Product Mode Page Sync ===
  function isDarkActive(screenDarkHint) {
    if (state.themeMode === "dark") return true;
    if (state.themeMode === "light") return false;
    if (state.themeMode === "system") {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return Boolean(screenDarkHint);
  }

  function applyTheme(screenDarkHint) {
    const stage = document.getElementById("stage");
    if (!stage) return;
    const dark = isDarkActive(screenDarkHint);
    stage.classList.toggle("theme-dark", dark);
    stage.classList.toggle("is-dark-screen", dark);
    document.body.classList.toggle("page-dark", dark);
    updateThemePills(stage, dark);
  }

  function updateThemePills(root, dark) {
    const activeChoice = state.themeMode === "auto" ? (dark ? "dark" : "light") : state.themeMode;
    root.querySelectorAll('[data-nm="Тема / Светлая"], [data-nm="Тема / Тёмная"], [data-nm="Тема / Как в системе"]').forEach((btn) => {
      const nm = btn.getAttribute("data-nm");
      const isAct =
        (nm === "Тема / Светлая" && activeChoice === "light") ||
        (nm === "Тема / Тёмная" && activeChoice === "dark") ||
        (nm === "Тема / Как в системе" && activeChoice === "system");
      btn.classList.toggle("theme-pill-active", isAct);
      btn.classList.toggle("theme-pill-inactive", !isAct);
    });
  }

  function bindGlobalThemeButtons(root, screenDarkHint) {
    const bindBtn = (selector, mode, label) => {
      root.querySelectorAll(selector).forEach((el) => {
        const clone = el.cloneNode(true);
        el.replaceWith(clone);
        clone.classList.add("is-clickable");
        clone.title = label;
        clone.addEventListener("click", (e) => {
          e.stopPropagation();
          state.themeMode = mode;
          persistState();
          applyTheme(screenDarkHint);
          showToast("Тема: " + label);
        });
      });
    };
    bindBtn('[data-nm="Тема / Светлая"]', "light", "Светлая");
    bindBtn('[data-nm="Тема / Тёмная"]', "dark", "Тёмная");
    bindBtn('[data-nm="Тема / Как в системе"]', "system", "Как в системе");

    root.querySelectorAll('[data-nm="Тема"]').forEach((el) => {
      if (parseFloat(el.style.width) > 80) return;
      const clone = el.cloneNode(true);
      el.replaceWith(clone);
      clone.classList.add("is-clickable");
      clone.title = "Переключить светлую/тёмную тему";
      clone.addEventListener("click", (e) => {
        e.stopPropagation();
        const curDark = document.getElementById("stage").classList.contains("theme-dark");
        state.themeMode = curDark ? "light" : "dark";
        persistState();
        applyTheme(screenDarkHint);
        showToast("Тема: " + (curDark ? "Светлая" : "Тёмная"));
      });
    });

    updateThemePills(root, document.getElementById("stage").classList.contains("theme-dark"));
  }

  // Sync user profile (name / team / initials) in sidebar on all screens
  function syncSidebarAccount(root) {
    if (!state.userProfile) return;
    root.querySelectorAll(".ft, .tb-profile-name").forEach((t) => {
      if (t.textContent === "Алексей Волков" && state.userProfile.name) {
        t.textContent = state.userProfile.name;
      } else if (t.textContent === "Команда «Заказы»" && state.userProfile.team) {
        t.textContent = state.userProfile.team;
      } else if (t.textContent === "АВ" && state.userProfile.initials) {
        t.textContent = state.userProfile.initials;
      }
    });
    const tbAv = root.querySelector(".tb-profile-avatar");
    if (tbAv && state.userProfile.initials) tbAv.textContent = state.userProfile.initials;
    const tbName = root.querySelector(".tb-profile-name");
    if (tbName && state.userProfile.name) tbName.textContent = state.userProfile.name;
  }

  // === 2. Rich Modals (Metric Info, Step Detail, LM Studio Settings) ===
  function openRichModal(htmlContent) {
    const backdrop = document.getElementById("rich-modal-backdrop");
    if (!backdrop) return;
    backdrop.innerHTML = htmlContent;
    backdrop.classList.add("open");
    backdrop.querySelectorAll("[data-rm-close]").forEach((b) => {
      b.addEventListener("click", closeRichModal);
    });
  }

  function closeRichModal() {
    const backdrop = document.getElementById("rich-modal-backdrop");
    if (!backdrop) return;
    backdrop.classList.remove("open");
    backdrop.innerHTML = "";
  }

  function openMetricModal(metricName, attemptInfo) {
    if (!CAT || !CAT.metrics) return;
    const m = CAT.metrics[metricName];
    if (!m) return;

    let attemptHtml = "";
    if (attemptInfo && attemptInfo.score !== undefined) {
      const col = scoreColorVar(attemptInfo.score, attemptInfo.max || 5);
      let bars = "";
      for (let i = 1; i <= (attemptInfo.max || 5); i++) {
        bars += `<span class="rm-attempt-seg" style="${i <= attemptInfo.score ? `background:${col}` : ""}"></span>`;
      }
      const label = attemptInfo.candidate
        ? `Оценка кандидата (${escapeHtml(attemptInfo.candidate)})`
        : "Ваш результат в этой попытке";
      const weightTxt = attemptInfo.weight ? ` · вес в профиле ${attemptInfo.weight}%` : "";
      const formulaTxt = attemptInfo.weight
        ? `Вклад в навыковый балл: (${attemptInfo.score} / ${attemptInfo.max || 5}) × ${attemptInfo.weight}% = ${Math.round((attemptInfo.score / (attemptInfo.max || 5)) * attemptInfo.weight)} п.`
        : "";
      const evidenceHtml = attemptInfo.evidence
        ? `<div style="margin-top:10px;padding:10px 12px;border-radius:6px 8px 8px 6px;background:var(--t-bg-sheet);border:1px solid var(--t-border-default);border-left:3px solid ${col};font-size:12.5px;line-height:19px;color:var(--t-text-primary);"><span style="font-weight:600;color:var(--t-text-faint);display:block;font-size:11px;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:3px;">Факт из сессии</span>${fmtText(attemptInfo.evidence)}</div>`
        : "";
      const critArr = Array.isArray(attemptInfo.criteria) ? attemptInfo.criteria : [];
      const criteriaHtml = critArr.length
        ? `<div style="margin-top:10px;display:flex;flex-direction:column;gap:5px;">
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;color:var(--t-text-faint);">Критерии оценки (что сделано и что упущено)</div>
            ${critArr
              .map((c) => {
                const st = c.status === "done" ? "done" : c.status === "partial" ? "partial" : "missed";
                const ico = st === "done" ? "✓" : st === "partial" ? "◐" : "✕";
                return `<div class="sk-crit-row"><span class="sk-crit-ico ${st}">${ico}</span><div><b>${escapeHtml(c.label)}:</b> ${fmtText(c.detail)}</div></div>`;
              })
              .join("")}
          </div>`
        : "";
      const whyHtml = attemptInfo.why
        ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--t-border-default);font-size:13.5px;line-height:20px;color:var(--t-text-primary);">${fmtText(attemptInfo.why)}</div>`
        : "";
      const todoHtml = attemptInfo.todo
        ? `<div style="margin-top:6px;font-size:13px;line-height:19px;color:var(--t-text-muted);">${fmtText(attemptInfo.todo)}</div>`
        : "";
      attemptHtml = `
        <div class="rm-attempt-box" style="flex-direction:column;align-items:stretch;gap:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
            <div>
              <div style="font-size:12px;color:var(--t-text-faint);margin-bottom:4px;">${label}${weightTxt}</div>
              <div class="rm-attempt-bars">${bars}</div>
              ${formulaTxt ? `<div style="font-size:11.5px;color:var(--t-text-faint);margin-top:5px;font-family:'IBM Plex Mono',monospace;">${formulaTxt}</div>` : ""}
            </div>
            <div style="font-size:24px;font-weight:700;color:${col};flex-shrink:0;">${attemptInfo.score} / ${attemptInfo.max || 5}</div>
          </div>
          ${criteriaHtml}
          ${evidenceHtml}
          ${whyHtml}
          ${todoHtml}
        </div>`;
    }

    const qList = (m.questions || [])
      .map((q, i) => `<li><span class="rm-q-num">${i + 1}</span><span>${fmtText(q)}</span></li>`)
      .join("");

    openRichModal(`
      <div class="rm-card" onclick="event.stopPropagation()">
        <div class="rm-head">
          <div>
            <span class="rm-group-pill">${escapeHtml(m.group)}</span>
            <h3 class="rm-title">${escapeHtml(metricName)}</h3>
            <p class="rm-short">${escapeHtml(m.short)}</p>
          </div>
          <button class="rm-close" data-rm-close title="Закрыть (Esc)">✕</button>
        </div>
        <div class="rm-body">
          ${attemptHtml}
          <div>
            <div class="rm-sec-label">Что измеряет метрика</div>
            <p class="rm-text">${fmtText(m.what)}</p>
          </div>
          <div>
            <div class="rm-sec-label">Шкала оценки</div>
            <div class="rm-scale-list">
              <div class="rm-scale-row rm-scale-good">${fmtText(m.scale.good)}</div>
              <div class="rm-scale-row rm-scale-mid">${fmtText(m.scale.mid)}</div>
              <div class="rm-scale-row rm-scale-bad">${fmtText(m.scale.bad)}</div>
            </div>
          </div>
          <div>
            <div class="rm-sec-label">Примеры на практике</div>
            <div class="rm-examples">
              <div class="rm-ex rm-ex-good">
                <div class="rm-ex-tag">✓ Сильный сигнал</div>
                <div>${fmtText(m.goodEx)}</div>
              </div>
              <div class="rm-ex rm-ex-bad">
                <div class="rm-ex-tag">✕ Слабый сигнал</div>
                <div>${fmtText(m.badEx)}</div>
              </div>
            </div>
          </div>
          <div>
            <div class="rm-sec-label">Вопросы по метрике (самопроверка и разбор)</div>
            <ul class="rm-questions">${qList}</ul>
          </div>
        </div>
        <div class="rm-foot">
          <button class="rm-btn-primary" data-rm-close>Понятно</button>
        </div>
      </div>
    `);
  }

  function openStepModal(stepTitle) {
    const info = CAT.stepSnippets && CAT.stepSnippets[stepTitle];
    if (!info) return;
    const badge = info.status === "warn"
      ? `<span class="rm-group-pill" style="background:var(--t-pill-negative-bg);color:var(--t-pill-negative-ink);">Отличие от эталона · ${escapeHtml(info.time)}</span>`
      : `<span class="rm-group-pill" style="background:var(--t-pill-positive-bg);color:var(--t-pill-positive-ink);">Шаг решения · ${escapeHtml(info.time)}</span>`;
    openRichModal(`
      <div class="rm-card" style="width:540px;" onclick="event.stopPropagation()">
        <div class="rm-head">
          <div>
            ${badge}
            <h3 class="rm-title">${escapeHtml(info.title)}</h3>
          </div>
          <button class="rm-close" data-rm-close>✕</button>
        </div>
        <div class="rm-body">
          <div>
            <div class="rm-sec-label">Контекст шага</div>
            <div class="ws-code-box">${escapeHtml(info.prompt)}</div>
          </div>
          <div>
            <div class="rm-sec-label">Комментарий разбора</div>
            <p class="rm-text">${escapeHtml(info.note)}</p>
          </div>
        </div>
        <div class="rm-foot">
          <button class="rm-btn-primary" data-rm-close>Закрыть</button>
        </div>
      </div>
    `);
  }

  // AI Provider Configuration Modal (NeuroAdapter · LM Studio · Offline Stub)
  function openLMStudioModal(onSaved) {
    const cfg = AI.loadConfig();
    const isLocked = Boolean(cfg.locked);
    const inputDisAttr = isLocked ? "disabled" : "";
    const provMeta = cfg.providers || {
      neuroadapter: { configured: Boolean(cfg.hasApiKey), model: "qwen4-35b-a3b-m-3" },
      lmstudio: { configured: !isLocked, model: "qwen4-35b-a3b" },
      stub: { configured: true, model: "offline-stub" }
    };
    const lmSubtitle = isLocked
      ? (provMeta.lmstudio && provMeta.lmstudio.configured ? "Туннель · настроен" : "Туннель · не задан")
      : "Локально · без CORS";
    const initialUrlVal = isLocked
      ? (cfg.provider === "stub"
          ? "Не требуется"
          : (provMeta[cfg.provider] && provMeta[cfg.provider].configured
              ? "Зафиксирован на сервере"
              : (cfg.provider === "lmstudio" ? "Не задан (LMSTUDIO_API_URL)" : "Не задан (LLM_API_TOKEN)")))
      : (cfg.baseUrl || "");

    openRichModal(`
      <div class="rm-card" style="width:580px;" onclick="event.stopPropagation()">
        <div class="rm-head">
          <div>
            <span class="rm-group-pill">Подключение ИИ · NeuroAdapter / OpenAI-compatible API</span>
            <h3 class="rm-title">Настройка модели ИИ (NeuroAdapter · LM Studio)</h3>
            <p class="rm-short">Можно переключаться между кафедральной нейросетью NeuroAdapter, LM Studio (через туннель или локально) и офлайн-заглушкой.</p>
          </div>
          <button class="rm-close" data-rm-close>✕</button>
        </div>
        <div class="rm-body">
          <div>
            <div class="rm-sec-label">Источник ответов (на бэкенде server.py)</div>
            <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;">
              <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;border:1px solid var(--t-border-default);background:var(--t-bg-raised);cursor:pointer;">
                <input type="radio" name="ai-prov" value="neuroadapter" ${cfg.provider === "neuroadapter" ? "checked" : ""} />
                <div>
                  <div style="font-size:13px;font-weight:600;">NeuroAdapter</div>
                  <div style="font-size:11.5px;color:var(--t-text-muted);">Кафедра · по умолчанию</div>
                </div>
              </label>
              <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;border:1px solid var(--t-border-default);background:var(--t-bg-raised);cursor:pointer;">
                <input type="radio" name="ai-prov" value="lmstudio" ${cfg.provider === "lmstudio" ? "checked" : ""} />
                <div>
                  <div style="font-size:13px;font-weight:600;">LM Studio</div>
                  <div style="font-size:11.5px;color:var(--t-text-muted);">${lmSubtitle}</div>
                </div>
              </label>
              <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:9px;border:1px solid var(--t-border-default);background:var(--t-bg-raised);cursor:pointer;">
                <input type="radio" name="ai-prov" value="stub" ${cfg.provider !== "lmstudio" && cfg.provider !== "neuroadapter" ? "checked" : ""} />
                <div>
                  <div style="font-size:13px;font-weight:600;">Заглушка</div>
                  <div style="font-size:11.5px;color:var(--t-text-muted);">Офлайн-режим</div>
                </div>
              </label>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <div class="rm-sec-label">API URL (на сервере)</div>
              <input id="lm-url" class="ml-search" style="border-radius:8px;height:36px;" value="${escapeHtml(initialUrlVal)}" placeholder="https://vegastage.ru/neuroadapter/api/generate" ${inputDisAttr} />
            </div>
            <div>
              <div class="rm-sec-label">ID модели</div>
              <input id="lm-model" class="ml-search" style="border-radius:8px;height:36px;" value="${escapeHtml(cfg.model)}" placeholder="qwen4-35b-a3b-m-3" ${inputDisAttr} />
            </div>
          </div>

          <div id="lm-status-box" style="padding:10px 12px;border-radius:8px;background:var(--t-bg-raised);border:1px solid var(--t-border-rule);font-size:12.5px;color:var(--t-text-muted);line-height:18px;">
            ${
              isLocked
                ? "URL и ключи хранятся на сервере (<code>LLM_API_URL</code> / <code>LMSTUDIO_API_URL</code>). Вы можете переключать активный источник и проверять его доступность."
                : "Запросы идут через бэкенд <code>server.py</code> (<code>/api/ai/chat</code>, <code>/api/ai/evaluate</code>, <code>/api/workspace/run-tests</code>) — CORS в браузере не требуется."
            }
          </div>

          <div style="display:flex;gap:8px;">
            <button type="button" class="rb-btn-outline" id="lm-test-btn">Проверить подключение</button>
          </div>
        </div>
        <div class="rm-foot" style="gap:8px;align-items:center;">
          ${window.__APP_AUTH__ && window.__APP_AUTH__.isHttp && !window.__APP_AUTH__.isAdmin()
            ? `<span style="margin-right:auto;font-size:12px;color:var(--t-text-faint);">Переключать провайдер может администратор</span>`
            : ""}
          <button type="button" class="rb-btn-outline" data-rm-close>Закрыть</button>
          ${!window.__APP_AUTH__ || !window.__APP_AUTH__.isHttp || window.__APP_AUTH__.isAdmin()
            ? `<button type="button" class="rm-btn-primary" id="lm-save-btn">Сохранить настройки</button>`
            : ""}
        </div>
      </div>
    `);

    const bd = document.getElementById("rich-modal-backdrop");
    const statusBox = bd.querySelector("#lm-status-box");
    const urlInp = bd.querySelector("#lm-url");
    const modelInp = bd.querySelector("#lm-model");
    const NEURO_DEF_URL = "https://vegastage.ru/neuroadapter/api/generate";
    const LM_DEF_URL = "http://127.0.0.1:1234/v1";

    bd.querySelectorAll('input[name="ai-prov"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        const v = radio.value;
        if (isLocked) {
          const meta = provMeta[v] || {};
          urlInp.value =
            v === "stub"
              ? "Не требуется"
              : (meta.configured
                  ? "Зафиксирован на сервере"
                  : (v === "lmstudio" ? "Не задан (LMSTUDIO_API_URL)" : "Не задан (LLM_API_TOKEN)"));
          modelInp.value = meta.model || (v === "lmstudio" ? "qwen4-35b-a3b" : v === "stub" ? "offline-stub" : "qwen4-35b-a3b-m-3");
          return;
        }
        const curUrl = urlInp.value.trim();
        const curModel = modelInp.value.trim();
        if (v === "neuroadapter") {
          if (!curUrl || curUrl === LM_DEF_URL) urlInp.value = NEURO_DEF_URL;
          if (!curModel || curModel === "qwen4-35b-a3b" || curModel === "qwen3.6-35b-a3b") modelInp.value = "qwen4-35b-a3b-m-3";
        } else if (v === "lmstudio") {
          if (!curUrl || curUrl === NEURO_DEF_URL) urlInp.value = LM_DEF_URL;
          if (!curModel || curModel === "qwen4-35b-a3b-m-3" || curModel === "qwen3.6-35b-a3b-code") modelInp.value = "qwen4-35b-a3b";
        }
      });
    });

    bd.querySelector("#lm-test-btn").addEventListener("click", async () => {
      const selectedProv = bd.querySelector('input[name="ai-prov"]:checked')?.value || cfg.provider || "neuroadapter";
      const label = selectedProv === "neuroadapter" ? "NeuroAdapter" : selectedProv === "lmstudio" ? "LM Studio" : "Заглушка";
      statusBox.textContent = `Проверяем подключение (${label})…`;
      const res = await AI.testLMStudioConnection(urlInp.value, selectedProv, modelInp.value);
      if (res.ok) {
        if (!isLocked && res.models && res.models.length) modelInp.value = res.models[0];
        const provName = (res.provider || selectedProv) === "neuroadapter"
          ? "NeuroAdapter"
          : (res.provider || selectedProv) === "stub"
            ? "Офлайн-заглушка"
            : "LM Studio";
        const extra = res.modelStatus ? ` (${escapeHtml(res.modelStatus)})` : "";
        const modelsTxt = res.models && res.models.length
          ? res.models.slice(0, 6).join(", ") + (res.models.length > 6 ? ` (+${res.models.length - 6})` : "")
          : (modelInp.value || "default");
        statusBox.innerHTML = `<span style="color:var(--t-status-positive);font-weight:600;">✓ ${provName} подключён${extra}</span> · Модели: <code>${escapeHtml(modelsTxt)}</code>`;
      } else {
        statusBox.innerHTML = `<span style="color:var(--t-status-negative);font-weight:600;">✕ ${escapeHtml(res.error || "Нет ответа от провайдера")}</span>`;
      }
    });

    const saveLmBtn = bd.querySelector("#lm-save-btn");
    if (saveLmBtn) saveLmBtn.addEventListener("click", async () => {
      const prov = bd.querySelector('input[name="ai-prov"]:checked')?.value || "neuroadapter";
      const nextCfg = isLocked
        ? { ...cfg, provider: prov }
        : {
            ...cfg,
            provider: prov,
            baseUrl: urlInp.value.trim() || (prov === "neuroadapter" ? NEURO_DEF_URL : LM_DEF_URL),
            model: modelInp.value.trim() || (prov === "neuroadapter" ? "qwen4-35b-a3b-m-3" : "qwen4-35b-a3b")
          };
      const saved = await AI.saveConfig(nextCfg);
      if (saved && saved.ok === false) {
        statusBox.innerHTML = `<span style="color:var(--t-status-negative);font-weight:600;">✕ ${escapeHtml(saved.error || "Не удалось сохранить настройки")}</span>`;
        return;
      }
      const effectiveModel = (saved && saved.config && saved.config.model) || nextCfg.model;
      closeRichModal();
      showToast(
        prov === "neuroadapter"
          ? `ИИ: NeuroAdapter (${effectiveModel})`
          : prov === "lmstudio"
            ? `ИИ: LM Studio (${effectiveModel})`
            : "ИИ: Офлайн-заглушка (демо)"
      );
      if (onSaved) onSaved();
    });
  }

  // === 3. Interactive SVG Radar Charts + Dynamic Evaluation + Export ===
  function polarToXY(cx, cy, r, idx, total) {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / total;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  }

  let activeReportScreenId = "1:4757";
  let editScoreInitialTab = "metrics";

  function getReportDecisionKey(screenId) {
    return screenId === "65:10840" ? "1:4757" : screenId;
  }

  function getViewingDbAttempt() {
    const auth = window.__APP_AUTH__;
    if (!auth || !auth.getViewingAttemptId || !auth.getViewingAttemptData) return null;
    const id = auth.getViewingAttemptId();
    const data = auth.getViewingAttemptData();
    if (id && data && data.attempt && data.attempt.id === id) return data;
    return null;
  }

  function getEffectiveReport(screenId) {
    // Prefer real DB-persisted attempt evaluation whenever a specific attempt is being viewed!
    const dbData = getViewingDbAttempt();
    if (dbData && dbData.evaluation && Array.isArray(dbData.evaluation.axes)) {
      return dbData.evaluation;
    }
    // On 2.4 Разбор попытки, prefer real backend/Qwen 4 evaluation when available!
    if (screenId === "1:2542" || screenId === "99:15900") {
      if (state.wsLastEvaluation) return state.wsLastEvaluation;
      if (state.wsDirty && AI) {
        return AI.computeAttemptEvaluation({
          code: state.wsCode,
          messages: state.wsMessages,
          log: state.wsLog,
          runs: state.wsRuns,
          tokens: state.wsTokens,
          hintIdx: state.wsHintIdx,
          sessionMode: state.wsSessionMode === "interview" ? "interview" : "training",
          hintsTaken: state.wsSessionMode === "interview" ? [] : (Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : []),
          agentMode: state.wsAgentMode,
          verifiedBeforeInsert: state.wsVerifiedBeforeInsert,
          manualReviewed: state.wsManualReviewed,
          editedCodeManually: state.wsEditedManually,
          dirty: state.wsDirty
        });
      }
    }
    const base = CAT.radarReports ? CAT.radarReports[screenId] : null;
    if (!base) return null;
    const decKey = getReportDecisionKey(screenId);
    const ov = state.reportOverrides && state.reportOverrides[decKey];
    if (ov && Array.isArray(ov.axes) && ov.axes.length) {
      return {
        ...base,
        score: ov.score,
        skillPct: ov.skillPct,
        codeWeight: typeof ov.codeWeight === "number" ? ov.codeWeight : base.codeWeight,
        verdict: ov.verdict || base.verdict,
        graderSource: ov.graderSource || base.graderSource,
        aiRecalculated: Boolean(ov.aiRecalculated),
        origScore: typeof ov.origScore === "number" ? ov.origScore : base.score,
        overrideReason: ov.reason || "",
        axes: ov.axes.map((a) => ({ ...a }))
      };
    }
    return base;
  }

  function fmtBoldText(s) {
    return fmtText(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function buildSingleRadarSvg(report) {
    const W = 400, H = 224, cx = 200, cy = 114, maxR = 66;
    const axes = report.axes;
    const N = axes.length;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "rh-svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.style.cssText = "max-width:400px;height:auto;display:block;";

    for (let ring = 1; ring <= 5; ring++) {
      const r = (maxR * ring) / 5;
      const pts = [];
      for (let i = 0; i < N; i++) {
        const [x, y] = polarToXY(cx, cy, r, i, N);
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      const poly = document.createElementNS(SVG_NS, "polygon");
      poly.setAttribute("points", pts.join(" "));
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", "var(--t-radar-grid)");
      poly.setAttribute("stroke-width", ring === 5 ? "1.2" : "1");
      svg.appendChild(poly);
    }

    for (let i = 0; i < N; i++) {
      const [x, y] = polarToXY(cx, cy, maxR, i, N);
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", cx); line.setAttribute("y1", cy);
      line.setAttribute("x2", x.toFixed(1)); line.setAttribute("y2", y.toFixed(1));
      line.setAttribute("stroke", "var(--t-radar-grid)");
      svg.appendChild(line);
    }

    const dataPts = axes.map((ax, i) => [...polarToXY(cx, cy, maxR * (ax.score / ax.max), i, N), ax]);
    const dataPoly = document.createElementNS(SVG_NS, "polygon");
    dataPoly.setAttribute("points", dataPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
    dataPoly.setAttribute("fill", "var(--t-radar-fill)");
    dataPoly.setAttribute("stroke", "var(--t-radar-stroke)");
    dataPoly.setAttribute("stroke-width", "2.2");
    dataPoly.setAttribute("stroke-linejoin", "round");
    svg.appendChild(dataPoly);

    const labelOffsets = Array.from({ length: N }, (_, i) => {
      const a = (2 * Math.PI * i) / N - Math.PI / 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      return {
        dx: Math.abs(cosA) < 0.25 ? 0 : cosA > 0 ? 11 : -11,
        dy: sinA < -0.5 ? -14 : sinA > 0.5 ? 16 : sinA > 0 ? 10 : -4,
        anchor: Math.abs(cosA) < 0.25 ? "middle" : cosA > 0 ? "start" : "end"
      };
    });

    dataPts.forEach(([x, y, ax], i) => {
      const col = scoreColorVar(ax.score, ax.max);
      const onPick = (e) => {
        e.stopPropagation();
        openMetricModal(ax.name, {
          score: ax.score,
          max: ax.max,
          weight: ax.weight,
          candidate: report.candidate,
          evidence: ax.evidence,
          why: ax.why,
          todo: ax.todo,
          criteria: ax.criteria
        });
      };

      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", x.toFixed(1)); dot.setAttribute("cy", y.toFixed(1));
      dot.setAttribute("r", "5"); dot.setAttribute("fill", col);
      dot.setAttribute("stroke", "var(--t-bg-sheet)"); dot.setAttribute("stroke-width", "1.5");
      dot.setAttribute("class", "rh-vertex-hit");
      dot.addEventListener("click", onPick);
      svg.appendChild(dot);

      const [lx0, ly0] = polarToXY(cx, cy, maxR + 6, i, N);
      const off = labelOffsets[i];
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", "rh-vertex-hit");
      g.addEventListener("click", onPick);

      const t1 = document.createElementNS(SVG_NS, "text");
      t1.setAttribute("x", (lx0 + off.dx).toFixed(1));
      t1.setAttribute("y", (ly0 + off.dy).toFixed(1));
      t1.setAttribute("text-anchor", off.anchor);
      t1.setAttribute("class", "rh-axis-lbl");
      t1.textContent = ax.name;
      g.appendChild(t1);

      const t2 = document.createElementNS(SVG_NS, "text");
      t2.setAttribute("x", (lx0 + off.dx).toFixed(1));
      t2.setAttribute("y", (ly0 + off.dy + 15).toFixed(1));
      t2.setAttribute("text-anchor", off.anchor);
      t2.setAttribute("class", "rh-axis-score");
      t2.setAttribute("fill", col);
      t2.textContent = `${ax.score} / ${ax.max}`;
      g.appendChild(t2);

      svg.appendChild(g);
    });

    return svg;
  }

  function copyReportSummary(report) {
    const taskTitle = report.taskTitle || getActiveTaskInfo().title;
    const title = report.candidate ? `Отчёт по кандидату: ${report.candidate}` : `Разбор попытки — ${taskTitle}`;
    const lines = [
      title,
      `Итог: ${report.score} / ${report.maxScore} (${report.meta})`,
      "",
      "Навыки:",
      ...report.axes.map((a) => `- ${a.name}: ${a.score}/${a.max} (вес ${a.weight}%)`),
      "",
      "Вердикт:",
      report.verdict
    ];
    const txt = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(
        () => showToast("✓ Резюме отчёта скопировано в буфер обмена"),
        () => showToast("✓ Резюме сформировано")
      );
    } else {
      showToast("✓ Резюме отчёта готово");
    }
  }

  // Sync dynamic score & active task title into the Figma header & skill rows when user updated workspace!
  function syncDynamicScoresToFigmaDom(root, report) {
    if (!report || !report.hasCustomChanges) return;
    const taskTitle = report.taskTitle || getActiveTaskInfo().title;
    // Update top-right score text, formula, breadcrumb, and header subtitle
    root.querySelectorAll(".ft").forEach((el) => {
      const txt = el.textContent.trim();
      if (txt === "78" && parseFloat(el.style.fontSize) >= 28) {
        el.textContent = String(report.score);
      } else if (txt.includes("Итог 78 =")) {
        const cw = typeof report.codeWeight === "number" ? report.codeWeight : 5;
        const sw = typeof report.skillWeightPct === "number" ? report.skillWeightPct : 100 - cw;
        const pen = typeof report.codePenalty === "number" ? report.codePenalty : 0;
        const penTxt = pen > 0 ? ` − ${pen} штраф` : "";
        el.textContent = `Итог ${report.score} = навыки ${report.skillPct} × ${sw}% + тесты ${report.testPct} × ${cw}%${penTxt}`;
      } else if (txt === "Сервис заказов: дедупликация") {
        el.textContent = taskTitle;
      } else if (txt.startsWith("Сервис заказов: дедупликация ·")) {
        el.textContent = taskTitle;
      }
    });
    // Update skill rows' numeric score label & bars; clone last row if report has 6 axes (e.g. Потребление токенов)
    let skillRows = Array.from(root.querySelectorAll('[data-nm^="Навык / "]'));
    if (skillRows.length > 0 && report.axes.length > skillRows.length) {
      const templateRow = skillRows[skillRows.length - 1];
      const listParent = templateRow.parentElement;
      const rowH = parseFloat(templateRow.style.height) || 49;
      let nextTop = (parseFloat(templateRow.style.top) || 0) + rowH;
      const extraCount = report.axes.length - skillRows.length;
      for (let ei = skillRows.length; ei < report.axes.length; ei++) {
        const ax = report.axes[ei];
        const cloned = templateRow.cloneNode(true);
        cloned.setAttribute("data-nm", `Навык / ${ax.name}`);
        cloned.style.top = nextTop + "px";
        // Update title text inside headerRow
        const hdr = cloned.firstElementChild;
        if (hdr) {
          const titleEl = Array.from(hdr.querySelectorAll(".ft")).find((t) => !/^\d\/5$/.test(t.textContent.trim()));
          if (titleEl) titleEl.textContent = ax.name;
          const oldQ = hdr.querySelector(".skill-q-injected");
          if (oldQ) oldQ.remove();
        }
        if (listParent) listParent.appendChild(cloned);
        nextTop += rowH;
      }
      if (listParent && parseFloat(listParent.style.height)) {
        listParent.style.height = (parseFloat(listParent.style.height) + extraCount * rowH) + "px";
        const cardParent = listParent.parentElement;
        if (cardParent && parseFloat(cardParent.style.height)) {
          cardParent.style.height = (parseFloat(cardParent.style.height) + extraCount * rowH) + "px";
        }
      }
      skillRows = Array.from(root.querySelectorAll('[data-nm^="Навык / "]'));
    }

    skillRows.forEach((row, idx) => {
      const ax = report.axes[idx];
      if (!ax) return;
      row.querySelectorAll(".ft").forEach((t) => {
        const txt = t.textContent.trim();
        if (/^\d\/5$/.test(txt)) {
          t.textContent = `${ax.score}/5`;
          t.style.color = ax.score <= 2 ? "var(--t-status-negative)" : "var(--t-text-primary)";
        } else if (ax.why && txt.startsWith("Почему такая оценка.")) {
          t.textContent = "Почему такая оценка. " + ax.why;
        } else if (ax.todo && txt.startsWith("Что сделать.")) {
          t.textContent = "Что сделать. " + ax.todo;
        } else if (idx === 1 && ax.score >= 4 && txt.startsWith("Почему такая оценка.")) {
          t.textContent = "Почему такая оценка. Вы проверили код тестами и ревью до финальной сдачи.";
        } else if (idx === 1 && ax.score >= 4 && txt.startsWith("Что сделать.")) {
          t.textContent = "Что сделать. Отличная привычка — продолжайте проверять граничные случаи до интеграции.";
        }
      });
      if (idx === 1 && ax.score >= 4) {
        // Hide red warning triangle icon if score improved to 4-5/5
        row.querySelectorAll(".fv").forEach((svg) => {
          const paths = svg.querySelectorAll("path");
          if (paths.length && (paths[0].getAttribute("fill") || "").includes("negative")) {
            svg.style.display = "none";
          }
        });
      }
      const barColor = ax.score <= 2 ? "var(--t-status-negative)" : "var(--t-data-accent)";
      const segs = Array.from(row.querySelectorAll(".fn")).filter(
        (d) => parseFloat(d.style.height) === 6 && parseFloat(d.style.width) >= 40
      );
      segs.forEach((seg, sIdx) => {
        seg.style.backgroundColor = sIdx < ax.score ? barColor : "var(--t-bg-active)";
      });
    });
  }

  function injectSingleRadarHero(root, screenId) {
    const report = getEffectiveReport(screenId);
    if (!report) return;

    syncDynamicScoresToFigmaDom(root, report);

    const content = root.querySelector('[data-nm="Содержимое"]');
    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!content || !cols) return;

    const scoreCol = scoreColorVar(report.score, 100);
    const decisionBadge =
      report.candidate && state.candidateDecisions[screenId]
        ? `<span class="rh-chip is-positive">✓ ${escapeHtml(state.candidateDecisions[screenId])}</span>`
        : "";

    const card = document.createElement("div");
    card.className = "radar-hero-card";
    card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;min-height:272px;align-items:stretch;";

    const tokObj = report.tokens || state.wsTokens || { input: 2610, output: 1230 };
    const tokTotal = (tokObj.total || (tokObj.input + tokObj.output)).toLocaleString("ru-RU");
    const tokIn = (tokObj.input || 0).toLocaleString("ru-RU");
    const tokOut = (tokObj.output || 0).toLocaleString("ru-RU");

    const isTrainingHero = screenId === "1:2542" || screenId === "99:15900";
    const verdictStr = String(report.verdict || "");
    const rawMetaParts = String(report.meta || "")
      .split("·")
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanedMetaParts = rawMetaParts.filter((part) => {
      if (/^Токены:/i.test(part)) return false;
      if (/^Лучше(?:\s|,|$)/i.test(part)) return false;
      if (/^(Тесты|Запусков тестов):/i.test(part)) return false;
      if (/^Deterministic Fallback$/i.test(part)) return false;
      if (isTrainingHero && /^По уже проделанной работе\s*\(/i.test(verdictStr) && /^(Запросов|Решения):/i.test(part)) {
        return false;
      }
      return true;
    });
    const metaChipsHtml = cleanedMetaParts
      .map((part) => `<span class="rh-chip">${escapeHtml(part)}</span>`)
      .join("");
    const tokenChipHtml = `
      <button type="button" class="rh-chip is-btn" id="btn-hero-tokens" title="Справочный расход токенов · нажмите, чтобы открыть описание метрики">
        <span>Токены: ${tokTotal}</span>
        <span class="rh-chip-muted">(вх. ${tokIn} / вых. ${tokOut})</span>
      </button>`;

    card.innerHTML = `
      <div class="rh-left">
        <div class="rh-chips">
          ${metaChipsHtml}
          ${tokenChipHtml}
          ${decisionBadge}
        </div>
        <div class="rh-score-row" style="align-items:baseline;gap:8px;">
          <span class="rh-score-num" style="color:${scoreCol};">${report.score}</span>
          <span class="rh-score-den">/ ${report.maxScore} баллов</span>
        </div>
        <p class="rh-verdict">${escapeHtml(report.verdict)}</p>
      </div>
      <div class="rh-radar-wrap" style="display:flex;align-items:center;justify-content:center;"></div>
    `;

    // Enrich report.axes with personalized why/todo from static Figma skillProps ONLY when not a live session
    const screenObj = window.__PROTO_DATA__ && window.__PROTO_DATA__.screens && window.__PROTO_DATA__.screens[screenId];
    if (!report.hasCustomChanges && screenObj) {
      const trs = Array.isArray(screenObj.skillProps) ? screenObj.skillProps.slice() : [];
      if (!trs.length && screenObj.root) findSkillPropsInTree(screenObj.root, trs);
      report.axes.forEach((ax, i) => {
        if (trs[i]) {
          ax.why = ax.why || trs[i].why;
          ax.todo = ax.todo || trs[i].todo;
        }
      });
    }

    card.querySelector(".rh-radar-wrap").appendChild(buildSingleRadarSvg(report));
    card.querySelector("#btn-hero-tokens").addEventListener("click", (e) => {
      e.stopPropagation();
      openMetricModal("Потребление токенов");
    });

    content.insertBefore(card, cols);
  }

  // Full AI Chat Transcript attached at the bottom of 2.4 & 4.3 reports!
  function injectReportTranscriptCard(root, screenId) {
    const content = root.querySelector('[data-nm="Содержимое"]');
    if (!content) return;

    const isTraining = screenId === "1:2542" || screenId === "99:15900";
    const dbData = getViewingDbAttempt();
    let entries = [];
    if (dbData) {
      const dbFile = (dbData.taskMeta && dbData.taskMeta.file) || "solution.py";
      entries = (Array.isArray(dbData.messages) ? dbData.messages : []).map((m) => ({
        time: m.time || "—",
        role: m.role,
        mode: m.mode,
        text: m.text,
        code: m.code,
        prevCode: m.prevCode,
        tool: m.toolSummary || (m.code ? `edit_file · ${dbFile}` : null),
        badge: m.gated ? { kind: "warn", text: "Gate: запрос решения" } : m.badge
      }));
    } else if (isTraining) {
      // Combine actual live workspace chat messages & key tool/test events!
      const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
      entries = state.wsMessages.map((m) => ({
        time: m.time || "—",
        role: m.role,
        mode: m.mode,
        text: m.text,
        code: m.code,
        prevCode: m.prevCode,
        tool: m.toolSummary || (m.inserted ? `edit_file · ${activeFileName}` : null),
        badge: m.badge
      }));
    } else {
      const key = screenId === "65:10840" ? "1:4757" : screenId;
      entries = (CAT.candidateTranscripts && CAT.candidateTranscripts[key]) || CAT.candidateTranscripts["1:4757"];
    }

    const card = document.createElement("div");
    card.className = "report-transcript-card";
    card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";

    let filter = "all";
    let cardOpen = typeof window !== "undefined" ? window.innerWidth > 900 : true;
    const toggleChevSvg =
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function renderTranscript() {
      card.classList.toggle("is-collapsed", !cardOpen);
      const filtered = entries.filter((e) => {
        if (filter === "prompts") return e.role === "user";
        if (filter === "tools") return Boolean(e.code || e.tool || e.role === "tool");
        if (filter === "notes") return Boolean(e.badge);
        return true;
      });

      const dbQa = dbData && dbData.blob && Array.isArray(dbData.blob.comprehensionAnswers)
        ? dbData.blob.comprehensionAnswers
        : [];
      const answersBlock = dbQa.length
        ? `<div style="padding:12px 14px;border-radius:10px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);">
            <div class="rm-sec-label">Ответы на контрольные вопросы после сдачи (3.6)</div>
            ${dbQa.map((a, i) => `<div style="font-size:13.5px;margin-top:6px;"><b>${escapeHtml(a.question || `Вопрос ${i + 1}`)}:</b><div style="color:var(--t-text-muted);margin-top:2px;">${escapeHtml(a.answer || "—")}</div></div>`).join("")}
          </div>`
        : (!isTraining && state.interviewAnswers.length
          ? `<div style="padding:12px 14px;border-radius:10px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);">
              <div class="rm-sec-label">Ответы кандидата на контрольные вопросы после сдачи (3.6)</div>
              ${state.interviewAnswers.map((a, i) => `<div style="font-size:13.5px;margin-top:4px;"><b>Вопрос ${i + 1}:</b> ${escapeHtml(a)}</div>`).join("")}
            </div>`
          : "");

      const commentsBlock =
        !isTraining && (state.candidateComments[screenId] || []).length
          ? `<div style="padding:12px 14px;border-radius:10px;background:var(--t-bg-raised);border:1px solid var(--t-border-default);">
              <div class="rm-sec-label">Сохранённые комментарии нанимателя</div>
              ${state.candidateComments[screenId].map((c) => `<div style="font-size:13.5px;margin-top:4px;">• ${escapeHtml(c)}</div>`).join("")}
            </div>`
          : "";

      const listHtml = filtered.length
        ? filtered
            .map((e) => {
              const roleLabel =
                e.role === "user"
                  ? isTraining ? "Вы (промпт)" : "Кандидат (промпт)"
                  : e.role === "tool"
                  ? "Инструмент / Тесты"
                  : "ИИ-помощник";
              const modeChip = e.mode ? `<span class="rt-badge info">${escapeHtml(e.mode)}</span>` : "";
              const toolChip = e.tool ? `<span class="rt-badge info rt-tool-chip">${escapeHtml(e.tool)}</span>` : "";
              const noteChip = e.badge ? `<span class="rt-badge ${e.badge.kind}">${escapeHtml(e.badge.text)}</span>` : "";
              let codeHtml = "";
              if (e.code) {
                if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
                  codeHtml = `<div class="rt-code-wrap">${window.__CODE_VIEW__.renderDiffHtml(e.prevCode, e.code, { defaultMode: e.prevCode ? "diff" : "code" })}</div>`;
                } else {
                  codeHtml = `<div class="ws-code-box rt-code-wrap">${escapeHtml(e.code)}</div>`;
                }
              }
              return `
                <div class="rt-item ${e.role === "user" ? "rt-user" : ""}">
                  <div class="rt-time">${escapeHtml(e.time)}</div>
                  <div class="rt-body">
                    <div class="rt-role-line">
                      <span class="rt-role">${roleLabel}</span>
                      ${modeChip}${toolChip}${noteChip}
                    </div>
                    <div class="rt-msg-text">${fmtChatText(e.text)}</div>
                    ${codeHtml}
                  </div>
                </div>`;
            })
            .join("")
        : `<div style="padding:16px;text-align:center;color:var(--t-text-muted);font-size:13.5px;">Нет событий для выбранного фильтра</div>`;

      card.innerHTML = `
        <div class="rt-head" role="button" tabindex="0" aria-expanded="${cardOpen ? "true" : "false"}">
          <div class="rt-head-title-wrap">
            <div class="rt-head-title">Полный чат с ИИ-помощником (${entries.length})</div>
            <div class="rt-head-sub">Вся история запросов, правок кода, агентских шагов и прогонов тестов</div>
          </div>
          <button type="button" class="cb-toggle-btn rt-toggle-btn" aria-expanded="${cardOpen ? "true" : "false"}">
            <span>${cardOpen ? "Свернуть" : "Развернуть"}</span>
            <span class="cb-toggle-chev">${toggleChevSvg}</span>
          </button>
        </div>
        ${cardOpen ? `
          <div class="rt-filters">
            <button type="button" class="rt-fbtn ${filter === "all" ? "active" : ""}" data-rtf="all">Все (${entries.length})</button>
            <button type="button" class="rt-fbtn ${filter === "prompts" ? "active" : ""}" data-rtf="prompts">Промпты</button>
            <button type="button" class="rt-fbtn ${filter === "tools" ? "active" : ""}" data-rtf="tools">Код и тесты</button>
            <button type="button" class="rt-fbtn ${filter === "notes" ? "active" : ""}" data-rtf="notes">Отметки оценки</button>
          </div>
          ${answersBlock}
          ${commentsBlock}
          <div class="rt-list">${listHtml}</div>
        ` : ""}
      `;

      const toggleCard = (ev) => {
        if (ev) ev.stopPropagation();
        cardOpen = !cardOpen;
        renderTranscript();
      };
      const headEl = card.querySelector(".rt-head");
      const toggleBtn = card.querySelector(".rt-toggle-btn");
      if (toggleBtn) toggleBtn.addEventListener("click", toggleCard);
      if (headEl) {
        headEl.addEventListener("click", (ev) => {
          if (ev.target.closest(".rt-toggle-btn")) return;
          toggleCard(ev);
        });
        headEl.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            toggleCard(ev);
          }
        });
      }

      card.querySelectorAll("[data-rtf]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          filter = b.dataset.rtf;
          renderTranscript();
        });
      });
      if (cardOpen && window.__CODE_VIEW__ && window.__CODE_VIEW__.bindCodeViewToggles) {
        window.__CODE_VIEW__.bindCodeViewToggles(card);
      }
    }

    content.appendChild(card);
    renderTranscript();
  }

  // Annotated diff on 2.4 Код решения
  function injectAnnotatedCodeDiff(root) {
    const content = root.querySelector('[data-nm="Содержимое"]');
    if (!content) return;

    const dbData = getViewingDbAttempt();
    const report = getEffectiveReport("1:2542");
    const taskInfo = getActiveTaskInfo();
    const taskTitle = (dbData && dbData.taskMeta && dbData.taskMeta.title) || (report && report.taskTitle) || taskInfo.title;
    const activeFileName = (dbData && dbData.taskMeta && dbData.taskMeta.file) || (state.wsTaskMeta && state.wsTaskMeta.file) || taskInfo.file;
    const hasLiveSession = Boolean((dbData && dbData.blob) || state.wsDirty || state.wsLastEvaluation || state.wsMessages.length);

    // Sync header subtitle, score & breadcrumb to active task
    root.querySelectorAll(".ft").forEach((el) => {
      const txt = el.textContent.trim();
      if (txt === "Сервис заказов: дедупликация") {
        el.textContent = taskTitle;
      } else if (txt.startsWith("Сервис заказов: дедупликация ·")) {
        el.textContent = taskTitle;
      } else if (report && report.hasCustomChanges && txt === "78" && parseFloat(el.style.fontSize) >= 28) {
        el.textContent = String(report.score);
      }
    });

    if (hasLiveSession && window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
      content.classList.add("report-flow-content");
      const cols = root.querySelector('[data-nm="Колонки"]');
      const starterCode = (dbData && dbData.blob && dbData.blob.starterCode)
        || (state.wsTaskMeta && state.wsTaskMeta.files && state.wsTaskMeta.files[0] && state.wsTaskMeta.files[0].code)
        || "";
      const finalCode = (dbData && dbData.blob && (dbData.blob.finalCode || dbData.blob.currentCode))
        || state.wsCode
        || "";
      const liveCard = document.createElement("div");
      liveCard.className = "diff-anno-card";
      liveCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
      liveCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">Итоговый код решения · <code>${escapeHtml(activeFileName)}</code></div>
          <span style="font-size:12.5px;color:var(--t-text-muted);">Сравнение с исходным шаблоном задачи (+ добавлено / − удалено)</span>
        </div>
        ${window.__CODE_VIEW__.renderDiffHtml(starterCode, finalCode, { title: activeFileName, defaultMode: starterCode ? "diff" : "code" })}
      `;
      if (cols) {
        cols.replaceWith(liveCard);
      } else {
        content.appendChild(liveCard);
      }
      window.__CODE_VIEW__.bindCodeViewToggles(liveCard);
      return;
    }

    if (!CAT.codeDiffAnnotations) return;
    let maxBottom = 0;
    Array.from(content.children).forEach((ch) => {
      const b = (parseFloat(ch.style.top) || 0) + (parseFloat(ch.style.height) || 0);
      if (b > maxBottom) maxBottom = b;
    });

    const card = document.createElement("div");
    card.className = "diff-anno-card";
    card.style.top = (maxBottom + 20) + "px";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="font-size:15px;font-weight:600;color:var(--t-text-primary);">Связь строк кода с промптами (интерактивный diff)</div>
        <span style="font-size:12.5px;color:var(--t-text-muted);">Нажмите на любую изменённую строку</span>
      </div>
      ${CAT.codeDiffAnnotations
        .map(
          (a, i) => `
          <div class="diff-anno-row" data-diff-idx="${i}">
            <span>L${a.line}  ${escapeHtml(a.code)}</span>
            <span style="font-family:'IBM Plex Sans',sans-serif;font-size:12px;opacity:0.85;">${escapeHtml(a.time)} · ${escapeHtml(a.prompt)} →</span>
          </div>`
        )
        .join("")}
    `;
    card.querySelectorAll("[data-diff-idx]").forEach((row) => {
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        const a = CAT.codeDiffAnnotations[+row.dataset.diffIdx];
        openRichModal(`
          <div class="rm-card" style="width:520px;" onclick="event.stopPropagation()">
            <div class="rm-head">
              <div>
                <span class="rm-group-pill">Строка L${a.line} · ${escapeHtml(a.time)}</span>
                <h3 class="rm-title">Происхождение изменения</h3>
              </div>
              <button class="rm-close" data-rm-close>✕</button>
            </div>
            <div class="rm-body">
              <div class="ws-code-box">${escapeHtml(a.code)}</div>
              <div>
                <div class="rm-sec-label">Связанный промпт</div>
                <p class="rm-text">${escapeHtml(a.prompt)}</p>
              </div>
              <div>
                <div class="rm-sec-label">Разбор</div>
                <p class="rm-text">${escapeHtml(a.note)}</p>
              </div>
            </div>
            <div class="rm-foot"><button class="rm-btn-primary" data-rm-close>Понятно</button></div>
          </div>
        `);
      });
    });
    content.appendChild(card);
    content.style.height = (maxBottom + 230) + "px";
  }

  const CANDIDATE_CODE_SOLUTIONS = {
    "1:4757": {
      file: "orders/dedupe.py",
      subtitle: "Сравнение с исходным шаблоном задачи (+ добавлено / − удалено)",
      starter:
        'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n' +
        '    seen = set()\n' +
        '    result = []\n' +
        '    for o in orders:\n' +
        '        key = (o["user_id"], o["sku"], o["created_at"])\n' +
        '        if key not in seen:\n' +
        '            seen.add(key)\n' +
        '            result.append(o)\n' +
        '    return result\n',
      final:
        'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n' +
        '    seen = set()\n' +
        '    result = []\n' +
        '    for o in orders:\n' +
        '        ts_minute = str(o.get("created_at") or "")[:16]\n' +
        '        key = (o["user_id"], o["sku"], ts_minute)\n' +
        '        if key not in seen:\n' +
        '            seen.add(key)\n' +
        '            result.append(o)\n' +
        '    return result\n',
      showAnnotations: true
    },
    "25:3577": {
      file: "analytics/export_csv.py",
      subtitle: "Сданное решение кандидата · UTF-8 BOM, экранирование и None-safe суммы",
      starter:
        'import io\n\n' +
        'def export_orders_csv(rows: list[dict]) -> str:\n' +
        '    lines = ["id,title,amount"]\n' +
        '    for r in rows:\n' +
        '        lines.append(f"{r[\'id\']},{r[\'title\']},{r[\'amount\']:.2f}")\n' +
        '    return "\\n".join(lines)\n',
      final:
        'import csv\nimport io\n\n' +
        'def export_orders_csv(rows: list[dict]) -> str:\n' +
        '    buf = io.StringIO()\n' +
        '    writer = csv.writer(buf, quoting=csv.QUOTE_MINIMAL)\n' +
        '    writer.writerow(["id", "title", "amount"])\n' +
        '    for r in rows:\n' +
        '        amt = "" if r.get("amount") is None else f"{float(r[\'amount\']):.2f}"\n' +
        '        writer.writerow([r.get("id", ""), r.get("title", ""), amt])\n' +
        '    return "\\ufeff" + buf.getvalue()\n',
      showAnnotations: false
    },
    "25:3851": {
      file: "qa/registration_cases.md",
      subtitle: "Сданная матрица тест-кейсов кандидата · email trim(), даты и XSS",
      starter:
        '# Тест-кейсы формы регистрации\n' +
        '- TC-01: Валидная регистрация (email + пароль 8+ символов)\n' +
        '- TC-02: Несовпадение пароля и подтверждения\n',
      final:
        '# Тест-кейсы формы регистрации\n' +
        '- TC-01: Валидная регистрация (email + пароль 8+ символов)\n' +
        '- TC-02: Несовпадение пароля и подтверждения\n' +
        '- TC-03: Пробелы по краям email ("  user@mail.ru  ") -> trim() и успех\n' +
        '- TC-04: Високосный год в дате рождения (2000-02-29 валиден, 2001-02-29 -> ошибка)\n' +
        '- TC-05: XSS-строка в поле имени (<script>alert(1)</script>) -> экранирование\n' +
        '- TC-06: Отсутствие согласия с офертой -> блокировка отправки\n',
      showAnnotations: false
    }
  };

  function buildReport24CodePanel(screenId) {
    const panel = document.createElement("div");
    panel.className = "r24-code-panel";
    panel.dataset.r24Panel = "code";
    const is43 = screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851";

    const dbData = getViewingDbAttempt();
    if (dbData && dbData.blob) {
      const fname = (dbData.taskMeta && dbData.taskMeta.file) || "solution.py";
      const starter = dbData.blob.starterCode || "";
      const finalCode = dbData.blob.finalCode || dbData.blob.currentCode || starter;
      if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
        const liveCard = document.createElement("div");
        liveCard.className = "diff-anno-card";
        liveCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
        liveCard.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">${is43 ? "Код решения кандидата" : "Итоговый код решения"} · <code>${escapeHtml(fname)}</code></div>
            <span style="font-size:12.5px;color:var(--t-text-muted);">Сравнение с исходным шаблоном (+ добавлено / − удалено)</span>
          </div>
          ${window.__CODE_VIEW__.renderDiffHtml(starter, finalCode, { title: fname, defaultMode: starter ? "diff" : "code" })}
        `;
        panel.appendChild(liveCard);
        window.__CODE_VIEW__.bindCodeViewToggles(liveCard);
      }
      return panel;
    }

    if (is43) {
      const decKey = getReportDecisionKey(screenId);
      const sol = CANDIDATE_CODE_SOLUTIONS[decKey] || CANDIDATE_CODE_SOLUTIONS["1:4757"];
      if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
        const liveCard = document.createElement("div");
        liveCard.className = "diff-anno-card";
        liveCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
        liveCard.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">Код решения кандидата · <code>${escapeHtml(sol.file)}</code></div>
            <span style="font-size:12.5px;color:var(--t-text-muted);">${escapeHtml(sol.subtitle)}</span>
          </div>
          ${window.__CODE_VIEW__.renderDiffHtml(sol.starter, sol.final, { title: sol.file, defaultMode: "diff" })}
        `;
        panel.appendChild(liveCard);
        window.__CODE_VIEW__.bindCodeViewToggles(liveCard);
      }
      if (sol.showAnnotations && CAT.codeDiffAnnotations) {
        const card = document.createElement("div");
        card.className = "diff-anno-card";
        card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div style="font-size:15px;font-weight:600;color:var(--t-text-primary);">Связь строк кода с промптами (интерактивный diff)</div>
            <span style="font-size:12.5px;color:var(--t-text-muted);">Нажмите на любую изменённую строку</span>
          </div>
          ${CAT.codeDiffAnnotations
            .map(
              (a, i) => `
              <div class="diff-anno-row" data-diff-idx="${i}">
                <span>L${a.line}  ${escapeHtml(a.code)}</span>
                <span style="font-family:'IBM Plex Sans',sans-serif;font-size:12px;opacity:0.85;">${escapeHtml(a.time)} · ${escapeHtml(a.prompt)} →</span>
              </div>`
            )
            .join("")}
        `;
        card.querySelectorAll("[data-diff-idx]").forEach((row) => {
          row.addEventListener("click", (e) => {
            e.stopPropagation();
            const a = CAT.codeDiffAnnotations[+row.dataset.diffIdx];
            openRichModal(`
              <div class="rm-card" style="width:520px;" onclick="event.stopPropagation()">
                <div class="rm-head">
                  <div>
                    <span class="rm-group-pill">Строка L${a.line} · ${escapeHtml(a.time)}</span>
                    <h3 class="rm-title">Происхождение изменения</h3>
                  </div>
                  <button class="rm-close" data-rm-close aria-label="Закрыть">✕</button>
                </div>
                <div class="rm-body">
                  <div class="ws-code-box">${escapeHtml(a.code)}</div>
                  <div>
                    <div class="rm-sec-label">Связанный промпт</div>
                    <p class="rm-text">${escapeHtml(a.prompt)}</p>
                  </div>
                  <div>
                    <div class="rm-sec-label">Разбор</div>
                    <p class="rm-text">${escapeHtml(a.note)}</p>
                  </div>
                </div>
                <div class="rm-foot"><button class="rm-btn-primary" data-rm-close>Понятно</button></div>
              </div>
            `);
          });
        });
        panel.appendChild(card);
      }
      return panel;
    }

    const taskInfo = getActiveTaskInfo();
    const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || taskInfo.file;
    const starterCode =
      (state.wsTaskMeta && state.wsTaskMeta.files && state.wsTaskMeta.files[0] && state.wsTaskMeta.files[0].code) ||
      CANDIDATE_CODE_SOLUTIONS["1:4757"].starter;
    const hasLiveSession = Boolean(state.wsDirty || state.wsLastEvaluation || state.wsMessages.length);

    if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
      const codeToShow = hasLiveSession ? (state.wsCode || "") : CANDIDATE_CODE_SOLUTIONS["1:4757"].final;
      const liveCard = document.createElement("div");
      liveCard.className = "diff-anno-card";
      liveCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
      liveCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">Итоговый код решения · <code>${escapeHtml(activeFileName)}</code></div>
          <span style="font-size:12.5px;color:var(--t-text-muted);">Сравнение с исходным шаблоном (+ добавлено / − удалено)</span>
        </div>
        ${window.__CODE_VIEW__.renderDiffHtml(starterCode, codeToShow, { title: activeFileName, defaultMode: starterCode ? "diff" : "code" })}
      `;
      panel.appendChild(liveCard);
      window.__CODE_VIEW__.bindCodeViewToggles(liveCard);
    }

    if (CAT.codeDiffAnnotations && (!hasLiveSession || !window.__CODE_VIEW__)) {
      const card = document.createElement("div");
      card.className = "diff-anno-card";
      card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;box-sizing:border-box;";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-size:15px;font-weight:600;color:var(--t-text-primary);">Связь строк кода с промптами (интерактивный diff)</div>
          <span style="font-size:12.5px;color:var(--t-text-muted);">Нажмите на любую изменённую строку</span>
        </div>
        ${CAT.codeDiffAnnotations
          .map(
            (a, i) => `
            <div class="diff-anno-row" data-diff-idx="${i}">
              <span>L${a.line}  ${escapeHtml(a.code)}</span>
              <span style="font-family:'IBM Plex Sans',sans-serif;font-size:12px;opacity:0.85;">${escapeHtml(a.time)} · ${escapeHtml(a.prompt)} →</span>
            </div>`
          )
          .join("")}
      `;
      card.querySelectorAll("[data-diff-idx]").forEach((row) => {
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          const a = CAT.codeDiffAnnotations[+row.dataset.diffIdx];
          openRichModal(`
            <div class="rm-card" style="width:520px;" onclick="event.stopPropagation()">
              <div class="rm-head">
                <div>
                  <span class="rm-group-pill">Строка L${a.line} · ${escapeHtml(a.time)}</span>
                  <h3 class="rm-title">Происхождение изменения</h3>
                </div>
                <button class="rm-close" data-rm-close aria-label="Закрыть">✕</button>
              </div>
              <div class="rm-body">
                <div class="ws-code-box">${escapeHtml(a.code)}</div>
                <div>
                  <div class="rm-sec-label">Связанный промпт</div>
                  <p class="rm-text">${escapeHtml(a.prompt)}</p>
                </div>
                <div>
                  <div class="rm-sec-label">Разбор</div>
                  <p class="rm-text">${escapeHtml(a.note)}</p>
                </div>
              </div>
              <div class="rm-foot"><button class="rm-btn-primary" data-rm-close>Понятно</button></div>
            </div>
          `);
        });
      });
      panel.appendChild(card);
    }

    return panel;
  }

  function bindReport24InlineTabs(root, screenId) {
    const supported =
      screenId === "1:2542" || screenId === "99:15900" ||
      screenId === "1:4757" || screenId === "65:10840" ||
      screenId === "25:3577" || screenId === "25:3851";
    if (!supported) return;
    const content = root.querySelector('[data-nm="Содержимое"]');
    const tabBar = content ? (content.querySelector('[data-nm="Вкладки"]') || content.querySelector(".ns-utabs")) : null;
    if (!content || !tabBar || tabBar.dataset.r24TabsBound === "1") return;

    const origReview = tabBar.querySelector('[data-nm="Вкладка / Разбор"]');
    const origCode = tabBar.querySelector('[data-nm="Вкладка / Код решения"]');
    if (!origReview || !origCode) return;

    tabBar.dataset.r24TabsBound = "1";
    tabBar.setAttribute("role", "tablist");

    const tabReview = origReview.cloneNode(true);
    const tabCode = origCode.cloneNode(true);
    origReview.replaceWith(tabReview);
    origCode.replaceWith(tabCode);

    const setupTab = (el, selected) => {
      el.classList.add("is-clickable");
      el.classList.toggle("active", selected);
      el.setAttribute("role", "tab");
      el.tabIndex = 0;
      el.setAttribute("aria-selected", selected ? "true" : "false");
    };

    let codePanel = null;
    let activeMode = "review";

    const getReviewNodes = () => {
      const nodes = [];
      let seenTabBar = false;
      Array.from(content.children).forEach((ch) => {
        if (ch === tabBar) {
          seenTabBar = true;
          return;
        }
        if (seenTabBar && ch !== codePanel) {
          nodes.push(ch);
        }
      });
      return nodes;
    };

    const switchTab = (mode) => {
      if (mode === activeMode && (mode === "review" || codePanel)) return;
      activeMode = mode;
      const isCode = mode === "code";
      setupTab(tabReview, !isCode);
      setupTab(tabCode, isCode);

      if (isCode) {
        if (codePanel) codePanel.remove();
        codePanel = buildReport24CodePanel(screenId);
        tabBar.insertAdjacentElement("afterend", codePanel);
        getReviewNodes().forEach((el) => el.classList.add("r24-hidden"));
        codePanel.classList.remove("r24-hidden");
      } else {
        getReviewNodes().forEach((el) => el.classList.remove("r24-hidden"));
        if (codePanel) codePanel.classList.add("r24-hidden");
      }
    };

    const bindKey = (el, mode) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        switchTab(mode);
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          switchTab(mode);
        }
      });
    };

    setupTab(tabReview, true);
    setupTab(tabCode, false);
    bindKey(tabReview, "review");
    bindKey(tabCode, "code");
  }

  function openCandidatePickerModal(onUpdated) {
    const db = CAT.candidateDatabase || [];
    let filterGroup = "all";
    let searchQuery = "";
    const selected = new Set(state.comparisonIds || ["25:3577", "25:3851", "1:4757"]);

    function renderPicker() {
      const backdrop = document.getElementById("rich-modal-backdrop");
      if (!backdrop) return;
      const q = searchQuery.trim().toLowerCase();
      const filtered = db.filter((c) => {
        const matchGroup = filterGroup === "all" || c.statusGroup === filterGroup;
        const matchQ =
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.task.toLowerCase().includes(q);
        return matchGroup && matchQ;
      });

      const counts = {
        all: db.length,
        pending_decision: db.filter((c) => c.statusGroup === "pending_decision").length,
        decided: db.filter((c) => c.statusGroup === "decided").length,
        pending_eval: db.filter((c) => c.statusGroup === "pending_eval").length
      };

      const rowsHtml = filtered.length
        ? filtered
            .map((c) => {
              const checked = selected.has(c.id);
              const pillCls =
                c.statusGroup === "decided" ? "ok" : c.statusGroup === "pending_decision" ? "warn" : "info";
              const scoreTxt = c.score !== null ? `${c.score} / 100` : "Нет оценки";
              return `
                <label class="cmp-picker-row">
                  <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                    <input type="checkbox" class="ml-chk cmp-pick-chk" data-cid="${escapeHtml(c.id)}" ${checked ? "checked" : ""} />
                    <span class="cmp-dot" style="background:${c.color};"></span>
                    <div style="min-width:0;">
                      <div style="font-size:14px;font-weight:600;color:var(--t-text-primary);">${escapeHtml(c.name)} <span style="font-weight:400;color:var(--t-text-muted);font-size:12.5px;">· ${escapeHtml(c.code)} · ${escapeHtml(c.role)}</span></div>
                      <div style="font-size:12.5px;color:var(--t-text-muted);margin-top:2px;">${escapeHtml(c.task)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                    <span class="rt-badge ${pillCls}">${escapeHtml(c.statusLabel)}</span>
                    <span style="font-family:'IBM Plex Mono',monospace;font-size:13.5px;font-weight:700;min-width:74px;text-align:right;color:var(--t-text-primary);">${escapeHtml(scoreTxt)}</span>
                  </div>
                </label>`;
            })
            .join("")
        : `<div style="padding:28px;text-align:center;color:var(--t-text-muted);font-size:13.5px;">Кандидаты по фильтру не найдены</div>`;

      backdrop.innerHTML = `
        <div class="ml-modal" style="height:min(640px,calc(100vh - 36px));" onclick="event.stopPropagation()">
          <div class="ml-top">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <div style="font-size:20px;font-weight:600;">Добавить кандидата в сравнение</div>
                <div style="font-size:13.5px;color:var(--t-text-muted);margin-top:2px;">База кандидатов: ждут решения, решение принято и ещё оцениваются. Выбрано: ${selected.size}</div>
              </div>
              <button class="rm-close" id="cmp-pick-close">✕</button>
            </div>
            <input id="cmp-pick-search" class="ml-search" type="text" value="${escapeHtml(searchQuery)}" placeholder="Найти по имени, коду (К-102), роли или задаче…" />
            <div class="cmp-picker-filters">
              <button class="rt-fbtn ${filterGroup === "all" ? "active" : ""}" data-cf="all">Все (${counts.all})</button>
              <button class="rt-fbtn ${filterGroup === "pending_decision" ? "active" : ""}" data-cf="pending_decision">Ждут решения (${counts.pending_decision})</button>
              <button class="rt-fbtn ${filterGroup === "decided" ? "active" : ""}" data-cf="decided">Решение принято (${counts.decided})</button>
              <button class="rt-fbtn ${filterGroup === "pending_eval" ? "active" : ""}" data-cf="pending_eval">Ждут оценки (${counts.pending_eval})</button>
            </div>
          </div>
          <div class="ml-list" style="padding:10px 20px;">${rowsHtml}</div>
          <div class="ml-foot">
            <div style="font-size:13px;color:var(--t-text-muted);">Отметьте кандидатов для отображения на радаре и в таблице сравнения.</div>
            <div style="display:flex;gap:8px;">
              <button class="rb-btn-outline" id="cmp-pick-cancel">Отмена</button>
              <button class="rm-btn-primary" id="cmp-pick-apply">Применить (${selected.size})</button>
            </div>
          </div>
        </div>`;
      backdrop.classList.add("open");

      const sInp = backdrop.querySelector("#cmp-pick-search");
      if (sInp) {
        sInp.focus();
        sInp.setSelectionRange(sInp.value.length, sInp.value.length);
        sInp.addEventListener("input", () => { searchQuery = sInp.value; renderPicker(); });
      }
      backdrop.querySelectorAll("[data-cf]").forEach((btn) => {
        btn.addEventListener("click", () => { filterGroup = btn.dataset.cf; renderPicker(); });
      });
      backdrop.querySelectorAll(".cmp-pick-chk").forEach((chk) => {
        chk.addEventListener("change", () => {
          const id = chk.dataset.cid;
          if (chk.checked) {
            selected.add(id);
          } else {
            if (selected.size <= 1) {
              chk.checked = true;
              showToast("Для сравнения должен остаться минимум 1 кандидат");
              return;
            }
            selected.delete(id);
          }
          renderPicker();
        });
      });
      backdrop.querySelector("#cmp-pick-close").addEventListener("click", closeRichModal);
      backdrop.querySelector("#cmp-pick-cancel").addEventListener("click", closeRichModal);
      backdrop.querySelector("#cmp-pick-apply").addEventListener("click", () => {
        state.comparisonIds = db.filter((c) => selected.has(c.id)).map((c) => c.id);
        persistState();
        closeRichModal();
        showToast(`✓ В сравнении: ${state.comparisonIds.length} канд.`);
        if (onUpdated) onUpdated();
      });
    }

    renderPicker();
  }

  function injectComparisonRadarHero(root) {
    const content = root.querySelector('[data-nm="Содержимое"]');
    const cmpBox = root.querySelector('[data-nm="Сравнение"]');
    const headerBox = root.querySelector('[data-nm="Заголовок"]');
    if (!content || !cmpBox) return;

    content.classList.add("report-flow-content");
    Array.from(content.children).forEach((ch) => {
      ch.style.position = "relative";
      ch.style.left = "auto";
      ch.style.top = "auto";
      ch.style.width = "100%";
      ch.style.maxWidth = "1126px";
    });

    const db = CAT.candidateDatabase || CAT.comparisonCandidates || [];
    const axes = CAT.comparisonAxes;

    function getSelectedCandidates() {
      const ids = Array.isArray(state.comparisonIds) && state.comparisonIds.length
        ? state.comparisonIds
        : ["25:3577", "25:3851", "1:4757"];
      return ids
        .map((id) => db.find((c) => c.id === id))
        .filter(Boolean)
        .map((c) => {
          const dec = c.reportId && state.candidateDecisions[c.reportId];
          return dec ? { ...c, statusGroup: "decided", statusLabel: dec } : c;
        });
    }

    const card = document.createElement("div");
    card.className = "radar-hero-card is-comparison";
    card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;min-height:304px;";

    const tableCard = document.createElement("div");
    tableCard.className = "cmp-table-card";

    content.insertBefore(card, cmpBox);
    cmpBox.replaceWith(tableCard);

    function renderComparisonAll() {
      const cands = getSelectedCandidates();
      const visibleMap = {};
      cands.forEach((c) => { visibleMap[c.id] = true; });

      // Update Header (single Add button lives in the comparison radar card below)
      if (headerBox) {
        headerBox.style.height = "auto";
        headerBox.innerHTML = `
          <div>
            <div style="font-size:24px;line-height:32px;font-weight:600;color:var(--t-text-primary);">Сравнение кандидатов</div>
            <div style="font-size:14px;line-height:22px;color:var(--t-text-muted);margin-top:4px;">Выбрано ${cands.length} из ${db.length} кандидатов базы (включая тех, кто ждёт оценки или решения).</div>
          </div>
        `;
      }

      card.innerHTML = "";
      const left = document.createElement("div");
      left.className = "rh-left";
      left.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">Сравнение профилей навыков</div>
          <button class="cmp-open-link" id="cmp-legend-add">+ Добавить из базы</button>
        </div>
        <div style="font-size:13px;color:var(--t-text-muted);line-height:19px;">Кликните по кандидату, чтобы включить или скрыть его контур на диаграмме. Нажмите на название оси для описания и вопросов по метрике.</div>
        <div class="cmp-legend"></div>
      `;
      left.querySelector("#cmp-legend-add").addEventListener("click", (e) => {
        e.stopPropagation();
        openCandidatePickerModal(renderComparisonAll);
      });
      const legend = left.querySelector(".cmp-legend");
      const radarWrap = document.createElement("div");
      radarWrap.className = "rh-radar-wrap";
      radarWrap.style.height = "264px";

      function redrawComparisonSvg() {
        radarWrap.innerHTML = "";
        const isDark = document.getElementById("stage").classList.contains("theme-dark");
        const W = 476, H = 260, cx = 238, cy = 136, maxR = 88, N = axes.length;
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "rh-svg");
        svg.setAttribute("width", String(W));
        svg.setAttribute("height", String(H));
        svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

        for (let ring = 1; ring <= 5; ring++) {
          const r = (maxR * ring) / 5;
          const pts = [];
          for (let i = 0; i < N; i++) {
            const [x, y] = polarToXY(cx, cy, r, i, N);
            pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
          }
          const poly = document.createElementNS(SVG_NS, "polygon");
          poly.setAttribute("points", pts.join(" "));
          poly.setAttribute("fill", "none");
          poly.setAttribute("stroke", "var(--t-radar-grid)");
          svg.appendChild(poly);
        }
        for (let i = 0; i < N; i++) {
          const [x, y] = polarToXY(cx, cy, maxR, i, N);
          const line = document.createElementNS(SVG_NS, "line");
          line.setAttribute("x1", cx); line.setAttribute("y1", cy);
          line.setAttribute("x2", x.toFixed(1)); line.setAttribute("y2", y.toFixed(1));
          line.setAttribute("stroke", "var(--t-radar-grid)");
          svg.appendChild(line);
        }

        cands.forEach((c) => {
          if (!visibleMap[c.id] || !Array.isArray(c.scores)) return;
          const col = isDark ? c.darkColor : c.color;
          const pts = c.scores.map((sc, i) => polarToXY(cx, cy, maxR * (sc / 5), i, N));
          const poly = document.createElementNS(SVG_NS, "polygon");
          poly.setAttribute("points", pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
          poly.setAttribute("fill", col);
          poly.setAttribute("fill-opacity", "0.14");
          poly.setAttribute("stroke", col);
          poly.setAttribute("stroke-width", "2.2");
          svg.appendChild(poly);
          pts.forEach(([x, y]) => {
            const dot = document.createElementNS(SVG_NS, "circle");
            dot.setAttribute("cx", x.toFixed(1)); dot.setAttribute("cy", y.toFixed(1));
            dot.setAttribute("r", "4"); dot.setAttribute("fill", col);
            svg.appendChild(dot);
          });
        });

        const offsets = [
          { dx: 0, dy: -12, anchor: "middle" },
          { dx: 12, dy: 4, anchor: "start" },
          { dx: 12, dy: 14, anchor: "start" },
          { dx: -12, dy: 14, anchor: "end" },
          { dx: -12, dy: 4, anchor: "end" }
        ];
        axes.forEach((axName, i) => {
          const [lx, ly] = polarToXY(cx, cy, maxR + 8, i, N);
          const t = document.createElementNS(SVG_NS, "text");
          t.setAttribute("x", (lx + offsets[i].dx).toFixed(1));
          t.setAttribute("y", (ly + offsets[i].dy).toFixed(1));
          t.setAttribute("text-anchor", offsets[i].anchor);
          t.setAttribute("class", "rh-axis-lbl");
          t.textContent = axName;
          t.addEventListener("click", (e) => {
            e.stopPropagation();
            openMetricModal(axName);
          });
          svg.appendChild(t);
        });

        radarWrap.appendChild(svg);
      }

      cands.forEach((c) => {
        const hasScores = Array.isArray(c.scores);
        const row = document.createElement("div");
        row.className = "cmp-cand-row";
        row.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span class="cmp-dot" style="background:${c.color};"></span>
            <div style="min-width:0;">
              <div style="font-size:13.5px;font-weight:600;color:var(--t-text-primary);">${escapeHtml(c.name)}</div>
              <div style="font-size:12px;color:var(--t-text-muted);">${escapeHtml(c.role)} · ${hasScores ? escapeHtml(c.percentile) : escapeHtml(c.statusLabel)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span style="font-size:15px;font-weight:700;color:var(--t-text-primary);">${c.score !== null ? c.score : "—"}</span>
            ${cands.length > 1 ? `<button class="rb-del-btn" data-rm="${c.id}" title="Убрать из сравнения" style="width:24px;height:24px;font-size:13px;">✕</button>` : ""}
          </div>
        `;
        const rmBtn = row.querySelector("[data-rm]");
        if (rmBtn) {
          rmBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            state.comparisonIds = cands.filter((x) => x.id !== rmBtn.dataset.rm).map((x) => x.id);
            persistState();
            renderComparisonAll();
          });
        }
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          if (!hasScores) {
            showToast("У кандидата пока нет завершённой оценки для радара");
            return;
          }
          visibleMap[c.id] = !visibleMap[c.id];
          row.classList.toggle("off", !visibleMap[c.id]);
          redrawComparisonSvg();
        });
        legend.appendChild(row);
      });

      card.appendChild(left);
      card.appendChild(radarWrap);
      redrawComparisonSvg();

      // Dynamic Comparison Table synchronized 1:1 with selected candidates
      const maxPerAxis = axes.map((_, ai) => Math.max(...cands.map((c) => (c.scores ? c.scores[ai] : 0))));
      const headerCols = cands
        .map(
          (c) => `
          <th>
            <div class="cmp-th-inner">
              <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">${escapeHtml(c.name)}</div>
              <div style="font-size:12.5px;color:var(--t-text-muted);margin-top:3px;">${escapeHtml(c.code)} · ${escapeHtml(c.role)}</div>
              <div class="cmp-th-task">${escapeHtml(c.task)}</div>
              <div class="cmp-th-actions">
                ${c.reportId ? `<button class="rb-btn-outline cmp-open-btn" data-tbl-open="${c.reportId}">Открыть отчёт</button>` : `<span style="font-size:12px;color:var(--t-text-faint);">Отчёт после сдачи</span>`}
              </div>
            </div>
          </th>`
        )
        .join("");

      const scoreRow = `
        <tr>
          <td>Итог</td>
          ${cands
            .map(
              (c) => `
              <td>
                <div style="font-size:28px;font-weight:700;color:var(--t-text-primary);line-height:34px;">${c.score !== null ? c.score : "—"}</div>
                <div style="font-size:12.5px;color:var(--t-text-muted);margin-top:4px;">${c.score !== null ? `${escapeHtml(c.percentile)} · медиана ${c.median}` : escapeHtml(c.statusLabel)}</div>
              </td>`
            )
            .join("")}
        </tr>`;

      const skillRowsHtml = axes
        .map((axName, ai) => {
          const cells = cands
            .map((c) => {
              if (!c.scores) return `<td style="color:var(--t-text-faint);">Ожидает оценки</td>`;
              const sc = c.scores[ai];
              const isBest = sc === maxPerAxis[ai] && maxPerAxis[ai] > 0 && cands.filter((x) => x.scores && x.scores[ai] === sc).length === 1;
              const segs = [1, 2, 3, 4, 5]
                .map((k) => `<span class="cmp-bar-seg" style="${k <= sc ? `background:${sc <= 2 ? "var(--t-status-negative)" : "var(--t-data-accent)"}` : ""}"></span>`)
                .join("");
              return `<td><div style="display:flex;align-items:center;"><span class="cmp-bar-mini">${segs}</span><span style="font-weight:600;color:var(--t-text-primary);">${sc}/5${isBest ? " · лучший" : ""}</span></div></td>`;
            })
            .join("");
          return `<tr><td>${escapeHtml(axName)}</td>${cells}</tr>`;
        })
        .join("");

      const extraRows = [
        ["Тесты", (c) => escapeHtml(c.tests)],
        ["Время решения", (c) => escapeHtml(c.time)],
        ["Токены", (c) => escapeHtml(c.tokens)],
        ["Главное", (c) => escapeHtml(c.summary)],
        [
          "Решение",
          (c) => {
            const cls = c.statusGroup === "decided" ? "ok" : c.statusGroup === "pending_decision" ? "warn" : "info";
            return `<span class="rt-badge ${cls}">${escapeHtml(c.statusLabel)}</span>`;
          }
        ]
      ]
        .map(([lbl, fn]) => `<tr><td>${lbl}</td>${cands.map((c) => `<td>${fn(c)}</td>`).join("")}</tr>`)
        .join("");

      tableCard.innerHTML = `<table class="cmp-table"><thead><tr><th>Кандидат</th>${headerCols}</tr></thead><tbody>${scoreRow}${skillRowsHtml}${extraRows}</tbody></table>`;
      tableCard.querySelectorAll("[data-tbl-open]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (appApi) appApi.navigateTo(btn.dataset.tblOpen);
        });
      });
    }

    renderComparisonAll();
  }

  function extractSkillReasonsFromDom(root) {
    // Extract exact "Почему такая оценка" & "Что сделать / Спросите на интервью" from each skill row in DOM/screens.js
    const reasons = [];
    const dataScreens = window.__PROTO_DATA__ && window.__PROTO_DATA__.screens;
    const skillRows = Array.from(root.querySelectorAll('[data-nm^="Навык / "]'));
    skillRows.forEach((row) => {
      let why = "";
      let todo = "";
      row.querySelectorAll(".ft").forEach((t) => {
        const s = t.textContent.trim();
        if (s.startsWith("Почему")) why = s;
        else if (s.startsWith("Что сделать") || s.startsWith("Спросите")) todo = s;
      });
      reasons.push({ why, todo });
    });
    return reasons;
  }

  function findSkillPropsInTree(node, out) {
    if (!node || node.t !== "b") return;
    if (node.tg === "skill" && node.sk) {
      out.push({ why: node.sk.why || "", todo: node.sk.todo || "" });
    }
    if (node.c) node.c.forEach((ch) => findSkillPropsInTree(ch, out));
  }

  function measureTextWidth(text, font) {
    try {
      const c = measureTextWidth._c || (measureTextWidth._c = document.createElement("canvas"));
      const ctx = c.getContext("2d");
      ctx.font = font || "400 15px 'IBM Plex Sans', sans-serif";
      return ctx.measureText(text).width;
    } catch (_) {
      return text.length * 8.2;
    }
  }

  function upgradeReportQuestionIcons(root, screenId) {
    const report = getEffectiveReport(screenId);
    if (!report) return;

    // Gather exact personalized why/todo for every skill (even collapsed ones!)
    const screenObj = window.__PROTO_DATA__ && window.__PROTO_DATA__.screens && window.__PROTO_DATA__.screens[screenId];
    const treeReasons = Array.isArray(screenObj && screenObj.skillProps) ? screenObj.skillProps.slice() : [];
    if (!treeReasons.length && screenObj && screenObj.root) findSkillPropsInTree(screenObj.root, treeReasons);
    const domReasons = extractSkillReasonsFromDom(root);

    const getReason = (idx) => {
      const dr = domReasons[idx] || {};
      const tr = treeReasons[idx] || {};
      return { why: dr.why || tr.why || "", todo: dr.todo || tr.todo || "" };
    };

    // Hide any scattered Figma absolute '?' icons on 2.4 so we render ONE clean uniform row layout!
    root.querySelectorAll('[data-nm="Как считается"]').forEach((el) => {
      el.style.display = "none";
    });

    convertReportToFlowLayout(root, screenId, report, getReason);

    const contentEl = root.querySelector('[data-nm="Содержимое"]');
    const colsEl = root.querySelector('[data-nm="Колонки"]');
    const pathCard = root.querySelector('[data-nm="Путь решения"]');
    const isTraining = screenId === "1:2542" || screenId === "99:15900";
    const is43 = screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851";

    if (pathCard && contentEl && colsEl && !is43) {
      const oldCol = pathCard.parentElement;
      contentEl.insertBefore(pathCard, colsEl.nextSibling);
      if (oldCol && oldCol.parentElement === colsEl && oldCol.children.length === 0) {
        oldCol.remove();
      }
    }

    if (pathCard && isTraining && (report.hasCustomChanges || state.wsMessages.length > 0 || state.wsLog.length > 0)) {
      renderLiveSolutionPath(pathCard, report);
    } else if (pathCard) {
      pathCard.querySelectorAll(".ft").forEach((txtEl) => {
        const t = txtEl.textContent.trim();
        if (CAT.stepSnippets && CAT.stepSnippets[t]) {
          const rowBox = txtEl.parentElement;
          if (rowBox && !rowBox.dataset.stepBound) {
            rowBox.dataset.stepBound = "1";
            rowBox.classList.add("is-clickable");
            rowBox.title = "Нажмите, чтобы посмотреть контекст этого шага";
            rowBox.addEventListener("click", (e) => {
              e.stopPropagation();
              openStepModal(t);
            });
          }
        }
      });
      if (!pathCard.querySelector("details.path-live-details")) {
        const children = Array.from(pathCard.children);
        let subText = "Хронология шагов сессии";
        const bodyWrap = document.createElement("div");
        bodyWrap.className = "path-static-body";
        children.forEach((ch, idx) => {
          const texts = Array.from(ch.querySelectorAll(".ft"))
            .map((t) => t.textContent.trim())
            .filter(Boolean);
          const isOrigHeader =
            idx === 0 &&
            (ch.textContent.trim() === "Путь решения" ||
              (texts.length >= 1 && texts[0] === "Путь решения" && texts.length <= 2));
          if (isOrigHeader) {
            if (texts[1]) subText = texts[1];
            ch.style.display = "none";
          } else {
            ch.style.position = "relative";
            ch.style.left = "auto";
            ch.style.top = "auto";
            ch.style.width = "100%";
            ch.style.maxWidth = "100%";
            if (ch.classList.contains("ft")) {
              ch.style.height = "auto";
            }
            ch.querySelectorAll(".fn, .ft").forEach((sub) => {
              const w = parseFloat(sub.style.width) || 0;
              const l = parseFloat(sub.style.left) || 0;
              if (w >= 200) {
                sub.style.width = l > 0 ? `calc(100% - ${Math.round(l)}px)` : "100%";
                sub.style.maxWidth = l > 0 ? `calc(100% - ${Math.round(l)}px)` : "100%";
              }
            });
          }
          bodyWrap.appendChild(ch);
        });
        const details = document.createElement("details");
        details.className = "path-live-details";
        details.innerHTML = `
          <summary class="path-live-summary">
            <span class="path-live-sum-left">
              <span class="path-live-title">Путь решения</span>
              <span class="path-live-sub">${escapeHtml(subText)}</span>
            </span>
            <span class="cb-toggle-btn path-toggle-btn">
              <span class="path-live-toggle-label">Развернуть</span>
              <svg class="cb-toggle-chev path-live-chev-svg" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </span>
          </summary>
        `;
        details.appendChild(bodyWrap);
        const pill = details.querySelector(".path-live-toggle-label");
        details.addEventListener("toggle", () => {
          if (pill) pill.textContent = details.open ? "Свернуть" : "Развернуть";
        });
        pathCard.classList.add("path-live-card");
        pathCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;height:auto;padding:18px 22px;";
        pathCard.appendChild(details);
      }
    }
  }

  function renderLiveSolutionPath(pathCard, report) {
    const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
    const timelineEvents = [];
    const parseMins = (t) => {
      const m = String(t || "").match(/^(\d{1,2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    let seq = 0;

    // 1. Collect chat/gate/edit steps from messages (skipping non-billable AI system glitches)
    let promptNum = 0;
    (state.wsMessages || []).forEach((m) => {
      const mTs = typeof m.ts === "number" ? m.ts : (m.createdAt ? Date.parse(m.createdAt) : NaN);
      const validTs = Number.isFinite(mTs) ? mTs : null;
      const mMins = parseMins(m.time);
      if (m.role === "user") {
        promptNum += 1;
        const preview = String(m.text || "").replace(/\s+/g, " ").trim();
        timelineEvents.push({
          time: m.time || "—",
          ts: validTs,
          mins: mMins,
          seq: seq++,
          status: "ok",
          title: `Запрос к ИИ #${promptNum}`,
          kind: "prompt",
          detail: preview,
          note: m.mode ? `Режим: ${m.mode}` : "Запрос к ИИ-помощнику."
        });
      } else if (m.role === "ai") {
        if (m.failed || m.billable === false) return;
        if (m.gated || (m.pendingDecisions && m.pendingDecisions.length)) {
          timelineEvents.push({
            time: m.time || "—",
            ts: validTs,
            mins: mMins,
            seq: seq++,
            status: "warn",
            title: "Гейт ИИ: уточнение обязательных решений",
            kind: "gate",
            detail: String(m.text || "").slice(0, 260),
            note: "Модель запросила выбор подходов до генерации кода."
          });
        }
        if (m.code || (m.agentTools && m.agentTools.some((t) => t.tool === "edit_file"))) {
          const applied = Boolean(m.inserted || (m.agentTools && m.agentTools.some((t) => t.tool === "edit_file" && t.status === "applied")));
          timelineEvents.push({
            time: m.time || "—",
            ts: validTs,
            mins: mMins,
            seq: seq++,
            status: applied ? "ok" : "warn",
            title: applied ? `Правка ${activeFileName} применена` : `Правка ${activeFileName} предложена (не применена)`,
            kind: "edit",
            detail: m.toolSummary || `Изменения в ${activeFileName}`,
            note: applied ? "Код перенесён в рабочий файл." : "Предложение осталось неприменённым в чате."
          });
        }
      }
    });

    // 2. Collect test run events from wsLog
    (state.wsLog || []).forEach((ev) => {
      if (ev.tag && ev.tag.includes("Тесты")) {
        const passed = String(ev.text || "").includes("PASSED");
        const evTs = typeof ev.ts === "number" && Number.isFinite(ev.ts) ? ev.ts : null;
        timelineEvents.push({
          time: ev.time || "—",
          ts: evTs,
          mins: parseMins(ev.time),
          seq: seq++,
          status: passed ? "ok" : "warn",
          title: ev.text || "Запуск тестов",
          kind: "tests",
          detail: ev.text || "",
          note: passed ? "Все видимые проверки прошли." : "Часть проверок упала — требовалась доработка."
        });
      }
    });

    // 2b. Sort interactive steps strictly in chronological order (ts -> HH:MM -> stable seq)
    timelineEvents.sort((a, b) => {
      if (a.ts != null && b.ts != null && a.ts !== b.ts) return a.ts - b.ts;
      if (a.mins != null && b.mins != null && a.mins !== b.mins) {
        // Handle midnight wrap (e.g. 23:58 -> 00:02)
        const diff = a.mins - b.mins;
        if (Math.abs(diff) > 720) return diff > 0 ? -1 : 1;
        return diff;
      }
      return a.seq - b.seq;
    });

    const steps = timelineEvents.slice();
    const lastEvTime = steps.length ? steps[steps.length - 1].time : nowHHMM();

    // 3. Comprehension Q&A + Final evaluation (strictly after interactive steps)
    const compAns = (report && report.comprehensionAnswers) || state.wsComprehensionAnswers || [];
    if (compAns.length) {
      const compEval = (report && report.comprehensionEval) || [];
      const answeredCnt = compAns.filter((a) => String(a.answer || "").trim().length > 0).length;
      const avgQa = compEval.length
        ? (compEval.reduce((s, x) => s + (x.score || 0), 0) / compEval.length).toFixed(1)
        : null;
      steps.push({
        time: (report && report.submittedTime) || lastEvTime || nowHHMM(),
        status: answeredCnt === compAns.length ? "ok" : "warn",
        title: `Ответы на вопросы по коду (${answeredCnt}/${compAns.length})${avgQa ? ` · ср. ${avgQa}/5` : ""}`,
        kind: "qa",
        detail: compAns.map((a, i) => `${i + 1}. ${a.question}\nОтвет: ${a.answer || "—"}`).join("\n\n"),
        note: "Контрольные вопросы после сдачи учитываются в метрике «Понимание решения»."
      });
    }

    if (report && report.testsTotal !== undefined) {
      const allOk = report.testsPassed === report.testsTotal;
      steps.push({
        time: (report && report.submittedTime) || nowHHMM(),
        status: allOk ? "ok" : "warn",
        title: `Финальная проверка: тесты ${report.testsPassed}/${report.testsTotal} · итог ${report.score}/100`,
        kind: "final",
        detail: report.verdict || "",
        note: report.meta || ""
      });
    }

    if (!steps.length) {
      steps.push({
        time: "—",
        status: "ok",
        title: "Сессия без шагов в чате",
        kind: "info",
        detail: "Промпты к ИИ не отправлялись.",
        note: ""
      });
    }

    const warnCount = steps.filter((s) => s.status === "warn").length;
    const subTxt = `${ruPlural(steps.length, "шаг", "шага", "шагов")} · ${warnCount ? ruPlural(warnCount, "замечание", "замечания", "замечаний") : "без замечаний"}`;

    pathCard.classList.add("path-live-card");
    pathCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;height:auto;padding:18px 22px;display:flex;flex-direction:column;gap:0;";
    pathCard.innerHTML = `
      <details class="path-live-details">
        <summary class="path-live-summary">
          <span class="path-live-sum-left">
            <span class="path-live-title">Путь решения</span>
            <span class="path-live-sub">${escapeHtml(subTxt)}</span>
          </span>
          <span class="cb-toggle-btn path-toggle-btn">
            <span class="path-live-toggle-label">Развернуть</span>
            <svg class="cb-toggle-chev path-live-chev-svg" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </span>
        </summary>
        <div class="path-live-list">
          ${steps
            .map(
              (st, idx) => `
              <button type="button" class="path-live-row ${st.status === "warn" ? "is-warn" : ""}" data-live-step="${idx}">
                <span class="path-live-time">${escapeHtml(st.time)}</span>
                <span class="path-live-ico ${st.status === "warn" ? "warn" : "ok"}">${st.status === "warn" ? "!" : "✓"}</span>
                <span class="path-live-text">${escapeHtml(st.title)}</span>
              </button>`
            )
            .join("")}
        </div>
      </details>
    `;
    const pathDetails = pathCard.querySelector(".path-live-details");
    const pathPill = pathCard.querySelector(".path-live-toggle-label");
    if (pathDetails && pathPill) {
      pathDetails.addEventListener("toggle", () => {
        pathPill.textContent = pathDetails.open ? "Свернуть" : "Развернуть";
      });
    }

    pathCard.querySelectorAll("[data-live-step]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const st = steps[+btn.dataset.liveStep];
        if (!st) return;
        openRichModal(`
          <div class="rm-card" style="width:540px;" onclick="event.stopPropagation()">
            <div class="rm-head">
              <div>
                <span class="rm-group-pill" style="${st.status === "warn" ? "background:var(--t-pill-warning-bg);color:var(--t-pill-warning-ink);" : "background:var(--t-pill-positive-bg);color:var(--t-pill-positive-ink);"}">${escapeHtml(st.time)} · шаг сессии</span>
                <h3 class="rm-title">${escapeHtml(st.title)}</h3>
              </div>
              <button class="rm-close" data-rm-close>✕</button>
            </div>
            <div class="rm-body">
              <div>
                <div class="rm-sec-label">Детали шага</div>
                <div class="ws-code-box">${escapeHtml(st.detail || st.title)}</div>
              </div>
              ${st.note ? `<div><div class="rm-sec-label">Комментарий</div><p class="rm-text">${escapeHtml(st.note)}</p></div>` : ""}
            </div>
            <div class="rm-foot"><button class="rm-btn-primary" data-rm-close>Закрыть</button></div>
          </div>
        `);
      });
    });
  }

  function convertReportToFlowLayout(root, screenId, report, getReason) {
    const content = root.querySelector('[data-nm="Содержимое"]');
    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!content || !cols) return;

    const is43 = screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851";

    content.classList.add("report-flow-content");
    Array.from(content.children).forEach((ch) => {
      ch.style.position = "relative";
      ch.style.left = "auto";
      ch.style.top = "auto";
      ch.style.width = "100%";
      ch.style.maxWidth = "1126px";
    });

    // Deduplicate "Что сдал кандидат / Диалог и код" and header score on 4.3
    if (is43) {
      const dupDiag = root.querySelector('[data-nm="Диалог и код"]');
      if (dupDiag && dupDiag.parentElement) {
        dupDiag.parentElement.remove();
      }

      const header = content.querySelector('[data-nm="Заголовок"]');
      if (header && header.dataset.r43HeaderClean !== "1") {
        header.dataset.r43HeaderClean = "1";
        const pctNode = Array.from(header.querySelectorAll(".ft")).find((el) =>
          el.textContent.trim().startsWith("Лучше, чем")
        );
        const pctText = pctNode ? pctNode.textContent.trim() : "";

        const directKids = Array.from(header.children);
        const rightBox = directKids.find(
          (ch) =>
            (pctNode && ch.contains(pctNode)) ||
            Array.from(ch.querySelectorAll(".ft")).some((t) => t.textContent.trim() === "/ 100")
        );
        const leftBox = directKids.find((ch) => ch !== rightBox);

        if (rightBox) rightBox.style.display = "none";

        header.style.cssText += ";display:flex;flex-direction:column;gap:6px;height:auto;min-height:0;width:100%;max-width:1126px;";
        if (leftBox) {
          leftBox.style.cssText += ";position:relative;left:auto;top:auto;width:100%;max-width:780px;height:auto;display:flex;flex-direction:column;gap:6px;";
          Array.from(leftBox.querySelectorAll(".ft")).forEach((t, idx) => {
            t.style.position = "relative";
            t.style.left = "auto";
            t.style.top = "auto";
            t.style.width = "100%";
            t.style.height = "auto";
            if (idx > 0 && t.textContent.includes(". ")) {
              t.textContent = t.textContent.split(/\.\s+/)[0].trim();
            }
          });
        }

        if (pctText) {
          const cleanPct = pctText.replace(/\s*·\s*медиана.*$/i, "").replace(/\s*→\s*$/, "").trim();
          const pctBtn = document.createElement("button");
          pctBtn.type = "button";
          pctBtn.className = "r43-pct-link";
          pctBtn.textContent = `${cleanPct} →`;
          pctBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (appApi) appApi.openOverlay("114:12673");
          });
          header.appendChild(pctBtn);
        }
      }
    }

    if (screenId === "1:2542" || screenId === "99:15900") {
      const header = content.querySelector('[data-nm="Заголовок"]');
      if (header && header.dataset.r24HeaderClean !== "1") {
        header.dataset.r24HeaderClean = "1";
        const retryBtn = header.querySelector('[data-nm="Кнопка / Решить заново"]');
        const pctNode = Array.from(header.querySelectorAll(".ft")).find((el) =>
          el.textContent.trim().startsWith("Лучше, чем")
        );
        const directKids = Array.from(header.children);
        const rightBox = directKids.find(
          (ch) =>
            ch !== retryBtn &&
            ((pctNode && ch.contains(pctNode)) ||
              Array.from(ch.querySelectorAll(".ft")).some((t) => t.textContent.trim() === "/ 100"))
        );
        const leftBox = directKids.find((ch) => ch !== retryBtn && ch !== rightBox);

        header.style.cssText +=
          ";display:flex;flex-direction:row;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px 24px;height:auto;min-height:0;width:100%;max-width:1126px;";

        if (leftBox) {
          leftBox.style.cssText +=
            ";position:relative;left:auto;top:auto;width:auto;flex:1 1 360px;min-width:0;height:auto;display:flex;flex-direction:column;gap:6px;";
          Array.from(leftBox.querySelectorAll(".ft")).forEach((t) => {
            t.style.position = "relative";
            t.style.left = "auto";
            t.style.top = "auto";
            t.style.width = "auto";
            t.style.maxWidth = "100%";
            t.style.height = "auto";
            if (t.textContent.includes("· тренировка")) {
              t.textContent = t.textContent.split("· тренировка")[0].trim();
            }
          });
        }

        if (pctNode && leftBox) {
          pctNode.style.position = "relative";
          pctNode.style.left = "auto";
          pctNode.style.top = "auto";
          pctNode.style.width = "fit-content";
          pctNode.style.maxWidth = "100%";
          pctNode.style.height = "auto";
          pctNode.style.marginTop = "2px";
          pctNode.style.textAlign = "left";
          pctNode.style.fontVariantNumeric = "tabular-nums";
          leftBox.appendChild(pctNode);
        }

        if (rightBox) rightBox.style.display = "none";

        if (retryBtn) {
          retryBtn.style.position = "relative";
          retryBtn.style.left = "auto";
          retryBtn.style.top = "auto";
          retryBtn.style.flexShrink = "0";
          retryBtn.style.marginTop = "2px";
          header.appendChild(retryBtn);
        }
      }
    }

    cols.classList.add("report-flow-cols", is43 ? "is-43" : "is-24");

    Array.from(cols.children).forEach((colEl) => {
      colEl.classList.add("report-flow-col");
      colEl.style.position = "relative";
      colEl.style.left = "auto";
      colEl.style.top = "auto";
      colEl.style.width = "100%";
      Array.from(colEl.children).forEach((card) => {
        card.style.position = "relative";
        card.style.left = "auto";
        card.style.top = "auto";
        card.style.width = "100%";
      });
    });

    const skillsCard = root.querySelector('[data-nm="Навыки"]');
    const listEl = skillsCard ? skillsCard.querySelector('[data-nm="Список"]') : null;
    if (!skillsCard || !listEl) return;

    skillsCard.style.cssText += ";position:relative;left:auto;top:auto;width:100%;height:auto;padding:24px;display:flex;flex-direction:column;gap:12px;";
    Array.from(skillsCard.children).forEach((ch) => {
      ch.style.position = "relative";
      ch.style.left = "auto";
      ch.style.top = "auto";
      ch.style.width = "100%";
    });
    const actEl = skillsCard.querySelector('[data-nm="Действия"]');
    if (actEl) {
      actEl.style.display = "none";
    }

    listEl.style.height = "auto";
    listEl.style.display = "flex";
    listEl.style.flexDirection = "column";

    const chevronSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    const skillRows = Array.from(listEl.querySelectorAll('[data-nm^="Навык / "]'));
    skillRows.forEach((row, idx) => {
      const ax = report.axes[idx];
      if (!ax) return;
      row.dataset.flowSkill = "1";
      row.style.position = "relative";
      row.style.left = "auto";
      row.style.top = "auto";
      row.style.width = "100%";
      row.style.height = "auto";

      const r = report.hasCustomChanges ? { why: "", todo: "" } : getReason(idx);
      const whyText = String(ax.why || r.why || "").replace(/^Почему такая оценка\.\s*/i, "");
      const todoText = String(ax.todo || r.todo || "").replace(/^(Что сделать\.|Спросите на интервью:)\s*/i, "");
      const baseAxis = !report.hasCustomChanges
        ? ((CAT.radarReports && CAT.radarReports[screenId] && CAT.radarReports[screenId].axes || []).find((a) => a.name === ax.name))
        : null;
      const critArr = Array.isArray(ax.criteria) && ax.criteria.length
        ? ax.criteria
        : (baseAxis && Array.isArray(baseAxis.criteria) ? baseAxis.criteria : []);

      const maxVal = ax.max || 5;
      const segCls = ax.score <= 2 ? "bad" : ax.score === 3 ? "mid" : "good";
      const segsHtml = Array.from({ length: maxVal }, (_, sIdx) =>
        `<span class="sk-bar-seg ${sIdx < ax.score ? segCls : ""}"></span>`
      ).join("");

      const headerRow = row.firstElementChild;
      if (headerRow) {
        headerRow.style.cssText = "position:relative;left:auto;top:auto;width:100%;height:auto;";
        headerRow.innerHTML = `
          <div class="sk-row-head">
            <div class="sk-row-title-wrap">
              <span class="sk-row-title">${escapeHtml(ax.name)}</span>
              ${ax.score <= 2 ? `<span class="sk-row-warn" title="Зона риска">!</span>` : ""}
            </div>
            <div class="sk-bar-5" aria-label="${ax.score} из ${maxVal}">${segsHtml}</div>
            <div class="sk-row-right">
              <span class="sk-row-score ${ax.score <= 2 ? "bad" : ""}">${ax.score}/${maxVal}</span>
              <button class="q-badge-btn skill-q-injected" title="Как считается «${escapeHtml(ax.name)}», почему поставлена оценка ${ax.score}/${maxVal} и вопросы">?</button>
              <span class="sk-row-chev">${chevronSvg}</span>
            </div>
          </div>
        `;
        const qBtn = headerRow.querySelector(".skill-q-injected");
        if (qBtn) {
          qBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openMetricModal(ax.name, {
              score: ax.score,
              max: maxVal,
              weight: ax.weight,
              candidate: report.candidate,
              evidence: ax.evidence,
              why: ax.why || r.why,
              todo: ax.todo || r.todo,
              criteria: critArr
            });
          });
        }
      }

      // Remove old static Figma details block & inject rich per-criterion details
      Array.from(row.children).slice(1).forEach((c) => c.remove());

      let doneCount = 0;
      let partialCount = 0;
      let missedCount = 0;
      critArr.forEach((c) => {
        if (c.status === "done") doneCount++;
        else if (c.status === "partial") partialCount++;
        else missedCount++;
      });

      const chipsParts = [];
      if (doneCount) chipsParts.push(`<span class="sk-chip-done">✓ ${doneCount}</span>`);
      if (partialCount) chipsParts.push(`<span class="sk-chip-partial">◐ ${partialCount}</span>`);
      if (missedCount) chipsParts.push(`<span class="sk-chip-missed">${ruPlural(missedCount, "замечание", "замечания", "замечаний")}</span>`);
      const chipsHtml = chipsParts.join(`<span class="sk-chip-sep">·</span>`);

      const critHtml = critArr.length
        ? `<div class="sk-crit-list">
            ${critArr
              .map((c) => {
                const st = c.status === "done" ? "done" : c.status === "partial" ? "partial" : "missed";
                const ico = st === "done" ? "✓" : st === "partial" ? "◐" : "✕";
                return `<div class="sk-crit-row"><span class="sk-crit-ico ${st}">${ico}</span><div><b>${escapeHtml(c.label)}:</b> ${fmtText(c.detail)}</div></div>`;
              })
              .join("")}
          </div>`
        : "";
      const evHtml = ax.evidence
        ? `<div class="sk-evidence-box"><b>Факт из сессии:</b> ${fmtText(ax.evidence)}</div>`
        : "";
      const whyHtml = whyText
        ? `<div class="sk-why-clean">${fmtText(whyText)}</div>`
        : "";
      const todoPrefix = is43 ? "Вопрос на интервью:" : "Что улучшить:";
      const todoHtml = todoText
        ? `<div class="sk-takeaway-line"><b>${todoPrefix}</b> ${fmtText(todoText)}</div>`
        : "";

      const hasDeepDetails = Boolean(critHtml || evHtml);
      const deepWrapHtml = hasDeepDetails
        ? `<div class="sk-detail-wrap">
            <button type="button" class="sk-detail-toggle" aria-expanded="false">
              <span class="sk-detail-toggle-label">Детальный разбор</span>
              ${chipsHtml ? `<span class="sk-detail-chips">${chipsHtml}</span>` : ""}
              <span class="sk-detail-chev">${chevronSvg}</span>
            </button>
            <div class="sk-detail-panel" style="display:none;">
              <div class="sk-detail-panel-head">
                <span class="sk-detail-panel-title">Критерии и факты сессии</span>
                <button type="button" class="sk-detail-close">Свернуть</button>
              </div>
              ${critHtml}
              ${evHtml}
            </div>
          </div>`
        : "";

      const details = document.createElement("div");
      details.className = "skill-rich-details";
      details.innerHTML = `${whyHtml}${todoHtml}${deepWrapHtml}`;
      details.addEventListener("click", (e) => e.stopPropagation());

      if (hasDeepDetails) {
        const detWrap = details.querySelector(".sk-detail-wrap");
        const detToggle = details.querySelector(".sk-detail-toggle");
        const detToggleLbl = details.querySelector(".sk-detail-toggle-label");
        const detPanel = details.querySelector(".sk-detail-panel");
        const detClose = details.querySelector(".sk-detail-close");

        const setDetailOpen = (open) => {
          if (!detWrap || !detPanel || !detToggle) return;
          detWrap.classList.toggle("is-detail-open", open);
          detToggle.setAttribute("aria-expanded", open ? "true" : "false");
          if (detToggleLbl) {
            detToggleLbl.textContent = open ? "Скрыть детальный разбор" : "Детальный разбор";
          }
          detPanel.style.display = open ? "flex" : "none";
        };

        if (detToggle) {
          detToggle.addEventListener("click", (e) => {
            e.stopPropagation();
            const isCurrentlyOpen = detWrap && detWrap.classList.contains("is-detail-open");
            setDetailOpen(!isCurrentlyOpen);
          });
        }
        if (detClose) {
          detClose.addEventListener("click", (e) => {
            e.stopPropagation();
            setDetailOpen(false);
          });
        }
      }

      const isOpen = idx === 1;
      row.dataset.skillOpen = isOpen ? "1" : "0";
      details.style.display = isOpen ? "flex" : "none";
      row.appendChild(details);

      // Ensure native rows & cloned rows (e.g. 6th metric on live 2.4) toggle on click
      if (!row.dataset.flowToggleBound && (idx >= 5 || !row.classList.contains("fn"))) {
        row.dataset.flowToggleBound = "1";
        row.classList.add("is-clickable");
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          const cur = row.dataset.skillOpen === "1";
          row.dataset.skillOpen = cur ? "0" : "1";
          details.style.display = cur ? "none" : "flex";
        });
      }
    });
  }

  function injectCodeBehaviorCard(root, screenId) {
    const content = root.querySelector('[data-nm="Содержимое"]');
    if (!content) return;

    const isTraining = screenId === "1:2542" || screenId === "99:15900";
    const dbData = getViewingDbAttempt();
    let cbData = null;

    const dbEval = dbData && dbData.evaluation;
    const dbTestRes = (dbEval && dbEval.testResult && Array.isArray(dbEval.testResult.tests) && dbEval.testResult.tests.length && dbEval.testResult)
      || (dbData && dbData.blob && dbData.blob.lastTestResult && Array.isArray(dbData.blob.lastTestResult.tests) && dbData.blob.lastTestResult.tests.length && dbData.blob.lastTestResult)
      || null;

    if (dbTestRes) {
      const metaMap = CAT.codeBehaviorTestMeta || {};
      const hasHiddenTier = dbTestRes.tests.some((t) => Boolean(t.hidden));
      const groupsOrder = [];
      const groupsMap = {};
      dbTestRes.tests.forEach((t) => {
        const m = metaMap[t.name] || {
          group: hasHiddenTier ? (t.hidden ? "Скрытые проверки при сдаче" : "Видимые smoke-тесты") : "Автотесты проекта",
          desc: t.name
        };
        if (!groupsMap[m.group]) {
          groupsMap[m.group] = { name: m.group, tests: [] };
          groupsOrder.push(groupsMap[m.group]);
        }
        groupsMap[m.group].tests.push({
          name: t.name,
          desc: m.desc,
          pass: Boolean(t.pass),
          ms: t.ms || "1ms",
          err: t.err || ""
        });
      });
      const total = dbTestRes.total || dbTestRes.tests.length || 12;
      const passed = dbTestRes.passed !== undefined ? dbTestRes.passed : dbTestRes.tests.filter((x) => x.pass).length;
      const maxPts = dbEval && typeof dbEval.codeWeight === "number" ? dbEval.codeWeight : 5;
      const pts = dbEval && typeof dbEval.codePts === "number"
        ? dbEval.codePts
        : (passed < total && maxPts > 0 ? Math.min(maxPts - 1, Math.floor((passed / total) * maxPts)) : Math.round((passed / total) * maxPts));
      const penalty = dbEval && typeof dbEval.codePenalty === "number" ? dbEval.codePenalty : 0;
      cbData = { maxPts, pts, penalty, groups: groupsOrder };
    } else if (isTraining) {
      const evalTests =
        state.wsLastEvaluation &&
        state.wsLastEvaluation.testResult &&
        Array.isArray(state.wsLastEvaluation.testResult.tests) &&
        state.wsLastEvaluation.testResult.tests.length
          ? state.wsLastEvaluation.testResult
          : null;
      const liveTests =
        evalTests ||
        (state.wsLastTestResult && Array.isArray(state.wsLastTestResult.tests) && state.wsLastTestResult.tests.length && state.wsLastTestResult) ||
        (state.wsLastEvaluation && Array.isArray(state.wsLastEvaluation.tests) && state.wsLastEvaluation.tests.length && state.wsLastEvaluation) ||
        null;
      if (liveTests) {
        const metaMap = CAT.codeBehaviorTestMeta || {};
        const hasHiddenTier = liveTests.tests.some((t) => Boolean(t.hidden));
        const groupsOrder = [];
        const groupsMap = {};
        liveTests.tests.forEach((t) => {
          const m = metaMap[t.name] || {
            group: hasHiddenTier ? (t.hidden ? "Скрытые проверки при сдаче" : "Видимые smoke-тесты") : "Автотесты проекта",
            desc: t.name
          };
          if (!groupsMap[m.group]) {
            groupsMap[m.group] = { name: m.group, tests: [] };
            groupsOrder.push(groupsMap[m.group]);
          }
          groupsMap[m.group].tests.push({
            name: t.name,
            desc: m.desc,
            pass: Boolean(t.pass),
            ms: t.ms || "1ms",
            err: t.err || ""
          });
        });
        const total = liveTests.total || liveTests.tests.length || 12;
        const passed = liveTests.passed !== undefined ? liveTests.passed : liveTests.tests.filter((x) => x.pass).length;
        const maxPts =
          state.wsLastEvaluation && typeof state.wsLastEvaluation.codeWeight === "number"
            ? state.wsLastEvaluation.codeWeight
            : (getTaskRubricConfig(state.wsTaskId).codeWeight ?? 5);
        const pts =
          state.wsLastEvaluation && typeof state.wsLastEvaluation.codePts === "number"
            ? state.wsLastEvaluation.codePts
            : (passed < total && maxPts > 0
                ? Math.min(maxPts - 1, Math.floor((passed / total) * maxPts))
                : Math.round((passed / total) * maxPts));
        const penalty =
          state.wsLastEvaluation && typeof state.wsLastEvaluation.codePenalty === "number"
            ? state.wsLastEvaluation.codePenalty
            : 0;
        cbData = { maxPts, pts, penalty, groups: groupsOrder };
      }
    }

    if (!cbData && isTraining && !state.wsLastTestResult && !(state.wsRuns > 0)) {
      const emptyCard = document.createElement("div");
      emptyCard.className = "cb-card is-collapsed";
      emptyCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;";
      emptyCard.innerHTML = `
        <div class="cb-head">
          <div>
            <div class="cb-title-row">
              <span style="font-size:18px;font-weight:600;color:var(--t-text-primary);">Поведение кода и тесты</span>
              <span class="cb-pts-pill has-fail">Нет прогонов</span>
            </div>
            <div class="cb-sub">Автотесты в текущей сессии ещё не запускались — запустите их в рабочей IDE, чтобы увидеть детальный разбор.</div>
          </div>
        </div>
      `;
      const tc = content.querySelector(".report-transcript-card");
      if (tc) content.insertBefore(emptyCard, tc);
      else content.appendChild(emptyCard);
      return;
    }

    if (!cbData && CAT.codeBehaviorReports) {
      const key =
        screenId === "99:15900" ? "1:2542"
        : (screenId === "65:10840" || screenId === "1:4757") ? "1:2542"
        : screenId;
      cbData = CAT.codeBehaviorReports[key] || CAT.codeBehaviorReports["1:2542"];
    }
    if (!cbData) return;

    const card = document.createElement("div");
    card.className = "cb-card";
    card.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;";

    const allTests = cbData.groups.flatMap((g) => g.tests);
    const totalCount = allTests.length;
    const passedCount = allTests.filter((t) => t.pass).length;
    const failedCount = totalCount - passedCount;

    let filter = "all";
    let cardOpen = false;
    const openGroups = new Set();
    cbData.groups.forEach((g, idx) => {
      if (g.tests.some((t) => !t.pass) || idx < 2) openGroups.add(g.name);
    });

    const chevSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M6 4L10 8L6 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const toggleChevSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    function renderCB() {
      const groupsHtml = cbData.groups
        .map((g) => {
          const gPass = g.tests.filter((t) => t.pass).length;
          const gTotal = g.tests.length;
          const gAllOk = gPass === gTotal;
          const visTests = g.tests.filter((t) => {
            if (filter === "failed") return !t.pass;
            if (filter === "passed") return t.pass;
            return true;
          });
          if (!visTests.length) return "";
          const isOpen = openGroups.has(g.name) || filter === "failed";
          const testsHtml = visTests
            .map((t) => `
              <div class="cb-test-row ${t.pass ? "" : "is-fail"}">
                <div class="cb-test-left">
                  <span class="cb-test-ico ${t.pass ? "pass" : "fail"}">${t.pass ? "✓" : "✕"}</span>
                  <div class="cb-test-main">
                    <div class="cb-test-desc">${escapeHtml(t.desc)}</div>
                    <div class="cb-test-fn">${escapeHtml(t.name)}</div>
                    ${!t.pass && t.err ? `<div class="cb-test-err">${escapeHtml(t.err)}</div>` : ""}
                  </div>
                </div>
                <span class="cb-test-ms">${escapeHtml(t.ms || "1ms")}</span>
              </div>`)
            .join("");
          return `
            <div class="cb-group ${isOpen ? "open" : ""}" data-cb-group="${escapeHtml(g.name)}">
              <button class="cb-group-head" type="button">
                <span style="display:inline-flex;align-items:center;gap:8px;">
                  <span class="cb-group-chev">${chevSvg}</span>
                  <span>${escapeHtml(g.name)}</span>
                </span>
                <span class="cb-group-count ${gAllOk ? "all-ok" : "has-fail"}">${gPass}/${gTotal}</span>
              </button>
              <div class="cb-group-body">${testsHtml}</div>
            </div>`;
        })
        .join("");

      card.classList.toggle("is-collapsed", !cardOpen);
      card.innerHTML = `
        <div class="cb-head is-clickable" id="cb-head-toggle">
          <div>
            <div class="cb-title-row">
              <span style="font-size:18px;font-weight:600;color:var(--t-text-primary);">Поведение кода и тесты</span>
              <span class="cb-pts-pill ${failedCount ? "has-fail" : ""}">${cbData.pts} / ${cbData.maxPts} б.</span>
              ${cbData.penalty > 0 ? `<span class="cb-pts-pill has-fail">штраф −${cbData.penalty} б.</span>` : ""}
            </div>
            <div class="cb-sub">Пройдено ${passedCount} из ${totalCount} автотестов · сгруппировано по проверяемым сценариям</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${cardOpen ? `
              <div class="cb-filters">
                <button class="rt-fbtn ${filter === "all" ? "active" : ""}" data-cbf="all">Все (${totalCount})</button>
                <button class="rt-fbtn ${filter === "failed" ? "active" : ""}" data-cbf="failed">Провалены (${failedCount})</button>
                <button class="rt-fbtn ${filter === "passed" ? "active" : ""}" data-cbf="passed">Пройдены (${passedCount})</button>
              </div>` : ""}
            <button type="button" class="cb-toggle-btn" id="cb-toggle-btn" aria-expanded="${cardOpen ? "true" : "false"}">
              <span>${cardOpen ? "Скрыть" : "Показать тесты"}</span>
              <span class="cb-toggle-chev">${toggleChevSvg}</span>
            </button>
          </div>
        </div>
        ${cardOpen ? `
          <div class="cb-groups">
            ${groupsHtml || `<div style="padding:18px;text-align:center;color:var(--t-text-muted);font-size:13.5px;">Нет тестов по выбранному фильтру</div>`}
          </div>` : ""}
      `;

      const headToggle = card.querySelector("#cb-head-toggle");
      if (headToggle) {
        headToggle.addEventListener("click", (e) => {
          e.stopPropagation();
          cardOpen = !cardOpen;
          renderCB();
        });
      }
      card.querySelectorAll("[data-cbf]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          filter = b.dataset.cbf;
          renderCB();
        });
      });
      card.querySelectorAll(".cb-group-head").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const grp = btn.closest(".cb-group");
          const gName = grp ? grp.dataset.cbGroup : "";
          if (!gName) return;
          if (openGroups.has(gName)) openGroups.delete(gName);
          else openGroups.add(gName);
          grp.classList.toggle("open", openGroups.has(gName));
        });
      });
    }

    const transcriptCard = content.querySelector(".report-transcript-card");
    if (transcriptCard) content.insertBefore(card, transcriptCard);
    else content.appendChild(card);

    renderCB();

    // Render post-submission code comprehension answers + per-question rubric evaluation on training report
    if (isTraining && state.wsLastEvaluation && Array.isArray(state.wsLastEvaluation.comprehensionAnswers) && state.wsLastEvaluation.comprehensionAnswers.length) {
      const evalObj = state.wsLastEvaluation;
      const evalList = Array.isArray(evalObj.comprehensionEval) ? evalObj.comprehensionEval : [];
      const evalById = {};
      evalList.forEach((ev) => { if (ev && ev.id) evalById[ev.id] = ev; });

      const undAxis = (evalObj.axes || []).find((a) => a.name === "Понимание решения");
      const avgQa = evalList.length
        ? (evalList.reduce((s, x) => s + (Number(x.score) || 0), 0) / evalList.length).toFixed(1)
        : null;

      const qaCard = document.createElement("div");
      qaCard.className = "cb-card qa-eval-card";
      qaCard.style.cssText = "position:relative;left:auto;top:auto;width:100%;max-width:1126px;margin-top:16px;padding:18px 22px;";
      const itemsHtml = evalObj.comprehensionAnswers
        .map((a, idx) => {
          const ev = evalById[a.id] || evalList[idx] || null;
          const ansText = String(a.answer || "").trim();
          const st = ev ? ev.status : (ansText.length >= 12 ? "partial" : "missed");
          const sc = ev && ev.score !== undefined ? `${ev.score}/${ev.max || 5}` : "";
          const pillTxt = st === "done" ? `✓ Засчитано${sc ? " · " + sc : ""}` : st === "partial" ? `◐ Частично${sc ? " · " + sc : ""}` : `✕ Не засчитано${sc ? " · " + sc : ""}`;
          return `
            <div class="qa-eval-item">
              <div class="qa-eval-head">
                <div style="font-size:13.5px;font-weight:600;color:var(--t-text-primary);">${idx + 1}. ${escapeHtml(a.question || "")}</div>
                <span class="qa-pill ${st}">${escapeHtml(pillTxt)}</span>
              </div>
              <div class="qa-eval-ans">${escapeHtml(ansText || "— (вопрос пропущен)")}</div>
              ${ev && ev.feedback ? `<div class="qa-eval-fb"><b>Оценка по рубрике:</b> ${escapeHtml(ev.feedback)}</div>` : ""}
            </div>`;
        })
        .join("");

      const summaryPill = avgQa !== null
        ? `<span class="cb-pts-pill ${Number(avgQa) < 3 ? "has-fail" : ""}">Ср. балл: ${avgQa} / 5</span>`
        : "";
      const undNote = undAxis
        ? `Вклад ~50% в метрику «Понимание решения» (итог: ${undAxis.score}/${undAxis.max || 5}) · проверяется по эталонной рубрике задачи`
        : "Учтены при оценке метрики «Понимание решения» по эталонной рубрике задачи";

      qaCard.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:16px;font-weight:600;color:var(--t-text-primary);">Ответы на вопросы по коду</div>
            <div style="font-size:12.5px;color:var(--t-text-muted);margin-top:2px;">${escapeHtml(undNote)}</div>
          </div>
          ${summaryPill}
        </div>
        ${itemsHtml}
      `;
      card.insertAdjacentElement("afterend", qaCard);
    }
  }

  // === 4. Agentic AI Workspace + Mini-IDE + LM Studio (2.3 / 2.5 / 65:10492 / 3.5) ===
  function enhanceWorkspace(root, screenId) {
    const curWsTid = state.wsTaskId || "orders_dedupe";
    if (!state.taskStatuses) state.taskStatuses = {};
    if (!state.taskStatuses[curWsTid]) {
      state.taskStatuses[curWsTid] = { status: "in_progress" };
      persistState();
    }
    const isInterview = screenId === "1:4039";
    const guidedStep =
      screenId === "113:11214" ? 1 : screenId === "113:11354" ? 2 : screenId === "113:11532" ? 3 : 0;
    syncWorkspaceSessionMode(isInterview ? "interview" : "training");

    const topBar = root.querySelector(".ws-topbar");
    const condPanel = root.querySelector('[data-nm="Условие"]');
    const dialogPanel = root.querySelector('[data-nm="Диалог"]');
    const dialogHeader = dialogPanel ? dialogPanel.firstElementChild : null;
    const msgContainer = root.querySelector('[data-nm="Сообщения"]');
    const inputArea = root.querySelector('[data-nm="Запрос"]');
    const rightPanel = root.querySelector('[data-nm="Файлы и тесты"]');
    const tabBody = root.querySelector('[data-nm="Содержимое вкладки"]');
    const runsFooter = root.querySelector('[data-nm="Запуски"]');

    // Remove theme toggle from workspace topbar (not needed during task solving)
    if (topBar) {
      topBar.querySelectorAll('[data-nm="Тема"]').forEach((el) => el.remove());
    }

    // Move Finish / Submit button from workspace topbar down into the tests footer
    const finishBtn = topBar
      ? topBar.querySelector('[data-nm="Кнопка / Завершить"], [data-nm="Кнопка / Сдать решение"]')
      : null;
    if (runsFooter) {
      runsFooter.classList.add("ws-runs-footer");
      const counterEl = runsFooter.querySelector(".ft");
      if (counterEl) counterEl.classList.add("ws-runs-counter");
      let actionsWrap = runsFooter.querySelector(".ws-footer-actions");
      if (!actionsWrap) {
        actionsWrap = document.createElement("div");
        actionsWrap.className = "ws-footer-actions";
        runsFooter.appendChild(actionsWrap);
      }
      const runBtnEl = runsFooter.querySelector('[data-nm="Кнопка / Запустить тесты"]');
      if (runBtnEl) {
        runBtnEl.classList.add("ws-footer-btn", "ws-footer-run-btn");
        actionsWrap.appendChild(runBtnEl);
      }
      if (finishBtn) {
        finishBtn.classList.remove("ws-topbar-right");
        finishBtn.classList.add("ws-footer-btn", "ws-footer-finish-btn");
        actionsWrap.appendChild(finishBtn);
      }
    }

    clearInterval(timerInterval);
    timerInterval = null;
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
    if (heartbeatVisHandler) {
      document.removeEventListener("visibilitychange", heartbeatVisHandler);
      heartbeatVisHandler = null;
    }
    wsIntervalsOwnerRoot = root;
    let draftSaveTimer = null;
    let activeEditorHandle = null;
    async function flushDraftSaveNow() {
      clearTimeout(draftSaveTimer);
      persistState();
      const auth = window.__APP_AUTH__;
      if (!auth || !auth.isHttp || !auth.saveAttemptDraft || !state.wsAttemptId) {
        if (activeEditorHandle && activeEditorHandle.markSaved) activeEditorHandle.markSaved();
        return { ok: true, localOnly: true };
      }
      const res = await auth.saveAttemptDraft(state.wsAttemptId, {
        currentCode: state.wsCode,
        log: Array.isArray(state.wsLog) ? state.wsLog.slice(-150) : [],
        agentMode: state.wsAgentMode,
        verifiedBeforeInsert: Boolean(state.wsVerifiedBeforeInsert),
        manualReviewed: Boolean(state.wsManualReviewed),
        diffsReviewedCount: Number(state.wsDiffsReviewedCount || 0),
        editedManually: Boolean(state.wsEditedManually)
      }).catch(() => ({ ok: false }));
      if (res && res.ok !== false && activeEditorHandle && activeEditorHandle.markSaved) {
        activeEditorHandle.markSaved();
      }
      return res;
    }

    function scheduleDraftAutosave() {
      const auth = window.__APP_AUTH__;
      if (!auth || !auth.isHttp || !auth.saveAttemptDraft || !state.wsAttemptId) return;
      clearTimeout(draftSaveTimer);
      draftSaveTimer = setTimeout(() => {
        flushDraftSaveNow().catch(() => {});
      }, 900);
    }

    function applyServerAttemptData(data) {
      if (!data || !data.attempt) return;
      const att = data.attempt;
      state.wsAttemptId = att.id;
      state.wsDeadlineAt = att.deadlineAt || null;
      state.wsTestRunLimit = att.testRunLimit != null ? Number(att.testRunLimit) : null;
      state.wsAiAllowed = att.aiAllowed !== false;
      state.wsRuns = Number(att.testRunsUsed || 0);
      if (att.tokens) {
        state.wsTokens = {
          input: Number(att.tokens.input || 0),
          output: Number(att.tokens.output || 0)
        };
      }
      if (data.taskPayload && data.taskPayload.ok) {
        state.wsTaskId = data.taskPayload.taskId;
        state.wsTaskMeta = data.taskPayload;
      }
      if (data.blob) {
        if (typeof data.blob.currentCode === "string" && data.blob.currentCode) {
          state.wsCode = data.blob.currentCode;
        }
        if (Array.isArray(data.blob.log) && data.blob.log.length) {
          state.wsLog = data.blob.log;
        }
        if (data.blob.lastTestResult) {
          state.wsLastTestResult = data.blob.lastTestResult;
        }
      }
      if (Array.isArray(data.messages) && data.messages.length) {
        state.wsMessages = data.messages.map((m) => {
          const parsedTs = m.createdAt ? Date.parse(m.createdAt) : NaN;
          return {
            time: m.time || nowHHMM(),
            ts: Number.isFinite(parsedTs) ? parsedTs : undefined,
            createdAt: m.createdAt || undefined,
            role: m.role,
            mode: m.mode,
            text: m.text || "",
            code: m.code,
            prevCode: m.prevCode,
            snippet: m.snippet,
            source: m.source,
            gated: Boolean(m.gated),
            failed: Boolean(m.failed),
            billable: m.billable !== false,
            pendingDecisions: m.pendingDecisions || [],
            agentTools: m.agentTools || []
          };
        });
      }
      if (!isInterview && Array.isArray(data.hints) && data.hints.length) {
        state.wsHintsTaken = data.hints.map((h) => ({
          id: h.id,
          level: h.level,
          title: h.title,
          penalty: h.penalty
        }));
      }
      if (isInterview && att.deadlineAt) {
        const rem = Math.max(0, Math.floor((Date.parse(att.deadlineAt) - Date.now()) / 1000));
        if (!isNaN(rem)) timerSeconds = rem;
      } else if (isInterview && typeof att.remainingSeconds === "number") {
        timerSeconds = Math.max(0, att.remainingSeconds);
      }
      if (isInterview) {
        const tNode = root.querySelector('[data-nm="Таймер"] .ft');
        if (tNode) {
          const h = Math.floor(timerSeconds / 3600);
          const m = Math.floor((timerSeconds % 3600) / 60);
          const s = timerSeconds % 60;
          tNode.textContent = `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
        }
      }
      persistState();
    }

    // Hydrate immediately if 3.4 already started the interview attempt, or start/resume via DB API
    const authInit = window.__APP_AUTH__;
    if (authInit && authInit.isHttp && authInit.isAuthenticated && authInit.isAuthenticated()) {
      const preAtt = authInit.getActiveAttempt ? authInit.getActiveAttempt() : null;
      const activeInv = authInit.getActiveInvitation ? authInit.getActiveInvitation() : null;
      if (isInterview && preAtt && preAtt.attempt && preAtt.attempt.mode === "interview") {
        applyServerAttemptData(preAtt);
      } else if (isInterview && activeInv && activeInv.id && authInit.startAttempt) {
        authInit.startAttempt({ invitationId: activeInv.id }).then((res) => {
          if (!res.ok || !document.contains(root)) return;
          applyServerAttemptData(res);
          if (typeof updateRunsCounter === "function") updateRunsCounter();
          if (typeof renderChat === "function") renderChat();
          if (typeof renderRightPane === "function") renderRightPane();
        });
      } else if (!isInterview && authInit.startAttempt) {
        authInit.startAttempt({ taskId: curWsTid, mode: guidedStep ? "guided" : "training" }).then((res) => {
          if (!res.ok || !document.contains(root)) return;
          applyServerAttemptData(res);
          if (typeof updateRunsCounter === "function") updateRunsCounter();
          if (typeof renderChat === "function") renderChat();
          if (typeof renderRightPane === "function") renderRightPane();
        });
      }
    }

    if (isInterview) {
      const timerTxt = root.querySelector('[data-nm="Таймер"] .ft');
      if (timerTxt) {
        const fmt = (sec) => {
          const h = Math.floor(sec / 3600);
          const m = Math.floor((sec % 3600) / 60);
          const s = sec % 60;
          return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
        };
        const calcRem = () => {
          if (state.wsDeadlineAt) {
            const r = Math.floor((Date.parse(state.wsDeadlineAt) - Date.now()) / 1000);
            if (!isNaN(r)) return Math.max(0, r);
          }
          return Math.max(0, timerSeconds);
        };
        timerSeconds = calcRem();
        timerTxt.textContent = fmt(timerSeconds);
        timerInterval = setInterval(() => {
          if (!document.contains(timerTxt)) {
            clearInterval(timerInterval);
            timerInterval = null;
            return;
          }
          if (state.wsDeadlineAt) {
            timerSeconds = calcRem();
          } else if (timerSeconds > 0) {
            timerSeconds--;
          }
          timerTxt.textContent = fmt(timerSeconds);
        }, 1000);
      }
    }

    // LLM Heartbeat banner above chat (checks every 15s via zero-GPU /api/ai/heartbeat)
    let llmAlive = true;
    let offlineBanner = null;
    if (dialogPanel && msgContainer) {
      offlineBanner = document.createElement("div");
      offlineBanner.id = "ws-llm-offline-banner";
      offlineBanner.className = "ws-llm-offline-banner";
      offlineBanner.setAttribute("role", "alert");
      offlineBanner.style.display = "none";
      offlineBanner.innerHTML = `
        <span class="ws-llm-offline-dot" aria-hidden="true"></span>
        <span class="ws-llm-offline-msg">Сейчас ИИ не работает — подождите, восстанавливаем подключение…</span>
        <button type="button" class="ws-llm-retry-btn" id="ws-llm-retry-btn">Проверить</button>
      `;
      dialogPanel.insertBefore(offlineBanner, msgContainer);
    }

    function updateLlmStatusUi(isOk, errText) {
      llmAlive = Boolean(isOk);
      if (offlineBanner) {
        offlineBanner.style.display = llmAlive ? "none" : "flex";
        const msgEl = offlineBanner.querySelector(".ws-llm-offline-msg");
        if (msgEl && !llmAlive) {
          msgEl.textContent = "Сейчас ИИ не работает — подождите, восстанавливаем подключение…";
          if (errText) offlineBanner.title = errText;
        }
      }
      const lmBtn = inputArea ? inputArea.querySelector("#ws-lm-btn") : null;
      const dot = lmBtn ? lmBtn.querySelector(".ws-api-dot") : null;
      if (dot) {
        const cfg = AI.loadConfig();
        const isLiveCfg = cfg.provider === "lmstudio" || cfg.provider === "neuroadapter";
        dot.classList.toggle("live", Boolean(isLiveCfg && llmAlive));
        dot.classList.toggle("offline", !llmAlive);
      }
    }

    async function runHeartbeatCheck(force = false) {
      if (!AI || !AI.checkLlmHeartbeat) return;
      if (document.hidden && !force) return;
      const res = await AI.checkLlmHeartbeat(force);
      if (!dialogPanel || !document.contains(dialogPanel)) return;
      updateLlmStatusUi(Boolean(res && res.ok), res && res.error);
    }

    if (offlineBanner) {
      const retryBtn = offlineBanner.querySelector("#ws-llm-retry-btn");
      if (retryBtn) {
        retryBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          runHeartbeatCheck(true);
        });
      }
    }
    runHeartbeatCheck(false);
    heartbeatInterval = setInterval(() => runHeartbeatCheck(false), 15000);
    heartbeatVisHandler = () => {
      if (!document.hidden) runHeartbeatCheck(false);
    };
    document.addEventListener("visibilitychange", heartbeatVisHandler);

    // Adaptive Tiered Hints (L1/L2/L3) — STRICTLY training mode only (disabled in interview mode!)
    function getTaskTieredHints() {
      const tid = state.wsTaskId || "orders_dedupe";
      return (CAT.workspace && CAT.workspace.tieredHintsByTask && CAT.workspace.tieredHintsByTask[tid])
        || (CAT.workspace && CAT.workspace.tieredHintsByTask && CAT.workspace.tieredHintsByTask.orders_dedupe)
        || [];
    }

    function isCandidateStuck() {
      if (isInterview || state.wsStuckDismissed) return false;
      const taken = Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : [];
      const allHints = getTaskTieredHints();
      if (taken.length >= allHints.length) return false;
      const msgs = Array.isArray(state.wsMessages) ? state.wsMessages : [];
      let trailingGated = 0;
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === "user") continue;
        if (msgs[i].gated) trailingGated++;
        else break;
      }
      if (trailingGated >= 2) return true;
      const lastT = state.wsLastTestResult;
      if ((state.wsRuns || 0) >= 2 && lastT && !lastT.allPassed && msgs.filter((m) => m.role === "user").length >= 2) {
        return true;
      }
      return false;
    }

    function openTieredHintModal() {
      if (isInterview) return;
      const allHints = getTaskTieredHints();
      if (!Array.isArray(state.wsHintsTaken)) state.wsHintsTaken = [];
      const takenIds = new Set(state.wsHintsTaken.map((h) => h.id));
      const totalPen = Math.min(45, state.wsHintsTaken.reduce((acc, h) => acc + (Number(h.penalty) || 0), 0));

      const overlay = document.createElement("div");
      overlay.className = "cq-modal-backdrop";
      overlay.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.56);display:flex;align-items:center;justify-content:center;padding:16px;";
      const cardsHtml = allHints.map((h) => {
        const opened = takenIds.has(h.id);
        const lvlColor = h.level === 1 ? "#2563eb" : h.level === 2 ? "#d97706" : "#dc2626";
        return `
          <div style="border:1px solid var(--t-border-default);border-radius:10px;padding:12px 14px;background:var(--t-bg-raised);display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:${lvlColor}18;color:${lvlColor};">L${h.level}</span>
                <strong style="font-size:13.5px;color:var(--t-text-primary);">${escapeHtml(h.title)}</strong>
              </div>
              <span style="font-size:12px;color:var(--t-text-muted);">${escapeHtml(h.impact)}</span>
            </div>
            ${opened
              ? `<div style="font-size:13px;line-height:1.5;color:var(--t-text-primary);background:var(--t-bg-sheet);padding:10px 12px;border-radius:8px;border:1px solid var(--t-border-rule);">${fmtChatText(h.text)}</div>`
              : `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                  <span style="font-size:12.5px;color:var(--t-text-muted);">Подсказка скрыта. При открытии штраф зафиксируется в отчёте.</span>
                  <button type="button" class="ws-cc-pill" data-unlock-hint="${escapeHtml(h.id)}" style="border-color:${lvlColor};color:${lvlColor};font-weight:600;white-space:nowrap;">Открыть за −${h.penalty} б.</button>
                </div>`
            }
          </div>`;
      }).join("");

      overlay.innerHTML = `
        <div role="dialog" aria-modal="true" style="width:100%;max-width:580px;max-height:85vh;overflow:auto;background:var(--t-bg-sheet);border:1px solid var(--t-border-default);border-radius:14px;padding:20px 22px;box-shadow:0 20px 50px rgba(0,0,0,0.28);display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:600;color:var(--t-text-primary);">Адаптивные подсказки (тренировка)</h3>
              <div style="font-size:12.5px;color:var(--t-text-muted);margin-top:3px;">
                Выберите уровень помощи. Чем сильнее подсказка, тем выше штраф — в режиме собеседования подсказки отключены.
                ${totalPen > 0 ? ` <strong>Текущий штраф: −${totalPen} б.</strong>` : ""}
              </div>
            </div>
            <button type="button" data-close-hint-modal style="border:none;background:transparent;color:var(--t-text-muted);font-size:20px;cursor:pointer;padding:4px 8px;">×</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">${cardsHtml}</div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" data-close-hint-modal class="ws-cc-pill" style="padding:6px 14px;">Закрыть</button>
          </div>
        </div>
      `;
      const closeModal = () => overlay.remove();
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      overlay.querySelectorAll("[data-close-hint-modal]").forEach((b) => b.addEventListener("click", closeModal));
      overlay.querySelectorAll("[data-unlock-hint]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const hid = btn.getAttribute("data-unlock-hint");
          const h = allHints.find((x) => x.id === hid);
          if (!h) return;
          const authH = window.__APP_AUTH__;
          if (authH && authH.isHttp && authH.unlockAttemptHint && state.wsAttemptId) {
            btn.disabled = true;
            const hRes = await authH.unlockAttemptHint(state.wsAttemptId, {
              hintId: h.id,
              level: h.level,
              title: h.title
            });
            btn.disabled = false;
            if (!hRes.ok) {
              showToast(hRes.error || "Не удалось открыть подсказку");
              return;
            }
          }
          if (!state.wsHintsTaken.some((x) => x.id === h.id)) {
            state.wsHintsTaken.push({ id: h.id, level: h.level, title: h.title, text: h.text, penalty: h.penalty });
            state.wsMessages.push({
              time: nowHHMM(),
              ts: Date.now(),
              role: "ai",
              text: h.text,
              badge: { kind: "warn", text: `Подсказка L${h.level} (${h.title} · −${h.penalty} б.)` },
              source: "Адаптивная подсказка"
            });
            persistState();
            renderChat();
            renderClaudeStyleComposer();
            if (typeof refreshCondPanel === "function") refreshCondPanel();
            showToast(`Открыта подсказка L${h.level} (−${h.penalty} б.)`);
          }
          closeModal();
          openTieredHintModal();
        });
      });
      document.body.appendChild(overlay);
    }

    let refreshCondPanel = null;

    // 4a. Clean Chat Header + Claude/Codex-style Composer Box at bottom of Chat!
    function fmtTokensTotal() {
      const t = state.wsTokens || { input: 2610, output: 1230 };
      return (t.input + t.output).toLocaleString("ru-RU");
    }

    function renderAgentHeader() {
      if (!dialogHeader) return;
      dialogHeader.innerHTML = "";
      const bar = document.createElement("div");
      bar.style.cssText =
        "position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 16px;background:var(--t-bg-sheet);border-bottom:1px solid var(--t-border-rule);";
      const hdrTitle = guidedStep
        ? `Диалог с наставником и ИИ <span class="rt-badge info" style="margin-left:8px;">Шаг ${guidedStep} из 4</span>`
        : "Диалог с ИИ-помощником";
      const noTermNote =
        state.wsAgentMode !== "auto"
          ? `<span title="В этом режиме у ИИ нет доступа к терминалу и тестам — запускайте проверки кнопкой «Запустить тесты»" style="font-size:11.5px;color:var(--t-text-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Без терминала · тесты кнопкой</span>`
          : "";
      bar.innerHTML = `
        <span style="font-size:15.5px;font-weight:600;color:var(--t-text-primary);display:flex;align-items:center;white-space:nowrap;">${hdrTitle}</span>
        ${noTermNote}
      `;
      dialogHeader.appendChild(bar);
    }

    // Ensure composer fills flex slot cleanly (no fixed top/height clipping Send button!)
    if (msgContainer && inputArea) {
      msgContainer.style.height = "auto";
      msgContainer.style.flex = "1";
      inputArea.style.top = "0";
      inputArea.style.height = "auto";
      inputArea.style.minHeight = "112px";
    }

    const MODE_ICONS = {
      manual: '<svg class="ui-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.5 2.5l2 2-7.5 7.5-2.5.5.5-2.5 7.5-7.5z"/></svg>',
      approve: '<svg class="ui-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.75L13.25 4v3.75c0 3.1-2.2 5.4-5.25 6.5-3.05-1.1-5.25-3.4-5.25-6.5V4L8 1.75z"/><path d="M5.75 8l1.5 1.5 3-3"/></svg>',
      auto: '<svg class="ui-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 1.75L3.5 9h4l-.5 5.25L12.5 7h-4L9 1.75z"/></svg>',
      hint: '<svg class="ui-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 13.75h3.6M6.5 11.5h3c0-1.1.75-1.8 1.45-2.6a4.25 4.25 0 1 0-5.9 0c.7.8 1.45 1.5 1.45 2.6z"/></svg>',
      chevronDown: '<svg class="ui-ico" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.25 6.25L8 10l3.75-3.75"/></svg>'
    };
    const MODE_META = {
      manual: { icon: MODE_ICONS.manual, label: "Ручной", desc: "ИИ предлагает код без доступа к терминалу — вставка и запуск тестов вручную" },
      approve: { icon: MODE_ICONS.approve, label: "Агент · подтверждение", desc: "Готовит diff и ждёт подтверждения · у бота нет терминала, тесты запускаются кнопкой" },
      auto: { icon: MODE_ICONS.auto, label: "Агент · Авто", desc: "Применяет правки в файл и автоматически запускает тесты" }
    };

    const CTX_WINDOW_LIMIT = 32768; // 32K context budget (Qwen 4)

    function fmtCtxTokens(n) {
      const v = Math.max(0, Math.round(n || 0));
      if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "K";
      return String(v);
    }

    function computeContextBreakdown() {
      const codeLen = (state.wsCode || "").length;
      const extraFiles = (state.wsTaskMeta && state.wsTaskMeta.extraFiles) || {};
      const extraLen = Object.values(extraFiles).reduce((acc, txt) => acc + String(txt || "").length, 0);
      // Base system prompt + gating rules (~1450 tok) + attached code/files (~3.8 chars/tok)
      const instructions = Math.round(1450 + (codeLen + Math.min(extraLen, 12000)) / 3.8);
      const msgChars = (state.wsMessages || []).reduce(
        (acc, m) => acc + String(m.text || "").length + String(m.code || "").length + 40,
        0
      );
      const estConv = Math.round(msgChars / 3.8);
      const spent = (state.wsTokens && (state.wsTokens.input + state.wsTokens.output)) || 0;
      const conversation = Math.max(estConv, state.wsMessages && state.wsMessages.length ? Math.round((state.wsTokens.output || 0) * 1.35) : 0);
      const used = Math.min(CTX_WINDOW_LIMIT, instructions + conversation);
      const free = Math.max(0, CTX_WINDOW_LIMIT - used);
      const pct = used > 0 ? Math.max(1, Math.min(100, Math.round((used / CTX_WINDOW_LIMIT) * 100))) : 0;
      const instrPct = Math.min(100, (instructions / CTX_WINDOW_LIMIT) * 100);
      const convPct = Math.min(100 - instrPct, (conversation / CTX_WINDOW_LIMIT) * 100);
      return { limit: CTX_WINDOW_LIMIT, instructions, conversation, used, free, pct, instrPct, convPct, spent };
    }

    function renderClaudeStyleComposer() {
      if (!inputArea) return;
      const prevVal = inputArea.querySelector(".ws-composer-ta")?.value || "";
      const cfg = AI.loadConfig();
      const isLive = cfg.provider === "lmstudio" || cfg.provider === "neuroadapter";
      const provTag = cfg.provider === "neuroadapter" ? "NeuroAdapter" : "LM Studio";
      const curM = MODE_META[state.wsAgentMode] || MODE_META.approve;
      const ctx = computeContextBreakdown();
      const ringR = 7.5;
      const ringC = 2 * Math.PI * ringR;
      const ringOffset = ringC * (1 - ctx.pct / 100);
      const ringStateCls = ctx.pct >= 90 ? "is-crit" : ctx.pct >= 70 ? "is-warn" : "";

      const stuckBannerHtml = !isInterview && isCandidateStuck()
        ? `<div id="ws-stuck-banner" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;margin-bottom:8px;border-radius:10px;border:1px solid #f59e0b66;background:#f59e0b14;font-size:12.5px;color:var(--t-text-primary);flex-wrap:wrap;">
            <span>Кажется, задача застопорилась. Взять уровневую подсказку? <span style="color:var(--t-text-muted);">(L1 −4, L2 −10, L3 −22 б.)</span></span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="ws-cc-pill" id="ws-stuck-open-hint" style="border-color:#d97706;color:#b45309;font-weight:600;">Выбрать подсказку</button>
              <button type="button" class="ws-cc-pill" id="ws-stuck-dismiss">Без подсказки</button>
            </div>
          </div>`
        : "";
      inputArea.innerHTML = "";
      const shell = document.createElement("div");
      shell.className = "ws-composer-shell";
      shell.innerHTML = `
        ${stuckBannerHtml}
        <div class="ws-composer-card">
          <textarea class="ws-composer-ta" rows="3" placeholder="Что нужно сделать в проекте…"></textarea>
          <div class="ws-composer-foot">
            <div class="ws-composer-left">
              <div class="ws-mode-menu" id="ws-mode-menu">
                ${Object.entries(MODE_META)
                  .map(
                    ([k, v]) => `
                    <button class="ws-mode-opt ${state.wsAgentMode === k ? "active" : ""}" data-am="${k}">
                      <span class="ws-mode-opt-title"><span class="ws-mode-opt-name">${v.icon} ${v.label}</span>${state.wsAgentMode === k ? '<span style="color:var(--t-action-primary);">✓</span>' : ""}</span>
                      <span class="ws-mode-opt-desc">${v.desc}</span>
                    </button>`
                  )
                  .join("")}
              </div>
              <button class="ws-cc-pill" id="ws-mode-trigger" title="Режим работы ИИ-агента">
                <span class="ws-cc-ico">${curM.icon}</span>
                <span>${curM.label}</span>
                <span class="ws-cc-chev">${MODE_ICONS.chevronDown}</span>
              </button>
              <button class="ws-cc-pill" id="ws-lm-btn" title="Подключение к ИИ через бэкенд server.py">
                <span class="ws-api-dot ${!llmAlive ? "offline" : isLive ? "live" : ""}"></span>
                <span>${isLive ? escapeHtml(cfg.model) + " · " + provTag : "Qwen 4 · заглушка"}</span>
                <span class="ws-cc-chev">${MODE_ICONS.chevronDown}</span>
              </button>
            </div>
            <div class="ws-composer-right">
              <div class="ws-ctx-wrap">
                <button type="button" class="ws-ctx-ring-btn ${ringStateCls}" id="ws-comp-tok" aria-label="Контекстное окно: ${ctx.pct}% занято">
                  <svg class="ws-ctx-svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                    <circle class="ws-ctx-track" cx="10" cy="10" r="${ringR}" fill="none" stroke-width="2.4" />
                    <circle class="ws-ctx-arc" cx="10" cy="10" r="${ringR}" fill="none" stroke-width="2.4"
                      stroke-dasharray="${ringC.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}"
                      stroke-linecap="round" transform="rotate(-90 10 10)" />
                  </svg>
                </button>
                <div class="ws-ctx-popover" role="tooltip">
                  <div class="ws-ctx-pop-head">Контекстное окно</div>
                  <div class="ws-ctx-pop-summary">
                    <span class="ws-ctx-pop-pct">${ctx.pct}% занято</span>
                    <span class="ws-ctx-pop-total">${fmtCtxTokens(ctx.used)} из ${fmtCtxTokens(ctx.limit)} токенов</span>
                  </div>
                  <div class="ws-ctx-bar">
                    <div class="ws-ctx-bar-seg is-instr" style="width:${ctx.instrPct.toFixed(2)}%"></div>
                    <div class="ws-ctx-bar-seg is-conv" style="width:${ctx.convPct.toFixed(2)}%"></div>
                  </div>
                  <div class="ws-ctx-rows">
                    <div class="ws-ctx-row">
                      <span class="ws-ctx-row-lbl"><span class="ws-ctx-dot is-instr"></span>Инструкции и код</span>
                      <span class="ws-ctx-row-val">${fmtCtxTokens(ctx.instructions)}</span>
                    </div>
                    <div class="ws-ctx-row">
                      <span class="ws-ctx-row-lbl"><span class="ws-ctx-dot is-conv"></span>Диалог</span>
                      <span class="ws-ctx-row-val">${fmtCtxTokens(ctx.conversation)}</span>
                    </div>
                    <div class="ws-ctx-row">
                      <span class="ws-ctx-row-lbl"><span class="ws-ctx-dot is-free"></span>Свободно</span>
                      <span class="ws-ctx-row-val">${fmtCtxTokens(ctx.free)}</span>
                    </div>
                  </div>
                  ${ctx.spent > 0 ? `<div class="ws-ctx-pop-foot"><span>Потрачено за сессию</span><span>~${fmtTokensTotal()} ток.</span></div>` : ""}
                </div>
              </div>
              <button type="button" class="ws-send-btn ws-send-icon-btn" id="ws-send-btn" title="Отправить (Enter)" aria-label="Отправить">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3.5 8h9" />
                  <path d="M8.5 3.5L13 8l-4.5 4.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      `;

      const ta = shell.querySelector(".ws-composer-ta");
      ta.value = prevVal;
      const syncTaHeight = () => {
        ta.style.height = "auto";
        ta.style.height = Math.min(200, Math.max(64, ta.scrollHeight)) + "px";
      };
      syncTaHeight();
      ta.addEventListener("input", syncTaHeight);
      const menu = shell.querySelector("#ws-mode-menu");
      const trigger = shell.querySelector("#ws-mode-trigger");
      const stuckOpenBtn = shell.querySelector("#ws-stuck-open-hint");
      if (stuckOpenBtn) {
        stuckOpenBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          openTieredHintModal();
        });
      }
      const stuckDismissBtn = shell.querySelector("#ws-stuck-dismiss");
      if (stuckDismissBtn) {
        stuckDismissBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          state.wsStuckDismissed = true;
          persistState();
          renderClaudeStyleComposer();
        });
      }

      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        menu.classList.toggle("open");
      });

      shell.querySelectorAll("[data-am]").forEach((opt) => {
        opt.addEventListener("click", (e) => {
          e.stopPropagation();
          state.wsAgentMode = opt.dataset.am;
          persistState();
          renderAgentHeader();
          renderClaudeStyleComposer();
    if (AI && AI.syncBackendConfig) {
      AI.syncBackendConfig().then(() => {
        if (inputArea && document.contains(inputArea)) renderClaudeStyleComposer();
      });
    }
          showToast("Режим чата: " + MODE_META[state.wsAgentMode].label);
        });
      });

      shell.querySelector("#ws-lm-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        menu.classList.remove("open");
        openLMStudioModal(() => {
          renderClaudeStyleComposer();
    if (AI && AI.syncBackendConfig) {
      AI.syncBackendConfig().then(() => {
        if (inputArea && document.contains(inputArea)) renderClaudeStyleComposer();
      });
    }
        });
      });

      const ctxWrap = shell.querySelector(".ws-ctx-wrap");
      shell.querySelector("#ws-comp-tok").addEventListener("click", (e) => {
        e.stopPropagation();
        if (ctxWrap) ctxWrap.classList.toggle("is-open");
      });
      if (!window.__WS_COMPOSER_DOC_CLICK_BOUND__) {
        window.__WS_COMPOSER_DOC_CLICK_BOUND__ = true;
        document.addEventListener("click", (e) => {
          document.querySelectorAll(".ws-ctx-wrap.is-open").forEach((cw) => {
            if (!cw.contains(e.target)) cw.classList.remove("is-open");
          });
          document.querySelectorAll("#ws-mode-menu.open").forEach((mm) => {
            const trig = mm.parentElement && mm.parentElement.querySelector("#ws-mode-trigger");
            if (!mm.contains(e.target) && (!trig || !trig.contains(e.target))) {
              mm.classList.remove("open");
            }
          });
        });
      }

      const sendBtnEl = shell.querySelector("#ws-send-btn");
      const syncSendBtnVisual = () => {
        if (!sendBtnEl) return;
        if (isStreaming) {
          sendBtnEl.classList.add("is-stop");
          sendBtnEl.title = "Прервать ответ ИИ (Esc)";
          sendBtnEl.setAttribute("aria-label", "Прервать ответ ИИ");
          sendBtnEl.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2"/></svg>';
        } else {
          sendBtnEl.classList.remove("is-stop");
          sendBtnEl.title = "Отправить (Enter)";
          sendBtnEl.setAttribute("aria-label", "Отправить");
          sendBtnEl.innerHTML = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9" /><path d="M8.5 3.5L13 8l-4.5 4.5" /></svg>';
        }
      };
      syncSendBtnVisual();

      const doSend = () => {
        if (isStreaming) {
          abortActiveChat();
          return;
        }
        const val = ta.value.trim();
        if (!val) {
          showToast("Введите запрос или выберите быстрый промпт");
          ta.focus();
          return;
        }
        ta.value = "";
        syncTaHeight();
        menu.classList.remove("open");
        sendUserPrompt(val);
      };

      sendBtnEl.addEventListener("click", (e) => {
        e.stopPropagation();
        doSend();
      });

      ta.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isStreaming) {
          e.preventDefault();
          e.stopPropagation();
          abortActiveChat();
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          doSend();
        }
      });

      inputArea.appendChild(shell);
    }

    // 4b. Live Streaming Chat + Agent Tool-Call Cards
    let chatWrap = null;
    let isStreaming = false;
    let activeChatAbort = null;
    let activeStreamBox = null;

    function abortActiveChat() {
      if (!isStreaming) return;
      const ctrl = activeChatAbort;
      activeChatAbort = null;
      isStreaming = false;
      if (ctrl) {
        try { ctrl.abort(); } catch (_) {}
      }
      if (activeStreamBox && activeStreamBox.parentElement) {
        activeStreamBox.remove();
      }
      activeStreamBox = null;
      renderClaudeStyleComposer();
      const ta = inputArea ? inputArea.querySelector(".ws-composer-ta") : null;
      if (ta) ta.focus();
      showToast("Ответ ИИ прерван — можно отправить новый запрос");
    }

    const onWsEscapeKey = (e) => {
      if (e.key === "Escape" && isStreaming && inputArea && document.contains(inputArea)) {
        e.preventDefault();
        abortActiveChat();
      }
    };
    window.addEventListener("keydown", onWsEscapeKey);

    if (msgContainer) {
      msgContainer.innerHTML = "";
      chatWrap = document.createElement("div");
      chatWrap.className = "ws-live-scroll";
      msgContainer.appendChild(chatWrap);
    }

    function applyCodePatch(newCode, msgObj, sourceLabel) {
      if (!newCode) return;
      const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
      const isOrdersDedupe = (state.wsTaskId || "orders_dedupe") === "orders_dedupe";
      if (!isOrdersDedupe || newCode.includes("def deduplicate_orders") || /^\s*(?:def |class |import |from |\"\"\")/m.test(newCode)) {
        state.wsCode = newCode;
      } else {
        // Patch tiny snippet into orders_dedupe function only
        state.wsCode =
          `def deduplicate_orders(orders: list[dict]) -> list[dict]:\n    \"\"\"Убирает дубликаты по (user_id, sku, минута).\"\"\"\n    if not orders:\n        return []\n    seen = set()\n    result = []\n    for o in orders:\n        ${newCode.replace(/\n/g, "\n        ")}\n        if key not in seen:\n            seen.add(key)\n            result.append(o)\n    return result`;
      }
      if (msgObj) {
        msgObj.inserted = true;
        msgObj.toolStatus = "applied";
      }
      state.wsDirty = true;
      state.wsLog.push({
        time: nowHHMM(),
        ts: Date.now(),
        tag: sourceLabel || "Правка",
        text: `Обновлён файл ${activeFileName}`
      });
      persistState();
      scheduleDraftAutosave();
      renderChat();
      renderRightPane();
    }

    async function runTestsSuite(fromAgent) {
      showToast("Запуск реальных Python-тестов…");
      const ev = AI.runTestsBackend
        ? await AI.runTestsBackend(state.wsCode, state.wsTaskId || "orders_dedupe", state.wsAttemptId || undefined)
        : AI.evaluateDedupeCode(state.wsCode);
      if (ev && ev.ok === false && ev.error) {
        if (typeof ev.testRunsUsed === "number") state.wsRuns = ev.testRunsUsed;
        if (ev.testRunLimit != null) state.wsTestRunLimit = Number(ev.testRunLimit);
        updateRunsCounter();
        showToast(ev.error);
        return ev;
      }
      state.wsLastTestResult = ev;
      state.wsLastTestCode = state.wsCode;
      if (typeof ev.testRunsUsed === "number") {
        state.wsRuns = ev.testRunsUsed;
      } else {
        state.wsRuns++;
      }
      if (ev.testRunLimit != null) state.wsTestRunLimit = Number(ev.testRunLimit);
      state.wsDirty = true;
      const anyAiInserted = (state.wsMessages || []).some((m) => m.inserted);
      if (!fromAgent && !anyAiInserted) state.wsVerifiedBeforeInsert = true;
      state.wsLog.push({
        time: nowHHMM(),
        ts: Date.now(),
        tag: fromAgent ? "Агент · Тесты" : "Тесты",
        text: `Запуск #${state.wsRuns} — ${ev.passed} из ${ev.total} (${ev.allPassed ? "PASSED" : "FAILED"})`
      });
      persistState();
      scheduleDraftAutosave();
      state.wsActiveTab = "tests";
      renderRightPane();
      updateRunsCounter();
      showToast(ev.allPassed ? `✓ Запуск #${state.wsRuns}: все ${ev.passed}/${ev.total} тестов прошли` : `✕ Запуск #${state.wsRuns}: прошло ${ev.passed}/${ev.total} (есть падения)`);
      return ev;
    }

    function renderMentorCard() {
      if (!guidedStep || !chatWrap) return;
      const stepScreens = [
        { n: 1, label: "1. Запрос", id: "113:11214" },
        { n: 2, label: "2. Проверка", id: "113:11354" },
        { n: 3, label: "3. Тесты", id: "113:11532" },
        { n: 4, label: "4. Разбор", id: "1:3329" }
      ];
      const stepperHtml = `<div class="ws-stepper">${stepScreens
        .map(
          (st) =>
            `<button class="ws-step-pill ${st.n === guidedStep ? "active" : st.n < guidedStep ? "done" : ""}" data-gnav="${st.id}">${st.n < guidedStep ? "✓ " : ""}${st.label}</button>`
        )
        .join("")}</div>`;

      const mc = document.createElement("div");
      mc.className = "ws-mentor-card";

      if (guidedStep === 1) {
        const assembledPrompt =
          "В orders/dedupe.py убери дубликаты: совпадают user_id, sku и время до минуты. Порядок сохрани, API не меняй.";
        mc.innerHTML = `
          ${stepperHtml}
          <div style="font-size:14px;font-weight:600;color:var(--t-text-primary);">Наставник · Хороший запрос даёт ИИ файл, ограничения и критерий готовности</div>
          <div class="ws-mentor-opts">
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s1" value="file" checked /><span>Файл: <code>orders/dedupe.py</code></span></label>
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s1" value="api" checked /><span>Ограничение: API не менять, порядок сохранить</span></label>
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s1" value="crit" checked /><span>Критерий: дубль — <code>user_id + sku + время до минуты</code></span></label>
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s1" value="noise" /><span>Весь проект целиком, пусть ИИ сам разберётся</span></label>
          </div>
          <div class="ws-mentor-feedback ok" id="gm-s1-fb">✓ Верно, лишнего нет: конкретный файл, инварианты и правило дубликата.</div>
          <div class="ws-code-box" id="gm-s1-preview">${escapeHtml(assembledPrompt)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="ws-btn-sm-primary" id="gm-s1-next">Отправить ИИ → Шаг 2</button>
            <button class="ws-btn-sm-ghost" id="gm-s1-fill">Подставить в поле ввода</button>
          </div>
        `;
        const updateS1 = () => {
          const vals = Array.from(mc.querySelectorAll(".gm-s1:checked")).map((c) => c.value);
          const fb = mc.querySelector("#gm-s1-fb");
          if (vals.includes("noise")) {
            fb.className = "ws-mentor-feedback warn";
            fb.textContent = "⚠ Передавать весь проект лишнее - это размоет контекст и перерасходует токены";
          } else if (vals.includes("file") && vals.includes("api") && vals.includes("crit")) {
            fb.className = "ws-mentor-feedback ok";
            fb.textContent = "✓ Верно, лишнего нет: конкретный файл, инварианты и правило дубликата.";
          } else {
            fb.className = "ws-mentor-feedback warn";
            fb.textContent = "Отметьте файл, ограничение API и критерий дубля — иначе ИИ начнёт угадывать.";
          }
        };
        mc.querySelectorAll(".gm-s1").forEach((ch) => ch.addEventListener("change", updateS1));
        mc.querySelector("#gm-s1-fill").addEventListener("click", (e) => {
          e.stopPropagation();
          const ta = inputArea ? inputArea.querySelector(".ws-composer-ta") : null;
          if (ta) { ta.value = assembledPrompt; ta.focus(); }
        });
        mc.querySelector("#gm-s1-next").addEventListener("click", (e) => {
          e.stopPropagation();
          if (appApi) appApi.navigateTo("113:11354");
        });
      } else if (guidedStep === 2) {
        mc.innerHTML = `
          ${stepperHtml}
          <div style="font-size:14px;font-weight:600;color:var(--t-text-primary);">Наставник · Ответ ИИ готов. Что проверите до вставки в файл?</div>
          <div class="ws-code-box">key = (o["user_id"], o["sku"], o["created_at"])</div>
          <div class="ws-mentor-opts">
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s2" value="sec" checked /><span>Время «до минуты»: <code>created_at</code> хранится с секундами? <span class="rt-badge warn" style="margin-left:4px;">Важно</span></span></label>
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s2" value="ord" /><span>Что станет с порядком заказов</span></label>
            <label class="ws-mentor-opt"><input type="checkbox" class="gm-s2" value="emp" /><span>Как ведёт себя пустой список</span></label>
          </div>
          <div class="ws-mentor-feedback ok" id="gm-s2-fb">✓ Верно: в ключе <code>created_at</code> целиком — заказы <code>12:00:05</code> и <code>12:00:41</code> не совпадут.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="ws-btn-sm-primary" id="gm-s2-next">Проверить тестами → Шаг 3</button>
            <button class="ws-btn-sm-ghost" id="gm-s2-ask">Уточнить в чате с ИИ</button>
          </div>
        `;
        mc.querySelector("#gm-s2-next").addEventListener("click", (e) => {
          e.stopPropagation();
          if (appApi) appApi.navigateTo("113:11532");
        });
        mc.querySelector("#gm-s2-ask").addEventListener("click", (e) => {
          e.stopPropagation();
          const ta = inputArea ? inputArea.querySelector(".ws-composer-ta") : null;
          if (ta) {
            ta.value = "created_at приходит с секундами — обрежь до минуты [:16], порядок и API сохрани.";
            ta.focus();
          }
        });
      } else {
        mc.innerHTML = `
          ${stepperHtml}
          <div style="font-size:14px;font-weight:600;color:var(--t-text-primary);">Наставник · Тест <code>test_same_minute</code> падает из-за секунд. Какое решение примете?</div>
          <div class="ws-mentor-opts">
            <label class="ws-mentor-opt"><input type="radio" name="gm-s3" value="slice" checked /><span>Обрезать <code>created_at</code> до минуты: <code>[:16]</code> <span class="rt-badge ok" style="margin-left:4px;">Рекомендую</span></span></label>
            <label class="ws-mentor-opt"><input type="radio" name="gm-s3" value="round" /><span>Округлять секунды до ближайшей минуты</span></label>
            <label class="ws-mentor-opt"><input type="radio" name="gm-s3" value="drop" /><span>Сравнивать только <code>user_id</code> и <code>sku</code></span></label>
          </div>
          <div class="ws-mentor-feedback ok" id="gm-s3-fb">✓ Хороший выбор: округление склеит 12:00:41 и 12:01:20, а без времени пропадут разные заказы.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="ws-btn-sm-primary" id="gm-s3-apply">Применить фикс [:16] и прогнать тесты</button>
            <button class="ws-btn-sm-ghost" id="gm-s3-done">Перейти к разбору →</button>
          </div>
        `;
        mc.querySelectorAll('input[name="gm-s3"]').forEach((r) => {
          r.addEventListener("change", () => {
            const fb = mc.querySelector("#gm-s3-fb");
            if (r.value === "slice") {
              fb.className = "ws-mentor-feedback ok";
              fb.textContent = "✓ Хороший выбор: [:16] выделяет YYYY-MM-DDTHH:MM без склейки соседних минут.";
            } else {
              fb.className = "ws-mentor-feedback warn";
              fb.textContent = "⚠ Осторожно: округление склеит заказы на границе минуты, а отказ от времени удалит повторные покупки";;
            }
          });
        });
        mc.querySelector("#gm-s3-apply").addEventListener("click", async (e) => {
          e.stopPropagation();
          applyCodePatch(
            'ts_minute = str(o.get("created_at") or "")[:16]\nkey = (o["user_id"], o["sku"], ts_minute)',
            null,
            "Обучение · фикс [:16]"
          );
          await runTestsSuite(false);
        });
        mc.querySelector("#gm-s3-done").addEventListener("click", (e) => {
          e.stopPropagation();
          if (appApi) appApi.navigateTo("1:3329");
        });
      }

      mc.querySelectorAll("[data-gnav]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          if (appApi) appApi.navigateTo(b.dataset.gnav);
        });
      });

      chatWrap.appendChild(mc);
    }

    function renderChat() {
      if (!chatWrap) return;
      chatWrap.innerHTML = "";
      if (guidedStep) renderMentorCard();

      state.wsMessages.forEach((m) => {
        if (m.role === "user") {
          const b = document.createElement("div");
          b.className = "ws-msg-user";
          b.textContent = m.text;
          chatWrap.appendChild(b);
          return;
        }

        const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
        const b = document.createElement("div");
        b.className = "ws-msg-ai";
        const srcTag = m.source ? ` · ${escapeHtml(m.source)}` : "";
        b.innerHTML = `<div class="ws-ai-who">ИИ-помощник${srcTag}</div><div class="ws-ai-text">${fmtChatText(m.text)}</div>`;
        if (m.badge && m.badge.text) {
          const badgeEl = document.createElement("div");
          badgeEl.className = "ws-msg-badge " + (m.badge.kind === "ok" ? "ok" : "warn");
          badgeEl.textContent = m.badge.text;
          b.appendChild(badgeEl);
        }

        // Agentic tool-call UI vs Manual insert UI
        if (m.agentTools && m.agentTools.length) {
          m.agentTools.forEach((tc) => {
            const card = document.createElement("div");
            card.className = "ws-tool-card";
            const st = tc.status || "applied";
            const stLbl =
              st === "pending" ? "Ждёт подтверждения"
              : st === "failed" ? "✕ Упало"
              : st === "rejected" ? "Отклонено"
              : "✓ Выполнено";
            const stClass = st === "failed" ? "rejected" : st;
            const codeBlockHtml = tc.snippet
              ? (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml
                  ? window.__CODE_VIEW__.renderDiffHtml(tc.prevCode, tc.fullCode || tc.snippet, { title: tc.target, defaultMode: tc.prevCode ? "diff" : "code" })
                  : `<div class="ws-code-box" style="padding:8px 10px;">${escapeHtml(tc.snippet)}</div>`)
              : "";
            card.innerHTML = `
              <div class="ws-tool-head">
                <span class="ws-tool-name">${escapeHtml(tc.tool)} · ${escapeHtml(tc.target)}</span>
                <span class="ws-tool-status ${stClass}">${stLbl}</span>
              </div>
              ${tc.summary ? `<div style="color:var(--t-text-muted);">${escapeHtml(tc.summary)}</div>` : ""}
              ${codeBlockHtml}
            `;
            if (window.__CODE_VIEW__ && window.__CODE_VIEW__.bindCodeViewToggles) {
              window.__CODE_VIEW__.bindCodeViewToggles(card);
            }
            card.querySelectorAll(".cv-diff-tab, .cv-tab-btn").forEach((tb) => {
              tb.addEventListener("click", () => {
                state.wsManualReviewed = true;
                state.wsDiffsReviewedCount = (state.wsDiffsReviewedCount || 0) + 1;
                persistState();
              });
            });
            if (st === "pending" && tc.fullCode) {
              const acts = document.createElement("div");
              acts.className = "ws-tool-actions";
              const okBtn = document.createElement("button");
              okBtn.className = "ws-btn-sm-primary";
              okBtn.textContent = "✓ Применить правку";
              okBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                tc.status = "applied";
                // Applying code alone is NOT diff review — only opening Diff tab or rejecting counts!
                applyCodePatch(tc.fullCode, m, "Агент · подтверждено");
                showToast(`✓ Правка агента применена к ${tc.target || activeFileName}`);
              });
              const rejBtn = document.createElement("button");
              rejBtn.className = "ws-btn-sm-ghost";
              rejBtn.textContent = "✕ Отклонить";
              rejBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                tc.status = "rejected";
                state.wsManualReviewed = true;
                state.wsDiffsReviewedCount = (state.wsDiffsReviewedCount || 0) + 1;
                persistState();
                renderChat();
                showToast("Правка отклонена");
              });
              acts.appendChild(okBtn);
              acts.appendChild(rejBtn);
              card.appendChild(acts);
            }
            b.appendChild(card);
          });
        } else if (m.code) {
          const cb = document.createElement("div");
          if (window.__CODE_VIEW__ && window.__CODE_VIEW__.renderDiffHtml) {
            cb.innerHTML = window.__CODE_VIEW__.renderDiffHtml(m.prevCode, m.code || m.snippet, { title: activeFileName, defaultMode: m.prevCode ? "diff" : "code" });
            window.__CODE_VIEW__.bindCodeViewToggles(cb);
            cb.querySelectorAll(".cv-diff-tab, .cv-tab-btn").forEach((tb) => {
              tb.addEventListener("click", () => {
                state.wsManualReviewed = true;
                state.wsDiffsReviewedCount = (state.wsDiffsReviewedCount || 0) + 1;
                persistState();
              });
            });
          } else {
            cb.className = "ws-code-box";
            cb.textContent = m.snippet || m.code;
          }
          b.appendChild(cb);
          const btn = document.createElement("button");
          btn.className = "ws-insert-btn" + (m.inserted ? " inserted" : "");
          btn.textContent = m.inserted ? `✓ Вставлено в ${activeFileName}` : `↓ Вставить в ${activeFileName}`;
          if (!m.inserted) {
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              applyCodePatch(m.code, m, "Вставка вручную");
              showToast(`✓ Код вставлен в ${activeFileName}`);
            });
          }
          b.appendChild(btn);
        }

        chatWrap.appendChild(b);
      });

      if (guidedStep && !isStreaming) {
        const chips = document.createElement("div");
        chips.className = "ws-quick-chips";
        [
          "Проверь крайние случаи и пустой список",
          "Объясни сложность O(n)",
          "Упрости код (вынеси _order_key)",
          "Покажи баг 14/22 (убери срез [:16])"
        ].forEach((promptTxt) => {
          const c = document.createElement("button");
          c.className = "ws-chip";
          c.textContent = promptTxt;
          c.addEventListener("click", (e) => {
            e.stopPropagation();
            sendUserPrompt(promptTxt);
          });
          chips.appendChild(c);
        });
        chatWrap.appendChild(chips);
      }

      chatWrap.scrollTop = chatWrap.scrollHeight;
    }

    async function sendUserPrompt(text) {
      const clean = (text || "").trim();
      if (!clean || isStreaming) return;
      isStreaming = true;
      activeChatAbort = typeof AbortController !== "undefined" ? new AbortController() : null;
      state.wsDirty = true;

      const modeNames = { manual: "Ручной", approve: "Агент · подтверждение", auto: "Агент · Авто" };
      const userTurnTs = Date.now();
      const userMsgObj = { time: nowHHMM(), ts: userTurnTs, role: "user", mode: modeNames[state.wsAgentMode], text: clean };
      state.wsMessages.push(userMsgObj);
      state.wsLog.push({ time: nowHHMM(), ts: userTurnTs, tag: "Промпт", text: clean.slice(0, 72) });
      persistState();
      renderChat();
      renderClaudeStyleComposer();

      // Live streaming bubble with animated thinking state + inline Stop button
      const streamBox = document.createElement("div");
      streamBox.className = "ws-msg-ai";
      streamBox.innerHTML = `
        <div class="ws-ai-who">ИИ-помощник · ${modeNames[state.wsAgentMode]}</div>
        <div class="ws-thinking-row" id="ws-thinking-row">
          <span class="ws-thinking-dots"><span></span><span></span><span></span></span>
          <span class="ws-thinking-label">ИИ анализирует задачу…</span>
          <span class="ws-thinking-timer" id="ws-thinking-timer">0с</span>
          <button type="button" class="ws-stop-inline-btn" id="ws-stop-inline" title="Прервать ответ (Esc)">■ Прервать</button>
        </div>
        <div class="ws-ai-text" id="ws-stream-txt" style="display:none;"></div>
      `;
      activeStreamBox = streamBox;
      const stopInline = streamBox.querySelector("#ws-stop-inline");
      if (stopInline) {
        stopInline.addEventListener("click", (e) => {
          e.stopPropagation();
          abortActiveChat();
        });
      }
      chatWrap.appendChild(streamBox);
      chatWrap.scrollTop = chatWrap.scrollHeight;
      const streamTxt = streamBox.querySelector("#ws-stream-txt");
      const thinkRow = streamBox.querySelector("#ws-thinking-row");
      const thinkLbl = streamBox.querySelector(".ws-thinking-label");
      const thinkTimerEl = streamBox.querySelector("#ws-thinking-timer");
      const startedAt = Date.now();
      const thinkInterval = setInterval(() => {
        if (thinkTimerEl) {
          thinkTimerEl.textContent = `${Math.floor((Date.now() - startedAt) / 1000)}с`;
        }
      }, 1000);

      try {
        await AI.streamChat({
          taskId: state.wsTaskId || "orders_dedupe",
          taskProfile: (state.wsTaskMeta && state.wsTaskMeta.taskProfile) || "debug_existing",
          attemptId: state.wsAttemptId || undefined,
          prompt: clean,
          history: state.wsMessages.slice(0, -1),
          currentCode: state.wsCode,
          agentMode: state.wsAgentMode,
          lastTestResult: state.wsLastTestResult || null,
          testsStale: Boolean(state.wsLastTestResult && state.wsLastTestCode !== state.wsCode),
          signal: activeChatAbort ? activeChatAbort.signal : undefined,
          onError(errObj) {
            clearInterval(thinkInterval);
            isStreaming = false;
            activeChatAbort = null;
            if (activeStreamBox && activeStreamBox.parentElement) activeStreamBox.remove();
            activeStreamBox = null;
            // Roll back the unanswered user prompt so failed AI requests consume 0 tokens & 0 prompt slots
            const lastIdx = state.wsMessages.lastIndexOf(userMsgObj);
            if (lastIdx !== -1 && lastIdx === state.wsMessages.length - 1) {
              state.wsMessages.pop();
              persistState();
              renderChat();
            }
            showToast((errObj && errObj.error) || "Сбой ИИ — токены не списаны, попробуйте ещё раз");
            renderClaudeStyleComposer();
            const retryTa = inputArea ? inputArea.querySelector(".ws-composer-ta") : null;
            if (retryTa && !retryTa.value.trim()) {
              retryTa.value = clean;
              retryTa.dispatchEvent(new Event("input"));
            }
          },
          onAbort() {
            clearInterval(thinkInterval);
            isStreaming = false;
            activeChatAbort = null;
            if (activeStreamBox && activeStreamBox.parentElement) activeStreamBox.remove();
            activeStreamBox = null;
            const lastIdx = state.wsMessages.lastIndexOf(userMsgObj);
            if (lastIdx !== -1 && lastIdx === state.wsMessages.length - 1) {
              state.wsMessages.pop();
              persistState();
              renderChat();
            }
            renderClaudeStyleComposer();
          },
          onThinking(st) {
            if (!thinkLbl) return;
            if (st && st.stage === "coding") {
              thinkLbl.textContent = "ИИ формирует код…";
            } else {
              thinkLbl.textContent = "ИИ обдумывает решение…";
            }
          },
          onToken(partial) {
            if (thinkRow) thinkRow.style.display = "none";
            if (streamTxt) {
              streamTxt.style.display = "";
              streamTxt.innerHTML = fmtChatText(partial) + '<span class="ws-stream-caret"></span>';
            }
            chatWrap.scrollTop = chatWrap.scrollHeight;
          },
          async onDone(res) {
            clearInterval(thinkInterval);
            isStreaming = false;
            activeChatAbort = null;
            activeStreamBox = null;
          const prevCodeSnapshot = state.wsCode || "";
          const pendingDecs = Array.isArray(res.pendingDecisions) ? res.pendingDecisions : [];
          const activeFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
          const activeTestFile = (state.wsTaskMeta && state.wsTaskMeta.testFile) || "tests/test_dedupe.py";
          let displayText = String(res.text || "").trim();
          if (res.code) {
            const stripped = displayText.replace(/```\s*(?:python|py)?[\s\S]*?```/gi, "").trim();
            displayText = stripped || `Подготовил изменения для \`${activeFileName}\`.`;
          }
          const srcLower = String(res.source || "").toLowerCase();
          const isFailedAi = Boolean(
            res.failed
            || res.billable === false
            || srcLower.includes("offline")
            || srcLower.includes("no-charge")
            || (!displayText && !res.code)
          );
          const aiMsg = {
            time: nowHHMM(),
            ts: Date.now(),
            role: "ai",
            text: displayText,
            code: res.code,
            prevCode: prevCodeSnapshot,
            snippet: res.snippet || res.code,
            source: res.source,
            inserted: false,
            gated: Boolean(res.gated),
            failed: isFailedAi,
            billable: !isFailedAi,
            pendingDecisions: pendingDecs,
            agentTools: []
          };

          if (isFailedAi) {
            aiMsg.badge = {
              kind: "warn",
              text: "Сбой ответа ИИ · токены не списаны"
            };
          } else if (pendingDecs.length) {
            const titles = pendingDecs.map((d) => d.title).filter(Boolean);
            aiMsg.badge = {
              kind: "warn",
              text: "Ждёт вашего решения: " + titles.join(", ")
            };
          }

          if (res.code && state.wsAgentMode === "approve") {
            aiMsg.agentTools.push(
              { tool: "read_file", target: activeFileName, status: "applied", summary: "Прочитан текущий файл" },
              { tool: "edit_file", target: activeFileName, status: "pending", summary: res.toolSummary || "Предложена правка файла", snippet: res.snippet || res.code, fullCode: res.code, prevCode: prevCodeSnapshot }
            );
          } else if (res.code && state.wsAgentMode === "auto") {
            applyCodePatch(res.code, null, "Авто-агент");
            const testEv = await runTestsSuite(true);
            aiMsg.inserted = true;
            aiMsg.badge = { kind: testEv.allPassed ? "ok" : "warn", text: testEv.allPassed ? `✓ Авто-агент: тесты ${testEv.passed}/${testEv.total}` : `⚠ Авто-агент: ${testEv.passed}/${testEv.total}` };
            aiMsg.agentTools.push(
              { tool: "read_file", target: activeFileName, status: "applied", summary: "Прочитан текущий файл" },
              { tool: "edit_file", target: activeFileName, status: "applied", summary: res.toolSummary || "Правка применена автоматически", snippet: res.snippet || res.code, fullCode: res.code, prevCode: prevCodeSnapshot },
              { tool: "run_tests", target: `pytest ${activeTestFile}`, status: testEv.allPassed ? "applied" : "failed", summary: `${testEv.passed}/${testEv.total} · ${testEv.duration}` }
            );
          }

          state.wsMessages.push(aiMsg);
          if (srcLower.includes("offline") || srcLower.includes("stub")) {
            updateLlmStatusUi(false);
          } else if (srcLower.includes("neuroadapter") || srcLower.includes("lm studio")) {
            updateLlmStatusUi(true);
          }
          // Update token usage counter ONLY on billable (non-failed) AI turns; never fabricate tokens on 0/failure!
          if (!isFailedAi) {
            const hasRealUsage = res.usage && typeof res.usage.input === "number" && typeof res.usage.output === "number";
            const addIn = hasRealUsage
              ? Math.max(0, res.usage.input)
              : (540 + Math.round(clean.length * 1.4) + (state.wsAgentMode === "auto" ? 280 : 0));
            const addOut = hasRealUsage
              ? Math.max(0, res.usage.output)
              : (190 + Math.round(((res.text || "").length + (res.code || "").length) * 0.45));
            state.wsTokens.input += addIn;
            state.wsTokens.output += addOut;
          }
          persistState();
          renderAgentHeader();
          renderClaudeStyleComposer();
    if (AI && AI.syncBackendConfig) {
      AI.syncBackendConfig().then(() => {
        if (inputArea && document.contains(inputArea)) renderClaudeStyleComposer();
      });
    }
          renderChat();
          renderRightPane();
        }
      });
      } finally {
        clearInterval(thinkInterval);
        activeChatAbort = null;
        activeStreamBox = null;
        if (isStreaming) {
          isStreaming = false;
          renderClaudeStyleComposer();
        }
      }
    }

    // 4c. Right Pane (Editable Files IDE / Live Tests / Log)
    const tabFiles = rightPanel ? rightPanel.querySelector('[data-nm="Вкладка / Файлы"]') : null;
    const tabTests = rightPanel ? rightPanel.querySelector('[data-nm="Вкладка / Тесты"]') : null;
    const tabLog = rightPanel ? rightPanel.querySelector('[data-nm="Вкладка / Журнал"]') : null;
    const rightTabsStrip =
      (tabFiles && tabFiles.parentElement) ||
      (rightPanel ? rightPanel.querySelector('[data-nm="Вкладки"] [data-nm="Вкладки"]') : null);
    const rightTabsOuter = rightTabsStrip ? rightTabsStrip.parentElement : null;

    if (rightTabsOuter) {
      rightTabsOuter.style.position = "relative";
      rightTabsOuter.style.left = "0";
      rightTabsOuter.style.top = "0";
      rightTabsOuter.style.width = "100%";
      rightTabsOuter.style.height = "45px";
      rightTabsOuter.style.borderBottom = "1px solid var(--t-border-default)";
      rightTabsOuter.style.boxSizing = "border-box";
    }
    if (rightTabsStrip) {
      rightTabsStrip.classList.add("ws-right-tabbar");
    }
    [tabFiles, tabTests, tabLog].forEach((tEl) => {
      if (!tEl) return;
      tEl.classList.add("ws-right-tab");
      const txts = tEl.querySelectorAll(".ft");
      txts.forEach((sub, sIdx) => {
        sub.style.position = "relative";
        sub.style.left = "auto";
        sub.style.top = "auto";
        sub.style.width = "auto";
        sub.style.height = "auto";
        sub.style.whiteSpace = "nowrap";
        if (sIdx === 1 && (tEl === tabTests || tEl === tabLog)) {
          sub.classList.add("ws-tab-count");
        }
      });
    });

    function updateRunsCounter() {
      const runCountTxt = runsFooter ? runsFooter.querySelector(".ft") : null;
      if (runCountTxt) {
        runCountTxt.textContent = state.wsTestRunLimit != null
          ? `Запусков: ${state.wsRuns} / ${state.wsTestRunLimit}`
          : `Запусков: ${state.wsRuns}`;
      }
    }

    function getCurrentTestPreview() {
      if (state.wsLastTestResult) return state.wsLastTestResult;
      const curId = state.wsTaskId || "orders_dedupe";
      if (curId === "orders_dedupe") {
        return AI.evaluateDedupeCode(state.wsCode);
      }
      const info = getActiveTaskInfo();
      return {
        pending: true,
        passed: 0,
        total: info.smokeTotal || 3,
        allPassed: false,
        duration: "—",
        failedSummary: "Нажмите «Запустить тесты», чтобы прогнать smoke-тесты на сервере",
        tests: []
      };
    }

    function updateTabUnderline() {
      const ev = getCurrentTestPreview();
      [[tabFiles, "files"], [tabTests, "tests"], [tabLog, "log"]].forEach(([el, key]) => {
        if (!el) return;
        const act = state.wsActiveTab === key;
        el.classList.toggle("is-active", act);
        el.style.borderBottomWidth = "";
        el.style.borderBottomColor = "";
        const txts = el.querySelectorAll(".ft");
        if (txts[0]) {
          txts[0].style.color = act ? "var(--t-text-primary)" : "var(--t-text-muted)";
          txts[0].style.fontWeight = act ? "500" : "400";
        }
        if (key === "tests" && txts[1]) {
          txts[1].textContent = ev.pending ? `—/${ev.total}` : `${ev.passed}/${ev.total}`;
          txts[1].style.color = ev.pending
            ? "var(--t-text-muted)"
            : ev.allPassed
              ? "var(--t-status-positive)"
              : "var(--t-status-negative)";
        }
        if (key === "log" && txts[1]) {
          txts[1].textContent = String(state.wsLog.length);
        }
      });
      const mobileRightTab = root.querySelector('.ws-mobile-tab[data-pane="right"]');
      if (mobileRightTab) {
        const badge = mobileRightTab.querySelector(".ws-mobile-tab-badge");
        if (badge) badge.textContent = ev.pending ? `—/${ev.total}` : `${ev.passed}/${ev.total}`;
      }
    }

    function buildFileTree(taskFiles) {
      const rootNode = { folders: new Map(), files: [] };
      taskFiles.forEach((f, idx) => {
        const parts = String(f.name || "").split("/").filter(Boolean);
        if (!parts.length) return;
        let cur = rootNode;
        for (let i = 0; i < parts.length - 1; i++) {
          const seg = parts[i];
          if (!cur.folders.has(seg)) {
            cur.folders.set(seg, { name: seg, path: parts.slice(0, i + 1).join("/"), folders: new Map(), files: [] });
          }
          cur = cur.folders.get(seg);
        }
        cur.files.push({ file: f, idx, basename: parts[parts.length - 1] });
      });
      return rootNode;
    }

    function renderRightPane() {
      if (!tabBody) return;
      updateTabUnderline();
      tabBody.innerHTML = "";
      const view = document.createElement("div");
      view.className = "ws-pane-view";

      if (state.wsActiveTab === "files") {
        const curTaskId = state.wsTaskId || "orders_dedupe";
        const isMetaReady = state.wsTaskMeta && state.wsTaskMeta.taskId === curTaskId;
        if (curTaskId !== "orders_dedupe" && !isMetaReady) {
          const loadingBox = document.createElement("div");
          loadingBox.style.cssText = "padding:18px;border-radius:10px;border:1px dashed var(--t-border-default);color:var(--t-text-muted);font-size:13px;text-align:center;";
          loadingBox.textContent = "Загрузка файлов задачи…";
          view.appendChild(loadingBox);
          tabBody.appendChild(view);
          return;
        }
        const taskFiles =
          (isMetaReady && Array.isArray(state.wsTaskMeta.files) && state.wsTaskMeta.files.length)
            ? state.wsTaskMeta.files
            : CAT.workspace.files;
        if (state.wsActiveFile >= taskFiles.length) state.wsActiveFile = 0;

        if (!state.wsOpenFolders || typeof state.wsOpenFolders !== "object") {
          state.wsOpenFolders = {};
        }
        const explorerOpen = state.wsExplorerOpen !== false;

        const explorer = document.createElement("div");
        explorer.className = "ws-explorer";

        const folderSvg = `<svg class="ws-tree-ico" width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M1.75 3.5C1.75 2.81 2.31 2.25 3 2.25H6.15C6.53 2.25 6.89 2.43 7.12 2.73L7.85 3.75H13C13.69 3.75 14.25 4.31 14.25 5V12.25C14.25 12.94 13.69 13.5 13 13.5H3C2.31 13.5 1.75 12.94 1.75 12.25V3.5Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>`;
        const fileSvg = `<svg class="ws-tree-ico" width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M3.5 2.25H9.4L12.75 5.6V13.25C12.75 13.66 12.41 14 12 14H3.5C3.09 14 2.75 13.66 2.75 13.25V3C2.75 2.59 3.09 2.25 3.5 2.25Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M9.25 2.5V5.75H12.5" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>`;
        const chevSvg = `<svg class="ws-tree-chev" width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

        const expHead = document.createElement("button");
        expHead.type = "button";
        expHead.className = "ws-explorer-head" + (explorerOpen ? " is-open" : "");
        expHead.innerHTML = `
          <span class="ws-explorer-title">${folderSvg}<span>Файлы проекта</span></span>
          <span class="ws-explorer-meta">
            <span class="ws-explorer-count">${taskFiles.length}</span>
            ${chevSvg}
          </span>
        `;
        expHead.addEventListener("click", (e) => {
          e.stopPropagation();
          state.wsExplorerOpen = !explorerOpen;
          persistState();
          renderRightPane();
        });
        explorer.appendChild(expHead);

        if (explorerOpen) {
          const treeEl = document.createElement("div");
          treeEl.className = "ws-explorer-tree";
          const treeData = buildFileTree(taskFiles);

          const renderTreeBranch = (node, container, depth) => {
            const folders = Array.from(node.folders.values()).sort((a, b) => a.name.localeCompare(b.name));
            folders.forEach((fNode) => {
              const isOpen = state.wsOpenFolders[fNode.path] !== false;
              const fBtn = document.createElement("button");
              fBtn.type = "button";
              fBtn.className = "ws-tree-folder" + (isOpen ? " is-open" : "");
              fBtn.style.paddingLeft = `${10 + depth * 14}px`;
              fBtn.innerHTML = `${chevSvg}${folderSvg}<span class="ws-tree-name">${escapeHtml(fNode.name)}</span>`;
              fBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                state.wsOpenFolders[fNode.path] = !isOpen;
                persistState();
                renderRightPane();
              });
              container.appendChild(fBtn);

              if (isOpen) {
                const subWrap = document.createElement("div");
                subWrap.className = "ws-tree-children";
                renderTreeBranch(fNode, subWrap, depth + 1);
                container.appendChild(subWrap);
              }
            });

            const files = node.files.slice().sort((a, b) => a.basename.localeCompare(b.basename));
            files.forEach((item) => {
              const isAct = state.wsActiveFile === item.idx;
              const isEditable = item.idx === 0;
              const fileBtn = document.createElement("button");
              fileBtn.type = "button";
              fileBtn.className = "ws-tree-file" + (isAct ? " active" : "");
              fileBtn.style.paddingLeft = `${24 + depth * 14}px`;
              fileBtn.title = item.file.name;
              fileBtn.innerHTML = `
                <span class="ws-tree-file-main">${fileSvg}<span class="ws-tree-name">${escapeHtml(item.basename)}</span></span>
                <span class="ws-tree-badge ${isEditable ? "edit" : "ro"}">${isEditable ? '<svg class="ui-ico" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.5 2.5l2 2-7.5 7.5-2.5.5.5-2.5 7.5-7.5z"/></svg>' : "RO"}</span>
              `;
              fileBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                state.wsActiveFile = item.idx;
                renderRightPane();
              });
              container.appendChild(fileBtn);
            });
          };

          renderTreeBranch(treeData, treeEl, 0);
          explorer.appendChild(treeEl);
        }
        view.appendChild(explorer);

        const isMain = state.wsActiveFile === 0;
        const activeF = taskFiles[state.wsActiveFile] || taskFiles[0];
        const edWrap = document.createElement("div");
        edWrap.className = "ws-editor-wrap";
        const editorCode = isMain ? state.wsCode : activeF.code;
        if (window.__CODE_VIEW__ && window.__CODE_VIEW__.mountHighlightedEditor) {
          activeEditorHandle = window.__CODE_VIEW__.mountHighlightedEditor(edWrap, {
            code: editorCode,
            starterCode: isMain ? taskFiles[0].code : undefined,
            fileName: activeF.name,
            readOnly: !isMain,
            onChange(val) {
              state.wsCode = val;
              state.wsLastTestResult = null;
              state.wsEditedManually = true;
              state.wsDirty = true;
              persistState();
              scheduleDraftAutosave();
              updateTabUnderline();
            },
            async onSave(val, meta) {
              state.wsCode = val;
              state.wsLastTestResult = null;
              state.wsEditedManually = true;
              state.wsDirty = true;
              await flushDraftSaveNow();
              updateTabUnderline();
              if (!meta || !meta.silent) {
                showToast(`✓ Код ${activeF.name} сохранён`);
              }
            },
            onReset() {
              state.wsCode = taskFiles[0].code;
              state.wsLastTestResult = null;
              state.wsEditedManually = false;
              persistState();
              scheduleDraftAutosave();
              renderRightPane();
              showToast(`Код ${activeF.name} сброшен`);
            },
            onCopy(val) {
              if (navigator.clipboard) navigator.clipboard.writeText(val).catch(() => {});
              showToast("✓ Код скопирован");
            }
          });
        } else {
          edWrap.innerHTML = `
            <div class="ws-editor-bar">
              <span>${escapeHtml(activeF.name)} ${isMain ? "· редактируемый" : "· только чтение"}</span>
              <div style="display:flex;gap:6px;">
                ${isMain ? `<button class="ws-btn-sm-ghost" id="ws-reset-code" style="padding:2px 7px;font-size:11px;">Сбросить</button>` : ""}
                <button class="ws-btn-sm-ghost" id="ws-copy-code" style="padding:2px 7px;font-size:11px;">Копировать</button>
              </div>
            </div>
            <textarea class="ws-editor-ta" ${isMain ? "" : "readonly"} spellcheck="false"></textarea>
          `;
          const ta = edWrap.querySelector("textarea");
          ta.value = editorCode;
        }
        view.appendChild(edWrap);
      } else if (state.wsActiveTab === "tests") {
        const ev = getCurrentTestPreview();
        const col = ev.pending
          ? "var(--t-text-primary)"
          : ev.allPassed
            ? "var(--t-status-positive)"
            : "var(--t-status-negative)";
        const curFileName = (state.wsTaskMeta && state.wsTaskMeta.file) || getActiveTaskInfo().file;
        const isSmokeMode = state.wsTaskMeta && state.wsTaskMeta.testVisibility === "smoke_plus_hidden";
        view.innerHTML = `
          <div>
            <div style="font-size:28px;line-height:32px;font-weight:600;color:${col};">${ev.pending ? `0 из ${ev.total}` : `${ev.passed} из ${ev.total}`}</div>
            <div style="font-size:13px;color:var(--t-text-muted);margin-top:4px;">${ev.pending ? `Smoke-тесты ещё не запускались · файл ${escapeHtml(curFileName)}` : ev.allPassed ? (isSmokeMode ? "Базовые smoke-тесты прошли · скрытые проверки запустятся при сдаче" : "Все тесты проекта прошли") : `Есть падения — исправьте ${escapeHtml(curFileName)} и перезапустите`} · ${ev.duration}</div>
            <div style="font-family:'IBM Plex Mono',monospace;font-size:12px;color:${col};margin-top:4px;">${escapeHtml(ev.failedSummary)}</div>
          </div>
        `;
        const list = document.createElement("div");
        list.style.cssText = "display:flex;flex-direction:column;gap:6px;";
        ev.tests.forEach((t) => {
          const r = document.createElement("div");
          r.className = "ws-test-row";
          if (!t.pass) r.style.background = "var(--t-pill-negative-bg)";
          r.innerHTML = `
            <div style="min-width:0;">
              <div><span style="color:${t.pass ? "var(--t-status-positive)" : "var(--t-status-negative)"};margin-right:6px;">${t.pass ? "✓" : "✕"}</span>${escapeHtml(t.name)}</div>
              ${!t.pass && t.err ? `<div style="font-size:11px;color:var(--t-pill-negative-ink);margin-top:3px;white-space:normal;">${escapeHtml(t.err)}</div>` : ""}
            </div>
            <span style="color:var(--t-text-faint);flex-shrink:0;">${t.ms}</span>
          `;
          list.appendChild(r);
        });
        view.appendChild(list);
      } else {
        const head = document.createElement("div");
        head.style.cssText = "font-size:13px;color:var(--t-text-muted);";
        head.textContent = `Хронология действий (${state.wsLog.length}) — идёт в итоговый отчёт`;
        view.appendChild(head);
        state.wsLog.slice().reverse().forEach((item) => {
          const r = document.createElement("div");
          r.className = "ws-log-row";
          r.innerHTML = `<span class="ws-log-time">${escapeHtml(item.time)}</span><span class="ws-log-tag">${escapeHtml(item.tag)}</span><span style="color:var(--t-text-primary);">${escapeHtml(item.text)}</span>`;
          view.appendChild(r);
        });
      }

      tabBody.appendChild(view);
    }

    [[tabFiles, "files"], [tabTests, "tests"], [tabLog, "log"]].forEach(([el, key]) => {
      if (!el) return;
      el.classList.add("is-clickable");
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        state.wsActiveTab = key;
        renderRightPane();
      });
    });

    if (runsFooter) {
      updateRunsCounter();
      const runBtn = runsFooter.querySelector('[data-nm="Кнопка / Запустить тесты"]');
      if (runBtn) {
        runBtn.classList.add("is-clickable");
        runBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const lbl = runBtn.querySelector(".ft");
          if (lbl) lbl.textContent = "Запуск…";
          setTimeout(() => {
            if (lbl) lbl.textContent = "Запустить тесты";
            runTestsSuite(false);
          }, 480);
        });
      }
    }

    // 4d. Redesigned Progressive Hints (clean normal-flow cards + zero overlap) + Collapse
    if (condPanel) {
      condPanel.classList.add("fn-scroll");
      const bodyCond = condPanel.querySelector('[data-nm="Текст условия"]');
      if (bodyCond) {
        const renderConditionAndHints = () => {
          const curTaskId = state.wsTaskId || "orders_dedupe";
          const taskHints =
            (CAT.workspace.hintsByTask && CAT.workspace.hintsByTask[curTaskId]) || CAT.workspace.hints;
          const total = taskHints.length;
          const shownCount = Math.max(1, Math.min(total, state.wsHintIdx || 1));
          const left = total - shownCount;
          const hintsHtml = taskHints
            .slice(0, shownCount)
            .map(
              (h, idx) => `
              <div class="ws-hint-card">
                <span class="ws-hint-badge">Подсказка ${idx + 1} из ${total}</span>
                <div class="ws-hint-text">${escapeHtml(h.replace(/^Подсказка\s*\d+\.\s*/i, ""))}</div>
              </div>`
            )
            .join("");

          const curTaskInfo = getActiveTaskInfo();
          const activeCatalogTask = (CAT.tasksCatalog || []).find((t) => t.title === curTaskInfo.title);
          const RUNNABLE_TASKS = [
            { id: "orders_dedupe", label: "Сервис заказов: дедупликация (Бэкенд · debug)" },
            { id: "django_prod_500", label: "Прод упал с 500: инцидент Django + PostgreSQL (Бэкенд · инцидент)" },
            { id: "wallet_concurrency", label: "Гонки и утечки в Django-кошельке (Бэкенд · 20 потоков)" },
            { id: "ml_leakage_cv", label: "Утечка признаков в модели (ML · debug · скрытые тесты)" },
            { id: "demand_forecast", label: "Прогноз спроса в Магнит Косметик (ML · ритейл · скрытые тесты)" },
            { id: "data_cleaning", label: "Очистка датасета заказов (Данные · с нуля · скрытые тесты)" },
            { id: "ab_campaign_design", label: "Запуск A/B/n-кампании: стратификация и сплит (A/B · с нуля · 25 групп)" },
            { id: "ab_splitter_debug", label: "Аудит мульти-кампанийного A/B-сплиттера (A/B · debug · слои и SRM)" }
          ];
          const whatHtml = activeCatalogTask
            ? `<details class="ws-what-details">
                <summary class="ws-what-summary">
                  <span>Что проверяет эта задача</span>
                  <span class="ws-what-chev" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </span>
                </summary>
                <div class="ws-what-body">
                  <ul class="task-tests-list ws-what-list">
                    ${activeCatalogTask.testsWhat.map((b) => `<li>${fmtBoldText(b)}</li>`).join("")}
                  </ul>
                </div>
              </details>`
            : "";

          const takenHints = !isInterview && Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : [];
          const tieredTakenHtml = takenHints
            .map(
              (h) => `
              <div class="ws-hint-card">
                <span class="ws-hint-badge">L${h.level} · −${h.penalty} б.</span>
                <div class="ws-hint-text">${escapeHtml(h.text)}</div>
              </div>`
            )
            .join("");
          const hintsSectionHtml = !isInterview
            ? `<div class="ws-hints-section">
                ${tieredTakenHtml}
                <button type="button" class="ws-hint-btn" id="ws-open-hint-btn">
                  ${MODE_ICONS.hint}
                  <span>${takenHints.length > 0 ? `Подсказки (открыто ${takenHints.length}/3)` : "Запросить подсказку (L1–L3)"}</span>
                </button>
              </div>
              <div class="ws-hint-foot">В тренировке подсказки открываются по желанию и снижают балл по уровню (L1 −4, L2 −10, L3 −22 б.). В собеседовании отключены.</div>`
            : "";

          const taskMeta = state.wsTaskMeta && state.wsTaskMeta.taskId === curTaskId ? state.wsTaskMeta : null;
          const briefHtml = taskMeta && taskMeta.brief
            ? `<p class="ws-cond-desc">${escapeHtml(taskMeta.brief)}</p>
               <p class="ws-cond-desc" style="font-size:12px;color:var(--t-text-muted);">Файл: <code>${escapeHtml(taskMeta.file || "")}</code></p>`
            : `<p class="ws-cond-desc">${escapeHtml(curTaskInfo.leadDesc)} ${escapeHtml(curTaskInfo.ruleDesc)}</p>
               <p class="ws-cond-desc" style="font-size:12px;color:var(--t-text-muted);">Файл: <code>${escapeHtml(curTaskInfo.file)}</code></p>`;

          const switcherHtml = !guidedStep
            ? `<div style="display:flex;flex-direction:column;gap:4px;margin-bottom:8px;">
                <label for="ws-task-select" style="font-size:12px;font-weight:500;color:var(--t-text-muted);">Активная задача</label>
                <select id="ws-task-select" class="ns-select" style="width:100%;height:34px;font-size:12.5px;">
                  ${RUNNABLE_TASKS.map((t) => `<option value="${t.id}" ${t.id === curTaskId ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
                </select>
              </div>`
            : "";

          bodyCond.className = "ws-cond-flow";
          bodyCond.style.top = "48px";
          bodyCond.style.left = "0";
          bodyCond.style.width = "100%";
          bodyCond.innerHTML = `
            ${switcherHtml}
            ${briefHtml}
            ${whatHtml}
            ${hintsSectionHtml}
          `;
          const taskSel = bodyCond.querySelector("#ws-task-select");
          if (taskSel) {
            taskSel.addEventListener("change", async () => {
              const nextId = taskSel.value;
              if (!nextId || nextId === state.wsTaskId) return;
              await loadTaskIntoWorkspace(nextId, true);
            });
          }
          const btn = bodyCond.querySelector("#ws-open-hint-btn");
          if (btn && !isInterview) {
            btn.addEventListener("click", (e) => {
              e.stopPropagation();
              openTieredHintModal();
            });
          }
          refreshCondPanel = renderConditionAndHints;
        };

        const wsTitleEl = Array.from(root.querySelectorAll(".ws-topbar .ft")).find((t) =>
          t.textContent.includes("Сервис заказов: дедупликация") ||
          t.textContent.includes("Утечка признаков") ||
          t.textContent.includes("Очистка датасета") ||
          t.textContent.includes("Прод упал с 500") ||
          t.textContent.includes("Гонки и утечки") ||
          t.textContent.includes("Прогноз спроса")
        );
        function syncWorkspaceTopbarTitle(customTitle) {
          if (wsTitleEl) {
            wsTitleEl.textContent = customTitle || getActiveTaskInfo().title;
          }
        }
        syncWorkspaceTopbarTitle();

        async function loadTaskIntoWorkspace(taskId, resetSession) {
          if (!AI || !AI.fetchTaskStarter) return;
          const requestedId = taskId || state.wsTaskId || "orders_dedupe";
          const payload = await AI.fetchTaskStarter(requestedId);
          if (!payload || !payload.ok) return;
          // Ignore stale async response if user switched tasks meanwhile
          if (state.wsTaskId && state.wsTaskId !== requestedId) return;
          state.wsTaskId = payload.taskId || requestedId;
          state.wsTaskMeta = payload;
          if (resetSession || !state.wsDirty) {
            state.wsCode = payload.code || "";
            state.wsMessages = [];
            state.wsLog = [];
            state.wsRuns = 0;
            state.wsTokens = { input: 0, output: 0 };
            state.wsHintIdx = 1;
            state.wsActiveFile = 0;
            state.wsDirty = false;
            state.wsVerifiedBeforeInsert = false;
            state.wsManualReviewed = false;
            state.wsDiffsReviewedCount = 0;
            state.wsEditedManually = false;
            state.wsLastTestResult = null;
            state.wsLastTestCode = "";
            state.wsComprehensionAnswers = [];
          }
          persistState();
          syncWorkspaceTopbarTitle(payload.title);
          renderConditionAndHints();
          renderAgentHeader();
          renderChat();
          renderRightPane();
          updateRunsCounter();
          if (typeof root.__refreshWsHistoryBadge === "function") {
            root.__refreshWsHistoryBadge(state.wsTaskId);
          }
          if (resetSession) showToast(`Открыта задача: ${payload.title || taskId}`);
        }

        // Expose live code loader for LeetCode-style Task History modal ("Загрузить код в редактор")
        window.__ACTIVE_WS_LOAD_CODE__ = (codeTxt, summary) => {
          if (typeof codeTxt !== "string") return;
          state.wsCode = codeTxt;
          state.wsDirty = true;
          state.wsEditedManually = true;
          state.wsTab = "files";
          state.wsActiveFile = 0;
          persistState();
          renderRightPane();
          if (typeof scheduleDraftSave === "function") scheduleDraftSave();
          const numTxt = summary && summary.attemptNumber ? ` #${summary.attemptNumber}` : "";
          showToast(`Код из попытки${numTxt} загружен в редактор`);
        };

        renderConditionAndHints();
        if (!state.wsTaskMeta || state.wsTaskMeta.taskId !== (state.wsTaskId || "orders_dedupe")) {
          loadTaskIntoWorkspace(state.wsTaskId || "orders_dedupe", false);
        }

        // Add "Начать задание заново" button in Training & Guided Hints workspace topbar
        if (!isInterview && topBar && !topBar.querySelector("#ws-restart-task-btn")) {
          const restartBtn = document.createElement("button");
          restartBtn.type = "button";
          restartBtn.id = "ws-restart-task-btn";
          restartBtn.className = "ws-restart-task-btn";
          restartBtn.title = "Сбросить диалог и код к исходному состоянию";
          restartBtn.innerHTML = '<span>↺</span><span class="ws-restart-label">Начать задание заново</span>';
          restartBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (state.wsDirty || (state.wsMessages && state.wsMessages.length)) {
              const ok = await confirmRestartTaskModal();
              if (!ok) return;
            }
            const tid = state.wsTaskId || "orders_dedupe";
            resetWorkspaceSession(tid);
            state.wsAttemptId = null;
            state.wsHintsTaken = [];
            await loadTaskIntoWorkspace(tid, true);
            const authR = window.__APP_AUTH__;
            if (authR && authR.isHttp && authR.startAttempt) {
              const nr = await authR.startAttempt({ taskId: tid, mode: guidedStep ? "guided" : "training", forceNew: true });
              if (nr.ok) applyServerAttemptData(nr);
            }
            if (typeof renderAgentHeader === "function") renderAgentHeader();
            if (typeof renderChat === "function") renderChat();
            if (typeof renderClaudeStyleComposer === "function") renderClaudeStyleComposer();
            if (typeof renderRightPane === "function") renderRightPane();
            if (typeof updateRunsCounter === "function") updateRunsCounter();
            showToast("✓ Задание начато заново");
          });
          topBar.appendChild(restartBtn);
        }
      }

      const collapseBtn = condPanel.querySelector('[data-nm="Кнопка / Свернуть"]');
      const condHeader = condPanel.firstElementChild;
      if (condHeader) {
        condHeader.style.width = "100%";
      }
      if (collapseBtn && dialogPanel) {
        collapseBtn.style.left = "auto";
        collapseBtn.style.right = "12px";
        collapseBtn.classList.add("is-clickable");
        collapseBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          state.wsCollapsed = !state.wsCollapsed;
          const lbl = collapseBtn.querySelector(".ft");
          const condHeaderTitle = condHeader ? condHeader.querySelector(".ft") : null;
          if (state.wsCollapsed) {
            condPanel.style.width = "116px";
            if (bodyCond) bodyCond.style.display = "none";
            if (condHeaderTitle && condHeaderTitle !== lbl) condHeaderTitle.style.display = "none";
            if (lbl) lbl.textContent = "Условие →";
            collapseBtn.style.right = "auto";
            collapseBtn.style.left = "8px";
          } else {
            const restoredW = (state.wsPaneWidths && state.wsPaneWidths.left) || 300;
            condPanel.style.width = restoredW + "px";
            if (bodyCond) bodyCond.style.display = "flex";
            if (condHeaderTitle) condHeaderTitle.style.display = "";
            if (lbl) lbl.textContent = "Свернуть";
            collapseBtn.style.left = "auto";
            collapseBtn.style.right = "12px";
          }
        });
      }
    }

    // 4e. Resizable Workspace Splitters (Condition | Dialog | Right Pane)
    if (condPanel && dialogPanel && rightPanel && condPanel.parentElement === dialogPanel.parentElement) {
      const sheetEl = condPanel.parentElement;
      const getLayoutMode = () => (state.wsLayoutMode === "code-main" ? "code-main" : "chat-main");
      const getSideRightPanel = () => (getLayoutMode() === "code-main" ? dialogPanel : rightPanel);
      const getCenterPanel = () => (getLayoutMode() === "code-main" ? rightPanel : dialogPanel);
      const getSavedWidths = () => (getLayoutMode() === "code-main" ? state.wsPaneWidthsCodeMain : state.wsPaneWidths);
      const setSavedWidths = (val) => {
        if (getLayoutMode() === "code-main") state.wsPaneWidthsCodeMain = val;
        else state.wsPaneWidths = val;
      };

      const applyPaneWidths = (lw, rw) => {
        const sheetW = sheetEl.clientWidth || window.innerWidth || 1424;
        const sideR = getSideRightPanel();
        const minCenter = getLayoutMode() === "code-main" ? 320 : 240;
        const minRight = getLayoutMode() === "code-main" ? 280 : 300;
        if (lw !== null && lw !== undefined) {
          const curR = sideR.getBoundingClientRect().width || 440;
          const maxL = Math.max(180, Math.min(640, sheetW - curR - minCenter - 16));
          condPanel.style.width = Math.max(180, Math.min(maxL, Math.round(lw))) + "px";
        }
        if (rw !== null && rw !== undefined) {
          const curL = condPanel.getBoundingClientRect().width || 300;
          const maxR = Math.max(minRight, sheetW - curL - minCenter - 16);
          sideR.style.width = Math.max(minRight, Math.min(maxR, Math.round(rw))) + "px";
        }
      };

      const makeResizer = (side) => {
        const handle = document.createElement("div");
        handle.className = "ws-resizer";
        handle.dataset.wsResizer = side;
        handle.title = "Потяните, чтобы изменить ширину окна (двойной клик — сброс)";

        handle.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          setSavedWidths(null);
          state.wsCollapsed = false;
          persistState();
          condPanel.style.width = "";
          dialogPanel.style.width = "";
          rightPanel.style.width = "";
          showToast("Ширина окон сброшена по умолчанию");
        });

        handle.addEventListener("mousedown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const sideR = getSideRightPanel();
          const startLeftW = condPanel.getBoundingClientRect().width;
          const startRightW = sideR.getBoundingClientRect().width;
          handle.classList.add("active");
          document.body.classList.add("ws-resizing");

          if (side === "left" && state.wsCollapsed) {
            state.wsCollapsed = false;
            const bodyCondEl = condPanel.querySelector('[data-nm="Текст условия"]');
            const cBtn = condPanel.querySelector('[data-nm="Кнопка / Свернуть"]');
            const cLbl = cBtn ? cBtn.querySelector(".ft") : null;
            const cTitle = condPanel.firstElementChild ? condPanel.firstElementChild.querySelector(".ft") : null;
            if (bodyCondEl) bodyCondEl.style.display = "flex";
            if (cTitle) cTitle.style.display = "";
            if (cLbl) cLbl.textContent = "Свернуть";
            if (cBtn) { cBtn.style.left = "auto"; cBtn.style.right = "12px"; }
          }

          const onMove = (ev) => {
            const dx = ev.clientX - startX;
            if (side === "left") applyPaneWidths(startLeftW + dx, null);
            else applyPaneWidths(null, startRightW - dx);
          };

          const onUp = () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            handle.classList.remove("active");
            document.body.classList.remove("ws-resizing");
            setSavedWidths({
              left: Math.round(condPanel.getBoundingClientRect().width),
              right: Math.round(getSideRightPanel().getBoundingClientRect().width)
            });
            persistState();
          };

          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        });

        return handle;
      };

      const leftResizer = makeResizer("left");
      const rightResizer = makeResizer("right");

      const applyWorkspaceLayout = (mode, opts) => {
        const nextMode = mode === "code-main" ? "code-main" : "chat-main";
        state.wsLayoutMode = nextMode;
        root.dataset.wsLayout = nextMode;
        root.querySelectorAll("#ns-ws-layout-switch [data-ws-layout]").forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.wsLayout === nextMode);
        });

        // Clear inline widths before reordering so the new center panel expands cleanly via flex: 1
        dialogPanel.style.width = "";
        rightPanel.style.width = "";
        if (!state.wsCollapsed) condPanel.style.width = "";

        // Reorder panels & resizers cleanly: [cond] [resizerL] [center] [resizerR] [sideRight]
        const centerPane = nextMode === "code-main" ? rightPanel : dialogPanel;
        const sideRightPane = nextMode === "code-main" ? dialogPanel : rightPanel;
        sheetEl.appendChild(condPanel);
        sheetEl.appendChild(leftResizer);
        sheetEl.appendChild(centerPane);
        sheetEl.appendChild(rightResizer);
        sheetEl.appendChild(sideRightPane);

        const savedW = getSavedWidths();
        if (savedW && !state.wsCollapsed) {
          applyPaneWidths(savedW.left, savedW.right);
        }
        if (opts && opts.userTriggered) {
          if (nextMode === "code-main" && state.wsActiveTab !== "files") {
            state.wsActiveTab = "files";
            renderRightPane();
          }
          persistState();
          showToast(nextMode === "code-main" ? "Режим: код в главном окне, ИИ сбоку" : "Режим: чат с ИИ в центре");
        }
      };

      applyWorkspaceLayout(getLayoutMode(), { userTriggered: false });

      root.querySelectorAll("#ns-ws-layout-switch [data-ws-layout]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const targetMode = btn.dataset.wsLayout;
          if (targetMode !== getLayoutMode()) {
            applyWorkspaceLayout(targetMode, { userTriggered: true });
          }
        });
      });
    }

    renderAgentHeader();
    renderClaudeStyleComposer();
    if (AI && AI.syncBackendConfig) {
      AI.syncBackendConfig().then(() => {
        if (inputArea && document.contains(inputArea)) renderClaudeStyleComposer();
      });
    }
    renderChat();
    renderRightPane();
  }

  // === 5. Live Rubric Builder (5.3) + Live Candidate Impact Preview + 30-Metric Library ===
  function openLiveMetricLibraryModal(onDone) {
    const backdrop = document.getElementById("rich-modal-backdrop");
    if (!backdrop) return;

    let activeGroup = "Рекомендуем";
    let searchQuery = "";
    const selectedSet = new Set();
    const recommendedNames = ["Потребление токенов", "Граничные случаи", "Сохранение API", "Свои тесты"];

    function renderLib() {
      const inProfile = new Set(state.rubricMetrics.map((m) => m.name));
      const q = searchQuery.trim().toLowerCase();
      const allNames = Object.keys(CAT.metrics);

      let listNames = [];
      if (q) {
        listNames = allNames.filter((nm) => {
          const m = CAT.metrics[nm];
          return nm.toLowerCase().includes(q) || m.group.toLowerCase().includes(q) || m.short.toLowerCase().includes(q) || m.what.toLowerCase().includes(q);
        });
      } else if (activeGroup === "Рекомендуем") {
        listNames = recommendedNames;
      } else {
        listNames = allNames.filter((nm) => CAT.metrics[nm].group === activeGroup);
      }

      const grpBtns = CAT.groups
        .map((g) => `<button class="ml-grp-btn${!q && activeGroup === g.name ? " active" : ""}" data-grp="${escapeHtml(g.name)}"><span>${escapeHtml(g.name)}</span><span style="color:var(--t-text-faint);font-size:12px;">${g.count}</span></button>`)
        .join("");

      const itemsHtml = listNames.length
        ? listNames
            .map((nm) => {
              const m = CAT.metrics[nm];
              const already = inProfile.has(nm);
              const checked = already || selectedSet.has(nm);
              return `
                <div class="ml-item">
                  <input type="checkbox" class="ml-chk" data-mname="${escapeHtml(nm)}" ${checked ? "checked" : ""} ${already ? "disabled" : ""} />
                  <div class="ml-item-body">
                    <div class="ml-item-title-row">
                      <span class="ml-item-title">${escapeHtml(nm)}</span>
                      <button class="q-badge-btn" data-qmetric="${escapeHtml(nm)}" title="Подробное описание, шкала и вопросы по метрике">?</button>
                      ${already ? '<span class="ml-in-profile">В профиле</span>' : ""}
                    </div>
                    <div class="ml-item-desc">${escapeHtml(m.short)}</div>
                  </div>
                </div>`;
            })
            .join("")
        : `<div style="padding:28px 12px;text-align:center;color:var(--t-text-muted);font-size:14px;">По запросу «${escapeHtml(searchQuery)}» метрики не найдены</div>`;

      const selCount = selectedSet.size;
      const canAdd = Math.max(0, 7 - state.rubricMetrics.length);

      backdrop.innerHTML = `
        <div class="ml-modal" onclick="event.stopPropagation()">
          <div class="ml-top">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <div style="font-size:20px;font-weight:600;">Библиотека метрик</div>
                <div style="font-size:13.5px;color:var(--t-text-muted);margin-top:2px;">${(() => { const n = Object.keys(CAT.metrics || {}).length, m10 = n % 10, m100 = n % 100; return `${n} ${(m10 === 1 && m100 !== 11) ? "метрика" : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? "метрики" : "метрик"}`; })()} в 6 группах · В профиле ${state.rubricMetrics.length} из 7 (можно добавить ещё ${canAdd}). Нажмите <b>?</b> для описания и вопросов.</div>
              </div>
              <button class="rm-close" id="ml-close-btn">✕</button>
            </div>
            <input id="ml-search-inp" class="ml-search" type="text" value="${escapeHtml(searchQuery)}" placeholder="Найти метрику среди 31: токены, тесты, безопасность, запрос, API…" />
          </div>
          <div class="ml-split">
            <div class="ml-groups">${grpBtns}</div>
            <div class="ml-list">
              <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--t-text-faint);margin-bottom:6px;">
                ${q ? `Результаты поиска (${listNames.length})` : escapeHtml(activeGroup)}
              </div>
              ${itemsHtml}
            </div>
          </div>
          <div class="ml-foot">
            <div style="font-size:13px;color:var(--t-text-muted);">
              ${selCount > 0 ? `Выбрано ${selCount}. Новые метрики получат вес по 10% — поправите в профиле.` : "Выберите метрики галочкой или откройте описание через «?»"}
            </div>
            <div style="display:flex;gap:8px;">
              <button class="rb-btn-outline" id="ml-cancel-btn">Отмена</button>
              <button class="rm-btn-primary" id="ml-add-btn" ${selCount === 0 ? "disabled style='opacity:0.45;cursor:default;'" : ""}>Добавить${selCount > 0 ? " " + selCount : ""}</button>
            </div>
          </div>
        </div>
      `;
      backdrop.classList.add("open");

      const sInp = backdrop.querySelector("#ml-search-inp");
      if (sInp) {
        sInp.focus();
        sInp.setSelectionRange(sInp.value.length, sInp.value.length);
        sInp.addEventListener("input", () => { searchQuery = sInp.value; renderLib(); });
      }
      backdrop.querySelectorAll("[data-grp]").forEach((b) => {
        b.addEventListener("click", () => { activeGroup = b.dataset.grp; searchQuery = ""; renderLib(); });
      });
      backdrop.querySelectorAll(".ml-chk").forEach((chk) => {
        chk.addEventListener("change", () => {
          const nm = chk.dataset.mname;
          if (chk.checked) {
            if (state.rubricMetrics.length + selectedSet.size >= 7) {
              chk.checked = false;
              showToast("В профиле максимум 7 метрик");
              return;
            }
            selectedSet.add(nm);
          } else {
            selectedSet.delete(nm);
          }
          renderLib();
        });
      });
      backdrop.querySelectorAll("[data-qmetric]").forEach((qb) => {
        qb.addEventListener("click", (e) => {
          e.stopPropagation();
          openMetricModal(qb.dataset.qmetric);
          backdrop.querySelectorAll("[data-rm-close]").forEach((cb) => {
            cb.addEventListener("click", (ev) => { ev.stopPropagation(); renderLib(); });
          });
        });
      });
      backdrop.querySelector("#ml-close-btn").addEventListener("click", closeRichModal);
      backdrop.querySelector("#ml-cancel-btn").addEventListener("click", closeRichModal);
      backdrop.querySelector("#ml-add-btn").addEventListener("click", () => {
        selectedSet.forEach((nm) => {
          if (!state.rubricMetrics.some((x) => x.name === nm)) state.rubricMetrics.push({ name: nm, weight: 10 });
        state.useCustomRubric = true;
        });
        persistState();
        closeRichModal();
        showToast(`Добавлено метрик: ${selectedSet.size}`);
        if (onDone) onDone();
      });
    }

    renderLib();
  }

  function enhanceRubricBuilder(root) {
    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!cols) return;

    const stack = cols.firstElementChild;
    if (!stack || stack.children.length < 1) return;
    const metricsCardSlot = stack.children[0];
    const impactCardSlot = stack.children[2] || stack.children[1] || null;

    let liveCandidates = [];
    let liveImpactLoaded = false;

    function computeCandidateNewScore(cand) {
      const scoreByMetric = cand.scoresByMetric || {};
      const totalW = state.rubricMetrics.reduce((s, m) => s + (m.weight || 0), 0) || 100;
      const existingScores = Object.values(scoreByMetric).filter((v) => typeof v === "number");
      const fallbackAvg = existingScores.length ? existingScores.reduce((a, b) => a + b, 0) / existingScores.length : 3;
      const weighted = state.rubricMetrics.reduce((acc, m) => {
        const sc = typeof scoreByMetric[m.name] === "number" ? scoreByMetric[m.name] : fallbackAvg;
        return acc + (sc / 5) * (m.weight / totalW) * 100;
      }, 0);
      const cw = typeof state.codeWeight === "number" ? state.codeWeight : 5;
      const tPct = typeof cand.testPct === "number" ? cand.testPct : 100;
      return Math.round(weighted * ((100 - cw) / 100) + tPct * (cw / 100));
    }

    function renderLiveImpactCard() {
      if (!impactCardSlot) return;
      impactCardSlot.innerHTML = "";
      const panel = document.createElement("div");
      panel.id = "rb-live-impact";
      panel.className = "rb-card";

      const authR = window.__APP_AUTH__;
      const isOnline = Boolean(authR && authR.isHttp && authR.getComparison);
      const sourceList = isOnline
        ? liveCandidates
        : (CAT.comparisonCandidates || []).map((c) => ({
            fullName: c.name,
            subtitle: c.role,
            score: c.score,
            testPct: 95,
            scoresByMetric: {
              "Постановка запроса": c.scores[0],
              "Проверка ответа ИИ": c.scores[1],
              "Итерации и правки": c.scores[2],
              "Понимание решения": c.scores[3],
              "Эффективность": c.scores[4]
            }
          }));

      let bodyRowsHtml = "";
      if (isOnline && !liveImpactLoaded) {
        bodyRowsHtml = `<div style="padding:20px;text-align:center;font-size:13px;color:var(--t-text-muted);">Загружаем реальных кандидатов вашей команды…</div>`;
      } else if (!sourceList.length) {
        bodyRowsHtml = `<div style="padding:22px 12px;text-align:center;font-size:13px;color:var(--t-text-muted);line-height:1.5;">В вашей команде пока нет оценённых кандидатов. Как только кандидаты сдадут задачи, здесь появится live-пересчёт их баллов при изменении весов и порога.</div>`;
      } else {
        bodyRowsHtml = sourceList
          .map((c) => {
            const next = computeCandidateNewScore(c);
            const diff = next - c.score;
            const diffStr = diff === 0 ? "0" : diff > 0 ? `+${diff}` : String(diff);
            const diffCol = diff > 0 ? "var(--t-status-positive)" : diff < 0 ? "var(--t-status-negative)" : "var(--t-text-faint)";
            const below = next < state.rubricThreshold;
            const sub = c.subtitle || [c.taskTitle, c.vacancy || c.track].filter(Boolean).join(" · ");
            return `
              <div style="display:grid;grid-template-columns:1fr 120px 120px 90px;align-items:center;padding:10px 0;border-bottom:1px solid var(--t-border-rule);font-size:14px;">
                <div>
                  <div style="font-weight:500;color:var(--t-text-primary);">${escapeHtml(c.fullName)} <span style="font-size:12.5px;color:var(--t-text-muted);font-weight:400;">${sub ? "· " + escapeHtml(sub) : ""}</span></div>
                  ${below ? `<span class="rt-badge warn" style="margin-top:3px;display:inline-block;">Ниже порога (${state.rubricThreshold})</span>` : `<span style="font-size:12px;color:var(--t-status-positive);">✓ Рекомендовать к интервью</span>`}
                </div>
                <div style="text-align:right;font-family:'IBM Plex Mono',monospace;color:var(--t-text-faint);">${c.score} / 100</div>
                <div style="text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;color:var(--t-text-primary);">${next} / 100</div>
                <div style="text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:600;color:${diffCol};">${diffStr}</div>
              </div>`;
          })
          .join("");
      }

      panel.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div class="rb-title">Как изменятся итоги (live)</div>
            <div style="font-size:13px;color:var(--t-text-muted);margin-top:2px;">Меняйте веса метрик выше или порог — баллы кандидатов вашей команды пересчитываются мгновенно.</div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--t-text-primary);font-weight:500;">
            Порог рекомендации:
            <input id="rb-thresh-inp" type="number" min="40" max="95" step="5" value="${state.rubricThreshold}" class="rb-weight-inp" />
          </label>
        </div>
        ${sourceList.length ? `
          <div style="display:grid;grid-template-columns:1fr 120px 120px 90px;padding:6px 0;border-bottom:1px solid var(--t-border-default);font-size:12px;color:var(--t-text-faint);font-weight:600;text-transform:uppercase;">
            <span>Кандидат</span>
            <span style="text-align:right;">Текущий</span>
            <span style="text-align:right;">В этом профиле</span>
            <span style="text-align:right;">Разница</span>
          </div>
        ` : ""}
        <div>${bodyRowsHtml}</div>
      `;

      panel.querySelector("#rb-thresh-inp").addEventListener("change", (e) => {
        state.rubricThreshold = Math.max(40, Math.min(95, parseInt(e.target.value, 10) || 75));
        persistState();
        renderLiveImpactCard();
      });
      impactCardSlot.appendChild(panel);
    }

    const authRub = window.__APP_AUTH__;
    if (authRub && authRub.isHttp && authRub.getComparison) {
      authRub.getComparison({ taskId: "all" }).then((res) => {
        liveImpactLoaded = true;
        if (res.ok && Array.isArray(res.candidates)) {
          liveCandidates = res.candidates;
        }
        if (document.contains(root)) renderLiveImpactCard();
      });
    }

    function renderRubricCard() {
      const sum = state.rubricMetrics.reduce((acc, m) => acc + (parseInt(m.weight, 10) || 0), 0);
      const cw = typeof state.codeWeight === "number" ? state.codeWeight : 5;
      metricsCardSlot.innerHTML = "";
      const card = document.createElement("div");
      card.className = "rb-card";

      const rowsHtml = state.rubricMetrics
        .map((m, idx) => {
          const info = CAT.metrics[m.name] || { short: "Метрика оценки" };
          return `
            <div class="rb-row">
              <div class="rb-row-info">
                <div class="rb-row-name-line">
                  <span class="rb-row-name">${escapeHtml(m.name)}</span>
                  <button class="q-badge-btn" data-rb-q="${escapeHtml(m.name)}" title="Описание, шкала и вопросы по метрике">?</button>
                </div>
                <div class="rb-row-short">${escapeHtml(info.short)}</div>
              </div>
              <div class="rb-weight-ctrl">
                <button class="rb-step-btn" data-rb-dec="${idx}">−</button>
                <input class="rb-weight-inp" type="number" min="0" max="100" step="5" value="${m.weight}" data-rb-inp="${idx}" />
                <button class="rb-step-btn" data-rb-inc="${idx}">+</button>
                <span style="font-size:13px;color:var(--t-text-faint);margin-left:2px;">%</span>
                <button class="rb-del-btn" data-rb-del="${idx}" title="Убрать метрику">✕</button>
              </div>
            </div>`;
        })
        .join("");

      card.innerHTML = `
        <div class="rb-head">
          <div class="rb-title">Метрики профиля (${state.rubricMetrics.length} / 7)</div>
          <button class="cmp-open-link" id="rb-how-sum">Как считается итог</button>
        </div>
        <div>${rowsHtml}</div>
        <div class="tr-code-row" style="margin-top:12px;">
          <div class="tr-code-item">
            <span class="tr-code-label">Поведение кода и тесты (вес):</span>
            <input class="rb-weight-inp" type="number" min="0" max="35" step="1" value="${cw}" id="rb-code-weight" style="width:62px;" />
            <span class="tr-code-hint">% (навыки: ${100 - cw}%)</span>
          </div>
        </div>
        <div class="rb-footer">
          <div>
            ${sum === 100
              ? `<span class="rb-sum-ok">✓ Сумма весов 100% — профиль можно сохранить</span>`
              : `<span class="rb-sum-warn">Сумма весов ${sum}% (должно быть 100%)</span>`
            }
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            ${sum !== 100 ? `<button class="rb-btn-outline" id="rb-balance">Выровнять до 100%</button>` : ""}
            <button class="rb-btn-outline" id="rb-add-metric">+ Добавить метрику</button>
          </div>
        </div>
      `;

      card.querySelectorAll("[data-rb-q]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const nm = b.dataset.rbQ;
          const found = state.rubricMetrics.find((x) => x.name === nm);
          openMetricModal(nm, found ? { weight: found.weight } : null);
        });
      });
      card.querySelectorAll("[data-rb-dec]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = +b.dataset.rbDec;
          state.rubricMetrics[i].weight = Math.max(0, state.rubricMetrics[i].weight - 5);
          state.useCustomRubric = true;
          persistState();
          renderRubricCard();
        });
      });
      card.querySelectorAll("[data-rb-inc]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = +b.dataset.rbInc;
          state.rubricMetrics[i].weight = Math.min(100, state.rubricMetrics[i].weight + 5);
          state.useCustomRubric = true;
          persistState();
          renderRubricCard();
        });
      });
      card.querySelectorAll("[data-rb-inp]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const i = +inp.dataset.rbInp;
          state.rubricMetrics[i].weight = Math.max(0, Math.min(100, parseInt(inp.value, 10) || 0));
          state.useCustomRubric = true;
          persistState();
          renderRubricCard();
        });
      });
      card.querySelectorAll("[data-rb-del]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          if (state.rubricMetrics.length <= 1) {
            showToast("В профиле должна остаться минимум 1 метрика");
            return;
          }
          const removed = state.rubricMetrics.splice(+b.dataset.rbDel, 1)[0];
          state.useCustomRubric = true;
          persistState();
          renderRubricCard();
          showToast(`Убрана метрика «${removed.name}»`);
        });
      });
      const balBtn = card.querySelector("#rb-balance");
      if (balBtn) {
        balBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const n = state.rubricMetrics.length;
          const base = Math.floor(100 / n);
          let rem = 100 - base * n;
          state.rubricMetrics.forEach((m) => {
            m.weight = base + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
          });
          persistState();
          renderRubricCard();
          showToast("Веса автоматически выровнены до 100%");
        });
      }
      card.querySelector("#rb-add-metric").addEventListener("click", (e) => {
        e.stopPropagation();
        openLiveMetricLibraryModal(renderRubricCard);
      });
      card.querySelector("#rb-how-sum").addEventListener("click", (e) => {
        e.stopPropagation();
        if (appApi) appApi.openOverlay("99:14184");
      });
      const cwInp = card.querySelector("#rb-code-weight");
      if (cwInp) {
        cwInp.addEventListener("change", () => {
          state.codeWeight = Math.max(0, Math.min(35, parseInt(cwInp.value, 10) || 0));
          persistState();
          renderRubricCard();
        });
      }
      const cpInp = card.querySelector("#rb-code-penalty");
      if (cpInp) {
        cpInp.addEventListener("change", () => {
          state.codePenaltyMax = Math.max(0, Math.min(40, parseInt(cpInp.value, 10) || 0));
          persistState();
          renderRubricCard();
        });
      }

      metricsCardSlot.appendChild(card);
      renderLiveImpactCard();
    }

    const newProfBtn = root.querySelector('[data-nm="Кнопка / Новый профиль"]');
    if (newProfBtn) {
      newProfBtn.classList.add("is-clickable");
      newProfBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.rubricMetrics = [
          { name: "Постановка запроса", weight: 30 },
          { name: "Проверка ответа ИИ", weight: 30 },
          { name: "Граничные случаи", weight: 20 },
          { name: "Понимание решения", weight: 20 }
        ];
        state.useCustomRubric = true;
        persistState();
        renderRubricCard();
        showToast("Создан новый профиль (4 метрики, 100%)");
      });
    }

    renderRubricCard();
  }

  function enhanceStaticMetricLibraryModal(overlayRoot) {
    overlayRoot.querySelectorAll('[data-nm^="Метрика / "]').forEach((box) => {
      const nm = box.getAttribute("data-nm").replace("Метрика / ", "").trim();
      if (!CAT.metrics[nm]) return;
      const qBtn = document.createElement("button");
      qBtn.className = "q-badge-btn";
      qBtn.textContent = "?";
      qBtn.title = `Описание, шкала и вопросы: ${nm}`;
      qBtn.style.cssText = "position:absolute;right:12px;top:16px;z-index:20;";
      qBtn.addEventListener("click", (e) => { e.stopPropagation(); openMetricModal(nm); });
      box.appendChild(qBtn);
    });
    const searchBox = overlayRoot.querySelector('[data-nm="Поиск"] .fn-live-input');
    if (searchBox) {
      searchBox.addEventListener("focus", () => {
        if (appApi) appApi.closeOverlay(true);
        openLiveMetricLibraryModal();
      });
    }
  }

  // === 6. Live Search with Empty-State, Hiring State, Auth/Profile, 3.6 Answers ===
  function enhanceLiveSearch(root) {
    const searchWrap = root.querySelector('[data-nm="Поиск"]');
    if (!searchWrap) return;
    const inp = searchWrap.querySelector(".fn-live-input");
    if (!inp) return;

    const content = root.querySelector('[data-nm="Содержимое"]') || root;
    let listBox = Array.from(content.querySelectorAll(".fn")).find((el) => {
      const nm = el.getAttribute("data-nm") || "";
      return nm.includes("Задачи банка") || nm.includes("Список") || nm.includes("Таблица");
    });
    if (!listBox) {
      for (const b of Array.from(content.querySelectorAll(".fn"))) {
        const directRows = Array.from(b.children).filter(
          (ch) => ch.classList.contains("fn") && parseFloat(ch.style.width) > 700 && parseFloat(ch.style.height) >= 56 && parseFloat(ch.style.height) <= 95
        );
        if (directRows.length >= 3) { listBox = b; break; }
      }
    }
    if (!listBox) return;

    const rows = Array.from(listBox.children).filter((ch) => ch.classList.contains("fn") && parseFloat(ch.style.height) >= 48);
    const origTops = rows.map((r) => parseFloat(r.style.top) || 0);
    const rowStep = rows.length >= 2 ? origTops[1] - origTops[0] : 76;
    const startY = origTops[0] || 0;

    const emptyBox = document.createElement("div");
    emptyBox.style.cssText =
      "display:none;position:absolute;left:0;right:0;top:" + (startY + 12) + "px;padding:32px;text-align:center;border-radius:12px;border:1px dashed var(--t-border-default);color:var(--t-text-muted);font-size:14px;";
    emptyBox.innerHTML = `<div style="margin-bottom:10px;">Ничего не найдено по вашему запросу</div><button class="rb-btn-outline" id="btn-clear-search">Сбросить поиск</button>`;
    listBox.appendChild(emptyBox);
    emptyBox.querySelector("#btn-clear-search").addEventListener("click", (e) => {
      e.stopPropagation();
      inp.value = "";
      inp.dispatchEvent(new Event("input"));
    });

    inp.addEventListener("input", () => {
      const q = inp.value.trim().toLowerCase();
      let visIdx = 0;
      rows.forEach((row) => {
        const match = !q || row.textContent.toLowerCase().includes(q);
        row.style.display = match ? "" : "none";
        if (match) {
          row.style.top = (startY + visIdx * rowStep) + "px";
          visIdx++;
        }
      });
      emptyBox.style.display = visIdx === 0 ? "block" : "none";
    });
  }

  function enhanceCandidateReportExtras(root, screenId) {
    const tabCand = root.querySelector('[data-nm="Вкладка / Путь кандидата"]');
    const tabRef = root.querySelector('[data-nm="Вкладка / Эталонный путь"]');
    const pathCard = root.querySelector('[data-nm="Путь решения"]');
    if (tabCand && tabRef && pathCard) {
      const tabBar = tabCand.parentElement;
      const bodyWrap = tabBar ? tabBar.parentElement : null;
      let refPanel = null;
      const candSiblings = () => {
        if (!bodyWrap || !tabBar) return [];
        const list = [];
        let cur = tabBar.nextElementSibling;
        while (cur) {
          if (cur !== refPanel) list.push(cur);
          cur = cur.nextElementSibling;
        }
        return list;
      };
      const setTab = (mode) => {
        const isRef = mode === "ref";
        tabCand.setAttribute("aria-selected", isRef ? "false" : "true");
        tabRef.setAttribute("aria-selected", isRef ? "true" : "false");
        tabCand.style.borderBottomStyle = "solid";
        tabRef.style.borderBottomStyle = "solid";
        tabCand.style.borderBottomWidth = isRef ? "0px" : "2px";
        tabCand.style.borderBottomColor = isRef ? "transparent" : "var(--t-action-primary)";
        tabRef.style.borderBottomWidth = isRef ? "2px" : "0px";
        tabRef.style.borderBottomColor = isRef ? "var(--t-action-primary)" : "transparent";

        if (isRef) {
          if (!refPanel && bodyWrap) {
            refPanel = document.createElement("div");
            refPanel.className = "ref-path-panel";
            refPanel.innerHTML =
              `<div style="font-size:13px;color:var(--t-text-muted);margin-bottom:4px;">Эталонный путь решения (5 шагов · ~13 мин):</div>` +
              CAT.referencePath
                .map((s) => `<div class="ws-log-row"><span class="ws-log-time">${escapeHtml(s.time)}</span><span style="color:var(--t-status-positive);font-weight:600;">✓</span><span style="color:var(--t-text-primary);">${escapeHtml(s.title)}</span></div>`)
                .join("");
            if (tabBar && tabBar.nextSibling) bodyWrap.insertBefore(refPanel, tabBar.nextSibling);
            else bodyWrap.appendChild(refPanel);
          }
          candSiblings().forEach((el) => { el.style.display = "none"; });
          if (refPanel) refPanel.style.display = "flex";
          if (bodyWrap) bodyWrap.style.height = "auto";
        } else {
          candSiblings().forEach((el) => { el.style.display = ""; });
          if (refPanel) refPanel.style.display = "none";
        }
      };
      if (tabBar) tabBar.setAttribute("role", "tablist");
      [tabCand, tabRef].forEach((t) => {
        t.classList.add("is-clickable");
        t.setAttribute("role", "tab");
        t.tabIndex = 0;
      });
      setTab("cand");
      tabCand.addEventListener("click", (e) => { e.stopPropagation(); setTab("cand"); });
      tabRef.addEventListener("click", (e) => { e.stopPropagation(); setTab("ref"); });
      tabCand.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setTab("cand"); } });
      tabRef.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setTab("ref"); } });
    }

    renderCandidateSidebar(root, screenId);
  }

  function renderCandidateSidebar(root, screenId) {
    const cols = root.querySelector('[data-nm="Колонки"]');
    const leftCol = cols && cols.children.length > 0 ? cols.children[0] : null;
    const sideCol = cols && cols.children.length > 1 ? cols.children[1] : null;
    if (!sideCol || sideCol.dataset.r43SideBuilt === "1") return;
    sideCol.dataset.r43SideBuilt = "1";
    sideCol.classList.add("r43-side-col");

    if (leftCol && cols.parentElement) {
      let next = cols.nextElementSibling;
      while (next) {
        const toMove = next;
        next = next.nextElementSibling;
        toMove.style.position = "relative";
        toMove.style.left = "auto";
        toMove.style.top = "auto";
        toMove.style.width = "100%";
        toMove.style.maxWidth = "100%";
        leftCol.appendChild(toMove);
      }
    }

    // Real DB-backed sidebar in native-engines.js already renders persisted decisions & comments
    if (sideCol.dataset.dbSidebar === "1") return;

    const isPendingScreen = screenId === "1:4757" || screenId === "65:10840";
    const isAccepted = !isPendingScreen || state.candidateDecisions[screenId] === "Оценка принята";
    const hasComments = isPendingScreen;

    const baseComments = hasComments
      ? [
          {
            author: "Мария Власова",
            meta: "тимлид · вчера",
            body: "Сильный запрос. На интервью спросить, как проверять ответ ИИ без тестов."
          },
          {
            author: "Алексей Волков",
            meta: "сегодня",
            body: "Зову на интервью, начнем с проверки ответа ИИ."
          }
        ]
      : [];

    const compareSvg =
      '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.25" y="3" width="4.5" height="10" rx="1"/><rect x="9.25" y="3" width="4.5" height="10" rx="1"/></svg>';

    const wrap = document.createElement("aside");
    wrap.className = "r43-side";
    wrap.setAttribute("aria-label", "Решение и комментарии");

    const decisionCard = document.createElement("section");
    decisionCard.className = "r43-card";
    if (isAccepted) {
      decisionCard.innerHTML = `
        <div class="r43-card-head">
          <h2 class="r43-card-title">Ваше решение</h2>
          <span class="r43-status accepted"><span class="r43-status-dot"></span>Принято</span>
        </div>
        <p class="r43-decision-note">Вы приняли оценку. Комментарий для команды: «Берем на финальное интервью».</p>
        <hr class="r43-divider" />
        <button type="button" class="r43-btn-link" data-r43-compare>${compareSvg}<span>Сравнить с другими</span></button>
      `;
    } else {
      decisionCard.innerHTML = `
        <div class="r43-card-head">
          <h2 class="r43-card-title">Ваше решение</h2>
          <span class="r43-status pending"><span class="r43-status-dot"></span>Ожидает</span>
        </div>
        <label class="r43-check">
          <input type="checkbox" checked data-r43-reviewed />
          <span>Путь и разбор по навыкам просмотрены</span>
        </label>
        <div class="r43-actions">
          <button type="button" class="r43-btn-primary" data-r43-accept>Принять оценку</button>
          <button type="button" class="r43-btn-secondary" data-r43-edit>Изменить оценку</button>
        </div>
        <hr class="r43-divider" />
        <button type="button" class="r43-btn-link" data-r43-compare>${compareSvg}<span>Сравнить с другими</span></button>
      `;
    }

    const acceptBtn = decisionCard.querySelector("[data-r43-accept]");
    if (acceptBtn) {
      acceptBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.candidateDecisions[screenId] = "Оценка принята";
        persistState();
        if (appApi) appApi.openOverlay("1:5000");
      });
    }
    const editBtn = decisionCard.querySelector("[data-r43-edit]");
    if (editBtn) {
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        editScoreInitialTab = "manual";
        if (appApi) appApi.openOverlay("114:12554");
      });
    }
    const compareBtn = decisionCard.querySelector("[data-r43-compare]");
    if (compareBtn) {
      compareBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (appApi) appApi.navigateTo("65:8652", { transition: "instant", resetScroll: true });
      });
    }
    wrap.appendChild(decisionCard);

    if (hasComments) {
      const commCard = document.createElement("section");
      commCard.className = "r43-card";
      commCard.innerHTML = `
        <div class="r43-card-head">
          <h2 class="r43-card-title">Комментарии</h2>
          <span class="r43-count" data-r43-comm-count></span>
        </div>
        <div class="r43-comments" data-r43-comm-list></div>
        <form class="r43-comment-form" data-r43-comm-form>
          <textarea class="r43-textarea" rows="2" placeholder="Комментарий для команды" aria-label="Новый комментарий" data-r43-comm-input></textarea>
          <div class="r43-comment-foot">
            <span class="r43-comment-hint">Видят только коллеги</span>
            <button type="submit" class="r43-btn-sm">Добавить</button>
          </div>
        </form>
      `;

      const listEl = commCard.querySelector("[data-r43-comm-list]");
      const countEl = commCard.querySelector("[data-r43-comm-count]");
      const formEl = commCard.querySelector("[data-r43-comm-form]");
      const inputEl = commCard.querySelector("[data-r43-comm-input]");

      const renderComments = () => {
        const extra = (state.candidateComments[screenId] || []).map((body) => ({
          author: "Вы",
          meta: "только что",
          body
        }));
        const all = baseComments.concat(extra);
        if (countEl) countEl.textContent = String(all.length);
        if (listEl) {
          listEl.innerHTML = all
            .map(
              (c) => `
              <article class="r43-comment">
                <div class="r43-comment-meta">
                  <span class="r43-comment-author">${escapeHtml(c.author)}</span>
                  <span>${escapeHtml(c.meta)}</span>
                </div>
                <p class="r43-comment-body">${escapeHtml(c.body)}</p>
              </article>`
            )
            .join("");
        }
      };

      formEl.addEventListener("submit", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const val = (inputEl && inputEl.value.trim()) || "";
        if (!val) {
          if (inputEl) inputEl.focus();
          return;
        }
        if (!state.candidateComments[screenId]) state.candidateComments[screenId] = [];
        state.candidateComments[screenId].push(val);
        persistState();
        inputEl.value = "";
        renderComments();
        showToast("✓ Комментарий сохранён");
      });

      renderComments();
      wrap.appendChild(commCard);

      const reportLink = document.createElement("button");
      reportLink.type = "button";
      reportLink.className = "r43-report-link";
      reportLink.textContent = "Оценка неточная? Сообщить платформе";
      reportLink.addEventListener("click", (e) => {
        e.stopPropagation();
        if (appApi) appApi.openOverlay("1:5006");
      });
      wrap.appendChild(reportLink);
    }

    sideCol.innerHTML = "";
    sideCol.appendChild(wrap);
  }

  function renderDynamicScoreBreakdownModal(modalEl) {
    if (!modalEl) return;
    const report = getEffectiveReport("1:2542");
    if (!report || !Array.isArray(report.axes) || !report.axes.length) return;

    const axes = report.axes;
    const totalWeightRaw = axes.reduce((acc, a) => acc + (Number(a.weight) || 0), 0);
    const totalWeight = totalWeightRaw > 0 ? totalWeightRaw : 100;
    const fmtNum = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));

    let sumPoints = 0;
    const rowsHtml = axes
      .map((ax) => {
        const maxVal = Number(ax.max) || 5;
        const sc = Number(ax.score) || 0;
        const w = totalWeightRaw > 0 ? Number(ax.weight) || 0 : Math.round(100 / axes.length);
        const pts = (sc / maxVal) * w;
        sumPoints += pts;
        return `
          <tr>
            <td>${escapeHtml(ax.name)}</td>
            <td class="num">${sc} из ${maxVal}</td>
            <td class="num">${w}%</td>
            <td class="num">${fmtNum(pts)}</td>
          </tr>`;
      })
      .join("");

    const skillPct = typeof report.skillPct === "number" ? report.skillPct : Math.round((sumPoints / totalWeight) * 100);
    const testRes = report.testResult || state.wsLastTestResult || null;
    const hasTests = testRes && typeof testRes.total === "number";
    const passed = hasTests ? testRes.passed : null;
    const total = hasTests ? testRes.total : null;
    const testPct =
      typeof report.testPct === "number"
        ? report.testPct
        : total && total > 0
          ? (passed < total ? Math.min(99, Math.round((passed / total) * 100)) : Math.round((passed / total) * 100))
          : 0;
    const cw = typeof report.codeWeight === "number" ? report.codeWeight : 5;
    const sw = typeof report.skillWeightPct === "number" ? report.skillWeightPct : 100 - cw;
    const pen = typeof report.codePenalty === "number" ? report.codePenalty : 0;
    const hintPen = typeof report.hintPenalty === "number" ? report.hintPenalty : 0;
    const skillPart = fmtNum((skillPct * sw) / 100);
    const testPart =
      typeof report.codePts === "number"
        ? fmtNum(report.codePts)
        : fmtNum((testPct * cw) / 100);
    const score = typeof report.score === "number" ? report.score : Math.max(0, Math.min(100, Math.round((skillPct * sw) / 100 + (testPct * cw) / 100) - pen - hintPen));

    modalEl.style.cssText = "position:relative;left:auto;top:auto;width:auto;height:auto;background:transparent;border:none;box-shadow:none;";
    modalEl.innerHTML = `
      <div class="sc-modal-card" role="dialog" aria-modal="true" aria-label="Как получился итог ${score}">
        <div class="r43-card-head">
          <h2 class="r43-card-title" style="font-size:18px;line-height:24px;">Как получился итог ${score}</h2>
          <button type="button" class="rm-close" data-sc-close aria-label="Закрыть"><svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
        </div>
        <table class="sc-table">
          <thead>
            <tr>
              <th>Навык</th>
              <th class="num">Оценка</th>
              <th class="num">Вес</th>
              <th class="num">Баллы</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="sc-sum">
              <td>Навыки</td>
              <td class="num"></td>
              <td class="num">${totalWeight}%</td>
              <td class="num">${skillPct} из 100</td>
            </tr>
            <tr class="sc-sum" style="border-top:none;">
              <td>Тесты проекта</td>
              <td class="num">${hasTests ? `${passed} из ${total}` : "-"}</td>
              <td class="num"></td>
              <td class="num">${testPct} из 100</td>
            </tr>
          </tbody>
        </table>
        <div class="sc-formula">
          <span>${skillPct} × ${sw}% + ${testPct} × ${cw}%${pen > 0 ? ` − ${pen} (штраф)` : ""}${hintPen > 0 ? ` − ${hintPen} (подсказки)` : ""} = ${skillPart} + ${testPart}${pen > 0 ? ` − ${pen}` : ""}${hintPen > 0 ? ` − ${hintPen}` : ""}</span>
          <span class="sc-formula-total">= ${score}</span>
        </div>
        <p class="sc-note">Баллы навыка = оценка ÷ 5 × вес. Навыки дают ${sw}% итога, поведение кода и тесты — ${cw}%.</p>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="r43-btn-primary" style="width:auto;padding:0 16px;" data-sc-close>Понятно</button>
        </div>
      </div>
    `;
    modalEl.querySelectorAll("[data-sc-close]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (appApi) appApi.closeOverlay();
      });
    });
  }

  function buildCandidateEvalPayloadForReport(targetScreen, customMetrics, codeWeight) {
    const isTraining = targetScreen === "1:2542" || targetScreen === "99:15900";
    if (isTraining) {
      const taskId = state.wsTaskId || "orders_dedupe";
      return {
        taskId,
        taskProfile: (state.wsTaskMeta && state.wsTaskMeta.taskProfile) || "debug_existing",
        code: state.wsCode || "",
        messages: Array.isArray(state.wsMessages) ? state.wsMessages : [],
        log: Array.isArray(state.wsLog) ? state.wsLog : [],
        runs: state.wsRuns || 0,
        tokens: state.wsTokens || { input: 0, output: 0 },
        hintIdx: state.wsHintIdx || 1,
        sessionMode: "training",
        hintsTaken: Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : [],
        agentMode: state.wsAgentMode || "approve",
        verifiedBeforeInsert: Boolean(state.wsVerifiedBeforeInsert),
        manualReviewed: Boolean(state.wsManualReviewed),
        diffsReviewed: state.wsDiffsReviewedCount || 0,
        editedCodeManually: Boolean(state.wsEditedManually),
        manualEdits: state.wsEditedManually ? 1 : 0,
        comprehensionAnswers: Array.isArray(state.wsComprehensionAnswers) ? state.wsComprehensionAnswers : [],
        customMetrics,
        codeWeight,
        codePenaltyMax: 0
      };
    }

    const decKey = getReportDecisionKey(targetScreen);
    const transcript = (CAT.candidateTranscripts && (CAT.candidateTranscripts[decKey] || CAT.candidateTranscripts["1:4757"])) || [];
    const messages = transcript
      .filter((e) => e.role === "user" || e.role === "ai")
      .map((e) => ({
        role: e.role === "user" ? "user" : "ai",
        text: e.code ? `${e.text}\n\nКод:\n${e.code}` : String(e.text || "")
      }));
    const toolRuns = transcript.filter((e) => e.role === "tool" && /run_tests|pytest/i.test(String(e.text || ""))).length;
    const isDedupeCand = decKey === "1:4757";
    const sampleDedupeCode =
      'def deduplicate_orders(orders: list[dict]) -> list[dict]:\n' +
      '    seen = set()\n' +
      '    result = []\n' +
      '    for o in orders:\n' +
      '        ts_minute = str(o.get("created_at") or "")[:16]\n' +
      '        key = (o["user_id"], o["sku"], ts_minute)\n' +
      '        if key not in seen:\n' +
      '            seen.add(key)\n' +
      '            result.append(o)\n' +
      '    return result\n';
    const joinedCode = isDedupeCand
      ? sampleDedupeCode
      : transcript.filter((e) => e.code).map((e) => e.code).join("\n\n");

    return {
      taskId: "orders_dedupe",
      taskProfile: isDedupeCand ? "debug_existing" : "no_tests",
      code: joinedCode,
      messages,
      log: [],
      runs: Math.max(1, toolRuns),
      tokens: { input: 3200, output: 1400 },
      hintIdx: 1,
      agentMode: decKey === "25:3577" ? "approve" : "manual",
      verifiedBeforeInsert: decKey !== "1:4757",
      manualReviewed: decKey === "25:3577",
      diffsReviewed: decKey === "25:3577" ? 1 : 0,
      editedCodeManually: false,
      manualEdits: 0,
      comprehensionAnswers: [],
      customMetrics,
      codeWeight: isDedupeCand ? codeWeight : 0,
      codePenaltyMax: 0
    };
  }

  function renderEditScoreModal(modalEl) {
    if (!modalEl) return;
    const targetScreen = activeReportScreenId || "1:4757";
    const isTraining = targetScreen === "1:2542" || targetScreen === "99:15900";
    const decKey = getReportDecisionKey(targetScreen);
    const baseReport = isTraining
      ? (state.wsLastEvaluation || (CAT.radarReports && CAT.radarReports["1:2542"]))
      : ((CAT.radarReports && (CAT.radarReports[targetScreen] || CAT.radarReports[decKey])) || null);
    const effReport = getEffectiveReport(targetScreen) || baseReport;
    if (!effReport || !Array.isArray(effReport.axes) || !effReport.axes.length) return;

    const origScore = baseReport && typeof baseReport.score === "number" ? baseReport.score : (effReport.score || 78);
    const baseByName = {};
    ((baseReport && baseReport.axes) || []).forEach((a) => { baseByName[a.name] = a; });

    let activeTab = isTraining ? "metrics" : (editScoreInitialTab === "manual" ? "manual" : "metrics");
    let isRecalculating = false;
    let draftAxes = effReport.axes.map((a) => ({
      ...a,
      score: typeof a.score === "number" ? a.score : 3,
      max: Number(a.max) || 5,
      weight: typeof a.weight === "number" ? a.weight : Math.round(100 / effReport.axes.length),
      isNewForAi: false
    }));
    let draftCodeWeight = typeof effReport.codeWeight === "number" ? effReport.codeWeight : 5;
    let draftReason = effReport.overrideReason || "";
    const testPct = typeof effReport.testPct === "number" ? effReport.testPct : 100;

    function calcManualTotals() {
      const sumW = draftAxes.reduce((s, a) => s + (parseInt(a.weight, 10) || 0), 0);
      const effW = sumW > 0 ? sumW : 100;
      const skillPct = Math.round(
        draftAxes.reduce((acc, a) => acc + ((Number(a.score) || 0) / (Number(a.max) || 5)) * ((Number(a.weight) || 0) * 100 / effW), 0)
      );
      const total = Math.max(0, Math.min(100, Math.round((skillPct * (100 - draftCodeWeight)) / 100 + (testPct * draftCodeWeight) / 100)));
      return { sumW, skillPct, total };
    }

    modalEl.style.cssText = "position:relative;left:auto;top:auto;width:auto;height:auto;background:transparent;border:none;box-shadow:none;";
    const slot = modalEl.parentElement;
    if (slot) {
      slot.style.width = "auto";
      slot.style.height = "auto";
    }

    function render() {
      const prevCardEl = modalEl.querySelector(".es-modal-card");
      const prevListEl = modalEl.querySelector(".es-list");
      const prevOverlayEl = document.getElementById("overlay-layer");
      const savedCardScroll = prevCardEl ? prevCardEl.scrollTop : 0;
      const savedListScroll = prevListEl ? prevListEl.scrollTop : 0;
      const savedOverlayScroll = prevOverlayEl ? prevOverlayEl.scrollTop : 0;
      const savedWinScroll = window.scrollY || 0;

      const { sumW, skillPct, total } = calcManualTotals();
      const delta = total - origScore;
      const deltaStr = delta === 0 ? "без изменений" : (delta > 0 ? `+${delta}` : `${delta}`);

      const tabsHtml = !isTraining ? `
        <div class="es-tabs" role="tablist">
          <button type="button" role="tab" class="es-tab ${activeTab === "metrics" ? "active" : ""}" data-es-tab="metrics" ${isRecalculating ? "disabled" : ""}>Состав метрик и ИИ-пересчёт</button>
          <button type="button" role="tab" class="es-tab ${activeTab === "manual" ? "active" : ""}" data-es-tab="manual" ${isRecalculating ? "disabled" : ""}>Ручная правка баллов</button>
        </div>
      ` : "";

      let bodyHtml = "";
      if (activeTab === "metrics") {
        const metricsRowsHtml = draftAxes
          .map((a, idx) => {
            const info = CAT.metrics[a.name] || { short: "Метрика оценки" };
            const tag = a.isNewForAi
              ? `<span class="es-new-tag">Новая · оценит ИИ</span>`
              : `<span class="es-orig-hint">Текущий балл: ${a.score}/5</span>`;
            return `
              <div class="es-row">
                <div class="es-row-top">
                  <div class="es-row-name">
                    <span>${escapeHtml(a.name)}</span>
                    <button type="button" class="tr-pill-q" data-es-q="${escapeHtml(a.name)}" title="Описание метрики">?</button>
                    ${tag}
                  </div>
                  <div class="es-w-group">
                    <button type="button" class="rb-step-btn" data-es-wdec="${idx}" ${isRecalculating ? "disabled" : ""}>−</button>
                    <input class="rb-weight-inp" type="number" min="0" max="100" step="5" value="${a.weight}" data-es-w="${idx}" style="width:52px;height:28px;font-size:12.5px;" ${isRecalculating ? "disabled" : ""} />
                    <button type="button" class="rb-step-btn" data-es-winc="${idx}" ${isRecalculating ? "disabled" : ""}>+</button>
                    <span class="tr-pct">%</span>
                    <button type="button" class="rb-del-btn" data-es-del="${idx}" title="Убрать метрику" ${isRecalculating ? "disabled" : ""}>✕</button>
                  </div>
                </div>
                <div style="font-size:12px;color:var(--t-text-muted);">${escapeHtml(info.short)}</div>
              </div>`;
          })
          .join("");

        bodyHtml = `
          <p class="sc-note" style="margin:0 0 12px;font-size:13px;">
            Уберите лишние метрики или добавьте новые из каталога (${(() => { const n = Object.keys(CAT.metrics || {}).length, m10 = n % 10, m100 = n % 100; return `${n} ${(m10 === 1 && m100 !== 11) ? "метрика" : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? "метрики" : "метрик"}`; })()}). ИИ заново проанализирует диалог, код и тесты по обновлённому списку.
          </p>

          <div class="es-preset-bar">
            <select id="es-preset-sel" class="ns-select" style="height:34px;font-size:12.5px;flex:1 1 200px;" ${isRecalculating ? "disabled" : ""}>
              <option value="">Загрузить профиль метрик...</option>
              <option value="core_6">${RUBRIC_PROFILE_PRESETS.core_6.label}</option>
              <option value="backend_incident">${RUBRIC_PROFILE_PRESETS.backend_incident.label}</option>
              <option value="ml_data">${RUBRIC_PROFILE_PRESETS.ml_data.label}</option>
              <option value="ab_analytics">${RUBRIC_PROFILE_PRESETS.ab_analytics.label}</option>
              <option value="builder_53">Мой профиль из конструктора</option>
            </select>
            <button type="button" class="rb-btn-outline" id="es-add-metric" style="font-size:12.5px;padding:6px 10px;" ${isRecalculating ? "disabled" : ""}>+ Добавить метрику</button>
            ${sumW !== 100 ? `<button type="button" class="rb-btn-outline" id="es-balance" style="font-size:12.5px;padding:6px 10px;" ${isRecalculating ? "disabled" : ""}>Выровнять (${sumW}% → 100%)</button>` : ""}
          </div>

          <div class="es-list">${metricsRowsHtml}</div>

          <div class="tr-code-row" style="margin-top:10px;">
            <label class="tr-code-item">
              <span class="tr-code-label">Вес поведения кода и тестов</span>
              <input class="rb-weight-inp" type="number" min="0" max="35" step="1" value="${draftCodeWeight}" id="es-cw" style="width:58px;height:28px;font-size:12.5px;" ${isRecalculating ? "disabled" : ""} />
              <span class="tr-code-hint">% (навыки: ${100 - draftCodeWeight}%)</span>
            </label>
            <span style="margin-left:auto;font-size:12px;color:${sumW === 100 ? "var(--t-status-positive)" : "var(--t-status-warning)"};font-weight:600;">
              ${sumW === 100 ? "✓ Сумма весов 100%" : `Сумма весов: ${sumW}%`}
            </span>
          </div>

          ${isRecalculating ? `
            <div class="es-ai-loading">
              <span class="cl-spinner" style="width:18px;height:18px;border-width:2px;margin:0;flex-shrink:0;"></span>
              <span>ИИ заново анализирует диалог и код по выбранным метрикам…</span>
            </div>
          ` : ""}

          <div class="es-footer">
            ${!isTraining ? `<button type="button" class="rb-btn-outline" id="es-reset" style="font-size:12.5px;" ${isRecalculating ? "disabled" : ""}>Сбросить к платформе</button>` : "<span></span>"}
            <div style="display:flex;gap:8px;margin-left:auto;">
              <button type="button" class="rb-btn-outline" data-es-close ${isRecalculating ? "disabled" : ""}>Отмена</button>
              <button type="button" class="r43-btn-primary" id="es-recalc-ai" style="width:auto;padding:0 16px;" ${isRecalculating ? "disabled" : ""}>
                ${isRecalculating ? "Пересчитываем…" : "Пересчитать с ИИ"}
              </button>
            </div>
          </div>
        `;
      } else {
        const manualRowsHtml = draftAxes
          .map((a, idx) => {
            const origA = baseByName[a.name];
            const origHint = origA ? `Платформа: ${origA.score}/5` : "Метрика профиля";
            const scoreBtns = [0, 1, 2, 3, 4, 5]
              .map(
                (v) => `<button type="button" class="es-sc-btn ${a.score === v ? "active" : ""}" data-es-sc="${idx}:${v}">${v}</button>`
              )
              .join("");
            return `
              <div class="es-row">
                <div class="es-row-top">
                  <div class="es-row-name">
                    <span>${escapeHtml(a.name)}</span>
                    <button type="button" class="tr-pill-q" data-es-q="${escapeHtml(a.name)}" title="Описание метрики">?</button>
                  </div>
                  <span class="es-orig-hint es-orig-right">${origHint} · вес ${a.weight}%</span>
                </div>
                <div class="es-row-ctrls">
                  <div class="es-sc-group" role="group" aria-label="Балл по ${escapeHtml(a.name)}">${scoreBtns}</div>
                </div>
              </div>`;
          })
          .join("");

        bodyHtml = `
          <p class="sc-note" style="margin:0 0 12px;font-size:13px;">
            Скорректируйте баллы (0–5) по метрикам вручную и укажите причину. Исходная оценка платформы (${origScore}) останется в истории отчёта.
          </p>

          <div class="es-score-banner">
            <div>
              <div style="font-size:12px;color:var(--t-text-faint);">Оценка платформы</div>
              <div style="font-size:20px;font-weight:600;color:var(--t-text-muted);">${origScore} <span style="font-size:13px;font-weight:400;">/ 100</span></div>
            </div>
            <div style="font-size:18px;color:var(--t-text-faint);">→</div>
            <div>
              <div style="font-size:12px;color:var(--t-text-faint);">Итог команды (${deltaStr})</div>
              <div style="font-size:22px;font-weight:700;color:var(--t-text-primary);">${total} <span style="font-size:13px;font-weight:400;color:var(--t-text-muted);">/ 100</span></div>
            </div>
            <div style="margin-left:auto;text-align:right;font-size:12px;color:var(--t-text-muted);">
              <div>Навыки: <strong>${skillPct}</strong> (${100 - draftCodeWeight}%)</div>
              <div>Код/тесты: <strong>${testPct}</strong> (${draftCodeWeight}%)</div>
            </div>
          </div>

          <div class="es-list">${manualRowsHtml}</div>

          <div style="margin-top:12px;">
            <label style="display:block;font-size:12.5px;font-weight:600;color:var(--t-text-primary);margin-bottom:6px;" for="es-reason">Причина изменения</label>
            <textarea id="es-reason" class="ns-textarea" style="min-height:64px;font-size:13px;" placeholder="Например: повысили «Проверка ответа ИИ» после просмотра диалога — кандидат сам нашёл баг и указал ИИ, как исправить">${escapeHtml(draftReason)}</textarea>
          </div>

          <div class="es-footer">
            <button type="button" class="rb-btn-outline" id="es-reset" style="font-size:12.5px;">Сбросить к платформе</button>
            <div style="display:flex;gap:8px;margin-left:auto;">
              <button type="button" class="rb-btn-outline" data-es-close>Отмена</button>
              <button type="button" class="r43-btn-primary" id="es-save" style="width:auto;padding:0 16px;">Сохранить ручную оценку</button>
            </div>
          </div>
        `;
      }

      modalEl.innerHTML = `
        <div class="es-modal-card" role="dialog" aria-modal="true" aria-label="Настройка метрик и оценки">
          <div class="r43-card-head" style="margin-bottom:8px;">
            <h2 class="r43-card-title" style="font-size:18px;line-height:24px;">${activeTab === "metrics" ? "Настроить метрики и пересчитать с ИИ" : "Изменить оценку вручную"}</h2>
            <button type="button" class="rm-close" data-es-close aria-label="Закрыть"><svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
          </div>
          ${tabsHtml}
          ${bodyHtml}
        </div>
      `;

      const nextCardEl = modalEl.querySelector(".es-modal-card");
      const nextListEl = modalEl.querySelector(".es-list");
      const nextOverlayEl = document.getElementById("overlay-layer");
      if (nextCardEl && savedCardScroll) nextCardEl.scrollTop = savedCardScroll;
      if (nextListEl && savedListScroll) nextListEl.scrollTop = savedListScroll;
      if (nextOverlayEl && savedOverlayScroll) nextOverlayEl.scrollTop = savedOverlayScroll;
      if (savedWinScroll && window.scrollY !== savedWinScroll) window.scrollTo(0, savedWinScroll);

      modalEl.querySelectorAll("[data-es-close]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isRecalculating) return;
          if (appApi) appApi.closeOverlay();
        });
      });

      modalEl.querySelectorAll("[data-es-tab]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isRecalculating) return;
          activeTab = btn.dataset.esTab;
          render();
        });
      });

      modalEl.querySelectorAll("[data-es-q]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          openMetricModal(btn.dataset.esQ);
        });
      });

      const resetBtn = modalEl.querySelector("#es-reset");
      if (resetBtn) {
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (state.reportOverrides) delete state.reportOverrides[decKey];
          persistState();
          if (appApi) {
            appApi.closeOverlay(true);
            if (appApi.reloadCurrent) appApi.reloadCurrent();
          }
          showToast("Оценка сброшена к исходной оценке платформы");
        });
      }

      if (activeTab === "metrics") {
        modalEl.querySelectorAll("[data-es-wdec]").forEach((b) => {
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            const i = +b.dataset.esWdec;
            draftAxes[i].weight = Math.max(0, (parseInt(draftAxes[i].weight, 10) || 0) - 5);
            render();
          });
        });
        modalEl.querySelectorAll("[data-es-winc]").forEach((b) => {
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            const i = +b.dataset.esWinc;
            draftAxes[i].weight = Math.min(100, (parseInt(draftAxes[i].weight, 10) || 0) + 5);
            render();
          });
        });
        modalEl.querySelectorAll("[data-es-w]").forEach((inp) => {
          inp.addEventListener("change", () => {
            const idx = +inp.dataset.esW;
            draftAxes[idx].weight = Math.max(0, Math.min(100, parseInt(inp.value, 10) || 0));
            render();
          });
        });
        modalEl.querySelectorAll("[data-es-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (draftAxes.length <= 1) {
              showToast("Должна остаться минимум 1 метрика");
              return;
            }
            draftAxes.splice(+btn.dataset.esDel, 1);
            render();
          });
        });
        const cwInp = modalEl.querySelector("#es-cw");
        if (cwInp) {
          cwInp.addEventListener("change", () => {
            draftCodeWeight = Math.max(0, Math.min(35, parseInt(cwInp.value, 10) || 0));
            render();
          });
        }
        const presetSel = modalEl.querySelector("#es-preset-sel");
        if (presetSel) {
          presetSel.addEventListener("change", () => {
            const val = presetSel.value;
            if (!val) return;
            const srcMetrics = val === "builder_53"
              ? (state.rubricMetrics || [])
              : ((RUBRIC_PROFILE_PRESETS[val] && RUBRIC_PROFILE_PRESETS[val].metrics) || []);
            if (!srcMetrics.length) return;
            const curByName = {};
            draftAxes.forEach((a) => { curByName[a.name] = a; });
            draftAxes = srcMetrics.map((m) => {
              const ex = curByName[m.name] || baseByName[m.name];
              return ex
                ? { ...ex, weight: m.weight, isNewForAi: false }
                : { name: m.name, score: 0, max: 5, weight: m.weight, why: "", criteria: [], isNewForAi: true };
            });
            render();
          });
        }
        const balBtn = modalEl.querySelector("#es-balance");
        if (balBtn) {
          balBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const n = draftAxes.length;
            const b = Math.floor(100 / n);
            let rem = 100 - b * n;
            draftAxes.forEach((a) => {
              a.weight = b + (rem > 0 ? 1 : 0);
              if (rem > 0) rem--;
            });
            render();
          });
        }
        const addBtn = modalEl.querySelector("#es-add-metric");
        if (addBtn) {
          addBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            state.rubricMetrics = draftAxes.map((a) => ({ name: a.name, weight: a.weight }));
            openLiveMetricLibraryModal(() => {
              const curByName = {};
              draftAxes.forEach((a) => { curByName[a.name] = a; });
              draftAxes = state.rubricMetrics.map((m) => {
                const ex = curByName[m.name] || baseByName[m.name];
                return ex
                  ? { ...ex, weight: m.weight, isNewForAi: Boolean(ex.isNewForAi) }
                  : { name: m.name, score: 0, max: 5, weight: m.weight, why: "", criteria: [], isNewForAi: true };
              });
              render();
            });
          });
        }
        const aiRecalcBtn = modalEl.querySelector("#es-recalc-ai");
        if (aiRecalcBtn) {
          aiRecalcBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (isRecalculating) return;
            // Normalize weights to 100 if user left them slightly off
            const totalW = draftAxes.reduce((s, a) => s + (parseInt(a.weight, 10) || 0), 0);
            const customMetrics = draftAxes.map((a) => {
              const info = CAT.metrics[a.name] || {};
              const w = totalW > 0 ? Math.max(1, Math.round(((parseInt(a.weight, 10) || 0) * 100) / totalW)) : Math.round(100 / draftAxes.length);
              return { name: a.name, weight: w, description: info.short || "" };
            });

            isRecalculating = true;
            render();

            try {
              const dbData = getViewingDbAttempt();
              const auth = window.__APP_AUTH__;
              if (dbData && dbData.attempt && auth && auth.isHttp && auth.reEvaluateAttempt) {
                const reRes = await auth.reEvaluateAttempt(dbData.attempt.id, {
                  customMetrics,
                  codeWeight: draftCodeWeight,
                  codePenaltyMax: 0
                });
                if (!reRes.ok || !reRes.evaluation) {
                  throw new Error(reRes.error || "Не удалось пересчитать с ИИ");
                }
                if (auth.setViewingAttemptData) auth.setViewingAttemptData(null);
                isRecalculating = false;
                if (appApi) {
                  appApi.closeOverlay(true);
                  if (appApi.reloadCurrent) appApi.reloadCurrent();
                }
                showToast(`✓ ИИ пересчитал и сохранил в БД: ${reRes.evaluation.score}/100 (v${reRes.version || 2})`);
                return;
              }
              const evalPayload = buildCandidateEvalPayloadForReport(targetScreen, customMetrics, draftCodeWeight);
              const res = AI && AI.evaluateAttemptBackend
                ? await AI.evaluateAttemptBackend(evalPayload)
                : null;
              if (!res || !Array.isArray(res.axes) || !res.axes.length) {
                throw new Error("Пустой ответ оценщика");
              }

              if (isTraining) {
                state.wsLastEvaluation = res;
                const tid = state.wsTaskId || "orders_dedupe";
                if (!state.taskRubrics || typeof state.taskRubrics !== "object") state.taskRubrics = {};
                state.taskRubrics[tid] = {
                  metrics: customMetrics.map((m) => ({ name: m.name, weight: m.weight })),
                  codeWeight: draftCodeWeight,
                  codePenaltyMax: 0,
                  profilePreset: "custom"
                };
              } else {
                if (!state.reportOverrides || typeof state.reportOverrides !== "object") state.reportOverrides = {};
                state.reportOverrides[decKey] = {
                  axes: res.axes.map((a) => ({ ...a })),
                  score: res.score,
                  skillPct: res.skillPct,
                  codeWeight: typeof res.codeWeight === "number" ? res.codeWeight : draftCodeWeight,
                  verdict: res.verdict || "",
                  graderSource: res.graderSource || "Hybrid LLM Judge",
                  aiRecalculated: true,
                  origScore,
                  reason: `Пересчитано ИИ (${res.graderSource || "LLM"}) по новому набору из ${res.axes.length} метрик`,
                  updatedAt: new Date().toISOString()
                };
              }
              persistState();
              isRecalculating = false;
              if (appApi) {
                appApi.closeOverlay(true);
                if (appApi.reloadCurrent) appApi.reloadCurrent();
              }
              showToast(`✓ ИИ пересчитал отчёт по новым метрикам: ${res.score}/100`);
            } catch (err) {
              isRecalculating = false;
              render();
              showToast(`Не удалось пересчитать с ИИ: ${err && err.message ? err.message : "ошибка сети"}`);
            }
          });
        }
      } else {
        modalEl.querySelectorAll("[data-es-sc]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const [iStr, vStr] = btn.dataset.esSc.split(":");
            draftAxes[+iStr].score = +vStr;
            render();
          });
        });
        const reasonEl = modalEl.querySelector("#es-reason");
        if (reasonEl) {
          reasonEl.addEventListener("input", () => { draftReason = reasonEl.value; });
        }
        const saveBtn = modalEl.querySelector("#es-save");
        if (saveBtn) {
          saveBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const dbData = getViewingDbAttempt();
            const auth = window.__APP_AUTH__;
            if (dbData && dbData.attempt && auth && auth.isHttp && auth.overrideAttemptEvaluation) {
              saveBtn.disabled = true;
              const ovRes = await auth.overrideAttemptEvaluation(dbData.attempt.id, {
                axes: draftAxes.map((a) => ({ name: a.name, score: a.score, weight: a.weight })),
                codeWeight: draftCodeWeight,
                reason: draftReason.trim()
              });
              saveBtn.disabled = false;
              if (!ovRes.ok) {
                showToast(ovRes.error || "Не удалось сохранить ручную оценку");
                return;
              }
              if (auth.setViewingAttemptData) auth.setViewingAttemptData(null);
              if (appApi) {
                appApi.closeOverlay(true);
                if (appApi.reloadCurrent) appApi.reloadCurrent();
              }
              showToast(`✓ Ручная оценка сохранена в БД: ${ovRes.evaluation.score}/100 (v${ovRes.version || 2})`);
              return;
            }
            const res = calcManualTotals();
            if (!state.reportOverrides || typeof state.reportOverrides !== "object") state.reportOverrides = {};
            state.reportOverrides[decKey] = {
              axes: draftAxes.map((a) => ({ ...a })),
              score: res.total,
              skillPct: res.skillPct,
              codeWeight: draftCodeWeight,
              aiRecalculated: false,
              origScore,
              reason: draftReason.trim(),
              updatedAt: new Date().toISOString()
            };
            state.candidateDecisions[decKey] = `Изменено (${res.total})`;
            persistState();
            if (appApi) {
              appApi.closeOverlay(true);
              if (appApi.reloadCurrent) appApi.reloadCurrent();
            }
            showToast(`✓ Оценка обновлена вручную: ${res.total}/100`);
          });
        }
      }
    }

    render();
  }

  function openInterfaceSettingsModal() {
    openRichModal(`
      <div class="sc-modal-card" role="dialog" aria-modal="true" aria-label="Настройки интерфейса" onclick="event.stopPropagation()">
        <div class="r43-card-head">
          <h2 class="r43-card-title" style="font-size:18px;line-height:24px;">Настройки интерфейса</h2>
          <button type="button" class="rm-close" data-rm-close aria-label="Закрыть"><svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
        </div>
        <p class="sc-note" style="font-size:13.5px;color:var(--t-text-muted);">Раздел в разработке. Переключение темы доступно прямо в нижней части бокового меню.</p>
        <div class="td-facts" style="border-top:1px solid var(--t-border-rule);padding-top:12px;">
          <div class="td-fact"><span class="td-fact-k">Язык интерфейса</span><span class="td-fact-v">Русский</span></div>
          <div class="td-fact"><span class="td-fact-k">Плотность списков</span><span class="td-fact-v">Стандартная</span></div>
          <div class="td-fact"><span class="td-fact-k">Размер шрифта кода</span><span class="td-fact-v">13 px</span></div>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="r43-btn-primary" style="width:auto;padding:0 16px;" data-rm-close>Закрыть</button>
        </div>
      </div>
    `);
  }

  function injectSidebarLogoutButton(root) {
    const sidebar = root.querySelector(".app-sidebar");
    const topBar = root.querySelector(".app-topbar");
    if (!sidebar) return;

    // Hide original bottom-left profile box and add Settings placeholder in sidebar
    Array.from(sidebar.children).forEach((ch) => {
      const txt = ch.textContent || "";
      if (txt.includes("Алексей Волков") || txt.includes("Команда «") || (state.userProfile && state.userProfile.name && txt.includes(state.userProfile.name))) {
        ch.style.display = "none";
      }
    });

    if (!sidebar.querySelector(".sb-settings-btn")) {
      const setBtn = document.createElement("button");
      setBtn.type = "button";
      setBtn.className = "sb-settings-btn";
      setBtn.innerHTML =
        '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2.5" y1="4.5" x2="13.5" y2="4.5"/><line x1="2.5" y1="8" x2="13.5" y2="8"/><line x1="2.5" y1="11.5" x2="13.5" y2="11.5"/><circle cx="6" cy="4.5" r="1.5" fill="var(--t-bg-frame)"/><circle cx="10.5" cy="8" r="1.5" fill="var(--t-bg-frame)"/><circle cx="5.5" cy="11.5" r="1.5" fill="var(--t-bg-frame)"/></svg><span>Настройки</span>';
      setBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openInterfaceSettingsModal();
      });
      sidebar.appendChild(setBtn);
    }

    // Move profile & logout button to top-right of dashboard topbar
    if (topBar && !topBar.querySelector(".tb-profile-wrap")) {
      const profile = state.userProfile || { name: "Алексей Волков", initials: "АВ" };
      const wrap = document.createElement("div");
      wrap.className = "tb-profile-wrap";

      const profBtn = document.createElement("button");
      profBtn.type = "button";
      profBtn.className = "tb-profile-btn";
      profBtn.title = "Профиль и настройки аккаунта";
      profBtn.innerHTML = `<span class="tb-profile-avatar">${escapeHtml(profile.initials || "АВ")}</span><span class="tb-profile-name">${escapeHtml(profile.name || "Алексей Волков")}</span>`;
      profBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (appApi) appApi.navigateTo("1:3668", { resetScroll: true });
      });

      const outBtn = document.createElement("button");
      outBtn.type = "button";
      outBtn.className = "sb-logout-btn";
      outBtn.title = "Выйти из аккаунта";
      outBtn.setAttribute("aria-label", "Выйти из аккаунта");
      outBtn.innerHTML =
        '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5H3.5A1.5 1.5 0 0 0 2 4v8a1.5 1.5 0 0 0 1.5 1.5H6"/><path d="M10.5 11.25L13.75 8L10.5 4.75"/><path d="M13.5 8H6"/></svg>';
      outBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          if (window.location.protocol === "http:" || window.location.protocol === "https:") {
            await fetch("/auth/logout", { method: "POST" });
          }
        } catch (_) {}
        showToast("Вы вышли из аккаунта");
        try {
          if (window.location.protocol === "http:" || window.location.protocol === "https:") {
            const chk = await fetch("/api/health", { cache: "no-store" });
            if (chk.status === 401) {
              window.location.href = "/";
              return;
            }
          }
        } catch (_) {}
        if (appApi) appApi.navigateTo("1:1246", { resetScroll: true });
      });

      wrap.appendChild(profBtn);
      wrap.appendChild(outBtn);
      topBar.appendChild(wrap);
    }
  }

  function enhanceCandidatesListStatus(root) {
    // Reflect persisted decisions and unify ALL status indicators on 4.1 Кандидаты
    const content = root.querySelector('[data-nm="Содержимое"]');
    if (!content) return;
    const oldBanner = content.querySelector(".c41-status-banner");
    if (oldBanner) oldBanner.remove();

    const candMap = {
      "1:4757": "Алексей Морозов",
      "25:3577": "Денис Ларин",
      "25:3851": "Полина Орлова"
    };

    const STATUS_STYLE = {
      "Ждёт вашего решения": { label: "Ждёт решения", cls: "is-wait" },
      "Ждёт решения": { label: "Ждёт решения", cls: "is-wait" },
      "Решение принято": { label: "Принято", cls: "is-ok" },
      "Оценка принята": { label: "Принято", cls: "is-ok" },
      "Принято": { label: "Принято", cls: "is-ok" },
      "Решает задачу": { label: "Решает задачу", cls: "is-active" },
      "Приглашение отправлено": { label: "Приглашение отправлено", cls: "is-muted" }
    };

    const applyStatusDot = (textEl, label, cls) => {
      textEl.textContent = label;
      textEl.style.color = cls === "is-wait" ? "var(--t-text-primary)" : "var(--t-text-muted)";
      textEl.style.fontWeight = "500";
      const pill = textEl.parentElement;
      if (pill && pill.dataset.c41Unified !== "1") {
        pill.dataset.c41Unified = "1";
        pill.style.background = "transparent";
        pill.style.borderColor = "transparent";
        pill.style.paddingLeft = "0";
        pill.style.paddingRight = "0";
        pill.style.display = "inline-flex";
        pill.style.alignItems = "center";
        pill.style.width = "auto";
        const dot = document.createElement("span");
        dot.className = `c41-status-dot ${cls}`;
        dot.setAttribute("aria-hidden", "true");
        pill.insertBefore(dot, textEl);
        textEl.style.position = "relative";
        textEl.style.left = "auto";
        textEl.style.top = "auto";
        textEl.style.width = "auto";
      } else if (pill) {
        const dot = pill.querySelector(".c41-status-dot");
        if (dot) dot.className = `c41-status-dot ${cls}`;
      }
    };

    // 1. Update candidate rows that have a persisted decision
    Object.entries(state.candidateDecisions).forEach(([reportId, decisionText]) => {
      const candName = candMap[reportId];
      if (!candName) return;
      const rows = Array.from(content.querySelectorAll('[data-nm^="Строка / "], .fn'));
      const matchedRow = rows.find((el) => {
        const txt = el.textContent || "";
        return txt.includes(candName) && txt.includes("Ждёт") && el.children.length >= 2 && el.children.length <= 12;
      });
      if (matchedRow) {
        matchedRow.querySelectorAll(".ft").forEach((t) => {
          const s = t.textContent.trim();
          if (s === "Ждёт вашего решения" || s === "Ждёт решения") {
            const label = decisionText === "Оценка принята" ? "Принято" : decisionText;
            applyStatusDot(t, label, "is-ok");
          }
        });
      }
    });

    // 2. Unify ALL remaining status pills on 4.1 into the exact same dot + text style
    const statusTextEls = Array.from(content.querySelectorAll(".ft")).filter((t) => {
      return Object.prototype.hasOwnProperty.call(STATUS_STYLE, t.textContent.trim());
    });
    statusTextEls.forEach((t) => {
      const spec = STATUS_STYLE[t.textContent.trim()];
      if (spec) applyStatusDot(t, spec.label, spec.cls);
    });

    // 3. Count actual pending/accepted rows in table
    let pendingCount = 0;
    let acceptedCount = 0;
    statusTextEls.forEach((t) => {
      const s = t.textContent.trim();
      if (s === "Ждёт решения" || s === "Ждёт вашего решения") pendingCount += 1;
      else if (s === "Принято" || s === "Решение принято") acceptedCount += 1;
    });

    // 4. Update tab counters (handles both single-span and split-span Figma tabs!)
    content.querySelectorAll(".ft").forEach((t) => {
      const s = t.textContent.trim();
      if (s === "Ждут решения" && t.parentElement) {
        const sibNum = Array.from(t.parentElement.querySelectorAll(".ft")).find((x) => x !== t && /^\d+$/.test(x.textContent.trim()));
        if (sibNum) sibNum.textContent = String(pendingCount);
      } else if (s === "Приняты" && t.parentElement) {
        const sibNum = Array.from(t.parentElement.querySelectorAll(".ft")).find((x) => x !== t && /^\d+$/.test(x.textContent.trim()));
        if (sibNum) sibNum.textContent = String(acceptedCount);
      } else if (/^Ждут решения\s+\d+$/i.test(s)) {
        t.textContent = `Ждут решения ${pendingCount}`;
      } else if (/^Приняты\s+\d+$/i.test(s)) {
        t.textContent = `Приняты ${acceptedCount}`;
      } else if (/^\d+\s+отч[её]т\w*\s+жд[её]т\s+вашего\s+решения$/i.test(s)) {
        if (pendingCount === 0) {
          t.textContent = "Все решения приняты";
        } else {
          const word = pendingCount === 1 ? "отчёт ждёт" : (pendingCount >= 2 && pendingCount <= 4 ? "отчёта ждут" : "отчётов ждут");
          t.textContent = `${pendingCount} ${word} вашего решения`;
        }
      }
    });
  }

  function enhanceInviteWizard(root) {
    root.querySelectorAll('[data-nm*="Отправить приглашение"], [data-nm*="Пригласить"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const inputs = Array.from(root.querySelectorAll(".fn-live-input")).map((i) => i.value.trim()).filter(Boolean);
        if (inputs.length) {
          state.invitedCandidates.push({ label: inputs[0], date: nowHHMM() });
          persistState();
          showToast(`✓ Приглашение отправлено (${inputs[0]})`);
        }
      });
    });
  }

  function enhancePostSubmitQuestions(root) {
    // Screen 3.6 Два вопроса после сдачи: capture typed answers!
    root.querySelectorAll('[data-nm*="Отправить"], [data-nm*="Завершить"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const vals = Array.from(root.querySelectorAll(".fn-live-input")).map((i) => i.value.trim()).filter(Boolean);
        if (vals.length) {
          state.interviewAnswers = vals;
          persistState();
          showToast("✓ Ответы на контрольные вопросы сохранены в отчёт");
        }
      });
    });
  }

  function enhanceAuthAndProfile(root, screenId) {
    if (screenId === "1:1424" || screenId === "1:1480") {
      // Remove GitHub / Yandex OAuth row and divider, then shift form fields upward
      const allBoxes = Array.from(root.querySelectorAll(".fn"));
      const oauthRow = allBoxes.find((el) => {
        const t = el.textContent || "";
        return t.includes("GitHub") && t.includes("Яндекс") && (parseFloat(el.style.height) || 0) <= 56;
      });
      if (oauthRow && oauthRow.parentElement && oauthRow.dataset.oauthRemoved !== "1") {
        oauthRow.dataset.oauthRemoved = "1";
        const formBox = oauthRow.parentElement;
        const oauthTop = parseFloat(oauthRow.style.top) || 0;
        const dividerRow = Array.from(formBox.children).find((ch) =>
          (ch.textContent || "").trim() === "или по почте"
        );
        const shiftY = 96;
        oauthRow.style.display = "none";
        if (dividerRow) dividerRow.style.display = "none";
        Array.from(formBox.children).forEach((ch) => {
          if (ch === oauthRow || ch === dividerRow) return;
          const t = parseFloat(ch.style.top);
          if (!isNaN(t) && t > oauthTop) {
            ch.style.top = Math.max(0, t - shiftY) + "px";
          }
        });
        const fh = parseFloat(formBox.style.height);
        if (!isNaN(fh) && fh > shiftY) formBox.style.height = (fh - shiftY) + "px";
        if (formBox.parentElement) {
          const ph = parseFloat(formBox.parentElement.style.height);
          if (!isNaN(ph) && ph > shiftY) formBox.parentElement.style.height = (ph - shiftY) + "px";
        }

        // Add compact GitHub & Yandex icon buttons below the primary submit button
        const primaryBtn = formBox.querySelector('[data-nm="Кнопка / Войти"], [data-nm="Кнопка / Продолжить"]');
        if (primaryBtn && !formBox.querySelector(".auth-oauth-wrap")) {
          const pTop = parseFloat(primaryBtn.style.top) || 0;
          const pH = parseFloat(primaryBtn.style.height) || 44;
          const insertTop = pTop + pH + 16;
          const extraH = 92;
          Array.from(formBox.children).forEach((ch) => {
            if (ch === primaryBtn || ch === oauthRow || ch === dividerRow) return;
            const t = parseFloat(ch.style.top);
            if (!isNaN(t) && t >= pTop + pH) {
              ch.style.top = (t + extraH) + "px";
            }
          });
          const curFh = parseFloat(formBox.style.height);
          if (!isNaN(curFh)) formBox.style.height = (curFh + extraH) + "px";
          if (formBox.parentElement) {
            const curPh = parseFloat(formBox.parentElement.style.height);
            if (!isNaN(curPh)) formBox.parentElement.style.height = (curPh + extraH) + "px";
          }

          const ghSvg =
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.02c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>';
          const yaSvg =
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#FC3F1D"/><path d="M13.3 7.1h-.9c-1.5 0-2.3.8-2.3 2 0 1.4.6 2 1.9 2.9l1 .7-3 4.4H8l2.6-3.9c-1.5-1.1-2.4-2.1-2.4-4 0-2.3 1.6-3.8 4.2-3.8H15V17h-1.7V7.1z" fill="#fff"/></svg>';

          const oauthWrap = document.createElement("div");
          oauthWrap.className = "auth-oauth-wrap";
          oauthWrap.style.top = insertTop + "px";
          oauthWrap.innerHTML = `
            <div class="auth-oauth-sep">или войти через</div>
            <div class="auth-oauth-icons">
              <button type="button" class="auth-oauth-btn" title="Войти через GitHub" aria-label="Войти через GitHub">${ghSvg}</button>
              <button type="button" class="auth-oauth-btn" title="Войти через Яндекс" aria-label="Войти через Яндекс">${yaSvg}</button>
            </div>
          `;
          oauthWrap.querySelectorAll(".auth-oauth-btn").forEach((b) => {
            b.addEventListener("click", (e) => {
              e.stopPropagation();
              if (appApi) appApi.navigateTo("1:1671", { resetScroll: true });
            });
          });
          formBox.appendChild(oauthWrap);
        }
      }

      // Replace "Показать" button with an inline eye toggle inside the full-width password input
      const showBtn = root.querySelector('[data-nm="Кнопка / Показать"]');
      if (showBtn && showBtn.parentElement && showBtn.dataset.eyeReplaced !== "1") {
        showBtn.dataset.eyeReplaced = "1";
        const pwdRow = showBtn.parentElement;
        const inputWrap = Array.from(pwdRow.children).find((ch) => ch !== showBtn);
        if (inputWrap) {
          inputWrap.style.width = "100%";
          inputWrap.querySelectorAll(".fn").forEach((inner) => {
            inner.style.width = "100%";
          });
          const liveInp = inputWrap.querySelector(".fn-live-input");
          if (liveInp) {
            const leftPx = parseFloat(liveInp.style.left) || 0;
            liveInp.style.width = leftPx > 0 ? `calc(100% - ${leftPx + 40}px)` : "100%";
            liveInp.style.paddingRight = leftPx > 0 ? "0" : "40px";
            if (liveInp.type === "text") liveInp.type = "password";
          }
        }

        const eyeSvg =
          '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>';
        const eyeOffSvg =
          '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l12 12"/><path d="M6.6 6.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 12.1A6.8 6.8 0 0 1 8 12.5C4 12.5 1.5 8 1.5 8a11.7 11.7 0 0 1 2.7-3.2"/><path d="M6.2 3.8A6.5 6.5 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11.7 11.7 0 0 1-1.6 2.1"/></svg>';

        let visible = false;
        const eyeBtn = document.createElement("button");
        eyeBtn.type = "button";
        eyeBtn.className = "pwd-eye-btn";
        eyeBtn.title = "Показать пароль";
        eyeBtn.setAttribute("aria-label", "Показать пароль");
        eyeBtn.setAttribute("aria-pressed", "false");
        eyeBtn.innerHTML = eyeSvg;
        eyeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          visible = !visible;
          const liveInp = pwdRow.querySelector(".fn-live-input");
          if (liveInp) liveInp.type = visible ? "text" : "password";
          eyeBtn.innerHTML = visible ? eyeOffSvg : eyeSvg;
          eyeBtn.title = visible ? "Скрыть пароль" : "Показать пароль";
          eyeBtn.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
          eyeBtn.setAttribute("aria-pressed", visible ? "true" : "false");
        });

        showBtn.replaceWith(eyeBtn);
      }
    }

    const saveBtns = root.querySelectorAll('[data-nm="Кнопка / Сохранить"], [data-nm="Кнопка / Создать аккаунт"], [data-nm="Кнопка / Продолжить"], [data-nm="Кнопка / Войти"]');
    saveBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const inputs = Array.from(root.querySelectorAll(".fn-live-input")).map((i) => i.value.trim()).filter(Boolean);
        if (screenId === "1:3668") {
          if (inputs[0]) {
            state.userProfile.name = inputs[0];
            state.userProfile.initials = inputs[0].split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
          }
          if (inputs[1]) state.userProfile.team = inputs[1];
          persistState();
          syncSidebarAccount(root);
          showToast("✓ Настройки профиля сохранены");
        } else if (screenId === "1:1480" || screenId === "1:1534") {
          if (inputs[0] && !inputs[0].includes("@")) {
            state.userProfile.name = inputs[0];
            state.userProfile.initials = inputs[0].split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
            persistState();
          }
        }
      });
    });
  }

  function enhanceTaskBankTabs(root) {
    // When smart catalog flow is active, tabs are handled cleanly by applyFilters()
    if (CAT.tasksCatalog) return;
    const tabsWrap = root.querySelector('[data-nm="Вкладки"]');
    const listBox = root.querySelector('[data-nm="Задачи банка"]');
    if (!tabsWrap || !listBox) return;

    const tabs = Array.from(tabsWrap.querySelectorAll('[data-nm^="Вкладка / "]'));
    const rows = Array.from(listBox.children).filter((ch) => ch.classList.contains("fn") && parseFloat(ch.style.height) >= 48);
    const origTops = rows.map((r) => parseFloat(r.style.top) || 0);
    const step = rows.length >= 2 ? origTops[1] - origTops[0] : 76;
    const startY = origTops[0] || 0;

    tabs.forEach((tab) => {
      tab.classList.add("is-clickable");
      const label = (tab.querySelector(".ft") || {}).textContent || "";
      tab.addEventListener("click", (e) => {
        e.stopPropagation();
        tabs.forEach((t) => {
          const act = t === tab;
          t.style.borderBottomWidth = act ? "2px" : "0px";
          t.style.borderBottomColor = act ? "var(--t-action-primary)" : "transparent";
        });
        const cat = label.trim().toLowerCase();
        let vis = 0;
        rows.forEach((row) => {
          const match = cat === "все" || row.textContent.toLowerCase().includes(cat);
          row.style.display = match ? "" : "none";
          if (match) {
            row.style.top = (startY + vis * step) + "px";
            vis++;
          }
        });
      });
    });
  }

  function enhanceTaskEditor(root) {
    const info = getActiveTaskInfo();
    root.querySelectorAll(".ft").forEach((t) => {
      const txt = t.textContent.trim();
      if (txt === "Оптимизация медленного запроса" || txt === "Сервис заказов: дедупликация") {
        t.textContent = info.title;
      } else if (txt === "Бэкенд" && t.parentElement && t.parentElement.textContent.includes("Направление")) {
        t.textContent = info.track;
      }
    });
    root.querySelectorAll(".fn-live-input").forEach((inp) => {
      if (inp.value && inp.value.includes("Оптимизация медленного запроса")) {
        inp.value = info.title;
      } else if (inp.value && inp.value.length > 40) {
        inp.value = `${info.leadDesc}\n\n${info.ruleDesc}`;
      }
    });

    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!cols) return;

    const leftCol = cols.firstElementChild;
    const tabs = Array.from(root.querySelectorAll('[data-nm^="Вкладка / "]'));
    let dynOverlay = null;

    function switchEditorTab(name) {
      tabs.forEach((t) => {
        const lbl = ((t.querySelector(".ft") || {}).textContent || "").trim();
        const act = lbl === name;
        t.style.borderBottomWidth = act ? "2px" : "0px";
        t.style.borderBottomColor = act ? "var(--t-action-primary)" : "transparent";
      });
      if (name === "Описание") {
        if (dynOverlay) dynOverlay.style.display = "none";
        return;
      }
      const info = CAT.editorTabs && CAT.editorTabs[name];
      if (!info || !leftCol) return;
      if (!dynOverlay) {
        dynOverlay = document.createElement("div");
        dynOverlay.className = "dyn-panel-overlay";
        dynOverlay.style.top = "60px"; dynOverlay.style.left = "0"; dynOverlay.style.right = "0"; dynOverlay.style.bottom = "0";
        leftCol.appendChild(dynOverlay);
      }
      let body = `<div style="font-size:13.5px;color:var(--t-text-muted);">${escapeHtml(info.subtitle)}</div>`;
      if (info.files) {
        body += info.files.map((f) => `<div><div style="font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:600;margin-bottom:6px;">${escapeHtml(f.name)} <span style="color:var(--t-text-faint);font-weight:400;">· ${escapeHtml(f.lines)}</span></div><div class="ws-code-box">${escapeHtml(f.code)}</div></div>`).join("");
      } else if (info.steps) {
        body += info.steps.map((s) => `<div class="ws-log-row"><span class="rm-q-num">${s.n}</span><span style="flex:1;color:var(--t-text-primary);">${escapeHtml(s.title)}</span><span style="font-size:12px;color:${s.done ? "var(--t-status-positive)" : "var(--t-status-warning)"};">${s.done ? "✓ Готов" : "Черновик"}</span></div>`).join("");
      } else if (info.tests) {
        body += info.tests.map((t) => `<div class="ws-log-row"><span style="color:var(--t-status-positive);font-weight:700;">✓</span><div style="flex:1;"><div style="font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:500;">${escapeHtml(t.name)}</div><div style="font-size:12.5px;color:var(--t-text-muted);margin-top:2px;">${escapeHtml(t.desc)}</div></div><span class="ml-in-profile">${escapeHtml(t.status)}</span></div>`).join("");
      }
      dynOverlay.innerHTML = body;
      dynOverlay.style.display = "flex";
    }

    tabs.forEach((t) => {
      t.classList.add("is-clickable");
      const lbl = ((t.querySelector(".ft") || {}).textContent || "").trim();
      t.addEventListener("click", (e) => { e.stopPropagation(); switchEditorTab(lbl); });
    });

    const mapCheck = {
      "Пункт / Название и условие": "Описание",
      "Пункт / Эталонное решение": "Эталонное решение",
      "Пункт / Эталонный путь": "Эталонный путь",
      "Пункт / Тесты": "Тесты"
    };
    Object.entries(mapCheck).forEach(([nm, targetTab]) => {
      const el = root.querySelector(`[data-nm="${nm}"]`);
      if (el) {
        el.classList.add("is-clickable");
        el.addEventListener("click", (e) => { e.stopPropagation(); switchEditorTab(targetTab); });
      }
    });

    const draftBtn = root.querySelector('[data-nm="Кнопка / Сохранить черновик"]');
    if (draftBtn) {
      draftBtn.classList.add("is-clickable");
      draftBtn.addEventListener("click", (e) => { e.stopPropagation(); showToast("✓ Черновик задачи сохранён"); });
    }
    const pubBtn = root.querySelector('[data-nm="Кнопка / Опубликовать"]');
    if (pubBtn) {
      pubBtn.classList.add("is-clickable");
      pubBtn.addEventListener("click", (e) => { e.stopPropagation(); showToast("✓ Задача опубликована в банке задач"); });
    }
  }

  // === 7. Command Palette (Ctrl+K) ===
  function openCommandPalette() {
    const bd = document.getElementById("cmdk-backdrop");
    if (!bd) return;

    const actions = [
      { title: "Каталог задач (практика)", tag: "Экран", run: () => appApi.navigateTo("1:1671") },
      { title: "Решение задачи · Агентская IDE (2.3)", tag: "IDE", run: () => appApi.navigateTo("1:3955") },
      { title: "Разбор попытки · Радар и чат (2.4)", tag: "Отчёт", run: () => appApi.navigateTo("1:2542") },
      { title: "Приглашения на собеседование (3.2)", tag: "Найм", run: () => appApi.navigateTo("1:2313") },
      { title: "Кандидаты (4.1)", tag: "Найм", run: () => appApi.navigateTo("1:4154") },
      { title: "Отчёт · Алексей Морозов (78)", tag: "Отчёт", run: () => appApi.navigateTo("1:4757") },
      { title: "Отчёт · Денис Ларин (92)", tag: "Отчёт", run: () => appApi.navigateTo("25:3577") },
      { title: "Отчёт · Полина Орлова (82)", tag: "Отчёт", run: () => appApi.navigateTo("25:3851") },
      { title: "Сравнение кандидатов · Общий радар (4.5)", tag: "Найм", run: () => appApi.navigateTo("65:8652") },
      { title: "Банк задач (5.1)", tag: "Найм", run: () => appApi.navigateTo("1:5172") },
      { title: "Редактор задачи (5.2)", tag: "Найм", run: () => appApi.navigateTo("1:5360") },
      { title: "Конструктор оценки", tag: "Метрики", run: () => appApi.navigateTo("1:5537") },
      { title: `Открыть библиотеку метрик (${Object.keys(CAT.metrics || {}).length})`, tag: "Метрики", run: () => openLiveMetricLibraryModal() },
      { title: "Настроить ИИ · Qwen 4 API (NeuroAdapter / LM Studio)", tag: "ИИ API", run: () => openLMStudioModal() },
      { title: "Переключить светлую / тёмную тему", tag: "Тема", run: () => {
        const curDark = document.getElementById("stage").classList.contains("theme-dark");
        state.themeMode = curDark ? "light" : "dark";
        persistState();
        applyTheme(false);
      }},
      { title: "Сбросить все демо-данные", tag: "Сброс", run: resetDemo },
      ...Object.keys(CAT.metrics).map((nm) => ({
        title: `Метрика: ${nm}`,
        tag: CAT.metrics[nm].group,
        run: () => openMetricModal(nm)
      }))
    ];

    let query = "";
    let activeIdx = 0;

    function closeCmdK() {
      bd.classList.remove("open");
      bd.innerHTML = "";
    }

    function renderCmdK() {
      const q = query.trim().toLowerCase();
      const matched = actions.filter((a) => !q || a.title.toLowerCase().includes(q) || a.tag.toLowerCase().includes(q)).slice(0, 14);
      if (activeIdx >= matched.length) activeIdx = 0;

      bd.innerHTML = `
        <div class="cmdk-box" onclick="event.stopPropagation()">
          <input id="cmdk-inp" class="cmdk-input" type="text" value="${escapeHtml(query)}" placeholder="Поиск по экранам, кандидатам, 30 метрикам, LM Studio…" />
          <div class="cmdk-results">
            ${matched.map((a, i) => `<button class="cmdk-item ${i === activeIdx ? "active" : ""}" data-ci="${i}"><span>${escapeHtml(a.title)}</span><span class="cmdk-tag">${escapeHtml(a.tag)}</span></button>`).join("")}
            ${!matched.length ? `<div style="padding:18px;text-align:center;color:var(--t-text-muted);font-size:13.5px;">Ничего не найдено</div>` : ""}
          </div>
        </div>
      `;
      bd.classList.add("open");
      const inp = bd.querySelector("#cmdk-inp");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
      inp.addEventListener("input", () => { query = inp.value; activeIdx = 0; renderCmdK(); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = Math.min(matched.length - 1, activeIdx + 1); renderCmdK(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); renderCmdK(); }
        else if (e.key === "Enter" && matched[activeIdx]) { e.preventDefault(); closeCmdK(); matched[activeIdx].run(); }
        else if (e.key === "Escape") { e.preventDefault(); closeCmdK(); }
      });
      bd.querySelectorAll("[data-ci]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = matched[+btn.dataset.ci];
          closeCmdK();
          if (act) act.run();
        });
      });
    }

    bd.onclick = (e) => { if (e.target === bd) closeCmdK(); };
    renderCmdK();
  }

  function openComprehensionModal(questions, opts = {}) {
    const isInterviewModal = Boolean(opts.isInterview);
    const initialList = Array.isArray(opts.initialAnswers) ? opts.initialAnswers : [];
    const initialById = {};
    initialList.forEach((a) => {
      if (a && a.id) initialById[a.id] = String(a.answer || "");
    });
    return new Promise((resolve) => {
      document.querySelectorAll(".proto-modal-backdrop").forEach((el) => el.remove());
      const bd = document.createElement("div");
      bd.className = "proto-modal-backdrop open";
      const qHtml = questions
        .map(
          (q, idx) => `
          <div style="margin-top:14px;">
            <label class="cq-question-label" style="display:block;font-size:13.5px;font-weight:600;color:var(--t-text-primary);margin-bottom:6px;user-select:none;-webkit-user-select:none;-moz-user-select:none;">
              ${idx + 1}. ${escapeHtml(q.question)}
            </label>
            <textarea class="ws-composer-ta" data-cq-id="${escapeHtml(q.id)}" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--t-border-rule);border-radius:8px;padding:8px 10px;background:var(--t-bg-raised);color:var(--t-text-primary);font-size:13px;" placeholder="Коротко своими словами (1–3 предложения)…">${escapeHtml(initialById[q.id] || "")}</textarea>
          </div>`
        )
        .join("");
      const titleText = isInterviewModal ? "Контрольные вопросы о решении" : "Вопросы по вашему решению";
      const subText = isInterviewModal
        ? "Ответьте своими словами перед отправкой решения команде — ответы входят в итоговую оценку. Вы можете закрыть это окно и вернуться к задаче или чату."
        : "Ответьте коротко перед финальной проверкой (включая скрытые тесты). Ответы напрямую влияют на метрику «Понимание решения».";
      const leftBtnHtml = isInterviewModal
        ? `<button type="button" class="ws-btn-sm-ghost" id="cq-back" style="height:36px;padding:0 14px;font-size:13px;">Вернуться к задаче</button>`
        : `<button type="button" class="ws-btn-sm-ghost" id="cq-skip" style="height:36px;padding:0 14px;font-size:13px;">Пропустить и сдать</button>`;
      const submitLabel = isInterviewModal ? "Отправить решение команде →" : "Отправить на проверку →";

      bd.innerHTML = `
        <div class="proto-modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div style="font-size:18px;font-weight:600;color:var(--t-text-primary);">${titleText}</div>
            <button type="button" class="proto-modal-close" id="cq-close" aria-label="Закрыть">✕</button>
          </div>
          <div style="font-size:13px;color:var(--t-text-muted);margin-top:4px;line-height:19px;">
            ${subText}
          </div>
          ${qHtml}
          <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:18px;">
            ${leftBtnHtml}
            <button type="button" class="ws-send-btn" id="cq-submit" style="height:36px;padding:0 16px;font-size:13px;">${submitLabel}</button>
          </div>
        </div>
      `;
      const mountTarget = document.getElementById("stage") || document.body;
      mountTarget.appendChild(bd);

      let settled = false;
      const readDraft = (skipped) => questions.map((q) => {
        const ta = bd.querySelector(`[data-cq-id="${CSS.escape(q.id)}"]`);
        return { id: q.id, question: q.question, answer: skipped ? "" : (ta ? ta.value.trim() : "") };
      });
      const cleanup = (val) => {
        if (settled) return;
        settled = true;
        if (val === null) {
          // Preserve typed draft answers so closing & reopening doesn't lose text
          state.wsComprehensionAnswers = readDraft(false);
          persistState();
        }
        window.removeEventListener("keydown", onKeyDown);
        bd.remove();
        resolve(val);
      };
      const collect = (skipped) => cleanup(readDraft(skipped));
      function onKeyDown(e) {
        if (e.key === "Escape") {
          e.stopPropagation();
          cleanup(null);
        }
      }
      window.addEventListener("keydown", onKeyDown);
      bd.querySelectorAll(".cq-question-label").forEach((lbl) => {
        lbl.addEventListener("copy", (e) => e.preventDefault());
        lbl.addEventListener("cut", (e) => e.preventDefault());
        lbl.addEventListener("contextmenu", (e) => e.preventDefault());
        lbl.addEventListener("selectstart", (e) => e.preventDefault());
      });
      bd.addEventListener("click", (e) => { if (e.target === bd) cleanup(null); });
      bd.querySelector("#cq-submit").addEventListener("click", () => collect(false));
      const skipBtn = bd.querySelector("#cq-skip");
      if (skipBtn) skipBtn.addEventListener("click", () => collect(true));
      const backBtn = bd.querySelector("#cq-back");
      if (backBtn) backBtn.addEventListener("click", () => cleanup(null));
      bd.querySelector("#cq-close").addEventListener("click", () => cleanup(null));
    });
  }

  async function submitInterviewWithModal() {
    if (evalInFlight) return;
    const authSub = window.__APP_AUTH__;
    const activeAtt = (authSub && authSub.getActiveAttempt && authSub.getActiveAttempt()) || null;
    const attemptId = (activeAtt && activeAtt.attempt && activeAtt.attempt.id) || state.wsAttemptId || null;
    let questions = (state.wsTaskMeta && Array.isArray(state.wsTaskMeta.comprehensionQuestions) && state.wsTaskMeta.comprehensionQuestions)
      || (activeAtt && activeAtt.taskPayload && Array.isArray(activeAtt.taskPayload.comprehensionQuestions) && activeAtt.taskPayload.comprehensionQuestions)
      || [];

    let compAnswers = state.wsComprehensionAnswers || [];
    if (questions.length) {
      const answered = await openComprehensionModal(questions, {
        isInterview: true,
        initialAnswers: state.wsComprehensionAnswers
      });
      if (answered === null) return; // User closed modal -> freely back in IDE & chat
      compAnswers = answered;
      state.wsComprehensionAnswers = compAnswers;
      state.interviewAnswers = compAnswers.map((a) => a.answer);
      persistState();
    }

    const loader = document.getElementById("calc-loader");
    evalInFlight = true;
    if (loader) loader.classList.add("open");
    try {
      if (authSub && authSub.isHttp && attemptId && authSub.submitAttempt) {
        const res = await authSub.submitAttempt(attemptId, {
          code: state.wsCode || undefined,
          log: Array.isArray(state.wsLog) ? state.wsLog : undefined,
          comprehensionAnswers: compAnswers,
          verifiedBeforeInsert: Boolean(state.wsVerifiedBeforeInsert),
          manualReviewed: Boolean(state.wsManualReviewed),
          diffsReviewed: Math.max(state.wsDiffsReviewedCount || 0, state.wsManualReviewed ? 1 : 0),
          editedCodeManually: Boolean(state.wsEditedManually)
        });
        if (!res.ok) {
          showToast(res.error || "Не удалось отправить решение команде.");
          return;
        }
        if (authSub.setLastSubmissionInfo) {
          authSub.setLastSubmissionInfo({
            taskId: res.taskId || state.wsTaskId,
            taskTitle: res.taskTitle || (state.wsTaskMeta && state.wsTaskMeta.title) || "Задача собеседования",
            teamName: res.teamName || (authSub.getActiveInvitation && authSub.getActiveInvitation()?.teamName) || "Команда",
            submittedAt: res.submittedAt,
            invitationStatus: res.invitationStatus || "submitted"
          });
        }
        if (authSub.setActiveAttempt) authSub.setActiveAttempt(null);
        state.wsAttemptId = null;
        persistState();
      }
      if (appApi && appApi.navigateTo) {
        appApi.navigateTo("114:12178");
      }
    } finally {
      evalInFlight = false;
      if (loader) loader.classList.remove("open");
    }
  }

  let evalInFlight = false;

  // Smooth calculation loader + Post-submission comprehension Q&A + REAL backend Qwen 4 Hybrid Grader!
  async function runWithAnalysisLoader(targetScreenId) {
    if (evalInFlight) return;
    const loader = document.getElementById("calc-loader");
    if (!appApi) return;

    const isEvalTarget = targetScreenId === "1:2542" || targetScreenId === "99:15900";
    let compAnswers = state.wsComprehensionAnswers || [];
    if (isEvalTarget && state.wsTaskMeta && Array.isArray(state.wsTaskMeta.comprehensionQuestions) && state.wsTaskMeta.comprehensionQuestions.length) {
      const answered = await openComprehensionModal(state.wsTaskMeta.comprehensionQuestions, {
        isInterview: false,
        initialAnswers: state.wsComprehensionAnswers
      });
      if (answered === null) return; // User cancelled modal
      compAnswers = answered;
      state.wsComprehensionAnswers = compAnswers;
      persistState();
    }

    evalInFlight = true;
    if (loader) loader.classList.add("open");
    try {
      if (isEvalTarget && AI && AI.evaluateAttemptBackend) {
        const activeRubric = getTaskRubricConfig(state.wsTaskId);
        const res = await AI.evaluateAttemptBackend({
          taskId: state.wsTaskId || "orders_dedupe",
          taskProfile: (state.wsTaskMeta && state.wsTaskMeta.taskProfile) || "debug_existing",
          attemptId: state.wsAttemptId || undefined,
          code: state.wsCode,
          messages: state.wsMessages,
          log: state.wsLog,
          runs: state.wsRuns,
          tokens: state.wsTokens,
          hintIdx: state.wsHintIdx,
          sessionMode: state.wsSessionMode === "interview" ? "interview" : "training",
          hintsTaken: state.wsSessionMode === "interview" ? [] : (Array.isArray(state.wsHintsTaken) ? state.wsHintsTaken : []),
          agentMode: state.wsAgentMode,
          verifiedBeforeInsert: state.wsVerifiedBeforeInsert,
          manualReviewed: state.wsManualReviewed,
          diffsReviewed: Math.max(state.wsDiffsReviewedCount || 0, state.wsManualReviewed ? 1 : 0),
          editedCodeManually: state.wsEditedManually,
          manualEdits: state.wsEditedManually ? 1 : 0,
          comprehensionAnswers: compAnswers,
          customMetrics: activeRubric.isCustom ? activeRubric.metrics : (state.useCustomRubric ? state.rubricMetrics : undefined),
          codeWeight: activeRubric.codeWeight,
          codePenaltyMax: activeRubric.codePenaltyMax
        });
        state.wsLastEvaluation = res;
        const authDone = window.__APP_AUTH__;
        if (authDone) {
          const attId = (res && res.attemptId) || state.wsAttemptId;
          if (attId && authDone.setViewingAttemptId) authDone.setViewingAttemptId(attId);
          if (authDone.setActiveAttempt) authDone.setActiveAttempt(null);
        }
        state.wsAttemptId = null;
        if (!state.taskStatuses) state.taskStatuses = {};
        state.taskStatuses[state.wsTaskId || "orders_dedupe"] = {
          status: "solved",
          score: typeof res.score === "number" ? res.score : null
        };
        persistState();
      } else {
        await new Promise((r) => setTimeout(r, 600));
      }
    } catch (err) {
      console.warn("[evaluateAttemptBackend] failed:", err);
    } finally {
      evalInFlight = false;
      if (loader) loader.classList.remove("open");
      appApi.navigateTo(targetScreenId, { transition: "dissolve" });
    }
  }

  // === 8. "What This Problem Tests" + Cosine Similarity Task Filter + Universal Back ===
  const DOMAIN_SYNONYMS = {
    дедуплик: ["дубликат", "повтор", "уникальн", "dedup", "окн", "минут"],
    дубликат: ["дедуплик", "повтор", "уникальн", "dedup"],
    времен: ["минут", "секунд", "таймзон", "window", "дат", "utc", "часов"],
    окн: ["минут", "времен", "секунд", "window"],
    гонк: ["race", "параллел", "асинхрон", "конкурент", "синхрон", "состоян"],
    race: ["гонк", "параллел", "асинхрон", "конкурент"],
    асинхрон: ["гонк", "race", "параллел", "клик", "запрос"],
    утечк: ["leakage", "leak", "будущ", "фолд", "cv", "валидац", "ml"],
    leakage: ["утечк", "будущ", "фолд", "ml"],
    ml: ["модел", "признак", "датасет", "pandas", "отток", "утечк", "метрик"],
    sql: ["запрос", "индекс", "explain", "когорт", "оконн", "баз", "join", "postgresql", "postgres", "sqli", "инъекц"],
    django: ["500", "инцидент", "postgresql", "миграц", "логи", "lock_timeout", "status_reason", "views"],
    миграц: ["django", "postgresql", "alter", "lock_timeout", "500", "схем"],
    индекс: ["sql", "explain", "медлен", "оптимиз", "concurrently"],
    csv: ["excel", "utf", "bom", "кодировк", "выгруз", "экранир", "аналитик"],
    кодировк: ["utf", "bom", "csv", "excel"],
    лог: ["парсер", "regex", "регуляр", "строк", "поток"],
    тест: ["кейс", "гранич", "edge", "qa", "валидац", "unit", "отлад"],
    отлад: ["баг", "трейсбек", "стектрейс", "падающ", "тест"],
    форм: ["регистрац", "email", "парол", "валидац", "xss"],
    корзин: ["состоян", "гонк", "промокод", "остатк", "фронтенд"]
  };

  function stemToken(w) {
    let s = w.toLowerCase().replace(/е/g, "е");
    if (s.length > 5 && /[а-я]/.test(s)) {
      s = s.replace(/(иями|ями|ами|ость|ение|ание|ция|ный|ная|ное|ные|ого|ему|ими|ыми|ить|ать|ять|ешь|ете|ут|ют|ой|ий|ый|ая|ое|ые|ов|ев|ей|ам|ям|ах|ях|ом|ем|у|ю|е|и|а|о|ы)$/, "");
    } else if (s.length > 5 && /^[a-z]+$/.test(s)) {
      s = s.replace(/(ing|tion|ment|ness|able|ies|es|ed|s)$/, "");
    }
    return s;
  }

  function buildTermFreqVector(text, weight = 1) {
    const vec = Object.create(null);
    const cleaned = String(text || "").toLowerCase().replace(/е/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
    if (!cleaned) return vec;
    const words = cleaned.split(/\s+/).filter((w) => w.length >= 2);
    const add = (k, v) => {
      if (!k) return;
      vec[k] = (vec[k] || 0) + v;
    };
    words.forEach((w) => {
      const st = stemToken(w);
      add("w:" + st, weight);
      if (w !== st) add("w:" + w, weight * 0.5);
      // Domain synonyms expansion
      Object.keys(DOMAIN_SYNONYMS).forEach((k) => {
        if (st.startsWith(k) || w.startsWith(k)) {
          DOMAIN_SYNONYMS[k].forEach((syn) => add("w:" + syn, weight * 0.55));
        }
      });
      // Character 3-grams for partial word / typo tolerance
      if (st.length >= 3) {
        for (let i = 0; i <= st.length - 3; i++) {
          add("g:" + st.slice(i, i + 3), weight * 0.18);
        }
      }
    });
    return vec;
  }

  function mergeVectors(dst, src, mult = 1) {
    for (const k in src) {
      dst[k] = (dst[k] || 0) + src[k] * mult;
    }
    return dst;
  }

  function cosineSim(v1, v2) {
    let dot = 0, n1 = 0, n2 = 0;
    for (const k in v1) {
      const a = v1[k];
      n1 += a * a;
      if (v2[k]) dot += a * v2[k];
    }
    for (const k in v2) {
      const b = v2[k];
      n2 += b * b;
    }
    if (!n1 || !n2) return 0;
    return dot / (Math.sqrt(n1) * Math.sqrt(n2));
  }

  function computeTaskSimilarity(query, task) {
    if (!query || !query.trim() || !task) return { score: 0, bestBullet: "" };
    const qVec = buildTermFreqVector(query, 1.0);
    const dVec = Object.create(null);
    mergeVectors(dVec, buildTermFreqVector(task.title, 2.0));
    mergeVectors(dVec, buildTermFreqVector((task.skills || []).join(" "), 1.7));
    mergeVectors(dVec, buildTermFreqVector((task.testsWhat || []).join(" "), 1.5));
    mergeVectors(dVec, buildTermFreqVector(task.keywords || "", 1.1));
    mergeVectors(dVec, buildTermFreqVector(task.track || "", 0.8));

    let sim = cosineSim(qVec, dVec);
    // Exact substring boost for crisp UX
    const qLow = query.trim().toLowerCase();
    const hay = [task.title, ...(task.skills || []), ...(task.testsWhat || []), task.keywords || ""].join(" ").toLowerCase();
    if (hay.includes(qLow)) sim = Math.min(0.99, sim + 0.25);

    let bestBullet = "";
    let bestBulletSim = -1;
    (task.testsWhat || []).forEach((b) => {
      const bSim = cosineSim(qVec, buildTermFreqVector(b, 1.0));
      if (bSim > bestBulletSim) {
        bestBulletSim = bSim;
        bestBullet = b;
      }
    });
    return { score: Math.min(0.99, sim), bestBullet };
  }

  function enhanceTaskCatalogSmartFilter(root, screenId) {
    const isCatalog =
      screenId === "1:1671" ||
      screenId === "65:10256" ||
      screenId === "1:5172" ||
      screenId === "1:1246" ||
      screenId === "65:10096" ||
      screenId.startsWith("99:10") ||
      screenId.startsWith("99:11") ||
      screenId.startsWith("99:12") ||
      screenId.startsWith("99:13");
    if (!isCatalog || !CAT.tasksCatalog) return;

    const content = root.querySelector('[data-nm="Содержимое"]') || root;
    const runnableCount = Object.keys(RUNNABLE_TASKS_INFO).length;
    const solvedCount = Object.values(state.taskStatuses || {}).filter((s) => s && s.status === "solved").length;
    content.querySelectorAll(".ft").forEach((el) => {
      if (/^Решено\s+\d+\s+из\s+\d+$/i.test(el.textContent.trim())) {
        el.textContent = `Решено ${solvedCount} из ${runnableCount}`;
      }
    });
    const rows = Array.from(content.querySelectorAll('[data-nm^="Строка / "]'));
    if (!rows.length) return;

    const listBox = rows[0].parentElement;
    if (!listBox) return;

    root.dataset.smartCatalogBound = "1";
    content.classList.add("catalog-content");
    listBox.classList.add("catalog-list-box");

    // Keep ONLY real runnable tasks (remove non-runnable Figma templates)
    const RUNNABLE_CATALOG_MAP = {
      "Сервис заказов: дедупликация": { id: "orders_dedupe" },
      "Прод упал с 500: инцидент Django + PostgreSQL": { id: "django_prod_500" },
      "Гонки и утечки в Django-кошельке": { id: "wallet_concurrency" },
      "Утечка признаков в модели": { id: "ml_leakage_cv" },
      "Прогноз спроса в Магнит Косметик": { id: "demand_forecast" },
      "Очистка датасета заказов": { id: "data_cleaning" },
      "Запуск A/B/n-кампании: стратификация и сплит": { id: "ab_campaign_design" },
      "Аудит мульти-кампанийного A/B-сплиттера": { id: "ab_splitter_debug" }
    };

    const keptRows = [];
    const presentIds = new Set();
    rows.forEach((row) => {
      const txt = row.textContent || "";
      const matchedEntry = Object.entries(RUNNABLE_CATALOG_MAP).find(([title]) => txt.includes(title));
      if (!matchedEntry) {
        row.remove();
        return;
      }
      const [, meta] = matchedEntry;
      presentIds.add(meta.id);
      const taskInfo = RUNNABLE_TASKS_INFO[meta.id];
      if (taskInfo) {
        Array.from(row.querySelectorAll(".ft")).forEach((t) => {
          const s = t.textContent.trim();
          if (s === "Средняя" || s === "Лёгкая" || s === "Сложная") {
            t.textContent = taskInfo.difficulty;
          }
        });
      }
      keptRows.push(row);
      row.classList.add("catalog-task-row");
      const oldPill = row.querySelector(".runnable-task-pill");
      if (oldPill) oldPill.remove();
      const onPick = () => selectTaskId(meta.id);
      row.addEventListener("pointerdown", onPick, true);
      row.addEventListener("click", onPick, true);
    });

    // Clone missing runnable tasks (e.g. django_prod_500 on 1:1246/1:1671, or ml/data/django on 1:5172) from the orders_dedupe row
    const tplRow = keptRows.find((r) => (r.textContent || "").includes("Сервис заказов: дедупликация")) || keptRows[0];
    if (tplRow) {
      const targetDetailScreen =
        screenId === "1:5172"
          ? "1:5360"
          : (screenId === "1:1246" || screenId === "65:10096" ? "1:1371" : "1:1872");
      Object.keys(RUNNABLE_TASKS_INFO).forEach((tid) => {
        if (presentIds.has(tid)) return;
        const info = RUNNABLE_TASKS_INFO[tid];
        if (!info) return;
        const clone = tplRow.cloneNode(true);
        clone.setAttribute("data-nm", `Строка / ${info.title}`);
        clone.classList.add("catalog-task-row", "is-clickable");
        Array.from(clone.querySelectorAll(".ft")).forEach((t) => {
          const s = t.textContent.trim();
          if (s.includes("Сервис заказов: дедупликация")) t.textContent = info.title;
          else if (s.includes("Бэкенд ·")) t.textContent = `${info.track} · 7 файлов · ${info.testLabel}`;
          else if (s === "Средняя" || s === "Лёгкая" || s === "Сложная") t.textContent = info.difficulty;
        });
        const onPickClone = (e) => {
          e.stopPropagation();
          selectTaskId(info.id);
          if (appApi && appApi.navigateTo) appApi.navigateTo(targetDetailScreen);
        };
        clone.addEventListener("pointerdown", () => selectTaskId(info.id), true);
        clone.addEventListener("click", onPickClone, true);
        listBox.appendChild(clone);
        keptRows.push(clone);
        presentIds.add(tid);
      });
    }

    // Apply per-task real statuses on practice catalog screens (2.1)
    const isPracticeCatalog =
      screenId === "1:1671" ||
      screenId === "65:10256" ||
      screenId.startsWith("99:10") ||
      screenId.startsWith("99:11") ||
      screenId.startsWith("99:12");
    if (isPracticeCatalog) {
      keptRows.forEach((row) => {
        const titleTxt = row.textContent || "";
        const entry = Object.entries(RUNNABLE_CATALOG_MAP).find(([title]) => titleTxt.includes(title));
        const tid = entry ? entry[1].id : null;
        Array.from(row.children).forEach((ch) => {
          const t = (ch.textContent || "").trim();
          const left = parseFloat(ch.style.left) || 0;
          if (left >= 950 || t.startsWith("Решена") || t === "В процессе" || ch.classList.contains("cat-status-pill")) {
            ch.remove();
          }
        });
        const st = tid && state.taskStatuses ? state.taskStatuses[tid] : null;
        if (st) {
          const pill = document.createElement("span");
          pill.className = `cat-status-pill ${st.status}`;
          if (st.status === "solved") {
            pill.textContent = typeof st.score === "number" ? `Решена · ${st.score}` : "Решена";
          } else {
            pill.textContent = "В процессе";
          }
          row.appendChild(pill);
        }
      });
    }

    // Replace catalog direction tabs with a clean dropdown next to difficulty/search
    const tabsBar = root.querySelector('[data-nm="Вкладки"]');
    let activeTrack = "все";
    let activeDiff = "все";
    if (tabsBar && tabsBar.parentElement) {
      const tabsTop = parseFloat(tabsBar.style.top) || 0;
      const shiftY = (parseFloat(tabsBar.style.height) || 45) + 16;
      tabsBar.style.display = "none";
      Array.from(tabsBar.parentElement.children).forEach((ch) => {
        if (ch === tabsBar) return;
        const chTop = parseFloat(ch.style.top);
        if (!isNaN(chTop) && chTop > tabsTop) {
          ch.style.top = Math.max(0, chTop - shiftY) + "px";
        }
      });
    }

    // Keep listBox as clean vertical flow so silent semantic filtering & re-ordering never overlap
    listBox.style.height = "auto";
    listBox.style.display = "flex";
    listBox.style.flexDirection = "column";
    listBox.style.paddingBottom = "24px";
    const listHeader = Array.from(listBox.children).find((ch) => !ch.getAttribute("data-nm"));
    if (listHeader) {
      listHeader.classList.add("catalog-list-header");
      listHeader.style.position = "relative";
      listHeader.style.left = "auto";
      listHeader.style.top = "auto";
    }

    // Hide ambiguous "Успешных попыток" (%) column on catalog screens (keep 1:5172 intact)
    const isTaskBank = screenId === "1:5172";
    if (!isTaskBank) {
      const hasMyStatus = listHeader && Array.from(listHeader.children).some((ch) => (ch.textContent || "").includes("Мой статус"));
      if (listHeader) {
        Array.from(listHeader.children).forEach((ch) => {
          const txt = (ch.textContent || "").trim();
          if (txt.includes("Успешн")) {
            ch.style.display = "none";
          } else if (txt === "Задача") {
            ch.style.width = hasMyStatus ? "850px" : "1020px";
          } else if (txt === "Сложность") {
            ch.style.left = hasMyStatus ? "866px" : "1036px";
            ch.style.width = "116px";
            if (!hasMyStatus) ch.style.textAlign = "right";
          }
        });
      }
      keptRows.forEach((row) => {
        const chs = Array.from(row.children);
        chs.forEach((ch, idx) => {
          const txt = (ch.textContent || "").trim();
          if (/^\d+%$/.test(txt)) {
            ch.style.display = "none";
          } else if (idx === 0) {
            ch.style.width = hasMyStatus ? "850px" : "1020px";
          } else if (txt === "Средняя" || txt === "Лёгкая" || txt === "Сложная") {
            ch.style.left = hasMyStatus ? "866px" : "1036px";
            ch.style.width = "116px";
            if (!hasMyStatus) ch.style.textAlign = "right";
          }
        });
      });
    }

    const rowRecords = keptRows.map((row, origIdx) => {
      const nmTitle = (row.getAttribute("data-nm") || "").replace("Строка / ", "").trim();
      const task = CAT.tasksCatalog.find((t) => t.title === nmTitle) || null;
      row.style.position = "relative";
      row.style.left = "auto";
      row.style.top = "auto";
      return { row, task, origIdx };
    });

    const titleInp = root.querySelector('[data-nm="Поиск"] .fn-live-input');
    const searchBox = root.querySelector('[data-nm="Поиск"]');
    const filterBar = searchBox ? searchBox.parentElement : null;
    let countLabel = null;

    if (filterBar && !filterBar.querySelector(".cat-track-select")) {
      filterBar.classList.add("cat-filter-bar");
      let diffBox = null;
      Array.from(filterBar.children).forEach((ch) => {
        const txt = (ch.textContent || "").trim();
        const h = parseFloat(ch.style.height) || 0;
        if (h > 0 && h <= 2) {
          ch.style.display = "none";
          return;
        }
        ch.style.position = "relative";
        ch.style.left = "auto";
        ch.style.top = "auto";
        ch.style.flexShrink = "0";
        if (txt.includes("сложность") || txt.includes("Сложность")) {
          diffBox = ch;
        } else if (/^\d+\s+задач/i.test(txt)) {
          countLabel = ch;
          ch.classList.add("cat-count-label");
          ch.style.width = "auto";
          ch.style.height = "auto";
        }
      });

      const trackCounts = new Map();
      const diffCounts = new Map();
      rowRecords.forEach((rec) => {
        const tr = (rec.task && rec.task.track) || "";
        if (tr) trackCounts.set(tr, (trackCounts.get(tr) || 0) + 1);
        const df = ((rec.task && rec.task.difficulty) || "");
        if (df) diffCounts.set(df, (diffCounts.get(df) || 0) + 1);
      });

      const chevSvg =
        '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';

      const closeAllMenus = (exceptWrap) => {
        filterBar.querySelectorAll(".cat-track-wrap.open").forEach((w) => {
          if (w === exceptWrap) return;
          w.classList.remove("open");
          const b = w.querySelector(".cat-track-select");
          if (b) b.setAttribute("aria-expanded", "false");
        });
      };

      const makeFilterDropdown = ({ ariaLabel, minWidth, options, getVal, onSelect, formatBtn }) => {
        const wrap = document.createElement("div");
        wrap.className = "cat-track-wrap";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cat-track-select";
        if (minWidth) btn.style.minWidth = minWidth;
        btn.setAttribute("aria-haspopup", "listbox");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-label", ariaLabel);
        const curOpt = options.find((o) => o.val === getVal()) || options[0];
        btn.innerHTML = `<span data-ct-label>${escapeHtml(formatBtn(curOpt))}</span>${chevSvg}`;

        const menu = document.createElement("div");
        menu.className = "cat-track-menu";
        menu.setAttribute("role", "listbox");

        const renderMenu = () => {
          const cur = getVal();
          menu.innerHTML = options
            .map(
              (o) =>
                `<button type="button" class="cat-track-opt ${cur === o.val ? "active" : ""}" role="option" aria-selected="${cur === o.val ? "true" : "false"}" data-ct-val="${escapeHtml(o.val)}"><span>${escapeHtml(o.label)}</span>${typeof o.count === "number" ? `<span style="opacity:0.65;font-size:12.5px;">${o.count}</span>` : ""}</button>`
            )
            .join("");
          menu.querySelectorAll("[data-ct-val]").forEach((optBtn) => {
            optBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              const val = optBtn.getAttribute("data-ct-val") || "все";
              const found = options.find((o) => o.val === val) || options[0];
              onSelect(found.val);
              const lbl = btn.querySelector("[data-ct-label]");
              if (lbl) lbl.textContent = formatBtn(found);
              closeAllMenus(null);
              renderMenu();
              applyFilters();
            });
          });
        };

        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const willOpen = !wrap.classList.contains("open");
          closeAllMenus(willOpen ? wrap : null);
          wrap.classList.toggle("open", willOpen);
          btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
          if (willOpen && appApi && appApi.closeOverlay) {
            appApi.closeOverlay();
          }
        });

        wrap.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            closeAllMenus(null);
            btn.focus();
          }
        });

        renderMenu();
        wrap.appendChild(btn);
        wrap.appendChild(menu);
        return wrap;
      };

      const onDocClick = (e) => {
        if (!document.contains(filterBar)) {
          document.removeEventListener("click", onDocClick, true);
          return;
        }
        if (!e.target || !e.target.closest || !e.target.closest(".cat-track-wrap")) {
          closeAllMenus(null);
        }
      };
      document.addEventListener("click", onDocClick, true);

      let diffWrap = null;
      if (diffBox) {
        const diffOptions = [
          { val: "все", label: "Любая сложность" },
          ...["Лёгкая", "Средняя", "Сложная"]
            .filter((d) => diffCounts.has(d))
            .map((d) => ({ val: d.toLowerCase(), label: d, count: diffCounts.get(d) }))
        ];
        diffWrap = makeFilterDropdown({
          ariaLabel: "Сложность",
          minWidth: "184px",
          options: diffOptions,
          getVal: () => activeDiff,
          onSelect: (v) => {
            activeDiff = v;
          },
          formatBtn: (o) => o.label
        });
        diffBox.replaceWith(diffWrap);
      }

      const trackOptions = [
        { val: "все", label: "Все направления", count: rowRecords.length },
        ...Array.from(trackCounts.entries()).map(([tr, cnt]) => ({
          val: tr.toLowerCase(),
          label: tr,
          count: cnt
        }))
      ];
      const trackWrap = makeFilterDropdown({
        ariaLabel: "Направление",
        minWidth: "216px",
        options: trackOptions,
        getVal: () => activeTrack,
        onSelect: (v) => {
          activeTrack = v;
        },
        formatBtn: (o) => `${o.label} (${o.count})`
      });

      const anchor = diffWrap || searchBox;
      if (anchor && anchor.parentElement === filterBar) {
        anchor.insertAdjacentElement("afterend", trackWrap);
      } else {
        filterBar.appendChild(trackWrap);
      }

      if (!countLabel) {
        countLabel = document.createElement("span");
        countLabel.className = "cat-count-label";
        filterBar.appendChild(countLabel);
      } else {
        filterBar.appendChild(countLabel);
      }
    }

    function formatTaskCount(n) {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return `${n} задача`;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} задачи`;
      return `${n} задач`;
    }

    const emptyBox = document.createElement("div");
    emptyBox.style.cssText = "display:none;padding:28px;text-align:center;border-radius:12px;border:1px dashed var(--t-border-default);color:var(--t-text-muted);font-size:14px;margin-top:8px;";
    emptyBox.textContent = "Нет задач, подходящих под выбранные фильтры";
    listBox.appendChild(emptyBox);

    function applyFilters() {
      const q = titleInp ? titleInp.value.trim() : "";
      const qLow = q.toLowerCase();

      const scored = rowRecords.map((rec) => {
        const trackOk = activeTrack === "все" || !rec.task || rec.task.track.toLowerCase().includes(activeTrack);
        const recDiff = ((rec.task && rec.task.difficulty) || "").toLowerCase();
        const diffOk = activeDiff === "все" || !rec.task || recDiff === activeDiff;
        if (!trackOk || !diffOk) return { ...rec, visible: false, sim: 0 };
        if (!q) return { ...rec, visible: true, sim: 0 };
        const textMatch = rec.row.textContent.toLowerCase().includes(qLow);
        const sim = rec.task ? computeTaskSimilarity(q, rec.task).score : 0;
        return { ...rec, visible: textMatch || sim >= 0.08, sim };
      });

      const visRows = scored.filter((r) => r.visible);
      if (q) {
        visRows.sort((a, b) => (b.sim - a.sim) || (a.origIdx - b.origIdx));
      } else {
        visRows.sort((a, b) => a.origIdx - b.origIdx);
      }

      const visSet = new Set(visRows.map((r) => r.row));
      rowRecords.forEach((rec) => {
        if (!visSet.has(rec.row)) {
          rec.row.style.display = "none";
        }
      });

      visRows.forEach((rec) => {
        rec.row.style.display = "";
        listBox.appendChild(rec.row);
      });

      listBox.appendChild(emptyBox);
      emptyBox.style.display = visRows.length === 0 ? "block" : "none";
      if (countLabel) countLabel.textContent = formatTaskCount(visRows.length);
    }

    if (titleInp) titleInp.addEventListener("input", applyFilters);
    if (countLabel) countLabel.textContent = formatTaskCount(rowRecords.length);
  }

  function enhanceInviteTaskSmartFilter(root) {
    if (!CAT.tasksCatalog) return;
    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!cols || cols.children.length < 2) return;
    const leftCol = cols.children[0];
    const rightCol = cols.children[1];

    const previewTitleEl = Array.from(rightCol.querySelectorAll(".ft")).find((t) =>
      t.textContent.includes("Приглашение решить задачу:")
    );
    const previewMetaEl = Array.from(rightCol.querySelectorAll(".ft")).find((t) =>
      t.textContent.includes("Бэкенд · средняя")
    );

    const previewTestsCard = document.createElement("div");
    previewTestsCard.className = "task-tests-card";
    previewTestsCard.style.cssText = "position:relative;margin-top:322px;width:100%;";
    rightCol.style.height = "auto";
    rightCol.appendChild(previewTestsCard);

    function syncInvitePreview(taskId) {
      const info = RUNNABLE_TASKS_INFO[taskId] || RUNNABLE_TASKS_INFO.orders_dedupe;
      const activeTask = CAT.tasksCatalog.find((t) => t.title === info.title) || CAT.tasksCatalog[9];
      if (previewTitleEl) previewTitleEl.textContent = `Приглашение решить задачу: ${info.title}`;
      if (previewMetaEl) previewMetaEl.textContent = info.metaLine;
      if (activeTask) {
        previewTestsCard.innerHTML = `
          <div class="task-tests-title">
            <span>Что проверяет выбранная задача</span>
            <span class="rt-badge info">${escapeHtml(activeTask.track)}</span>
          </div>
          <ul class="task-tests-list">${activeTask.testsWhat.map((b) => `<li>${fmtBoldText(b)}</li>`).join("")}</ul>
        `;
      }
    }

    // Keep only runnable tasks in leftCol; clone from orders_dedupe card if needed
    const RUNNABLE_TITLES = new Set([
      "Сервис заказов: дедупликация",
      "Прод упал с 500: инцидент Django + PostgreSQL",
      "Утечка признаков в модели",
      "Очистка датасета заказов"
    ]);
    const taskCards = Array.from(leftCol.children).filter((ch) => {
      const txt = ch.textContent || "";
      const isCatalogCard = CAT.tasksCatalog.some((t) => txt.includes(t.title));
      if (isCatalogCard && !Array.from(RUNNABLE_TITLES).some((rt) => txt.includes(rt))) {
        ch.remove();
        return false;
      }
      return isCatalogCard;
    });

    if (taskCards.length >= 1) {
      const tpl = taskCards[0];
      Object.keys(RUNNABLE_TASKS_INFO).forEach((tid) => {
        const info = RUNNABLE_TASKS_INFO[tid];
        if (!info || taskCards.some((tc) => (tc.textContent || "").includes(info.title))) return;
        const clone = tpl.cloneNode(true);
        clone.setAttribute("data-nm", `Задача / ${info.title}`);
        Array.from(clone.querySelectorAll(".ft")).forEach((t) => {
          const s = t.textContent.trim();
          if (s.includes("Сервис заказов: дедупликация")) t.textContent = info.title;
          else if (s.includes("Бэкенд ·")) t.textContent = `${info.track} · ${info.difficulty.toLowerCase()} · ${info.testLabel}`;
        });
        tpl.insertAdjacentElement("afterend", clone);
        taskCards.push(clone);
      });
    }

    const cardTaskIds = taskCards.map((tc) => {
      const txt = tc.textContent || "";
      const found = Object.values(RUNNABLE_TASKS_INFO).find((info) => txt.includes(info.title));
      return found ? found.id : "orders_dedupe";
    });

    function highlightActiveInviteCard(activeId) {
      taskCards.forEach((tc, i) => {
        const isAct = cardTaskIds[i] === activeId;
        tc.style.borderColor = isAct ? "var(--t-action-primary)" : "var(--t-border-default)";
        tc.style.borderWidth = isAct ? "2px" : "1px";
      });
    }

    taskCards.forEach((tc, i) => {
      tc.classList.add("is-clickable");
      tc.addEventListener("click", (e) => {
        e.stopPropagation();
        const tid = cardTaskIds[i];
        selectTaskId(tid);
        highlightActiveInviteCard(tid);
        syncInvitePreview(tid);
      });
    });

    syncInvitePreview(state.wsTaskId || "orders_dedupe");
    highlightActiveInviteCard(state.wsTaskId || "orders_dedupe");

    if (taskCards.length >= 2) {
      const box = document.createElement("div");
      box.className = "smart-filter-box";
      box.style.cssText = "position:relative;margin-bottom:10px;padding:10px 12px;";
      box.innerHTML = `
        <div class="smart-filter-head">
          <span class="smart-filter-title" style="font-size:12.5px;">Найти задачу по теме или навыку</span>
        </div>
        <input id="inv-smart-inp" class="smart-filter-inp" style="height:32px;font-size:12.5px;" type="text" placeholder="Что хотите проверить: дедупликация, утечка, очистка, ML…" />
      `;
      leftCol.style.display = "flex";
      leftCol.style.flexDirection = "column";
      leftCol.style.gap = "8px";
      leftCol.style.height = "auto";
      Array.from(leftCol.children).forEach((ch) => {
        ch.style.position = "relative";
        ch.style.left = "auto";
        ch.style.top = "auto";
      });
      leftCol.insertBefore(box, taskCards[0]);

      const inp = box.querySelector("#inv-smart-inp");
      inp.addEventListener("input", () => {
        const q = inp.value.trim();
        taskCards.forEach((tc) => {
          const task = CAT.tasksCatalog.find((t) => tc.textContent.includes(t.title));
          if (!q || !task) {
            tc.style.opacity = "1";
            return;
          }
          const { score } = computeTaskSimilarity(q, task);
          tc.style.opacity = score >= 0.08 ? "1" : "0.35";
        });
      });
    }
  }

  function injectWhatProblemTestsOnCondition(root, screenId) {
    if ((screenId !== "1:1872" && screenId !== "1:1371") || !CAT.tasksCatalog) return;
    const isGuest = screenId === "1:1371";
    const content = root.querySelector('[data-nm="Содержимое"]');
    const cols = root.querySelector('[data-nm="Колонки"]');
    if (!cols) return;

    if (isGuest && cols.parentElement) {
      Array.from(cols.parentElement.children).forEach((ch) => {
        if (ch !== cols && (ch.textContent || "").includes("Все задачи")) {
          ch.style.display = "none";
        }
      });
    }

    if (content) content.classList.add("task-detail-content", "td-content", ...(isGuest ? ["is-guest"] : []));
    cols.classList.add("task-detail-cols", "td-grid");

    const info = getActiveTaskInfo();
    const task = CAT.tasksCatalog.find((t) => t.title === info.title);

    root.querySelectorAll(".app-topbar .ft, .centered-topbar .ft").forEach((t) => {
      if (t.textContent.trim() === "Сервис заказов: дедупликация") {
        t.textContent = info.title;
      }
    });

    const skillsHtml = task
      ? task.skills.map((s) => `<span class="task-skill-chip">${escapeHtml(s)}</span>`).join("")
      : "";
    const checksHtml = task
      ? `
        <section class="task-tests-card" style="position:relative;margin-top:0;width:100%;box-sizing:border-box;border-radius:12px;">
          <div class="task-tests-title">
            <span>Что проверяет эта задача</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">${skillsHtml}</div>
          </div>
          <ul class="task-tests-list">${task.testsWhat.map((b) => `<li>${fmtBoldText(b)}</li>`).join("")}</ul>
        </section>`
      : "";

    const sideCardHtml = isGuest
      ? `
        <div class="td-action-card">
          <h2 class="td-action-title">Решить задачу</h2>
          <p class="td-action-sub">Решить задачу можно после регистрации.</p>
          <div class="td-action-btns">
            <button type="button" class="r43-btn-primary" data-td-nav="1:1480">Зарегистрироваться</button>
          </div>
          <p class="td-guest-login">Уже есть аккаунт? <button type="button" data-td-nav="1:1424">Войти</button></p>
          <div class="td-facts">
            <div class="td-fact"><span class="td-fact-k">Таймер</span><span class="td-fact-v">Нет</span></div>
            <div class="td-fact"><span class="td-fact-k">Подсказки</span><span class="td-fact-v">Адаптивные (L1–L3)</span></div>
            <div class="td-fact"><span class="td-fact-k">Сложность</span><span class="td-fact-v">${escapeHtml((task && task.difficulty) || info.difficulty || "Средняя")}</span></div>
          </div>
        </div>`
      : `
        <div class="td-action-card">
          <h2 class="td-action-title">Решить задачу</h2>
          <p class="td-action-sub">Без таймера. Можно решать самостоятельно или с пошаговым наставником.</p>
          <div class="td-action-btns">
            <button type="button" class="r43-btn-primary" data-td-nav="1:3955">Начать задачу</button>
            <button type="button" class="r43-btn-secondary" data-td-nav="113:11214">Начать с наставником</button>
          </div>
          <p class="td-hint-note">С наставником: подсказки по шагам - запрос, проверка ответа ИИ и тесты в чате.</p>
          <div class="td-facts">
            <div class="td-fact"><span class="td-fact-k">Таймер</span><span class="td-fact-v">Нет</span></div>
            <div class="td-fact"><span class="td-fact-k">Подсказки</span><span class="td-fact-v">Адаптивные (L1–L3)</span></div>
            <div class="td-fact"><span class="td-fact-k">Сложность</span><span class="td-fact-v">${escapeHtml((task && task.difficulty) || info.difficulty || "Средняя")}</span></div>
          </div>
        </div>`;

    cols.innerHTML = `
      <div class="td-main">
        <header class="td-head">
          <h1 class="td-title">${escapeHtml(info.title)}</h1>
          <div class="td-meta">${escapeHtml(info.metaLine)}</div>
        </header>
        <div class="td-desc">
          <p class="td-lead">${escapeHtml(info.leadDesc)}</p>
          <p class="td-rule">${escapeHtml(info.ruleDesc)}</p>
        </div>
        <div class="td-specs">
          <div class="td-spec-row">
            <span class="td-spec-k">Файлы проекта</span>
            <span class="td-spec-v mono">${escapeHtml(info.filesSummary)}</span>
          </div>
          <div class="td-spec-row">
            <span class="td-spec-k">Тесты</span>
            <span class="td-spec-v">${escapeHtml(info.testsSummary)}</span>
          </div>
          <div class="td-spec-row">
            <span class="td-spec-k">Ограничения</span>
            <span class="td-spec-v">${escapeHtml(info.constraintsSummary)}</span>
          </div>
        </div>
        ${checksHtml}
      </div>
      <aside class="td-side" aria-label="Запуск задачи">
        ${sideCardHtml}
      </aside>
    `;

    cols.querySelectorAll("[data-td-nav]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = btn.getAttribute("data-td-nav");
        if (target === "1:3955" || target === "113:11214") {
          selectTaskId(info.id);
        }
        if (target && appApi) appApi.navigateTo(target, { transition: "instant", resetScroll: true });
      });
    });

    cols.style.height = "auto";
  }

  function bindReportRetryButton(root) {
    const retryBtn = root.querySelector('[data-nm="Кнопка / Решить заново"]');
    if (!retryBtn) return;
    const clone = retryBtn.cloneNode(true);
    retryBtn.replaceWith(clone);
    clone.classList.add("is-clickable");
    clone.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const dbData = getViewingDbAttempt();
      const tid = (dbData && dbData.attempt && dbData.attempt.taskId) || state.wsTaskId || "orders_dedupe";
      resetWorkspaceSession(tid);
      if (appApi && appApi.navigateTo) {
        appApi.navigateTo("1:3955");
      }
    });
  }

  function enhanceInterviewRulesScreen(root) {
    const info = getActiveTaskInfo();
    root.querySelectorAll(".ft").forEach((t) => {
      if (t.textContent.includes("Сервис заказов: дедупликация · режим собеседования")) {
        t.textContent = `${info.title} · режим собеседования`;
      }
    });
    const startBtn = root.querySelector('[data-nm="Кнопка / Начать и запустить таймер"]');
    if (startBtn) {
      const clone = startBtn.cloneNode(true);
      startBtn.replaceWith(clone);
      clone.classList.add("is-clickable");
      clone.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!state.wsModeSessions || typeof state.wsModeSessions !== "object") {
          state.wsModeSessions = { training: null, interview: null };
        }
        state.wsModeSessions.interview = null;
        if (state.wsSessionMode === "interview") {
          resetWorkspaceSession(state.wsTaskId || "orders_dedupe");
        }
        timerSeconds = 3 * 3600;
        persistState();
        if (appApi && appApi.navigateTo) {
          appApi.navigateTo("1:4039");
        }
      });
    }
  }

  const NO_BACK_SCREENS = new Set([
    "1:1246", "65:10096",
    "1:1424", "1:1480", "1:1534", "1:1581",
    "99:12631", "99:12795", "99:12959", "99:13123", "99:13287",
    "99:13451", "99:13611", "99:13771", "99:13931"
  ]);

  const DEFAULT_PARENT_SCREEN = {
    "1:1371": "1:1246",
    "1:1872": "1:1671",
    "1:3955": "1:1872",
    "65:10492": "1:1872",
    "113:11214": "1:1872",
    "113:11354": "113:11214",
    "113:11532": "113:11354",
    "1:3329": "113:11532",
    "1:2542": "1:1992",
    "99:15900": "1:1992",
    "99:14307": "1:2542",
    "99:16164": "99:15900",
    "114:12321": "1:1992",
    "1:2432": "1:2313",
    "1:1612": "1:2313",
    "1:3442": "1:1612",
    "1:4039": "1:3442",
    "1:3559": "1:4039",
    "114:12178": "1:2313",
    "1:4348": "1:4154",
    "1:4633": "1:4348",
    "1:4757": "1:4154",
    "65:10840": "1:4154",
    "25:3577": "1:4154",
    "25:3851": "1:4154",
    "65:8652": "1:4154",
    "1:5360": "1:5172",
    "25:6871": "1:5537",
    "25:6962": "1:5537"
  };

  function injectUniversalBackButton(root, screenId, screenMeta) {
    if (!screenMeta || screenMeta.modal || !appApi || NO_BACK_SCREENS.has(screenId)) return;
    const kids = Array.from(root.children);
    if (kids.length < 2) return;
    const k0w = parseFloat(kids[0].style.width) || 0;
    const k0h = parseFloat(kids[0].style.height) || 0;
    const k1h = parseFloat(kids[1].style.height) || 0;

    const hasHistory = appApi.canGoBack && appApi.canGoBack();
    const fallbackParent = DEFAULT_PARENT_SCREEN[screenId];
    if (!hasHistory && !fallbackParent) return;

    const triggerBack = (e) => {
      e.stopPropagation();
      if (appApi.goBack && appApi.goBack()) return;
      if (fallbackParent) {
        if (appApi.replaceScreen) appApi.replaceScreen(fallbackParent);
        else appApi.navigateTo(fallbackParent, { replaceHistory: true });
      }
    };

    // Archetype A: Dashboard (240px sidebar + mainArea, note applyResponsiveShell sets mainArea.style.width = "auto")
    if (k0w === 240 && kids[1].children.length >= 2) {
      const topBar = kids[1].children[0];
      if (!topBar || topBar.querySelector(".uni-back-btn")) return;

      const backSvg = '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8L10 12.5"/></svg>';
      // Shift existing left-side breadcrumbs so "Назад" never overlaps them
      Array.from(topBar.children).forEach((ch) => {
        const l = parseFloat(ch.style.left);
        if (!isNaN(l) && l < 500) {
          ch.style.left = (l + 84) + "px";
        }
      });

      const prevId = appApi.getPreviousScreenId ? appApi.getPreviousScreenId() : null;
      const prevName = prevId && appApi.getScreenName ? appApi.getScreenName(prevId) : "";
      const btn = document.createElement("button");
      btn.className = "uni-back-btn";
      btn.type = "button";
      btn.style.cssText = "left:16px;top:10px;";
      btn.title = prevName ? `Вернуться: ${prevName}` : "Назад на предыдущий экран";
      btn.innerHTML = `${backSvg}<span>Назад</span>`;
      btn.addEventListener("click", triggerBack);
      topBar.appendChild(btn);
      return;
    }

    // Archetype C: Guest / Auth screens (56px topBar)
    if (k0h === 56) {
      const topBar = kids[0];
      const innerNav = topBar.firstElementChild || topBar;
      if (!innerNav || innerNav.querySelector(".uni-back-btn")) return;
      const backSvg = '<svg class="ui-ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8L10 12.5"/></svg>';
      const btn = document.createElement("button");
      btn.className = "uni-back-btn";
      btn.type = "button";
      btn.style.cssText = "left:372px;top:14px;";
      btn.innerHTML = `${backSvg}<span>Назад</span>`;
      btn.addEventListener("click", triggerBack);
      innerNav.appendChild(btn);
      return;
    }

    // Archetype B: Workspace screens (48px topBar) — bind history-first back on top-left arrow
    if (k0h === 48 && k1h === 852) {
      const topBar = kids[0];
      const backBox = topBar ? topBar.children[0] : null;
      if (backBox) {
        const clone = backBox.cloneNode(true);
        backBox.replaceWith(clone);
        clone.classList.add("is-clickable");
        clone.title = "Назад на предыдущий экран";
        clone.addEventListener("click", triggerBack);
      }
    }
  }

  const RUBRIC_PROFILE_PRESETS = {
    core_6: {
      label: "Базовый (AI-навыки · 6 метрик)",
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Итерации и правки", weight: 20 },
        { name: "Понимание решения", weight: 15 },
        { name: "Эффективность", weight: 10 },
        { name: "Потребление токенов", weight: 10 }
      ]
    },
    backend_incident: {
      label: "Бэкенд и инциденты (7 метрик)",
      metrics: [
        { name: "Постановка запроса", weight: 15 },
        { name: "Диагностика инцидента", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Безопасность кода", weight: 15 },
        { name: "Обработка ошибок", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Эффективность", weight: 5 }
      ]
    },
    ml_data: {
      label: "Данные и ML (7 метрик)",
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 25 },
        { name: "Работа с данными", weight: 15 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ]
    },
    ab_analytics: {
      label: "A/B-эксперименты и статистика (7 метрик)",
      metrics: [
        { name: "Постановка запроса", weight: 20 },
        { name: "Проверка ответа ИИ", weight: 20 },
        { name: "Дизайн эксперимента и статистика", weight: 20 },
        { name: "Граничные случаи", weight: 10 },
        { name: "Понимание решения", weight: 15 },
        { name: "Итерации и правки", weight: 10 },
        { name: "Эффективность", weight: 5 }
      ]
    }
  };

  function mountTaskRubricCard(slotEl, taskId, opts = {}) {
    if (!slotEl) return;
    const tid = taskId || state.wsTaskId || "orders_dedupe";
    let expanded = Boolean(opts.expandedByDefault);
    const readOnly = Boolean(opts.readOnly);
    const showPresets = !readOnly && opts.showProfilePresets !== false;
    const teamProfiles = Array.isArray(opts.teamProfiles) ? opts.teamProfiles : [];
    const titleText = opts.title || "Метрики и веса оценки";
    const onChange = typeof opts.onChange === "function" ? opts.onChange : null;

    function saveTaskRubric(cfg, presetKey) {
      if (!state.taskRubrics || typeof state.taskRubrics !== "object") state.taskRubrics = {};
      state.taskRubrics[tid] = {
        metrics: cfg.metrics.map((m) => ({ name: m.name, weight: Math.max(0, parseInt(m.weight, 10) || 0) })),
        codeWeight: Math.max(0, Math.min(35, parseInt(cfg.codeWeight, 10) || 0)),
        codePenaltyMax: 0,
        passThreshold: typeof cfg.passThreshold === "number" ? cfg.passThreshold : (typeof state.rubricThreshold === "number" ? state.rubricThreshold : 75),
        profilePreset: presetKey || cfg.profilePreset || "custom"
      };
      state.rubricMetrics = state.taskRubrics[tid].metrics.map((m) => ({ ...m }));
      state.codeWeight = state.taskRubrics[tid].codeWeight;
      state.codePenaltyMax = 0;
      if (typeof cfg.passThreshold === "number") state.rubricThreshold = cfg.passThreshold;
      state.useCustomRubric = true;
      persistState();
      if (onChange) onChange(getTaskRubricConfig(tid));
    }

    function render() {
      const cfg = getTaskRubricConfig(tid);
      const sum = cfg.metrics.reduce((acc, m) => acc + (parseInt(m.weight, 10) || 0), 0);
      const cw = cfg.codeWeight;
      const presetVal = cfg.isCustom ? (cfg.profilePreset || "custom") : "recommended";
      const badgeText = cfg.isCustom ? "Настроено вручную" : "Рекомендовано для задачи";
      const badgeCls = cfg.isCustom ? "tr-badge is-custom" : "tr-badge";

      const pillsHtml = cfg.metrics
        .map(
          (m) => `
            <span class="tr-pill">
              <span>${escapeHtml(m.name)}</span>
              <strong>${m.weight}%</strong>
              <button type="button" class="tr-pill-q" data-tr-q="${escapeHtml(m.name)}" title="Описание метрики">?</button>
            </span>`
        )
        .join("");

      const editRowsHtml = cfg.metrics
        .map((m, idx) => {
          const info = CAT.metrics[m.name] || { short: "Метрика оценки" };
          return `
            <div class="tr-edit-row">
              <div class="tr-edit-info">
                <div class="tr-edit-name">
                  <span>${escapeHtml(m.name)}</span>
                  <button type="button" class="tr-pill-q" data-tr-q="${escapeHtml(m.name)}" title="Описание метрики">?</button>
                </div>
                <div class="tr-edit-short">${escapeHtml(info.short)}</div>
              </div>
              <div class="tr-edit-ctrl">
                <button type="button" class="rb-step-btn" data-tr-dec="${idx}">−</button>
                <input class="rb-weight-inp" type="number" min="0" max="100" step="5" value="${m.weight}" data-tr-inp="${idx}" />
                <button type="button" class="rb-step-btn" data-tr-inc="${idx}">+</button>
                <span class="tr-pct">%</span>
                <button type="button" class="rb-del-btn" data-tr-del="${idx}" title="Убрать метрику">✕</button>
              </div>
            </div>`;
        })
        .join("");

      slotEl.innerHTML = `
        <div class="tr-card">
          <div class="tr-head">
            <div class="tr-head-left">
              <strong class="tr-title">${escapeHtml(titleText)}</strong>
              <span class="${badgeCls}">${badgeText}</span>
            </div>
            ${readOnly ? "" : `
              <button type="button" class="tr-toggle-btn" id="tr-toggle" aria-expanded="${expanded ? "true" : "false"}">
                <span>${expanded ? "Свернуть" : "Настроить метрики и веса"}</span>
                <span class="tr-chev ${expanded ? "is-open" : ""}">▾</span>
              </button>
            `}
          </div>
          ${showPresets ? `
            <div class="tr-preset-row">
              <label class="tr-code-label" for="tr-preset-sel">Профиль метрик:</label>
              <select id="tr-preset-sel" class="ns-select tr-preset-sel">
                <option value="recommended" ${presetVal === "recommended" ? "selected" : ""}>Рекомендованный для задачи</option>
                ${teamProfiles.filter((p) => !p.isSystem).length ? `
                  <optgroup label="Сохранённые профили команды">
                    ${teamProfiles.filter((p) => !p.isSystem).map((p) => `<option value="db:${escapeHtml(p.id)}" ${presetVal === `db:${p.id}` ? "selected" : ""}>${escapeHtml(p.name)} (команда)</option>`).join("")}
                  </optgroup>
                ` : ""}
                <optgroup label="Системные профили">
                  <option value="core_6" ${presetVal === "core_6" ? "selected" : ""}>${RUBRIC_PROFILE_PRESETS.core_6.label}</option>
                  <option value="backend_incident" ${presetVal === "backend_incident" ? "selected" : ""}>${RUBRIC_PROFILE_PRESETS.backend_incident.label}</option>
                  <option value="ml_data" ${presetVal === "ml_data" ? "selected" : ""}>${RUBRIC_PROFILE_PRESETS.ml_data.label}</option>
                  <option value="ab_analytics" ${presetVal === "ab_analytics" ? "selected" : ""}>${RUBRIC_PROFILE_PRESETS.ab_analytics.label}</option>
                  <option value="builder_53" ${presetVal === "builder_53" ? "selected" : ""}>Мой профиль из конструктора</option>
                </optgroup>
                ${presetVal === "custom" ? `<option value="custom" selected>Свой набор метрик (${cfg.metrics.length})</option>` : ""}
              </select>
            </div>
          ` : ""}
          <div class="tr-pills">${pillsHtml}</div>
          <div class="tr-code-summary">
            <span>Поведение кода и тесты: <strong>${cw}%</strong> (навыки: <strong>${100 - cw}%</strong>)</span>
          </div>
          ${expanded ? `
            <div class="tr-editor">
              <div class="tr-edit-list">${editRowsHtml}</div>
              <div class="tr-code-row">
                <label class="tr-code-item">
                  <span class="tr-code-label">Вес поведения кода и тестов</span>
                  <input class="rb-weight-inp" type="number" min="0" max="35" step="1" value="${cw}" id="tr-cw" style="width:62px;" />
                  <span class="tr-code-hint">% (навыки: ${100 - cw}%)</span>
                </label>
              </div>
              <div class="tr-footer">
                <div>
                  ${sum === 100
                    ? `<span class="rb-sum-ok">✓ Сумма весов 100%</span>`
                    : `<span class="rb-sum-warn">Сумма весов ${sum}% (желательно 100%)</span>`}
                </div>
                <div class="tr-footer-actions">
                  ${sum !== 100 ? `<button type="button" class="rb-btn-outline" id="tr-balance">Выровнять до 100%</button>` : ""}
                  <button type="button" class="rb-btn-outline" id="tr-add">+ Добавить метрику</button>
                  ${cfg.isCustom ? `<button type="button" class="rb-btn-outline" id="tr-reset">Сбросить к рекомендованным</button>` : ""}
                </div>
              </div>
            </div>
          ` : ""}
        </div>
      `;

      const toggleBtn = slotEl.querySelector("#tr-toggle");
      if (toggleBtn) {
        toggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          expanded = !expanded;
          render();
        });
      }

      const presetSel = slotEl.querySelector("#tr-preset-sel");
      if (presetSel) {
        presetSel.addEventListener("change", () => {
          const val = presetSel.value;
          if (val === "recommended") {
            if (state.taskRubrics) delete state.taskRubrics[tid];
            persistState();
            if (onChange) onChange(getTaskRubricConfig(tid));
            render();
            showToast("Применён рекомендованный профиль задачи");
            return;
          }
          if (val.startsWith("db:")) {
            const dbId = val.slice(3);
            const found = teamProfiles.find((p) => p.id === dbId);
            if (found && Array.isArray(found.metrics) && found.metrics.length) {
              saveTaskRubric({
                metrics: found.metrics.map((m) => ({ name: m.name, weight: Number(m.weight) || 0 })),
                codeWeight: typeof found.codeWeight === "number" ? found.codeWeight : 5,
                passThreshold: typeof found.passThreshold === "number" ? found.passThreshold : 75
              }, val);
              render();
              showToast(`Применён профиль команды: ${found.name}`);
            }
            return;
          }
          if (val === "builder_53") {
            const bm = Array.isArray(state.rubricMetrics) && state.rubricMetrics.length
              ? state.rubricMetrics.map((m) => ({ name: m.name, weight: m.weight }))
              : getRecommendedRubricForTask(tid).metrics;
            saveTaskRubric({ metrics: bm, codeWeight: typeof state.codeWeight === "number" ? state.codeWeight : 5 }, "builder_53");
            render();
            showToast("Применён профиль из конструктора");
            return;
          }
          const pr = RUBRIC_PROFILE_PRESETS[val];
          if (pr) {
            saveTaskRubric({ metrics: pr.metrics.map((m) => ({ ...m })), codeWeight: cw }, val);
            render();
            showToast(`Выбран профиль: ${pr.label}`);
          }
        });
      }

      slotEl.querySelectorAll("[data-tr-q]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const nm = b.dataset.trQ;
          const found = cfg.metrics.find((x) => x.name === nm);
          openMetricModal(nm, found ? { weight: found.weight } : null);
        });
      });

      if (!expanded) return;

      slotEl.querySelectorAll("[data-tr-dec]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = +b.dataset.trDec;
          cfg.metrics[i].weight = Math.max(0, (parseInt(cfg.metrics[i].weight, 10) || 0) - 5);
          saveTaskRubric(cfg, "custom");
          render();
        });
      });
      slotEl.querySelectorAll("[data-tr-inc]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = +b.dataset.trInc;
          cfg.metrics[i].weight = Math.min(100, (parseInt(cfg.metrics[i].weight, 10) || 0) + 5);
          saveTaskRubric(cfg, "custom");
          render();
        });
      });
      slotEl.querySelectorAll("[data-tr-inp]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const i = +inp.dataset.trInp;
          cfg.metrics[i].weight = Math.max(0, Math.min(100, parseInt(inp.value, 10) || 0));
          saveTaskRubric(cfg, "custom");
          render();
        });
      });
      slotEl.querySelectorAll("[data-tr-del]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          if (cfg.metrics.length <= 1) {
            showToast("Должна остаться минимум 1 метрика");
            return;
          }
          const removed = cfg.metrics.splice(+b.dataset.trDel, 1)[0];
          saveTaskRubric(cfg, "custom");
          render();
          showToast(`Убрана метрика «${removed.name}»`);
        });
      });

      const cwEl = slotEl.querySelector("#tr-cw");
      if (cwEl) {
        cwEl.addEventListener("change", () => {
          cfg.codeWeight = Math.max(0, Math.min(35, parseInt(cwEl.value, 10) || 0));
          saveTaskRubric(cfg, "custom");
          render();
        });
      }
      const balBtn = slotEl.querySelector("#tr-balance");
      if (balBtn) {
        balBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const n = cfg.metrics.length;
          const base = Math.floor(100 / n);
          let rem = 100 - base * n;
          cfg.metrics.forEach((m) => {
            m.weight = base + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
          });
          saveTaskRubric(cfg, "custom");
          render();
          showToast("Веса выровнены до 100%");
        });
      }
      const addBtn = slotEl.querySelector("#tr-add");
      if (addBtn) {
        addBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          state.rubricMetrics = cfg.metrics.map((m) => ({ ...m }));
          openLiveMetricLibraryModal(() => {
            cfg.metrics = state.rubricMetrics.map((m) => ({ ...m }));
            saveTaskRubric(cfg, "custom");
            render();
          });
        });
      }
      const resetBtn = slotEl.querySelector("#tr-reset");
      if (resetBtn) {
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (state.taskRubrics) delete state.taskRubrics[tid];
          state.useCustomRubric = false;
          persistState();
          if (onChange) onChange(getTaskRubricConfig(tid));
          render();
          showToast("Сброшено к рекомендованным метрикам задачи");
        });
      }
    }

    render();
  }

  // === Master Lifecycle Hook ===
  window.__PROTO_ENHANCE__ = {
    getTaskRubricConfig: (taskId) => getTaskRubricConfig(taskId),
    mountTaskRubricCard: (slotEl, taskId, opts) => mountTaskRubricCard(slotEl, taskId, opts),
    init(api) {
      appApi = api;
      const backdrop = document.getElementById("rich-modal-backdrop");
      if (backdrop) {
        backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeRichModal(); });
      }
      window.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "л")) {
          e.preventDefault();
          openCommandPalette();
        } else if (e.key === "Escape") {
          closeRichModal();
          const cmdk = document.getElementById("cmdk-backdrop");
          if (cmdk) { cmdk.classList.remove("open"); cmdk.innerHTML = ""; }
        }
      });

      const cBtn = document.getElementById("btn-corner-cmdk");
      if (cBtn) cBtn.addEventListener("click", openCommandPalette);
      const barCmdk = document.getElementById("btn-cmdk");
      if (barCmdk) barCmdk.addEventListener("click", openCommandPalette);
      const resetBtn = document.getElementById("btn-reset-demo");
      if (resetBtn) resetBtn.addEventListener("click", resetDemo);
    },

    openCommandPalette,
    resetDemo,
    selectTaskId,
    getActiveTaskId: () => state.wsTaskId || "orders_dedupe",
    getState: () => state,
    persistState,
    applyTheme,
    showToast,
    openLMStudioModal,
    openInterfaceSettingsModal,
    openRichModal,
    closeRichModal,
    applyCodeToWorkspace: (codeTxt, summary) => {
      if (typeof window.__ACTIVE_WS_LOAD_CODE__ === "function") {
        window.__ACTIVE_WS_LOAD_CODE__(codeTxt, summary);
      }
    },
    goBack: () => appApi && appApi.goBack && appApi.goBack(),
    navigateTo: (id, opts) => appApi && appApi.navigateTo && appApi.navigateTo(id, opts),
    reloadCurrent: () => appApi && appApi.reloadCurrent && appApi.reloadCurrent(),
    openOverlay: (id) => appApi && appApi.openOverlay && appApi.openOverlay(id),
    openReportMetricsModal: (tab) => {
      editScoreInitialTab = tab === "manual" ? "manual" : "metrics";
      if (appApi && appApi.openOverlay) appApi.openOverlay("114:12554");
    },
    getEffectiveReport: (screenId) => getEffectiveReport(screenId),
    mountRubricBuilder: (rootEl) => enhanceRubricBuilder(rootEl),
    mountComparison: (rootEl) => injectComparisonRadarHero(rootEl),
    mountWorkspace: (rootEl, screenId) => enhanceWorkspace(rootEl, screenId),
    mountReport: (rootEl, screenId) => {
      if (
        screenId === "1:4757" || screenId === "65:10840" ||
        screenId === "25:3577" || screenId === "25:3851" ||
        screenId === "1:2542" || screenId === "99:15900"
      ) {
        activeReportScreenId = screenId;
      }
      if (CAT.radarReports && CAT.radarReports[screenId]) {
        injectSingleRadarHero(rootEl, screenId);
        upgradeReportQuestionIcons(rootEl, screenId);
        injectReportTranscriptCard(rootEl, screenId);
        injectCodeBehaviorCard(rootEl, screenId);
        bindReport24InlineTabs(rootEl, screenId);
      }
      if (screenId === "99:14307" || screenId === "99:16164") {
        injectAnnotatedCodeDiff(rootEl);
      }
      if (screenId === "1:2542" || screenId === "99:15900" || screenId === "99:14307" || screenId === "99:16164") {
        bindReportRetryButton(rootEl);
      }
      if (screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851") {
        enhanceCandidateReportExtras(rootEl, screenId);
      }
    },

    onScreenRender(screenId, rootEl, screenMeta) {
      if (wsIntervalsOwnerRoot !== rootEl) {
        clearInterval(timerInterval);
        timerInterval = null;
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
        if (heartbeatVisHandler) {
          document.removeEventListener("visibilitychange", heartbeatVisHandler);
          heartbeatVisHandler = null;
        }
        wsIntervalsOwnerRoot = null;
      }
      applyTheme(screenMeta.dark);
      if (rootEl.dataset.nativeScreen) {
        return;
      }
      bindGlobalThemeButtons(rootEl, screenMeta.dark);
      syncSidebarAccount(rootEl);
      injectUniversalBackButton(rootEl, screenId, screenMeta);

      // Reports with Radar + ? modals + Code Behavior + Full AI Chat Transcript
      if (CAT.radarReports && CAT.radarReports[screenId]) {
        injectSingleRadarHero(rootEl, screenId);
        upgradeReportQuestionIcons(rootEl, screenId);
        injectReportTranscriptCard(rootEl, screenId);
        injectCodeBehaviorCard(rootEl, screenId);
        bindReport24InlineTabs(rootEl, screenId);
      }
      if (screenId === "99:14307" || screenId === "99:16164") {
        injectAnnotatedCodeDiff(rootEl);
      }
      if (screenId === "1:2542" || screenId === "99:15900" || screenId === "99:14307" || screenId === "99:16164") {
        bindReportRetryButton(rootEl);
      }
      if (screenId === "1:3442") {
        enhanceInterviewRulesScreen(rootEl);
      }
      if (screenId === "65:8652") {
        injectComparisonRadarHero(rootEl);
      }
      if (
        screenId === "1:3955" ||
        screenId === "65:10492" ||
        screenId === "1:4039" ||
        screenId === "113:11214" ||
        screenId === "113:11354" ||
        screenId === "113:11532"
      ) {
        enhanceWorkspace(rootEl, screenId);
      }
      if (screenId === "1:5537" || screenId === "25:6871" || screenId === "25:6962") {
        enhanceRubricBuilder(rootEl);
      }
      if (screenId === "1:4757" || screenId === "65:10840" || screenId === "25:3577" || screenId === "25:3851") {
        enhanceCandidateReportExtras(rootEl, screenId);
      }
      if (screenId === "1:4154") {
        enhanceCandidatesListStatus(rootEl);
      }
      if (screenId === "1:4348" || screenId === "25:5168" || screenId === "25:5585" || screenId === "25:5446" || screenId === "25:5307") {
        enhanceInviteTaskSmartFilter(rootEl);
      }
      if (screenId === "1:4633" || screenId.startsWith("25:5")) {
        enhanceInviteWizard(rootEl);
      }
      if (screenId === "1:3559") {
        enhancePostSubmitQuestions(rootEl);
      }
      if (screenId === "1:5172") {
        enhanceTaskBankTabs(rootEl);
      }
      if (screenId === "1:5360") {
        enhanceTaskEditor(rootEl);
      }
      if (screenId === "1:3668" || screenId === "1:1424" || screenId === "1:1480" || screenId === "1:1534") {
        enhanceAuthAndProfile(rootEl, screenId);
      }

      injectWhatProblemTestsOnCondition(rootEl, screenId);
      injectSidebarLogoutButton(rootEl);
      enhanceTaskCatalogSmartFilter(rootEl, screenId);
      if (!rootEl.dataset.smartCatalogBound) {
        enhanceLiveSearch(rootEl);
      }
    },

    onOverlayRender(modalId, modalEl) {
      const libIds = ["99:8970", "99:9327", "99:9447", "99:9565", "99:9677", "99:9789", "99:9901"];
      if (libIds.includes(modalId)) {
        enhanceStaticMetricLibraryModal(modalEl);
      }
      if (modalId === "99:14184") {
        renderDynamicScoreBreakdownModal(modalEl);
      }
      if (modalId === "114:12554") {
        renderEditScoreModal(modalEl);
      }
      // Show live session counts + open dismissible Q&A popup modal (same UX as training) when clicking Submit Interview confirm!
      if (modalId === "1:4128") {
        const curTaskId = state.wsTaskId || "orders_dedupe";
        const ev = state.wsLastTestResult || (curTaskId === "orders_dedupe" ? AI.evaluateDedupeCode(state.wsCode) : null);
        const testSummaryText = ev ? `${ev.passed} из ${ev.total}` : `— из ${getActiveTaskInfo().smokeTotal}`;
        const userPromptsCount = state.wsMessages.filter((m) => m.role === "user").length;
        modalEl.querySelectorAll(".ft").forEach((t) => {
          const s = t.textContent.trim();
          if (s.includes("22 из 22")) t.textContent = testSummaryText;
          else if (s === "2" && t.parentElement && t.parentElement.textContent.includes("Запуски")) t.textContent = String(state.wsRuns);
          else if (s === "2" && t.parentElement && t.parentElement.textContent.includes("Запросов")) t.textContent = String(userPromptsCount);
        });
        const confirmBtn = modalEl.querySelector('[data-nm*="Сдать"], [data-nm*="Завершить"]');
        if (confirmBtn) {
          const clone = confirmBtn.cloneNode(true);
          confirmBtn.replaceWith(clone);
          clone.classList.add("is-clickable");
          clone.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (appApi) appApi.closeOverlay(true);
            submitInterviewWithModal();
          });
        }
      }
      // Show live session counts + smooth analysis loader when clicking Finish Training confirm!
      if (modalId === "1:4110") {
        const curTaskId = state.wsTaskId || "orders_dedupe";
        const ev = state.wsLastTestResult || (curTaskId === "orders_dedupe" ? AI.evaluateDedupeCode(state.wsCode) : null);
        const testSummaryText = ev ? `${ev.passed} из ${ev.total}` : `— из ${getActiveTaskInfo().smokeTotal}`;
        const userPromptsCount = state.wsMessages.filter((m) => m.role === "user").length;
        modalEl.querySelectorAll(".ft").forEach((t) => {
          const s = t.textContent.trim();
          if (s.includes("22 из 22")) t.textContent = testSummaryText;
          else if (s === "2" && t.parentElement && t.parentElement.textContent.includes("Запуски")) t.textContent = String(state.wsRuns);
          else if (s === "2" && t.parentElement && t.parentElement.textContent.includes("Запросов")) t.textContent = String(userPromptsCount);
        });
        const confirmBtn = modalEl.querySelector('[data-nm*="Завершить"]');
        if (confirmBtn) {
          const clone = confirmBtn.cloneNode(true);
          confirmBtn.replaceWith(clone);
          clone.classList.add("is-clickable");
          clone.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (appApi) appApi.closeOverlay(true);
            runWithAnalysisLoader("1:2542");
          });
        }
      }
    }
  };
})();

# Деплой на Render.com (Free) с закрытым доступом по почте (OTP)

Платформа написана на чистом Python stdlib (нулевые внешние зависимости) и готова к бесплатному деплою на **Render.com** из **приватного** GitHub-репозитория.

## Как защищены API кафедры и токен
1. **Токен и URL API кафедры живут только в Environment Variables Render** — никогда не коммитятся в Git и не попадают во фронтенд.
2. **Сервер блокирует утечки** (`LLM_LOCKED=true`):
   - `GET /api/ai/config` и `GET /api/health` никогда не возвращают `apiKey` и скрывают `baseUrl`.
   - `POST /api/ai/config` возвращает `403` (подменить URL/ключ из браузера невозможно).
   - Без авторизации `/api/health` отдаёт только `{"ok": true}` (для health-check Render).
3. **Закрытый вход по почте (`AUTH_ENABLED=true`)**:
   - Все маршруты (`/` и `/api/*`) закрыты до входа через `/auth/login`.
   - Пускает **только** email-адреса из `ALLOWED_EMAILS` по одноразовому 6-значному коду (TTL 10 мин, макс. 5 попыток).
   - При удалении почты из `ALLOWED_EMAILS` доступ отзывается мгновенно.
   - На `/api/ai/chat` и `/api/ai/evaluate` действует rate-limit (`AI_RATE_LIMIT_PER_MIN`, по умолчанию 20 запросов/мин на пользователя).

---

## Пошаговый запуск на Render.com (5 минут)

### Шаг 1. Подключите репозиторий
1. Зайдите на [render.com](https://render.com) → **New +** → **Blueprint** (или **Web Service**).
2. Подключите ваш **приватный** GitHub-репозиторий и выберите ветку (`R&D` или `main` после мержа).
3. Если создаёте **Web Service** вручную:
   - **Runtime**: `Python 3`
   - **Build Command**: *(оставьте пустым)*
   - **Start Command**: `python server.py`
   - **Instance Type**: `Free`
   - **Health Check Path**: `/api/health`

### Шаг 2. Заполните Environment Variables в панели Render
В разделе **Environment** добавьте переменные:

| Переменная | Значение |
|---|---|
| `LLM_PROVIDER` | `neuroadapter` |
| `LLM_MODEL` | `qwen3.6-35b-a3b-code` |
| `LLM_NEURO_TYPE` | `llamacpp` |
| `LLM_LOCKED` | `true` |
| `LLM_API_URL` | `https://<адрес-сервера-кафедры>/neuroadapter/api/generate` |
| `LLM_API_TOKEN` | `<ваш Bearer-токен кафедры>` |
| `AUTH_ENABLED` | `true` |
| `AUTH_SECRET` | `<случайная длинная строка, 32+ символа>` |
| `ALLOWED_EMAILS` | `ivan@gmail.com,maria@yandex.ru` *(через запятую)* |

### Шаг 3. Настройте отправку 6-значных кодов на почту

> ⚠️ На бесплатном тарифе Render.com **заблокированы исходящие SMTP-порты (25, 465, 587)**, поэтому используйте HTTPS API (порт 443).

#### Способ А — Brevo API (рекомендуется для Render Free: 300 писем/день, любые получатели, без домена)
1. Зарегистрируйтесь на [brevo.com](https://www.brevo.com) (бесплатный тариф).
2. В разделе **Senders, Domains & Dedicated IPs → Senders** подтвердите ваш email отправителя (например, `ваша.почта@gmail.com`).
3. В разделе **SMTP & API → API Keys** создайте ключ (`xkeysib-...`).
4. Добавьте в Environment Variables Render:
   - `BREVO_API_KEY` = `<ваш ключ xkeysib-...>`
   - `MAIL_FROM` = `ваша.почта@gmail.com` *(подтверждённый отправитель в Brevo)*

#### Способ Б — Resend API (для теста на свой email или со своим доменом)
- `RESEND_API_KEY` = `re_...`
- `MAIL_FROM` = `onboarding@resend.dev` *(или ваш подтверждённый домен)*

#### Способ В — SMTP (только на платном тарифе Render или на своём VPS)
- `SMTP_HOST`, `SMTP_PORT` (`465`), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`

### Шаг 4. Деплой и управление доступом
- Нажмите **Deploy**. После старта откройте URL вида `https://ai-skills-interview.onrender.com` — вас сразу перенаправит на `/auth/login`.
- Чтобы **добавить или удалить** человека, просто отредактируйте `ALLOWED_EMAILS` в панели Render и сохраните изменения.

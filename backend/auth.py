"""
Email OTP + Whitelist Authentication & Rate Limiting for «Контест по промптингу».
Pure Python stdlib - zero third-party dependencies.

Activated automatically when AUTH_ENABLED=true or ALLOWED_EMAILS is set in env.
Supports email delivery via:
  1. Brevo HTTPS API (BREVO_API_KEY + MAIL_FROM - 300/day free, any recipient, works on Render Free)
  2. Resend HTTPS API (RESEND_API_KEY + optional MAIL_FROM)
  3. Standard SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, optional MAIL_FROM)
  4. Local dev console fallback (AUTH_DEV_CONSOLE=true - never returns code in HTTP)
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import ssl
import threading
import time
import urllib.error
import urllib.request
from email.message import EmailMessage
from http.cookies import SimpleCookie


COOKIE_NAME = "ai_interview_session"
OTP_TTL_SECONDS = int(os.environ.get("OTP_TTL_SECONDS", "600"))          # 10 min
SESSION_TTL_SECONDS = int(os.environ.get("SESSION_TTL_SECONDS", "604800"))  # 7 days
OTP_MAX_ATTEMPTS = int(os.environ.get("OTP_MAX_ATTEMPTS", "5"))
OTP_COOLDOWN_SECONDS = int(os.environ.get("OTP_COOLDOWN_SECONDS", "45"))
OTP_IP_WINDOW_SECONDS = 600                                               # 10 min
OTP_IP_MAX_REQUESTS = int(os.environ.get("OTP_IP_MAX_REQUESTS", "10"))
AI_RATE_LIMIT_PER_MIN = int(os.environ.get("AI_RATE_LIMIT_PER_MIN", "20"))

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
_EPHEMERAL_SECRET = secrets.token_hex(32)

_LOCK = threading.Lock()
# email -> {"hash": str, "expires_at": float, "attempts": int, "sent_at": float}
_OTP_STORE: dict[str, dict] = {}
# ip -> [timestamps]
_OTP_IP_HITS: dict[str, list[float]] = {}
# ip:email -> [timestamps] of failed password attempts only
_LOGIN_FAIL_HITS: dict[str, list[float]] = {}
# actor -> [timestamps]
_AI_RATE_HITS: dict[str, list[float]] = {}


def _get_secret() -> bytes:
    return (os.environ.get("AUTH_SECRET") or _EPHEMERAL_SECRET).encode("utf-8")


def get_allowed_users() -> dict[str, str]:
    """Parse ALLOWED_USERS='email1:code1, email2:code2' -> {email: code}."""
    raw = os.environ.get("ALLOWED_USERS", "")
    result: dict[str, str] = {}
    for item in re.split(r"[,;\n]+", raw):
        part = item.strip()
        if ":" not in part:
            continue
        email_raw, code_raw = part.split(":", 1)
        email = email_raw.strip().lower()
        code = code_raw.strip()
        if email and "@" in email and code:
            result[email] = code
    return result


def is_access_code_mode() -> bool:
    return bool(get_allowed_users())


def get_allowed_emails() -> set[str]:
    raw = os.environ.get("ALLOWED_EMAILS", "")
    parts = re.split(r"[,;\s]+", raw)
    emails = {p.strip().lower() for p in parts if p.strip() and "@" in p}
    emails.update(get_allowed_users().keys())
    return emails


def is_auth_enabled() -> bool:
    flag = os.environ.get("AUTH_ENABLED", "").strip().lower()
    if flag in ("1", "true", "yes", "on"):
        return True
    if flag in ("0", "false", "no", "off"):
        return False
    return bool(get_allowed_emails())


def normalize_email(email: str) -> str:
    return str(email or "").strip().lower()


def _hash_otp(email: str, code: str) -> str:
    msg = f"{email}:{code}".encode("utf-8")
    return hmac.new(_get_secret(), msg, hashlib.sha256).hexdigest()


def _sign_session(email: str, exp: int, user_id: str | None = None, session_version: int = 1) -> str:
    obj: dict = {"email": email, "exp": exp}
    if user_id:
        obj["uid"] = user_id
        obj["sv"] = int(session_version)
    payload = json.dumps(obj, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    sig = hmac.new(_get_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def decode_session_cookie(cookie_header: str | None) -> dict | None:
    """Verify HMAC signature and expiry of session cookie; returns decoded payload dict or None."""
    if not cookie_header:
        return None
    jar = SimpleCookie()
    try:
        jar.load(cookie_header)
    except Exception:
        return None
    morsel = jar.get(COOKIE_NAME)
    if not morsel or "." not in morsel.value:
        return None
    b64, sig = morsel.value.rsplit(".", 1)
    expected = hmac.new(_get_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        pad = "=" * (-len(b64) % 4)
        data = json.loads(base64.urlsafe_b64decode(b64 + pad).decode("utf-8"))
        email = normalize_email(data.get("email", ""))
        exp = int(data.get("exp", 0))
    except Exception:
        return None
    if not email or exp < int(time.time()):
        return None
    data["email"] = email
    return data


def verify_session_cookie(cookie_header: str | None) -> str | None:
    """Return authenticated email if session cookie is valid and email is still allowed."""
    data = decode_session_cookie(cookie_header)
    if not data:
        return None
    email = data["email"]
    # DB-backed sessions carry `uid` and are validated against users table in server.py
    if data.get("uid"):
        return email
    allowed = get_allowed_emails()
    if allowed and email not in allowed:
        return None
    return email


def build_session_cookie(email: str, is_secure: bool, user_id: str | None = None, session_version: int = 1) -> str:
    exp = int(time.time()) + SESSION_TTL_SECONDS
    token = _sign_session(email, exp, user_id=user_id, session_version=session_version)
    parts = [
        f"{COOKIE_NAME}={token}",
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        f"Max-Age={SESSION_TTL_SECONDS}",
    ]
    if is_secure:
        parts.append("Secure")
    return "; ".join(parts)


def check_auth_ip_rate_limit(client_ip: str) -> bool:
    """Rate limit OTP/registration attempts per client IP (10 per 10 min)."""
    now = time.time()
    with _LOCK:
        hits = [t for t in _OTP_IP_HITS.get(client_ip, []) if now - t < OTP_IP_WINDOW_SECONDS]
        if len(hits) >= OTP_IP_MAX_REQUESTS:
            _OTP_IP_HITS[client_ip] = hits
            return False
        hits.append(now)
        _OTP_IP_HITS[client_ip] = hits
        return True


def _login_fail_key(client_ip: str, email: str = "") -> str:
    norm = normalize_email(email)
    return f"{client_ip}:{norm}" if norm else client_ip


def is_login_rate_limited(client_ip: str, email: str = "") -> bool:
    """Return True if too many FAILED password attempts occurred recently."""
    now = time.time()
    key = _login_fail_key(client_ip, email)
    with _LOCK:
        hits = [t for t in _LOGIN_FAIL_HITS.get(key, []) if now - t < OTP_IP_WINDOW_SECONDS]
        if hits:
            _LOGIN_FAIL_HITS[key] = hits
        else:
            _LOGIN_FAIL_HITS.pop(key, None)
        return len(hits) >= OTP_IP_MAX_REQUESTS


def record_login_failure(client_ip: str, email: str = "") -> None:
    """Record a failed login attempt (401 only; never counts 400 validation or 200 success)."""
    now = time.time()
    key = _login_fail_key(client_ip, email)
    with _LOCK:
        hits = [t for t in _LOGIN_FAIL_HITS.get(key, []) if now - t < OTP_IP_WINDOW_SECONDS]
        hits.append(now)
        _LOGIN_FAIL_HITS[key] = hits


def clear_login_failures(client_ip: str, email: str = "") -> None:
    """Clear failed login counter after a successful authentication."""
    key = _login_fail_key(client_ip, email)
    with _LOCK:
        _LOGIN_FAIL_HITS.pop(key, None)


_TEST_RUN_RATE_HITS: dict[str, list[float]] = {}
TEST_RUN_RATE_LIMIT_PER_MIN = int(os.environ.get("TEST_RUN_RATE_LIMIT_PER_MIN", "30"))


def check_test_run_rate_limit(actor: str) -> bool:
    """Sliding 60s rate limit for /api/workspace/run-tests (30/min per user)."""
    now = time.time()
    with _LOCK:
        hits = [t for t in _TEST_RUN_RATE_HITS.get(actor, []) if now - t < 60.0]
        if len(hits) >= TEST_RUN_RATE_LIMIT_PER_MIN:
            _TEST_RUN_RATE_HITS[actor] = hits
            return False
        hits.append(now)
        _TEST_RUN_RATE_HITS[actor] = hits
        return True


def build_clear_cookie(is_secure: bool) -> str:
    parts = [f"{COOKIE_NAME}=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"]
    if is_secure:
        parts.append("Secure")
    return "; ".join(parts)


def _send_otp_email(email: str, code: str) -> tuple[bool, str | None]:
    subject = f"Код входа: {code} - Контест по промптингу"
    text_body = (
        f"Ваш одноразовый код для входа на платформу «Контест по промптингу»: {code}\n\n"
        f"Код действует {OTP_TTL_SECONDS // 60} минут. Никому его не пересылайте."
    )

    brevo_key = os.environ.get("BREVO_API_KEY", "").strip()
    if brevo_key:
        mail_from = os.environ.get("MAIL_FROM", "").strip()
        if not mail_from:
            return False, "Для Brevo нужно задать MAIL_FROM (подтверждённый email отправителя)"
        payload = json.dumps({
            "sender": {"name": "Контест по промптингу", "email": mail_from},
            "to": [{"email": email}],
            "subject": subject,
            "textContent": text_body,
        }, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "api-key": brevo_key,
                "User-Agent": "ai-skills-interview/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if 200 <= resp.status < 300:
                    return True, None
                return False, f"Brevo HTTP {resp.status}"
        except urllib.error.HTTPError as e:
            err_body = ""
            try:
                err_body = e.read().decode("utf-8", errors="replace")[:200]
            except Exception:
                pass
            return False, f"Brevo HTTP {e.code}: {err_body}"
        except Exception as e:
            return False, f"Brevo error ({e.__class__.__name__})"

    resend_key = os.environ.get("RESEND_API_KEY", "").strip()
    if resend_key:
        mail_from = os.environ.get("MAIL_FROM", "").strip() or "onboarding@resend.dev"
        payload = json.dumps({
            "from": mail_from,
            "to": [email],
            "subject": subject,
            "text": text_body,
        }).encode("utf-8")
        req = urllib.request.Request(
            "https://api.resend.com/emails",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {resend_key}",
                "User-Agent": "ai-skills-interview/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if 200 <= resp.status < 300:
                    return True, None
                return False, f"Resend HTTP {resp.status}"
        except urllib.error.HTTPError as e:
            return False, f"Resend HTTP {e.code}"
        except Exception as e:
            return False, f"Resend error ({e.__class__.__name__})"

    smtp_host = os.environ.get("SMTP_HOST", "").strip()
    if smtp_host:
        smtp_port = int(os.environ.get("SMTP_PORT", "465"))
        smtp_user = os.environ.get("SMTP_USER", "").strip()
        smtp_pass = os.environ.get("SMTP_PASS", "").strip()
        mail_from = os.environ.get("MAIL_FROM", "").strip() or smtp_user
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = mail_from
        msg["To"] = email
        msg.set_content(text_body)
        try:
            ctx = ssl.create_default_context()
            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15, context=ctx) as server:
                    if smtp_user:
                        server.login(smtp_user, smtp_pass)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                    server.ehlo()
                    server.starttls(context=ctx)
                    server.ehlo()
                    if smtp_user:
                        server.login(smtp_user, smtp_pass)
                    server.send_message(msg)
            return True, None
        except Exception as e:
            return False, f"SMTP error ({e.__class__.__name__})"

    if os.environ.get("AUTH_DEV_CONSOLE", "").strip().lower() in ("1", "true", "yes"):
        print(f"[AUTH DEV OTP] email={email} code={code}", flush=True)
        return True, None

    return False, "Не настроен почтовый сервис (задайте BREVO_API_KEY, RESEND_API_KEY или SMTP_HOST)"


def request_otp(email_raw: str, client_ip: str) -> tuple[int, dict]:
    email = normalize_email(email_raw)
    if not email or not _EMAIL_RE.match(email):
        return 400, {"ok": False, "error": "Введите корректный адрес электронной почты."}

    now = time.time()
    with _LOCK:
        # Per-IP rate limit
        hits = [t for t in _OTP_IP_HITS.get(client_ip, []) if now - t < OTP_IP_WINDOW_SECONDS]
        if len(hits) >= OTP_IP_MAX_REQUESTS:
            _OTP_IP_HITS[client_ip] = hits
            return 429, {"ok": False, "error": "Слишком много попыток. Попробуйте через несколько минут."}
        hits.append(now)
        _OTP_IP_HITS[client_ip] = hits

        # Generic response prevents email enumeration
        allowed = get_allowed_emails()
        if email not in allowed:
            return 200, {
                "ok": True,
                "message": "Если эта почта есть в списке доступа, мы отправили 6-значный код.",
            }

        prev = _OTP_STORE.get(email)
        if prev and (now - prev["sent_at"]) < OTP_COOLDOWN_SECONDS:
            wait = int(OTP_COOLDOWN_SECONDS - (now - prev["sent_at"])) + 1
            return 429, {"ok": False, "error": f"Код уже отправлен. Повторите через {wait} сек."}

        code = f"{secrets.randbelow(1_000_000):06d}"
        _OTP_STORE[email] = {
            "hash": _hash_otp(email, code),
            "expires_at": now + OTP_TTL_SECONDS,
            "attempts": 0,
            "sent_at": now,
        }

    ok, err = _send_otp_email(email, code)
    if not ok:
        with _LOCK:
            _OTP_STORE.pop(email, None)
        print(f"[AUTH MAIL ERROR] {err}", flush=True)
        return 503, {"ok": False, "error": "Не удалось отправить письмо с кодом. Сообщите администратору."}

    return 200, {
        "ok": True,
        "message": "Если эта почта есть в списке доступа, мы отправили 6-значный код.",
    }


def verify_otp(email_raw: str, code_raw: str) -> tuple[int, dict, str | None]:
    email = normalize_email(email_raw)
    code = re.sub(r"\s+", "", str(code_raw or ""))
    if not email or not re.fullmatch(r"\d{6}", code):
        return 400, {"ok": False, "error": "Введите 6-значный код из письма."}, None

    now = time.time()
    with _LOCK:
        entry = _OTP_STORE.get(email)
        if not entry or entry["expires_at"] < now:
            _OTP_STORE.pop(email, None)
            return 401, {"ok": False, "error": "Код недействителен или истёк. Запросите новый."}, None

        if entry["attempts"] >= OTP_MAX_ATTEMPTS:
            _OTP_STORE.pop(email, None)
            return 429, {"ok": False, "error": "Превышено число попыток. Запросите новый код."}, None

        entry["attempts"] += 1
        expected_hash = entry["hash"]
        actual_hash = _hash_otp(email, code)
        if not hmac.compare_digest(actual_hash, expected_hash):
            left = max(0, OTP_MAX_ATTEMPTS - entry["attempts"])
            if left == 0:
                _OTP_STORE.pop(email, None)
            return 401, {"ok": False, "error": f"Неверный код. Осталось попыток: {left}."}, None

        _OTP_STORE.pop(email, None)

    if email not in get_allowed_emails():
        return 403, {"ok": False, "error": "Доступ для этой почты закрыт."}, None

    return 200, {"ok": True, "email": email}, email


def verify_access_code(email_raw: str, code_raw: str, client_ip: str) -> tuple[int, dict, str | None]:
    """Verify static per-user access code from ALLOWED_USERS='email:code,...'."""
    email = normalize_email(email_raw)
    code = str(code_raw or "").strip()
    if not email or not _EMAIL_RE.match(email) or not code:
        return 400, {"ok": False, "error": "Введите email и код доступа."}, None

    now = time.time()
    with _LOCK:
        hits = [t for t in _OTP_IP_HITS.get(client_ip, []) if now - t < OTP_IP_WINDOW_SECONDS]
        if len(hits) >= OTP_IP_MAX_REQUESTS:
            _OTP_IP_HITS[client_ip] = hits
            return 429, {"ok": False, "error": "Слишком много попыток. Попробуйте через несколько минут."}, None
        hits.append(now)
        _OTP_IP_HITS[client_ip] = hits

    users = get_allowed_users()
    expected = users.get(email)
    if not expected or not hmac.compare_digest(code.encode("utf-8"), expected.encode("utf-8")):
        return 401, {"ok": False, "error": "Неверный email или код доступа."}, None

    return 200, {"ok": True, "email": email}, email


def check_ai_rate_limit(actor: str) -> bool:
    """Sliding 60s window rate limit for /api/ai/chat and /api/ai/evaluate."""
    now = time.time()
    with _LOCK:
        hits = [t for t in _AI_RATE_HITS.get(actor, []) if now - t < 60.0]
        if len(hits) >= AI_RATE_LIMIT_PER_MIN:
            _AI_RATE_HITS[actor] = hits
            return False
        hits.append(now)
        _AI_RATE_HITS[actor] = hits
        return True


_LOGIN_HEAD = """<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Вход по приглашению - Контест по промптингу</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231b6c80'/%3E%3Ccircle cx='10' cy='21' r='2.8' fill='%23fff'/%3E%3Ccircle cx='16' cy='11' r='2.8' fill='%23fff'/%3E%3Ccircle cx='22' cy='19' r='2.8' fill='%23fff'/%3E%3Cpath d='M10 21L16 11L22 19' stroke='%23fff' stroke-width='2.2' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f9fbfc;
      --card: #ffffff;
      --input-bg: #ffffff;
      --border: #e8eaec;
      --border-control: #8a8d92;
      --text: #131416;
      --muted: #5d5f60;
      --accent: #1b6c80;
      --accent-hover: #155a6b;
      --focus: #1b6c80;
      --err: #c4242a;
      --ok: #1e7b4f;
      --card-shadow: 0 2px 8px rgba(19, 20, 22, 0.06);
      --ghost-hover: #f4f6f8;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111315;
        --card: #17191c;
        --input-bg: #111315;
        --border: #2b3038;
        --border-control: #454c57;
        --text: #e8ebef;
        --muted: #9da4b0;
        --accent: #1e7286;
        --accent-hover: #227d93;
        --focus: #58acc0;
        --err: #cf6e6e;
        --ok: #5aa37e;
        --card-shadow: none;
        --ghost-hover: #1e2126;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: var(--bg);
      color: var(--text);
      font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 400px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 28px 24px;
      box-shadow: var(--card-shadow);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      color: var(--muted);
      font-size: 13px;
      font-weight: 500;
    }
    h1 { margin: 0 0 8px; font-size: 20px; line-height: 28px; font-weight: 600; }
    p { margin: 0 0 20px; font-size: 14px; color: var(--muted); line-height: 1.45; }
    label { display: block; font-size: 13px; color: var(--muted); margin-bottom: 8px; }
    input {
      width: 100%;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid var(--border-control);
      background: var(--input-bg);
      color: var(--text);
      font-family: inherit;
      font-size: 15px;
      margin-bottom: 16px;
    }
    input:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
      border-color: var(--focus);
    }
    input.code-input {
      letter-spacing: 6px;
      text-align: center;
      font-size: 20px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    button {
      width: 100%;
      padding: 12px 16px;
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: #ffffff;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: var(--accent-hover); }
    button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
    button:disabled { opacity: 0.6; cursor: wait; }
    .btn-ghost {
      margin-top: 8px;
      background: transparent;
      border: 1px solid var(--border);
      color: var(--muted);
      font-weight: 500;
    }
    .btn-ghost:hover { background: var(--ghost-hover); color: var(--text); }
    .msg { font-size: 13px; margin-top: 12px; line-height: 1.4; min-height: 20px; color: var(--err); }
    .msg.err { color: var(--err); }
    .msg.ok { color: var(--ok); }
    .hidden { display: none; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition-duration: 0.01ms !important; }
    }
  </style>
</head>
"""

_LOGIN_BRAND_MARK = '<div class="brand"><svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="var(--accent)"/><circle cx="10" cy="21" r="2.8" fill="#fff"/><circle cx="16" cy="11" r="2.8" fill="#fff"/><circle cx="22" cy="19" r="2.8" fill="#fff"/><path d="M10 21L16 11L22 19" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Закрытый доступ</span></div>'

ACCESS_CODE_LOGIN_HTML = _LOGIN_HEAD + f"""<body>
  <main class="card">
    {_LOGIN_BRAND_MARK}
    <h1>Контест по промптингу</h1>
    <p>Введите вашу почту и персональный код доступа, выданный организатором.</p>

    <form id="login-form">
      <label for="email">Электронная почта</label>
      <input id="email" type="email" required autocomplete="email" placeholder="name@example.com" />
      <label for="code">Код доступа</label>
      <input id="code" type="password" required autocomplete="current-password" placeholder="Введите код доступа" />
      <button id="btn-login" type="submit">Войти</button>
    </form>

    <div id="msg" class="msg" role="status" aria-live="polite"></div>
  </main>
  <script>
    const form = document.getElementById('login-form');
    const emailEl = document.getElementById('email');
    const codeEl = document.getElementById('code');
    const msgEl = document.getElementById('msg');
    const btn = document.getElementById('btn-login');

    form.addEventListener('submit', async (e) => {{
      e.preventDefault();
      msgEl.textContent = '';
      btn.disabled = true;
      try {{
        const res = await fetch('/auth/login-code', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ email: emailEl.value.trim(), code: codeEl.value.trim() }})
        }});
        const data = await res.json();
        if (!res.ok) {{
          msgEl.textContent = data.error || 'Неверный email или код доступа';
          return;
        }}
        window.location.href = '/index.html';
      }} catch (_) {{
        msgEl.textContent = 'Сервер недоступен. Попробуйте позже.';
      }} finally {{
        btn.disabled = false;
      }}
    }});
  </script>
</body>
</html>
"""


def get_login_page_html() -> str:
    return ACCESS_CODE_LOGIN_HTML if is_access_code_mode() else LOGIN_PAGE_HTML


LOGIN_PAGE_HTML = _LOGIN_HEAD + f"""<body>
  <main class="card">
    {_LOGIN_BRAND_MARK}
    <h1>Контест по промптингу</h1>
    <p>Введите email из списка приглашённых. Мы отправим одноразовый 6-значный код для входа.</p>

    <form id="step-email">
      <label for="email">Электронная почта</label>
      <input id="email" type="email" required autocomplete="email" placeholder="name@example.com" />
      <button id="btn-send" type="submit">Получить код</button>
    </form>

    <form id="step-code" class="hidden">
      <label for="code">6-значный код из письма</label>
      <input id="code" class="code-input" type="text" inputmode="numeric" pattern="[0-9]{{6}}" maxlength="6" required placeholder="000000" />
      <button id="btn-verify" type="submit">Войти</button>
      <button id="btn-back" type="button" class="btn-ghost">Изменить почту</button>
    </form>

    <div id="msg" class="msg" role="status" aria-live="polite"></div>
  </main>
  <script>
    const stepEmail = document.getElementById('step-email');
    const stepCode = document.getElementById('step-code');
    const emailEl = document.getElementById('email');
    const codeEl = document.getElementById('code');
    const msgEl = document.getElementById('msg');
    const btnSend = document.getElementById('btn-send');
    const btnVerify = document.getElementById('btn-verify');

    function setMsg(text, kind) {{
      msgEl.textContent = text || '';
      msgEl.className = 'msg' + (kind ? ' ' + kind : '');
    }}

    stepEmail.addEventListener('submit', async (e) => {{
      e.preventDefault();
      setMsg('', '');
      btnSend.disabled = true;
      try {{
        const res = await fetch('/auth/request-code', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ email: emailEl.value.trim() }})
        }});
        const data = await res.json();
        if (!res.ok) {{
          setMsg(data.error || 'Ошибка отправки кода', 'err');
          return;
        }}
        setMsg(data.message || 'Код отправлен на почту', 'ok');
        stepEmail.classList.add('hidden');
        stepCode.classList.remove('hidden');
        codeEl.value = '';
        codeEl.focus();
      }} catch (_) {{
        setMsg('Сервер недоступен. Попробуйте позже.', 'err');
      }} finally {{
        btnSend.disabled = false;
      }}
    }});

    stepCode.addEventListener('submit', async (e) => {{
      e.preventDefault();
      setMsg('', '');
      btnVerify.disabled = true;
      try {{
        const res = await fetch('/auth/verify-code', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ email: emailEl.value.trim(), code: codeEl.value.trim() }})
        }});
        const data = await res.json();
        if (!res.ok) {{
          setMsg(data.error || 'Неверный код', 'err');
          return;
        }}
        window.location.href = '/index.html';
      }} catch (_) {{
        setMsg('Сервер недоступен. Попробуйте позже.', 'err');
      }} finally {{
        btnVerify.disabled = false;
      }}
    }});

    document.getElementById('btn-back').addEventListener('click', () => {{
      stepCode.classList.add('hidden');
      stepEmail.classList.remove('hidden');
      setMsg('', '');
      emailEl.focus();
    }});
  </script>
</body>
</html>
"""

/* ==========================================================================
   api-auth.js — Real DB-backed Session, Closed Registration & Profile Client
   ========================================================================== */

(function () {
  const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";

  let currentUser = null;
  let authChecked = false;
  let dbBackend = "sqlite";
  let pendingInviteCode = "";
  let regDraft = null;

  function syncUserToLegacyState(user) {
    const enh = window.__PROTO_ENHANCE__;
    if (!enh || !enh.getState) return;
    const st = enh.getState();
    if (!st) return;
    if (user) {
      st.userProfile = {
        id: user.id,
        name: user.name,
        initials: user.initials,
        email: user.email,
        team: user.team || "",
        track: user.track || "Бэкенд",
        notifyResult: user.notifyResult !== false,
        notifyDeadline: user.notifyDeadline !== false,
        modePractice: user.modePractice !== false,
        modeHiring: Boolean(user.modeHiring),
        isAdmin: Boolean(user.isAdmin),
        isDemo: Boolean(user.isDemo),
        activeTeamId: user.activeTeamId || null,
        activeTeamRole: user.activeTeamRole || null,
        teams: Array.isArray(user.teams) ? user.teams : [],
        pendingInvitesCount: Number(user.pendingInvitesCount || 0)
      };
      if (enh.persistState) enh.persistState();
    }
  }

  async function apiJson(url, opts = {}) {
    if (!isHttp) {
      return { ok: false, status: 0, data: { ok: false, error: "Сервер недоступен в режиме file://" } };
    }
    try {
      const res = await fetch(url, {
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...(opts.headers || {})
        },
        ...opts
      });
      let data = {};
      try {
        data = await res.json();
      } catch (_) {}
      return { ok: res.ok, status: res.status, data };
    } catch (_) {
      return { ok: false, status: 0, data: { ok: false, error: "Сервер недоступен. Попробуйте позже." } };
    }
  }

  async function bootstrap() {
    if (!isHttp) {
      authChecked = true;
      return { authenticated: false, user: null, offline: true };
    }
    const res = await apiJson("/api/auth/me", { method: "GET" });
    authChecked = true;
    if (res.ok && res.data) {
      dbBackend = res.data.dbBackend || "sqlite";
      currentUser = res.data.authenticated ? (res.data.user || null) : null;
      if (currentUser) {
        syncUserToLegacyState(currentUser);
        if (window.__AI_CLIENT__ && window.__AI_CLIENT__.refreshConfigFromBackend) {
          window.__AI_CLIENT__.refreshConfigFromBackend().catch(() => {});
        }
      }
      return { authenticated: Boolean(currentUser), user: currentUser, dbBackend };
    }
    currentUser = null;
    return { authenticated: false, user: null, dbBackend };
  }

  async function login(email, password) {
    const res = await apiJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: String(email || "").trim(), password: String(password || "") })
    });
    if (res.ok && res.data && res.data.user) {
      currentUser = res.data.user;
      authChecked = true;
      syncUserToLegacyState(currentUser);
      if (window.__AI_CLIENT__ && window.__AI_CLIENT__.refreshConfigFromBackend) {
        window.__AI_CLIENT__.refreshConfigFromBackend().catch(() => {});
      }
      return { ok: true, user: currentUser };
    }
    return { ok: false, error: (res.data && res.data.error) || "Неверная почта или пароль." };
  }

  async function register(payload) {
    const res = await apiJson("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.user) {
      currentUser = res.data.user;
      authChecked = true;
      regDraft = null;
      syncUserToLegacyState(currentUser);
      if (window.__AI_CLIENT__ && window.__AI_CLIENT__.refreshConfigFromBackend) {
        window.__AI_CLIENT__.refreshConfigFromBackend().catch(() => {});
      }
      return {
        ok: true,
        user: currentUser,
        registrationPath: res.data.registrationPath,
        acceptedInvitationId: res.data.acceptedInvitationId || null
      };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось создать аккаунт." };
  }

  async function logout() {
    if (isHttp) {
      await apiJson("/api/auth/logout", { method: "POST", body: "{}" });
    }
    currentUser = null;
    authChecked = true;
    regDraft = null;
    return { ok: true };
  }

  async function updateProfile(payload) {
    const res = await apiJson("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.user) {
      currentUser = res.data.user;
      syncUserToLegacyState(currentUser);
      return { ok: true, user: currentUser };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось сохранить профиль." };
  }

  async function previewInviteCode(code) {
    const clean = String(code || "").trim();
    if (!clean) return { ok: false, error: "Введите код приглашения." };
    const res = await apiJson(`/api/invitations/preview?code=${encodeURIComponent(clean)}`, { method: "GET" });
    if (res.ok && res.data && res.data.invitation) {
      return { ok: true, invitation: res.data.invitation };
    }
    return { ok: false, error: (res.data && res.data.error) || "Код приглашения не найден." };
  }

  async function resetDemoData() {
    const res = await apiJson("/api/admin/demo/reset", { method: "POST", body: "{}" });
    if (res.ok) {
      await bootstrap();
      return { ok: true };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось сбросить демо-данные." };
  }

  window.__APP_AUTH__ = {
    isHttp,
    bootstrap,
    login,
    register,
    logout,
    updateProfile,
    previewInviteCode,
    resetDemoData,
    getUser: () => currentUser,
    isAuthenticated: () => Boolean(currentUser),
    isChecked: () => authChecked,
    isAdmin: () => Boolean(currentUser && currentUser.isAdmin),
    isDemoAccount: () => Boolean(currentUser && currentUser.isDemo),
    getDbBackend: () => dbBackend,
    setPendingInviteCode: (c) => { pendingInviteCode = String(c || "").trim(); },
    getPendingInviteCode: () => pendingInviteCode,
    setRegDraft: (d) => { regDraft = d ? { ...d } : null; },
    getRegDraft: () => regDraft
  };
})();

/* ==========================================================================
   api-auth.js — Real DB-backed Session, Closed Registration & Profile Client
   ========================================================================== */

(function () {
  const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";

  let currentUser = null;
  let authChecked = false;
  let dbBackend = "sqlite";
  let pendingInviteCode = "";
  let activeInvitation = null;
  let activeAttempt = null;
  let viewingAttemptId = null;
  let viewingAttemptData = null;
  let lastSubmissionInfo = null;
  let regDraft = null;
  const candidatesCache = new Map();
  const taskHistoryCache = new Map();
  const attemptDetailCache = new Map();

  function candidatesCacheKey(params = {}) {
    return JSON.stringify({
      teamId: params.teamId || "",
      taskId: params.taskId && params.taskId !== "all" ? params.taskId : "",
      candidateId: params.candidateId && params.candidateId !== "all" ? params.candidateId : "",
      status: params.status && params.status !== "all" ? params.status : "",
      q: params.q || ""
    });
  }

  function invalidateCandidatesCache() {
    candidatesCache.clear();
  }

  function invalidateTaskHistoryCache(taskId) {
    if (taskId) {
      taskHistoryCache.delete(String(taskId));
    } else {
      taskHistoryCache.clear();
    }
    attemptDetailCache.clear();
  }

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
    invalidateCandidatesCache();
    invalidateTaskHistoryCache();
    window.__TEAM_TASKS_CACHE__ = null;
    try { localStorage.removeItem("proto_team_tasks_v1"); } catch (_) {}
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
      invalidateCandidatesCache();
      invalidateTaskHistoryCache();
      await bootstrap();
      return { ok: true };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось сбросить демо-данные." };
  }

  // === Stage 2 API: Candidate Invitations, 1:N Team Candidates, Team Rubric Profiles ===

  async function getMyInvitations() {
    const res = await apiJson("/api/invitations/mine", { method: "GET" });
    if (res.ok && res.data) {
      if (currentUser) {
        currentUser.pendingInvitesCount = Number(res.data.pendingCount || 0);
        syncUserToLegacyState(currentUser);
      }
      return {
        ok: true,
        pending: res.data.pending || [],
        done: res.data.done || [],
        pendingCount: Number(res.data.pendingCount || 0),
        doneCount: Number(res.data.doneCount || 0)
      };
    }
    return { ok: false, pending: [], done: [], pendingCount: 0, doneCount: 0, error: (res.data && res.data.error) || "Не удалось загрузить приглашения." };
  }

  async function acceptInviteCode(code) {
    const res = await apiJson("/api/invitations/accept", {
      method: "POST",
      body: JSON.stringify({ code: String(code || "").trim() })
    });
    if (res.ok && res.data && res.data.invitation) {
      activeInvitation = res.data.invitation;
      return { ok: true, invitation: res.data.invitation };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось принять код приглашения." };
  }

  async function createInvitation(payload) {
    const res = await apiJson("/api/invitations", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.invitation) {
      invalidateCandidatesCache();
      return { ok: true, invitation: res.data.invitation };
    }
    return { ok: false, error: (res.data && res.data.error) || "Не удалось отправить приглашение." };
  }

  async function remindInvitation(invitationId) {
    const res = await apiJson(`/api/invitations/${encodeURIComponent(invitationId)}/remind`, {
      method: "POST",
      body: "{}"
    });
    if (res.ok) return { ok: true, ...(res.data || {}) };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось отправить напоминание." };
  }

  function getCachedTeamCandidates(params = {}) {
    const hit = candidatesCache.get(candidatesCacheKey(params));
    return hit ? hit.data : null;
  }

  async function getTeamCandidates(params = {}) {
    const qs = new URLSearchParams();
    if (params.teamId) qs.set("teamId", params.teamId);
    if (params.taskId && params.taskId !== "all") qs.set("taskId", params.taskId);
    if (params.candidateId && params.candidateId !== "all") qs.set("candidateId", params.candidateId);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await apiJson(`/api/candidates${suffix}`, { method: "GET" });
    if (res.ok && res.data) {
      const payload = {
        ok: true,
        teamId: res.data.teamId || null,
        teamName: res.data.teamName || "",
        candidates: res.data.candidates || [],
        availableTasks: res.data.availableTasks || [],
        availableCandidates: res.data.availableCandidates || [],
        counts: res.data.counts || { all: 0, waiting: 0, solving: 0, invited: 0, accepted: 0 }
      };
      candidatesCache.set(candidatesCacheKey(params), { ts: Date.now(), data: payload });
      return payload;
    }
    return {
      ok: false,
      candidates: [],
      availableTasks: [],
      availableCandidates: [],
      counts: { all: 0, waiting: 0, solving: 0, invited: 0, accepted: 0 },
      error: (res.data && res.data.error) || "Не удалось загрузить кандидатов."
    };
  }

  async function getRubricProfiles(teamId) {
    const q = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
    const res = await apiJson(`/api/rubric-profiles${q}`, { method: "GET" });
    if (res.ok && res.data) {
      return { ok: true, teamId: res.data.teamId || null, profiles: res.data.profiles || [] };
    }
    return { ok: false, profiles: [], error: (res.data && res.data.error) || "Не удалось загрузить профили." };
  }

  async function createRubricProfile(payload) {
    const res = await apiJson("/api/rubric-profiles", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.profile) return { ok: true, profile: res.data.profile };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось создать профиль." };
  }

  async function updateRubricProfile(id, payload) {
    const res = await apiJson(`/api/rubric-profiles/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.profile) return { ok: true, profile: res.data.profile };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось обновить профиль." };
  }

  async function deleteRubricProfile(id) {
    const res = await apiJson(`/api/rubric-profiles/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) return { ok: true };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось удалить профиль." };
  }

  async function getTeamTasks(teamId) {
    const q = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
    const res = await apiJson(`/api/team-tasks${q}`, { method: "GET" });
    if (res.ok && res.data) {
      return { ok: true, teamId: res.data.teamId || null, tasks: res.data.tasks || [] };
    }
    return { ok: false, tasks: [], error: (res.data && res.data.error) || "Не удалось загрузить задачи команды." };
  }

  async function saveTeamTask(payload) {
    const hasId = Boolean(payload && payload.id);
    const url = hasId ? `/api/team-tasks/${encodeURIComponent(payload.id)}` : "/api/team-tasks";
    const res = await apiJson(url, {
      method: hasId ? "PATCH" : "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.task) return { ok: true, task: res.data.task };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось сохранить задачу." };
  }

  async function deleteTeamTask(id) {
    const res = await apiJson(`/api/team-tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) return { ok: true };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось удалить задачу." };
  }

  // === Stage 3 API: Server-Recorded Attempts, Integrity & Cross-Account Reports ===

  async function startAttempt(payload) {
    const res = await apiJson("/api/attempts/start", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.attempt) {
      activeAttempt = res.data;
      return { ok: true, ...res.data };
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось запустить попытку." };
  }

  async function saveAttemptDraft(attemptId, payload) {
    if (!attemptId) return { ok: false };
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/draft`, {
      method: "PATCH",
      body: JSON.stringify(payload || {})
    });
    return { ok: res.ok, status: res.status, ...(res.data || {}) };
  }

  async function unlockAttemptHint(attemptId, hintPayload) {
    if (!attemptId) return { ok: false, error: "Нет активной попытки." };
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/hints`, {
      method: "POST",
      body: JSON.stringify(hintPayload || {})
    });
    if (res.ok && res.data) return { ok: true, ...res.data };
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Подсказка недоступна." };
  }

  async function startComprehension(attemptId, payload = {}) {
    if (!attemptId) return { ok: false, error: "Нет активной попытки." };
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/comprehension-start`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data) return { ok: true, ...res.data };
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось перейти к контрольным вопросам." };
  }

  async function submitAttempt(attemptId, payload = {}) {
    if (!attemptId) return { ok: false, error: "Нет активной попытки." };
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/submit`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data) {
      invalidateTaskHistoryCache();
      return { ok: true, ...res.data };
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось отправить решение." };
  }

  function getCachedTaskHistory(taskId) {
    if (!taskId) return null;
    const hit = taskHistoryCache.get(String(taskId));
    return hit ? hit.data : null;
  }

  async function getTaskHistory(taskId, opts = {}) {
    if (!taskId) return { ok: false, history: [], totalCount: 0, bestScore: null };
    const key = String(taskId);
    if (!opts.force) {
      const hit = taskHistoryCache.get(key);
      if (hit && Date.now() - hit.ts < 20000) return hit.data;
    }
    const res = await apiJson(`/api/attempts/mine?taskId=${encodeURIComponent(key)}`, { method: "GET" });
    if (res.ok && res.data) {
      const payload = {
        ok: true,
        taskId: res.data.taskId || key,
        taskTitle: res.data.taskTitle || key,
        history: res.data.history || [],
        totalCount: Number(res.data.totalCount || (res.data.history ? res.data.history.length : 0)),
        bestScore: res.data.bestScore != null ? res.data.bestScore : null
      };
      taskHistoryCache.set(key, { ts: Date.now(), data: payload });
      return payload;
    }
    return { ok: false, history: [], totalCount: 0, bestScore: null, error: (res.data && res.data.error) || "Не удалось загрузить историю решений." };
  }

  async function getMyAttempts() {
    const res = await apiJson("/api/attempts/mine", { method: "GET" });
    if (res.ok && res.data) {
      return {
        ok: true,
        attempts: res.data.attempts || [],
        taskStatuses: res.data.taskStatuses || {},
        skillAverages: res.data.skillAverages || []
      };
    }
    return { ok: false, attempts: [], taskStatuses: {}, skillAverages: [], error: (res.data && res.data.error) || "Не удалось загрузить результаты." };
  }

  async function getAttemptDetail(attemptId, opts = {}) {
    if (!attemptId) return { ok: false, error: "Не указан ID попытки." };
    const key = String(attemptId);
    if (opts.useCache) {
      const hit = attemptDetailCache.get(key);
      if (hit) return hit;
    }
    const res = await apiJson(`/api/attempts/${encodeURIComponent(key)}`, { method: "GET" });
    if (res.ok && res.data) {
      const out = { ok: true, ...res.data };
      if (out.attempt && out.attempt.status === "graded") {
        attemptDetailCache.set(key, out);
      }
      return out;
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось загрузить отчёт." };
  }

  // === Stage 4 API: Decisions, Comments, Versioned Re-Eval/Override, Dynamic 4.5 Comparison, Team Roster & Admin Invite Codes ===

  async function submitDecision(invitationId, payload) {
    const res = await apiJson(`/api/invitations/${encodeURIComponent(invitationId)}/decision`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data) {
      invalidateCandidatesCache();
      return { ok: true, ...res.data };
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось сохранить решение." };
  }

  async function addAttemptComment(attemptId, bodyText) {
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: String(bodyText || "").trim() })
    });
    if (res.ok && res.data && res.data.comment) return { ok: true, comment: res.data.comment };
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось добавить комментарий." };
  }

  async function reEvaluateAttempt(attemptId, payload) {
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/re-evaluate`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.evaluation) {
      invalidateTaskHistoryCache();
      return { ok: true, ...res.data };
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось пересчитать с ИИ." };
  }

  async function overrideAttemptEvaluation(attemptId, payload) {
    const res = await apiJson(`/api/attempts/${encodeURIComponent(attemptId)}/override`, {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data && res.data.evaluation) {
      invalidateTaskHistoryCache();
      return { ok: true, ...res.data };
    }
    return { ok: false, status: res.status, error: (res.data && res.data.error) || "Не удалось сохранить ручную оценку." };
  }

  async function getComparison(params = {}) {
    const qs = new URLSearchParams();
    if (params.teamId) qs.set("teamId", params.teamId);
    if (params.taskId && params.taskId !== "all") qs.set("taskId", params.taskId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await apiJson(`/api/comparison${suffix}`, { method: "GET" });
    if (res.ok && res.data) return { ok: true, ...res.data };
    return {
      ok: false,
      availableTasks: [],
      axes: [],
      candidates: [],
      error: (res.data && res.data.error) || "Не удалось загрузить сравнение."
    };
  }

  async function getTeamMembers(teamId) {
    if (!teamId) return { ok: false, members: [] };
    const res = await apiJson(`/api/teams/${encodeURIComponent(teamId)}/members`, { method: "GET" });
    if (res.ok && res.data) return { ok: true, members: res.data.members || [] };
    return { ok: false, members: [], error: (res.data && res.data.error) || "Не удалось загрузить состав команды." };
  }

  async function addTeamMember(teamId, email, role = "member") {
    const res = await apiJson(`/api/teams/${encodeURIComponent(teamId)}/members`, {
      method: "POST",
      body: JSON.stringify({ email: String(email || "").trim(), role })
    });
    if (res.ok && res.data) return { ok: true, ...res.data };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось добавить участника." };
  }

  async function removeTeamMember(teamId, userId) {
    const res = await apiJson(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, {
      method: "DELETE"
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось убрать участника." };
  }

  async function listAdminInviteCodes() {
    const res = await apiJson("/api/admin/invite-codes", { method: "GET" });
    if (res.ok && res.data) return { ok: true, codes: res.data.codes || [] };
    return { ok: false, codes: [], error: (res.data && res.data.error) || "Не удалось загрузить коды." };
  }

  async function createAdminInviteCode(payload) {
    const res = await apiJson("/api/admin/invite-codes", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
    if (res.ok && res.data) return { ok: true, ...res.data };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось создать код." };
  }

  async function revokeAdminInviteCode(id) {
    const res = await apiJson("/api/admin/invite-codes/revoke", {
      method: "POST",
      body: JSON.stringify({ id })
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: (res.data && res.data.error) || "Не удалось отозвать код." };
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
    getMyInvitations,
    acceptInviteCode,
    createInvitation,
    remindInvitation,
    getTeamCandidates,
    getCachedTeamCandidates,
    invalidateCandidatesCache,
    getRubricProfiles,
    createRubricProfile,
    updateRubricProfile,
    deleteRubricProfile,
    getTeamTasks,
    saveTeamTask,
    deleteTeamTask,
    startAttempt,
    saveAttemptDraft,
    unlockAttemptHint,
    startComprehension,
    submitAttempt,
    getTaskHistory,
    getCachedTaskHistory,
    invalidateTaskHistoryCache,
    getMyAttempts,
    getAttemptDetail,
    submitDecision,
    addAttemptComment,
    reEvaluateAttempt,
    overrideAttemptEvaluation,
    getComparison,
    getTeamMembers,
    addTeamMember,
    removeTeamMember,
    listAdminInviteCodes,
    createAdminInviteCode,
    revokeAdminInviteCode,
    getUser: () => currentUser,
    isAuthenticated: () => Boolean(currentUser),
    isChecked: () => authChecked,
    isAdmin: () => Boolean(currentUser && currentUser.isAdmin),
    isDemoAccount: () => Boolean(currentUser && currentUser.isDemo),
    getDbBackend: () => dbBackend,
    setPendingInviteCode: (c) => { pendingInviteCode = String(c || "").trim(); },
    getPendingInviteCode: () => pendingInviteCode,
    setActiveInvitation: (inv) => { activeInvitation = inv || null; },
    getActiveInvitation: () => activeInvitation,
    setActiveAttempt: (att) => { activeAttempt = att || null; },
    getActiveAttempt: () => activeAttempt,
    setViewingAttemptId: (id) => {
      viewingAttemptId = id ? String(id) : null;
      if (!viewingAttemptId || (viewingAttemptData && viewingAttemptData.attempt && viewingAttemptData.attempt.id !== viewingAttemptId)) {
        viewingAttemptData = null;
      }
    },
    getViewingAttemptId: () => viewingAttemptId,
    setViewingAttemptData: (d) => { viewingAttemptData = d || null; },
    getViewingAttemptData: () => viewingAttemptData,
    setLastSubmissionInfo: (info) => { lastSubmissionInfo = info || null; },
    getLastSubmissionInfo: () => lastSubmissionInfo,
    setRegDraft: (d) => { regDraft = d ? { ...d } : null; },
    getRegDraft: () => regDraft
  };
})();
